# JAGA 2.0 — Complete Codebase, Security, Performance and Admin UX Audit

**Audit date:** 28 October 2026 (Malaysia). **Mode:** audit only under the latest brief. **Release assessment:** NOT READY for release of the current in-progress working tree. This is not a finding that all existing production functions are unavailable.

## A. Executive summary

Jaga has meaningful security controls: server-validated authentication, explicit admin boundaries, fail-closed production payment simulation, signed CHIP callbacks with authenticated provider verification, public-profile withdrawal checks, and reusable document rendering. The native ESM serverless build starts successfully in an isolated test. Numerous policy and document tests pass.

However, the audit reproduced consent coercion, misleading SMS delivery results and partial emergency-contact data loss using synthetic in-memory fixtures. It also confirmed that the public deployment serves the bundled backend and a source map containing source text. The recent organization-deletion SQL has materially weaker safeguards than its interface suggests. Actual live function bodies, owners, RLS policies and trigger definitions could not be inspected, so database security cannot be certified.

The largest architectural weaknesses are oversized frontend/backend modules, competing administrative mutation paths, non-atomic multi-table operations, incomplete database change provenance and tests that sometimes verify duplicated logic rather than the running handler. Existing browser gates have failures, and current local changes include incomplete earlier implementation work. A successful build is not sufficient release evidence.

### Scope, baseline and evidence conventions

- Repository: `D:\Jaga 2.0`; branch `codex/resume-master-admin`.
- HEAD and the locally cached `origin/main`: `f178d9ae329a07ac1146d1728804390252405eb3`. This is not a fresh remote fetch or proof of the deployed commit.
- Read `AGENTS.md` and current consolidated context `docs/JAGA_MASTER_DOCUMENTATION.md`; historical `JAGA_PROJECT_CONTEXT.md` is absent.
- Static inventory: 44 TS/TSX files, 42 reachable from the web entrypoints including lazy/type dependencies; 101 route registrations, 23 page-state values, 18 literal table references and seven literal RPC names. Inventory: `docs/audit-20261028/ACTIVE_CODE_MAP.json`. Counts do not establish branch, dynamic-call or end-to-end coverage.
- Inspected frontend, API, shared policies, payment/document code, deployment/build configuration, relevant SQL and existing tests. The separate `jaga-mobile/` project received manifest-level review only.
- **SOURCE:** visible in current local source. **REPRODUCED:** observed with synthetic isolated/mocked data. **DEPLOYED:** observed through read-only public responses or PostgREST metadata. **POTENTIAL:** plausible impact needs further verification. **NOT VERIFIED:** evidence unavailable. No production exploitation was attempted.
- P0 = critical; P1 = high; P2 = medium; P3 = low. A priority reflects product impact and urgency; it is not an invented CVSS score.

### Earlier work and preservation disclosure

Before the latest audit-only brief, an earlier implementation instruction authorized local changes. Those changes were stopped and preserved when scope changed. They must not be mistaken for audit recommendations already completed or deployed.

Earlier edits cover master-deletion fail-closed handling, founder identity guards, proposed founder-binding SQL, admin session handling, linked-user lookup, a contextual subscription action, test safety guards, and moving the bundled server outside the public build directory. They touch `api/index.ts`, `api/masterAdmin.ts`, `api/masterAdminControls.ts`, `src/App.tsx`, `src/lib/db.ts`, `src/lib/adminSession.ts`, `src/components/MasterControlView.tsx`, `package.json`, `vercel.json`, relevant existing scripts and `docs/database/master_admin_founder_binding_proposed.sql`. A plan and static inventory were also created. Other dirty files predate this work; do not attribute all changes in Git status to the audit.

Recovery archive: `tmp/full-audit-20261028/pre-audit-working-tree.zip`; manifest: `tmp/full-audit-20261028/recovery-manifest.json`. All 28 regular-file entries were SHA-256 verified. One directory entry was not recursively backed up; this is not a complete backup of the separate mobile checkout or machine. Existing private backups were preserved. No commit, push, deployment, production SQL execution, production customer mutation or dependency installation/upgrade was performed. After the audit-only cutover, application source, configuration, SQL and tests were not edited. Existing checks generated build/test artifacts; this report is an audit deliverable.

## B. Security findings

### SEC-01 — Public backend bundle and embedded source map — P1 / high confidence

**DEPLOYED.** Read-only requests to `https://www.jagamy.com/server.cjs` and `/server.cjs.map` returned HTTP 200. The bundle is 273,045 bytes; checks confirmed Express and the CHIP webhook route. The map contains embedded `sourcesContent` for 14 sources. No source text or credentials are reproduced here.

**Location:** earlier `package.json` build emitted the backend into public `dist`; `server.ts:27–31` serves that directory. This exposes implementation details to unauthenticated visitors. It does not establish that secrets or customer records were embedded.

**Recommendation:** publish only intended static assets; keep server bundles/maps outside public output and verify explicit negative requests in Preview and production. Earlier local edits now emit `build/server.cjs` and set Vercel's static output to `dist`; local build passes, but this mitigation is not deployed. Inspect cached copies and secret exposure privately before deciding whether credential rotation is required.

### SEC-02 — Consolidated organization-deletion SQL omits promised safeguards — P0 / high source confidence; deployed body unverified

**SOURCE:** `docs/database/master_admin_organization_deletion_final.sql`:

- Lines 40–46: `jaga_master_assert_actor` is SECURITY DEFINER; accepts an admin using a permissive public/Auth identity match including a null linkage branch. It does not independently pin the founder identity or enforce the intended server caller context.
- Lines 54 onward: deletion plan reports permanent deletion permitted, using an incomplete dependency model and fingerprint.
- Lines 105–108: confirmation and preview parameters default to NULL. The deletion function does not enforce either parameter; request identity is not used to prevent replay.
- Line 121: missing reason receives a default rather than rejection.
- Line 151: placeholder-user classification does not independently establish absence of an Auth identity.
- Line 171: all organization field collections are deleted, including potential consent evidence. Quotations/payment references are detached; other dependent records are incompletely modeled.
- Line 210: raw SQL error text is returned.
- Footer explicitly restricts three entrypoints, but does not independently establish safe grants for every helper/overload.

**DEPLOYED METADATA:** the exposed deletion signature requires only actor, actor Auth ID and organization ID, consistent with optional safety inputs. This does not prove its body equals this SQL file. An anonymous read-only plan call was denied (401/42501); no anonymous deletion exploit was attempted or established.

