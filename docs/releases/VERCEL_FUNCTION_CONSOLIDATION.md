# Vercel function-limit recovery

## Outcome

Local Vercel CLI build **PASS: 14 functions → 1 function**. Node runtime `nodejs24.x`; uncompressed packaged application size **3,687,044 bytes** (3.69 MB). All **112 `/api/*` method/path registrations**, plus the existing root `/s/:identifier` and standalone `/health` registrations, are identical before/after. All packaged application JavaScript modules under `api`, `shared` and `src` are byte-identical.

Branch: `codex/vercel-function-consolidation`. Baseline: `89d3a8f81c3a6f7df15273473eb6e2c119131a2d`. The working tree was clean before this task. No push, commit, deployment, project linking, remote environment pull, production query, migration, notification or financial transaction was performed.

## Root cause and minimal fix

The actual baseline `builds.json` schedules 14 `@vercel/node` builds and one static build. Its output contains these 14 functions:

```text
api/abuseControl.func
api/adminDirectory.func
api/chipPayments.func
api/chipService.func
api/corporateDocuments.func
api/documentLifecycle.func
api/index.func
api/legalDocuments.func
api/masterAdmin.func
api/masterAdminControls.func
api/notificationPolicy.func
api/profilePersistence.func
api/requestSafety.func
api/security.func
```

Thus, in this repository, the helper TypeScript files really are being packaged as separate functions. This conclusion is based on the generated output, not an assumption that every source file always becomes a function. Routing all API requests through a rewrite does not exclude those files from discovery.

`vercel.json` now explicitly allows only:

- `api/index.ts` → `@vercel/node`, exporting the existing Express application.
- `package.json` → `@vercel/static-build`, building the existing `dist` frontend.

Route modules remain in their existing source locations and are traced into the one function. No handler/middleware/import, frontend feature, mobile application or dependency was changed.

The explicit builder emits **`functions/api/index.ts.func`**, whose handler is `api/index.js`. API, sticker-resolver and internal-artifact-denial rewrites therefore target **`/api/index.ts`**, matching the actual output artifact. `/api` is explicitly covered too. Keeping the old `/api` destination would not match this legacy builder output; the new regression checks the generated routing manifest as well as the application.

The frontend fallback still targets `/index.html`; existing static/profile routes and security headers are retained. Internal artifact requests are sent directly to the existing Express denial middleware, never served as source files. Direct internal module URLs return 404.

