-- ==============================================================================
-- JAGA 2.0 — FINAL DATABASE SECURITY HARDENING MIGRATION (CORRECTED)
-- Project: Jaga.my (Reference: zcaanqfmmhdfulcbnbel)
-- Target Engine: PostgreSQL 17 (Supabase Managed)
-- Status: REVIEW-ONLY MIGRATION CANDIDATE (DO NOT EXECUTE WITHOUT FOUNDER APPROVAL)
-- Author: Lead PostgreSQL Security Engineer (Antigravity)
-- Revision Date: October 14, 2026
-- ==============================================================================
--
-- ARCHITECTURAL PREREQUISITES & VERIFIED BASELINE ASSUMPTIONS:
-- 1. Applied database contains public tables:
--    users, profiles, emergency_contacts, orders, stickers, subscriptions,
--    organizations, field_collections, quotations, sticker_lookup_audit,
--    admin_audit_log, scans, user_consents, and view qr_stickers.
-- 2. Standard Supabase roles exist: postgres, anon, authenticated, service_role.
-- 3. Application server uses service_role key for backend Express operations.
-- 4. Frontend uses anon/authenticated key for auth, user profile, and consent upserts.
-- 5. Existing user privacy withdrawals (is_hidden, is_active, deleted_at) are
--    preserved intact without modification to any existing customer rows.
--
-- REMEDIATION SCOPE (CORRECTED):
-- FIX 1: Complete isolation of B2B and audit tables (organizations, field_collections,
--        quotations, sticker_lookup_audit, admin_audit_log) to service_role only.
-- FIX 2: Restrict physical QR sticker view (qr_stickers) to prevent anonymous PIN dumping.
-- FIX 3: Restrict orders table: revoke client INSERT/UPDATE/DELETE; preserve owner SELECT.
-- FIX 4: Defense-in-depth privilege revocation on subscriptions table.
-- FIX 5: Comprehensive enumeration and lockdown of ALL privileged RPC overloads
--        to service_role only, with restricted search_path = public, pg_temp.
-- FIX 6: Redefine protect_user_admin_flag() as SECURITY INVOKER to enforce admin, auth_user_id,
--        and identity column protection on BOTH INSERT and UPDATE. Eliminates all
--        SECURITY DEFINER current_user bypasses; forces is_admin=false on client INSERT.
--
-- FAILURE/ROLLBACK CONSIDERATIONS:
-- A secure, non-regressive recovery plan is documented in JAGA_SUPABASE_RELEASE_PLAN.md.
-- If any statement in this migration fails, the entire transaction rolls back cleanly.
-- ==============================================================================

BEGIN;

-- Strict timeouts to prevent locking table access during production traffic
SET LOCAL statement_timeout = '15s';
SET LOCAL lock_timeout = '3s';

-- ------------------------------------------------------------------------------
-- 0. ENVIRONMENT & ROLE INTEGRITY GUARD
-- ------------------------------------------------------------------------------
DO $guard$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role' AND rolbypassrls) THEN
    RAISE EXCEPTION 'Prerequisite check failed: service_role with bypassrls does not exist.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    RAISE EXCEPTION 'Prerequisite check failed: authenticated role does not exist.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    RAISE EXCEPTION 'Prerequisite check failed: anon role does not exist.';
  END IF;
  IF pg_has_role('anon', 'service_role', 'SET')
     OR pg_has_role('authenticated', 'service_role', 'SET') THEN
    RAISE EXCEPTION 'Client role can select service_role: role membership must be corrected before execution';
  END IF;
  IF to_regprocedure('public.activate_sticker(text,uuid,uuid)') IS NULL
     OR to_regprocedure('public.handle_new_user()') IS NULL
     OR to_regprocedure('public.approve_field_collection(uuid,text,text,text,text,text,text,text,text,text,text,text,text,text,text,text)') IS NULL THEN
    RAISE EXCEPTION 'Required application RPC/signup signature is missing; migration aborted';
  END IF;
END;
$guard$;

-- ==============================================================================
-- FIX 1: ISOLATE INTERNAL B2B & AUDIT TABLES
-- ==============================================================================
-- These tables contain sensitive workforce medical data, organization records,
-- commercial quotes, and security audit logs. They must only be accessed by
-- the Express backend using service_role, never directly over PostgREST by clients.

-- 1.1 organizations
DROP POLICY IF EXISTS "Service role access on organizations" ON public.organizations;
REVOKE ALL PRIVILEGES ON TABLE public.organizations FROM PUBLIC, anon, authenticated;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.organizations TO service_role;

