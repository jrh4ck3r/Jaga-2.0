# JAGA 2.0 — ROUND S0: CRITICAL SECURITY VERIFICATION

Date: 14 October 2026 (Asia/Kuala_Lumpur)

## Scope and evidence limits

Strictly read-only investigation of application and SQL source. This report is the only workspace file created. No exploitation requests, production test users, customer-record reads, database writes, migrations, environment changes, builds, payments, alerts, pushes or deployments were performed.

Repository: `D:\Jaga 2.0`; branch `perf/frontend-optimization-round2b`; HEAD `04a3615e19f6b41380af36e04b9d729145dda4a3`. Existing deleted plugin configuration files and untracked project documents were preserved. Relevant source and SQL were re-read rather than relying on the earlier audit.

No callable Supabase metadata connector or database resource was available in this session. No credential files were opened or credentials extracted to manufacture access. Consequently **no finding is VERIFIED IN DEPLOYED DATABASE**. Policies, owners, role memberships, grants, function ACLs, trigger enablement, migration history and deployed application revision remain NOT VERIFIED.

A read-only attempt to open the documented site's `/api/config` with the web reader failed because the URL was inaccessible through that tool. This does not establish an outage, deployed environment value, or simulation setting. No mutating HTTP endpoint was called.

### Classification

- **VERIFIED IN SOURCE:** exact behavior or definition observed in repository files.
- **VERIFIED IN DEPLOYED DATABASE:** supported by actual deployed catalog evidence; none obtained here.
- **POTENTIALLY EXPLOITABLE:** a plausible unauthorized path exists, but live prerequisites/behavior were not established.
- **NOT VERIFIED:** insufficient deployed or execution evidence.
- **FALSE POSITIVE:** a specific allegation is contradicted by inspected source; not a blanket declaration that production is safe.

Severity is the potential impact if the inspected definitions are deployed with the relevant privileges. Confidence is separated into source confidence and deployment confidence. No successful exploitation is claimed anywhere in this report.

## Executive findings

| ID | Finding | Classification | Severity | Confidence |
|---|---|---|---|---|
| S0-01 | Authenticated account holder can receive subscription entitlement without payment verification | VERIFIED IN SOURCE; POTENTIALLY EXPLOITABLE; deployment NOT VERIFIED | P0 | High source; unknown deployment |
| S0-01a | Renewal endpoint is unauthenticated | FALSE POSITIVE in source | No anonymous bypass established | High source |
| S0-02 | Production simulation override exists; renewal bypasses simulation guard | VERIFIED IN SOURCE; deployed enablement NOT VERIFIED | P0 conditional | High source; unknown deployment |
| S0-03 | B2B policies permit all rows for all policy roles; actual table grants unknown | VERIFIED IN SOURCE; POTENTIALLY EXPLOITABLE | P0 conditional | High definitions; unknown effective access |
| S0-04 | Privileged activation/approval RPCs lack internal caller binding; EXECUTE ACLs unknown | VERIFIED IN SOURCE; POTENTIALLY EXPLOITABLE | P0 conditional | High definitions; unknown owner/ACL |
| S0-05 | Admin trigger trusts its definer execution identity; INSERT is outside trigger coverage | VERIFIED IN SOURCE; POTENTIALLY EXPLOITABLE | P0 conditional | High semantic concern; unknown deployed owner/grants |
| S0-06 | Owner INSERT policy accepts paid order values; normal UPDATE policy is absent | VERIFIED IN SOURCE; POTENTIALLY EXPLOITABLE for INSERT; unrestricted UPDATE allegation FALSE POSITIVE in inspected SQL | P0 conditional | High definitions; unknown effective access |
| S0-07 | Cancelled users cannot save hide/visibility changes; deactivation hides UI but not public JSON | VERIFIED IN SOURCE; POTENTIALLY EXPLOITABLE privacy exposure | P0 privacy boundary; P1 withdrawal UX | High source; unknown deployment |

## S0-01 — Subscription reactivation without payment

**Affected:** `api/index.ts:1713`, POST `/subscription/:userId/reactivate`; `getAuthenticatedUser` at line 185; `verifyUserServer` at line 212; `src/App.tsx:869`, `handleReactivateSubscription`.

