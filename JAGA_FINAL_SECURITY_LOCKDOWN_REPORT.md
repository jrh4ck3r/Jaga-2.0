# JAGA FINAL SECURITY LOCKDOWN REPORT

Date: 14 October 2026 (Asia/Kuala_Lumpur)

## Release decision — CONDITIONALLY READY

Approved application security fixes are implemented and the final TypeScript/build, synthetic API tests and selected intercepted browser journeys pass. **This is not authorization to launch or deploy.** Actual applied Supabase policies/grants, privileged RPC bodies/owners and admin-trigger behavior remain NOT VERIFIED. No approved live catalog results or disposable Supabase database were available. The database portion cannot be signed off as SECURITY READY.

Commercial billing is not ready: production checkout/renewal intentionally remains unavailable until a separately approved verified payment gateway exists. This sprint did not implement billing, SMS integration, a new activation system or onboarding redesign.

## 1. Baseline and safety

- Starting/release-base checkout: `perf/frontend-optimization-round2b`, HEAD `04a3615e19f6b41380af36e04b9d729145dda4a3`.
- Dedicated branch created: `codex/security-lockdown-s1`, from that HEAD. No different base was checked out or inferred from unverified production state.
- All pre-existing deleted `.agents` configuration files and untracked documents remain untouched.
- Read the project instructions/context, S0/S1 material and complete workflow audit in conversation history; re-read affected source before edits.
- No Supabase metadata script executed; no customer rows, real orders, production test users, financial transactions, notifications, migrations, commits, pushes, merges or deployments.
- Tests use in-memory synthetic database fixtures and intercepted browser responses. Supabase and dotenv imports are replaced in the synthetic API harness; outgoing fetch/Resend are blocked. Browser permits only its ephemeral loopback server and fulfils all remote requests with synthetic responses. No real email/SMS sent.
- Build-generated dist outputs are ignored artifacts; production server was not started with workspace credentials.

## 2. Exact files modified/created

| File | Change |
|---|---|
| `api/index.ts` | Deny unpaid renewal; use isolated simulation guard; suppress withdrawn public JSON/scans; owner-only privacy endpoint; strict toggle persistence; checked deletion/contact-delete errors; remove public recipient/message leakage; require configured worker access code |
| `api/security.ts` (new) | Pure shared privacy decision and fail-closed simulation/environment boundary |
| `src/App.tsx` | Clear public view before load; remove direct database public fallback; skip private scans; checked draft save; bilingual renewal failure; cancelled-compatible hide control; development-only test button |
| `src/lib/db.ts` | Checked privacy PATCH client; remove direct database/local cache write fallback on profile-save failure |
| `test_b2b_suite.cjs` | Isolation guard; API-only test import; remove finally/process.exit(0) that masked errors |
| `scripts/test_b2c_batch_print.cjs` | Isolation guard and API-only import; remove hosting marker that conflicts with simulation denial |
| `scripts/test_pre_launch_security.cjs` | Isolation guard in parent and child process |
| `scripts/require_isolated_test.cjs` (new) | Refuse integration suites before dotenv unless explicit loopback test mode and no delivery credentials; prevent .env loading |
| `scripts/load_test_api.cjs` (new) | Bundle API into memory for isolated integration runners without standalone server side effects |
| `scripts/test_s1_security.cjs` (new) | 48 synthetic API/security assertions using the actual bundled Express API and mocked Supabase |
| `scripts/test_s1_browser.cjs` (new) | Real installed Chrome, synthetic/intercepted local production-build checks |
| `supabase_migration_s1_security_conditional.sql` (new) | Guarded review-only partial DB hardening draft; deliberately ends in ROLLBACK |
| `JAGA_FINAL_SECURITY_LOCKDOWN_REPORT.md` (new) | This release evidence and gate |

Tracked sprint diff before this report: six existing files, 121 added / 131 removed lines. New files are additional and not included in that tracked numstat. Git's aggregate diff also shows the three pre-existing deleted configuration files; they are not sprint changes. No unrelated styling, print geometry, dependencies or business prices changed.