This intentionally uses Vercel's supported **legacy `builds` allowlist** to avoid moving application modules or rewriting existing tests/imports. Consequently, dashboard Build & Development overrides are ignored: the repository's package build script and explicit `distDir` are authoritative. Do not add a conflicting `functions` configuration alongside `builds`. See [Vercel configuration documentation](https://vercel.com/docs/project-configuration/vercel-json).

## Actual local build evidence

Vercel CLI **65.9.0**, Node **24.22.1**, `@vercel/node` **29.0.1**. Builds used a separate source fixture with synthetic local project identifiers and an empty CLI account configuration. No project credentials/environment files were copied into it. The latest build uses Node 24 for npm as well as the CLI/runtime.

```text
tmp/vercel-baseline-output/builds.json
tmp/vercel-baseline-output/config.json
tmp/vercel-baseline-output/functions/                 14 .func directories

tmp/vercel-fixed-output/builds.json
tmp/vercel-fixed-output/config.json
tmp/vercel-fixed-output/functions/api/index.ts.func/  1 .func directory
tmp/vercel-fixed-output/static/                      frontend assets only
tmp/vercel-function-verification/summary.json
```

The outputs are ignored local QA artifacts, not deployment instructions. **Do not deploy these synthetic, credential-free fixtures.** A separately approved real Preview must build the reviewed source with the project's existing approved environment configuration.

The CLI was installed temporarily under ignored `tmp/vercel-tools`; application package/lock files are unchanged. A Windows system npm launcher initially used Node 26 and hit a native libuv shutdown assertion. A temporary npm shim pinned the isolated rerun to Node 24; the final build passed. No system Node installation or project environment settings were changed.

## Verification results

| Check | Result |
| --- | --- |
| `npm run lint` | PASS — TypeScript on Node 24 |
| `npm run build` inside final isolated Vercel build | PASS — Vite frontend and esbuild server bundle |
| Local `vercel build` | PASS — one actual function; routing/output manifests inspected |
| `node scripts/test_vercel_function_packaging.cjs` | PASS — manifest target validation, 114 unchanged registrations, application-byte comparison, Node 24 runtime, size, static separation, and 23 HTTP/webhook checks through Vercel's real Node bridge |
| `node scripts/test_s1_security.cjs` | PASS — 48 synthetic API, privacy, ownership, admin and entitlement checks |
| `node scripts/test_chip_payments.cjs` | PASS — 42 mocked provider/transaction-contract checks including signature forgery, amount/environment mismatch, duplicate callbacks and renewal idempotency; no real transactions |
| `node scripts/test_admin_document_centre.cjs` | PASS — 65 template, financial-document and rendering checks |
| Existing renderer → Chrome A4 agreement/quotation PDFs | PASS — two synthetic PDFs with the embedded official logo, saved only in ignored QA output |
| `node scripts/test_corporate_documents.cjs` | FAIL — older draft fixture omits mandatory `Idempotency-Key`; current handler returns 400 before persistence. Confirmed with the mocked API. The later snapshot assertions do not execute. This contract already exists in baseline; compiled application modules are identical. No security validation was relaxed to pass this test. |
| `node scripts/test_emergency_qr_offline_notifications.cjs` | PASS — 13 existing modeled checks; not live integration proof |
| `node scripts/test_b2c_b2b_separation.cjs` | PASS — 6 existing source/template checks |
| Normal Admin → Master Admin organization route | PASS — authenticated synthetic Normal Admin denied with 404 |
| Actual generated static output in Chrome | PASS — home, company profile, founder and activation routes render and refresh; external requests blocked; no browser exceptions |
| `git diff --check` | PASS |

Runtime smoke results: configuration/health 200; synthetic emergency profile initializes without credentials; synthetic `/s/` redirects to activation; anonymous protected admin/master/document requests 404; checkout without login 401; direct helper/entrypoint URLs and `.env` 404. HEAD and OPTIONS preserve normal Express behavior, including `Allow: POST`. CORS policy was not changed.

An RSA signature over an exact whitespace-preserving UTF-8 callback passes verification in the actual Vercel Node bridge, then its deliberately invalid purchase ID receives `INVALID_WEBHOOK` (400) **before any database/provider operation**. Modified bytes and forged signatures receive `INVALID_SIGNATURE` (401). Raw-body middleware ordering is unchanged. The separate CHIP suite covers valid fulfillment using mocks only.

## Runtime and remaining release checks

- The 3.69 MB packaged application is comfortably below Vercel's standard [250 MB uncompressed limit](https://vercel.com/docs/functions/limitations). No headless browser/PDF engine or private environment files are added to public static output.
- One fresh-process local import measured approximately **328 ms** (baseline approximately 379 ms). These are single local observations, not a cloud benchmark or a promise about emergency response time.
- Memory, region, duration and Fluid Compute settings were not changed or fetched from the real project. Actual project defaults and cold-start/network latency remain **NOT VERIFIED**. Application request-body limits and provider timeouts are unchanged.
- Cloud Preview routing/logs, configured Supabase permissions, authenticated real admin workflows and live provider callbacks remain **NOT VERIFIED**. Database-backed draft creation cannot be certified by the old failing mock test.
- Before production: obtain explicit approval for a Preview, confirm one function on Node 24, smoke configuration and approved read-only admin/emergency URLs, inspect startup logs and then obtain separate production approval. Do not send payments, scans, email/SMS or customer writes during smoke testing.

## Changed files and rollback

1. `vercel.json` — function allowlist and artifact-accurate rewrite destinations.
2. `scripts/test_vercel_function_packaging.cjs` — actual-output and Vercel-bridge regression coverage.
3. `docs/releases/VERCEL_FUNCTION_CONSOLIDATION.md` — this handoff.
4. `docs/releases/VERCEL_API_ENDPOINTS.json` — complete preserved runtime method/path inventory.

The endpoint inventory includes 112 API registrations and the two existing root application registrations. `/health` remains a standalone-server registration; this change does not add a new root health rewrite on Vercel. `/api/health` is available through the consolidated function.

Rollback only this configuration/test/documentation change via normal reviewed Git operations. No database rollback is needed. Reverting to the old automatic discovery would restore the 14-function limit problem; do not redeploy that configuration as a recovery strategy without addressing the function count.
