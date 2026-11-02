-- Founder/Antigravity review only. Metadata only; no customer rows or RPC calls.
BEGIN READ ONLY;
SET LOCAL statement_timeout='10s';
SELECT p.oid::regprocedure AS signature, r.rolname AS owner, p.prosecdef,
  p.proconfig, pg_get_function_identity_arguments(p.oid) AS arguments,
  has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
  has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
  has_function_privilege('service_role',p.oid,'EXECUTE') AS service_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace JOIN pg_roles r ON r.oid=p.proowner
WHERE n.nspname='public' AND p.proname IN ('jaga_master_assert_actor',
  'jaga_master_organization_dependencies','jaga_master_organization_lifecycle',
  'jaga_master_organization_deletion_plan','jaga_master_delete_organization') ORDER BY p.oid::regprocedure::text;
SELECT c.conrelid::regclass AS child_table,c.conname,pg_get_constraintdef(c.oid) AS definition
FROM pg_constraint c WHERE c.contype='f' AND c.confrelid='public.organizations'::regclass ORDER BY 1,2;
SELECT c.conrelid::regclass AS relation,c.conname,pg_get_constraintdef(c.oid) AS definition
FROM pg_constraint c WHERE c.contype IN ('c','p','u') AND c.conrelid IN
  ('public.organizations'::regclass,'public.profiles'::regclass,'public.stickers'::regclass,
   'public.quotations'::regclass,'public.field_collections'::regclass,'public.chip_payments'::regclass,'public.admin_audit_log'::regclass)
ORDER BY 1,2;
SELECT table_name,column_name,is_nullable,data_type FROM information_schema.columns
WHERE table_schema='public' AND table_name IN ('profiles','stickers','quotations','field_collections','chip_payments','qr_stickers')
AND column_name IN ('organization_id','profile_id','user_id','status','is_active','is_hidden','deleted_at') ORDER BY 1,2;
SELECT c.oid::regclass AS relation,t.tgname,t.tgenabled,pg_get_triggerdef(t.oid) AS definition
FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE NOT t.tgisinternal AND n.nspname='public' AND c.relname IN ('organizations','profiles','stickers','quotations','field_collections','chip_payments','admin_audit_log') ORDER BY 1,2;
SELECT has_table_privilege('service_role','auth.users','SELECT') AS can_verify_legacy_auth_identity;
COMMIT;