## 3. Confirmed vulnerabilities fixed

### A — Unverified subscription activation

POST `/api/subscription/:userId/reactivate` retains Supabase bearer verification and ownership rejection. It now returns HTTP 503 with `PAYMENT_VERIFICATION_UNAVAILABLE`, English/BM explanations and `success:false`. It performs no subscription upsert or demo entitlement mutation. Existing frontend failure handling now selects the bilingual explanation; synthetic browser QA confirms no success state.

The finding is authenticated unpaid renewal, not anonymous renewal. Ordinary public activation and checkout cannot bypass this denial. Existing paid subscriptions are not backfilled, cancelled or altered by the fix.

### B — Simulated payments in hosted/production environments

`simulatedPaymentsAllowed` always denies NODE_ENV production, any VERCEL marker and every VERCEL_ENV including Preview, regardless of override flags. Missing/unknown configuration fails closed. Simulation requires exact development/test mode, explicit isolation and override flags, a loopback Supabase URL and no SMS/Resend delivery configuration. Remote test projects are conservatively denied because isolation cannot be verified from an arbitrary URL.

Both customer simulation endpoints retain authentication and reject before writes. Renewal cannot simulate success at all. Hidden frontend buttons are secondary; they are development-build-only and do not authorize the server.

Customer entitlement writer review: activation-with-payment is guarded; renewal denies; shop paid creation is guarded; family add/delete adjust profile counts/monthly amount but do not grant active subscription status; subscription GET/profile-save/scan lifecycle updates only move existing past_due to cancelled. Admin subscription status and restore remain server-admin-only operations, not substitute customer payment endpoints. Their authorization depends on the unresolved database admin-flag boundary, so no blanket deployed entitlement guarantee is claimed.

### C — Withdrawal enforced at the public boundary

Inactive and hidden profiles return a non-sensitive private stub before fetching account/contact data; deleted profiles remain 404. Existing /p and /s URLs and authorized emergency field shaping remain compatible. Subscription cancellation is not a public information gate.

New `PATCH /api/profile/:id/privacy` accepts only `{is_hidden:true}`, checks authentication/ownership/non-deletion, writes only privacy state/time and confirms a returned saved row. It requires no subscription and cannot alter medical, contact or financial data. Dashboard hide action exists for cancelled users and updates UI only after success. Existing deactivation remains subscription-independent and rejects nonboolean status.

Public loading no longer falls back to owner Supabase/localStorage reads after API failures; previous medical/contact/owner/sticker state is cleared before requests. Private stubs do not trigger GPS/scan dispatch. Scan API stops withdrawn/missing/error profiles before owner/contact lookup, logging or alerts. For still-authorized cancelled profiles, information and scan logging remain available with existing alert suppression.

Public scan response no longer includes `recipient` or provider/phone-bearing status messages. Generic submission/log status preserves scanner feedback. Notification-provider failures cannot govern public-profile access.

### D — Persistence outcomes

Privacy PATCH checks database errors and returned affected row; toggle checks persisted row; account deletion checks profile, sticker and cancellation writes; profile/contact save checks contact deletion errors. API failure no longer triggers a direct database/local success fallback. Activation draft handler checks `{success,error}` before saying saved or moving to payment; failed saves retain form input for retry.

These operations are still separate database writes; no new transaction/medical-record architecture was introduced. Partial account deletion can leave withdrawal completed before a later operation fails, but it is not falsely reported as full success. Contact replacement is not yet atomic; see remaining P1.

### Worker collection authorization

Both organization field-info and field-collection submission now require a configured nonempty access code matching the provided code. Missing configured code previously accepted arbitrary supplied codes. Synthetic GET tests verify missing/wrong rejection and correct configured code acceptance. Full submission/approval database transactions remain unverified.

## 4. Database metadata status

