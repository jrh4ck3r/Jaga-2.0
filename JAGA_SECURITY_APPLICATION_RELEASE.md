# Jaga security application release

14 October 2026. Branch: `codex/security-lockdown-s1`.
Base: `04a3615e19f6b41380af36e04b9d729145dda4a3`; local origin/main
`7c0e3af5a2397309c795cb41e44dd39c849e28b7` is a merge-only successor with an identical tree.

**Database:** founder reports Antigravity applied the production security migration and passed 8/8 checks. Codex did not execute or independently repeat those database checks. SQL/audit drafts are excluded from this application commit.

## Final validation

| Check | Result |
|---|---|
| npm run lint | PASS |
| npm run build | PASS; existing chunk-size warning |
| node scripts/test_s1_security.cjs | PASS, 48 synthetic checks |
| node scripts/test_b2c_b2b_separation.cjs | PASS, six groups |
| git diff --check | PASS |
| Deployed Auth/service-key settings and real hardened DB integration | NOT VERIFIED in this session |

No production customer records or notifications used. Integration suites refuse execution without explicit loopback isolation. Prior intercepted Chrome results are 11 PASS; not rerun for this commit-only handoff.

## Compatibility and deployment requirements

- Existing `vercel.json`: /api/* routes to API, /s/* to sticker resolver, other paths to SPA. Express remains mounted at /api; admin/B2B approval routes unchanged. Source/synthetic routing checks pass; Vercel-hosted routing is a deployment smoke gate.
- Local configuration contains a modern Supabase secret and frontend publishable configuration. Credentials were not printed. No Vercel CLI/linked project or deployment-config connector is available here, so actual deployed values are not confirmed.
- Production Vercel must have the correct server-only `SUPABASE_SECRET_KEY` or legacy `SUPABASE_SERVICE_ROLE_KEY`, with matching project URL. A publishable-key fallback cannot support hardened admin/B2B/RPC operations. Never expose a service key through VITE_*.
- Frontend VITE_SUPABASE_URL and publishable/anon key must reference that same project. Verify Supabase Auth Site URL and allowed callback/reset URLs for the production domain and approved Preview domain. Actual dashboard Auth settings remain unverified.
- Sticker activation and B2B approval invoke restricted RPCs from server Supabase clients. No active React path calls the old direct-client RPC helpers. Signup/consent behavior is unchanged; the corrected DB trigger permits same-user canonical signup/upserts. Genuine signup/approval against the hardened DB has not been repeated here.
- Public JSON/scan privacy, cancelled-owner withdrawal, unavailable renewal and hosted/production simulation denial pass synthetic tests. Production billing remains unavailable until verified gateway integration.

No confirmed application compatibility blocker was found. Deployed server credentials/Auth configuration and hardened database runtime compatibility must be confirmed before promotion; local/mock checks do not establish those facts.

## Exact release files

1. api/index.ts
2. api/security.ts
3. src/App.tsx
4. src/lib/db.ts
5. scripts/load_test_api.cjs
6. scripts/require_isolated_test.cjs
7. scripts/test_b2c_batch_print.cjs
8. scripts/test_pre_launch_security.cjs
9. scripts/test_s1_browser.cjs
10. scripts/test_s1_security.cjs
11. test_b2b_suite.cjs
12. JAGA_SECURITY_APPLICATION_RELEASE.md

Pre-existing deleted configuration, environment files, generated dist, historical audits/plans and SQL drafts remain outside the commit.

## Founder-controlled deployment

1. Review the security commit and reported DB verification; confirm the Vercel server credentials and Supabase Auth settings above.
2. Explicitly authorize pushing this branch and opening/merging the reviewed release through the existing Git workflow. No automatic push/merge is performed.
3. Deploy the approved commit through the linked Vercel project. Confirm its commit SHA, API routing and environment scope; Preview simulations must remain denied.
4. Check static pages, API health/configuration and anonymous admin rejection. Do not scan customer QR profiles, mutate accounts, create orders/payments or trigger notifications as smoke tests. Use separately approved isolated synthetic fixtures for signup, privacy and B2B functional testing.
5. Promote only after the non-mutating deployment checks and required isolated compatibility evidence pass. Preserve privacy withdrawals and fail-closed payment behavior on any rollback; do not reopen DB client privileges.

No deployment or financial transaction is authorized by this document. Payment-gateway implementation is the next separate work item.
