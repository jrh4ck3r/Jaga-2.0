-- ============================================================================
-- JAGA 2.0: MIGRATION V6 - FAMILY MULTI-PROFILE, PRIVACY & LIFECYCLE
-- ============================================================================

-- 1. PROFILES TABLE ENHANCEMENTS
ALTER TABLE public.profiles 
  ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS visible_fields JSONB NOT NULL DEFAULT '{"blood_type": true, "allergies": true, "conditions": true, "medications": true, "organ_donor": true, "contacts": true}'::jsonb,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS profile_label TEXT NOT NULL DEFAULT 'Me';

-- 2. REMOVE UNIQUE CONSTRAINT ON profiles(user_id)
-- Allows multiple family member profiles per user account
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_user_id_key;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS unique_user_profile;

-- Add index on user_id and deleted_at for fast multi-profile queries
CREATE INDEX IF NOT EXISTS idx_profiles_user_id_deleted ON public.profiles(user_id, deleted_at);

-- 3. SUBSCRIPTIONS TABLE ENHANCEMENTS
-- Track active profile count and dynamically calculated monthly billing amount
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS profile_count INT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS monthly_amount NUMERIC(10, 2) NOT NULL DEFAULT 3.99;

-- 4. UPDATE SIGNUP TRIGGER (handle_new_user)
-- Without the unique constraint, safely create exactly one initial 'Me' profile
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.users (id, full_name, phone, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    COALESCE(NEW.phone, ''),
    COALESCE(NEW.email, '')
  )
  ON CONFLICT (id) DO NOTHING;

  -- Create initial 'Me' profile if none exists for this user
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE user_id = NEW.id AND deleted_at IS NULL
  ) THEN
    INSERT INTO public.profiles (
      user_id, 
      profile_label, 
      blood_type, 
      language_preference, 
      is_hidden, 
      visible_fields
    ) VALUES (
      NEW.id, 
      'Me', 
      'Unknown', 
      'bm', 
      false, 
      '{"blood_type": true, "allergies": true, "conditions": true, "medications": true, "organ_donor": true, "contacts": true}'::jsonb
    );
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. UPDATE ATOMIC STICKER ACTIVATION RPC (activate_sticker)
-- Allows optionally targeting a specific profile_id for family member stickers
CREATE OR REPLACE FUNCTION public.activate_sticker(
  p_pin TEXT, 
  p_user_id UUID, 
  p_profile_id UUID DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_sticker public.stickers%ROWTYPE;
  v_target_profile_id UUID;
  v_cleaned_pin TEXT;
  v_sub_status TEXT;
BEGIN
  v_cleaned_pin := UPPER(TRIM(p_pin));

  SELECT * INTO v_sticker FROM public.stickers WHERE pin = v_cleaned_pin;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'PIN tidak dijumpai. Sila semak semula PIN pada pelekat anda.');
  END IF;

  IF v_sticker.status != 'unclaimed' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Pelekat ini telah pun diaktifkan atau dinyahaktifkan.');
  END IF;

  SELECT status INTO v_sub_status FROM public.subscriptions WHERE user_id = p_user_id;
  IF v_sub_status IS NULL OR v_sub_status != 'active' THEN
    RETURN jsonb_build_object(
      'success', false, 
      'error', 'Langganan aktif diperlukan untuk mengaktifkan pelekat ini. Sila lengkapkan pembayaran terlebih dahulu.', 
      'code', 'PAYMENT_REQUIRED'
    );
  END IF;

  -- Resolve target profile: validate provided profile_id belongs to user and is not deleted
  IF p_profile_id IS NOT NULL THEN
    SELECT id INTO v_target_profile_id 
    FROM public.profiles 
    WHERE id = p_profile_id AND user_id = p_user_id AND deleted_at IS NULL;

    IF v_target_profile_id IS NULL THEN
      RETURN jsonb_build_object('success', false, 'error', 'Profil keluarga yang dipilih tidak sah.');
    END IF;
  ELSE
    -- Fallback to user's first active profile
    SELECT id INTO v_target_profile_id 
    FROM public.profiles 
    WHERE user_id = p_user_id AND deleted_at IS NULL 
    ORDER BY created_at ASC 
    LIMIT 1;

    IF v_target_profile_id IS NULL THEN
      INSERT INTO public.profiles (user_id, profile_label, blood_type, language_preference)
      VALUES (p_user_id, 'Me', 'Unknown', 'bm')
      RETURNING id INTO v_target_profile_id;
    END IF;
  END IF;

  UPDATE public.stickers
  SET 
    status = 'activated',
    profile_id = v_target_profile_id,
    activated_at = NOW()
  WHERE id = v_sticker.id;

  RETURN jsonb_build_object(
    'success', true, 
    'stickerId', v_sticker.id, 
    'profileId', v_target_profile_id, 
    'pin', v_cleaned_pin,
    'message', 'Pelekat QR berjaya diaktifkan dan dihubungkan ke profil anda!'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