**Evidence:** route middleware verifies a bearer token with Supabase `auth.getUser`, resolves a database user, and rejects missing/invalid authentication with 401. The route rejects a different requested user ID with 403. It then upserts `status: 'active'` and a new 30-day period (lines 1737–1745) without a payment event, receipt, simulation gate, or requirement for an existing cancelled subscription. The frontend invokes the POST directly.

**Correction:** “unauthenticated subscription activation” is FALSE POSITIVE in source. “Payment-unverified activation by an authenticated account holder” is VERIFIED IN SOURCE. Authentication is not payment authorization. This route can create as well as renew an entitlement.

**Exploitation:** code path established statically, successful live activation NOT VERIFIED. A deployed reachable route, valid account/database user and working server database write privileges are prerequisites.

**Minimum safe remediation (proposed):** fail closed for entitlement changes until verified server-side payment processing exists. A renewal request may create pending checkout, but only a validated provider event may activate/extend entitlement. Keep ownership checks. Do not introduce a new payment provider in S0 or disable previously authorized public emergency access.

**Required isolated regression tests:** missing/invalid token, other account ID, active/cancelled/no prior subscription, payment absent/invalid, database failure, duplicate event and replay. Assert no entitlement write without verification. Test verified renewal exactly once.

**Rollback:** revert unrelated routing/UI pieces if necessary while retaining the fail-closed entitlement boundary. Never restore unpaid renewal as a rollback mechanism. Existing subscription/customer data must not be mass-rewritten.

## S0-02 — Production simulation reachability and enablement

**Affected:** `api/index.ts:238`, `isSimulatedPaymentAllowed`; `/activate-with-payment` at 805/809; `/shop/checkout` at 1517/1521; renewal at 1713; `src/App.tsx:4117`; `scripts/test_b2c_batch_print.cjs:29`.

**Evidence:** helper returns false only when `NODE_ENV === 'production'` AND `ALLOW_SIMULATED_PAYMENTS !== 'true'`. Thus production with the override true permits simulation. Non-production or missing NODE_ENV also permits it. Neither VERCEL_ENV nor an authenticated test/admin restriction is checked by this helper. Guarded routes still require ordinary user authentication. Renewal does not invoke the helper. The Vite flag only hides a failure-simulation UI button; it does not authorize server operations. The batch-print test sets the override in its own process; this is not evidence of a production setting.

**Reachability:** the source exposes authenticated API routes and `vercel.json` rewrites `/api/*` to the API. The same checkout/activation requests originate in normal customer UI. Deployed route availability, deployed commit, NODE_ENV and override values are NOT VERIFIED. The public config endpoint reports NODE_ENV but does not expose the override; even successful access would not establish override enablement.

**Severity/confidence:** P0 if simulation is enabled in production; high source confidence, unknown deployed enablement. No live simulation attempt performed.

**Minimum safe remediation:** make production/production-target detection deny simulation regardless of override, fail closed on ambiguous environment configuration, and explicitly confine simulation to isolated test/local execution. Apply the same entitlement rule to all writes. Do not alter real emergency rendering or owner consent/privacy controls.

**Required tests:** pure environment matrix (production with override true/false/missing; deployed production marker with other NODE_ENV; isolated test/local; ambiguous values), ordinary-user attempts and all entitlement-writing endpoints. Run with synthetic configuration in a test environment, never change production variables during verification.

**Rollback:** keep production denial; roll back optional test convenience independently. Do not use an environment override to restore checkout availability.

## S0-03 — Applied RLS and table privileges

**Affected definitions:**

| Table | Exact source evidence | What remains unknown |
|---|---|---|
| organizations | V8 lines 86–87, policy `Service role access on organizations`, `FOR ALL USING (true)` | Applied policy roles, grants, RLS flags, additional policies |
| field_collections | V8 lines 92–93, same unrestricted form | Read/write exposure of sensitive worker data and consent records |
| quotations | V8 lines 89–90, same unrestricted form | Effective financial-record access |
| users | `supabase_schema.sql:172`, public SELECT; lines 176/180, owner INSERT/UPDATE; V11 lines 26–35 removes public SELECT and adds owner SELECT | Which definitions are applied; column privileges and identity-field protection |
| orders | `supabase_schema.sql:298/302/306`, owner SELECT/INSERT and removal of named UPDATE policy | Effective grants and additional policies |
| profiles | `supabase_schema.sql:190`, public SELECT; V11 lines 7–23 replaces it with owner SELECT | Whether private/inactive records can be read directly |
| sticker_lookup_audit | V10 lines 33–37, `FOR ALL USING (true)` | Audit/PIN disclosure or tampering if grants permit |