**NOT VERIFIED IN DEPLOYED DATABASE.** No approved metadata results are present. `JAGA_S1_READONLY_SUPABASE_METADATA.sql` remains unexecuted. Source concerns about B2B/audit allow-all policies, users sensitive-column writes, trigger definer privilege checks, forged paid INSERT, PUBLIC RPC EXECUTE and legacy overloads remain conditional exposure risks until catalogs are reviewed.

Anonymous renewal and unrestricted owner order UPDATE were not established in source; these are not relabelled as confirmed exploited findings. No exploit attempt occurred.

## 5. Migrations prepared/tested

`supabase_migration_s1_security_conditional.sql` is a **partial, guarded, review-only draft**, not a deployable complete S1 migration. It refuses by default unless catalog-review and isolated-database verification settings are explicitly supplied by a reviewer, and always rolls back. It proposes direct-client restrictions on internal B2B/audit relations/views and paid-order writes, removes applicable broad policies, restricts all activation/approval/deactivation overload EXECUTE grants to service role, and aborts if inherited access remains.

The draft does not alter user grants/triggers, function ownership/bodies or historical records. Those require actual metadata and a coordinated signup compatibility change: current signup upserts server-owned identity fields. Broad user revocation now would risk breaking registration. No privileges were guessed or applied. The draft has not been executed or validated by PostgreSQL; isolated migration compatibility is **NOT VERIFIED**.

Approval settings are guardrails, not proof of environment identity. Founder must verify project identity and review exact catalog-dependent statements before any execution. An approved release migration must be prepared from the reviewed results; do not change ROLLBACK to COMMIT and run it as an unreviewed production fix.

## 6. Test commands and actual results

| Command | Actual final result | Evidence boundary |
|---|---|---|
| `npm run lint` | PASS, exit 0 | TypeScript noEmit after final app changes |
| `npm run build` | PASS, exit 0 | Vite production and esbuild server; existing chunk-size warning only |
| `node scripts/test_s1_security.cjs` | PASS, 48 assertions, exit 0 | Actual Express routes, in-memory mocked DB; not live RLS/RPC proof |
| `node scripts/test_s1_browser.cjs <bundled-playwright-path>` | PASS, 11 checks, exit 0 | Installed Chrome headless, local dist, synthetic/intercepted traffic |
| `node scripts/test_b2c_b2b_separation.cjs` | PASS, six groups, exit 0 | Copied template and source-marker assertions; not physical print QA |
| `git diff --check` | PASS, exit 0 | No whitespace errors; line-ending warnings informational |
| `node test_b2b_suite.cjs` | BLOCKED / NOT VERIFIED | Guard deliberately exits 1 before .env/API/database use; no isolated DB |
| `node scripts/test_b2c_batch_print.cjs` | BLOCKED / NOT VERIFIED | Same verified guard refusal |
| `node scripts/test_pre_launch_security.cjs` | BLOCKED / NOT VERIFIED | Same verified guard refusal |
| SQL metadata / conditional migration | NOT VERIFIED | Never executed |

Initial build/test attempts hit sandbox esbuild spawn EPERM; explicitly approved reruns succeeded. Browser first failed because bundled Chromium was unavailable; installed Chrome was used without downloading dependencies. Two browser assertions/waits and one synthetic fixture were corrected (contact name versus normalized tel href, network-idle/navigation, missing consent before ownership test). Final reruns pass; initial failures are not hidden or described as passing.

S1 coverage includes anonymous/cross-owner renewal, repeated forged receipts, no writes on denial, production simulated operations, hidden/inactive/deleted JSON and scans, cancelled authorized access/logging, owner/cross-owner privacy, mass assignment, failed writes, strict status booleans, worker code checks, legacy sticker redirect, eligible/repeated activation **with mocked RPC**, ordinary/admin API checks and environment/delivery matrix.

No claim is made for verified payment success, applied database escalation denial or actual concurrent Postgres transactions.

## 7. Browser QA results

