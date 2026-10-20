-- JAGA S1: bounded catalog inspection for founder review ONLY.
-- Not a migration. Not executed by Codex. Run in the intended Supabase SQL Editor.
-- Run the COMPLETE script in one session. It ends with ROLLBACK.
-- Only catalogs/system privilege functions are read; no customer table rows,
-- no application RPCs, no SET ROLE/JWT impersonation, no persistent settings.
-- SET LOCAL below changes only transaction timeouts, not deployment env vars.
-- Limits are output caps; a full cap means results may be truncated: do not approve
-- hardening until omitted objects are reviewed. Missing objects/roles are not PASS.
-- Export all result sets privately. Do not publish metadata or identifier mappings.
-- Policy expressions / trigger definitions are fingerprints rather than full text
-- to avoid exporting unexpected embedded secrets. Review actual definitions privately
-- in the dashboard before approval; heuristic flags do NOT establish authorization.

BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '10s';
SET LOCAL lock_timeout = '2s';
SET LOCAL idle_in_transaction_session_timeout = '60s';

-- 01: session and role inventory; pg_roles does not export password hashes here.
SELECT '01_session' AS section, current_user AS execution_role,
       session_user AS login_role, current_setting('server_version') AS server_version,
       current_setting('transaction_read_only') AS transaction_read_only,
       current_setting('transaction_isolation') AS transaction_isolation;
SELECT '01_roles' AS section, rolname, rolsuper, rolinherit, rolbypassrls, rolcanlogin
FROM pg_catalog.pg_roles
WHERE rolname IN ('anon','authenticated','service_role','authenticator',
                  'postgres','supabase_admin','dashboard_user')
ORDER BY rolname LIMIT 20;

-- 02: expected relation existence, owner, RLS, raw ACL, and view security flags.
WITH targets(name) AS (VALUES ('users'),('profiles'),('emergency_contacts'),
 ('subscriptions'),('orders'),('stickers'),('organizations'),('field_collections'),
 ('quotations'),('sticker_lookup_audit'),('admin_audit_log'),('qr_stickers'),
 ('scans'),('user_consents'))
SELECT '02_relations' AS section, t.name AS expected_relation,
       c.oid IS NOT NULL AS found, c.relkind,
       pg_catalog.pg_get_userbyid(c.relowner) AS owner,
       c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS force_rls,
       c.relacl::text AS explicit_acl,
       (SELECT opt FROM unnest(c.reloptions) opt
        WHERE opt LIKE 'security_invoker=%' LIMIT 1) AS security_invoker_option,
       (SELECT opt FROM unnest(c.reloptions) opt
        WHERE opt LIKE 'security_barrier=%' LIMIT 1) AS security_barrier_option
FROM targets t
LEFT JOIN pg_catalog.pg_namespace n ON n.nspname='public'
LEFT JOIN pg_catalog.pg_class c ON c.relnamespace=n.oid AND c.relname=t.name
ORDER BY t.name LIMIT 30;

-- 03: policy inventory; no raw qual/with_check export (may contain secret literals).
SELECT '03_policies' AS section, schemaname, tablename, policyname,
       permissive, roles, cmd,
       md5(COALESCE(qual,'')) AS using_fingerprint,
       md5(COALESCE(with_check,'')) AS check_fingerprint,
       qual IS NOT NULL AS has_using,
       with_check IS NOT NULL AS has_explicit_check,
       regexp_replace(qual, $rx$'([^']|'')*'$rx$, '<redacted-literal>', 'g')
         AS using_structure_literals_redacted,
       regexp_replace(with_check, $rx$'([^']|'')*'$rx$, '<redacted-literal>', 'g')
         AS check_structure_literals_redacted,
       lower(regexp_replace(COALESCE(qual,''),'[()[:space:]]','','g'))='true'
         AS using_is_literal_true,
       lower(regexp_replace(COALESCE(with_check,''),'[()[:space:]]','','g'))='true'
         AS check_is_literal_true
FROM pg_catalog.pg_policies
WHERE schemaname='public' AND tablename IN
 ('users','profiles','emergency_contacts','subscriptions','orders','stickers',
  'organizations','field_collections','quotations','sticker_lookup_audit',
  'admin_audit_log','scans','user_consents','qr_stickers')
ORDER BY tablename, policyname LIMIT 200;

-- 04: effective schema/table privileges, including PUBLIC inheritance.
WITH roles AS (SELECT oid,rolname FROM pg_catalog.pg_roles
 WHERE rolname IN ('anon','authenticated','service_role')),
targets AS (SELECT c.oid,c.relname,n.oid AS namespace_oid
 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','f') AND c.relname IN
 ('users','profiles','emergency_contacts','subscriptions','orders','stickers',
  'organizations','field_collections','quotations','sticker_lookup_audit',
  'admin_audit_log','scans','user_consents','qr_stickers'))