-- 1.2 field_collections
DROP POLICY IF EXISTS "Service role access on field_collections" ON public.field_collections;
REVOKE ALL PRIVILEGES ON TABLE public.field_collections FROM PUBLIC, anon, authenticated;
ALTER TABLE public.field_collections ENABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.field_collections TO service_role;

-- 1.3 quotations
DROP POLICY IF EXISTS "Service role access on quotations" ON public.quotations;
REVOKE ALL PRIVILEGES ON TABLE public.quotations FROM PUBLIC, anon, authenticated;
ALTER TABLE public.quotations ENABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.quotations TO service_role;

-- 1.4 sticker_lookup_audit
DROP POLICY IF EXISTS "Service role access on sticker_lookup_audit" ON public.sticker_lookup_audit;
REVOKE ALL PRIVILEGES ON TABLE public.sticker_lookup_audit FROM PUBLIC, anon, authenticated;
ALTER TABLE public.sticker_lookup_audit ENABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.sticker_lookup_audit TO service_role;

-- 1.5 admin_audit_log
REVOKE ALL PRIVILEGES ON TABLE public.admin_audit_log FROM PUBLIC, anon, authenticated;
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.admin_audit_log TO service_role;

-- Table REVOKE does not remove independent column grants.
DO $column_grants$
DECLARE c record;
BEGIN
  FOR c IN SELECT t.relname,a.attname FROM pg_class t
    JOIN pg_namespace n ON n.oid=t.relnamespace
    JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum>0 AND NOT a.attisdropped
    WHERE n.nspname='public' AND t.relname IN ('organizations','field_collections',
      'quotations','sticker_lookup_audit','admin_audit_log','qr_stickers','orders','subscriptions')
  LOOP
    IF c.relname IN ('orders','subscriptions') THEN
      EXECUTE format('REVOKE INSERT (%I), UPDATE (%I) ON public.%I FROM PUBLIC, anon, authenticated',
        c.attname,c.attname,c.relname);
    ELSE
      EXECUTE format('REVOKE SELECT (%I), INSERT (%I), UPDATE (%I), REFERENCES (%I) ON public.%I FROM PUBLIC, anon, authenticated',
        c.attname,c.attname,c.attname,c.attname,c.relname);
    END IF;
  END LOOP;
END;
$column_grants$;

-- Clean up any lingering permissive policies for client roles on internal B2B tables
DO $cleanup_b2b_policies$
DECLARE
  pol record;
BEGIN
  FOR pol IN 
    SELECT schemaname, tablename, policyname 
    FROM pg_policies 
    WHERE schemaname = 'public' 
      AND tablename IN ('organizations', 'field_collections', 'quotations', 'sticker_lookup_audit', 'admin_audit_log')
      AND (roles && ARRAY['public', 'anon', 'authenticated']::name[])
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END;
$cleanup_b2b_policies$;

-- ==============================================================================
-- FIX 2: SECURE PHYSICAL QR STICKER VIEW (qr_stickers)
-- ==============================================================================
-- The view public.qr_stickers previously lacked security_invoker, executing as
-- view owner (postgres) and allowing anonymous callers to download all PIN codes.

REVOKE ALL PRIVILEGES ON TABLE public.qr_stickers FROM PUBLIC, anon, authenticated;
ALTER VIEW public.qr_stickers SET (security_invoker = true);
GRANT SELECT ON public.qr_stickers TO service_role;

-- ==============================================================================
-- FIX 3: PREVENT FORGED PAID ORDERS ON orders TABLE
-- ==============================================================================
-- Drop client INSERT policy that permitted creating pre-paid orders without payment.
-- Legitimate order creation is performed exclusively by /api/shop/checkout (service_role).
-- Authenticated users retain SELECT to view their own purchase history.

DROP POLICY IF EXISTS "Users can insert own orders" ON public.orders;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.orders FROM PUBLIC, anon, authenticated;

-- Ensure owner SELECT policy is preserved
DO $orders_policy$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' AND tablename = 'orders' AND policyname = 'Users can view own orders'
  ) THEN
    CREATE POLICY "Users can view own orders" ON public.orders
      FOR SELECT TO authenticated
      USING (auth.uid() = user_id);
  END IF;
END;
$orders_policy$;

GRANT SELECT ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

-- ==============================================================================
-- FIX 4: DEFENSE-IN-DEPTH PRIVILEGE REVOCATION ON subscriptions
-- ==============================================================================
-- Client writes are currently blocked by RLS default-deny. Explicitly revoke
-- table-level mutation privileges so clients cannot write even if a policy is added.

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.subscriptions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.subscriptions TO authenticated;
GRANT ALL ON public.subscriptions TO service_role;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

