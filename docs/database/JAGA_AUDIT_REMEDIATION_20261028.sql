-- ============================================================================
-- JAGA 2.0 AUDIT REMEDIATION — FINAL CONSOLIDATED DATABASE HANDOFF
-- Review date: 2026-10-28
-- Target: Supabase PostgreSQL (Malaysia Production Schema)
-- Status: REVIEW ONLY. NOT APPLIED TO PRODUCTION SUPABASE YET.
-- ============================================================================
-- Prerequisites & Verification Checklist:
-- 1. Founder Identity: Verified public.users.id = '5a0674fb-e556-43b5-b752-e1f982577515'
--    and auth.users.id = '5a0674fb-e556-43b5-b752-e1f982577515' (tharshannrao@gmail.com).
--    Table uses public_user_id and auth_user_id. Empty registry fails closed.
-- 2. Organization Deletion: Supports agreed simple Master Admin permanent deletion
--    without blocking on workers, legacy qr_stickers, quotations, or field collections.
--    Unrelated customer accounts, medical profiles, and financial ledgers are preserved.
-- 3. Privileges: Grants necessary table, schema, and function rights to service_role
--    for all SECURITY INVOKER functions.
-- 4. Subscriptions: Unique constraint on subscriptions(user_id) confirmed. Status check
--    constraint updated to accept 'active','past_due','cancelled','suspended','revoked'.
-- 5. Registration & Consent: Handled idempotently without duplicate-key errors.
-- 6. Compatibility: Fully compatible with existing CHIP reconciliation functions,
--    Supabase Auth triggers (protect_user_admin_flag, handle_new_user), and RLS.
-- 7. Safety & Rollback: Fully idempotent, single-transaction BEGIN...COMMIT, rerun safe.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. FOREIGN KEY NULLABILITY & SUBSCRIPTION CONSTRAINTS
-- ----------------------------------------------------------------------------
-- Ensure foreign-key target columns are nullable so records can be detached without FK or NOT NULL violations
ALTER TABLE IF EXISTS public.quotations ALTER COLUMN organization_id DROP NOT NULL;
ALTER TABLE IF EXISTS public.field_collections ALTER COLUMN organization_id DROP NOT NULL;

-- Update subscriptions status check constraint explicitly to include suspended and revoked (fails explicitly on invalid rows)
ALTER TABLE public.subscriptions DROP CONSTRAINT IF EXISTS subscriptions_status_check;
ALTER TABLE public.subscriptions ADD CONSTRAINT subscriptions_status_check
  CHECK (status IN ('active', 'past_due', 'cancelled', 'suspended', 'revoked'));

-- Ensure unique constraint on subscriptions(user_id)
CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_user_id_unique ON public.subscriptions(user_id);

-- ----------------------------------------------------------------------------
-- 2. LEAST-PRIVILEGE SERVICE_ROLE PERMISSIONS FOR SECURITY INVOKER FUNCTIONS
-- ----------------------------------------------------------------------------
-- Grant only specific required DML privileges to service_role; no TRUNCATE, REFERENCES or TRIGGER
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.organizations TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.profiles TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.stickers TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.quotations TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.field_collections TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.emergency_contacts TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.chip_payments TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.orders TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.users TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.subscriptions TO service_role;
GRANT SELECT, INSERT ON TABLE public.corporate_document_snapshots TO service_role;
GRANT SELECT, INSERT ON TABLE public.admin_audit_log TO service_role;
GRANT SELECT, INSERT ON TABLE public.user_consents TO service_role;
GRANT SELECT, INSERT ON TABLE public.scans TO service_role;
DO $$ BEGIN
  IF to_regclass('public.qr_stickers') IS NOT NULL THEN
    EXECUTE 'GRANT SELECT, UPDATE ON TABLE public.qr_stickers TO service_role';
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 3. MASTER ADMIN PRIVATE SCHEMA & FOUNDER BINDING
-- ----------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS jaga_master_private;
REVOKE ALL ON SCHEMA jaga_master_private FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA jaga_master_private TO service_role;

CREATE TABLE IF NOT EXISTS jaga_master_private.founder_identity (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  public_user_id uuid NOT NULL UNIQUE REFERENCES public.users(id),
  auth_user_id uuid NOT NULL UNIQUE
);
REVOKE ALL ON jaga_master_private.founder_identity FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON jaga_master_private.founder_identity TO service_role;
ALTER TABLE jaga_master_private.founder_identity ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_identity_read ON jaga_master_private.founder_identity;
CREATE POLICY service_identity_read ON jaga_master_private.founder_identity FOR SELECT TO service_role USING(true);

-- OWNER-ONLY PROVISIONING SNIPPET (Apply after verified identity confirmation):
-- Verified Founder: Tharshann Rao (tharshannrao@gmail.com)
-- public.users.id: '5a0674fb-e556-43b5-b752-e1f982577515'
-- auth.users.id:   '5a0674fb-e556-43b5-b752-e1f982577515'
--
-- INSERT INTO jaga_master_private.founder_identity (public_user_id, auth_user_id)
-- VALUES ('5a0674fb-e556-43b5-b752-e1f982577515', '5a0674fb-e556-43b5-b752-e1f982577515')
-- ON CONFLICT (singleton) DO UPDATE SET
--   public_user_id = EXCLUDED.public_user_id,
--   auth_user_id = EXCLUDED.auth_user_id;

