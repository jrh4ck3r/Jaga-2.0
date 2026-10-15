# Vercel backend recovery — 15 October 2026

Base: `d3f8999df8efde2c13303b053035a2658c2c9544` (also cached origin/main).
Release scope: native ESM import resolution, the existing imported backend dependency
chain, synthetic regression coverage, and a Node 24.x source configuration pin.
No Supabase integration, schema changes, frontend changes or deployment is performed.

## Exact commit file set

```
api/index.ts
api/corporateDocuments.ts
api/legalDocuments.ts
shared/corporateDocuments.ts
shared/legalTemplates.ts
shared/legalMasterContent.ts
shared/workforceDocuments.ts
src/lib/corporateLetterhead.ts
package.json
package-lock.json
scripts/test_corporate_documents.cjs
scripts/test_legal_templates.cjs
scripts/test_workforce_documents.cjs
scripts/test_serverless_esm_startup.cjs
docs/releases/VERCEL_BACKEND_RECOVERY.md
```

The corporate/legal/workforce code was already present locally but partially
untracked. Its existing API registration, types and renderer support are retained
together so the release does not depend on uncommitted modules. No legal clauses
or document workflows were newly implemented for this recovery.

The corporate test library exports only these reusable dependencies; its unrelated
local-organization/SPS imports are excluded. Package manifests retain base
dependencies, adding only `engines.node: 24.x`. Local PDF dependencies are excluded.

## Complete local runtime graph

```
api/index.ts
  api/security.ts                       [already tracked; unchanged]
  api/corporateDocuments.ts
    shared/corporateDocuments.ts
    shared/jagaCorporateDefaults.ts      [already tracked; unchanged]
    src/lib/corporateLetterhead.ts
      shared/corporateDocuments.ts
    api/legalDocuments.ts
      shared/legalTemplates.ts
        shared/legalMasterContent.ts
      shared/corporateDocuments.ts
      src/lib/corporateLetterhead.ts
    shared/workforceDocuments.ts
```

Type-only imports disappear during emission; all runtime local imports use `.js`.
External runtime dependencies are `express`, `dotenv`, `@supabase/supabase-js` and
the lazily imported `resend`, plus Node built-ins. They remain in the base lockfile.
Vercel rewrites and all security middleware are unchanged. The full base tracked
application, its public assets and its build configuration accompany this overlay.

## Validation and boundaries

Validation uses a clean Git archive of the base plus precisely the file set above,
outside the main working tree. No `.env` or customer directory is copied from the
working tree. Installed npm dependencies are reused; a fresh `npm ci` and Vercel's
own function tracing/build remain Preview checks.

Run under Node 24.19.0:

- `npm run lint`: PASS.
- `npm run build`: PASS (nonblocking existing large-chunk warning).
- `node scripts/test_serverless_esm_startup.cjs`: PASS, ten emitted runtime modules.
- `node scripts/test_s1_security.cjs`: 48 PASS.
- `node scripts/test_corporate_documents.cjs`: 48 PASS.
- `node scripts/test_legal_templates.cjs`: 78 PASS.
- `node scripts/test_workforce_documents.cjs`: 28 PASS.
- `node scripts/test_b2c_b2b_separation.cjs`: six groups PASS.
- Staged whitespace check and exact file-set verification are required before commit.

Startup test emits separate JavaScript modules and loads them with native Node ESM,
without esbuild or tsx resolving imports. It excludes inherited credentials and
NODE_OPTIONS, runs from a directory with no .env, and forbids external fetch calls.
`GET /api/config` returns 200; four requested admin endpoints and the legal-template
endpoint reject anonymous requests with 404. The synthetic public-profile GET
initializes and returns its existing 200 JSON failure with the explicit message
`Supabase not configured server-side.` This is not a successful profile retrieval.
No live database, payment, email, SMS or scan request is used.

Unrelated work stays outside this commit: `.gitignore` changes; local server/document
adapter; UI changes; browser/PDF tools; local organization drafts; SPS onboarding data
and packages; screenshots/reports; the legal lifecycle migration; generated output;
and PDF-library package changes. Do not use `git add .` or deploy this dirty folder.

## Preview gate — separate authorization required

1. Authorize a push and Preview build of this exact commit, without promoting it.
2. Confirm build logs select Node 24.x. Vercel supports 24.x and uses package.json
   engines to override the project default:
   https://vercel.com/docs/functions/runtimes/node-js/node-js-versions
3. Require clean dependency installation, successful Vercel function packaging,
   and no `ERR_MODULE_NOT_FOUND` or other startup exceptions on cold requests.
4. GET `/api/config` and require valid JSON without leaking secrets. GET
   `/api/admin/check-access`, `/api/admin/overview`, `/api/admin/organizations`,
   `/api/admin/document-settings` without a token; require intentional denial.
5. Using separately approved synthetic admin credentials and isolated data, verify
   authorized GET access. Report missing server credentials, database permissions
   or unavailable document tables accurately; do not bypass these failures.
6. Verify an approved isolated emergency profile with read-only API GET requests.
   Do not open scan flows or call scan/activation/payment/privacy-write endpoints.
7. Confirm logs remain clean; do not trigger payments, messages, production scans
   or database writes. Obtain separate approval before production promotion.

Actual Vercel runtime/settings, packaging, deployed database compatibility and
authorized Preview requests are NOT VERIFIED locally. The engine pin specifies
the intended runtime but does not prove a deployment has adopted it. Existing legal
routes can return unavailable errors when required database capabilities are absent;
this release does not apply their migration or enable approval/issuance accounts.

Decision: ready for an authorized Preview validation, not yet for unconditional
production promotion. Rollback, if separately approved, reverts only this release
commit or selects a verified prior deployment; no database rollback is involved.
The base itself contains the startup fault, so it is not a known-good backend rollback.