**Evidence interpretation:** a policy name is not a role restriction. Without `TO`, the policy applies to PUBLIC; for ALL policies lacking WITH CHECK, USING also supplies the write check. RLS still operates together with table/schema privileges, owner/BYPASSRLS behavior and other policies. The broad definitions are VERIFIED IN SOURCE, but anonymous/authenticated deployed access is NOT VERIFIED. See [PostgreSQL CREATE POLICY](https://www.postgresql.org/docs/current/sql-createpolicy.html).

The base schema can reintroduce public policies removed by V11 if applied later. Repository presence does not reveal applied migration order. No GRANT/REVOKE definitions were found in the searched Supabase SQL files; this does not prove either presence or absence of live privileges/default ACLs.

**Exploitation:** POTENTIALLY EXPLOITABLE if exposed schema/table grants allow client operations. No customer rows were queried.

**Minimum safe remediation:** inspect actual catalogs first. Remove unrestricted client policies/grants from internal tables; retain only necessary server/admin paths. Preserve owner-safe account/profile operations and emergency API access. Align baseline schema with hardening so rerunning it cannot restore public access. Include audit tables and compatibility views in the review.

**Required tests:** anon/authenticated/admin/server role matrix; cross-user and cross-organization access; field-record confidentiality; direct REST access versus Express routes; audit-table access; baseline/migration-order parity. Use isolated fixtures.

**Rollback:** capture prior policies/ACLs read-only before approved changes. Restore only narrowly scoped legitimate access if regressions occur; never reinstate PUBLIC allow-all policies or public account/medical reads. Keep server public-profile allowlists operating.

## S0-04 — SECURITY DEFINER RPC ownership and grants

**Affected:** `public.activate_sticker(text, uuid)` from V5 line 28; `public.activate_sticker(text, uuid, uuid)` from V6 line 68 and schema line 425; `public.approve_field_collection` in V12 line 47 and V13 line 72; signup trigger functions and admin trigger also require inventory.

**Evidence:** activation checks the provided `p_user_id` subscription and the provided profile's ownership relative to that parameter, not relative to the caller's authenticated identity. It contains no PDPA check or RPC rate limit. B2B approval checks record/consent state but not the caller's admin identity. The API has caller checks, but direct RPC access would bypass them if EXECUTE is available. The functions are SECURITY DEFINER; their definitions do not set a safe search_path.

**Overload concern:** adding the three-argument signature does not replace the two-argument function. Both may remain after sequential migrations. Audit every overload and its ACL, not just the newest signature.

**Ownership/grants:** NOT VERIFIED IN DEPLOYED DATABASE. New PostgreSQL functions ordinarily grant EXECUTE to PUBLIC, but default privileges can alter that, and CREATE OR REPLACE preserves existing permissions. Neither standard defaults nor lack of repository revocations proves the live ACL. See [PostgreSQL CREATE FUNCTION](https://www.postgresql.org/docs/current/sql-createfunction.html).

**Exploitation:** POTENTIALLY EXPLOITABLE if execution/schema access and a privileged owner are present. No RPC invoked. Approval is transactional but transactionality does not establish authorization. Activation also needs concurrency review because its sticker read/update lacks an explicit claim lock/conditional status update in the inspected definition.

**Minimum safe remediation:** restrict server-owned RPC execution to intended server roles; if direct authenticated activation is intentionally retained, bind identity internally and enforce consent/ownership/eligibility atomically. Require internal admin/server authorization for approval. Set safe search_path, fully qualify objects, use least-privilege ownership, and audit all overloads. Preserve existing QR URLs.

**Required tests:** effective EXECUTE for PUBLIC/anon/authenticated/server; foreign user-ID parameter, absent consent, ordinary-user approval, rejected record, repeated/concurrent claims, legacy overloads and authorized B2B approval.

**Rollback:** retain restrictive caller/ACL boundary. Revert implementation internals only if authorization stays enforced; do not restore broadly executable privileged RPCs.

## S0-05 — Admin-flag trigger behavior

**Affected:** `public.protect_user_admin_flag()` in V3 lines 16–36 and schema lines 352–372; `trg_protect_user_admin_flag`, BEFORE UPDATE only, V3 lines 39–42/schema lines 375–378.

**Evidence:** SECURITY DEFINER function immediately permits an admin-flag change when `current_user` is postgres/service_role/supabase_admin/dashboard_user. Under SECURITY DEFINER, current_user reflects the function owner's execution identity. If owned by an allowlisted role, this test permits caller-triggered changes before checking the caller's JWT/admin state. This conditional behavior is established by source plus PostgreSQL semantics, not a live trigger test.

Owner UPDATE policy checks row identity, not permitted columns. The trigger does not cover INSERT, while owner INSERT checks only `auth.uid() = id`; a caller-provided `is_admin` value is not constrained by that policy. Trigger enablement, owner, INSERT/UPDATE column grants and other guards are unknown.

**Severity/confidence:** P0 conditional privilege escalation; high source confidence, unknown deployed prerequisites. POTENTIALLY EXPLOITABLE; not demonstrated. Database-backed Express admin checks amplify impact if the flag can be changed.

**Minimum safe remediation:** deny client writes to security-sensitive columns, including is_admin and identity-mapping fields; use a narrow server-authorized admin mutation path. Make trigger authorization caller-aware, cover INSERT and UPDATE, and do not trust SECURITY DEFINER current_user as the originating client. Preserve explicit trusted maintenance operations through a separately controlled path.

**Required tests:** ordinary owner UPDATE and INSERT with is_admin, UPSERT paths, auth_user_id mutation, ordinary profile edits, admin/server mutation and trusted maintenance, each with deployed-equivalent owner/role configuration in an isolated database.

**Rollback:** retain sensitive-column restrictions even if trigger implementation is rolled back. Never restore the owner-identity exemption as client authorization.

## S0-06 — Forged paid orders

**Affected:** `Users can insert own orders`, schema lines 301–303 / V2 lines 73–75; order status constraint schema line 100; removal of `Users can update own orders`, schema line 306 / V2 line 77; checkout API lines 1517–1605.

**Evidence:** INSERT WITH CHECK validates user_id only. `paid` is an accepted status, and the policy does not constrain amounts/quantity/status. If authenticated INSERT privileges exist, an owner INSERT can satisfy the shown policy while claiming paid. No client UPDATE policy was found in these SQL definitions; removal of a named policy alone does not exclude unknown differently named live policies.

**Correction:** unrestricted existing-order UPDATE is FALSE POSITIVE in inspected source; live UPDATE capability is NOT VERIFIED. Forged paid INSERT is POTENTIALLY EXPLOITABLE, dependent on grants/applied policy. Neither path establishes actual sticker fulfilment: checkout itself creates stickers, and the print queue reads sticker records. A forged order record alone does not prove physical allocation or shipment.

**Minimum safe remediation:** server-only order creation if direct client INSERT is unnecessary. Otherwise restrict clients to validated pending requests with server-computed amounts, and forbid client paid/fulfilment transitions. Only verified, idempotent payment events may mark paid and allocate stickers. Preserve authenticated shop access without subscription gating.

**Required tests:** owner paid INSERT, underpriced pending INSERT, foreign owner, UPDATE/UPSERT to paid, forged shipped/delivered states, valid checkout, duplicate webhook and print-queue eligibility. Isolated test database only.

**Rollback:** keep server-only paid transitions and payment evidence requirement. Restore legitimate pending-order access narrowly; no broad paid INSERT allowance.

## S0-07 — Cancelled subscriber withdrawal

**Affected:** profile PUT `api/index.ts:1019/1081`, public profile GET at 313/341–488, toggle endpoint at 981–1016; frontend profile save at 1662, disabled Save at 6042; dashboard deactivation at 5075; emergency UI at 6113; profile deletion at 1304 and account deletion at 1386.

**Evidence and distinctions:**

1. Cancelled profile PUT returns 403 before saving is_hidden/visible_fields. Frontend also blocks saving. Non-destructive privacy withdrawal through the ordinary editor is blocked in source.
2. Dashboard QR deactivation and authenticated owner-checked toggle endpoint have no subscription gate. They set is_active=false. Emergency React UI then renders a deactivated notice.
3. Public GET checks deleted_at and is_hidden, but does not stop medical/contact response shaping when is_active=false. It returns is_active=false alongside otherwise visible medical fields and contacts. Linked disabled stickers satisfy its activation precondition. Thus hiding the rendered UI does not withdraw the API payload.
4. Authenticated profile soft deletion has no subscription gate and checks deletion failure; the public API rejects deleted profiles. This provides a source-supported withdrawal route, but it is destructive relative to a privacy toggle. Account deletion also has no subscription gate, but several database write results are unchecked, so its success response alone cannot guarantee withdrawal.
5. Direct owner database UPDATE may allow is_hidden changes independent of subscription if grants/RLS allow it. This is not a validated customer UI recovery path, and live permissions remain unknown.

**Correction:** “cancelled users have no withdrawal mechanism whatsoever” is too broad / FALSE POSITIVE in source because deletion and UI deactivation routes exist. Reliable non-destructive server-side withdrawal remains defective. Public JSON exposure after is_active=false is VERIFIED IN SOURCE; live disclosure NOT VERIFIED. No live profile was requested.

**Minimum safe remediation:** permit an authenticated, owner-checked privacy-only update regardless of subscription, restricted to withdrawal fields and separate from paid medical editing. Enforce inactive/private/deleted exclusion server-side before medical/contact shaping; ensure scan alerts and fallback reads honor withdrawal too. Do not block still-authorized emergency information merely because payment expires. Check all deletion write errors.

**Required tests:** cancelled user hides/deactivates own profile without payment; all public medical/contact fields absent from JSON and UI; other owner denied; legacy /p and /s paths, direct database reads, scan-alert behavior, failed withdrawal persistence, cache/no-store behavior; deletion success/failure; unchanged still-authorized cancelled emergency access.

**Rollback:** preserve completed privacy choices and server exclusion. Revert optional UI changes separately; never reopen withdrawn medical information or require renewal to hide it.

## Deployed metadata required to complete S0

Not executed. An existing authorized SQL metadata session is needed; a service API key alone is not proof of a catalog-query interface. Inspect only system metadata, not customer rows or mutating RPCs:

| Evidence | Catalog/read-only inspection |
|---|---|
| RLS and force-RLS flags, table owners | pg_class, pg_namespace, pg_roles for listed public tables/views |
| All effective policies, including differently named ones | pg_policies: roles, cmd, permissive, qual, with_check |
| Effective anon/authenticated/service privileges | has_schema_privilege, has_table_privilege, has_column_privilege; ACLs and inherited memberships |
| Function owners, signatures, SECURITY DEFINER, search_path and ACL | pg_proc joined to pg_namespace/pg_roles; every activation/approval overload |
| Effective EXECUTE including PUBLIC/default grants | has_function_privilege plus expanded function ACLs and pg_default_acl |
| Admin trigger attachment/enabled state | pg_trigger and pg_get_triggerdef, including INSERT/UPDATE coverage |
| Actual security function bodies | pg_get_functiondef for the named functions, with any secret literals redacted before export |
| Migration/application parity | Applied migration metadata and deployed commit identification |
| Production simulation status | Authorized provider configuration metadata showing only environment category and boolean override state; no values of secrets |

Use a read-only transaction where supported and bounded catalog SELECTs. Do not invoke application functions to observe their effects. Actual trigger privilege behavior can be assessed conditionally from owner/body metadata; mutation-based confirmation belongs only in an isolated database.

## Regression execution status

No exploitation or mutation tests executed in S0. Existing security suites are not automatically safe: B2C batch-print tests create orders/mark print records and set a process override; B2B tests create records and invoke scans; fixes suite creates fixtures. Prior lint/separation passes are historical results, not execution evidence for these security controls. Source review and official PostgreSQL semantic verification were completed.

## Recommended implementation order (approval required)

1. Obtain bounded deployed catalog/configuration evidence; identify currently exposed privilege and data boundaries. Do not delay the known source renewal fix merely because live exposure is unknown.
2. Close unpaid subscription activation and all production simulation routes while preserving existing emergency access.
3. In the same security release, restrict sensitive-table grants/policies and all privileged RPC overloads; fix admin INSERT/UPDATE protection. Sequence these approved changes transactionally where possible so no temporary privilege gap appears.
4. Restrict forged paid-order INSERT/transition paths and establish server-authoritative payment/fulfilment ownership.
5. Restore non-destructive privacy withdrawal and enforce it consistently in API, database/fallback reads and alerts; this is a critical privacy fix, not optional onboarding polish.
6. Run the isolated role/authorization/payment/privacy matrix, then owner-approved preview verification. Report actual executed outcomes before any separately authorized production deployment.

No implementation performed. Await founder approval for remediation and any new live metadata access.
