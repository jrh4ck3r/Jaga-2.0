# Jaga final security release handoff

14 October 2026. Branch: `codex/security-lockdown-s1`. No commit, push, merge, deployment or database execution performed.

## Corrected file

`JAGA_SUPABASE_SECURITY_FIX.sql` is the current candidate. Earlier Antigravity review/release documents describe the old trigger and must not override this file.

The trigger is now SECURITY INVOKER and trusts only `current_setting('role') = 'service_role'`, the permission-controlled database role selected by PostgREST. It does not trust session_user, null auth.uid(), JWT text alone or a nested SECURITY DEFINER owner. Client roles are asserted unable to SET service_role. Direct privileged SQL must explicitly select service_role through existing authorized role permissions; the migration adds no client role membership or privileged user endpoint.

Caller compatibility traced in source:

- Auth `handle_new_user`: subjectless insert is constrained to a non-admin, non-placeholder identity with auth_user_id equal to id. No administrative trust exception is granted.
- Frontend signup/consent upsert: authenticated identity must match; ordinary payload fields remain untouched. A NULL mapping may bootstrap only to the existing id, already used by server identity resolution; foreign mappings and replacements are rejected.
- Admin and account service APIs: PostgREST selects service_role; protected changes are recorded atomically in new private `user_security_audit`. Existing admin-flag API also emits a structured server log with its verified human actor ID. Retain server logs privately; no medical/contact/credential payload is logged.
- B2B approval: service_role selected before invoking restricted SECURITY DEFINER RPC remains selected during nested user placeholder creation, preserving is_org_placeholder. All existing approval/activation overloads remain present and server-only.

Remaining SQL corrections: independent client column grants revoked; required signatures asserted; optional absent signatures no longer abort via redundant static ALTER/REVOKE; inherited EXECUTE/table/column access asserted; each required service privilege checked individually. Transaction failure aborts all changes. Existing emergency URLs, profile privacy state and customer rows are not migrated.

Authorization semantics checked against [PostgREST role selection](https://docs.postgrest.org/en/stable/references/auth.html) and [PostgreSQL 17 SET ROLE](https://www.postgresql.org/docs/17/sql-set-role.html). Database runtime compatibility is NOT VERIFIED; these references and source tracing are not substitutes for isolated execution.

## Actual checks

| Command | Result |
|---|---|
| npm run lint | PASS, exit 0 |
| npm run build | PASS, exit 0; chunk-size warning |
| node scripts/test_s1_security.cjs | PASS, 48 synthetic checks |
| node scripts/test_b2c_b2b_separation.cjs | PASS, six groups |
| Database integration/migration execution | NOT VERIFIED; no confirmed isolated database available |

## Execution checklist — founder-controlled

1. **Apply candidate in isolated Supabase first.** Confirm the project identity, take catalog/definition snapshots, use synthetic fixtures and intercepted delivery. Execute the entire transaction; if any assertion fails, issue ROLLBACK and stop rather than removing the assertion.
2. **Test compatibility.** Signup with and without email confirmation; explicit consent; owner upsert; anon/owner/admin denial of protected flags and foreign identity; audited service admin change; sticker activation including repeat requests; B2B placeholder/approval. Use genuine PostgREST role contexts, including nested RPC calls. Verify role-none/JWT-only spoof attempts cannot grant privilege. Assert audit rows cannot be read by clients. No production tests.
3. **Obtain founder approval for production migration.** Review isolated results and exact final SQL; confirm backend uses a valid privileged server key. Application fallback to a publishable key is not acceptable for these operations.
4. **Apply production migration manually after approval.** Confirm intended Supabase project and run the full reviewed transaction; preserve transaction/error output. No customer-record backfills or financial transactions.
5. **Verify metadata.** Client B2B/view/financial writes and privileged RPC EXECUTE denied, including column/inherited grants and all overloads; service access retained; invoker trigger enabled for INSERT/UPDATE; privacy and existing identity state preserved. Do not weaken permissions to repair a failed workflow.
6. **Deploy the application security branch after separate release approval.** Commit/push/merge/deployment remain founder-controlled. Keep billing unavailable until verified payment integration; security release is not billing readiness.
7. **Final production smoke checks.** Static pages, existing approved non-sensitive routes and catalog/configuration verification only. Public QR visits can create scan logs/alerts, so do not scan real customer profiles, create users/orders or invoke admin mutations as smoke tests without separately authorized safe fixtures and delivery suppression.

Rollback: transaction errors roll back the SQL. After a successful release, use reviewed narrow compensating changes; never restore public RPCs/allow-all policies, session-identity exemptions, unpaid renewal or disclosure of withdrawn information. Preserve the new audit ledger and privacy decisions. Pause affected privileged workflows rather than reopen exposure.