-- ==============================================================================
-- FIX 5: LOCK DOWN ALL PRIVILEGED RPC OVERLOADS
-- ==============================================================================
-- Revoke direct PostgREST execution by anon and authenticated on all administrative,
-- activation, and approval functions. Grant execute strictly to service_role.
-- Dynamically targets EVERY overload matching function names, plus explicit static targets.
-- Sets restricted search_path = public, pg_temp.

DO $revoke_all_rpc_overloads$
DECLARE
  fn record;
BEGIN
  FOR fn IN
    SELECT p.oid, p.oid::regprocedure AS signature, p.proname
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'activate_sticker',
        'approve_field_collection',
        'deactivate_sticker',
        'reactivate_sticker',
        'toggle_profile_status',
        'handle_new_user',
        'protect_user_admin_flag',
        'rls_auto_enable',
        'set_updated_at'
      )
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', fn.signature);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn.signature);
    EXECUTE format('ALTER FUNCTION %s SET search_path = public, pg_temp', fn.signature);
  END LOOP;
END;
$revoke_all_rpc_overloads$;

-- All existing signatures are handled by the catalog loop above. Optional legacy
-- signatures must not abort execution solely because they do not exist.

-- ==============================================================================
-- FIX 6: HARDEN USER ADMIN & IDENTITY COLUMN PRIVILEGE ESCALATION
-- ==============================================================================
-- Replaces vulnerable protect_user_admin_flag() with a verified implementation:
-- 1. Only the explicitly selected service_role database role can alter privileged flags.
--    Uses the permission-controlled request database role, not pooled session identity.
--    Does NOT permit authenticated users (even existing admins) to alter admin flags
--    directly from client-side browser sessions; server-side API mediation is required.
-- 2. On INSERT:
--    - Silently forces NEW.is_admin := false
--    - Silently forces NEW.is_org_placeholder := false
--    - Validates NEW.id against auth.uid() when present and binds the mapping.
--    - Subjectless Auth-trigger inserts can create only canonical non-admin users.
--    Preserves same-user registration/upserts and explicit PDPA consent fields.
-- 3. On UPDATE:
--    - Blocks protected flag/ID changes; only NULL-to-canonical mapping bootstrap
--      is allowed, never a foreign Auth identity or replacement of a mapping.
-- 4. No SQL Editor session-user exception. Privileged writes require service_role.

-- Narrow audit ledger: no medical/contact payload or credentials.
CREATE TABLE IF NOT EXISTS public.user_security_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  target_user_id uuid NOT NULL,
  database_role text NOT NULL,
  caller_user_id uuid,
  operation text NOT NULL,
  before_flags jsonb,
  after_flags jsonb NOT NULL
);
ALTER TABLE public.user_security_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_security_audit FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.user_security_audit TO service_role;

CREATE OR REPLACE FUNCTION public.protect_user_admin_flag()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, pg_temp
AS $func$
DECLARE
  v_request_role text := COALESCE(current_setting('role', true), 'none');
  v_is_service_role boolean;
  v_caller uuid := auth.uid();
