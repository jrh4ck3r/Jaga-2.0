-- JAGA TECHNOLOGIES
-- CHIP Collect Physical Sticker Shop Order Reconciliation Migration
-- Implements atomic, secure order reconciliation for purpose = 'sticker'
-- Preserves existing subscription reconciliation (399 sen) untouched.

CREATE OR REPLACE FUNCTION public.jaga_chip_reconcile_order_payment(
  p_payment_id UUID,
  p_environment TEXT,
  p_purchase_id TEXT,
  p_status TEXT,
  p_amount_cents BIGINT,
  p_currency TEXT,
  p_brand_id TEXT,
  p_is_test BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_payment RECORD;
  v_order RECORD;
  v_customer_user_id UUID;
  v_pdpa_consent_at TIMESTAMPTZ;
  v_now TIMESTAMPTZ;
  v_mapped_status TEXT;
  v_normalized_status TEXT;
  v_i INT;
  v_candidate_pin TEXT;
  v_chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_pin_exists BOOLEAN;
  v_attempt INT;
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

  IF p_amount_cents IS NULL OR p_amount_cents <= 0 OR (p_amount_cents % 500) <> 0 THEN
    RAISE EXCEPTION 'INVALID_ARGUMENT: p_amount_cents must be a positive multiple of 500 (got %)', p_amount_cents;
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

  -- Validate provider test/live flag matches requested environment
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

  IF v_payment.purpose <> 'sticker' THEN
    RAISE EXCEPTION 'PURPOSE_MISMATCH: ledger purpose=% is not sticker', v_payment.purpose;
  END IF;

  IF v_payment.order_id IS NULL THEN
    RAISE EXCEPTION 'ORDER_REQUIRED: sticker payment % has no order_id', p_payment_id;
  END IF;

  -- Verify ledger row parameters match callback parameters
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

  IF v_pdpa_consent_at IS NULL THEN
    RAISE EXCEPTION 'PDPA_CONSENT_REQUIRED: user % has no recorded PDPA consent', v_customer_user_id;
  END IF;

  -- 4. Lock and validate order record
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = v_payment.order_id
  FOR UPDATE;

  IF v_order.id IS NULL THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND: order % does not exist', v_payment.order_id;
  END IF;

  IF v_order.user_id <> v_customer_user_id THEN
    RAISE EXCEPTION 'ORDER_OWNERSHIP_MISMATCH: order % does not belong to user %', v_order.id, v_customer_user_id;
  END IF;

  IF (ROUND(v_order.total_price * 100))::bigint <> p_amount_cents THEN
    RAISE EXCEPTION 'ORDER_AMOUNT_MISMATCH: order total=% does not match payment=%', v_order.total_price, p_amount_cents;
  END IF;

  IF (v_order.quantity * 500)::bigint <> p_amount_cents THEN
    RAISE EXCEPTION 'ORDER_QUANTITY_MISMATCH: order quantity=% price=% does not match %', v_order.quantity, v_order.unit_price, p_amount_cents;
  END IF;

  -- 5. Normalize incoming provider status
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

  -- 6. Handle already-processed payments (IDEMPOTENCY & STATE INTEGRITY)
  IF v_payment.processed_at IS NOT NULL THEN
    IF v_payment.status = 'paid' THEN
      IF v_mapped_status = 'refunded' THEN
        UPDATE public.chip_payments
        SET status = 'refunded',
            chip_status = p_status,
            updated_at = v_now
        WHERE id = v_payment.id;

        UPDATE public.orders
        SET status = 'cancelled',
            updated_at = v_now
        WHERE id = v_order.id;

        RETURN pg_catalog.jsonb_build_object('success', true, 'status', 'refunded', 'order_id', v_order.id);
      ELSE
        -- Idempotent replay: retain paid status without duplicate fulfillment
        UPDATE public.chip_payments
        SET chip_purchase_id = COALESCE(chip_purchase_id, p_purchase_id),
            chip_status = p_status,
            updated_at = v_now
        WHERE id = v_payment.id;

        RETURN pg_catalog.jsonb_build_object('success', true, 'idempotent', true, 'status', 'paid', 'order_id', v_order.id);
      END IF;
    ELSIF v_payment.status = 'refunded' THEN
      RETURN pg_catalog.jsonb_build_object('success', true, 'idempotent', true, 'status', 'refunded', 'order_id', v_order.id);
    END IF;
  END IF;

  -- If payment is currently marked paid, do not allow non-refund status to regress it
  IF v_payment.status = 'paid' AND v_mapped_status <> 'refunded' THEN
    UPDATE public.chip_payments
    SET chip_purchase_id = COALESCE(chip_purchase_id, p_purchase_id),
        chip_status = p_status,
        updated_at = v_now
    WHERE id = v_payment.id;
    RETURN pg_catalog.jsonb_build_object('success', true, 'idempotent', true, 'status', 'paid', 'order_id', v_order.id);
  END IF;

  -- 7. Handle Non-Paid transitions (failed, cancelled, pending, refunded)
  IF v_mapped_status <> 'paid' THEN
    UPDATE public.chip_payments
    SET chip_purchase_id = COALESCE(chip_purchase_id, p_purchase_id),
        chip_status = p_status,
        status = v_mapped_status,
        updated_at = v_now
    WHERE id = v_payment.id;

    IF v_mapped_status IN ('failed', 'cancelled') AND v_order.status = 'pending' THEN
      UPDATE public.orders
      SET status = 'cancelled',
          updated_at = v_now
      WHERE id = v_order.id;
    END IF;

    RETURN pg_catalog.jsonb_build_object('success', true, 'status', v_mapped_status, 'order_id', v_order.id);
  END IF;

  -- 8. Handle Verified PAID Status
  -- TEST MODE ISOLATION:
  IF p_is_test THEN
    -- TEST MODE: Update order and ledger status to paid; NEVER insert stickers into inventory or generate real fulfillment obligation!
    UPDATE public.orders
    SET status = 'paid',
        updated_at = v_now
    WHERE id = v_order.id;

    UPDATE public.chip_payments
    SET chip_purchase_id = p_purchase_id,
        chip_status = p_status,
        status = 'paid',
        paid_at = COALESCE(paid_at, v_now),
        processed_at = COALESCE(processed_at, v_now),
        chip_response = jsonb_set(COALESCE(chip_response, '{}'::jsonb), '{test_order}', 'true'::jsonb),
        updated_at = v_now
    WHERE id = v_payment.id;

    RETURN pg_catalog.jsonb_build_object('success', true, 'test', true, 'status', 'paid', 'order_id', v_order.id);
  END IF;

  -- LIVE MODE FULFILLMENT:
  UPDATE public.orders
  SET status = 'paid',
      updated_at = v_now
  WHERE id = v_order.id;

  -- Generate stickers for the paid order
  FOR v_i IN 1 .. v_order.quantity LOOP
    v_attempt := 0;
    LOOP
      v_attempt := v_attempt + 1;
      IF v_attempt > 20 THEN
        RAISE EXCEPTION 'PIN_GENERATION_FAILED: could not generate unique pin after 20 attempts';
      END IF;

      v_candidate_pin := 'JGA-' ||
        substr(v_chars, ((get_byte(gen_random_bytes(1), 0) % 30) + 1), 1) ||
        substr(v_chars, ((get_byte(gen_random_bytes(1), 0) % 30) + 1), 1) ||
        substr(v_chars, ((get_byte(gen_random_bytes(1), 0) % 30) + 1), 1) ||
        substr(v_chars, ((get_byte(gen_random_bytes(1), 0) % 30) + 1), 1);

      -- Check retired and existing stickers
      SELECT EXISTS (
        SELECT 1 FROM public.retired_sticker_identifiers WHERE pin = v_candidate_pin
        UNION ALL
        SELECT 1 FROM public.stickers WHERE pin = v_candidate_pin
      ) INTO v_pin_exists;

      IF NOT v_pin_exists THEN
        INSERT INTO public.stickers (
          id, pin, status, order_id, print_status, created_at
        ) VALUES (
          gen_random_uuid(), v_candidate_pin, 'unclaimed', v_order.id, 'unprinted', v_now
        );
        EXIT;
      END IF;
    END LOOP;
  END LOOP;

  UPDATE public.chip_payments
  SET chip_purchase_id = p_purchase_id,
      chip_status = p_status,
      status = 'paid',
      paid_at = COALESCE(paid_at, v_now),
      processed_at = COALESCE(processed_at, v_now),
      updated_at = v_now
  WHERE id = v_payment.id;

  RETURN pg_catalog.jsonb_build_object('success', true, 'live', true, 'status', 'paid', 'order_id', v_order.id);
END;
$$;

REVOKE ALL ON FUNCTION public.jaga_chip_reconcile_order_payment(UUID, TEXT, TEXT, TEXT, BIGINT, TEXT, TEXT, BOOLEAN) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.jaga_chip_reconcile_order_payment(UUID, TEXT, TEXT, TEXT, BIGINT, TEXT, TEXT, BOOLEAN) FROM anon;
REVOKE ALL ON FUNCTION public.jaga_chip_reconcile_order_payment(UUID, TEXT, TEXT, TEXT, BIGINT, TEXT, TEXT, BOOLEAN) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.jaga_chip_reconcile_order_payment(UUID, TEXT, TEXT, TEXT, BIGINT, TEXT, TEXT, BOOLEAN) TO service_role;

-- Update capability probe to also assert reconcile_order_payment
CREATE OR REPLACE FUNCTION public.jaga_chip_payment_capabilities()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_has_payments_table boolean;
  v_has_events_table boolean;
  v_has_reconcile_func boolean;
  v_has_order_reconcile_func boolean;
  v_payments_rls boolean;
  v_events_rls boolean;
  v_client_privileges boolean;
BEGIN
  -- 1. Verify chip_payments table exists
  SELECT EXISTS (
    SELECT 1 FROM pg_catalog.pg_tables 
    WHERE schemaname = 'public' AND tablename = 'chip_payments'
  ) INTO v_has_payments_table;

  -- 2. Verify chip_webhook_events table exists
  SELECT EXISTS (
    SELECT 1 FROM pg_catalog.pg_tables 
    WHERE schemaname = 'public' AND tablename = 'chip_webhook_events'
  ) INTO v_has_events_table;

  -- 3. Verify reconcile functions exist
  SELECT EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'jaga_chip_reconcile_payment'
  ) INTO v_has_reconcile_func;

  SELECT EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'jaga_chip_reconcile_order_payment'
  ) INTO v_has_order_reconcile_func;

  -- 4. Verify RLS is enabled on both tables
  SELECT COALESCE(rowsecurity, false) INTO v_payments_rls
  FROM pg_catalog.pg_tables
  WHERE schemaname = 'public' AND tablename = 'chip_payments';

  SELECT COALESCE(rowsecurity, false) INTO v_events_rls
  FROM pg_catalog.pg_tables
  WHERE schemaname = 'public' AND tablename = 'chip_webhook_events';

  -- 5. Verify anon and authenticated roles have NO privileges on chip_payments or chip_webhook_events
  SELECT (
    pg_catalog.has_table_privilege('anon', 'public.chip_payments', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
    OR pg_catalog.has_table_privilege('authenticated', 'public.chip_payments', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
    OR pg_catalog.has_table_privilege('anon', 'public.chip_webhook_events', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
    OR pg_catalog.has_table_privilege('authenticated', 'public.chip_webhook_events', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
  ) INTO v_client_privileges;

  IF NOT (v_has_payments_table AND v_has_events_table AND v_has_reconcile_func AND v_has_order_reconcile_func AND v_payments_rls AND v_events_rls AND NOT v_client_privileges) THEN
    RAISE EXCEPTION 'PAYMENT_DATABASE_NOT_READY: Capability verification failed (payments=%, events=%, func=%, order_func=%, rls1=%, rls2=%, client_priv=%)',
      v_has_payments_table, v_has_events_table, v_has_reconcile_func, v_has_order_reconcile_func, v_payments_rls, v_events_rls, v_client_privileges;
  END IF;

  RETURN pg_catalog.jsonb_build_object('version', 1, 'atomic_fulfilment', true, 'order_atomic_fulfilment', true);
END;
$$;

REVOKE ALL ON FUNCTION public.jaga_chip_payment_capabilities() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.jaga_chip_payment_capabilities() FROM anon;
REVOKE ALL ON FUNCTION public.jaga_chip_payment_capabilities() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.jaga_chip_payment_capabilities() TO service_role;
