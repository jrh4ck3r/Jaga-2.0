-- ============================================================================
-- JAGA MIGRATION V13: CLEANUP & B2B QUOTATION / STICKER / PDPA FIXES
-- File: supabase_migration_v13_b2b_fixes_and_cleanup.sql
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. One-time cleanup for Task 3:
-- Find all currently activated stickers pointing to profiles where deleted_at IS NOT NULL,
-- and set their status to 'disabled'. (Affects 5 live rows)
-- ----------------------------------------------------------------------------
UPDATE public.stickers
SET status = 'disabled'
WHERE status = 'activated'
  AND profile_id IN (
    SELECT id FROM public.profiles WHERE deleted_at IS NOT NULL
  );

-- ----------------------------------------------------------------------------
-- 2. Schema addition for Task 5:
-- Add invoiced_in_quotation_id column to public.stickers
-- ----------------------------------------------------------------------------
ALTER TABLE public.stickers
ADD COLUMN IF NOT EXISTS invoiced_in_quotation_id UUID REFERENCES public.quotations(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_stickers_invoiced_in_quotation_id ON public.stickers(invoiced_in_quotation_id);
CREATE INDEX IF NOT EXISTS idx_stickers_org_invoiced ON public.stickers(organization_id, invoiced_in_quotation_id);

-- ----------------------------------------------------------------------------
-- 3. Cleanup for Task 6:
-- For orphaned profiles with organization_id IS NOT NULL, create placeholder users and link them.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  r RECORD;
  v_new_user_id UUID;
BEGIN
  FOR r IN (
    SELECT id, full_name, organization_id 
    FROM public.profiles 
    WHERE user_id IS NULL AND organization_id IS NOT NULL
  ) LOOP
    v_new_user_id := gen_random_uuid();
    
    INSERT INTO public.users (
      id, 
      full_name, 
      phone, 
      email, 
      is_org_placeholder,
      is_admin,
      created_at
    ) VALUES (
      v_new_user_id,
      COALESCE(r.full_name, 'Pekerja Organisasi'),
      '',
      NULL,
      true,
      false,
      NOW()
    );

    UPDATE public.profiles
    SET user_id = v_new_user_id
    WHERE id = r.id;
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 4. Update approve_field_collection RPC for Task 7:
-- Add explicit consent check inside the atomic approval transaction.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.approve_field_collection(
  p_record_id UUID,
  p_full_name TEXT,
  p_worker_phone TEXT,
  p_blood_type TEXT,
  p_allergies TEXT,
  p_conditions TEXT,
  p_medications TEXT,
  p_contact_name TEXT,
  p_contact_phone TEXT,
  p_contact_relationship TEXT,
  p_safety_officer_name TEXT,
  p_safety_officer_phone TEXT,
  p_site_location TEXT,
  p_equipment_operated TEXT,
  p_vehicle_type TEXT,
  p_vehicle_plate TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_record public.field_collections%ROWTYPE;
  v_placeholder_user_id UUID;
  v_profile_id UUID;
  v_sticker_id UUID;
  v_pin TEXT;
  v_chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_rand TEXT;
  v_attempt INT;
  v_candidate_pin TEXT;
  v_pin_exists BOOLEAN;
BEGIN
  -- 1. Fetch and validate field collection record
  SELECT * INTO v_record
  FROM public.field_collections
  WHERE id = p_record_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Field collection record % not found', p_record_id;
  END IF;

  IF v_record.review_status = 'approved' THEN
    RAISE EXCEPTION 'Field collection record % has already been approved', p_record_id;
  END IF;

  -- Task 7: Server-side consent enforcement in B2B approval
  IF v_record.consent_confirmed IS NOT TRUE OR v_record.contact_consent_confirmed IS NOT TRUE THEN
    RAISE EXCEPTION 'Worker consent and contact consent are both required for B2B approval.';
  END IF;

  -- 2. Create placeholder user in public.users
  v_placeholder_user_id := gen_random_uuid();
  INSERT INTO public.users (
    id,
    full_name,
    phone,
    email,
    is_org_placeholder,
    is_admin,
    created_at
  ) VALUES (
    v_placeholder_user_id,
    p_full_name,
    COALESCE(p_worker_phone, ''),
    NULL,
    true,
    false,
    NOW()
  );

  -- 3. Create live worker profile
  v_profile_id := gen_random_uuid();
  INSERT INTO public.profiles (
    id,
    user_id,
    full_name,
    profile_label,
    organization_id,
    blood_type,
    allergies,
    conditions,
    medications,
    site_location,
    equipment_operated,
    vehicle_type,
    vehicle_plate,
    safety_officer_name,
    safety_officer_phone,
    consent_recorded_by,
    consent_recorded_at,
    consent_method,
    worker_phone,
    is_active,
    is_hidden,
    visible_fields
  ) VALUES (
    v_profile_id,
    v_placeholder_user_id,
    p_full_name,
    p_full_name,
    v_record.organization_id,
    p_blood_type,
    COALESCE(p_allergies, ''),
    COALESCE(p_conditions, ''),
    COALESCE(p_medications, ''),
    p_site_location,
    p_equipment_operated,
    p_vehicle_type,
    p_vehicle_plate,
    p_safety_officer_name,
    p_safety_officer_phone,
    v_record.collected_by,
    NOW(),
    'verbal_witnessed',
    p_worker_phone,
    true,
    false,
    '{"blood_type": true, "allergies": true, "conditions": true, "medications": true, "organ_donor": false, "contacts": true, "medical_insurance": false, "vehicle_insurance": false}'::jsonb
  );

  -- 4. Create emergency contact
  IF p_contact_name IS NOT NULL AND p_contact_phone IS NOT NULL THEN
    INSERT INTO public.emergency_contacts (
      profile_id,
      name,
      phone,
      relationship,
      priority_order
    ) VALUES (
      v_profile_id,
      p_contact_name,
      p_contact_phone,
      COALESCE(p_contact_relationship, 'Contact'),
      1
    );
  END IF;

  -- 5. Generate collision-resistant unique PIN
  v_pin := NULL;
  FOR v_attempt IN 1..20 LOOP
    v_rand := '';
    FOR i IN 1..4 LOOP
      v_rand := v_rand || substr(v_chars, floor(random() * length(v_chars) + 1)::int, 1);
    END LOOP;
    v_candidate_pin := 'JGA-' || v_rand;

    SELECT EXISTS (SELECT 1 FROM public.stickers WHERE pin = v_candidate_pin) INTO v_pin_exists;
    IF NOT v_pin_exists THEN
      v_pin := v_candidate_pin;
      EXIT;
    END IF;
  END LOOP;

  IF v_pin IS NULL THEN
    v_pin := 'JGA-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 4));
  END IF;

  -- 6. Create activated sticker linked directly to the new profile
  v_sticker_id := gen_random_uuid();
  INSERT INTO public.stickers (
    id,
    pin,
    status,
    profile_id,
    organization_id,
    activated_at
  ) VALUES (
    v_sticker_id,
    v_pin,
    'activated',
    v_profile_id,
    v_record.organization_id,
    NOW()
  );

  -- 7. Update field_collections record to approved with direct FK links
  UPDATE public.field_collections
  SET
    review_status = 'approved',
    approved_profile_id = v_profile_id,
    approved_sticker_id = v_sticker_id,
    profile_id = v_profile_id,
    sticker_id = v_sticker_id
  WHERE id = p_record_id;

  -- Return created identifiers
  RETURN jsonb_build_object(
    'success', true,
    'profile_id', v_profile_id,
    'sticker_id', v_sticker_id,
    'pin', v_pin,
    'sticker_url', '/s/' || v_pin
  );
END;
$$;
