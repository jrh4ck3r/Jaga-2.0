# Audit remediation implementation plan

**Goal:** Resolve the 28 October audit's actionable findings without production writes, feature replacement or loss of existing local work.

**Architecture:** Preserve existing routes and rendering engines. Extract small typed security/persistence helpers; use fail-closed server-only RPC contracts for atomic changes. Deliver a single reviewed SQL handoff for Antigravity; validate only with disposable PostgreSQL fixtures.

**Baseline:** `f178d9ae329a07ac1146d1728804390252405eb3`, preserved dirty tree; verified 319-file checkpoint in `tmp/remediation-20261028/`. Branch `codex/audit-remediation-20261028`. TypeScript passes; sandbox blocks esbuild subprocesses, so build/tests require authorized local execution. No commit/push/deploy or production SQL.

## Execution batches (inline)

- [x] SEC-01: retain existing build relocation; deny internal paths in Express/Vercel; inspect frontend output and native startup.
- [x] SEC-04/05/06/10/11: extend synthetic handler fixtures with consent shape, unavailable SMS, scan errors and atomic profile-save failures. Extract validation/notification/rate-limit helpers and replace unsafe multi-write handler.
- [x] SEC-07/08, FUN-04/05/06: unify expiry/identity; recoverable signup/consent errors; separate manual status changes from payment proof and require atomic audit-backed administration.
- [x] SEC-02/03 and DB integrity: finish one transactional deletion contract, protected founder binding, immutable evidence retention and replay handling; consolidate SQL handoff and verify disposable fixtures. Never install production SQL.
- [x] SEC-09: clear sensitive configured-account caches on auth changes; preserve explicit local demo behavior; test cross-account/session paths.
- [x] FUN-09/10/11/14/15: repair root causes of browser gates, paginate directory server-side and UI, localize touched admin states; preserve ambiguous medical-visibility policy pending explicit definition.
- [x] SEC-12/performance: inspect registry patches and dependency paths, narrowly update compatible versions, remove proven unused dependency only, isolate PDF and decorative rendering from admin startup; compare bundles.
- [x] Regression: TypeScript/build/native ESM, actual mocked API handlers, disposable SQL transactions/roles, browser tests and existing document/security/print separation checks. Production-backed mutating suites remain BLOCKED.
- [x] Completion: one SEC/FUN status report including exact files, SQL installation requirements, passed/failed/blocked results, bundle measurements, rollback and readiness.

For each batch reproduce the defect first, patch the authoritative path, run the affected test, then broaden checks. Do not copy customer data into fixtures or manufacture successful payment/delivery evidence.

Local execution complete; production SQL/deployment and the undefined organization visibility policy remain gated as recorded in JAGA_AUDIT_REMEDIATION_REPORT.md. No completion checkbox certifies deployed database configuration.
