# JAGA audit remediation — implementation and local verification

**Date:** 28 October 2026. **Branch:** `codex/audit-remediation-20261028`.

**Production readiness: NOT READY.** Application changes and the proposed database contract have passed local checks, but the required database installation, applied privilege/trigger review and production exposure verification remain outstanding. Do not deploy this application independently of its reviewed database dependencies.

## A. Executive summary

Implemented the confirmed consent, notification, contact-save, expiry, administrative financial-write, sensitive-cache, rate-limit, error-disclosure, dependency and eager-PDF findings. Completed the existing founder deletion path without a destructive fallback or a complicated dependency dashboard. Added database-side subscription search/pagination, ordinary customer pagination, admin quick-find, core BM document labels and accessible form labels. Reused the existing document builders, corporate letterhead, QR routes, authentication and CHIP implementation.

The SQL is implemented and tested only in disposable embedded PostgreSQL. It has **not** been installed in Supabase. Registration recovery, consent, profile/contact saves, shared abuse controls, scan reservations and administrative writes now rely on explicit transactional contracts; missing contracts produce controlled failures instead of unsafe fallbacks or false success.

Preserved CHIP Test Mode, disabled Resend and unconfigured SMS. SMS dispatch is disabled in application code even if credentials appear. No payment credentials, real customer records, production database policies, issued documents or mobile source were changed. Nothing was staged, committed, pushed, merged or deployed.

### Baseline and preservation

- Starting HEAD and locally cached `origin/main`: `f178d9ae329a07ac1146d1728804390252405eb3`; previous branch `codex/resume-master-admin`.
- Created the implementation branch with existing changes intact. No reset, clean, checkout of main or stash was used.
- Private checkpoint: `tmp/remediation-20261028/checkpoint.zip`, with SHA-256 manifest `checkpoint-manifest.json`. Verified 319 changed/untracked source/artifact files, including 258 mobile source files. Git binary diff/status were captured. The unchanged lockfile was separately saved before dependency updates.
- None of those checkpointed files is missing; mobile source hashes remain unchanged. This is a working-change checkpoint, not a backup of all ignored dependencies, credentials or the machine.
- Earlier partial Master/session/build safety changes were completed or reused rather than replaced. Other pre-existing dirty/untracked work remains uncommitted and must not be swept into a release wholesale.
- Final intended runtime verification uses Node **24.19.0**, consistent with `engines.node = 24.x`.

## B. Security remediation

