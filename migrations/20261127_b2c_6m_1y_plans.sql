-- JAGA TECHNOLOGIES
-- B2C 6-Month (RM 80) and 1-Year (RM 100 first year / RM 120 renewal) Plans
-- + Automatic 1 Free Pre-Activated Physical Sticker & B2C Print Queue Order on Plan Checkout

CREATE OR REPLACE FUNCTION public.jaga_chip_reconcile_payment(
  p_payment_id uuid,
  p_environment text,
  p_purchase_id text,
  p_status text,
  p_amount_cents bigint,
  p_currency text,
  p_brand_id text,
  p_is_test boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_payment RECORD;
  v_customer_user_id UUID;
  v_pdpa_consent_at TIMESTAMPTZ;
  v_profile RECORD;
  v_sub RECORD;
  v_sticker RECORD;
  v_sticker_id UUID;
  v_order_id UUID;
  v_existing_sticker_id UUID;
  v_duration_interval INTERVAL;
  v_monthly_rate NUMERIC;
  v_new_end TIMESTAMPTZ;
  v_now TIMESTAMPTZ;
  v_mapped_status TEXT;
  v_normalized_status TEXT;
  v_chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_candidate_pin TEXT;
  v_attempt INT;
  v_i INT;
  v_seed TEXT;
  v_byte INT;
BEGIN
  v_now := pg_catalog.clock_timestamp();

  -- 1. Input sanitization & basic validation
  IF p_payment_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_ARGUMENT: p_payment_id is required';
  END IF;

  IF p_environment IS NULL OR p_environment NOT IN ('test', 'live') THEN
    RAISE EXCEPTION 'INVALID_ARGUMENT: p_environment must be test or live';
  END IF;

  IF p_purchase_id IS NULL OR pg_catalog.btrim(p_purchase_id) = '' THEN
    RAISE EXCEPTION 'INVALID_ARGUMENT: p_purchase_id is required';
  END IF;

  IF p_status IS NULL OR pg_catalog.btrim(p_status) = '' THEN
    RAISE EXCEPTION 'INVALID_ARGUMENT: p_status is required';
  END IF;

  IF p_amount_cents IS NULL OR p_amount_cents NOT IN (8000, 10000, 12000, 399) THEN
    RAISE EXCEPTION 'INVALID_ARGUMENT: p_amount_cents must be 8000, 10000, 12000, or 399 (got %)', p_amount_cents;
  END IF;

  IF p_currency IS NULL OR p_currency <> 'MYR' THEN
    RAISE EXCEPTION 'INVALID_ARGUMENT: p_currency must be MYR (got %)', p_currency;
  END IF;

  IF p_brand_id IS NULL OR pg_catalog.btrim(p_brand_id) = '' THEN
    RAISE EXCEPTION 'INVALID_ARGUMENT: p_brand_id is required';
  END IF;

  IF p_is_test IS NULL THEN
    RAISE EXCEPTION 'INVALID_ARGUMENT: p_is_test is required';
  END IF;

  IF (p_environment = 'test' AND NOT p_is_test) OR (p_environment = 'live' AND p_is_test) THEN
    RAISE EXCEPTION 'TEST_LIVE_MISMATCH: environment=% is_test=%', p_environment, p_is_test;
  END IF;

  -- 2. Lock target payment record
  SELECT * INTO v_payment
  FROM public.chip_payments
  WHERE id = p_payment_id
  FOR UPDATE;

  IF v_payment.id IS NULL THEN
    RAISE EXCEPTION 'PAYMENT_NOT_FOUND: payment % does not exist', p_payment_id;
  END IF;

  IF v_payment.environment <> p_environment THEN
    RAISE EXCEPTION 'PAYMENT_MISMATCH: ledger environment=% does not match request=%', v_payment.environment, p_environment;
  END IF;

  IF v_payment.currency <> p_currency THEN
    RAISE EXCEPTION 'PAYMENT_MISMATCH: ledger currency=% does not match request=%', v_payment.currency, p_currency;
  END IF;

  IF v_payment.amount_cents <> p_amount_cents THEN
    RAISE EXCEPTION 'PAYMENT_MISMATCH: ledger amount=% does not match request=%', v_payment.amount_cents, p_amount_cents;
  END IF;

  IF v_payment.chip_purchase_id IS NOT NULL AND v_payment.chip_purchase_id <> p_purchase_id THEN
    RAISE EXCEPTION 'PURCHASE_ID_MISMATCH: ledger purchase_id=% does not match request=%', v_payment.chip_purchase_id, p_purchase_id;
  END IF;

  -- 3. Resolve customer identity in public.users
  SELECT id, pdpa_consent_at INTO v_customer_user_id, v_pdpa_consent_at
  FROM public.users
  WHERE auth_user_id = v_payment.user_id OR id = v_payment.user_id
  LIMIT 1;

  IF v_customer_user_id IS NULL THEN
    RAISE EXCEPTION 'USER_NOT_FOUND: auth_user % has no matching public.users record', v_payment.user_id;
  END IF;

  IF v_payment.chip_response IS NOT NULL AND v_payment.chip_response ? 'customer_id' THEN
    IF (v_payment.chip_response->>'customer_id')::uuid <> v_customer_user_id THEN
      RAISE EXCEPTION 'CUSTOMER_MISMATCH: intent customer=% does not match ledger customer=%',
        v_payment.chip_response->>'customer_id', v_customer_user_id;
    END IF;
  END IF;

  -- 4. Serialize subscription fulfillment for this customer
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('customer_sub:' || v_customer_user_id::text));

  -- 5. Validate profile ownership and B2C status
  IF v_payment.profile_id IS NULL THEN
    RAISE EXCEPTION 'PROFILE_REQUIRED: payment % has no profile_id', p_payment_id;
  END IF;

  SELECT id, user_id, organization_id, deleted_at INTO v_profile
  FROM public.profiles
  WHERE id = v_payment.profile_id;

  IF v_profile.id IS NULL THEN
    RAISE EXCEPTION 'PROFILE_NOT_FOUND: profile % does not exist', v_payment.profile_id;
  END IF;

  IF v_profile.user_id <> v_customer_user_id THEN
    RAISE EXCEPTION 'PROFILE_OWNERSHIP_MISMATCH: profile % does not belong to user %', v_payment.profile_id, v_customer_user_id;
  END IF;

  IF v_profile.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'PROFILE_DELETED: profile % is soft-deleted', v_payment.profile_id;
  END IF;

  IF v_profile.organization_id IS NOT NULL THEN
    RAISE EXCEPTION 'PROFILE_NOT_B2C: profile % belongs to organization %', v_payment.profile_id, v_profile.organization_id;
  END IF;

  -- 6. Validate explicit PDPA consent
  IF v_pdpa_consent_at IS NULL THEN
    RAISE EXCEPTION 'PDPA_CONSENT_REQUIRED: user % has no recorded PDPA consent', v_customer_user_id;
  END IF;

  -- 7. Normalize incoming provider status
  v_normalized_status := pg_catalog.lower(pg_catalog.btrim(p_status));

  IF v_normalized_status = 'paid' THEN
    v_mapped_status := 'paid';
  ELSIF v_normalized_status IN ('error', 'expired', 'failed') THEN
    v_mapped_status := 'failed';
  ELSIF v_normalized_status IN ('cancelled', 'released') THEN
    v_mapped_status := 'cancelled';
  ELSIF v_normalized_status = 'refunded' THEN
    v_mapped_status := 'refunded';
  ELSE
    v_mapped_status := 'pending';
  END IF;

  -- 8. Handle already-processed payments (idempotency)
  IF v_payment.processed_at IS NOT NULL THEN
    IF v_payment.status = 'paid' THEN
      IF v_mapped_status = 'refunded' THEN
        UPDATE public.chip_payments
        SET status = 'refunded',
            chip_status = p_status,
            updated_at = v_now
        WHERE id = v_payment.id;
        RETURN pg_catalog.jsonb_build_object('success', true, 'status', 'refunded');
      ELSE
        UPDATE public.chip_payments
        SET chip_purchase_id = COALESCE(chip_purchase_id, p_purchase_id),
            chip_status = p_status,
            updated_at = v_now
        WHERE id = v_payment.id;
        RETURN pg_catalog.jsonb_build_object('success', true, 'idempotent', true, 'status', 'paid');
      END IF;
    ELSIF v_payment.status = 'refunded' THEN
      RETURN pg_catalog.jsonb_build_object('success', true, 'idempotent', true, 'status', 'refunded');
    END IF;
  END IF;

  IF v_payment.status = 'paid' AND v_mapped_status <> 'refunded' THEN
    UPDATE public.chip_payments
    SET chip_purchase_id = COALESCE(chip_purchase_id, p_purchase_id),
        chip_status = p_status,
        updated_at = v_now
    WHERE id = v_payment.id;
    RETURN pg_catalog.jsonb_build_object('success', true, 'idempotent', true, 'status', 'paid');
  END IF;

  -- 9. Non-Paid transitions
  IF v_mapped_status <> 'paid' THEN
    UPDATE public.chip_payments
    SET chip_purchase_id = COALESCE(chip_purchase_id, p_purchase_id),
        chip_status = p_status,
        status = v_mapped_status,
        updated_at = v_now
    WHERE id = v_payment.id;
    RETURN pg_catalog.jsonb_build_object('success', true, 'status', v_mapped_status);
  END IF;

  -- 10. Verified PAID status
  IF p_is_test THEN
    UPDATE public.chip_payments
    SET chip_purchase_id = p_purchase_id,
        chip_status = p_status,
        status = 'paid',
        paid_at = COALESCE(paid_at, v_now),
        processed_at = COALESCE(processed_at, v_now),
        updated_at = v_now
    WHERE id = v_payment.id;

    RETURN pg_catalog.jsonb_build_object('success', true, 'test', true, 'status', 'paid');
  END IF;

  -- Determine plan duration and monthly rate
  IF p_amount_cents = 8000 THEN
    v_duration_interval := interval '180 days';
    v_monthly_rate := 10.00;
  ELSIF p_amount_cents IN (10000, 12000) THEN
    v_duration_interval := interval '365 days';
    v_monthly_rate := 10.00;
  ELSE
    v_duration_interval := interval '30 days';
    v_monthly_rate := 3.99;
  END IF;

  -- A. Subscription Period Update / Creation
  SELECT * INTO v_sub
  FROM public.subscriptions
  WHERE user_id = v_customer_user_id
  FOR UPDATE;

  IF v_sub.id IS NOT NULL THEN
    v_new_end := GREATEST(v_now, COALESCE(v_sub.current_period_end, v_now)) + v_duration_interval;

    UPDATE public.subscriptions
    SET status = 'active',
        current_period_end = v_new_end,
        past_due_since = NULL,
        profile_count = 1,
        monthly_amount = v_monthly_rate,
        updated_at = v_now
    WHERE id = v_sub.id;
  ELSE
    INSERT INTO public.subscriptions (
      id, user_id, status, current_period_end, phone_verified,
      past_due_since, profile_count, monthly_amount, created_at, updated_at
    ) VALUES (
      pg_catalog.gen_random_uuid(), v_customer_user_id, 'active',
      v_now + v_duration_interval, false, NULL, 1, v_monthly_rate, v_now, v_now
    )
    ON CONFLICT (user_id) DO UPDATE
    SET status = 'active',
        current_period_end = GREATEST(v_now, COALESCE(public.subscriptions.current_period_end, v_now)) + v_duration_interval,
        past_due_since = NULL,
        profile_count = 1,
        monthly_amount = v_monthly_rate,
        updated_at = v_now;
  END IF;

  -- B1. Sticker Activation if purpose = 'activation' (user entered an existing physical sticker PIN)
  IF v_payment.purpose = 'activation' THEN
    IF v_payment.chip_response IS NOT NULL AND v_payment.chip_response ? 'sticker_id' THEN
      v_sticker_id := (v_payment.chip_response->>'sticker_id')::uuid;
    END IF;

    IF v_sticker_id IS NULL THEN
      RAISE EXCEPTION 'STICKER_REQUIRED: activation payment % missing sticker_id in intent', p_payment_id;
    END IF;

    SELECT * INTO v_sticker
    FROM public.stickers
    WHERE id = v_sticker_id
    FOR UPDATE;

    IF v_sticker.id IS NULL THEN
      RAISE EXCEPTION 'STICKER_NOT_FOUND: sticker % does not exist', v_sticker_id;
    END IF;

    IF v_sticker.organization_id IS NOT NULL THEN
      RAISE EXCEPTION 'STICKER_NOT_B2C: sticker % is an organization sticker', v_sticker_id;
    END IF;

    IF v_sticker.status = 'activated' AND v_sticker.profile_id <> v_payment.profile_id THEN
      RAISE EXCEPTION 'STICKER_ALREADY_CLAIMED: sticker % is claimed by another profile', v_sticker_id;
    END IF;

    IF v_sticker.status NOT IN ('unclaimed', 'activated') THEN
      RAISE EXCEPTION 'STICKER_UNAVAILABLE: sticker % status is %', v_sticker_id, v_sticker.status;
    END IF;

    UPDATE public.stickers
    SET status = 'activated',
        profile_id = v_payment.profile_id,
        activated_at = COALESCE(activated_at, v_now)
    WHERE id = v_sticker.id;

  -- B2. Plan Checkout (purpose = 'subscription'): Auto-create 1 free pre-activated sticker + B2C print queue order
  ELSIF v_payment.purpose = 'subscription' AND v_payment.order_id IS NULL THEN
    SELECT id INTO v_existing_sticker_id
    FROM public.stickers
    WHERE profile_id = v_payment.profile_id
      AND organization_id IS NULL
      AND status IN ('activated', 'disabled')
    LIMIT 1;

    IF v_existing_sticker_id IS NULL THEN
      v_order_id := pg_catalog.gen_random_uuid();

      INSERT INTO public.orders (
        id, user_id, quantity, unit_price, total_price, status, shipping_address, channel, created_at, updated_at
      ) VALUES (
        v_order_id,
        v_customer_user_id,
        1,
        0.00,
        0.00,
        'paid',
        COALESCE(NULLIF(pg_catalog.btrim(v_payment.chip_response->>'shipping_address'), ''), 'Pending address'),
        'website',
        v_now,
        v_now
      );

      v_candidate_pin := NULL;
      FOR v_attempt IN 1..10 LOOP
        v_seed := pg_catalog.md5(pg_catalog.gen_random_uuid()::text || v_attempt::text);
        v_candidate_pin := 'JGA-';
        FOR v_i IN 0..3 LOOP
          v_byte := (('x' || pg_catalog.substr(v_seed, 1 + v_i * 2, 2))::bit(8)::int) % 32;
          v_candidate_pin := v_candidate_pin || pg_catalog.substr(v_chars, v_byte + 1, 1);
        END LOOP;

        IF NOT EXISTS (SELECT 1 FROM public.retired_sticker_identifiers WHERE pin = v_candidate_pin)
           AND NOT EXISTS (SELECT 1 FROM public.stickers WHERE pin = v_candidate_pin) THEN
          EXIT;
        END IF;
        v_candidate_pin := NULL;
      END LOOP;

      IF v_candidate_pin IS NULL THEN
        RAISE EXCEPTION 'STICKER_PIN_EXHAUSTED: unable to allocate unique sticker PIN';
      END IF;

      INSERT INTO public.stickers (
        id, pin, status, profile_id, order_id, activated_at, print_status, created_at
      ) VALUES (
        pg_catalog.gen_random_uuid(),
        v_candidate_pin,
        'activated',
        v_payment.profile_id,
        v_order_id,
        v_now,
        'unprinted',
        v_now
      );
    END IF;
  END IF;

  -- C. Mark Payment Ledger Row Processed
  UPDATE public.chip_payments
  SET chip_purchase_id = p_purchase_id,
      chip_status = p_status,
      status = 'paid',
      order_id = COALESCE(order_id, v_order_id),
      paid_at = COALESCE(paid_at, v_now),
      processed_at = COALESCE(processed_at, v_now),
      updated_at = v_now
  WHERE id = v_payment.id;

  RETURN pg_catalog.jsonb_build_object(
    'success', true,
    'live', true,
    'status', 'paid',
    'order_id', v_order_id,
    'sticker_pin', v_candidate_pin
  );
END;
$function$;