SELECT '04_effective_table' AS section,r.rolname,t.relname,
       has_schema_privilege(r.oid,t.namespace_oid,'USAGE') AS schema_usage,
       has_schema_privilege(r.oid,t.namespace_oid,'CREATE') AS schema_create,
       has_table_privilege(r.oid,t.oid,'SELECT') AS can_select,
       has_table_privilege(r.oid,t.oid,'INSERT') AS can_insert,
       has_table_privilege(r.oid,t.oid,'UPDATE') AS can_update,
       has_table_privilege(r.oid,t.oid,'DELETE') AS can_delete,
       has_table_privilege(r.oid,t.oid,'TRUNCATE') AS can_truncate,
       has_table_privilege(r.oid,t.oid,'TRIGGER') AS can_trigger,
       has_any_column_privilege(r.oid,t.oid,'INSERT') AS any_column_insert,
       has_any_column_privilege(r.oid,t.oid,'UPDATE') AS any_column_update
FROM roles r CROSS JOIN targets t ORDER BY t.relname,r.rolname LIMIT 60;

-- 05: all columns of the bounded target relations, effective privileges.
-- Never outputs column defaults (which may contain literals).
WITH roles AS (SELECT oid,rolname FROM pg_catalog.pg_roles
 WHERE rolname IN ('anon','authenticated','service_role')),
targets AS (SELECT c.oid,c.relname FROM pg_catalog.pg_class c
 JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','f') AND c.relname IN
 ('users','profiles','emergency_contacts','subscriptions','orders','stickers',
  'organizations','field_collections','quotations','sticker_lookup_audit',
  'admin_audit_log','scans','user_consents','qr_stickers'))
SELECT '05_effective_columns' AS section,r.rolname,t.relname,a.attname,
       a.attacl::text AS explicit_column_acl,
       has_column_privilege(r.oid,t.oid,a.attnum,'SELECT') AS can_select,
       has_column_privilege(r.oid,t.oid,a.attnum,'INSERT') AS can_insert,
       has_column_privilege(r.oid,t.oid,a.attnum,'UPDATE') AS can_update
FROM targets t JOIN pg_catalog.pg_attribute a ON a.attrelid=t.oid
CROSS JOIN roles r WHERE a.attnum>0 AND NOT a.attisdropped
ORDER BY t.relname,a.attnum,r.rolname LIMIT 1500;

-- 06: relevant functions, every overload, plus other public SECURITY DEFINER
-- functions. Built-in signatures avoid argument defaults / body literals.
SELECT '06_functions' AS section,p.oid,
       format('%I.%I(%s)',n.nspname,p.proname,oidvectortypes(p.proargtypes)) AS signature,
       p.prokind, pg_catalog.pg_get_userbyid(p.proowner) AS owner,
       owner_role.rolsuper AS owner_superuser, owner_role.rolbypassrls AS owner_bypassrls,
       p.prosecdef AS security_definer,p.proacl::text AS explicit_acl,
       (SELECT cfg FROM unnest(p.proconfig) cfg
        WHERE cfg LIKE 'search_path=%' LIMIT 1) AS configured_search_path,
       md5(p.prosrc) AS body_fingerprint,
       p.prosrc ~* 'auth[.]uid[[:space:]]*\(' AS mentions_auth_uid,
       p.prosrc ~* 'auth[.]jwt[[:space:]]*\(' AS mentions_auth_jwt,
       p.prosrc ~* 'current_user' AS mentions_current_user,
       p.prosrc ~* 'is_admin' AS mentions_admin_flag,
       p.prosrc ~* 'pdpa_consent' AS mentions_pdpa
FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
LEFT JOIN pg_catalog.pg_roles owner_role ON owner_role.oid=p.proowner
WHERE n.nspname='public' AND p.prokind='f' AND
 (p.prosecdef OR p.proname IN ('activate_sticker','approve_field_collection',
 'protect_user_admin_flag','handle_new_user','deactivate_sticker'))
ORDER BY p.proname,p.oid LIMIT 200;

-- 07: effective EXECUTE for actual roles; does not execute target functions.
WITH roles AS (SELECT oid,rolname FROM pg_catalog.pg_roles
 WHERE rolname IN ('anon','authenticated','service_role')),
funcs AS (SELECT p.oid,p.proname,p.proargtypes,p.pronamespace
 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.prokind='f' AND
 (p.prosecdef OR p.proname IN ('activate_sticker','approve_field_collection',
 'protect_user_admin_flag','handle_new_user','deactivate_sticker')))
SELECT '07_effective_execute' AS section,r.rolname,
       format('public.%I(%s)',f.proname,oidvectortypes(f.proargtypes)) AS signature,
       has_schema_privilege(r.oid,f.pronamespace,'USAGE') AS schema_usage,
       has_function_privilege(r.oid,f.oid,'EXECUTE') AS can_execute
FROM roles r CROSS JOIN funcs f ORDER BY f.proname,f.oid,r.rolname LIMIT 600;