Executed desktop/mobile checks use real compiled React rendering with synthetic Supabase/REST responses and the mocked local API:

| Journey | Result |
|---|---|
| Authorized mobile public emergency profile | PASS synthetic rendering |
| Emergency contact link | PASS synthetic contact action rendered; not dialled |
| Hidden/inactive/deleted profile refresh | PASS, medical/contact content absent |
| Mobile physical activation | PASS PIN form renders; real RPC completion NOT VERIFIED |
| Login form and synthetic login | PASS; deployed Auth/session recovery NOT VERIFIED |
| Cancelled dashboard renewal | PASS, controlled unavailable explanation; no success |
| Cancelled dashboard privacy withdrawal | PASS, database mock persisted hide and UI confirms |
| Narrow viewport | PASS no horizontal overflow on final dashboard |
| Registration and explicit PDPA persistence | NOT VERIFIED, no isolated Auth/DB |
| Admin dashboard, print queue, organization management | NOT VERIFIED full browser journeys; backend admin check/separation assertions only |
| Real physical scan decoding, B2C print allocation, B2B worker approval | NOT VERIFIED |
| Hosted Preview/deployed revision | NOT VERIFIED |

Test source is retained for reproducible reruns. No production login session or real customer payload was used.

## 8. Remaining P0/P1 release gates

**P0 conditional database gates:** applied users INSERT/UPDATE privileges and admin trigger semantics; public/private table grants and RLS; privileged RPC EXECUTE/internal authorization/owners/search_path/all overloads; paid-order INSERT and indirect writer paths; audit/view exposure. These are source-supported risks, not demonstrated live exploits. Must obtain metadata, approve exact fixes and run role/transaction tests in isolation before SECURITY READY.

**P0 commercial launch requirement:** verified payment processing is absent; production billing is securely unavailable. Security fixes do not make commercial billing ready.

**P1 verification gaps:** real registration/PDPA persistence, B2B approval, print queue operations, live session recovery and database concurrency have not executed. Root harness masked failures are fixed but its actual DB suite remains blocked.

**P1 persistence limit:** medical-profile/contact replacement remains non-atomic; successful contact deletion followed by failed insertion can require recovery. Failure is now reported rather than masked. An approved atomic database save is a separate narrow follow-up, not silently implemented without catalog/test evidence.

**Privacy concurrency limit:** requests begun after completed withdrawal are suppressed. Data already downloaded or an alert already dispatched cannot be recalled. Strict serialization of in-flight dispatch/withdrawal is not implemented; synthetic tests do not claim that guarantee.

## 9. Rollback strategy

Changes remain uncommitted on the security branch. Review only sprint paths when reverting; do not restore or delete pre-existing .agents/doc changes. Existing QR identifiers, geometry, prices and customer entitlements are unchanged. No production data rollback is needed because no production writes occurred.

Retain unpaid-renewal denial, hosted simulation denial and server privacy exclusion during any rollback. Revert optional UI/test internals separately; preserve completed is_hidden/is_active/deleted_at state. Do not restore direct public fallbacks, sensitive scan recipient fields, PUBLIC privileged RPC access or owner-definer admin exceptions as a workflow repair. Keep affected paid/admin operations unavailable if no secure rollback is possible. Conditional SQL always rolls back and has not changed any catalog.

## 10. Founder approvals still required

1. Review these uncommitted application changes and the evidence; no commit/push/merge/deploy authorized yet.
2. Separately authorize founder-run live read-only metadata inspection or supply reviewed redacted results.
3. Provide/approve a disposable loopback Supabase environment with synthetic fixtures and no delivery credentials for remaining integration/migration tests.
4. Approve exact catalog-specific DB remediation with signup/admin/service compatibility after inspection; separately authorize any eventual migration or deployment.
5. Select and implement a verified gateway separately before commercial billing launch.

Implementation stopped for founder review. No broad new audit or unrelated feature work remains in this sprint.