| Finding | Local outcome and affected implementation | Evidence / remaining gate |
|---|---|---|
| SEC-01: public backend source | Retained relocation to `build/server.cjs`; public output stays `dist`. `api/requestSafety.ts`, `api/index.ts`, `server.ts`, `vercel.json` deny internal artifact paths while preserving API/document routes and frontend assets. Build validator rejects backend/maps/environment/internal source artifacts in public output. | Public build and credential-free built-host tests PASS, including deliberately planted private files in a temporary static directory. **Production removal is NOT VERIFIED; the old deployment is unchanged.** |
| SEC-02: deletion SQL trust/permissions | One consolidated SQL handoff installs invoker functions with explicit service-only execution, owner-provisioned founder binding, exact identity matching and supported overload grants. Old unsafe `*_final.sql` is retired; its old body is comments, not executable SQL. | Anonymous/authenticated direct RPC denial and ordinary-admin founder rejection pass in disposable PostgreSQL. Applied owners, ACLs and triggers remain BLOCKED pending catalog review. |
| SEC-03: destructive fallback | Existing fail-closed `masterControlRpc` path retained. Deletion requires current internal preview, exact organization identity, reason and stable request ID; one transaction handles membership, QR withdrawal, evidence retention and audit. Legacy lifecycle deletion is disabled. | 54 deletion checks PASS: stale preview, replay conflict, lost response, unknown/required FK blockers and rollback after audit/constraint failures. No service-role sequential deletion fallback remains in this organization path. |
| SEC-04: false consent coercion | Worker consent must be boolean `true`; malformed text fields are rejected before trimming/writing. Existing contact-consent strictness retained. | Actual Express handler rejects false, string values, null, missing values, objects and numeric values without a collection write. |
| SEC-05: false SMS success | `api/notificationPolicy.ts` and scan handler distinguish unconfigured/disabled/skipped/attempted/accepted/failed states. SMS never dispatches. Provider-accepted email requires a successful response with an ID; acceptance is not delivery confirmation. Recipient/message logging removed. | 20 actual-handler notification-resilience checks PASS, including fake credential presence, withdrawn profiles and unavailable scan storage. No real notifications sent. |
| SEC-06: contact data loss | `api/profilePersistence.ts` validates the full payload. `jaga_save_profile_contacts` performs owner validation and profile/contact replacement atomically. No sequential multi-table fallback. | Injected contact failure preserves the entire earlier profile and contact set in PostgreSQL. Mocked API failures return 503 and preserve input; malformed payloads return 400 before writes. Requires SQL installation. |
| SEC-07: monthly expiry | `shared/subscriptionPolicy.ts` applies expiry to all time-limited active subscriptions/grants. Monthly grace remains 14 days; annual RM39.90 reference retains 365-day grants and 30-day grace. UI uses the shared grace calculation. | Pure tests cover gateway/admin/complimentary sources, explicit revoked/suspended/cancelled states and annual UI parity. Real scheduler/reconciliation integration NOT VERIFIED. Public information withdrawal/access policy is preserved. |
| SEC-08: financial integrity | Manual `paid` order updates return 409. Legacy order/subscription status routes use audited `jaga_admin_set_status`; manual access is labeled `admin_grant`, with zero payment collected and unchanged gateway history. Frontend retries retain request IDs and use persisted responses. | Mocked payment suite PASS (42); isolated SQL validates manual paid forgery denial, unpaid-shipping denial, idempotent grants and legitimate existing paid-order fulfillment. No CHIP proof or refund is manufactured. Actual reconciliation concurrency remains a deployment gate. |
| SEC-09: sensitive cache | `src/lib/sensitiveCache.ts`, `db.ts`, `adminSession.ts`, `App.tsx` remove configured-account medical/contact caches at initialization/auth events/logout and avoid rewriting them after saves. Account changes clear sensitive in-memory state; stale loads are discarded. | Session/cache checks PASS; restored founder navigation passes in the actual browser. Explicit local demo storage remains; document drafts and SDK Auth storage are not indiscriminately erased. |
| SEC-10: abuse/scan reliability | `api/abuseControl.ts` uses bounded local guards plus shared database counters for PIN, payment, field and admin lookup attempts. Standalone ignores forged forwarding headers; Vercel ingress-derived IP handling is explicit. Scan recording/quota/cooldown reservation is atomic and rechecks withdrawal. | Shared PIN ceiling/expiry/client denial and repeated scan reservation pass in PostgreSQL. Public emergency-profile GET does not require a counter/reservation. Missing shared SQL fails closed. No paid rate-limit service added. |
| SEC-11: disclosure/escaping/CSP | Raw SQL messages removed from affected API error responses and sensitive logs; malformed JSON gets safe structured errors. Email variables are escaped and coordinates typed/bounded. Vercel CSP no longer permits `unsafe-eval`. | Actual handler malformed-input tests and CSP-enabled emergency/document browser tests PASS, including a real synthetic jsPDF download. `unsafe-inline` remains for the existing document paginator; nonce-based replacement was not improvised. |
| SEC-12: dependencies | Compatible security updates applied; Autoprefixer removed after checking active configuration/imports. No latest-major migration. | `npm audit --json`: zero findings; complete dependency tree reports no problems. Final Node24 build and regression checks pass. |

