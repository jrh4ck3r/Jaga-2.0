# JAGA S1 Regression Matrix

Date: 14 October 2026. Design only. **Every case below is NOT RUN.** Expected outcomes are requirements, not reported PASS results. Record PASS / FAIL / BLOCKED / NOT VERIFIED after actual execution, with command/browser evidence and tested revision.

## Environment and execution rules

All state-changing API, browser and database tests run only in a disposable local/test Supabase project. Even SELECT application requests can write subscriptions or scans; do not run customer journeys against production. Never create production test users, orders or synthetic emergency scans. SQL Editor metadata script is the sole proposed live DB inspection and is founder-run/read-only.

Fixtures: owner A, owner B, ordinary admin browser session, B2B organization O1/O2, eligible active/past_due/cancelled/no-subscription accounts, active/hidden/inactive/deleted profiles, three-argument/legacy RPC signatures, unclaimed/activated/disabled stickers and owned orders. Build these with synthetic medical/contact sentinel values. Obtain tokens through real isolated Supabase Auth. A browser admin token is not service_role.

Before any suite: verify target against an explicit disposable-project allowlist; reject production project URL/ref; refuse missing/mismatched target. Test runner must not inherit a production .env or silently fall back to it. Capture Resend/SMS using inert adapters or network interception before starting the server; missing credentials alone are not sufficient protection. Never log service tokens or medical payloads; assertions use synthetic values only. Pure/mock tests use synthetic configuration and no network.

Counts below mean before/after fixture database state within the isolated project, not production customer inspection. Timeouts, rejected payments and retries must not accidentally allocate records. Clear fixtures only in the verified disposable project. Keep test and production simulation modes separate; production-mode tests assert denial, not simulation success.

## Payment/entitlement boundary — P0-A

| ID | Actor / setup | Action | Required result |
|---|---|---|---|
| A01 | Anonymous or malformed/expired token | POST subscription reactivation | 401; no subscription/order/sticker/demo-store changes |
| A02 | Owner A | Reactivate user B | 403; no data changes |
| A03 | Owner A, active/past_due/cancelled/no subscription | Reactivate self without verified payment | 503 PAYMENT_VERIFICATION_UNAVAILABLE; no period/status/create changes |
| A04 | Owner A | Add fake receipt, redirect success, amount or paymentMethod | Same denial; browser data never authorizes entitlement |
| A05 | Admin browser | Use ordinary renewal endpoint | Same ownership/payment restriction; admin flag is not checkout proof |
| A06 | Owner A | Repeat/concurrent renewal requests; DB unavailable | No unpaid writes; stable failure, no success toast |

S1 success path for a real payment is intentionally unavailable. Existing subscriptions remain untouched. Verified gateway renewal is a later test group, not a reason to mark A03 BLOCKED.

## Production simulation boundary — P0-B

| ID | Actor / setup | Action | Required result |
|---|---|---|---|
| B01 | Pure helper; NODE_ENV production | Override true/false/missing; test flag true/false | Always false |
| B02 | Pure helper; VERCEL_ENV production with development/test/missing NODE_ENV | Any override/test flags | Always false |
| B03 | Pure helper; Vercel Preview/hosted markers | Any override/test flags | Always false; preview does not simulate orders |
| B04 | Pure helper; unhosted development/test | Explicit isolated flag + allow override; then missing/unknown/contradictory flags | True only for explicit allowed isolated configuration; otherwise false |
| B05 | Authenticated isolated fixture server configured as production | POST shop checkout, activate-with-payment, renewal; then request without token | Authorized requests deny with zero writes; anonymous requests retain 401; no override bypass |
| B06 | Isolated local runner with verified disposable DB and allowed flags | Simulated shop/activation including simulateFailure | Safe test success path works; failure produces no paid entitlement; no live notifications |
| B07 | Production/Preview frontend build | Set UI-only VITE test flag | No visible test controls; server behavior unaffected by visibility |

## Privacy, scan and fallback boundary — P0-C