**Impact:** an authorized destructive operation can proceed without meaningful confirmation, stale-plan detection or adequate retention protection if this implementation is applied. Direct RPC privilege escalation remains POTENTIAL because actual grants/body/owner/search path are unavailable. The function's exception block does provide transaction rollback: it should not be described as inherently non-transactional.

**Recommendation:** freeze permanent deletion pending catalog review. Establish server-only execution plus protected founder authorization, complete dependencies and explicit retention decisions, mandatory reason/name/preview matching, replay protection and durable audit attribution. Review all overloads/helpers, not just HTTP middleware. Antigravity owns reviewed database changes; none are authorized by this report.

### SEC-03 — RPC refusal previously fell back to non-atomic service-role deletion — P0 / reproduced baseline; earlier patch incomplete

**Location:** pre-edit `api/masterAdmin.ts` organization DELETE handler, approximately lines 1399–1549 in the recovery snapshot. RPC refusal, missing RPC, privilege denial or errors could lead to sequential service-role writes; several errors were ignored. This bypassed the safety meaning of a refusal and could partially delete linked records.

The existing synthetic deletion test reproduced a failure of mandatory-reason enforcement. Earlier authorized edits removed the fallback and require a capability check and validated mutation. The capability RPC is absent from deployed metadata. Current local deletion therefore intentionally requires database work and can return upgrade-required 503. Complete post-edit regression did not finish; **not a verified completed fix**.

**Recommendation:** retain fail-closed refusal, review one atomic database contract and test forced failures before, during and after deletion. Do not restore the fallback to regain functionality.

### SEC-04 — Consent accepts the string `"false"` — P1 / reproduced

**Location:** `api/index.ts:3300` checks truthiness of worker consent, while line 3305 correctly requires `contact_consent_confirmed === true`; line 3332 persists worker consent as true.

An existing in-memory API fixture with a valid synthetic collection code and `consent_confirmed: "false"` received HTTP 200 and recorded consent true. No customer row was changed. This is an integrity failure in a sensitive consent workflow, not proof a backend can establish a person's real intent.

**Recommendation:** strictly validate boolean true and the complete typed payload before any write. Preserve version, actor/source and time evidence; test false/string/null/missing values and retry behavior.

### SEC-05 — Missing SMS configuration is reported as notification submission — P1 / reproduced

**Location:** `api/index.ts:94–109` (`sendSmsAlert`) returns success/simulated when SMS is unconfigured and logs the full recipient/message. Lines 1995–1996 treat success as delivery eligibility; the response around line 2109 reports submission.

The actual handler, using an in-memory fixture with a synthetic organization/profile/contact, returned HTTP 200, `alertSent:true`, `smsSent:true` and “Notification submitted” with no SMS provider. This was not a real scan or alert. PII-bearing console output is visible in source; live log contents were not collected.

**Recommendation:** represent disabled/unconfigured/skipped/submitted/delivered distinctly, redact logs and report only provider-confirmed submission. Keep public emergency information available during provider failure. Do not advertise guaranteed emergency notification delivery.

### SEC-06 — Profile/contact save can lose emergency contacts on error — P1 / reproduced

**Location:** `api/index.ts:1207–1225`. The profile is updated, existing contacts deleted, then replacement contacts mapped/inserted in separate operations.

An isolated request with a malformed contacts value produced HTTP 500 after changing the profile and removing its existing contact. Database insert errors can similarly leave partial state. Ownership validation was not bypassed.

**Recommendation:** validate the entire input first and use a reviewed atomic persistence operation. Preserve unsaved form data and clearly report failure. Test invalid shape, constraint errors, unavailable database and repeated submission.

### SEC-07 — Expired active monthly subscriptions remain active in policy helper — P1 / pure reproduction; production effect potential

**Location:** `shared/subscriptionPolicy.ts:6–15`; consumers include `api/index.ts:1158`, `1731`, `1752`, `1937`. Automatic active-status expiry is restricted to the annual-price branch. An active RM3.99 subscription ending in 2020 still evaluates as active.

This proves helper behavior, not that deployed customers retain entitlements: an external job/trigger may transition status. Such enforcement was NOT VERIFIED. Separately `src/App.tsx:922–926` uses 14-day grace while the helper allows 30 for annual administrative access.

**Recommendation:** define one explicit billing/grace policy and verify time-based enforcement at every entitlement writer/reader. Preserve authorized emergency access independently of payment-provider availability; do not equate cancellation with withdrawal.

### SEC-08 — Privileged legacy financial writes bypass provider evidence — P1 / source; policy-dependent

**Location:** `api/index.ts:2548` admin order-status updates and approximately line 2806 legacy subscription mutation. A normal Jaga admin can set financial/subscription state through paths separate from the audited master adjustment/provider reconciliation flows.

This is not an anonymous or ordinary-account authorization bypass. The risk is separation of duties, auditability and accidental/manual paid-state forgery. Actual client table privileges and live trigger safeguards are NOT VERIFIED.

**Recommendation:** explicitly distinguish manual administrative grants from verified payments, require actor/reason and restrict paid fulfillment to verified reconciliation. Review existing admin operational requirements before narrowing permissions.

### SEC-09 — Medical/contact cache persists after logout — P1 / source; shared-device exposure potential

**Location:** `src/lib/db.ts:83–136`, `377`, `554–568`. Successful profile saves populate persistent browser storage; logout signs out without reliably purging those medical/contact caches.

**Recommendation:** minimize sensitive caching, define intentional offline behavior, clear user-scoped medical data on logout/account switching and test shared-device reuse. No public API leak or actual XSS exploit was established.

### SEC-10 — Process-local abuse controls and scan write amplification — P2 / source

**Location:** `api/index.ts:154–175`, scan persistence around 1875 and recent-scan queries around 1900. Limits are per-process, use forwarded address information, and do not provide a shared serverless quota. Recent scans are fetched before suppression; active map entries can grow. Standalone forwarded-header trust needs review; Vercel's upstream sanitization was not verified. Some scan insert error objects are not checked.

**Recommendation:** trusted proxy derivation, bounded/shared rate controls, database-side bounded aggregation and explicit persistence failures. Serialize notification eligibility before enabling real delivery. No live load/abuse tests were run.

### SEC-11 — Error disclosure, email interpolation and permissive CSP — P2 / source

**Locations:** multiple `api/index.ts` error responses; SQL error return noted in SEC-02; email template interpolation in `api/index.ts`; `vercel.json:29`.

