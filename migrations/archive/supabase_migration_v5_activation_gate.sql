-- ============================================================================
-- SUPABASE MIGRATION V5: SUBSCRIPTION-GATED ACTIVATION FOR FIRST-TIME USERS
-- ============================================================================

-- 1. Update handle_new_user() so new signups do NOT get an automatic active subscription.
-- Subscriptions are only created upon successful first-time payment.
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

  INSERT INTO public.profiles (user_id, blood_type, language_preference)
  VALUES (NEW.id, 'Unknown', 'bm')
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. Update activate_sticker() RPC to strictly require an active subscription before activating
CREATE OR REPLACE FUNCTION public.activate_sticker(p_pin TEXT, p_user_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_sticker public.stickers%ROWTYPE;
  v_profile_id UUID;
  v_cleaned_pin TEXT;
  v_sub_status TEXT;
BEGIN
  v_cleaned_pin := UPPER(TRIM(p_pin));

  -- Find the sticker
  SELECT * INTO v_sticker FROM public.stickers WHERE pin = v_cleaned_pin;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'PIN tidak dijumpai. Sila semak semula PIN pada pelekat anda.');
  END IF;

  -- Check status
  IF v_sticker.status != 'unclaimed' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Pelekat ini telah pun diaktifkan.');
  END IF;

  -- Verify active subscription exists
  SELECT status INTO v_sub_status FROM public.subscriptions WHERE user_id = p_user_id;
  IF v_sub_status IS NULL OR v_sub_status != 'active' THEN
    RETURN jsonb_build_object(
      'success', false, 
      'error', 'Langganan aktif diperlukan untuk mengaktifkan pelekat ini. Sila lengkapkan pembayaran terlebih dahulu.', 
      'code', 'PAYMENT_REQUIRED'
    );
  END IF;

  -- Get or create profile for user
  SELECT id INTO v_profile_id FROM public.profiles WHERE user_id = p_user_id;
  IF v_profile_id IS NULL THEN
    INSERT INTO public.profiles (user_id, blood_type, language_preference)
    VALUES (p_user_id, 'Unknown', 'bm')
    RETURNING id INTO v_profile_id;
  END IF;

  -- Activate sticker
  UPDATE public.stickers
  SET 
    status = 'activated',
    profile_id = v_profile_id,
    activated_at = NOW()
  WHERE id = v_sticker.id;

  RETURN jsonb_build_object(
    'success', true, 
    'stickerId', v_sticker.id, 
    'profileId', v_profile_id, 
    'pin', v_cleaned_pin,
    'message', 'Pelekat QR berjaya diaktifkan dan dihubungkan ke profil anda!'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
