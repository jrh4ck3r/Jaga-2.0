-- REVIEW-ONLY CONDITIONAL DRAFT. NOT EXECUTED. NOT A COMPLETE DATABASE RELEASE.
-- Founder must first run/review JAGA_S1_READONLY_SUPABASE_METADATA.sql separately.
-- Do not execute in production. Test a reviewed revision in a disposable DB first.
-- This draft only restricts internal B2B/audit, orders and mutation RPC ACL paths.
-- Users trigger/column grants and function BODY/OWNER fixes are deliberately held:
-- actual bodies/ACLs/owners are unknown and signup currently upserts identity columns.
-- A coordinated signup compatibility patch is required before those restrictions.
-- No historical customer data is changed; no paid fulfilment/backfill occurs.

BEGIN;
SET LOCAL statement_timeout = '15s';
SET LOCAL lock_timeout = '2s';

DO $s1$
DECLARE
  relation_name text;
  relation_oid oid;
  policy_record record;
  column_record record;
  function_record record;
  role_name text;
BEGIN
  -- Neither approval setting is supplied by this script. Default is refusal.
  -- Founder review must establish that server service_role access and the listed
  -- objects are compatible, including every overload and view dependency.
  IF current_setting('jaga.s1_catalog_review_approved', true) IS DISTINCT FROM 'true'
     OR current_setting('jaga.s1_isolated_database_verified', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'S1 requires approved catalog review and verified disposable database; no changes performed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role' AND rolbypassrls)
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    RAISE EXCEPTION 'Unexpected application roles; exact catalog-specific migration required';
  END IF;

  FOREACH relation_name IN ARRAY ARRAY['organizations','field_collections','quotations',
      'sticker_lookup_audit','admin_audit_log','qr_stickers'] LOOP
    relation_oid := to_regclass(format('public.%I',relation_name));
    IF relation_oid IS NULL THEN CONTINUE; END IF;
    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC, anon, authenticated',relation_name);
    -- Table revocation does not remove independently granted column privileges.
    FOR column_record IN SELECT attname FROM pg_attribute
      WHERE attrelid=relation_oid AND attnum>0 AND NOT attisdropped LOOP
      EXECUTE format('REVOKE SELECT (%I), INSERT (%I), UPDATE (%I), REFERENCES (%I) ON public.%I FROM PUBLIC, anon, authenticated',
        column_record.attname,column_record.attname,column_record.attname,column_record.attname,relation_name);
    END LOOP;
    IF EXISTS (SELECT 1 FROM pg_class WHERE oid=relation_oid AND relkind IN ('r','p')) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',relation_name);
      FOR policy_record IN SELECT polname FROM pg_policy WHERE polrelid=relation_oid
        AND (0::oid=ANY(polroles) OR (SELECT oid FROM pg_roles WHERE rolname='anon')=ANY(polroles)
          OR (SELECT oid FROM pg_roles WHERE rolname='authenticated')=ANY(polroles)) LOOP
        EXECUTE format('DROP POLICY %I ON public.%I',policy_record.polname,relation_name);
      END LOOP;
    END IF;
    FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
      IF has_table_privilege(role_name,relation_oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
         OR has_any_column_privilege(role_name,relation_oid,'SELECT,INSERT,UPDATE') THEN
        RAISE EXCEPTION 'Inherited access remains for % on %; rollback and inspect memberships',role_name,relation_name;
      END IF;
    END LOOP;
  END LOOP;

  relation_oid := to_regclass('public.orders');
  IF relation_oid IS NULL THEN RAISE EXCEPTION 'orders missing'; END IF;
  REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.orders FROM PUBLIC, anon, authenticated;
  FOR column_record IN SELECT attname FROM pg_attribute
    WHERE attrelid=relation_oid AND attnum>0 AND NOT attisdropped LOOP
    EXECUTE format('REVOKE INSERT (%I), UPDATE (%I) ON public.orders FROM PUBLIC, anon, authenticated',
      column_record.attname,column_record.attname);
  END LOOP;
  -- Owner SELECT remains; applicable write and ALL policies must be reviewed.
  FOR policy_record IN SELECT polname FROM pg_policy WHERE polrelid=relation_oid
    AND polcmd IN ('a','w','d','*') AND (0::oid=ANY(polroles)
      OR (SELECT oid FROM pg_roles WHERE rolname='anon')=ANY(polroles)
      OR (SELECT oid FROM pg_roles WHERE rolname='authenticated')=ANY(polroles)) LOOP
    EXECUTE format('DROP POLICY %I ON public.orders',policy_record.polname);
  END LOOP;
  IF has_any_column_privilege('authenticated',relation_oid,'INSERT,UPDATE')
     OR has_table_privilege('authenticated',relation_oid,'DELETE,TRUNCATE') THEN
    RAISE EXCEPTION 'Inherited client order write remains; exact role restriction required';
  END IF;

  -- All overloads, with existing ownership unchanged. A body fix remains separate.
  FOR function_record IN SELECT p.oid, p.oid::regprocedure AS signature FROM pg_proc p
    JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'
    AND p.proname IN ('activate_sticker','approve_field_collection','deactivate_sticker') LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated',function_record.signature);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',function_record.signature);
    IF has_function_privilege('anon',function_record.oid,'EXECUTE')
       OR has_function_privilege('authenticated',function_record.oid,'EXECUTE') THEN
      RAISE EXCEPTION 'Inherited RPC execution remains; rollback and inspect role chain';
    END IF;
  END LOOP;
END;
$s1$;

-- No COMMIT: review/test script always rolls back. An approved migration release
-- must replace this ending only after isolated compatibility and catalog review.
ROLLBACK;