BEGIN
  -- PostgREST selects the verified JWT's database role with SET LOCAL ROLE.
  -- Unlike session_user or SECURITY DEFINER current_user, this setting preserves
  -- the selected request role inside nested signup/approval functions.
  -- Selecting service_role requires database SET permission; JWT/GUC strings alone
  -- never authorize this trigger. No postgres/null-subject bypass exists.
  v_is_service_role := v_request_role = 'service_role';
  -- Direct service-role SQL sessions must also explicitly SET LOCAL ROLE
  -- service_role. No effective function-owner identity grants an exception.

  IF TG_OP = 'INSERT' AND NOT v_is_service_role THEN
    NEW.is_admin := false;
    NEW.is_org_placeholder := false;
    IF v_caller IS NOT NULL THEN
      IF NEW.id IS DISTINCT FROM v_caller THEN
        RAISE EXCEPTION 'Unauthorized: signup identity does not match authenticated caller';
      END IF;
      NEW.auth_user_id := v_caller;
    ELSE
      -- Auth's SECURITY DEFINER signup trigger can insert without a JWT subject.
      -- This permits only nonprivileged canonical identity, not trusted admin work.
      IF NEW.auth_user_id IS NOT NULL AND NEW.auth_user_id IS DISTINCT FROM NEW.id THEN
        RAISE EXCEPTION 'Unauthorized: noncanonical signup identity';
      END IF;
      NEW.auth_user_id := NEW.id;
    END IF;
  ELSIF TG_OP = 'UPDATE' AND NOT v_is_service_role THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.is_admin IS DISTINCT FROM OLD.is_admin
       OR NEW.is_org_placeholder IS DISTINCT FROM OLD.is_org_placeholder THEN
      RAISE EXCEPTION 'Unauthorized: protected user flags require audited server administration';
    END IF;
    IF NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id THEN
      -- Narrow canonical bootstrap used by handle_new_user ON CONFLICT.
      -- users.id already maps this identity in the application; this cannot link
      -- another Auth identity or rebind a pre-existing mapping.
      IF OLD.auth_user_id IS NOT NULL OR NEW.auth_user_id IS DISTINCT FROM OLD.id THEN
        RAISE EXCEPTION 'Unauthorized: immutable user identity mapping';
      END IF;
    END IF;
  END IF;

  IF v_is_service_role AND
    ((TG_OP = 'INSERT' AND (NEW.is_admin OR NEW.is_org_placeholder)) OR
     (TG_OP = 'UPDATE' AND (NEW.id IS DISTINCT FROM OLD.id
       OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id
       OR NEW.is_admin IS DISTINCT FROM OLD.is_admin
       OR NEW.is_org_placeholder IS DISTINCT FROM OLD.is_org_placeholder))) THEN
    INSERT INTO public.user_security_audit
      (target_user_id, database_role, caller_user_id, operation, before_flags, after_flags)
    VALUES (NEW.id, v_request_role, v_caller, TG_OP,
      CASE WHEN TG_OP='UPDATE' THEN jsonb_build_object('id',OLD.id,
        'auth_user_id',OLD.auth_user_id,'is_admin',OLD.is_admin,
        'is_org_placeholder',OLD.is_org_placeholder) ELSE NULL END,
      jsonb_build_object('id',NEW.id,'auth_user_id',NEW.auth_user_id,
        'is_admin',NEW.is_admin,'is_org_placeholder',NEW.is_org_placeholder));
  END IF;
  RETURN NEW;
END;
$func$;

-- Revoke direct execution of trigger function from clients
REVOKE EXECUTE ON FUNCTION public.protect_user_admin_flag() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.protect_user_admin_flag() TO service_role;

-- Bind trigger to BOTH INSERT and UPDATE on public.users
DROP TRIGGER IF EXISTS trg_protect_user_admin_flag ON public.users;
CREATE TRIGGER trg_protect_user_admin_flag
  BEFORE INSERT OR UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_user_admin_flag();

-- ==============================================================================
-- 7. EXPANDED PRE-COMMIT VERIFICATION ASSERTIONS
-- ==============================================================================
DO $verify$
DECLARE
  v_unwanted_grant_count int;
  v_unwanted_rpc_count int;
  relation_name text;
  role_name text;
  privilege_name text;
  fn record;
