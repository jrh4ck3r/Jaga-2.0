-- ============================================================================
-- JAGA B2B FIXES MIGRATION (STEP 2, 4, 5, 6)
-- File: supabase_migration_v12_b2b_atomic_and_roster.sql
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Schema Additions for field_collections
-- ----------------------------------------------------------------------------
ALTER TABLE public.field_collections
ADD COLUMN IF NOT EXISTS approved_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS approved_sticker_id UUID REFERENCES public.stickers(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS contact_consent_confirmed BOOLEAN NOT NULL DEFAULT false;

-- Backfill approved FKs from existing profile_id and sticker_id if set
UPDATE public.field_collections
SET approved_profile_id = profile_id,
    approved_sticker_id = sticker_id
WHERE approved_profile_id IS NULL AND profile_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 2. Schema Additions for scans (24-hour rate limit alert suppression)
-- ----------------------------------------------------------------------------
ALTER TABLE public.scans
ADD COLUMN IF NOT EXISTS alert_suppressed BOOLEAN DEFAULT false;

-- ----------------------------------------------------------------------------
-- 3. Admin Audit Log table for PIN lookups
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID,
  searched_pin TEXT NOT NULL,
  found BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.admin_audit_log ADD COLUMN IF NOT EXISTS pin_searched TEXT GENERATED ALWAYS AS (searched_pin) STORED;
ALTER TABLE public.admin_audit_log ADD COLUMN IF NOT EXISTS timestamp TIMESTAMPTZ GENERATED ALWAYS AS (created_at) STORED;

CREATE INDEX IF NOT EXISTS idx_admin_audit_log_searched_pin ON public.admin_audit_log(searched_pin);
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_pin_searched ON public.admin_audit_log(pin_searched);
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_admin_user_id ON public.admin_audit_log(admin_user_id);

-- ----------------------------------------------------------------------------
-- 4. Atomic B2B Approval PostgreSQL Function (SECURITY DEFINER)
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
  v_rec RECORD;
  v_user_id UUID;
  v_profile_id UUID;
  v_sticker_id UUID;
  v_pin TEXT;
  v_chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_rand TEXT;
  v_attempt INT;
  v_pin_exists BOOLEAN;
BEGIN
  -- 1. Fetch and lock record
  SELECT * INTO v_rec
  FROM public.field_collections
  WHERE id = p_record_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Record not found for ID: %', p_record_id;
  END IF;

  IF v_rec.review_status != 'pending' THEN
    RAISE EXCEPTION 'Record is already % (must be pending)', v_rec.review_status;
  END IF;

  -- 2. Create placeholder user in users table
  v_user_id := gen_random_uuid();
  INSERT INTO public.users (
    id,
    full_name,
    phone,
    email,
    is_org_placeholder,
    is_admin,
    created_at
  ) VALUES (
    v_user_id,
    p_full_name,
    p_worker_phone,
    NULL,
    true,
    false,
    NOW()
  );

  -- 3. Create live profile in profiles table
  v_profile_id := gen_random_uuid();
  INSERT INTO public.profiles (
    id,
    user_id,
    organization_id,
    full_name,
    profile_label,
    worker_phone,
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
    is_active,
    is_hidden,
    visible_fields,
    created_at,
    updated_at
  ) VALUES (
    v_profile_id,
    v_user_id,
    v_rec.organization_id,
    p_full_name,
    p_full_name,
    p_worker_phone,
    COALESCE(p_blood_type, 'Unknown'),
    COALESCE(p_allergies, ''),
    COALESCE(p_conditions, ''),
    COALESCE(p_medications, ''),
    p_site_location,
    p_equipment_operated,
    p_vehicle_type,
    p_vehicle_plate,
    p_safety_officer_name,
    p_safety_officer_phone,
    v_rec.collected_by,
    NOW(),
    'verbal_witnessed',
    true,
    false,
    '{"blood_type": true, "allergies": true, "conditions": true, "medications": true, "organ_donor": false, "contacts": true, "medical_insurance": false, "vehicle_insurance": false}'::jsonb,
    NOW(),
    NOW()
  );

  -- 4. Create emergency contact
  INSERT INTO public.emergency_contacts (
    id,
    profile_id,
    name,
    phone,
    relationship,
    priority_order
  ) VALUES (
    gen_random_uuid(),
    v_profile_id,
    p_contact_name,
    p_contact_phone,
    COALESCE(p_contact_relationship, 'Contact'),
    1
  );

  -- 5. Generate unique PIN with retry
  FOR v_attempt IN 1..30 LOOP
    v_rand := '';
    FOR i IN 1..4 LOOP
      v_rand := v_rand || SUBSTRING(v_chars FROM FLOOR(RANDOM() * LENGTH(v_chars) + 1)::INT FOR 1);
    END LOOP;
    v_pin := 'JGA-' || v_rand;

    SELECT EXISTS(SELECT 1 FROM public.stickers WHERE pin = v_pin) INTO v_pin_exists;
    IF NOT v_pin_exists THEN
      EXIT;
    END IF;
  END LOOP;

  IF v_pin_exists THEN
    v_pin := 'JGA-' || UPPER(SUBSTRING(MD5(RANDOM()::TEXT) FROM 1 FOR 4));
  END IF;

  -- Insert activated sticker
  v_sticker_id := gen_random_uuid();
  INSERT INTO public.stickers (
    id,
    pin,
    status,
    profile_id,
    organization_id,
    activated_at,
    created_at
  ) VALUES (
    v_sticker_id,
    v_pin,
    'activated',
    v_profile_id,
    v_rec.organization_id,
    NOW(),
    NOW()
  );

  -- 6. Update field_collections record
  UPDATE public.field_collections
  SET review_status = 'approved',
      profile_id = v_profile_id,
      sticker_id = v_sticker_id,
      approved_profile_id = v_profile_id,
      approved_sticker_id = v_sticker_id
  WHERE id = p_record_id;

  RETURN jsonb_build_object(
    'success', true,
    'profile_id', v_profile_id,
    'sticker_id', v_sticker_id,
    'pin', v_pin,
    'sticker_url', '/s/' || v_pin
  );
END;
$$;