-- 08: expanded function ACL (NULL ACL means built-in defaults, not no access).
SELECT '08_function_acl' AS section,
       format('public.%I(%s)',p.proname,oidvectortypes(p.proargtypes)) AS signature,
       CASE WHEN acl.grantee=0 THEN 'PUBLIC'
            ELSE pg_catalog.pg_get_userbyid(acl.grantee) END AS grantee,
       pg_catalog.pg_get_userbyid(acl.grantor) AS grantor,
       acl.privilege_type,acl.is_grantable
FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl,acldefault('f',p.proowner))) acl
WHERE n.nspname='public' AND p.prokind='f' AND
 (p.prosecdef OR p.proname IN ('activate_sticker','approve_field_collection',
 'protect_user_admin_flag','handle_new_user','deactivate_sticker'))
ORDER BY p.proname,p.oid,grantee LIMIT 1000;

-- 09: trigger definitions: return safe structure + fingerprints, not literal args.
SELECT '09_triggers' AS section,n.nspname,c.relname,t.tgname,t.tgenabled,
       t.tgisinternal,
       (t.tgtype::integer & 1)<>0 AS row_level,
       (t.tgtype::integer & 2)<>0 AS before_event,
       (t.tgtype::integer & 4)<>0 AS on_insert,
       (t.tgtype::integer & 8)<>0 AS on_delete,
       (t.tgtype::integer & 16)<>0 AS on_update,
       format('%I.%I(%s)',fn.nspname,p.proname,oidvectortypes(p.proargtypes)) AS function_signature,
       pg_catalog.pg_get_userbyid(p.proowner) AS function_owner,
       p.prosecdef,md5(pg_get_triggerdef(t.oid,true)) AS definition_fingerprint,
       regexp_replace(pg_get_triggerdef(t.oid,true),
         $rx$'([^']|'')*'$rx$, '<redacted-literal>', 'g') AS definition_literals_redacted,
       t.tgqual IS NOT NULL AS has_when_clause, t.tgattr::text AS update_column_numbers,
       t.tgnargs AS argument_count
FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c ON c.oid=t.tgrelid
JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
JOIN pg_catalog.pg_proc p ON p.oid=t.tgfoid
JOIN pg_catalog.pg_namespace fn ON fn.oid=p.pronamespace
WHERE (n.nspname='public' AND c.relname IN
 ('users','orders','subscriptions','profiles','stickers','field_collections'))
 OR (n.nspname='auth' AND c.relname='users' AND NOT t.tgisinternal)
ORDER BY n.nspname,c.relname,t.tgname LIMIT 100;

-- 10: memberships involving application roles, including escalation candidates.
SELECT '10_memberships' AS section,member_role.rolname AS member,
       granted_role.rolname AS granted_role,m.admin_option,
       granted_role.rolsuper AS granted_superuser,
       granted_role.rolbypassrls AS granted_bypassrls
FROM pg_catalog.pg_auth_members m
JOIN pg_catalog.pg_roles member_role ON member_role.oid=m.member
JOIN pg_catalog.pg_roles granted_role ON granted_role.oid=m.roleid
WHERE member_role.rolname IN ('anon','authenticated','service_role','authenticator')
 OR granted_role.rolname IN ('anon','authenticated','service_role','authenticator')
ORDER BY member,granted_role LIMIT 100;

-- 11: default ACL metadata; global and public defaults both matter for NEW objects.
SELECT '11_default_acl' AS section,pg_get_userbyid(d.defaclrole) AS creating_role,
       COALESCE(n.nspname,'<global>') AS schema_scope,d.defaclobjtype,
       d.defaclacl::text AS default_acl
FROM pg_catalog.pg_default_acl d
LEFT JOIN pg_catalog.pg_namespace n ON n.oid=d.defaclnamespace
WHERE d.defaclnamespace=0 OR n.nspname='public'
ORDER BY creating_role,schema_scope,d.defaclobjtype LIMIT 100;

-- 12: migration tracking existence/shape only; no statement history or row reads.
-- No tracking table does NOT prove no manual migration was applied.
SELECT '12_migration_catalog' AS section,n.nspname,c.relname,
       pg_get_userbyid(c.relowner) AS owner,a.attname,
       format_type(a.atttypid,a.atttypmod) AS column_type
FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
LEFT JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
WHERE n.nspname='supabase_migrations' AND c.relname='schema_migrations'
ORDER BY a.attnum LIMIT 30;
-- Applied migration versions cannot be established from catalog shape alone.
-- Founder can review the dashboard migration version list privately; do not export
-- SQL statement-history columns, which can contain secrets/customer mutations.
-- OPTIONAL, founder-reviewed migration-metadata-only SELECT, currently commented.
-- Uncomment only if section 12 confirms this table and version column exist and
-- founder approves reading migration tracking metadata. This is NOT customer data.
-- SELECT '12_applied_versions' AS section, version
-- FROM supabase_migrations.schema_migrations
-- ORDER BY version DESC LIMIT 100;
-- A 100-row result may be truncated; no entry proves manual SQL execution order.

ROLLBACK;
-- If interrupted or any statement errors, issue ROLLBACK in the SAME session.
-- Runtime flags/deployed commit are outside SQL metadata scope; review provider
-- deployment metadata separately without exporting secrets.