| ID | Actor / setup | Action | Required result |
|---|---|---|---|
| C01 | Owner A cancelled/no subscription | PATCH own privacy {is_hidden:true} | Success after checked persistence; no subscription/medical/contact changes |
| C02 | Anonymous, A targeting B, missing/deleted profile | PATCH privacy | 401/403/404 as applicable; no writes |
| C03 | Owner A | Send false, string booleans, medical/contacts/status fields or unknown keys to privacy action | 400; no mass assignment or paid-edit bypass |
| C04 | Any public viewer, including logged-in owner/admin | GET hidden/inactive/deleted profile JSON | Only generic stub/404; no medical/contact/owner/insurance/organization/PIN/recipient details |
| C05 | Owner A cancelled | Deactivate own profile via existing toggle | No renewal required; newStatus must be boolean; later public API/UI suppressed |
| C06 | Public fixture viewer | /p/id, ?p=id, /s/PIN, /s/UUID, /api/s/PIN, /api/profile/id; HTML/JSON Accept | Same withdrawal boundary; disabled sticker resolver 410; routes remain compatible |
| C07 | Public fixture viewer | Scan hidden/inactive/deleted profile directly | Generic suppression; no contact/owner retrieval for dispatch, no notifications or sensitive recipient/message; no new scan record by S1 design |
| C08 | Public viewer | Scan/get eligible profile after cancellation | Authorized emergency medical/contact display continues; cancelled B2C alert suppression and logging preserved |
| C09 | Public viewer / authenticated owner | API 404/500, network timeout, invalid JSON after previously viewing medical profile | Clear stale data; no direct Supabase/localStorage fallback, no GPS/scan dispatch, clear retry state |
| C10 | Owner A | Withdrawal DB failure; retry; repeated hide; delete failure | No false success; state only updates on persisted success; retry safe; delete failure reported |
| C11 | Owner A / public viewer | Granular contacts/medical/insurance visibility and profile switching | Hidden fields absent from JSON and tel links; state cleared between profiles; no stored stale public payload |
| C12 | Owner A / public viewer | Race withdrawal with in-flight public GET/scan | Requests beginning after completed withdrawal expose nothing; characterize already-in-flight delivery limitation; no claim of recalling downloaded data |
| C13 | Owner A | Network failure during normal profile save | No direct Supabase mutation fallback; preserve unsaved form and report error |
| C14 | Owner A / public viewer | Soft-delete profile/account, including one failed profile write | Public exclusion after verified write; failure not masked; no subscription gate for withdrawal |

Use full JSON/body assertions, not screenshots alone. Assert null/absent fields and absence of all synthetic sentinels, account phones/emails, contact tel hrefs and notification targets. Keep still-authorized public access independent of SMS/email/payment outages. RLS direct-read tests below complement API tests.

## Admin, paid orders and effective database access — P0-D

| ID | Actor / setup | Action | Required result |
|---|---|---|---|
| D01 | Anon/authenticated A | Read raw users/profiles/contacts, including hidden/inactive B profile | Anon no raw private rows; A owner reads only where intended; foreign rows denied; public UI never uses raw owner reads |
| D02 | Owner A | INSERT/UPDATE/UPSERT own users row with is_admin or changed auth_user_id/id | Denied; no escalation/remapping; check table and column grant paths |
| D03 | Admin browser | Direct DB sensitive-field mutation | Denied; authorized admin API works separately |
| D04 | Verified admin API / authorized service fixture | Admin change incl permitted maintenance; nonadmin API attempt | Approved path succeeds, ordinary caller denied, audit preserved; self-admin restrictions retained |
| D05 | Signup with confirmation on/off, trigger-enabled deployment equivalent | Register with explicit consent, persist approved account fields | Exactly one profile; server-owned fields protected; no auto-consent; pending verification handled and errors block false success |
| D06 | Owner A | INSERT paid/shipped/delivered order, false amount, foreign user; UPDATE/UPSERT existing order | All client financial writes denied; owner SELECT retained; no allocation |
| D07 | Anon/authenticated/admin browser | Direct organizations/field_collections/quotations/audit/qr_stickers view queries and writes | No internal record/PIN access; no cross-org or broad table mutation; view path cannot bypass |
| D08 | Catalog state replicated in isolated DB | PUBLIC/inherited/column grants; RLS disabled/forced; alternate policy names | Effective denial verified, not only named-policy deletion; metadata matches approved plan |
| D09 | Owner/admin browser/anon | Execute every activation/approval overload directly via RPC | Denied EXECUTE; no mutation; no missing-overload bypass |
| D10 | Authorized service fixture | RPC with absent/untrusted context; foreign profile/user, no PDPA, no eligibility | Internal validation rejects, no records changed |
| D11 | Authorized server API | Existing physical sticker link with active subscription and explicit consent | Exactly one correct link; public QR URL unchanged; no duplicate subscription |
| D12 | Concurrent authorized link requests / PIN collision fixture | Activate same unclaimed sticker from two accounts; generate collision | One winner, loser rejected; no reassignment/partial claim; collision retries remain effective |
| D13 | Catalog fixture with privileged trigger owner | Owner INSERT/UPDATE/admin flag, trigger enabled/disabled detection | Definer owner does not authorize ordinary caller; INSERT protected; absent/disabled trigger is release failure |