Vercel IP assumptions follow its [official request-header documentation](https://vercel.com/docs/headers/request-headers): forwarded headers are trusted only with the server's Vercel runtime marker. Actual deployed proxy/header behavior still needs Preview verification.

## C. Functional fixes

| Finding | Root cause and implementation outcome | Verification |
|---|---|---|
| FUN-01 | Truthiness treated `"false"` as consent. Replaced with strict boolean validation. | PASS, actual mocked handler |
| FUN-02 | Missing provider returned simulated success. Removed that behavior and private recipient logging. | PASS, actual handler with SMS absent/present-but-disabled |
| FUN-03 | Contact deletion preceded replacement validation/insert. Replaced with validated atomic RPC. | PASS, rollback fault injection |
| FUN-04 | Registration ignored persistence failures. Authenticated `complete-registration` atomically provisions missing user/blank profile and never changes admin or consent state. Signup checks provisioning and consent results. Sessionless email confirmation gets explicit instructions rather than false completion. | PASS, isolated provisioning/retry/no-auto-consent checks; real Supabase email signup BLOCKED |
| FUN-05 | Consent audit insert errors were ignored. Account timestamps and audit rows now commit together. | PASS, audit failure rollback and retry evidence deduplication |
| FUN-06 | Login and restoration resolved different public/Auth identifiers. Both use linked-ID lookup; failed restoration is not replaced by a fabricated account identity. Watcher handles restored sessions and cancellation. | PASS, session policy and browser founder button; real linked-account Auth integration BLOCKED |
| FUN-07 | Only annual active subscriptions auto-expired; frontend grace was always 14. Shared expiry/grace policy now covers monthly and manual entitlements. | PASS, policy tests |
| FUN-08 | Incomplete deletion API/UI contract. UI performs internal preview and submits mandatory fields with one visible confirmation; retains request across lost-response retry. | PASS, EN/BM browser and SQL deletion suite |
| FUN-09 | Browser renewal fixture used an invalid profile identifier and unfiltered identity responses; it never reached the intended unavailable state. Fixed fixture fidelity without weakening checkout validation. | PASS, complete emergency/payment browser journey |
| FUN-10 | Document browser targeted obsolete controls. Updated selectors to current builder, connected labels and verified actual save/download/reopen behavior. | PASS, 19 browser/PDF checks |
| FUN-11 | Subscription directory fetched all users/history then sliced in memory. Replaced with database filtering/counting/page selection; user directories have server ranges and visible navigation. Never-paid users remain included. | PASS, 105-user isolated pagination with stable non-overlapping pages |
| FUN-12 | `org_medical_visible` has no established business meaning. **No new visibility behavior invented.** Existing hidden/inactive/deleted and visible-field controls remain enforced. | **OPEN — founder policy decision required**; clarification was requested |
| FUN-13 | Scan insert error objects were ignored. Recording now returns explicit failure, never claims recording/notification after a failed transaction. | PASS, actual handler and isolated transaction |
| FUN-14 | Helper imported the wrong/standalone build path. It now reuses `scripts/load_test_api.cjs`; authoritative root suite preserved, including nonzero failure exit. | Corrected locally; actual Supabase suite BLOCKED by isolation guard |
| FUN-15 | Core Document Centre labels/actions and persistence notices were hardcoded/inaccurate. Added BM UI mapping, accessible control labels, environment-neutral save feedback and shorter EN/BM Master headings. | PASS, BM document controls, Master EN/BM and mobile checks; not a claim of full-product localization/accessibility certification |

Legacy paid orders remain manageable. Shipping does not create payment proof, and cancellation does not issue a refund or alter CHIP history. Unpaid orders cannot be promoted to paid through the ordinary admin endpoint. Existing authorized emergency information remains independent of provider availability; cancellation is not automatic privacy withdrawal.

## D. Codebase simplification

Extracted focused modules for request safety, shared abuse controls, notification policy, profile validation, database-backed subscription directory, sensitive cache handling, document UI labels and reusable pagination. Kept current route contracts and document/QR engines.

Removed the competing organization deletion fallback and duplicate field/PIN/admin lookup limiter implementations. Removed broad subscription-directory enrichment from the API. Replaced the notification test's duplicated idealized algorithm with the actual handler. Reused the existing API test loader instead of importing a standalone host with listening side effects.

Meaningful indicators:

- `api/index.ts`: audited 3,984 lines to approximately 3,727; fewer persistence/limiter responsibilities.
- `api/masterAdmin.ts`: 1,973 to 1,811; directory query responsibility extracted.
- App/Master views remain large. They were not rewritten to meet a line-count target; pagination, retries and state invalidation add necessary behavior.
- No active components, dynamic translation keys, icon libraries or mobile features were deleted on speculative reachability grounds.
- Serial legal-template approval queries remain a bounded performance opportunity. A new approval-storage framework or unverified database query contract was not introduced.

## E. Dependency cleanup

| Package | Before | After |
|---|---:|---:|
| Express | 4.22.2 | 4.22.3 |
| proxy-addr | 2.0.7 | 2.0.8 |
| body-parser | 1.20.6 | 1.20.9 |
| browserslist | 4.28.6 | 4.29.5 |
| nanoid | 3.3.16 | 3.3.20 |
| source-map-js | 1.2.1 | 1.2.2 |
| Vite | 6.4.3 | 6.4.5 |
| qs | 6.15.3 | 6.16.2 |
| baseline-browser-mapping | 2.10.43 | 2.11.34 |

Removed direct `autoprefixer`; the actual Tailwind Vite integration remains and builds successfully. Retained the two used icon systems, Motion, Three/postprocessing, jsPDF/html2canvas, QR and Resend dependencies. Used packages were not removed merely because they are heavy or delivery is currently disabled.

Added exact dev dependencies for already-used test tools: `@electric-sql/pglite@0.5.12` and `playwright@1.62.1`. Tests no longer depend on a private temporary PGlite installation or a globally bundled Playwright package. Browser checks use installed Chrome; a clean CI host still needs an approved browser installation. Install scripts were disabled during package changes.

## F. Performance

`onlyExplicitManualChunks` prevents shared helpers from pulling the PDF engine into the initial static graph. Existing dynamic PDF imports remain. Production HTML no longer preloads the PDF vendor chunk. Actual export/download succeeds under the tightened CSP.

| Measurement | Audit baseline | Final local build |
|---|---:|---:|
| Main JS | 653,808 B / 179,543 B gzip | approximately 658 KB / 181 KB gzip |
| PDF vendor | 786,952 B / 242,812 B gzip | approximately 659 KB / 196 KB gzip, lazy |
| Initial known eager/static import set | approximately 1.72 MB / 497 KB gzip | approximately 935 KB / 256 KB gzip |
| PDF vendor in initial static imports/preloads | Yes | No |

The aggregate comparison is roughly a 46% raw reduction in the identified initial import set, not a measured LCP improvement. The main file itself grew slightly; the primary gain is removing eager PDF loading. Final exact import-set measurements are recorded by `scripts/measure_initial_bundle.cjs` in the local results directory.

WebGL decoration now stays on the home/marketing page rather than administrative/login/dashboard journeys; emergency pages remain independent. Branding and the existing home visual were retained. Database-side subscription paging avoids whole-table client enrichment and row-cap truncation. Shared scan aggregation avoids retrieving a full day's scan rows through the API.

Large main/PDF chunks still produce a build warning. No production latency, cold-start percentile, low-end-device CPU, query plan or Web Vitals performance claim is made.

## G. Administrative UX

Applied the audit's existing CRM research rather than repeating it: contextual records/actions, searchable operational lists, explicit counts, stable pagination, attributable changes and secondary destructive controls.

- Normal admin: customer quick-find from the header → customer directory → existing record/actions. Existing domain navigation retained.
- Master: users and subscriptions have visible page controls; subscriptions include never-paid accounts. Manual access and payment evidence remain separate.
- Organization deletion: select organization → Delete → one confirmation → persisted result. Backend preview/retention logic stays internal. Real blockers show safe table/column explanations; no multistage dependency dashboard.
- Lost responses retain mutation identifiers; errors preserve factual input. Successful updates display persisted data rather than invented expiry dates/status.
- Corporate forms have associated labels; core BM actions and fields are translated. Simplified Master heading/decoration, kept Jaga's colors and role boundaries.
- Existing document path still uses the same prewritten templates and renderer. Saved versions remain append-only. No new organization, PDF engine or lifecycle framework was created.

This is targeted refinement, not a replacement dashboard. Cross-resource universal search, every legacy table's pagination, full keyboard/screen-reader certification and exhaustive interface translation remain broader follow-up work; they are not represented as completed.

## H. Database changes and installation gate

**Single installation handoff:** `docs/database/JAGA_AUDIT_REMEDIATION_20261028.sql`.

**Review/rollback instructions:** `docs/database/JAGA_AUDIT_REMEDIATION_HANDOFF.md`.

The consolidated file includes reviewed source sections for founder binding, one deletion implementation, administrative entitlement/order status writes, recoverable registration, consent audit, profile/contact persistence, shared scan reservation, subscription directory and bounded shared abuse counters. New functions are SECURITY INVOKER; client execution is revoked. Only explicit supported master signatures receive service execution rights. The new private counter table gets narrowly scoped server DML, not blanket permissions on customer tables.

| State | Result |
|---|---|
| SQL implemented locally | YES |
| SQL parsed/applied/tested in disposable PostgreSQL | YES |
| SQL tested against a Supabase clone with real Auth triggers/RLS | **BLOCKED** |
| SQL installed in production | **NO** |
| Actual deployed owners/ACLs/overloads/RLS/trigger compatibility verified | **NO** |
| Founder registry provisioned in production | **NO** |

Required manual review by Antigravity/founder:

1. Compare bounded applied catalog metadata with the handoff: columns, subscription uniqueness, function owners/search paths/overloads, table/column grants, RLS and trigger state.
2. Review `protect_user_admin_flag` and signup/consent/placeholder behavior against the real trigger definition. No unknown live trigger was replaced or bypassed.
3. Reconcile the applied subscription CHIP reconciliation function source and test concurrency with administrative adjustments. Mock payment tests cannot certify that implementation.
4. Test the single handoff in an isolated Supabase clone, including service-role compatibility. Do not drop nullability/FK constraints merely to make deletion pass. Legacy QR references and unknown required dependencies remain genuine blockers.
5. Provision the verified public/Auth founder UUID pair through the SQL owner. The registry deliberately starts empty and fails closed; no founder identifier is inferred from request/session identity or an admin flag.
6. Obtain production approval, then install the database contract and release the matching application. Missing contracts produce 503 responses for affected operations; public authorized profile GET remains available.

No customer backfill, production migration, production catalog SQL execution or broad permission rewrite was performed. Embedded fixture schemas are not evidence of actual deployment compatibility.

## I. Regression results

### Completed

- `npm run lint` (TypeScript, not a separate ESLint policy): **PASS**.
- `npm run build`: **PASS**, existing large-chunk warning remains.
- `node scripts/test_audit_regressions.cjs`: **18 safe suites PASS**. It runs an explicit allowlist, propagates nonzero exits and writes local logs/summary.
- Those suites contain **595 policy/unit/mocked/isolated assertions**, excluding native ESM route checks. This is not a coverage percentage.
- `node scripts/test_serverless_esm_startup.cjs`: native Node24 **PASS**, complete emitted graph (21 modules), config200 and intentional anonymous admin404 responses. No credentials inherited.
- `node scripts/test_s1_browser.cjs`: **20 PASS**, including emergency rendering, withdrawal, unavailable renewal, payment-state integrity, mobile fit and restored golden founder navigation. External requests intercepted.
- `node scripts/test_corporate_documents_browser.cjs`: **19 PASS**, all nine PDF kinds, repeated letterhead, pagination/signatures, immutable revisions, failed-save input retention, refresh retrieval, real jsPDF download under CSP and BM controls.
- `node scripts/test_master_admin_browser.cjs`: **26 PASS**, EN/BM grants, lost-response replay, archive/restore, simple deletion, blockers and preservation of independent personal emergency profiles. Disposable PostgreSQL only.
- `node scripts/test_static_hosting.cjs`: **PASS**, production built host in a credential-free temporary directory; frontend assets, config, anonymous denial and private artifact rejection.
- `node scripts/verify_public_build.cjs`: **PASS**.
- `node scripts/measure_initial_bundle.cjs`: **PASS**, PDF not eager.
- `npm audit --json`: **PASS, zero findings**. `npm ls --all`: **PASS**, no tree problems.
- `git diff --check`: **PASS**; line-ending notices are warnings, not whitespace errors.

Safe-suite assertion counts: audit policies26, session/cache6, remediation handlers26, S1 security50, CHIP42, master policy15, master isolated58, deletion54, SQL integrity42, B2C/B2B separation6, actual notification resilience20, corporate documents48, legal templates78, workforce documents28, admin document contracts65, corporate identity25, sticker templates6.

### Blocked / not certified

- Root `test_b2b_suite.cjs`, `scripts/test_pre_launch_security.cjs` and `scripts/test_b2c_batch_print.cjs`: **BLOCKED** by the explicit isolation guard, before loading workspace credentials or opening real clients. Their nonzero exits are not counted as passing integrations.
- Real Supabase signup/email confirmation/recovery, applied RLS/trigger/EXECUTE permissions, production physical activation, B2B approvals, account deletion and paid-provider concurrency: **NOT VERIFIED / BLOCKED** without an approved isolated Supabase environment.
- Real financial transactions, production scans, delivery tests, customer deletion and production database writes: **NOT RUN** by design.
- Vercel Preview/production packaging, deployed headers/source-map removal and actual deployed SHA: **NOT VERIFIED**; no push/deploy authorized.
- Physical paper/QR scanability and low-end hardware measurements: **NOT VERIFIED**; layout/separation source tests pass.

### Failures encountered and corrected

The new tests initially reproduced consent coercion. Browser tests exposed obsolete selectors, unfiltered invalid Auth fixtures and an over-broad artifact guard that blocked the protected document API; each was corrected and the affected journeys rerun. A cross-realm parser exception classification was corrected using the parser's stable error type. A locked preview image was resolved by writing unique scratch output rather than overwriting existing document artifacts.

Repeated disk-backed fixture runs filled the local drive. Only the 30 UUID-named disposable database directories created after this task's checkpoint were removed, after absolute-path/time/reparse-point checks. Earlier work and backups were excluded. Fixtures now use in-memory PostgreSQL; the previously interrupted SQL and EN/BM browser gates then passed. These harness failures are not hidden as product passes.

## J. Production readiness, files and rollback

**NOT READY.** The local implementation is reviewable and its executed gates pass, but production security cannot be declared resolved before the database contract and applied controls are verified. The existing public backend exposure also remains a deployment issue until the corrected output is actually released and checked.

### Remaining gates and explicit decisions

- **P0/P1:** Antigravity's actual-catalog/trigger/reconciliation review, isolated Supabase installation and role/concurrency acceptance, followed by approved production installation and founder registry provisioning.
- **P1:** Controlled Preview deployment and verification of private artifact denial, authorized admin reads, actual runtime/package configuration and public emergency compatibility; then separately approved production release. No deployment is authorized by this report.
- **Policy:** define whether `org_medical_visible` governs staff visibility, public disclosure or neither. No existing emergency behavior was silently changed while awaiting this decision.
- **P2:** remaining large-file extraction, complete cross-resource search, serial legal approval reads and exhaustive localization/accessibility/performance work. These were not used to justify another framework or unbounded redesign.

### Application/configuration files changed in this task

`api/index.ts`, `api/masterAdmin.ts`, `api/chipPayments.ts`, `api/abuseControl.ts` (new), `api/adminDirectory.ts` (new), `api/notificationPolicy.ts` (new), `api/profilePersistence.ts` (new), `api/requestSafety.ts` (new); `server.ts`; `shared/subscriptionPolicy.ts`; `src/App.tsx`, `src/components/MasterControlView.tsx`, `src/components/AdminDocumentCentre.tsx`, `src/components/AdminPagination.tsx` (new), `src/lib/adminSession.ts`, `src/lib/db.ts`, `src/lib/sensitiveCache.ts` (new), `src/lib/documentUiText.ts` (new), `src/lib/translations.ts`; `package.json`, `package-lock.json`, `vercel.json`, `vite.config.ts`.

### Tests/tooling changed or added

`scripts/fixtures/master_admin_schema.sql`, `scripts/test_s1_security.cjs`, `scripts/test_s1_browser.cjs`, `scripts/test_corporate_documents_browser.cjs`, `scripts/test_emergency_qr_offline_notifications.cjs`, `scripts/test_master_admin_isolated.cjs`, `scripts/test_master_admin_deletion.cjs`, `scripts/test_master_admin_browser.cjs`, `scripts/test_b2b_suite.cjs`; new `scripts/test_audit_remediation.cjs`, `scripts/test_audit_policies.cjs`, `scripts/test_account_session.cjs`, `scripts/test_audit_database_isolated.cjs`, `scripts/test_audit_regressions.cjs`, `scripts/test_static_hosting.cjs`, `scripts/verify_public_build.cjs`, `scripts/measure_initial_bundle.cjs`.

SQL/source sections: new `docs/database/JAGA_AUDIT_REMEDIATION_20261028.sql`, `audit_remediation_atomic_operations.sql`, `audit_remediation_directory.sql`, `audit_remediation_abuse.sql`, `JAGA_AUDIT_REMEDIATION_HANDOFF.md`; retired executable proposal `master_admin_organization_deletion_final.sql`. Existing earlier SQL evidence remains preserved. Only the consolidated file is an installation handoff.

Plan/report: `docs/superpowers/plans/2026-10-28-audit-remediation.md` and this report. Generated build/test/PDF outputs remain local. Current PDF QA uses unique directories under `tmp/remediation-20261028/`; no signed/issued snapshots were rewritten.

Several runtime modules were already untracked before this task, including Master components/helpers. Any future focused release must include the complete required import graph and reviewed prior changes. Do not use `git add .` or assume the entire dirty tree is approved release material.

### Rollback and next approval

No production rollback is required because nothing was deployed or installed there. For local rollback, recover selected files from the verified checkpoint and the pre-update lockfile; preserve unrelated work and do not reset/clean the repository. New modules can be removed only after reverting their consumers. Do not restore the insecure deletion fallback or public backend output as an emergency compatibility measure.

Before database installation, export actual function definitions/ACLs and prepare an owner-controlled rollback from those exact definitions. Revoke execution of a problematic new function if containment is needed; preserve consent, financial and audit evidence. Do not invent a rollback migration for unknown live state.

Next step: review the consolidated SQL and the outstanding visibility policy, then approve isolated Supabase validation. Git release preparation, push and deployment require separate authorization.
