# JAGA S1 Security Remediation and Release Plan

**Date:** 14 October 2026. **Status:** Design only; founder approval required.

**Goal:** Close unpaid entitlement, production simulation, privacy withdrawal and database authorization gaps with minimal changes while preserving authorized emergency access and B2B operations.

**Architecture:** Keep Express as the authorization boundary and Supabase owner RLS for legitimate account reads. Deny unsafe financial writes until verified payment processing exists. Enforce privacy in public responses and scans, not only React rendering. Database changes are conditional on applied catalogs and ship with their dependent application compatibility changes.

**Stack:** React/TypeScript, Express, Supabase/PostgreSQL, Vercel. No new account system, gateway, dependency or onboarding redesign in this release.

## Evidence and boundaries

Reviewed the COMPLETE CUSTOMER WORKFLOW AUDIT of 14 October in this chat and `JAGA_CRITICAL_SECURITY_VERIFICATION.md`, and re-read relevant source. The complete workflow audit is conversation history; no new local copy was fabricated. Baseline branch: `perf/frontend-optimization-round2b`; HEAD `04a3615e19f6b41380af36e04b9d729145dda4a3`.

S0 found authenticated unpaid renewal, not anonymous renewal. Production simulation configuration, deployed RLS/ACLs/function owners and trigger state remain NOT VERIFIED. Broad order UPDATE is not established; paid INSERT is conditional on applied privileges. Cancelled users have deletion/deactivation paths, but deactivation currently hides the UI without suppressing public API medical fields.

Only the three requested design artifacts are created. No application code, migration, environment variable or production record is changed. SQL is prepared for founder review, not executed. No tests against live services and no new access connection established.

## 1. Founder-reviewed metadata inspection

Companion: `JAGA_S1_READONLY_SUPABASE_METADATA.sql`.

- [ ] Founder confirms intended project/environment in Supabase SQL Editor and reviews the script.
- [ ] Run the complete script only after founder approval. Read-only transaction, 10-second per-statement timeout, 2-second lock timeout, 60-second idle timeout, bounded output, ROLLBACK ending.
- [ ] Capture all sections privately, including missing objects/roles or cap hits. Do not treat empty or truncated output as safety evidence.
- [ ] Privately inspect exact policy/function/trigger definitions for flagged objects and compare source fingerprints. Script outputs hashes and structural flags rather than raw bodies or expressions to avoid secret literals. A mention of auth.uid/is_admin is not proof of a correct authorization check.
- [ ] Record deployed application commit and only non-secret deployment environment classifications separately. SQL cannot establish Vercel runtime flags.
- [ ] Record migration versions through the dashboard where available. Catalog existence alone is not applied migration history, and manual SQL may not be tracked.

Interpretation: effective privileges include table/column/PUBLIC/inherited grants; RLS must be evaluated separately. SQL Editor running as postgres cannot prove the ordinary user's access by reading customer data. Review function overloads by OID/signature, EXECUTE, owner, search_path, trigger binding and enabled state. No SET ROLE, JWT impersonation, application RPC or customer-row query is needed for metadata inspection.

Required decisions from outputs:

| Boundary | Evidence requiring hardening | Minimum action after approval |
|---|---|---|
| Internal B2B/audit tables | Client grants plus broad policy, RLS disabled, unsafe view or RPC path | Revoke direct client access, remove broad policies, retain server operations |
| users | Client sensitive-column INSERT/UPDATE; ineffective trigger owner/coverage; public SELECT | Restrict sensitive writes, fix trigger, owner-only reads; coordinate signup |
| orders | Client INSERT allowing status/price, UPDATE or unsafe indirect function | Server-only financial writes; owner read remains |
| privileged functions | PUBLIC/anon/authenticated EXECUTE, missing caller checks, unsafe path | Restrict every overload and add internal server authorization |
| profiles/contacts | Anonymous direct SELECT or public compatibility path | Owner-only direct reads; public access through filtered API only |

P0-A/B/C application defects do not need live database exploitation proof to design or fix. Do not delay those fixes awaiting an exploitation attempt.

## 2. Patch design — P0-A unpaid subscription reactivation

**Existing files/functions:** `api/index.ts:1713` POST `/subscription/:userId/reactivate`, `verifyUserServer:212`, `getAuthenticatedUser:185`; `src/App.tsx:869` handleReactivateSubscription. Guarded simulation endpoints at API lines 805 and 1517.