Raw errors can reveal implementation details. Medical/name/coordinate values interpolated into email HTML need contextual escaping. CSP allows `unsafe-inline` and `unsafe-eval`, reducing browser mitigation. These are not proof of SQL injection or web XSS; email delivery is disabled locally.

**Recommendation:** stable public error codes, redacted server diagnostics, escaped template variables and a staged CSP tightening review. Preserve PDF pagination behavior when changing script policy.

### SEC-12 — Vulnerable dependency tree — P1 / registry-confirmed; exploitability conditional

`npm audit --json` reports eight affected packages: one critical, five high and two moderate. Details and exposure qualifications are in section E. Do not interpret a registry severity as a demonstrated application exploit.

### Controls verified and issues not established

- `api/security.ts`: simulation denied for production, any Vercel hosted environment and ambiguous configuration; isolated simulation requires explicit flags, loopback Supabase and no delivery credentials.
- CHIP source preserves raw webhook bytes, verifies RSA-SHA256, fetches the purchase through authenticated provider API, checks identifiers/brand/amount/currency/environment and uses atomic reconciliation RPCs. No browser redirect authorizes success. Mock tests pass; live function atomicity remains unverified.
- Backend authentication validates bearer tokens through Supabase and maps stored public/Auth identity. Master middleware additionally checks configured founder identity and admin status. Earlier founder-linkage edits remain partly unverified.
- `api/security.ts:2` and public handlers enforce hidden/inactive/deleted withdrawal. Safe browser checks passed these states. No public database fallback bypass was established; no payment outage gate on the emergency information path was identified.
- `api/corporateDocuments.ts:12–16` and its routes use authenticated admin middleware. Settings are global; snapshots are draft-only and server-rendered. Logo input is whitelisted image data with size restrictions, not an arbitrary upload destination or fetch URL.
- No general unauthenticated IDOR, SQL injection, service-role key exposure, cross-tenant exploit or CSRF exploit was demonstrated. Token-authenticated APIs reduce conventional cookie-only CSRF exposure; this is not a complete browser-origin security certification.
- No unrestricted filesystem upload endpoint was established. Storage bucket ACLs, content inspection and all upload consumers were not verified.
- Framework: [OWASP Top 10](https://owasp.org/projects/top-ten), [API Security Top 10](https://devguide.owasp.org/en/07-training-education/07-api-top-ten/), [ASVS](https://asvs.owasp.org/). These guided review; this is not ASVS certification.

## C. Functional bugs and workflow status

| ID | Workflow / exact location | Evidence and classification | Recommendation |
|---|---|---|---|
| FUN-01 | Worker consent, `api/index.ts:3300` | CONFIRMED: false-like string persists consent true (SEC-04) | Strict typed consent validation |
| FUN-02 | B2B scan, `api/index.ts:1995` | CONFIRMED: missing provider yields claimed notification submission (SEC-05) | Accurate delivery states |
| FUN-03 | Profile edit, `api/index.ts:1207` | CONFIRMED: failed save partially changes profile and loses contacts (SEC-06) | Atomic persistence |
| FUN-04 | Registration, `src/lib/db.ts:225–260` | SOURCE: user upsert failure is logged; consent/profile writes do not reliably propagate returned Supabase errors before success | Explicit registration/provisioning state and recoverable consent completion |
| FUN-05 | Consent audit, `api/index.ts:657–674` | SOURCE: best-effort insert can silently fail; actual trigger/RLS compatibility unverified | Check persistence results; distinguish saved consent from failed audit |
| FUN-06 | Login versus session restoration, `src/lib/db.ts:140`, `337` | SOURCE: login uses public `id = Auth UUID`, session lookup supports linked `auth_user_id`; linked identities may behave differently | Canonical identity resolution; test both linked and equal IDs |
| FUN-07 | Monthly expiry/annual grace | CONFIRMED pure helper discrepancy, deployed lifecycle enforcement unverified (SEC-07) | One approved time policy |
| FUN-08 | Permanent organization deletion | Baseline unsafe; earlier local fix now depends on absent capability RPC (SEC-02/03) | Keep disabled until reviewed contract and isolated verification |
| FUN-09 | Renewal unavailable message, `scripts/test_s1_browser.cjs:72` | Browser FAIL: expected message did not appear; underlying product/harness cause unresolved | Diagnose existing failing workflow before release |
| FUN-10 | Document browser save, `scripts/test_corporate_documents_browser.cjs:64` | CONFIRMED outdated selector: expects “Save immutable draft”; UI `AdminDocumentCentre.tsx:1349` says “Save Draft Snapshot” | Update test only under separate implementation authorization; persistence not proved broken |
| FUN-11 | Directory completeness, `api/masterAdmin.ts:1031–1180` | POTENTIAL: full-table loads before slicing, server caps/large `.in` filters can produce incomplete lists | Server pagination/counts and visible navigation |
| FUN-12 | Privacy flag, `src/types.ts:56` | `org_medical_visible` exists in types without clear active API enforcement; intended semantics not established | Define visibility policy before classifying/fixing |
| FUN-13 | Scan persistence | POTENTIAL: ignored insert error can still claim scan recorded | Explicit failed-recording result without hiding emergency profile |
| FUN-14 | Test helper launch path, `scripts/test_b2b_suite.cjs` | SOURCE: relative `./build/server.cjs` path inconsistent with script directory; helper is not authoritative root suite | Repair harness separately; preserve root test |
| FUN-15 | Administrative localization | SOURCE: English-only Document Centre labels and production-storage wording at `AdminDocumentCentre.tsx:1705`; mixed-language API errors | Localized UI/error codes and environment-accurate feedback |

### Workflow coverage boundaries

B2C public emergency rendering, PIN/login forms, cancelled-user dashboard entry and withdrawn-profile rendering received partial mocked browser coverage. Registration email verification, recovery completion, account deletion, genuine physical activation, real subscription expiry/renewal and production print fulfillment were not end-to-end verified. No real financial transaction was created.

B2B organization lifecycle/worker approval/QR assignment logic was read; real transactional approval, archive/restore, deletion and tenant RLS were not safely executable against an isolated Supabase instance. Document builders/rendering received substantial safe coverage, but the browser save/reopen gate stopped at a stale selector. Quotations and immutable billing snapshots should not be treated as verified live accounting.

Master subscription grants for never-paid users and contextual customer actions exist in the current source, including earlier local work. Full browser acceptance of those new paths is NOT VERIFIED. Ordinary admin rights are global staff rights in this architecture; cross-organization staff access is not automatically a tenant-isolation defect.

## D. Code quality and simplification

### Active architecture

```mermaid
flowchart TD
  UI[React App / page states] --> DB[Browser Supabase adapter]
  UI --> API[Express API entrypoint]
  API --> AUTH[Token / admin / founder checks]
  AUTH --> MOD[Payments / corporate documents / master controls]
  MOD --> SB[Supabase tables and RPCs]
  MOD --> EXT[CHIP / optional delivery providers]
  LEGAL[Shared legal and workforce builders] --> UI
  LEGAL --> MOD
  PDF[Corporate renderer and PDF export] --> UI
```

| Area | Finding | Simplest appropriate future change |
|---|---|---|
| `src/App.tsx` (6,640 lines) | Authentication, routes, medical editing, payments, translations and layout share a large stateful component | Extract cohesive journeys incrementally, maintaining current routes and shared authorization contracts |
| `api/index.ts` (3,984 lines) | Routing, notifications, queries and business rules are interleaved | Move cohesive handlers behind existing middleware; preserve endpoint contracts |
| `api/masterAdmin.ts` (1,973 lines), `MasterControlView.tsx` (3,225) | Destructive operations and directory/detail UI are difficult to independently verify | Separate read models from narrowly scoped mutation contracts |
| `AdminDocumentCentre.tsx` (1,855 lines) | Normal creation path and advanced lifecycle concerns coexist | Keep simple builder prominent, advanced controls secondary; reuse current engine |
| Worker PATCH/PUT, legacy/admin subscription writers, expiry calculations | Similar operations carry different validation/audit semantics | Define one domain operation per intent; retain defense-in-depth authorization |
| Registration/profile persistence | Repeated direct queries and weak partial-failure semantics | Explicit result contracts and reviewed atomic writes |
| Session management | Historical callback logic risk; earlier deferred watcher still pending full acceptance | One subscription lifecycle with cancellation and canonical identity mapping |
| `api/legalDocuments.ts:32` | Serial query per template | Fetch relevant template state once; preserve permissions |
| Customer-specific guard `api/corporateDocuments.ts:26–28` | A historical customer-specific registration literal remains in reusable code | Replace with general issuer validation after separate approval; do not propagate private data into generic checks |

The static map found no proven removable active feature. `src/vite-env.d.ts` is a necessary declaration file, not dead code. Unreached `shared/spsOnboarding.ts` is ignored/private historical customer source; it is not a deletion recommendation. Dynamic property access and scripts mean static non-reachability cannot prove lack of use.

Translation inspection found 800 EN and 800 BM keys and 688 distinct static `t.*` references. Four apparent non-string references are legitimate array-valued keys. The 112 keys without static references are review candidates only; dynamic use and intentionally retained text prevent a dead-code conclusion. Master EN/BM parity checks pass.

Reasonable simplification is substantial at the module-boundary level, but no defensible percentage or line-saving estimate was measured. Do not consolidate by deleting ownership checks, public filters, root tests, immutable documents or separate B2C/B2B sticker logic.

## E. Dependency audit

Installed versions below come from the current tree, not just manifest ranges. `npm ls --depth=0` and `npm ls --all` completed without tree problems. No packages were installed, removed or upgraded.

| Direct package | Installed | Usage / necessity | Risk and recommendation |
|---|---:|---|---|
| `react` | 19.2.7 | Core UI | Keep; update with React DOM together after regression review |
| `react-dom` | 19.2.7 | Browser rendering | Keep; no alternative needed |
| `@supabase/supabase-js` | 2.110.2 | Auth and database clients | Keep; test identity/session changes before updates |
| `express` | 4.22.2 | Backend routing | Keep; audit vulnerable transitive dependencies; do not blindly adopt v5 |
| `dotenv` | 17.4.2 | Local server/tool configuration | Keep for local tooling; do not bundle secrets into public assets |
| `resend` | 6.21.0 | Optional backend email delivery | Retain while planned; disabled delivery is not evidence dependency is dead |
| `qrcode` | 1.5.4 | QR generation/printing | Keep; URL/scannability regressions outweigh speculative replacement |
| `jspdf` | 4.2.1 | Corporate PDF export | Keep existing engine; address eager chunk loading |
| `html2canvas` | 1.4.1 | Existing PDF rendering | Keep pending measured alternative; expensive browser work/bundle |
| `lucide-react` | 0.546.0 | Shared interface icons | Keep named imports; avoid icon churn solely for newest major |
| `@hugeicons/react` | 1.1.10 | FAQ icon rendering | Used; possible icon-system consolidation later, low priority |
| `@hugeicons/core-free-icons` | 4.3.5 | FAQ icon definitions | Used; confirm tree shaking before removal |
| `motion` | 12.42.2 | App/CodeSlots animations | Used; reduce nonessential motion on constrained devices |
| `three` | 0.186.0 | Hyperspeed background | Used, heavy; defer/remove from administrative journeys only with approval |
| `postprocessing` | 6.39.5 | Hyperspeed effects | Used; same performance trade-off as Three |
| `vite` | 6.4.3 | Frontend development/build | Necessary; security advisory review required; avoid exposed dev server |
| `@vitejs/plugin-react` | 5.2.0 | Vite React build | Necessary; major updates coupled to Vite compatibility |
| `typescript` | 5.8.3 | Type checks | Keep; improve strict contracts gradually |
| `tsx` | 4.23.0 | Local TS server/scripts | Keep; production entrypoint uses built/native modules |
| `esbuild` | 0.25.12 | Backend bundling/test tooling | Keep; separate transitive version may be legitimate |
| `tailwindcss` | 4.3.2 | Styles | Keep |
| `@tailwindcss/vite` | 4.3.2 | Tailwind Vite integration | Keep paired with Tailwind |
| `autoprefixer` | 10.5.2 | No direct active config/import usage found | Only credible removal candidate; verify CSS/browser targets before removal; expected benefit modest |
| `@types/express` | 4.17.25 | Express TS declarations | Keep Express4 types; latest v5 is not a drop-in match |
| `@types/node` | 22.20.1 | Node TS declarations | Align intentionally with Node24 runtime; not newest-major automatically |
| `@types/qrcode` | 1.5.6 | QR types | Keep |
| `@types/three` | 0.186.0 | Three types | Keep while Three remains |

### Registry vulnerability evidence

`npm audit --json` exited 1 with eight affected packages. Its severity categories are upstream classifications, not demonstrated exploitability:

| Package | Reported severity | Exposure assessment / action |
|---|---|---|
| `proxy-addr` | Critical | IP/proxy trust issue; Express `trust proxy` is not enabled in reviewed source. Configuration-dependent, not reproduced. Review [advisory](https://github.com/advisories/GHSA-jqcg-44mw-7w3h). |
| `body-parser` | High | Compressed trailing-byte DoS; backend parser exposure warrants priority review. [Advisory](https://github.com/advisories/GHSA-27r3-jxmh-p828). |
| `browserslist` | High | Query/cache/custom-stats scenarios; mostly build exposure here. [Advisory](https://github.com/advisories/GHSA-c83g-rgw3-j3cx). |
| `nanoid` | High | Custom-generator edge case; active vulnerable call path not established. [Advisory](https://github.com/advisories/GHSA-2v37-7h3g-55p8). |
| `source-map-js` | High | Indexed map handling; build/tool input risk. [Advisory](https://github.com/advisories/GHSA-68fv-2mgg-jv7q). |
| `vite` | High | Dev-server/editor/path handling advisories, including Windows; production static hosting is different exposure. [Advisory](https://github.com/advisories/GHSA-698v-4r3x-3vcv). |
| `qs` | Moderate | Parser resource/limit issues; verify relevant parser configuration. [Advisory](https://github.com/advisories/GHSA-x5fp-wj9c-mxmx). |
| `baseline-browser-mapping` | Moderate | Invalid-input process termination; primarily toolchain exposure. [Advisory](https://github.com/advisories/GHSA-w5vr-8v7q-w6rv). |

Multiple versions of `debug`, `ms`, `@types/send`, `esbuild` and its Windows binary are installed. This is not by itself a broken tree. Forcing deduplication may violate dependency ranges.

### Outdated results, not upgrade instructions

`npm outdated --json` returned 19 entries (exit 1 indicates findings). Current → wanted within existing range → registry latest at audit time:

| Package | Current | Wanted | Latest |
|---|---:|---:|---:|
| Supabase JS | 2.110.2 | 2.118.0 | 2.118.0 |
| Tailwind Vite | 4.3.2 | 4.3.3 | 4.3.3 |
| Express types | 4.17.25 | 4.17.25 | 5.0.6 |
| Node types | 22.20.1 | 22.20.5 | 26.6.5 |
| React Vite plugin | 5.2.0 | 5.2.0 | 6.1.2 |
| Autoprefixer | 10.5.2 | 10.6.2 | 10.6.2 |
| dotenv | 17.4.2 | 17.4.2 | 18.0.9 |
| esbuild | 0.25.12 | 0.25.12 | 0.28.2 |
| Express | 4.22.2 | 4.22.3 | 5.3.0 |
| Lucide | 0.546.0 | 0.546.0 | 1.62.0 |
| Motion | 12.42.2 | 12.43.0 | 14.7.1 |
| React / React DOM (each) | 19.2.7 | 19.3.1 | 19.3.1 |
| Resend | 6.21.0 | 6.35.0 | 6.35.0 |
| Tailwind | 4.3.2 | 4.3.3 | 4.3.3 |
| Three | 0.186.0 | 0.186.1 | 0.186.1 |
| tsx | 4.23.0 | 4.23.15 | 4.23.15 |
| TypeScript | 5.8.3 | 5.8.3 | 7.0.2 |
| Vite | 6.4.3 | 6.4.5 | 8.3.5 |

Update security-affected paths narrowly after compatibility tests; newest major is not a safe default. Exact raw results are preserved locally in `tmp/full-audit-20261028/npm-{ls,tree,audit,outdated}.json`.

## F. Performance audit

### Measured current production build

| Chunk | Uncompressed bytes | Gzip bytes |
|---|---:|---:|
| Main index | 653,808 | 179,543 |
| PDF vendor | 786,952 | 242,812 |
| Three | 529,266 | 132,351 |
| Supabase | 214,079 | 55,262 |
| Admin organizations | 203,065 | 55,057 |
| Hyperspeed | 175,737 | 77,919 |
| Master control | 96,553 | 14,899 |
| Lucide | 37,304 | 9,281 |
| QR | 25,400 | 9,970 |
| CSS | 92,720 | 13,630 |

Build completed in approximately 64 seconds and emitted a large-chunk warning. The entry statically imports the PDF vendor chunk despite dynamic import intentions in PDF export code. This is measured chunk coupling, not a measured network/LCP penalty. Splitting PDF dependencies away from non-document startup is the clearest bundle opportunity.

`src/App.tsx:1931` renders WebGL decoration on non-emergency/non-field-collection pages, including admin/login. It adds GPU/CPU work irrelevant to those tasks. Emergency pages exclude that decoration, a useful existing safeguard. Administrative views are lazy loaded; do not describe all their data as eagerly fetched on B2C startup.

`api/masterAdmin.ts:1031–1180` loads broad user/related datasets before slicing. This can increase memory, query size and latency or silently encounter backend row limits. Use indexed server-side filters, limits/counts and keyset/page contracts. Actual production row counts and query plans were not collected.

`api/legalDocuments.ts:32` serial per-template queries are an N+1 pattern. Scan suppression reads a recent history set rather than a bounded aggregate. Improve only after preserving authorization and atomic notification decisions.

No Lighthouse, Web Vitals, low-end Android CPU trace, real mobile network, serverless cold-start distribution, heap profile, SQL EXPLAIN or database latency percentile was measured. Missing indexes are candidates for catalog/plan review, not confirmed omissions. No precise speedup is claimed.

## G. Database architecture and security

### Read-only deployed metadata observations

PostgREST service metadata exposed 20 definitions: `users`, `profiles`, `subscriptions`, `emergency_contacts`, `orders`, `stickers`, `qr_stickers`, `organizations`, `field_collections`, `quotations`, `scans`, `user_consents`, `sticker_lookup_audit`, `retired_sticker_identifiers`, `admin_audit_log`, `user_security_audit`, `chip_payments`, `chip_webhook_events`, `corporate_document_settings`, `corporate_document_snapshots`.

The visible master RPCs are `jaga_master_organization_deletion_plan`, `jaga_master_adjust_subscription`, `jaga_master_organization_dependencies`, `jaga_master_delete_organization`, `jaga_master_assert_actor` and `jaga_master_organization_lifecycle`. Their visibility to a service key does not establish public EXECUTE rights. Anonymous root metadata was denied, and the synthetic read-only deletion-plan request returned 401/42501.

The proposed `jaga_master_security_capabilities` RPC is absent. Current local code expecting it is not compatible with deployed metadata for permanent deletion until separately reviewed database work is completed. Do not deploy the earlier proposal merely to make that check pass.

`quotations.organization_id` and `field_collections.organization_id` are nullable in exposed metadata; `profiles` and `stickers` have nullable organization links with FK markers. `chip_payments.organization_id` is nullable without an exposed FK marker. Immutable snapshot JSON has no organization FK. These facts matter to deletion/retention, but OpenAPI does not provide complete constraint definitions or ON DELETE actions.

### Local SQL versus actual deployment

The consolidated deletion SQL drops NOT NULL constraints and weakens actor/deletion validation (SEC-02). The observed nullable columns/signature are compatible with parts of that file, but cannot identify which migration/body is applied. Earlier proposed founder-binding SQL is not applied and requires explicit protected identity provisioning; it is not an operational fix by itself.

Both order and subscription reconciliation RPC names are visible. The repository contains order reconciliation SQL in `migrations/20261020_chip_sticker_order_reconciliation.sql`; the applied `jaga_chip_reconcile_payment` subscription function body was not found in the searched migration source. Thus subscription fulfillment locking, exactly-once extension, environment isolation, grants and rollback cannot be certified from available SQL.

Order reconciliation source marks test payments appropriately for its environment but can leave test orders in normal administrative reporting paths. Review environment-filtered aggregates and fulfillment visibility. Applied triggers and actual production reporting data were not inspected.

### Control assessment

| Control | Audit status | Required next evidence |
|---|---|---|
| Actual RLS policies on organizations/workers/users/orders | NOT VERIFIED | Bounded catalog export, policies and table/column grants |
| SECURITY DEFINER owner/search_path/overloads | Local risks identified; live configuration NOT VERIFIED | Function definitions, owners, proconfig and all EXECUTE ACLs |
| Admin flag/identity trigger | Applied definition and enabled state NOT VERIFIED | Trigger/function catalogs and isolated signup/admin/service tests |
| Paid-order client INSERT/UPDATE | NOT VERIFIED | Role-specific grants/RLS plus isolated authenticated tests |
| Unique constraints/checks/FK actions | Partial metadata only | pg_constraint/index/trigger export; no customer rows |
| Payment exactly-once fulfillment | Mock contract passes; applied implementation NOT VERIFIED | Reviewed migration source and concurrent isolated DB tests |
| Snapshot immutability/global settings | Source/API intent verified; actual DB enforcement NOT VERIFIED | Constraints, update/delete grants and trigger policies |
| Audit-table integrity and exposure | Source intent only | SELECT/INSERT/UPDATE/DELETE grants, RLS, retention rules |
| Retired sticker ownership and PIN uniqueness | Source/tests preserve intent | Applied indexes and concurrent isolated lifecycle tests |
| Storage policies | NOT VERIFIED | Storage bucket policies and allowed object metadata |

Retention must distinguish medical profiles, explicit consent evidence, financial records, issued documents and operational logs. Detaching an organization ID does not by itself anonymize embedded snapshot/customer data. Conversely, deleting all field collections may remove required consent evidence. A reviewed retention policy and approved transaction are needed; this audit makes no legal retention-period assertion.

No SQL metadata script, migration or state-changing RPC was executed against production. No broad privilege change is recommended without registration, Auth, worker approval and server-role compatibility verification.

## H. Official CRM research and applicability

Research used official documentation, not authenticated access or usability benchmarking of these products. The proposed application to Jaga is the auditor's assessment.

| Platform / official evidence | Relevant pattern | Jaga recommendation / avoid |
|---|---|---|
| HubSpot [saved views](https://knowledge.hubspot.com/records/create-and-manage-saved-views), [record customization](https://knowledge.hubspot.com/object-settings/customize-records) | Repeatable filtered lists and concise record information | Adopt saved operational views and a consistent record panel; avoid full sales-pipeline complexity |
| Salesforce [inline editing](https://help.salesforce.com/s/articleView?id=customviews_edit_inline_listview_lex.htm&language=en_US&type=0) | Fast editing constrained by field permissions | Adapt for safe factual fields; never inline-edit consent, paid status, founder rights or irreversible deletion |
| Zoho [record search](https://help.zoho.com/portal/en/kb/crm/manage-crm-data/record-management/articles/search-records) | Central record discovery | Add authorized cross-resource search with grouped results; avoid exposing medical text in results |
| Odoo [search/filter/group/favorites](https://www.odoo.com/documentation/19.0/applications/general/search.html) | Reusable combinations of operational filters | Adopt pending approval, subscription attention and archived views; avoid an ERP-style navigation explosion |
| Stripe [dashboard search](https://docs.stripe.com/dashboard/search) | Resource-aware search across related financial records | Adapt customer→subscription→payment traceability; do not imply Jaga has automatic recurring billing |
| Shopify [admin search](https://help.shopify.com/en/manual/shopify-admin/admin-search), [users](https://help.shopify.com/en/manual/your-account/users) | Fast admin discovery and explicit role permissions | Adopt clear task entry points and role-aware actions; avoid mixing B2C retail and B2B workforce queues |
| Supabase [audit logs](https://supabase.com/docs/guides/security/platform-audit-logs), [database roles](https://supabase.com/docs/guides/database/postgres/roles) | Attributable operations and explicit privilege context | Adapt actor/reason/result timeline and clear Master-only controls; do not expose SQL/service credentials to business admins |

Bulk operations should be bounded, previewed and permission checked per record. Keyboard shortcuts may enhance search but must supplement visible controls. On mobile, use focused summaries/detail pages rather than shrinking desktop tables. These are recommendations, not implemented changes or measured task-time improvements.

## I. Admin UX recommendations

Existing strengths include lazy administrative modules, contextual record actions, reusable document previews and a distinct Master boundary. The main friction comes from dense tables/dialogs, repeated entry points, inconsistent error language, weak directory pagination contracts and normal/advanced document lifecycle controls competing for attention.

Recommended information architecture, preserving current authorization:

1. **Overview:** actionable queues and service state; no claim of delivery when providers are disabled.
2. **People:** search all registered users, including never-paid accounts; customer summary, consent state, subscription, profiles and linked stickers.
3. **Organizations:** workers, collection approvals, workforce stickers, quotations and documents within one organization context.
4. **Stickers:** distinct B2C and B2B views with status/ownership history; preserve print layouts.
5. **Orders and subscriptions:** separate verified payments, manual grants and test-environment records.
6. **Documents:** existing company → template → factual variables → preview → save new immutable draft/version → download.
7. **Master controls:** founder-only destructive/security operations and audit history, secondary to ordinary operational work.

Concrete workflows:

- **Customer:** search name/email → open record → view subscription and sticker status → choose authorized action → confirm reason where needed → show persisted result and audit entry.
- **Never-paid grant:** search any registered user → subscription section → explicit administrative grant/adjustment → effective dates/reason → confirmation. Do not manufacture a paid transaction.
- **Organization:** search → summary → workers/stickers/documents → select one task. Archive and permanent deletion must be clearly different actions; deletion belongs behind a complete dependency preview.
- **QR PIN:** authorized search → masked owner/status context → link/revoke/inspect only where permitted. Do not surface PINs in public JSON or broad search results.
- **Document:** choose organization → prewritten template → edit required factual fields → preview → save draft/new version → download/reopen. Keep advanced issuance/history controls accessible without forcing them into every draft task.

Use explicit loading/empty/error/saved states, retain input after failures and avoid success wording before persistence. Make EN/BM field labels and validation consistent. Show dates, environment and billing status precisely. On mobile, prioritize identity/status and one action menu; keyboard and focus behavior still need acceptance testing. No new dashboard or workflow was implemented under this brief.

## J. Testing coverage and actual results

### Executed safe checks

Node 24.19.0 was selected for intended-runtime verification. Existing tests were inspected before execution; mocked/in-memory flows used synthetic data and did not send alerts, purchase payments or alter production rows.

| Command | Result | Evidence boundary |
|---|---|---|
| `npm run lint` (`tsc --noEmit`) | PASS | Type checking, not a separate ESLint policy |
| `npm run build` | PASS | Large-chunk warning; current local output only |
| `node scripts/test_s1_security.cjs` | PASS, 50 checks | Policy/mock/static coverage |
| `node scripts/test_chip_payments.cjs` | PASS, 42 checks | Provider and DB mocked; no real checkout |
| `node scripts/test_master_admin_policy.cjs` | PASS, 15 checks | Policy/translation coverage |
| `node scripts/test_b2c_b2b_separation.cjs` | PASS, 6 checks | Static/template separation |
| `node scripts/test_emergency_qr_offline_notifications.cjs` | PASS, 13 checks | Duplicated model misses actual-handler false SMS success |
| `node scripts/test_corporate_documents.cjs` | PASS, 48 checks | Offline builders/presentation policies |
| `node scripts/test_legal_templates.cjs` | PASS, 78 checks | Reusable legal template logic |
| `node scripts/test_workforce_documents.cjs` | PASS, 28 checks | Workforce pricing/billing snapshots |
| `node scripts/test_admin_document_centre.cjs` | PASS, 65 checks | Unit/static API/UI contracts |
| `node scripts/test_corporate_identity_separation.cjs` | PASS, 25 checks | Issuer/customer identity separation assertions |
| `node scripts/test_sticker_template.cjs` | PASS, 6 checks | Existing geometry/template checks |
| `node scripts/test_serverless_esm_startup.cjs` | PASS | 16 emitted modules, native Node24; config200, protected admin404; mocked/unconfigured public sample200 |
| `npm ls --depth=0`; `npm ls --all` | PASS | No reported dependency tree problems |
| `npm audit --json` | Findings, exit1 | Eight affected packages |
| `npm outdated --json` | Findings, exit1 | 19 outdated entries, not an installation failure |
| `git diff --check` | FAIL | `src/App.tsx:2037`, `2159`: trailing whitespace; left unchanged under audit-only scope |

The 11 passing policy/unit/mock/static scripts listed above total **376 checks**. This is an assertion count, not coverage percentage, and excludes ESM/browser checks.

### Browser results — incomplete, not passes

- `node scripts/test_s1_browser.cjs <installed-playwright-path>`: **FAIL**. Eight preliminary checks passed: mobile emergency content, withdrawn hidden/inactive/deleted refresh states, PIN/login forms and synthetic cancelled-dashboard login. Timed out at line 72 waiting for the expected CHIP-unconfigured message after renewal. Root cause unresolved. Subsequent privacy/payment-state/mobile assertions did not execute.
- `node scripts/test_corporate_documents_browser.cjs <installed-playwright-path>`: **FAIL**. Ten preliminary checks passed: nine A4 document kinds and repeating financial headers. Rendered agreement 6 pages, NDA 13, DPA 5, letter 1, worker form 2, consent 1, quotation 2, invoice 4, handover 1, with embedded logo, header/footer, no detected overflow and intact signature blocks. Timed out at line 64 waiting for an obsolete save-button label. Later persistence/reopen/settings/mobile steps did not execute. These counts describe the synthetic test fixture, not issued customer documents.

### Existing-test deficiencies

- Offline notification test models desired behavior instead of invoking the actual B2B scan handler; it passes despite SEC-05. Future tests should exercise production handlers with provider/DB boundaries mocked.
- Browser selectors/workflows are stale in at least the document test. Repairing a selector alone is not acceptance evidence; rerun the full journey afterwards.
- Some root/legacy tests historically load `.env` and real database/provider configuration. Earlier safety guards were added to several scripts; not every script is certified safe. `scripts/verify_master_org_deletion.cjs` was not run.
- The root `test_b2b_suite.cjs` remains the authoritative historical suite and was preserved, not replaced by the similarly named helper.
- PGlite/Playwright execution depends on ignored/local runtime paths rather than a fully reproducible root install. A clean CI checkout cannot be assumed to reproduce all current tests.
- Earlier master-deletion tests reproduced baseline failures; the subsequent implementation-phase adapter issue was adjusted, but a complete post-change run did not pass in this audit. Do not reuse historical pass counts as current evidence.

### NOT VERIFIED / blocked integrations

Root B2B integration suite, live RLS/RPC authorization, real Auth signup/recovery, physical sticker activation, B2C batch-print fulfillment, worker approval, founder account deletion/demotion protections, master subscription adjustment acceptance, true provider callbacks, concurrent renewal/deletion and actual storage policies were not verified end-to-end. No confirmed isolated Supabase environment with approved credentials was available for mutating integration tests.

Future strategy: first repair the two browser gates; then reproducible isolated DB fixtures with migrations supplied by Antigravity, role-specific RLS tests and fault injection; concurrent idempotency/transaction tests; then approved Preview read-only smoke checks. Keep real delivery intercepted and test/live ledgers separated. Add mobile/keyboard/manual QR print-scanning acceptance where automation cannot prove physical behavior. This is a plan, not newly added tests.

## K. Prioritized recommendations

No recommendation below was implemented after the audit-only cutover. Difficulty and regression risk are qualitative engineering assessments, not time estimates.

| Priority / finding | Proposed minimum solution | Benefit | Difficulty | Regression risk |
|---|---|---|---|---|
| P0 SEC-02/03 | Keep permanent deletion fail-closed; review exact applied SQL/grants, implement one founder-bound atomic contract with mandatory preview/reason/replay controls | Prevent destructive bypass/partial loss | High, DB coordination | High: worker/consent/financial retention |
| P1 SEC-01 | Remove public backend/maps from output; verify Preview and deployed negative requests | Stop confirmed source disclosure | Low–medium | Medium: function/static packaging |
| P1 SEC-04/FUN-01 | Strict consent types and provenance | Prevent false consent records | Low | Medium: collection compatibility |
| P1 SEC-05/FUN-02 | Accurate unavailable/submitted states, redacted logs | Prevent false emergency assurance/PII logging | Medium | Medium: scan response/UI |
| P1 SEC-06/FUN-03 | Validate first and use atomic profile/contact persistence | Prevent emergency contact loss | Medium–high | High: medical/contact writes |
| P1 SEC-07/FUN-07 | Approve unified expiry/grace semantics and verify enforcement | Correct entitlements/status | Medium | High: preserve authorized emergency access |
| P1 SEC-08 | Separate verified financial events from audited administrative grants | Financial integrity | Medium | High: existing admin operations |
| P1 SEC-09 | Minimize/purge sensitive browser cache with explicit offline policy | Shared-device privacy | Medium | Medium: offline/profile behavior |
| P1 SEC-12 | Triage reachable advisories; narrowly update compatible dependencies | Reduce known dependency exposure | Medium | Medium–high: build/runtime changes |
| P1 FUN-04/05 | Surface provisioning/audit write failures and support safe resume | Truthful registration/consent | Medium | High: signup/Auth triggers |
| P1 DB assurance | Obtain bounded applied catalog export, reconciliation source and isolated role tests | Establish actual RLS/RPC/payment safety | Medium–high | High if changed without tests |
| P1 FUN-09/J | Resolve renewal browser failure and complete journey | Close unresolved release gate | Medium | Medium: payment feedback |
| P1 earlier partial work | Review proposed founder/session/deletion edits independently before release | Avoid deploying incomplete compatibility changes | Medium | High: privileged operations |
| P2 FUN-06 | Canonical linked Auth/public user resolution | Reliable login/restore/founder checks | Medium | High: authentication |
| P2 SEC-10/FUN-13 | Bounded trusted/shared rate control and checked scan persistence | Reliability/abuse resilience | Medium–high | Medium: emergency availability |
| P2 SEC-11 | Error codes, escaped email values, staged CSP hardening | Reduce disclosure/injection surface | Medium | Medium: documents/notifications |
| P2 FUN-11/F | Server pagination, counts, bounded joins/queries | Complete faster admin directories | Medium | Medium: search/filter contracts |
| P2 F | Isolate PDF startup chunk and reduce decorative admin GPU work | Faster constrained-device startup | Medium | Medium: PDF/visual behavior |
| P2 D | Incremental extraction of cohesive handlers/journeys | Smaller review/test scope | High if broad | Medium–high; avoid big rewrite |
| P2 FUN-12 | Define organization medical-visibility semantics | Avoid ambiguous privacy controls | Medium | High if policy changed blindly |
| P2 FUN-10/14/J | Repair stale browser/helper paths; reproducible isolated dependencies | Trustworthy release gates | Medium | Low–medium |
| P2 I/FUN-15 | Contextual navigation, explicit result states, EN/BM error contracts | Faster safer admin tasks | Medium | Medium |
| P3 D/E | Review Autoprefixer, duplicate icon systems and unused-key candidates | Modest maintenance reduction | Low–medium | Low–medium; verify CSS/dynamic use |
| P3 formatting | Resolve whitespace in a separately authorized change | Clean release diff | Low | Low |

Implementation order should begin with destructive-operation containment, public source exposure, consent/contact integrity and truthful notifications. Establish live catalog evidence in parallel without mutating records. Address entitlement/payment assurance and failing release gates before UX/performance simplification. No mass redesign, package churn or payment-provider switch is justified by this audit.

## L. Limitations and final assessment

1. This is an evidence-based review of a dirty local repository plus bounded read-only deployed responses/metadata, not a clean release checkout or certification of the deployed source SHA.
2. No live SQL catalog connection was available. OpenAPI cannot prove RLS, trigger behavior, function ownership/body/search path, overload ACLs, constraint actions, indexes or scheduler behavior. No customer rows were needed for this audit.
3. No authenticated production admin session or approved isolated Supabase test environment was used. No real alerts, payments, scans, administrative account creation or production mutations were performed.
4. Local configuration booleans showed CHIP Test Mode, disabled Resend, missing SMS configuration and server credentials present; secret values were neither printed nor changed. These are local observations, not verified Vercel environment settings.
5. Public `/api/config` returned 200 JSON and anonymous `/api/admin/check-access` returned intentional 404 JSON. `/api/admin/master/system/health` returned generic HTML404; this does not establish that Master code is deployed. Function logs and deployed commit/runtime selection were not available.
6. Existing mocked tests cannot establish real provider payment success, SQL atomicity, cross-role RLS behavior or concurrent fulfillment. Browser runs were partial failures with later steps unexecuted.
7. No active exploit, load test, authenticated tenant attack, customer deletion or financial transaction was performed. Absence of an observed exploit is not proof of safety.
8. The separate mobile project, ignored private packages/prototypes and every historical script were not exhaustively reviewed. Static reachability does not imply complete runtime coverage.
9. No real device performance, print scanability, screen-reader assessment or comprehensive localization/legal-content review was completed. No legal opinion or retention-period guarantee is provided.
10. Earlier authorized local implementation remains preserved and partly unverified. The current tree is not a focused, approved release; even whitespace checks fail. Do not commit/deploy it wholesale.

**Final assessment:** useful security boundaries and many safe regression checks are working, but the current branch is **NOT READY** for release. Confirmed integrity/notification defects, public backend source disclosure, unresolved destructive-operation/database assurance and incomplete browser gates need separately authorized remediation and verification. This audit stops at findings and recommendations; no further implementation is authorized by this report.
