-- Migration: Add optional insurance information and extend visible_fields
-- Target Table: public.profiles

-- 1. Add medical insurance columns
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS medical_insurance_provider TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS medical_insurance_policy_number TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS medical_insurance_hotline TEXT DEFAULT NULL;

-- 2. Add vehicle insurance columns
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS vehicle_insurance_provider TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS vehicle_insurance_policy_number TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS vehicle_insurance_hotline TEXT DEFAULT NULL;

-- 3. Update default value for visible_fields JSONB
ALTER TABLE public.profiles 
  ALTER COLUMN visible_fields 
  SET DEFAULT '{"contacts": true, "allergies": true, "blood_type": true, "conditions": true, "medications": true, "organ_donor": true, "medical_insurance": false, "vehicle_insurance": false}'::jsonb;

-- 4. Backfill existing profiles with the new keys set to false if missing
UPDATE public.profiles
SET visible_fields = jsonb_set(
  jsonb_set(
    COALESCE(visible_fields, '{"contacts": true, "allergies": true, "blood_type": true, "conditions": true, "medications": true, "organ_donor": true}'::jsonb),
    '{medical_insurance}',
    'false'::jsonb,
    true
  ),
  '{vehicle_insurance}',
  'false'::jsonb,
  true
)
WHERE visible_fields IS NULL 
   OR NOT (visible_fields ? 'medical_insurance')
   OR NOT (visible_fields ? 'vehicle_insurance');