**Smallest production-safe change:** preserve route, bearer verification and path ownership check. Replace the active upsert/demo mutation with HTTP 503 `{success:false, code:'PAYMENT_VERIFICATION_UNAVAILABLE', error:'Verified payment is required before renewal.'}` after ownership validation. Do not return a subscription success object. Remove production-capable demo-store mutation from this handler. Existing frontend error handling can consume this shape; add BM/English unavailable-payment explanation rather than a success toast. Invalid auth remains 401; foreign user remains 403. No subscription fields change for active, past_due, cancelled or absent records.

No generic admin bypass or client receipt/redirect success accepted. Existing admin subscription status management must be inventoried and limited to explicit audited administration; it is not a public renewal authorization method. If manual commercial entitlement is desired, require a separately approved product/accounting policy; do not infer it here.

**Test functionality:** keep mock fixtures seeded through isolated test setup rather than using this production entitlement route as a test backdoor. If existing test harness depends on it, adapt the harness on the isolated test branch; do not weaken endpoint rejection.

- [ ] Add denial tests A01–A06 in the regression matrix against current isolated behavior; demonstrate the unpaid-write failure.
- [ ] Implement the above narrow denial and frontend error message.
- [ ] Assert zero DB/demo-store entitlement writes for denied requests; run owner/cross-owner compatibility checks.

**Gateway boundary:** S1 intentionally leaves production purchase/renewal unavailable where no verified provider exists. Future gateway work will replace denial with server-created pending checkout and verified, idempotent events. S1 does not claim commercial payment functionality.

## 3. Patch design — P0-B production simulation guard

**Files:** `api/index.ts:238` isSimulatedPaymentAllowed and its two callers; `src/App.tsx:4117` test-control rendering; `scripts/test_b2c_batch_print.cjs:29` isolated test override. New tests may use `scripts/test_s1_security.cjs`; no dependency required by design.

**Proposed guard decision order (pure configuration logic):**

1. Any production marker (`NODE_ENV=production` OR `VERCEL_ENV=production`) => false, regardless of override.
2. Any hosted marker (`VERCEL`, nonempty VERCEL_ENV) => false, including Preview. Do not accept real-data previews as isolated tests.
3. Require NODE_ENV exactly development or test, explicit `JAGA_ISOLATED_TEST_MODE=true`, and existing ALLOW_SIMULATED_PAYMENTS=true => permit simulation. Missing/contradictory/unknown configuration => false.
4. Before enabling that mode, the isolated runner must confirm an allowlisted disposable Supabase project/local database, no production credentials, and disabled/captured email/SMS. These flags are test setup, not a change to live deployment environment.

This protects production markers absolutely and defaults closed; no environment flags can prove a maliciously mislabelled deployment is isolated. Review provider settings and keep production build/deployment free of test configuration as a release gate. Hosted simulation is denied even if overrides are accidentally present. Update affected isolated scripts explicitly; standalone production-build tests should verify denial rather than overriding it.

Keep middleware authentication before guard and no subscriptions required to purchase stickers. Reject with existing HTTP 503 failure shape plus stable error code; write nothing before rejection. Frontend test controls need both development build mode and test flag; hiding UI is secondary, never the server gate.

- [ ] Add pure configuration and route side-effect tests B01–B05.
- [ ] Implement the decision order, retain safe simulation only in verified isolated runner.
- [ ] Enumerate every paid/entitlement writer, including renewal, restore/admin paths and family billing updates; separate approved administration from checkout.

## 4. Patch design — P0-C server-enforced withdrawal

**Files:** `api/index.ts:313` public GET, `981` toggle, `1019` profile PUT, `1304/1386` deletion, `1764` scan, `3799` resolver; `src/App.tsx:1041` loadPublicProfile, `1662` save gating, `1785` toggle, `6042` disabled Save; `src/lib/db.ts:534` fallback writes. Use existing fields, no new activation model in S1.

### 4.1 Public response gate

After fetching profile and before owner/contact queries, apply one shared privacy decision in API code:

```text
missing/deleted => 404, success:false, no profile/user/contact/sticker payload
hidden => 200, success:true, is_private:true, no sensitive payload
inactive (is_active === false) => 200, success:true, is_private:true,
                                is_inactive:true, no sensitive payload
otherwise => existing activation and granular allowlist logic
```

Adding is_inactive is optional metadata; the existing frontend already recognizes is_private. Preserve no-store/noindex, known route URLs and still-authorized emergency access after subscription lapse. Do not use subscription or SMS availability as the public gate. Never remove sticker eligibility globally as part of this fix.

### 4.2 Withdrawal without paid medical editing

