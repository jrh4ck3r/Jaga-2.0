# Reusable localhost document maker

Release base: `3e78b09c0579e6b6ba6f3c09d7fa455707b663c2`, freshly fetched main,
which merges the backend recovery commit. This identifies the merged source base;
it is not independent verification of the currently serving production deployment.

## Exact feature commit

The ten audited Group A files:

```
package.json
package-lock.json
server.ts
src/localDocumentMain.tsx
src/components/SimpleDocumentMaker.tsx
src/lib/corporatePdfExport.ts
src/components/CorporateDocumentPreview.tsx
shared/localDocumentFields.ts
scripts/localDocuments.ts
scripts/test_local_document_boundary.cjs
```

Four supporting files:

```
.gitignore
scripts/test_simple_document_maker.cjs
docs/releases/SIMPLE_DOCUMENT_MAKER.md
tsconfig.json
```

## Dependency boundary

The original local entry imported AdminDocumentCentre, then the uncommitted legal
and workforce screens and customer-specific presets. It now mounts the existing
SimpleDocumentMaker directly. No Group C application changes are needed for this
focused local interface; their original implementations remain available locally.
Only Group C's .gitignore change is included, to protect customer/private output.
The TypeScript configuration excludes generated/private/build directories, so
temporary test fixtures and recoverable backups do not enter application typechecks.
Imported application modules remain checked even when referenced from excluded paths.

The local UI uses CorporateDocumentPreview, the existing corporate letterhead,
corporate document types, verified Jaga corporate defaults, React and base CSS.
The file adapter uses Express, Node built-ins and the factual field whitelist.
The reusable PDF export helper uses html2canvas and jsPDF; both are declared and
locked in the package files. No customer onboarding constants enter these modules.
Base legal/workforce modules remain unchanged in this commit.

## Local use and private inputs

```
npm run dev -- --local-documents --document-package <private-folder-name> --playwright-module <installed-playwright-path> --port 3105
```

Use a nonproduction local process. The server binds 127.0.0.1 and selects a package
under documents/b2b/. When exactly one valid private package exists, the package
flag is optional. With multiple packages an explicit selection is required. The
browser cannot choose arbitrary filesystem paths or executable modules. Packages
and their existing generator scripts remain local and ignored; a clean checkout
requires an operator-supplied private package and Playwright before this mode works.
No customer package is created, copied into Git or generated automatically.

The existing package format is preserved: source/package_manifest.json,
generated_documents.json, commercial_terms.json, pending_fields.json,
generate_package.cjs, and one identity JSON with business_name and
registration_number. Its filename is discovered, without a customer-name constant.
Only existing whitelisted factual edits reach maker_values.json. The fixed private
generator retains responsibility for its own document contents and PDF generation.

Flow: selected company → document → factual edits → Preview → Download PDF.
Commercial information comes from private package inputs, not app defaults.
The token-protected /api/local-documents/package route is generic; selected-package
URLs remain compatible. Restart the localhost process to load the updated adapter;
the existing customer server was deliberately not restarted during preparation.

## Safety and preservation

Before branching, all 54 original changes (nine modified, 45 untracked) plus 121
relevant ignored private files were copied into an owner-only private recovery
folder. The manifest records SHA-256 and original status; binary patches and a
base-commit ZIP are retained. All 175 copied-file hashes were reverified, and all
164 original files outside the eleven intended existing-file edits stayed unchanged.
The backup location is reported privately in the task handoff and is Git-ignored.

Production/Preview/implicit modes cannot register the file adapter. Requests require
loopback socket and Host, same-origin access, a per-process capability token, fixed
package selection, canonical directories and manifest-bound file paths. The local
server mounts a separate Express app; the Vercel API import graph excludes the
filesystem adapter. Issued/signed/executed material and changed retained PDF hashes
block generation. Failure responses never claim successful generation; permitted
factual input remains available for retry.

Private packages, identities, customer scripts, generated PDFs/screenshots,
environment files, backups, customer presets, all other Group C edits, prototypes,
plans and the unapplied lifecycle migration are excluded. Ignore rules do not remove
files or untrack any pre-existing committed sample PDFs. Do not stage the dirty
working directory wholesale.

## Executed validation

From an isolated main archive plus exactly the proposed source file set, Node 24.19.0:

- npm run lint: PASS.
- npm run build: PASS; existing nonblocking large-chunk warning.
- test_local_document_boundary.cjs: 13 boundary checks plus UI/API import isolation PASS.
- test_simple_document_maker.cjs: 24 synthetic checks PASS, including mobile browser,
  real PDFs rendered by the existing letterhead, byte-identical agreement/quotation
  downloads, fresh-context file persistence, origin/token/Host/package denial,
  issued-material protection and generation-failure feedback. The actual localhost
  server also denies Vite reads of package, temporary/backup and generated-output
  fixtures and keeps production API routes unmounted.
- test_serverless_esm_startup.cjs: ten-module native ESM graph and route checks PASS.
- test_s1_security.cjs: 48 PASS.
- test_corporate_documents.cjs: 48 PASS.
- test_legal_templates.cjs: 78 PASS.
- test_workforce_documents.cjs: 28 PASS.
- test_b2c_b2b_separation.cjs: six groups PASS.

The browser fixture uses its own temporary synthetic package and test-only generator
invocation marker. It does not invoke any customer generator. No customer PDFs,
identity/source files, issued documents, Supabase records or credentials are changed.
No external browser requests occur. Installed npm dependencies were reused;
fresh npm ci, hosted deployment and production database compatibility are NOT VERIFIED.

Before committing, require the exact staged allowlist, staged whitespace check,
sensitive-content inspection, and equality between the staged tree and tested source
snapshot. Keep the feature branch without a main upstream to prevent an accidental
push to main. This task authorizes the local commit only, never a push or deployment.

Rollback is a revert of this source commit; there is no database migration. Keep
private package data and the verified recovery backup intact. A revert cannot undo
future operator-approved document changes, which must be managed from retained
package snapshots and backups.
