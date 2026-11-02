# Document and financial lifecycle implementation plan

**Goal:** Repair the existing Document Centre with persistent identity, explicit ownership, atomic lifecycle and evidence-backed receipts.

**Architecture:** Keep corporate_document_snapshots append-only and reuse the current builders, letterhead and PDF export. Add a current-document registry, transactional command RPC, append-only events and reconciled payments. No production database access or deployment.

**Tech stack:** Existing React/Express/TypeScript, PostgreSQL, isolated PGlite and browser tests.

- [x] Trace existing API/UI/schema; preserve current document files in tmp/document-remediation-20261031/document-input-checkpoint.zip.
- [x] Add reviewed SQL with row locks, revision checks, retry keys, reference uniqueness, server-only permissions and retained organization history.
- [x] Replace competing snapshot-only mutation handlers with one command service; retain legacy retrieval with explicit reconciliation warnings.
- [x] Repair organization association, server-side lists/counters, revisions, history, invoice conversion and payment receipts in the existing UI.
- [x] Extend the existing renderer and controls to four signature modes across applicable families; require founder authorization for issuer assets.
- [x] Verify available local SQL/HTTP/browser/PDF gates with synthetic data. Independent PostgreSQL sessions and live catalog compatibility remain explicitly BLOCKED/NOT VERIFIED.
- [x] Record exact verification limits, migration handoff, family matrix and GO/NO-GO decision.

## Root causes verified before edits

api/corporateDocuments.ts selects only 100 rows then filters organizations in memory; JSON fallback fields were not selected. AdminDocumentCentre silently ignores list errors and counts versions rather than business documents. Generic documents lack organization linkage. Finalization/acceptance/payment append snapshots without a locked head, accept old revisions and cannot enforce concurrent transitions. The payment form posts snake_case keys while the API reads camelCase, defaults missing amount/date, marks any document fully paid and best-effort updates unrelated organization quotations. Signature assets are admin-writable and quotation-only rendering can fall back to current settings. The original snapshot CHECK allows drafts only and excludes receipts; the pending acceptance migration does not repair that constraint or introduce an authoritative current-state transaction.
