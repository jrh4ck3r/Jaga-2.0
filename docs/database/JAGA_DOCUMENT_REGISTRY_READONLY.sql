-- Founder-reviewed READ ONLY inspection. Not executed against Supabase by Codex.
BEGIN READ ONLY;
SELECT current_user, current_database(), version();
SELECT c.relname,c.relrowsecurity,pg_get_userbyid(c.relowner) AS owner
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relname LIKE 'corporate_document%';
SELECT conrelid::regclass AS relation,conname,pg_get_constraintdef(oid) AS definition,convalidated
FROM pg_constraint WHERE conrelid IN (
 to_regclass('public.corporate_document_snapshots'),to_regclass('public.corporate_documents'),
 to_regclass('public.corporate_document_payments'),to_regclass('public.corporate_document_receipts'));
SELECT p.oid::regprocedure AS signature,pg_get_userbyid(p.proowner) AS owner,p.prosecdef,p.proconfig,p.proacl
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND (p.proname LIKE 'jaga_document_%' OR p.proname='reject_corporate_snapshot_mutation');
SELECT schemaname,tablename,policyname,roles,cmd,qual,with_check
FROM pg_policies WHERE schemaname='public' AND tablename LIKE 'corporate_document%';
SELECT grantee,table_name,privilege_type FROM information_schema.role_table_grants
WHERE table_schema='public' AND table_name LIKE 'corporate_document%' ORDER BY table_name,grantee,privilege_type;
SELECT tgrelid::regclass AS relation,tgname,tgenabled,pg_get_triggerdef(oid)
FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN (
 to_regclass('public.corporate_document_snapshots'),to_regclass('public.corporate_document_events'),to_regclass('public.corporate_document_payments'));
-- Bounded metadata only: no legal clauses, medical data, contacts, signatures or payment details.
SELECT id,reference,kind,created_at,snapshot->>'status' AS snapshot_status,
 snapshot#>>'{document,organizationId}' AS explicit_organization_id,
 snapshot#>>'{document,legal,organizationId}' AS legal_organization_id,
 snapshot#>>'{document,workforce,organizationReference}' AS workforce_reference,
 snapshot#>>'{workflow,sourceId}' AS source_snapshot_id,
 snapshot#>>'{workflow,type}' AS event_type
FROM public.corporate_document_snapshots ORDER BY created_at,id LIMIT 100;
SELECT count(*) AS snapshots FROM public.corporate_document_snapshots;
COMMIT;
-- Page the inventory using a reviewed created_at/id cursor if more than 100 exist.
-- This script does not adopt, update, delete or reassign any historical document.
