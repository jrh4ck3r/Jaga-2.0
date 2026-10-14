-- REVIEW ONLY: do not run against production without founder approval.
-- New tables only. Existing B2B/B2C permissions, authentication and QR paths are untouched.
BEGIN;

CREATE TABLE IF NOT EXISTS public.corporate_document_settings (
  id smallint PRIMARY KEY CHECK (id = 1),
  settings jsonb NOT NULL CHECK (jsonb_typeof(settings) = 'object'),
  updated_by uuid NOT NULL REFERENCES auth.users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.corporate_document_snapshots (
  id uuid PRIMARY KEY,
  reference text NOT NULL CHECK (length(reference) BETWEEN 1 AND 100),
  kind text NOT NULL CHECK (kind IN ('agreement','nda','dpa','letter','worker_form','consent','quotation','invoice','handover')),
  snapshot jsonb NOT NULL CHECK (snapshot->>'status' = 'draft' AND snapshot->>'schemaVersion' = '1'),
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.corporate_document_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corporate_document_snapshots ENABLE ROW LEVEL SECURITY;

-- No client policies: admin authorization is checked in the token-protected server APIs.
REVOKE ALL ON public.corporate_document_settings, public.corporate_document_snapshots FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.corporate_document_settings TO service_role;
GRANT SELECT, INSERT ON public.corporate_document_snapshots TO service_role;

-- Freeze branding and document content; service-role application callers cannot rewrite or delete snapshots.
CREATE OR REPLACE FUNCTION public.reject_corporate_snapshot_mutation() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  RAISE EXCEPTION 'Corporate document snapshots are immutable';
END;
$$;

REVOKE ALL ON FUNCTION public.reject_corporate_snapshot_mutation() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reject_corporate_snapshot_mutation() TO service_role;

DROP TRIGGER IF EXISTS corporate_snapshot_immutable ON public.corporate_document_snapshots;
CREATE TRIGGER corporate_snapshot_immutable
  BEFORE UPDATE OR DELETE ON public.corporate_document_snapshots
  FOR EACH ROW
  EXECUTE FUNCTION public.reject_corporate_snapshot_mutation();

-- Pre-commit verification assertions
DO $verify$
BEGIN
  -- Verify tables exist and have RLS enabled
  IF NOT EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'corporate_document_settings' AND rowsecurity) THEN
    RAISE EXCEPTION 'Assertion failed: corporate_document_settings missing RLS';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'corporate_document_snapshots' AND rowsecurity) THEN
    RAISE EXCEPTION 'Assertion failed: corporate_document_snapshots missing RLS';
  END IF;

  -- Verify client roles (anon, authenticated) have NO table privileges
  IF has_table_privilege('anon', 'public.corporate_document_settings', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
     OR has_table_privilege('authenticated', 'public.corporate_document_settings', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
     OR has_table_privilege('anon', 'public.corporate_document_snapshots', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
     OR has_table_privilege('authenticated', 'public.corporate_document_snapshots', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') THEN
    RAISE EXCEPTION 'Assertion failed: client roles retain table privileges on document tables';
  END IF;

  -- Verify client roles cannot execute trigger function
  IF has_function_privilege('anon', 'public.reject_corporate_snapshot_mutation()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.reject_corporate_snapshot_mutation()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Assertion failed: client roles retain execute on trigger function';
  END IF;

  -- Verify service_role permissions on settings
  IF NOT has_table_privilege('service_role', 'public.corporate_document_settings', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.corporate_document_settings', 'INSERT')
     OR NOT has_table_privilege('service_role', 'public.corporate_document_settings', 'UPDATE')
     OR has_table_privilege('service_role', 'public.corporate_document_settings', 'DELETE') THEN
    RAISE EXCEPTION 'Assertion failed: service_role permissions on settings do not match requirements';
  END IF;

  -- Verify service_role permissions on snapshots
  IF NOT has_table_privilege('service_role', 'public.corporate_document_snapshots', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.corporate_document_snapshots', 'INSERT')
     OR has_table_privilege('service_role', 'public.corporate_document_snapshots', 'UPDATE')
     OR has_table_privilege('service_role', 'public.corporate_document_snapshots', 'DELETE') THEN
    RAISE EXCEPTION 'Assertion failed: service_role permissions on snapshots do not match requirements';
  END IF;

  -- Verify trigger function execute permission for service_role
  IF NOT has_function_privilege('service_role', 'public.reject_corporate_snapshot_mutation()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Assertion failed: service_role lacks execute on trigger function';
  END IF;

  -- Verify trigger exists and is enabled
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'corporate_snapshot_immutable'
      AND tgrelid = 'public.corporate_document_snapshots'::regclass
      AND tgenabled = 'O'
  ) THEN
    RAISE EXCEPTION 'Assertion failed: corporate_snapshot_immutable trigger is missing or disabled';
  END IF;
END;
$verify$;

COMMIT;
-- Rollback (only before any documents have been retained): drop the two new tables,
-- then public.reject_corporate_snapshot_mutation(). After retention begins, roll back
-- the application UI instead and preserve these records. No migration executed by Codex.