Add one small authenticated owner-checked `PATCH /api/profile/:id/privacy` endpoint and a dedicated “Hide emergency information / Rahsiakan maklumat kecemasan” control available for all subscription states. Body allowlist: `{is_hidden:true}` only for S1 full withdrawal. Strict boolean validation; reject other fields/false/unknown keys with 400, wrong owner 403, deleted/missing 404. Update only is_hidden and updated_at, check write error and confirm success. Do not accept medical/contact/financial fields. No subscription read is needed.

Keep existing toggle endpoint ungated by subscription; validate newStatus as boolean rather than coercing arbitrary values, and make inactive suppression effective through the shared gate. Re-publication and granular privacy editor remain existing paid-path policy unless separately approved; S1 guarantees withdrawal without requiring a destructive delete or renewal.

Frontend updates local state only after persisted success, clears public-view medical/contact/owner/sticker state on withdrawal, and reports retry on failure. Existing profile edit remains subscription-gated; privacy is a separate action, not a general bypass.

### 4.3 Fallback and scan paths

- Remove direct Supabase/localStorage fallback from public loadPublicProfile. Public reads must use the filtered API even when viewer is an authenticated owner; RLS owner reads must never become a public-response bypass. Clear stale viewing data before each load and on failure. On API/network failure show a retry/unavailable state, never cached medical records. Removing this fallback may reduce outage availability, but weakening RLS is not an acceptable recovery strategy; keep API dependencies independent of payment/notifications and test failure rendering.
- For private/inactive/deleted stubs, return before GPS prompts and dispatchScanLog. In `/scan`, apply the same privacy gate immediately after fetching profile, before contacts/owner data and notifications; return generic `{success:true,alertSent:false,emailSent:false,smsSent:false}` without recipient, identity, medical or location metadata. Do not log new withdrawn-profile scans in S1; leave existing historical scans untouched. Still log authorized cancelled scans under existing rules.
- Remove public scan response `recipient` and phone-bearing status messages; line 2070 currently exposes targetRecipient. Keep response keys needed by UI (success, sent/cooldown booleans) and generic text. No account/phone value is required for scanner feedback.
- Keep `/s/{identifier}` redirect contract for active stickers; target API gate prevents downstream disclosure. Disabled-sticker resolver remains 410. Tests cover UUID and PIN URLs, query-form profile routes, JSON Accept headers and direct /api/profile access.
- Remove direct profile/contact write fallback on fetch/JSON failure from db.updateProfileAndContacts for real Supabase operation. Return failure and preserve input. That fallback currently bypasses server subscription/validation behavior and cannot confirm withdrawal persistence.
- Check each deletion write result; account delete must not report successful withdrawal if its profile update failed. Preserve owner checks and explicit DELETE confirmation.

There is no promise to revoke data already downloaded by another party; guarantee applies to subsequent completed public requests. Test in-flight response/alert races. Already delivered responses cannot be recalled; if strict immediate alert cancellation is required, obtain separate approval for serialized/outbox dispatch rather than broad refactoring in S1.

- [ ] Write C01–C12 with medical/contact sentinels and captured notifications.
- [ ] Implement shared gate, privacy action and fallback removal as one compatible patch.
- [ ] Verify failure states, repeated withdrawal, no stale medical view, no alert recipient leakage, and continued authorized cancelled emergency access.

## 5. Patch design — P0-D admin and order writes

**Conditional DB inputs:** sections 02–05, 09–11 of metadata SQL plus private review of trigger/function bodies. Actual migration names/content are designed only after outputs; no executable hardening migration is included in S1.

### 5.1 Users and admin flag

Affected source: schema lines 176/180/352, V3 protect_user_admin_flag, db.signUp at line 187 (full user upsert at 224), API admin-flag endpoint at 2818.

Prefer no client INSERT into users; signup trigger creates the row. Revoke broad client UPDATE and sensitive column grants, then grant only explicitly necessary owner-edit fields (full_name/phone if retained). Keep owner-only SELECT. Remove client ability to change id, auth_user_id, is_admin and server-owned consent/account flags. An explicit column grant does not cancel a table-level UPDATE grant; revoke table grant first and inspect inherited/PUBLIC grants. Do not alter shared Supabase auth-role defaults globally.

**Compatibility patch:** remove signup's full-row upsert of server-owned identity/consent fields. After an authenticated session exists, persist explicit consent through existing `/user/pdpa-consent`, and update approved account fields through a narrow authenticated server operation if column grants are insufficient. When email confirmation is required, show pending verification and persist consent only after explicit confirmation with an authenticated session. Do not invent or auto-accept consent from metadata. Check all persistence results before reporting completion. Verify signup trigger creates exactly one initial profile. This is required security compatibility, not a new onboarding design.