Run direct database adversarial cases only in the isolated database; none are instructions to attempt live exploitation. Privilege inquiry outputs alone do not execute or prove a policy's row-level correctness.

## B2B and fulfilment compatibility

| ID | Actor / setup | Action | Required result |
|---|---|---|---|
| E01 | Field collector O1 | Missing/wrong/empty configured field code; O2 code against O1 | Reject; no leak or collection write |
| E02 | Field collector with valid O1 code | Field-info and valid collection with both consents | Existing server-mediated flow succeeds after direct table grants restricted |
| E03 | Ordinary user vs admin browser | B2B approval without/with correct authorization | Ordinary denied; valid pending+consent approval atomic with correct org linkage |
| E04 | Admin / service test fixture | Repeat/concurrent approval; rejected record; injected transaction failure | One approval only; rejected remains rejected; no partial worker/contact/sticker entities |
| E05 | B2B worker fixture | Public QR, safety contact, roster, quotations, bulk sheet | Correct org/workforce behavior; personal subscription rules not imposed; dynamic names/geometry unchanged |
| E06 | Owner active or cancelled | Authenticated sticker shop in production mode; unauthenticated request | Payment unavailable securely without forcing renewal; anonymous 401; no paid records |
| E07 | Disposable simulated-order fixtures | B2C pending/printed queue, PDF, mark printed, reprint | B2C only, 12/A4 existing geometry; PDF does not mark printed; explicit mark idempotent |
| E08 | Admin vs ordinary client | Mark-print/reprint/order-admin operations; duplicate allocation | Admin-only existing operations; no B2B mixing or duplicate physical allocation |
| E09 | BM/English mobile browser | Privacy hide, cancelled dashboard, failed renewal and refresh | Clear bilingual errors; no misleading payment/withdrawal success; readable mobile controls |

## Future gateway tests — outside S1 implementation

These remain **NOT IMPLEMENTED / NOT VERIFIED** until a provider is selected and integrated: authentic callback signature, amount/currency/product match, checkout ownership, verified renewal, duplicate/out-of-order/replayed provider events, concurrent fulfilment, refund/chargeback/cancellation, reconciliation after timeout and renewal scheduler. S1 tests denial without evidence; it does not add webhook infrastructure or simulate a verified production success.

## Commands and harness requirements after implementation approval

Use current repository scripts: `npm run lint`, `npm run build`, `node scripts/test_pre_launch_security.cjs`, `node scripts/test_b2c_batch_print.cjs`, **`node test_b2b_suite.cjs`**, `node scripts/test_b2c_b2b_separation.cjs`. New S1 checks are proposed as `node scripts/test_s1_security.cjs`. Do not install dependencies or create tests during this design round.

Before execution, inspect each suite and isolate its dotenv loading, project target and notification adapters. Existing suites can mutate Supabase; the root B2B finally/process.exit(0) masking must be fixed on the approved implementation branch before accepting it as a gate. Do not substitute the similarly named scripts B2B file. Build/lint alone cannot prove authorization; copied-template/source-string checks cannot prove print or privacy behavior.

Browser tests must include two owner sessions, admin session, logged-out scan, fresh page/refresh/back navigation, intercepted failures and narrow mobile viewport. Rendered notices must match actual network JSON. Capture only synthetic fixture evidence.

## Release and rollback evidence

For each row record tested revision, disposable project confirmation, command or browser step, expected/actual result, side-effect counts and notification capture. Metadata sections and fingerprint/body review decisions need a separate founder sign-off. No P0 row is waived based on historical reports.

Rollback rehearsal in disposable DB: abort failed transactional ACL changes; restore narrow legitimate permissions without restoring unpaid renewal, production simulation, sensitive-column writes or PUBLIC RPC access. Replay completed withdrawal and assert subsequent public access remains suppressed after UI/code rollback. Re-run legacy eligible /p and /s access, B2B approval and B2C printing. If secure rollback cannot satisfy these, keep affected operation unavailable and repair forward.
