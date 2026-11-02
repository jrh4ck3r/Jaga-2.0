# Master Admin completion

27 October 2026. Branch: `codex/resume-master-admin`. Base: `f178d9ae329a07ac1146d1728804390252405eb3`.

**Verdict: locally implemented and verified; NOT READY for production deployment until the database handoff is installed and verified.** No push, deployment, production migration or customer mutation was performed.

## Work resumed

Antigravity had implemented two-tier identity checks, route registration, Master Control navigation, worker editing/removal, a user-based subscription directory, grant logic, organization action handlers and many EN/BM translations. Its interrupted state compiled, but archive/restore/delete handlers had no rendered buttons/dialogs. Never-paid rows displayed misleading dates/rates, some new translations were unused, and retrying a grant could extend access twice.

Organization deletion used independent REST writes, omitted document/payment dependencies and ignored intermediate errors. Grant auditing was separate from subscription persistence. The customer subscription routes still used the monthly 14-day grace policy for annual administrative access.

## Completed behavior

- Existing organization UI now offers dependency inspection, archive, restore and confirmed permanent deletion, with reasons, loading/error feedback and refresh after success.
- Permanent deletion is limited to empty organizations. Worker profiles, stickers, collections, quotations, orders, payment evidence, linked legal snapshots and other discovered FK children block deletion. Independent personal users are never deleted. Audit history survives deletion. Archive preserves historical records and emergency profiles.
- Restore preserves the status recorded before archive; unknown historical state restores as suspended rather than silently activating the organization.
- Directory includes registered users with no subscription, supports text/UUID search and separates entitlement source from verified payment history. Internal organization placeholders are excluded.
- New/existing entitlements support annual/monthly/complimentary grants, custom duration, activation, extension, shortening, expiry correction, suspension and revocation. Annual reference price is RM39.90, coverage 365 days and grace 30 days. Existing monthly grace stays 14 days. A 365-day complimentary grant uses the annual reference plan but collects RM0.
- No grant writes CHIP payments or orders. Existing payment evidence is preserved. Test payments are labelled and never counted as collected live money. `monthly_amount` remains the existing legacy reference-price field; checkout pricing and payment code are unchanged.
- Request-ID replay and expected-update timestamp checks prevent retry/double-extension and stale administrative overwrites. New lifecycle/grant mutations and audit inserts use one database transaction; missing RPCs fail closed with an upgrade-required message.
- Worker name editing and worker removal remain operational. Archived/inactive organizations cannot pass the API approval precheck. Withdrawal and public emergency QR behavior remain covered by security regressions.
- New controls, dialogs and remaining Master Control literals have EN/BM coverage. Resend now requires explicit `RESEND_ENABLED=true`; current local configuration is disabled, CHIP is test, and SMS credentials are absent. No delivery configuration was changed.

## Database evidence and handoff

Read only the authenticated PostgREST OpenAPI metadata, not customer rows. It confirms the applied subscription columns `entitlement_source` (default `gateway`), `payment_status` (default `unpaid`) and `admin_notes`; `organizations.status` remains text. Required document, audit, payment, order and worker columns are exposed.

The Master Admin transaction functions are **not exposed to the service API**. OpenAPI does not establish CHECK constraints, RLS policies, trigger bodies, function ownership or the deployed CHIP reconciliation implementation. Those catalog details are NOT VERIFIED.

`docs/database/master_admin_atomic_controls.sql` is an **unapplied Antigravity review handoff**, not an executed production migration. It adds four SECURITY INVOKER functions, permits only service-role execution and changes no existing tables, RLS, checkout prices or payment functions. The SQL was applied only to disposable embedded PostgreSQL fixtures and tested with persisted synthetic rows, rollback and role denials.

Before release, Antigravity must:

