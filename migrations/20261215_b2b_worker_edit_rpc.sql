-- B2B Worker Atomic Edit Migration
-- Adds supporting indexes and SECURITY DEFINER RPC public.admin_update_b2b_worker
-- Preserves strict B2C/B2B isolation, placeholder user safety, and immutable audit logging.

CREATE INDEX IF NOT EXISTS idx_emergency_contacts_profile_priority
  ON public.emergency_contacts (profile_id, priority_order);

CREATE INDEX IF NOT EXISTS idx_field_collections_approved_profile
  ON public.field_collections (approved_profile_id)
  WHERE approved_profile_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.admin_update_b2b_worker(
  p_organization_id uuid,
  p_profile_id uuid,
  p_actor_user_id uuid,
  p_actor_email text,
  p_full_name text,
  p_worker_phone text,
  p_blood_type text,
  p_allergies text,
  p_conditions text,
  p_medications text,
  p_contact_name text,
  p_contact_phone text,
  p_contact_relationship text,
  p_safety_officer_name text,
  p_safety_officer_phone text,
  p_site_location text,
  p_equipment_operated text,
  p_vehicle_type text,
  p_vehicle_plate text,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_existing_contact public.emergency_contacts%ROWTYPE;
  v_now timestamptz := NOW();
  v_clean_name text := trim(COALESCE(p_full_name, ''));
  v_clean_blood text := COALESCE(NULLIF(trim(COALESCE(p_blood_type, '')), ''), 'Unknown');
  v_clean_worker_phone text := NULLIF(trim(COALESCE(p_worker_phone, '')), '');
  v_clean_contact_name text := trim(COALESCE(p_contact_name, ''));
  v_clean_contact_phone text := trim(COALESCE(p_contact_phone, ''));
  v_clean_contact_rel text := COALESCE(NULLIF(trim(COALESCE(p_contact_relationship, '')), ''), 'Contact');
  v_clean_safety_name text := trim(COALESCE(p_safety_officer_name, ''));
  v_clean_safety_phone text := trim(COALESCE(p_safety_officer_phone, ''));
  v_clean_site text := trim(COALESCE(p_site_location, ''));
  v_clean_equip text := trim(COALESCE(p_equipment_operated, ''));
  v_clean_veh_type text := trim(COALESCE(p_vehicle_type, ''));
  v_clean_veh_plate text := trim(COALESCE(p_vehicle_plate, ''));
  v_prev jsonb;
  v_next jsonb;
BEGIN
  IF v_clean_name = '' OR length(v_clean_name) < 2 OR length(v_clean_name) > 100 THEN
    RAISE EXCEPTION 'Worker full name must be between 2 and 100 characters.';
  END IF;

  IF v_clean_contact_name = '' OR v_clean_contact_phone = '' THEN
    RAISE EXCEPTION 'Emergency contact name and phone are both required.';
  END IF;

  IF v_clean_safety_phone = '' THEN
    RAISE EXCEPTION 'Safety officer phone is required for organization workers.';
  END IF;

  -- Lock target B2B worker profile and enforce strict organization ownership + B2C/B2B separation
  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = p_profile_id
    AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Worker profile % not found or deleted.', p_profile_id;
  END IF;

  IF v_profile.organization_id IS NULL OR v_profile.organization_id <> p_organization_id THEN
    RAISE EXCEPTION 'Cross-organization or non-B2B profile modification rejected.';
  END IF;

  SELECT * INTO v_existing_contact
  FROM public.emergency_contacts
  WHERE profile_id = p_profile_id
  ORDER BY priority_order ASC NULLS LAST, id ASC
  LIMIT 1
  FOR UPDATE;

  v_prev := jsonb_build_object(
    'full_name', v_profile.full_name,
    'worker_phone', v_profile.worker_phone,
    'blood_type', v_profile.blood_type,
    'allergies', v_profile.allergies,
    'conditions', v_profile.conditions,
    'medications', v_profile.medications,
    'safety_officer_name', v_profile.safety_officer_name,
    'safety_officer_phone', v_profile.safety_officer_phone,
    'site_location', v_profile.site_location,
    'equipment_operated', v_profile.equipment_operated,
    'vehicle_type', v_profile.vehicle_type,
    'vehicle_plate', v_profile.vehicle_plate,
    'emergency_contact', CASE WHEN v_existing_contact.id IS NOT NULL THEN jsonb_build_object(
      'name', v_existing_contact.name,
      'phone', v_existing_contact.phone,
      'relationship', v_existing_contact.relationship
    ) ELSE NULL END
  );

  -- 1. Update authoritative profile record
  UPDATE public.profiles
  SET
    full_name = v_clean_name,
    profile_label = v_clean_name,
    worker_phone = v_clean_worker_phone,
    blood_type = v_clean_blood,
    allergies = COALESCE(p_allergies, ''),
    conditions = COALESCE(p_conditions, ''),
    medications = COALESCE(p_medications, ''),
    safety_officer_name = NULLIF(v_clean_safety_name, ''),
    safety_officer_phone = v_clean_safety_phone,
    site_location = NULLIF(v_clean_site, ''),
    equipment_operated = NULLIF(v_clean_equip, ''),
    vehicle_type = NULLIF(v_clean_veh_type, ''),
    vehicle_plate = NULLIF(v_clean_veh_plate, ''),
    updated_at = v_now
  WHERE id = p_profile_id;

  -- 2. Update or insert primary emergency contact
  IF v_existing_contact.id IS NOT NULL THEN
    UPDATE public.emergency_contacts
    SET
      name = v_clean_contact_name,
      phone = v_clean_contact_phone,
      relationship = v_clean_contact_rel
    WHERE id = v_existing_contact.id;
  ELSE
    INSERT INTO public.emergency_contacts (
      profile_id,
      name,
      phone,
      relationship,
      priority_order
    ) VALUES (
      p_profile_id,
      v_clean_contact_name,
      v_clean_contact_phone,
      v_clean_contact_rel,
      1
    );
  END IF;

  -- 3. Sync placeholder user only (never touch real B2C accounts)
  IF v_profile.user_id IS NOT NULL THEN
    UPDATE public.users
    SET
      full_name = v_clean_name,
      phone = COALESCE(v_clean_worker_phone, phone)
    WHERE id = v_profile.user_id
      AND is_org_placeholder IS TRUE;
  END IF;

  -- 4. Sync originating field_collections record if linked
  UPDATE public.field_collections
  SET
    full_name = v_clean_name,
    worker_phone = v_clean_worker_phone,
    blood_type = v_clean_blood,
    allergies = COALESCE(p_allergies, ''),
    conditions = COALESCE(p_conditions, ''),
    medications = COALESCE(p_medications, ''),
    emergency_contact_name = v_clean_contact_name,
    emergency_contact_phone = v_clean_contact_phone,
    emergency_contact_relationship = v_clean_contact_rel,
    safety_officer_name = NULLIF(v_clean_safety_name, ''),
    safety_officer_phone = v_clean_safety_phone,
    site_location = NULLIF(v_clean_site, ''),
    equipment_operated = NULLIF(v_clean_equip, ''),
    vehicle_type = NULLIF(v_clean_veh_type, ''),
    vehicle_plate = NULLIF(v_clean_veh_plate, '')
  WHERE approved_profile_id = p_profile_id
     OR profile_id = p_profile_id;

  v_next := jsonb_build_object(
    'full_name', v_clean_name,
    'worker_phone', v_clean_worker_phone,
    'blood_type', v_clean_blood,
    'allergies', COALESCE(p_allergies, ''),
    'conditions', COALESCE(p_conditions, ''),
    'medications', COALESCE(p_medications, ''),
    'safety_officer_name', NULLIF(v_clean_safety_name, ''),
    'safety_officer_phone', v_clean_safety_phone,
    'site_location', NULLIF(v_clean_site, ''),
    'equipment_operated', NULLIF(v_clean_equip, ''),
    'vehicle_type', NULLIF(v_clean_veh_type, ''),
    'vehicle_plate', NULLIF(v_clean_veh_plate, ''),
    'emergency_contact', jsonb_build_object(
      'name', v_clean_contact_name,
      'phone', v_clean_contact_phone,
      'relationship', v_clean_contact_rel
    )
  );

  -- 5. Record immutable admin audit log entry
  INSERT INTO public.admin_audit_log (
    admin_user_id,
    original_admin_email,
    action,
    target_user_id,
    details,
    created_at
  ) VALUES (
    p_actor_user_id,
    COALESCE(NULLIF(trim(COALESCE(p_actor_email, '')), ''), 'admin'),
    'admin_edit_b2b_worker',
    v_profile.user_id,
    jsonb_build_object(
      'organization_id', p_organization_id,
      'profile_id', p_profile_id,
      'previous_values', v_prev,
      'new_values', v_next,
      'reason', COALESCE(NULLIF(trim(COALESCE(p_reason, '')), ''), 'Admin updated B2B worker details')
    ),
    v_now
  );

  RETURN jsonb_build_object(
    'success', true,
    'profile_id', p_profile_id,
    'updated_at', v_now
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_update_b2b_worker(
  uuid, uuid, uuid, text, text, text, text, text, text, text, text, text, text, text, text, text, text, text, text, text
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.admin_update_b2b_worker(
  uuid, uuid, uuid, text, text, text, text, text, text, text, text, text, text, text, text, text, text, text, text, text
) TO service_role;