CREATE OR REPLACE FUNCTION public.jaga_master_assert_actor(p_actor uuid, p_actor_auth uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
BEGIN
  IF current_user <> 'service_role' OR coalesce(auth.role(), '') <> 'service_role'
    OR NOT EXISTS (
      SELECT 1 FROM jaga_master_private.founder_identity f
      JOIN public.users u ON u.id = f.public_user_id
      WHERE f.singleton
        AND f.public_user_id = p_actor
        AND f.auth_user_id = p_actor_auth
        AND u.is_admin IS TRUE
        AND (u.id = f.auth_user_id OR u.auth_user_id = f.auth_user_id)
    ) THEN
    RAISE EXCEPTION 'Verified founder service context required' USING ERRCODE = '42501';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.jaga_master_security_capabilities()
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
BEGIN
  IF current_user <> 'service_role' OR coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Service-only operation' USING ERRCODE = '42501';
  END IF;
  RETURN jsonb_build_object('version', 1, 'founderBound', EXISTS (
    SELECT 1 FROM jaga_master_private.founder_identity f
    JOIN public.users u ON u.id = f.public_user_id
    WHERE f.singleton AND u.is_admin IS TRUE
      AND (u.id = f.auth_user_id OR u.auth_user_id = f.auth_user_id)
  ));
END $$;

-- ----------------------------------------------------------------------------
-- 4. MASTER ADMIN SUBSCRIPTION ADJUSTMENT & LIFECYCLE
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.jaga_master_adjust_subscription(
  p_actor uuid, p_actor_auth uuid, p_user uuid, p_action text, p_days integer,
  p_expiry timestamptz, p_reason text, p_request_id uuid, p_expected_updated_at timestamptz
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp
SET lock_timeout = '3s' SET statement_timeout = '10s' AS $$
DECLARE
  s public.subscriptions; previous jsonb; replay jsonb; request jsonb; result jsonb;
  ending timestamptz; state text; source text; rate numeric; due timestamptz; existing boolean;
BEGIN
  PERFORM public.jaga_master_assert_actor(p_actor, p_actor_auth);
  IF nullif(btrim(p_reason), '') IS NULL OR length(p_reason) > 1000 OR p_request_id IS NULL THEN
    RAISE EXCEPTION 'Reason and request ID required';
  END IF;
  IF p_action IS NULL OR p_action NOT IN (
    'grant_annual','grant_monthly','grant_complimentary','custom_duration',
    'activate','extend_days','shorten_days','correct_expiry','suspend','revoke'
  ) THEN
    RAISE EXCEPTION 'Invalid action';
  END IF;
  IF p_action IN ('grant_complimentary','custom_duration','extend_days','shorten_days')
    AND (p_days IS NULL OR p_days < 1 OR p_days > 3650) THEN
    RAISE EXCEPTION 'Invalid duration';
  END IF;
  IF p_action = 'correct_expiry' AND (p_expiry IS NULL OR NOT isfinite(p_expiry)) THEN
    RAISE EXCEPTION 'Invalid expiry';
  END IF;
  request := jsonb_build_object('user', p_user, 'action', p_action, 'days', p_days, 'expiry', p_expiry, 'reason', p_reason, 'expected_updated_at', p_expected_updated_at);
  PERFORM pg_advisory_xact_lock(hashtextextended('jaga-master-request:' || p_request_id, 0));
  SELECT details INTO replay FROM public.admin_audit_log
    WHERE action = 'master_admin_subscription_adjust' AND details->>'request_id' = p_request_id::text;
  IF replay IS NOT NULL THEN
    IF replay->'request' <> request OR replay->>'actor_id' <> p_actor::text THEN
      RAISE EXCEPTION 'Idempotency conflict';
    END IF;
    RETURN replay->'result';
  END IF;
  PERFORM 1 FROM public.users WHERE id = p_user AND coalesce(is_org_placeholder, false) IS FALSE FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found'; END IF;
  SELECT * INTO s FROM public.subscriptions WHERE user_id = p_user FOR UPDATE;
  existing := FOUND;
  IF (existing AND s.updated_at IS DISTINCT FROM p_expected_updated_at)
     OR (NOT existing AND p_expected_updated_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Stale entitlement; refresh before retrying';
  END IF;
  previous := CASE WHEN existing THEN to_jsonb(s) ELSE NULL END;
  IF NOT existing AND p_action IN ('shorten_days','suspend','revoke','extend_days') THEN
    RAISE EXCEPTION 'No existing entitlement';
  END IF;
  ending := coalesce(s.current_period_end, now());
  state := coalesce(s.status, 'active');
  rate := coalesce(s.monthly_amount, 3.99);
  due := s.past_due_since;
  source := 'admin_grant';
  CASE p_action
    WHEN 'grant_annual' THEN
      ending := greatest(ending, now()) + interval '365 days';
      rate := 39.90; state := 'active'; due := NULL;
    WHEN 'grant_monthly' THEN
      ending := greatest(ending, now()) + interval '30 days';
      rate := 3.99; state := 'active'; due := NULL;
    WHEN 'grant_complimentary' THEN
      ending := greatest(ending, now()) + make_interval(days => p_days);
      rate := CASE WHEN p_days = 365 THEN 39.90 ELSE 0 END;
      source := 'complimentary_grant'; state := 'active'; due := NULL;
    WHEN 'custom_duration' THEN
      ending := now() + make_interval(days => p_days);
      state := 'active'; due := NULL;
    WHEN 'activate' THEN
      ending := CASE WHEN ending <= now() THEN now() + interval '30 days' ELSE ending END;
      state := 'active'; due := NULL;
    WHEN 'extend_days' THEN
      ending := greatest(ending, now()) + make_interval(days => p_days);
      state := 'active'; due := NULL;
    WHEN 'shorten_days' THEN
      ending := ending - make_interval(days => p_days);
      state := CASE WHEN ending <= now() THEN 'past_due' ELSE state END;
      due := CASE WHEN ending <= now() THEN ending ELSE due END;
    WHEN 'correct_expiry' THEN
      ending := p_expiry;
      state := CASE WHEN ending <= now() THEN 'past_due' ELSE 'active' END;
      due := CASE WHEN ending <= now() THEN ending ELSE NULL END;
    WHEN 'suspend' THEN state := 'suspended';
    WHEN 'revoke' THEN state := 'revoked';
  END CASE;
  IF existing THEN
    UPDATE public.subscriptions SET status = state, current_period_end = ending, monthly_amount = rate,
      past_due_since = due, entitlement_source = source, admin_notes = p_reason, updated_at = clock_timestamp()
      WHERE id = s.id RETURNING * INTO s;
  ELSE
    INSERT INTO public.subscriptions(user_id, status, current_period_end, monthly_amount, past_due_since, entitlement_source, payment_status, admin_notes)
      VALUES(p_user, state, ending, rate, due, source, 'no_payment', p_reason) RETURNING * INTO s;
  END IF;
  result := jsonb_build_object('success', true, 'subscription', to_jsonb(s), 'paymentCollectedCents', 0);
  INSERT INTO public.admin_audit_log(admin_user_id, action, target_user_id, details) VALUES(p_actor, 'master_admin_subscription_adjust', p_user,
    jsonb_build_object('actor_id', p_actor, 'actor_role', 'master_admin', 'target_entity', 'subscription', 'target_id', p_user,
      'request_id', p_request_id, 'request', request, 'reason', p_reason, 'previous_values', previous, 'result', result,
      'payment_collected_cents', 0, 'reference_price_cents', CASE WHEN p_action = 'grant_annual' THEN 3990 ELSE (rate * 100)::integer END,
      'coverage_days', CASE WHEN p_action = 'grant_annual' THEN 365 ELSE p_days END, 'grace_days', CASE WHEN rate = 39.90 THEN 30 ELSE 14 END));
  RETURN result;
END $$;

CREATE OR REPLACE FUNCTION public.jaga_master_organization_lifecycle(
  p_actor uuid, p_actor_auth uuid, p_organization uuid, p_action text,
  p_confirm_name text, p_reason text, p_request_id uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp
SET lock_timeout = '3s' SET statement_timeout = '10s' AS $$
DECLARE o public.organizations; replay jsonb; result jsonb; request jsonb; prior_status text;
BEGIN
  PERFORM public.jaga_master_assert_actor(p_actor, p_actor_auth);
  IF p_action IS NULL OR p_action NOT IN ('archive', 'restore') OR nullif(btrim(p_reason), '') IS NULL
    OR length(p_reason) > 1000 OR p_request_id IS NULL THEN RAISE EXCEPTION 'Invalid lifecycle request'; END IF;
  request := jsonb_build_object('organization', p_organization, 'action', p_action, 'name', p_confirm_name, 'reason', p_reason);
  PERFORM pg_advisory_xact_lock(hashtextextended('jaga-master-request:' || p_request_id, 0));
  SELECT details INTO replay FROM public.admin_audit_log WHERE action = 'master_admin_organization_lifecycle'
    AND details->>'request_id' = p_request_id::text;
  IF replay IS NOT NULL THEN
    IF replay->'request' <> request OR replay->>'actor_id' <> p_actor::text THEN RAISE EXCEPTION 'Idempotency conflict'; END IF;
    RETURN replay->'result';
  END IF;
  SELECT * INTO STRICT o FROM public.organizations WHERE id = p_organization FOR UPDATE;
  IF p_confirm_name IS DISTINCT FROM o.name THEN RAISE EXCEPTION 'Organization name confirmation mismatch'; END IF;
  IF p_action = 'archive' THEN
    UPDATE public.organizations SET status = 'archived' WHERE id = o.id;
    result := jsonb_build_object('success', true, 'organization', to_jsonb(o) || '{"status":"archived"}'::jsonb);
  ELSE
    IF o.status <> 'archived' THEN RAISE EXCEPTION 'Only an archived organization can be restored'; END IF;
    SELECT details #>> '{previous_values,status}' INTO prior_status FROM public.admin_audit_log
      WHERE action = 'master_admin_organization_lifecycle' AND details->>'target_id' = o.id::text
      AND details #>> '{request,action}' = 'archive' AND details #>> '{previous_values,status}' <> 'archived'
      ORDER BY created_at DESC LIMIT 1;
    prior_status := CASE WHEN prior_status IN ('active', 'suspended', 'ended') THEN prior_status ELSE 'suspended' END;
    UPDATE public.organizations SET status = prior_status WHERE id = o.id;
    result := jsonb_build_object('success', true, 'organization', to_jsonb(o) || jsonb_build_object('status', prior_status));
  END IF;
  INSERT INTO public.admin_audit_log(admin_user_id, action, details) VALUES (p_actor, 'master_admin_organization_lifecycle',
    jsonb_build_object('actor_id', p_actor, 'actor_role', 'master_admin', 'target_entity', 'organization', 'target_id', o.id,
      'request_id', p_request_id, 'request', request, 'reason', p_reason, 'previous_values', to_jsonb(o), 'result', result));
  RETURN result;
END $$;

-- ----------------------------------------------------------------------------
-- 5. B2B ORGANIZATION DELETION (AGREED SIMPLE MASTER ADMIN WORKFLOW)
-- ----------------------------------------------------------------------------
-- Inspection and permanent deletion supporting organizations with workers,
-- legacy QR assignments (qr_stickers), quotations, and operational records.
-- Preserves independent user accounts in users, emergency medical profiles,
-- and financial records (chip_payments, quotations, orders, corporate snapshots).
CREATE OR REPLACE FUNCTION public.jaga_master_organization_deletion_plan(p_organization uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp
SET lock_timeout = '3s' SET statement_timeout = '10s' AS $$
DECLARE
  report jsonb; profiles_plan jsonb; stickers_plan jsonb; steps jsonb := '[]';
  blockers jsonb := '[]'; dependency record; n bigint; archived bigint;
  preserved bigint; ids jsonb; fingerprint jsonb := '[]';
  o public.organizations; additional bigint := 0; legacy_qr_count bigint := 0;
BEGIN
  IF current_user <> 'service_role' OR coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Service-only operation' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO STRICT o FROM public.organizations WHERE id = p_organization;
  SELECT jsonb_build_object('success', true, 'organization', to_jsonb(o), 'canArchive', true,
    'workersCount', (SELECT count(*) FROM public.profiles WHERE organization_id = o.id),
    'stickersCount', (SELECT count(*) FROM public.stickers WHERE organization_id = o.id OR profile_id IN (SELECT id FROM public.profiles WHERE organization_id = o.id)),
    'quotationsCount', (SELECT count(*) FROM public.quotations WHERE organization_id = o.id),
    'fieldCollectionsCount', (SELECT count(*) FROM public.field_collections WHERE organization_id = o.id),
    'documentsCount', (SELECT count(*) FROM public.corporate_document_snapshots WHERE
      snapshot #>> '{document,legal,organizationId}' = o.id::text OR
      snapshot #>> '{document,workforce,organizationReference}' = o.id::text OR
      snapshot #>> '{document,legal,values,organization_name}' = o.name OR
      split_part(snapshot #>> '{document,recipient}', E'\n', 1) = o.name),
    'paymentsCount', (SELECT count(*) FROM public.chip_payments WHERE organization_id = o.id OR profile_id IN (SELECT id FROM public.profiles WHERE organization_id = o.id)),
    'ordersCount', (SELECT count(*) FROM public.orders WHERE id IN (
      SELECT order_id FROM public.stickers WHERE organization_id = o.id OR profile_id IN (SELECT id FROM public.profiles WHERE organization_id = o.id)
      UNION SELECT order_id FROM public.chip_payments WHERE organization_id = o.id)),
    'auditRecordsRetained', (SELECT count(*) FROM public.admin_audit_log WHERE details->>'target_id' = o.id::text)
  ) INTO report;

  SELECT coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'user', p.user_id,
    'updated', p.updated_at, 'archive', p.user_id IS NULL OR
      (u.is_org_placeholder IS TRUE AND u.auth_user_id IS NULL)) ORDER BY p.id), '[]')
    INTO profiles_plan FROM public.profiles p LEFT JOIN public.users u ON u.id = p.user_id
    WHERE p.organization_id = p_organization;

  -- If auth.users is accessible, an existing Auth identity overrides placeholder status to keep personal profiles intact
  IF to_regclass('auth.users') IS NOT NULL AND has_table_privilege(current_user, 'auth.users', 'SELECT') THEN
    SELECT coalesce(jsonb_agg(CASE WHEN EXISTS (SELECT 1 FROM auth.users a WHERE a.id = (v->>'user')::uuid)
      THEN jsonb_set(v, '{archive}', 'false') ELSE v END ORDER BY v->>'id'), '[]')
      INTO profiles_plan FROM jsonb_array_elements(profiles_plan) v;
  END IF;

  SELECT count(*) FILTER (WHERE (v->>'archive')::boolean), count(*) FILTER (WHERE NOT (v->>'archive')::boolean)
    INTO archived, preserved FROM jsonb_array_elements(profiles_plan) v;

  -- Stickers linked directly to organization or to archived profiles
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'profile', s.profile_id, 'status', s.status,
    'organization', s.organization_id, 'order', s.order_id) ORDER BY s.id), '[]') INTO stickers_plan
    FROM public.stickers s WHERE s.organization_id = p_organization OR
      (s.organization_id IS NULL AND s.profile_id IN
        (SELECT (v->>'id')::uuid FROM jsonb_array_elements(profiles_plan) v WHERE (v->>'archive')::boolean));

  -- Legacy QR stickers count
  IF to_regclass('public.qr_stickers') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM public.qr_stickers WHERE organization_id = $1 OR profile_id IN (SELECT id FROM public.profiles WHERE organization_id = $1)'
      INTO legacy_qr_count USING p_organization;
  END IF;

  steps := jsonb_build_array(
    jsonb_build_object('table', 'organizations', 'action', 'delete', 'count', 1, 'reason', 'organization_only'),
    jsonb_build_object('table', 'profiles', 'action', 'archive', 'count', archived, 'reason', 'withdraw_org_profiles'),
    jsonb_build_object('table', 'profiles', 'action', 'detach', 'count', archived + preserved, 'reason', 'remove_membership'),
    jsonb_build_object('table', 'profiles', 'action', 'preserve', 'count', preserved, 'reason', 'preserve_personal_profiles'),
    jsonb_build_object('table', 'users', 'action', 'preserve', 'count', (SELECT count(DISTINCT user_id) FROM public.profiles WHERE organization_id = p_organization), 'reason', 'preserve_accounts'),
    jsonb_build_object('table', 'stickers', 'action', 'revoke', 'count', jsonb_array_length(stickers_plan), 'reason', 'disable_qr'),
    jsonb_build_object('table', 'qr_stickers', 'action', 'revoke', 'count', legacy_qr_count, 'reason', 'disable_legacy_qr'),
    jsonb_build_object('table', 'quotations', 'action', 'retain', 'count', report->'quotationsCount', 'reason', 'detach_retain_quotes'),
    jsonb_build_object('table', 'field_collections', 'action', 'retain', 'count', report->'fieldCollectionsCount', 'reason', 'detach_retain_collections'),
    jsonb_build_object('table', 'chip_payments', 'action', 'retain', 'count', report->'paymentsCount', 'reason', 'detach_retain_payments'),
    jsonb_build_object('table', 'orders', 'action', 'retain', 'count', report->'ordersCount', 'reason', 'retain_evidence'),
    jsonb_build_object('table', 'corporate_document_snapshots', 'action', 'retain', 'count', report->'documentsCount', 'reason', 'immutable_documents'),
    jsonb_build_object('table', 'admin_audit_log', 'action', 'retain', 'count', report->'auditRecordsRetained', 'reason', 'retain_evidence'));

  -- Inspect foreign keys for unknown cascading relationships:
  FOR dependency IN
    SELECT c.conrelid::regclass AS relation, ns.nspname AS schema_name, t.relname AS table_name,
      a.attname AS column_name, a.attnotnull AS required, cardinality(c.conkey) AS width, c.conname,
      (SELECT attname FROM pg_attribute WHERE attrelid = c.confrelid AND attnum = c.confkey[1]) AS referenced_column,
      (SELECT string_agg(format('t.%I=o.%I', child.attname, parent.attname), ' AND ' ORDER BY pair.ordinality)
        FROM unnest(c.conkey, c.confkey) WITH ORDINALITY pair(child_key, parent_key, ordinality)
        JOIN pg_attribute child ON child.attrelid = c.conrelid AND child.attnum = pair.child_key
        JOIN pg_attribute parent ON parent.attrelid = c.confrelid AND parent.attnum = pair.parent_key) AS join_condition
    FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace ns ON ns.oid = t.relnamespace
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.contype = 'f' AND c.confrelid = 'public.organizations'::regclass ORDER BY c.conrelid, c.conname
  LOOP
    EXECUTE format('SELECT count(*), coalesce(jsonb_agg(to_jsonb(t)->''id'' ORDER BY to_jsonb(t)->>''id''), ''[]'') FROM %s t JOIN public.organizations o ON %s WHERE o.id = $1', dependency.relation, dependency.join_condition)
      INTO n, ids USING p_organization;
    fingerprint := fingerprint || jsonb_build_array(jsonb_build_object('constraint', dependency.conname, 'required', dependency.required, 'ids', ids));
    IF n = 0 THEN CONTINUE; END IF;
    -- Known supported relations are detached safely. Only truly unknown tables block deletion:
    IF dependency.schema_name <> 'public' OR dependency.table_name NOT IN ('profiles','stickers','qr_stickers','chip_payments','field_collections','quotations') THEN
      additional := additional + n;
      blockers := blockers || jsonb_build_array(jsonb_build_object('table', dependency.schema_name || '.' || dependency.table_name, 'column', dependency.column_name, 'count', n, 'reason', 'unknown_dependency'));
    END IF;
  END LOOP;

  -- Add fingerprint of known tables
  FOR dependency IN SELECT t.relname AS table_name
    FROM pg_class t JOIN pg_namespace ns ON ns.oid = t.relnamespace
    WHERE ns.nspname = 'public' AND t.relname IN ('chip_payments','field_collections','quotations') ORDER BY t.relname
  LOOP
    EXECUTE format('SELECT coalesce(jsonb_agg(id ORDER BY id), ''[]'') FROM public.%I WHERE organization_id = $1', dependency.table_name) INTO ids USING p_organization;
    fingerprint := fingerprint || jsonb_build_array(jsonb_build_object('table', dependency.table_name, 'ids', ids));
  END LOOP;

  report := report || jsonb_build_object(
    'planVersion', 2,
    'steps', steps,
    'blockers', blockers,
    'profiles', profiles_plan,
    'stickers', stickers_plan,
    'retainedReferences', fingerprint,
    'additionalDependenciesCount', additional,
    'canPermanentlyDelete', jsonb_array_length(blockers) = 0,
    'retentionReason', CASE WHEN jsonb_array_length(blockers) > 0 THEN 'Unknown dependencies must be reviewed before deletion' END
  );

  RETURN report || jsonb_build_object('previewToken', md5((report || jsonb_build_object('fk', fingerprint))::text));
END $$;

CREATE OR REPLACE FUNCTION public.jaga_master_organization_dependencies(p_organization uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
BEGIN
  RETURN public.jaga_master_organization_deletion_plan(p_organization);
END $$;

CREATE OR REPLACE FUNCTION public.jaga_master_delete_organization(
  p_actor uuid, p_actor_auth uuid, p_organization uuid, p_confirm_name text,
  p_reason text, p_request_id uuid, p_preview_token text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp
SET lock_timeout = '3s' SET statement_timeout = '10s' AS $$
DECLARE
  o public.organizations; plan jsonb; request jsonb; replay jsonb; result jsonb;
  item jsonb; dependency record; failed_table text; failed_constraint text; stage text := 'organizations';
BEGIN
  PERFORM public.jaga_master_assert_actor(p_actor, p_actor_auth);
  IF nullif(btrim(p_reason), '') IS NULL OR length(p_reason) > 1000 OR p_request_id IS NULL
    OR p_preview_token IS NULL OR p_preview_token !~ '^[a-f0-9]{32}$' THEN
    RETURN jsonb_build_object('success', false, 'code', 'DELETE_CONFIRMATION_REQUIRED');
  END IF;
  request := jsonb_build_object('organization', p_organization, 'name', p_confirm_name, 'reason', p_reason, 'preview', p_preview_token);
  PERFORM pg_advisory_xact_lock(hashtextextended('jaga-master-request:' || p_request_id, 0));
  SELECT details INTO replay FROM public.admin_audit_log WHERE action = 'master_admin_organization_delete_v2' AND details->>'request_id' = p_request_id::text;
  IF replay IS NOT NULL THEN
    IF replay->'request' <> request OR replay->>'actor_id' <> p_actor::text THEN
      RETURN jsonb_build_object('success', false, 'code', 'DELETE_REQUEST_CONFLICT');
    END IF;
    RETURN replay->'result';
  END IF;

  LOCK TABLE public.organizations, public.profiles, public.stickers, public.users,
    public.quotations, public.field_collections, public.chip_payments,
    public.orders, public.corporate_document_snapshots IN SHARE ROW EXCLUSIVE MODE;
  IF to_regclass('public.qr_stickers') IS NOT NULL THEN
    EXECUTE 'LOCK TABLE public.qr_stickers IN SHARE ROW EXCLUSIVE MODE';
  END IF;

  SELECT * INTO o FROM public.organizations WHERE id = p_organization FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'code', 'DELETE_NOT_FOUND'); END IF;
  IF p_confirm_name IS DISTINCT FROM o.name THEN RETURN jsonb_build_object('success', false, 'code', 'DELETE_NAME_MISMATCH'); END IF;

  plan := public.jaga_master_organization_deletion_plan(p_organization);
  IF plan->>'previewToken' IS DISTINCT FROM p_preview_token THEN
    RETURN jsonb_build_object('success', false, 'code', 'DELETE_PLAN_CHANGED', 'plan', plan);
  END IF;
  IF (plan->>'canPermanentlyDelete')::boolean IS NOT TRUE THEN
    RETURN jsonb_build_object('success', false, 'code', 'DELETE_DEPENDENCIES_BLOCKED', 'plan', plan);
  END IF;

  -- 1. Disable and detach stickers
  stage := 'stickers';
  FOR item IN SELECT value FROM jsonb_array_elements(plan->'stickers') LOOP
    UPDATE public.stickers SET organization_id = NULL, profile_id = NULL, status = 'disabled' WHERE id = (item->>'id')::uuid;
  END LOOP;
  IF to_regclass('public.qr_stickers') IS NOT NULL THEN
    UPDATE public.qr_stickers SET organization_id = NULL, profile_id = NULL, status = 'disabled' WHERE organization_id = p_organization;
  END IF;

  -- 2. Handle worker profiles safely: archive placeholders, detach personal accounts
  stage := 'profiles';
  FOR item IN SELECT value FROM jsonb_array_elements(plan->'profiles') LOOP
    IF (item->>'archive')::boolean THEN
      UPDATE public.profiles SET organization_id = NULL, is_active = false, is_hidden = true,
        deleted_at = coalesce(deleted_at, now()), updated_at = clock_timestamp() WHERE id = (item->>'id')::uuid;
    ELSE
      UPDATE public.profiles SET organization_id = NULL WHERE id = (item->>'id')::uuid;
    END IF;
  END LOOP;

  -- 3. Detach operational and financial memberships without destroying evidence
  FOR dependency IN SELECT unnest(ARRAY['chip_payments','field_collections','quotations']) AS relation LOOP
    stage := dependency.relation;
    IF to_regclass('public.' || dependency.relation) IS NOT NULL THEN
      EXECUTE format('UPDATE public.%I SET organization_id = NULL WHERE organization_id = $1', dependency.relation) USING p_organization;
    END IF;
  END LOOP;

  -- 4. Delete the organization
  stage := 'organizations';
  DELETE FROM public.organizations WHERE id = p_organization;
  result := jsonb_build_object('success', true, 'deletedOrganizationId', p_organization, 'steps', plan->'steps');

  -- 5. Record immutable Master Admin audit log
  stage := 'admin_audit_log';
  INSERT INTO public.admin_audit_log(admin_user_id, action, details) VALUES(p_actor, 'master_admin_organization_delete_v2',
    jsonb_build_object('actor_id', p_actor, 'actor_role', 'master_admin', 'target_id', p_organization,
      'request_id', p_request_id, 'request', request, 'reason', p_reason, 'previous_values', to_jsonb(o),
      'plan', plan, 'result', result));

  RETURN result;
EXCEPTION
  WHEN foreign_key_violation OR not_null_violation OR check_violation THEN
    GET STACKED DIAGNOSTICS failed_table = TABLE_NAME, failed_constraint = CONSTRAINT_NAME;
    RETURN jsonb_build_object('success', false, 'code', 'DELETE_CONSTRAINT_BLOCKED',
      'blockers', jsonb_build_array(jsonb_build_object('table', failed_table, 'constraint', failed_constraint, 'reason', 'constraint_review')));
  WHEN raise_exception THEN
    RETURN jsonb_build_object('success', false, 'code', 'DELETE_TRANSACTION_BLOCKED',
      'blockers', jsonb_build_array(jsonb_build_object('table', stage, 'reason', 'constraint_review')));
END $$;

-- ----------------------------------------------------------------------------
-- 6. ATOMIC ADMINISTRATIVE STATUS, REGISTRATION & CONSENT
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.jaga_admin_set_status(p_actor uuid, p_actor_auth uuid, p_target uuid, p_kind text, p_status text, p_request uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp
SET lock_timeout = '3s' SET statement_timeout = '10s' AS $$
DECLARE prior jsonb; result jsonb; replay jsonb; payload jsonb; s public.subscriptions; o public.orders;
BEGIN
  IF current_user <> 'service_role' OR coalesce(auth.role(), '') <> 'service_role' OR NOT EXISTS(
    SELECT 1 FROM public.users WHERE id = p_actor AND is_admin IS TRUE AND (id = p_actor_auth OR auth_user_id = p_actor_auth)) THEN
    RAISE EXCEPTION 'Verified administrative context required' USING ERRCODE = '42501'; END IF;
  IF p_request IS NULL THEN RAISE EXCEPTION 'Request ID required' USING ERRCODE = '22023'; END IF;
  payload := jsonb_build_object('target', p_target, 'kind', p_kind, 'status', p_status);
  PERFORM pg_advisory_xact_lock(hashtextextended('jaga-admin-status:' || p_request, 0));
  SELECT details INTO replay FROM public.admin_audit_log WHERE action = 'admin_status_change' AND details->>'request_id' = p_request::text;
  IF replay IS NOT NULL THEN
    IF replay->'request' <> payload OR replay->>'actor_id' <> p_actor::text THEN RAISE EXCEPTION 'Request conflict' USING ERRCODE = '40001'; END IF;
    RETURN replay->'result';
  END IF;
  IF p_kind = 'subscription' AND p_status IN ('active', 'past_due', 'cancelled', 'suspended', 'revoked') THEN
    PERFORM 1 FROM public.users WHERE id = p_target AND is_org_placeholder IS NOT TRUE FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Customer unavailable' USING ERRCODE = '22023'; END IF;
    SELECT * INTO s FROM public.subscriptions WHERE user_id = p_target FOR UPDATE;
    prior := to_jsonb(s);
    INSERT INTO public.subscriptions(user_id, status, current_period_end, past_due_since, entitlement_source, payment_status)
      VALUES(p_target, p_status, now() + interval '30 days', CASE WHEN p_status = 'past_due' THEN now() ELSE NULL END, 'admin_grant', 'no_payment')
    ON CONFLICT(user_id) DO UPDATE SET status = p_status,
      current_period_end = CASE WHEN p_status = 'active' THEN greatest(public.subscriptions.current_period_end, now() + interval '30 days') ELSE public.subscriptions.current_period_end END,
      past_due_since = CASE WHEN p_status = 'past_due' THEN coalesce(public.subscriptions.past_due_since, now()) WHEN p_status = 'active' THEN NULL ELSE public.subscriptions.past_due_since END,
      entitlement_source = 'admin_grant', updated_at = clock_timestamp()
    RETURNING * INTO s;
    result := jsonb_build_object('success', true, 'subscription', to_jsonb(s), 'paymentCollectedCents', 0);
  ELSIF p_kind = 'order' AND p_status IN ('pending', 'cancelled', 'shipped', 'delivered') THEN
    SELECT * INTO STRICT o FROM public.orders WHERE id = p_target FOR UPDATE;
    prior := to_jsonb(o);
    IF (p_status IN ('shipped', 'delivered') AND o.status NOT IN ('paid', 'shipped', 'delivered'))
      OR (p_status = 'pending' AND o.status NOT IN ('pending', 'cancelled')) THEN
      RAISE EXCEPTION 'Unsupported fulfillment transition' USING ERRCODE = '42501';
    END IF;
    UPDATE public.orders SET status = p_status, updated_at = clock_timestamp() WHERE id = p_target RETURNING * INTO o;
    result := jsonb_build_object('success', true, 'order', to_jsonb(o), 'paymentCollectedCents', 0, 'refundIssued', false);
  ELSE RAISE EXCEPTION 'Unsupported administrative transition' USING ERRCODE = '22023'; END IF;
  INSERT INTO public.admin_audit_log(admin_user_id, action, details) VALUES(p_actor, 'admin_status_change',
    jsonb_build_object('actor_id', p_actor, 'request_id', p_request, 'request', payload, 'previous_values', prior, 'result', result, 'payment_collected_cents', 0));
  RETURN result;
END $$;

CREATE OR REPLACE FUNCTION public.jaga_complete_registration(p_auth_user uuid, p_email text, p_full_name text, p_phone text, p_language text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp
SET lock_timeout = '3s' SET statement_timeout = '10s' AS $$
DECLARE u public.users;
BEGIN
  IF current_user <> 'service_role' OR coalesce(auth.role(), '') <> 'service_role' THEN RAISE EXCEPTION 'Service context required' USING ERRCODE = '42501'; END IF;
  IF p_auth_user IS NULL OR p_language NOT IN ('en', 'bm') OR length(p_full_name) > 200 OR length(p_phone) > 64 THEN RAISE EXCEPTION 'Invalid account details' USING ERRCODE = '22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('jaga-registration:' || p_auth_user, 0));
  SELECT * INTO u FROM public.users WHERE id = p_auth_user OR auth_user_id = p_auth_user FOR UPDATE;
  IF FOUND THEN
    -- Complete partial registration if profile fields were empty or unlinked
    UPDATE public.users SET
      auth_user_id = coalesce(auth_user_id, p_auth_user),
      full_name = CASE WHEN nullif(btrim(full_name), '') IS NULL THEN p_full_name ELSE full_name END,
      phone = CASE WHEN nullif(btrim(phone), '') IS NULL THEN p_phone ELSE phone END,
      email = CASE WHEN nullif(btrim(email), '') IS NULL THEN p_email ELSE email END
    WHERE id = u.id RETURNING * INTO u;
  ELSE
    INSERT INTO public.users(id, auth_user_id, email, full_name, phone, is_admin, is_org_placeholder)
      VALUES(p_auth_user, p_auth_user, p_email, p_full_name, p_phone, false, false)
    ON CONFLICT (id) DO UPDATE SET
      auth_user_id = coalesce(public.users.auth_user_id, p_auth_user),
      full_name = CASE WHEN nullif(btrim(public.users.full_name), '') IS NULL THEN EXCLUDED.full_name ELSE public.users.full_name END,
      phone = CASE WHEN nullif(btrim(public.users.phone), '') IS NULL THEN EXCLUDED.phone ELSE public.users.phone END,
      email = CASE WHEN nullif(btrim(public.users.email), '') IS NULL THEN EXCLUDED.email ELSE public.users.email END
    RETURNING * INTO u;
  END IF;
  -- Never alter existing admin/identity/consent/medical information during recovery.
  IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id = u.id AND deleted_at IS NULL) THEN
    INSERT INTO public.profiles(user_id, blood_type, allergies, conditions, medications, language_preference, organ_donor)
      VALUES(u.id, 'Unknown', '', '', '', p_language, false);
  END IF;
  RETURN jsonb_build_object('success', true, 'user', to_jsonb(u));
END $$;

CREATE OR REPLACE FUNCTION public.jaga_save_profile_contacts(p_user uuid, p_profile uuid, p_patch jsonb, p_contacts jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp
SET lock_timeout = '3s' SET statement_timeout = '10s' AS $$
DECLARE p public.profiles; contact jsonb; changes public.profiles; k text; s public.subscriptions;
BEGIN
  IF current_user <> 'service_role' OR coalesce(auth.role(), '') <> 'service_role' THEN RAISE EXCEPTION 'Service context required' USING ERRCODE = '42501'; END IF;
  IF jsonb_typeof(p_patch) IS DISTINCT FROM 'object' OR jsonb_typeof(p_contacts) IS DISTINCT FROM 'array'
    OR jsonb_array_length(p_contacts) > 10 OR p_user IS NULL OR p_profile IS NULL THEN RAISE EXCEPTION 'Invalid payload' USING ERRCODE = '22023'; END IF;
  FOR k IN SELECT jsonb_object_keys(p_patch) LOOP
    IF k NOT IN ('blood_type','allergies','conditions','medications','organ_donor','doctor_contact','language_preference','is_active','is_hidden','visible_fields','profile_label',
      'medical_insurance_provider','medical_insurance_policy_number','medical_insurance_hotline','vehicle_insurance_provider','vehicle_insurance_policy_number','vehicle_insurance_hotline')
      THEN RAISE EXCEPTION 'Invalid profile field' USING ERRCODE = '22023'; END IF;
    IF k IN ('is_active','is_hidden','organ_donor') AND jsonb_typeof(p_patch->k) <> 'boolean' THEN RAISE EXCEPTION 'Invalid boolean' USING ERRCODE = '22023'; END IF;
  END LOOP;
  PERFORM 1 FROM public.users WHERE id = p_user FOR UPDATE;
  SELECT * INTO STRICT p FROM public.profiles WHERE id = p_profile AND user_id = p_user AND deleted_at IS NULL FOR UPDATE;
  SELECT * INTO s FROM public.subscriptions WHERE user_id = p_user FOR UPDATE;
  IF s.status IN ('cancelled','suspended','revoked') OR (s.current_period_end IS NOT NULL AND s.current_period_end +
      CASE WHEN s.monthly_amount = 39.90 THEN interval '30 days' ELSE interval '14 days' END <= now()) THEN
    RAISE EXCEPTION 'Entitlement does not permit editing' USING ERRCODE = '42501';
  END IF;
  FOR contact IN SELECT value FROM jsonb_array_elements(p_contacts) LOOP
    IF jsonb_typeof(contact) <> 'object' OR jsonb_typeof(contact->'name') IS DISTINCT FROM 'string'
      OR nullif(btrim(contact->>'name'), '') IS NULL OR length(contact->>'name') > 200
      OR jsonb_typeof(contact->'phone') IS DISTINCT FROM 'string' OR nullif(btrim(contact->>'phone'), '') IS NULL
      OR length(contact->>'phone') > 64 OR contact ?| ARRAY['id','profile_id'] THEN RAISE EXCEPTION 'Invalid contact' USING ERRCODE = '22023'; END IF;
  END LOOP;
  changes := jsonb_populate_record(p, p_patch);
  UPDATE public.profiles SET blood_type = changes.blood_type, allergies = changes.allergies, conditions = changes.conditions,
    medications = changes.medications, organ_donor = changes.organ_donor, doctor_contact = changes.doctor_contact,
    language_preference = changes.language_preference, is_active = changes.is_active, is_hidden = changes.is_hidden,
    visible_fields = changes.visible_fields, profile_label = changes.profile_label,
    medical_insurance_provider = changes.medical_insurance_provider, medical_insurance_policy_number = changes.medical_insurance_policy_number,
    medical_insurance_hotline = changes.medical_insurance_hotline, vehicle_insurance_provider = changes.vehicle_insurance_provider,
    vehicle_insurance_policy_number = changes.vehicle_insurance_policy_number, vehicle_insurance_hotline = changes.vehicle_insurance_hotline,
    updated_at = clock_timestamp() WHERE id = p.id;
  DELETE FROM public.emergency_contacts WHERE profile_id = p.id;
  INSERT INTO public.emergency_contacts(profile_id, name, phone, relationship, priority_order)
    SELECT p.id, v->>'name', v->>'phone', coalesce(v->>'relationship', 'Contact'), ordinality::integer
    FROM jsonb_array_elements(p_contacts) WITH ORDINALITY c(v, ordinality);
  RETURN jsonb_build_object('success', true);
END $$;

CREATE OR REPLACE FUNCTION public.jaga_record_user_consent(p_user uuid, p_language text, p_version text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp
SET lock_timeout = '3s' SET statement_timeout = '10s' AS $$
DECLARE stamp timestamptz := clock_timestamp(); u public.users;
BEGIN
  IF current_user <> 'service_role' OR coalesce(auth.role(), '') <> 'service_role' THEN RAISE EXCEPTION 'Service context required' USING ERRCODE = '42501'; END IF;
  IF p_language NOT IN ('en', 'bm') OR p_version IS DISTINCT FROM '1.0' THEN RAISE EXCEPTION 'Invalid consent version' USING ERRCODE = '22023'; END IF;
  SELECT * INTO STRICT u FROM public.users WHERE id = p_user FOR UPDATE;
  IF u.pdpa_consent_version = p_version AND u.pdpa_consent_at IS NOT NULL AND u.emergency_contact_consent_at IS NOT NULL
    AND EXISTS(SELECT 1 FROM public.user_consents WHERE user_id = p_user AND consent_type = 'medical_profile_disclosure' AND consent_version = p_version)
    AND EXISTS(SELECT 1 FROM public.user_consents WHERE user_id = p_user AND consent_type = 'emergency_contacts_permission' AND consent_version = p_version) THEN
    RETURN jsonb_build_object('success', true, 'user', to_jsonb(u), 'pdpa_consent_at', u.pdpa_consent_at);
  END IF;
  -- Idempotently insert missing consent audit rows without duplicate-record errors
  INSERT INTO public.user_consents(user_id, consent_type, consent_version, language, consented_at)
  SELECT p_user, c_type, p_version, p_language, stamp
  FROM unnest(ARRAY['medical_profile_disclosure', 'emergency_contacts_permission']) AS c_type
  WHERE NOT EXISTS (
    SELECT 1 FROM public.user_consents
    WHERE user_id = p_user AND consent_type = c_type AND consent_version = p_version
  );
  UPDATE public.users SET
    pdpa_consent_at = coalesce(pdpa_consent_at, stamp),
    pdpa_consent_version = coalesce(pdpa_consent_version, p_version),
    pdpa_consent_lang = coalesce(pdpa_consent_lang, p_language),
    emergency_contact_consent_at = coalesce(emergency_contact_consent_at, stamp)
  WHERE id = p_user RETURNING * INTO u;
  RETURN jsonb_build_object('success', true, 'user', to_jsonb(u), 'pdpa_consent_at', u.pdpa_consent_at);
END $$;

CREATE OR REPLACE FUNCTION public.jaga_record_emergency_scan(p_profile uuid, p_scan uuid, p_ip text, p_user_agent text, p_latitude double precision DEFAULT NULL, p_longitude double precision DEFAULT NULL, p_location_shared boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp
SET lock_timeout = '3s' SET statement_timeout = '5s' AS $$
DECLARE p public.profiles; latest timestamptz; total bigint; located boolean; cooldown boolean; suppressed boolean;
BEGIN
  IF current_user <> 'service_role' OR coalesce(auth.role(), '') <> 'service_role' THEN RAISE EXCEPTION 'Service context required' USING ERRCODE = '42501'; END IF;
  IF p_scan IS NULL OR p_profile IS NULL OR length(p_ip) > 64 OR length(p_user_agent) > 512
    OR abs(coalesce(p_latitude, 0)) > 90 OR abs(coalesce(p_longitude, 0)) > 180 THEN RAISE EXCEPTION 'Invalid scan' USING ERRCODE = '22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('jaga-scan-ip:' || p_ip, 0));
  IF (SELECT count(*) FROM public.scans WHERE ip_address = p_ip AND scanned_at > now() - interval '1 minute') >= 30 THEN
    RETURN jsonb_build_object('success', false, 'code', 'SCAN_RATE_LIMITED', 'recorded', false);
  END IF;
  SELECT * INTO p FROM public.profiles WHERE id = p_profile FOR UPDATE;
  IF NOT FOUND OR p.deleted_at IS NOT NULL OR p.is_hidden IS TRUE OR p.is_active IS FALSE THEN
    RETURN jsonb_build_object('success', true, 'recorded', false, 'withdrawn', true);
  END IF;
  IF EXISTS(SELECT 1 FROM public.scans WHERE id = p_scan) THEN RAISE EXCEPTION 'Scan ID already used' USING ERRCODE = '23505'; END IF;
  SELECT max(scanned_at), count(*), coalesce(bool_or(location_shared), false) INTO latest, total, located FROM public.scans
    WHERE profile_id = p_profile AND scanned_at >= now() - interval '24 hours';
  cooldown := coalesce(latest > now() - interval '30 minutes', false);
  suppressed := total >= 5 AND NOT located;
  INSERT INTO public.scans(id, profile_id, scanned_at, ip_address, user_agent, latitude, longitude, location_shared, email_sent, sms_sent, alert_suppressed)
    VALUES(p_scan, p_profile, clock_timestamp(), p_ip, p_user_agent, p_latitude, p_longitude, coalesce(p_location_shared, false), false, false, cooldown OR suppressed);
  RETURN jsonb_build_object('success', true, 'recorded', true, 'cooldownActive', cooldown, 'alertSuppressed', suppressed);
END $$;

CREATE INDEX IF NOT EXISTS jaga_scans_profile_time ON public.scans(profile_id, scanned_at DESC);
CREATE INDEX IF NOT EXISTS jaga_scans_ip_time ON public.scans(ip_address, scanned_at DESC);

-- ----------------------------------------------------------------------------
-- 7. MASTER ADMIN UNIVERSAL SUBSCRIPTION DIRECTORY
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.jaga_master_subscription_directory(p_actor uuid, p_actor_auth uuid, p_query text, p_status text, p_limit integer, p_offset integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp
SET statement_timeout = '10s' AS $$
DECLARE result jsonb;
BEGIN
  PERFORM public.jaga_master_assert_actor(p_actor, p_actor_auth);
  IF p_limit NOT BETWEEN 1 AND 100 OR p_offset < 0 OR length(p_query) > 200 OR p_status NOT IN
    ('all','active','no_subscription','past_due','grace_period','expired','cancelled','suspended','revoked') THEN RAISE EXCEPTION 'Invalid directory filter' USING ERRCODE = '22023'; END IF;
  WITH customers AS (
    SELECT u.id AS uid, u.full_name, u.email, u.phone, u.created_at AS registered,
      s.*, CASE WHEN s.id IS NULL THEN 'no_subscription'
      WHEN s.status NOT IN ('active', 'past_due') THEN s.status
      WHEN (s.status = 'past_due' OR s.current_period_end <= now()) THEN
        CASE WHEN coalesce(CASE WHEN s.current_period_end <= now() THEN s.current_period_end ELSE s.past_due_since END, 'infinity') +
          CASE WHEN s.monthly_amount = 39.90 THEN interval '30 days' ELSE interval '14 days' END <= now() THEN 'expired' ELSE 'grace_period' END
      ELSE s.status END AS effective,
      CASE WHEN s.monthly_amount = 39.90 THEN 30 ELSE 14 END AS grace
    FROM public.users u LEFT JOIN public.subscriptions s ON s.user_id = u.id
    WHERE u.is_org_placeholder IS NOT TRUE AND (p_query = '' OR position(lower(p_query) in lower(coalesce(u.full_name, '') || ' ' || coalesce(u.email, '') || ' ' || coalesce(u.phone, '') || ' ' || u.id::text)) > 0)
  ), filtered AS (
    SELECT * FROM customers WHERE p_status = 'all' OR effective = p_status OR (p_status = 'past_due' AND effective = 'grace_period')
  ), page AS (
    SELECT * FROM filtered ORDER BY registered DESC, uid LIMIT p_limit OFFSET p_offset
  ), enriched AS (
    SELECT jsonb_build_object('id', p.id, 'userId', uid, 'userName', coalesce(full_name, 'Customer'), 'userEmail', coalesce(email, ''), 'userPhone', coalesce(phone, ''),
      'registeredAt', registered, 'status', coalesce(status, 'no_subscription'), 'effectiveStatus', effective, 'currentPeriodEnd', current_period_end,
      'daysRemaining', CASE WHEN current_period_end IS NULL THEN 0 ELSE ceil(extract(epoch FROM current_period_end - now()) / 86400) END,
      'monthlyAmount', coalesce(monthly_amount, 0), 'pastDueSince', past_due_since, 'isInGracePeriod', effective = 'grace_period', 'graceDays', grace,
      'graceDaysPassed', greatest(0, floor(extract(epoch FROM now() - coalesce(current_period_end, past_due_since)) / 86400)),
      'gracePeriodDay', CASE WHEN effective IN ('expired', 'grace_period') THEN greatest(0, floor(extract(epoch FROM now() - coalesce(current_period_end, past_due_since)) / 86400)) ELSE NULL END,
      'entitlementSource', CASE WHEN p.id IS NULL THEN 'none' ELSE coalesce(entitlement_source, 'unknown') END,
      'paymentStatus', CASE WHEN EXISTS(SELECT 1 FROM public.chip_payments c WHERE c.user_id = uid AND c.environment = 'live' AND c.status = 'paid' AND c.processed_at IS NOT NULL) THEN 'paid'
        WHEN EXISTS(SELECT 1 FROM public.chip_payments c WHERE c.user_id = uid AND c.status = 'failed') THEN 'failed'
        WHEN EXISTS(SELECT 1 FROM public.chip_payments c WHERE c.user_id = uid) OR EXISTS(SELECT 1 FROM public.orders o WHERE o.user_id = uid) THEN 'unpaid' ELSE 'no_payment' END,
      'chipPayments', coalesce((SELECT jsonb_agg(to_jsonb(c)) FROM (SELECT id, environment, user_id, purpose, amount_cents, status, chip_purchase_id, processed_at, created_at
         FROM public.chip_payments WHERE user_id = uid ORDER BY created_at DESC LIMIT 10) c), '[]'),
      'adminNotes', admin_notes, 'createdAt', created_at, 'updatedAt', updated_at) AS record, registered, uid FROM page p
  ) SELECT jsonb_build_object('success', true, 'subscriptions', coalesce((SELECT jsonb_agg(record ORDER BY registered DESC, uid) FROM enriched), '[]'),
    'total', (SELECT count(*) FROM filtered), 'limit', p_limit, 'offset', p_offset) INTO result;
  RETURN result;
END $$;

-- ----------------------------------------------------------------------------
-- 8. SHARED ABUSE LIMITING CAPACITY
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS jaga_master_private.security_windows (
  scope text NOT NULL CHECK(scope IN ('pin', 'payment', 'field', 'admin_lookup')),
  key text NOT NULL CHECK(key ~ '^[a-f0-9]{64}$'),
  attempts integer NOT NULL CHECK(attempts > 0),
  until timestamptz NOT NULL,
  PRIMARY KEY(scope, key)
);
REVOKE ALL ON jaga_master_private.security_windows FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON jaga_master_private.security_windows TO service_role;
ALTER TABLE jaga_master_private.security_windows ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_windows ON jaga_master_private.security_windows;
CREATE POLICY service_windows ON jaga_master_private.security_windows TO service_role USING(true) WITH CHECK(true);
CREATE INDEX IF NOT EXISTS jaga_security_windows_expiry ON jaga_master_private.security_windows(until);

CREATE OR REPLACE FUNCTION public.jaga_allow_security_attempt(p_scope text, p_key text)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp
SET lock_timeout = '2s' SET statement_timeout = '3s' AS $$
DECLARE w jaga_master_private.security_windows; ceiling integer;
BEGIN
  IF current_user <> 'service_role' OR coalesce(auth.role(), '') <> 'service_role' THEN RAISE EXCEPTION 'Service context required' USING ERRCODE = '42501'; END IF;
  IF p_scope NOT IN ('pin', 'payment', 'field', 'admin_lookup') OR p_key !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid bucket' USING ERRCODE = '22023'; END IF;
  ceiling := CASE WHEN p_scope = 'admin_lookup' THEN 30 ELSE 10 END;
  PERFORM pg_advisory_xact_lock(hashtextextended('jaga-security-capacity', 0));
  DELETE FROM jaga_master_private.security_windows WHERE until <= now();
  SELECT * INTO w FROM jaga_master_private.security_windows WHERE scope = p_scope AND key = p_key FOR UPDATE;
  IF FOUND THEN
    IF w.attempts >= ceiling THEN RETURN false; END IF;
    UPDATE jaga_master_private.security_windows SET attempts = attempts + 1 WHERE scope = p_scope AND key = p_key;
  ELSE
    IF (SELECT count(*) FROM jaga_master_private.security_windows) >= 4096 THEN RETURN false; END IF;
    INSERT INTO jaga_master_private.security_windows(scope, key, attempts, until) VALUES(p_scope, p_key, 1, now() + interval '1 minute');
  END IF;
  RETURN true;
END $$;

-- ----------------------------------------------------------------------------
-- 9. SERVICE_ROLE FUNCTION EXECUTION PRIVILEGES
-- ----------------------------------------------------------------------------
-- Revoke all execute on target functions from public/clients
REVOKE ALL ON FUNCTION public.jaga_master_assert_actor(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.jaga_master_security_capabilities() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.jaga_master_organization_dependencies(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.jaga_master_organization_deletion_plan(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.jaga_master_delete_organization(uuid, uuid, uuid, text, text, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.jaga_master_organization_lifecycle(uuid, uuid, uuid, text, text, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.jaga_master_adjust_subscription(uuid, uuid, uuid, text, integer, timestamptz, text, uuid, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.jaga_admin_set_status(uuid, uuid, uuid, text, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.jaga_complete_registration(uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.jaga_save_profile_contacts(uuid, uuid, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.jaga_record_user_consent(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.jaga_record_emergency_scan(uuid, uuid, text, text, double precision, double precision, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.jaga_master_subscription_directory(uuid, uuid, text, text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.jaga_allow_security_attempt(text, text) FROM PUBLIC, anon, authenticated;

-- Grant execute to service_role only
GRANT EXECUTE ON FUNCTION public.jaga_master_assert_actor(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.jaga_master_security_capabilities() TO service_role;
GRANT EXECUTE ON FUNCTION public.jaga_master_organization_dependencies(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.jaga_master_organization_deletion_plan(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.jaga_master_delete_organization(uuid, uuid, uuid, text, text, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.jaga_master_organization_lifecycle(uuid, uuid, uuid, text, text, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.jaga_master_adjust_subscription(uuid, uuid, uuid, text, integer, timestamptz, text, uuid, timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.jaga_admin_set_status(uuid, uuid, uuid, text, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.jaga_complete_registration(uuid, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.jaga_save_profile_contacts(uuid, uuid, jsonb, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.jaga_record_user_consent(uuid, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.jaga_record_emergency_scan(uuid, uuid, text, text, double precision, double precision, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.jaga_master_subscription_directory(uuid, uuid, text, text, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.jaga_allow_security_attempt(text, text) TO service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