BEGIN
  -- Effective checks cover inherited privileges and independent column grants.
  FOREACH relation_name IN ARRAY ARRAY['organizations','field_collections',
    'quotations','sticker_lookup_audit','admin_audit_log','user_security_audit','qr_stickers'] LOOP
    FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
      IF has_table_privilege(role_name,format('public.%I',relation_name),'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
         OR has_any_column_privilege(role_name,format('public.%I',relation_name),'SELECT,INSERT,UPDATE') THEN
        RAISE EXCEPTION 'Effective client access remains on % for %',relation_name,role_name;
      END IF;
    END LOOP;
  END LOOP;
  FOREACH relation_name IN ARRAY ARRAY['orders','subscriptions'] LOOP
    FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
      IF has_table_privilege(role_name,format('public.%I',relation_name),'INSERT,UPDATE,DELETE,TRUNCATE')
         OR has_any_column_privilege(role_name,format('public.%I',relation_name),'INSERT,UPDATE') THEN
        RAISE EXCEPTION 'Effective client financial write remains on % for %',relation_name,role_name;
      END IF;
    END LOOP;
  END LOOP;
  FOR fn IN SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname IN ('activate_sticker','approve_field_collection',
      'deactivate_sticker','reactivate_sticker','toggle_profile_status','handle_new_user',
      'protect_user_admin_flag','rls_auto_enable','set_updated_at')
  LOOP
    IF has_function_privilege('anon',fn.oid,'EXECUTE')
       OR has_function_privilege('authenticated',fn.oid,'EXECUTE')
       OR NOT has_function_privilege('service_role',fn.oid,'EXECUTE') THEN
      RAISE EXCEPTION 'Unexpected effective RPC privileges on OID %',fn.oid;
    END IF;
  END LOOP;
  -- A comma-separated has_table_privilege list means ANY, not ALL.
  FOREACH relation_name IN ARRAY ARRAY['organizations','field_collections','quotations',
    'sticker_lookup_audit','admin_audit_log','orders','subscriptions'] LOOP
    FOREACH privilege_name IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE'] LOOP
      IF NOT has_table_privilege('service_role',format('public.%I',relation_name),privilege_name) THEN
        RAISE EXCEPTION 'Missing service_role % on %',privilege_name,relation_name;
      END IF;
    END LOOP;
  END LOOP;
  IF NOT has_table_privilege('service_role','public.user_security_audit','INSERT')
     OR NOT has_table_privilege('service_role','public.user_security_audit','SELECT') THEN
    RAISE EXCEPTION 'Security audit ledger inaccessible to service_role';
  END IF;
  -- 1. Confirm no client table privileges on internal B2B tables
  SELECT count(*) INTO v_unwanted_grant_count
  FROM information_schema.table_privileges
  WHERE table_schema = 'public'
    AND table_name IN ('organizations', 'field_collections', 'quotations', 'sticker_lookup_audit', 'admin_audit_log')
    AND grantee IN ('anon', 'authenticated', 'PUBLIC');

  IF v_unwanted_grant_count > 0 THEN
    RAISE EXCEPTION 'Post-migration assertion failed: % client grants remain on B2B/audit tables.', v_unwanted_grant_count;
  END IF;

  -- 2. Confirm no client SELECT on qr_stickers view
  IF has_table_privilege('anon', 'public.qr_stickers', 'SELECT') 
     OR has_table_privilege('authenticated', 'public.qr_stickers', 'SELECT') THEN
    RAISE EXCEPTION 'Post-migration assertion failed: qr_stickers SELECT privilege remains open to clients.';
  END IF;

  -- 3. Confirm no client INSERT or UPDATE on orders table
  IF has_table_privilege('anon', 'public.orders', 'INSERT') 
     OR has_table_privilege('authenticated', 'public.orders', 'INSERT')
     OR has_table_privilege('anon', 'public.orders', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.orders', 'UPDATE') THEN
    RAISE EXCEPTION 'Post-migration assertion failed: orders INSERT/UPDATE privilege remains open to clients.';
  END IF;

  -- 4. Confirm no client INSERT or UPDATE on subscriptions table
  IF has_table_privilege('anon', 'public.subscriptions', 'INSERT') 
     OR has_table_privilege('authenticated', 'public.subscriptions', 'INSERT')
     OR has_table_privilege('anon', 'public.subscriptions', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.subscriptions', 'UPDATE') THEN
    RAISE EXCEPTION 'Post-migration assertion failed: subscriptions INSERT/UPDATE privilege remains open to clients.';
  END IF;

  -- 5. Confirm no client EXECUTE privileges on any privileged RPC overloads
  SELECT count(*) INTO v_unwanted_rpc_count
  FROM information_schema.routine_privileges
  WHERE routine_schema = 'public'
    AND routine_name IN (
      'activate_sticker',
      'approve_field_collection',
      'deactivate_sticker',
      'reactivate_sticker',
      'toggle_profile_status',
      'handle_new_user',
      'protect_user_admin_flag',
      'rls_auto_enable'
    )
    AND grantee IN ('anon', 'authenticated', 'PUBLIC');

  IF v_unwanted_rpc_count > 0 THEN
    RAISE EXCEPTION 'Post-migration assertion failed: % client EXECUTE grants remain on privileged RPCs.', v_unwanted_rpc_count;
  END IF;

  -- 6. Confirm service_role maintains necessary administrative access
  IF NOT has_table_privilege('service_role', 'public.organizations', 'SELECT,INSERT,UPDATE,DELETE')
     OR NOT has_table_privilege('service_role', 'public.field_collections', 'SELECT,INSERT,UPDATE,DELETE')
     OR NOT has_table_privilege('service_role', 'public.orders', 'SELECT,INSERT,UPDATE,DELETE')
     OR NOT has_function_privilege('service_role', 'public.protect_user_admin_flag()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Post-migration assertion failed: service_role permissions were inadvertently impaired.';
  END IF;

  -- 7. Confirm trigger trg_protect_user_admin_flag exists and is enabled on public.users
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'trg_protect_user_admin_flag'
      AND tgrelid = 'public.users'::regclass
      AND tgenabled = 'O'
  ) THEN
    RAISE EXCEPTION 'Post-migration assertion failed: trg_protect_user_admin_flag trigger is missing or disabled.';
  END IF;

  -- NOTE: System catalog assertions verify grant and policy state. Isolated runtime
  -- test suites must still be executed to validate live transaction semantics.
END;
$verify$;

COMMIT;
-- ==============================================================================
-- END OF CORRECTED MIGRATION CANDIDATE
-- ==============================================================================