1. Verify applied subscription/organization constraints accept the required states and source/payment values, and confirm `subscriptions.user_id` uniqueness.
2. Review/install the handoff in isolated Supabase first, checking service-role table privileges and denied anon/authenticated EXECUTE access.
3. Verify interaction with the actual deployed `jaga_chip_reconcile_payment`: compatible lock ordering, preserved current expiry and idempotent webhook replay. The existing reconciliation SQL is not present in the current active migration files; its deployed body was not inspected or executed.
4. Confirm the approval RPC itself enforces active organization state atomically with worker creation; the application now also performs a precheck, but a precheck alone cannot establish race-free database enforcement.
5. Verify the same catalog/permissions in production and obtain approval before deployment. No live RLS/auth integration result is claimed here.

## Actual verification

Node **24.19.0** used for final verification:

| Check | Result |
|---|---|
| `npx tsc --noEmit` | PASS |
| `npm run build` | PASS; existing bundle-size warnings |
| `node scripts/test_master_admin_isolated.cjs` | 58 PASS; actual disposable PostgreSQL persistence/rollback |
| `node scripts/test_master_admin_browser.cjs <playwright-module>` | 22 PASS; EN/BM React + Express + disposable PostgreSQL, refresh, lost-response retry, archive/restore/delete, mobile screenshots |
| `node scripts/test_master_admin_policy.cjs` | 15 PASS; identity, grace boundaries, translation coverage |
| `node scripts/test_s1_security.cjs` | 50 PASS |
| `node scripts/test_chip_payments.cjs` | 42 PASS; payment RPC mocked, live SQL NOT VERIFIED |
| Existing CHIP sticker suite, isolated wrapper | 32 PASS; dotenv disabled, credential variables cleared in child process, external traffic forbidden; live sections skipped |
| `node scripts/test_b2c_b2b_separation.cjs` | 6 PASS |
| Corporate / legal / workforce tests | 48 / 78 / 28 PASS |
| Emergency offline notifications / corporate identity | 13 / 25 PASS |
| `node scripts/test_serverless_esm_startup.cjs` | PASS; 16 emitted runtime modules, native Node 24 startup and synthetic read-only routes |
| Legacy Master Admin / pre-launch / B2C batch-print / root `test_b2b_suite.cjs` | BLOCKED by isolation guards; connected Supabase is remote. No customer/test records created there. |

The stale S1 assertion was updated to expect the existing CHIP quantity-validation denial for an invalid shop request, while explicitly checking zero entitlement writes. It previously expected a configuration error before validation. No payment implementation was changed to satisfy the test.

To reproduce embedded database tests without adding application dependencies:

```powershell
npm install @electric-sql/pglite --prefix tmp/master-admin-resume/pg --no-save --package-lock=false
node scripts/test_master_admin_isolated.cjs
node scripts/test_master_admin_policy.cjs
node scripts/test_master_admin_browser.cjs <installed-playwright-module>
```

The fixture never loads `.env` or creates real Supabase clients. Artifacts and the pre-edit backup are under ignored `tmp/master-admin-resume/`.

## Files changed in this resumption

Application: `api/masterAdmin.ts`, `api/masterAdminControls.ts`, `api/index.ts`, `shared/subscriptionPolicy.ts`, `src/components/MasterControlView.tsx`, `src/lib/translations.ts`.

Tests: `scripts/test_master_admin.cjs` (guard before dotenv/client creation), `scripts/test_master_admin_isolated.cjs`, `scripts/test_master_admin_browser.cjs`, `scripts/test_master_admin_policy.cjs`, `scripts/fixtures/master_admin_schema.sql`, `scripts/test_s1_security.cjs`.

Handoff/report: `docs/database/master_admin_atomic_controls.sql`, this report. Existing `src/App.tsx` Master navigation was preserved, with only trailing whitespace cleaned. Pre-existing test runners, end-to-end script edits, mobile project, bootstrap script and audit documents remain preserved. Nothing was staged or committed.

## Rollback

Keep the feature undeployed until database verification passes. If rolled back after a later approved release, restore the prior application version first; revoke/drop only these new function signatures after checking callers. Do not delete payment evidence, audit history or granted subscriptions during rollback. Correct legitimate entitlement mistakes only through a separately reasoned, audited adjustment. The private pre-edit source backup permits recovery of Antigravity's interrupted work.