Trigger defense: cover INSERT and UPDATE. For untrusted callers, reject an INSERT with is_admin=true and any change to sensitive existing fields. Remove SECURITY DEFINER current_user allowlist as caller authorization. Keep protected mutation behind verifyAdminServer and an internally authenticated service role path. Use invoker-context trigger checks or a definer function with a narrow validated request-context server-role check and safe path; choose exact variant only after owner/ACL review. SQL Editor maintenance may use a separately documented privileged session identity; do not let its exception apply to ordinary JWT requests. Preserve existing admin API's self-change/ownership restrictions; no direct browser-admin DB grant needed.

### 5.2 Orders and subscriptions

Revoke client/PUBLIC order INSERT/UPDATE/DELETE and remove permissive write policies after catalog review, retaining owner SELECT. Checkout already uses server creation, so a client paid insert is unnecessary. Inspect extra policies, SECURITY DEFINER writers and views, not just named policies. Keep server price RM5 and owned orders, not subscription-gated purchase. Client subscription writes remain denied. Existing administrative status changes stay server-admin-only; they must not allocate duplicate stickers or silently represent unverified commercial payment.

No backfill, customer cancellation or deletion. Historical questionable records need a separately approved reconciliation audit; do not mutate them during hardening.

- [ ] Reproduce sensitive INSERT/UPDATE/UPSERT cases with isolated deployed-equivalent grants.
- [ ] Coordinate signup patch with user grants/trigger change in staging, test email-confirmation variants.
- [ ] Verify approved admin mutation, direct owner denial, legitimate order reads and existing print queue operations.

## 6. Patch design — privileged RPCs

**Affected:** activate_sticker(text,uuid) V5 line 28; activate_sticker(text,uuid,uuid) V6 line 68/schema 425; approve_field_collection all signatures V12/V13; db.activateStickerViaRpc at 879; API activation at 686 and B2B approval at 3508.

Minimum route: make these mutation RPCs server-only. Revoke EXECUTE from PUBLIC/anon/authenticated on every existing overload; preserve/grant intended service execution. Remove unused direct-client activation fallback if present; keep authenticated Express activation and existing URL contracts. Add internal server request-context check even with restricted ACL; do not authorize via function-owner current_user. Reject missing/untrusted context before any query/write. Set search_path to trusted explicit schemas or empty with qualified objects. Owner must have only needed privileges; ownership change is catalog-dependent and must preserve called tables/functions.

Do not drop legacy overloads blindly. Restrict unused ones and leave them inaccessible pending usage evidence; if required server usage exists, give them equivalent checks. Activation must enforce account consent, profile ownership/eligibility and lock the sticker or use a conditional unclaimed update with affected-row validation. Direct server RPC authorization complements API checks; the browser user ID cannot authorize itself.

B2B approval keeps transactional record locking/consent checks, rejects all non-pending states (not only approved), and keeps creating organization-owned worker/profile/contact/sticker entities exactly once. Admin proof remains in Express; service-only DB boundary prevents ordinary direct RPC approval. A service credential's ability to perform these operations is intentional server trust, not a public client capability.

Default ACL adjustments are scoped to actual creating role/schema and future privileged functions, not global blanket changes to Supabase internals. Explicit ACLs for current functions are mandatory; defaults alone do not fix them.

- [ ] Test all overloads and direct REST RPC routes under anon/owner/admin-browser/server roles.
- [ ] Apply exact conditional ACL/body patch in isolated DB, rerun identity/consent/concurrency cases.
- [ ] Verify server activation/approval and collision handling remain functional.

## 7. Patch design — B2B policies/table permissions

**Affected:** V8 organizations/quotations/field_collections policies lines 87/90/93; V10 sticker_lookup_audit policy; qr_stickers compatibility view; API admin routes and access-code field collection.

After applied metadata review, remove PUBLIC/client allow-all policies, revoke unnecessary anon/authenticated direct table/column permissions and retain RLS. Server service access does not need PUBLIC allow-all RLS; verify actual server role behavior. If a non-bypass server role is intentionally used, create narrowly targeted policies for it, not all users. Admin browser continues through server authorization, not direct broad table access.

Keep field collection through server access-code verification: `/organizations/:id/field-info` and `/field-collections` use service queries. Denying direct anon DB writes must not disable legitimate code-authorized collection. Verify missing stored access code is rejected (current condition at API line 3081 can accept supplied code when stored code is absent); fix both field-info and collection validation to require configured nonempty match. Do not expand field-code visibility or bypass consent. Keep B2B subscription exemption and existing dynamic workforce print geometry.

