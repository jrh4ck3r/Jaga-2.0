# Jaga audit and prioritized remediation implementation plan

> Execute inline in this authorized session; preserve existing work and do not commit, push or deploy.

**Goal:** inspect active web code, repair reproducible security/admin failures, and record measured verification limits.
**Architecture:** retain React/Express/Supabase and existing document/QR/payment modules. No mobile refactor or production schema execution.
**Tech Stack:** React 19, TypeScript 5.8, Node 24, Vite, Express, Supabase, isolated PGlite/Chromium tests.

- [x] Record branch/HEAD/status and hash-verify an ignored recovery archive.
- [ ] Generate route/import/data-boundary inventory for active entry points; inspect RPC and database evidence without customer-row tests.
- [ ] Reproduce unsafe deletion fallback with `node scripts/test_master_admin_deletion.cjs`; replace only the report/delete routes in `api/masterAdmin.ts` with fail-closed transactional handlers and remove raw database error exposure in `api/masterAdminControls.ts`.
- [ ] Add a cancellable auth-event subscriber outside the synchronous auth callback in `src/lib/adminSession.ts`; integrate it in `src/App.tsx`, reject stale privilege responses and revoke UI privileges on logout. Verify with synthetic auth-event/browser tests.
- [ ] Preserve existing admin permissions while enforcing boolean role updates and checking founder identity through both public and Auth IDs in `api/index.ts` and `api/masterAdmin.ts`.
- [ ] Guard inspected production-backed test scripts before dotenv loading. Verify blocked execution in separate child processes with sanitized environments.
- [ ] Prepare founder-bound RPC identity and metadata SQL for Antigravity; exercise only in disposable PostgreSQL. Do not rewrite or apply the consolidated migration.
- [ ] Research official CRM patterns; refine existing contextual admin actions and search/navigation where supported by current APIs, without a duplicate dashboard or broad data aggregation.
- [ ] Measure dependency/bundle/import state; remove only proven unreachable branches, leave risky removals/upgrades explicitly documented.
- [ ] Run TypeScript/build/native ESM, security/payment/document policy tests and synthetic browser journeys. Mark real Auth/RLS/provider/concurrency tests NOT VERIFIED where unavailable.
- [ ] Produce executive/findings/architecture, cleanup/security/UX/database and full actual test coverage reports with a release verdict.