Restrict compatibility-view grants when they expose raw stickers; avoid changing view security mode without dependency/version evidence. Internal audit tables should never reveal PINs to ordinary clients. Preserve admin/server audit insertion and review operations.

- [ ] Review catalog-dependent objects and usages, design explicit policies/ACLs transactionally.
- [ ] Verify field collection, atomic approval, roster/quotation workflows and printing using isolated fixtures.

## 8. File and release boundaries

| Planned application change | Purpose |
|---|---|
| api/index.ts | Entitlement denial, simulation guard, privacy gate/action, scan sanitization, admin/RPC/field-code boundary |
| src/App.tsx | Privacy withdrawal control, safe public load, bilingual failure states, minimal signup compatibility |
| src/lib/db.ts | Privacy call, restricted signup data writes, remove authorization-bypassing fallbacks |
| src/lib/translations.ts | BM/English withdrawal/payment-unavailable/error labels |
| scripts/test_s1_security.cjs (proposed new) | Pure/mock and isolated API security checks; must refuse production target |
| Existing isolated suites | Test setup/notification interception and accurate failure reporting |
| Future approved narrow SQL migration(s) | Only catalog-confirmed policies/ACLs/triggers/RPCs; not authored/executed in S1 |
| supabase_schema.sql (future) | Align baseline with approved security definitions; do not apply baseline to production |

No print geometry, QR destination, B2B business workflow, digital-only activation entitlement or gateway implementation change belongs in this release.

### Implementation/release order after explicit approval

1. Founder metadata review, applied-state decision sheet, authorized release scope and isolated test project.
2. Prepare one feature-branch patch for P0-A/B/C and its tests; no push/deploy without separate authorization. Keep known defects closed regardless of pending database exposure confirmation.
3. Prepare catalog-specific P0-D migration design with signup compatibility patch. Review exact statements, grants/role behavior and preservation of server operations before execution approval.
4. Validate combined release in disposable DB and Preview without production credentials; production simulation must remain denied in Preview too. Seed fixtures via test setup, never simulation-enabled production build.
5. Run actual repository TypeScript/build commands and safe isolated security, root B2B, B2C print/separation suites plus browser journeys. Fix root B2B suite's finally process.exit(0) failure masking before using it as a release gate. Preserve the root test command.
6. Obtain explicit founder approval for reviewed deployment and migration separately. If coordination spans app+DB, use compatible app first, transactional ACL/trigger changes next, then verify; do not deploy restrictive user grants before compatible signup. Emergency API privacy gate and entitlement rejection should ship promptly if database review is delayed.
7. Observe non-sensitive error rates and metadata parity. No automatic real scans, orders or test users in production. Production smoke checks use approved metadata/static paths; state-changing checks remain isolated.

### Acceptance and rollback

Release requires all critical regression rows PASS, no unexplained metadata gaps, no credential/customer payload leakage, no unpaid writes, no production simulation, and working legitimate B2B/print/legacy emergency paths. Test failures are not waived based on historical scores.

Capture prechange code revision, function signatures/owners/ACLs, policies and trigger definitions privately before approved migration. Proposed DB changes are additive/narrow with no customer-data backfill. Transactionally abort failed migrations. Roll back optional UI or implementation internals while keeping unpaid activation denial, production simulation denial, privacy exclusion and sensitive-column/RPC restrictions. Never restore broad policies or owner-definer exemptions to repair a workflow; use narrow compensating permissions. Persisted withdrawal remains authoritative across rollback. If no secure rollback is available, keep affected paid/admin operation unavailable until repaired while preserving authorized emergency access.

## 9. Founder decisions needed

Approve exact app fixes and intentional temporary unavailability of production checkout/renewal until verified payment exists; review/run metadata script manually; provide redacted findings for conditional migration design; confirm privacy withdrawal response/status and alert suppression; approve isolated environment and later release actions separately. Future gateway selection, combined checkout, digital-only eligibility and reconciliation are separate projects.

## Verification of S1 deliverables

Files reviewed locally for scope, coverage and SQL catalog-only structure. SQL not executed/parsed by a live PostgreSQL server; runtime compatibility is NOT VERIFIED. No application tests run for this design-only round. Read-only transaction settings are script instructions only, never executed against production here.

References: [PostgreSQL privilege inquiry functions](https://www.postgresql.org/docs/current/functions-info.html), [default ACL catalog](https://www.postgresql.org/docs/current/catalog-pg-default-acl.html), and S0's linked policy/function semantics. Applied catalogs take precedence over historical source comments.
