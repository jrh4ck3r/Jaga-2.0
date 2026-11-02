# Document Centre remediation — 31 October 2026

**Production decision: NO-GO pending database installation, catalog verification and independent-session concurrency acceptance.** The core document/payment/receipt journey is implemented locally using the existing renderer and templates. No production database, customer payment, deployment, push or merge was performed.

## Root causes verified in source and isolated execution

1. Organization links existed only inside some document JSON shapes; overview/generic documents could omit them entirely. Lists selected only 100 snapshots, then filtered organizations in memory. Selected JSON fields did not include several fields used by their fallback mapping.
2. Dashboard values came from the fetched snapshot page, double-counting revisions/events and silently leaving zero after API errors. Company cards also counted only documents in that page.
3. Finalization/acceptance/payment handlers independently appended snapshots without locking a current business-document record. Acceptance history was resolved by reference and unspecified row ordering. Concurrent transitions and payment retries had no authoritative current-state guard.
4. The payment form submitted snake_case fields while the handler read camelCase, defaulted missing amounts/dates, marked arbitrary documents fully paid, and best-effort updated unrelated organization quotations. There was no properly linked partial-payment receipt record.
5. Only quotations consistently used selectable signature modes. Any normal admin could upload an official asset; draft-supplied approval/identity and current global signature settings were trusted. Version-specific authorization was incomplete.
6. The repository base snapshot constraint allowed drafts only and excluded receipts. The pending quotation migration did not correct that constraint or supply an atomic current-state engine.
7. PostgreSQL JSONB reordered object keys: the legacy legal issuer used serialization-order equality and rejected unchanged reviewed wording. This was reproduced using actual PostgreSQL JSONB and fixed with structural comparison.
8. The organization billing API returns `organization/workers/stickers`; the creator expected `overview`. The UI now accepts the actual existing contract. Live counts remain estimates for review; confirmed invoice cutoff evidence is explicit.
9. The existing financial renderer contained a hardcoded bank/account and unsupported SST-exemption statement. These were removed; genuine supplied terms and historical frozen HTML are retained. Payment dates now render as dates rather than long driver-specific Date strings.

## Ownership, persistence and counts

`corporate_documents` is one stable business identity with a unique reference, current immutable snapshot pointer, revision, creator/timestamps, optional source document and exactly one existing organization/customer ID. Every creator family supplies the selected owner. No organization/customer is created or activated by saving paperwork.

Company rename/archive does not change historical recipients or ID linkage. Cross-company reassignment and reference changes during revision are rejected. Saved content/branding remain immutable; edits append a new mapped version. Invoice conversion retains quotation rows/totals and explicit source references. Paid invoices reject direct revision.

Lists, search, filters and counts run server-side before pagination (50/page); version/event/payment detail is paginated separately (100/page). Counts measure business heads, not snapshots or audit events. Global/organization scope is labeled; counts reflect current filters. Unavailable data shows an error and unavailable counters, not a confirmed zero. Company cards open persisted ID-filtered records rather than displaying page-local false counts. Stale list/company responses cannot overwrite a newer selection.

Unmanaged legacy snapshots remain readable and appear in a separate read-only reconciliation inventory. Explicit-ID candidates require source-chain review. Nothing is attached by name, no ambiguous history is backfilled, and PDF export alone creates no record.

## Lifecycle and financial journey

| Operation | Allowed policy |
|---|---|
| Create / revise | Draft snapshot; explicit owner; reference unique; previous snapshots retained. Settled invoices, receipts, accepted, voided and superseded records cannot be silently revised. |
| Review / finalize | draft → review; draft/review → issued. Finalization cannot alter saved content or signature mode. Issuance does not imply recipient execution or legal approval. |
| Send | issued → sent; manual recording, no email dispatch. |
| Quotation response | sent → accepted/rejected/expired. Acceptance requires supported method and evidence reference; rejection requires a reason; expiry requires elapsed Malaysia-date validity. Terminal response cannot be overwritten. |
| Void / supersede | Reason required, no paid invoice rewrite, no invalidation of live dependent documents. Receipt void retains payment and original PDF. |
| Invoice conversion | Accepted quotation only; matching owner and unchanged financial basis; one invoice per source quotation. Standalone invoices are supported separately. Recorded workforce cycles also have a duplicate-cycle guard. |
| Manual payment | Issued invoice only; positive exact integer-sen amount within remaining balance, explicit reconciliation, method/reference/date. Customer assertions are not authoritative. No CHIP/order/subscription activation occurs. |
| Receipt | Existing reconciled payment only; amount, invoice, owner, source quotation and remaining-at-payment balance retained. Partial receipts do not say paid in full. One original receipt per payment. |
| Replacement receipt | Prior receipt must be explicitly voided with reason; replacement references the same payment and cannot fork into duplicate replacements. |

The command RPC locks the document head and uses expected revisions, request-key transaction locks and append-only events in the same transaction. Invoice conversion locks its source. Failed evidence insertion rolls back the financial/document changes. All protected routes retain `/api/admin/...` and the existing authenticated admin middleware.

Amounts are validated in integer sen; malformed amounts, inconsistent line totals, unsupported paid drafts and mismatched ownership are rejected. Financial changes require retained adjustment provenance. Accepted quotation is not payment. Manual reconciliation is labeled separately from gateway verification. Receipts do not transfer money or grant entitlements.

## Template / signature coverage

Common required draft data: existing owner ID, reference, document date, version and bounded factual/content fields. Optional details remain blank or visibly pending; dates, consent, signatures, bank accounts and registration facts are not invented. All families retain the existing A4 letterhead/PDF actions and append-only versioning.

| Existing family | Specific factual basis | Optional / pending fields | Payment / acceptance | Signature modes |
|---|---|---|---|---|
| Commercial quotation | Recipient, item quantities/rates, totals, validity, commercial terms | Confirmed commencement/site | Quotation acceptance; not settlement | A/B/C/D |
| Monthly workforce invoice | Reviewed cycle, actual cutoff timestamp and confirmed billing snapshot | Additional supported charges with reason | Manual settlement; no automatic offer acceptance | A/B/C/D |
| B2B service overview | Recipient and reusable service scope | Worksite/support details | Neither | A/B/C/D |
| B2B service agreement | Existing prewritten legal variables and contracting parties | Unconfirmed contractual facts remain identified | Separate commercial evidence | A/B/C/D |
| Mutual NDA | Parties, confidentiality purpose and existing clauses | Execution date/signatures | No payment; acknowledgement | A/B/C/D |
| DPA | Parties, processing schedules and privacy contacts | Unconfirmed processing facts | No payment; acknowledgement | A/B/C/D |
| Worker privacy notice EN | Organization/privacy contact, notice version | Individual identity not needed for blank notice | No automatic consent | A/B/C/D |
| Worker privacy notice BM | Same basis with existing BM legal text | Same | No automatic consent | A/B/C/D |
| Worker information form | Organization and blank collection fields | Worker facts entered only when actually supplied | No settlement or automatic consent | A/B/C/D |
| Worker consent form | Existing consent/disclosure clauses and explicit individual choices | Worker signature/date remain blank | No automatic consent | A/B/C/D |
| Emergency QR disclosure | Existing disclosure categories and acknowledgements | Actual individual facts/signature | No automatic public disclosure | A/B/C/D |
| Company authorization letter | Organization, authorized representative and scope | Actual execution date | No settlement; acknowledgement | A/B/C/D |
| Handover certificate | Organization, actual delivery/count details | Delivery/signature facts remain pending | Acknowledgement, not a commercial offer | A/B/C/D |
| Derived official receipt | Reconciled payment, invoice, payer/payee, method/date/amount/balance | Optional recipient acknowledgement | Payment evidence; never quotation acceptance | A/B/C/D |

A = no signature (default); B = authorized issuer; C = recipient; D = both. The same renderer handles all modes. No-signature notices do not substitute for consent/execution. Non-quotation recipients acknowledge the document purpose rather than automatically accepting a commercial offer. Individual worker signature fields do not inherit the organization's representative name.

Issuer assets require both the existing configured founder identity and an owner-approved database signatory binding. Each finalization explicitly approves that version; old approval checkboxes are not reused. Private raw assets are not returned by corporate-settings APIs. A finalized version embeds its approved asset; draft previews cannot stamp it. Existing frozen HTML is not regenerated after branding changes. Signature modes govern corporate issuer/recipient blocks; substantive worker-consent and evidence fields in the retained clauses remain intact.

## Files changed in this task

Existing files: `api/corporateDocuments.ts`, `api/legalDocuments.ts`, `shared/corporateDocuments.ts`, `src/components/AdminDocumentCentre.tsx`, `src/lib/corporateLetterhead.ts`, `scripts/test_corporate_documents.cjs`, `scripts/test_legal_templates.cjs`, `scripts/test_workforce_documents.cjs`.

New implementation/test files: `api/documentLifecycle.ts`, `shared/documentLabels.ts`, `src/components/DocumentRecordDetails.tsx`, `migrations/20261031_document_registry.sql`, `scripts/document_database_fixture.cjs`, `scripts/test_document_lifecycle.cjs`, `scripts/test_document_lifecycle_browser.cjs`.

New documentation: this report, `docs/database/JAGA_DOCUMENT_REGISTRY_HANDOFF.md`, `docs/database/JAGA_DOCUMENT_REGISTRY_READONLY.sql`, `docs/superpowers/plans/2026-10-31-document-remediation.md`.

Other existing dirty files, private documents, prior SQL proposals and mobile work remain outside this task's edits. No staging or commit was performed. Original document files were retained in a verified 13-file hierarchical checkpoint under `tmp/document-remediation-20261031/document-input-checkpoint-hierarchical.zip`, with SHA256 manifest. The earlier complete working-tree checkpoint remains intact.

## Database handoff and architecture

The new installer and review prerequisites are documented in `docs/database/JAGA_DOCUMENT_REGISTRY_HANDOFF.md`; the read-only catalog/reconciliation script is separate. Registry, mappings, events, manual payments, receipts/replacements and protected signatory/asset tables are new. Snapshot immutability stays enabled. The proposed SQL adds no client RLS policy granting document access; protected RPCs are service-only, with explicit actor checks and fixed search paths. Installation aborts on unknown snapshot constraints for review.

Organization/customer deletion uses RESTRICT to retain financial/legal evidence; archive remains supported. The existing Master deletion path must be accepted against these new dependencies before release. Do not drop retention FKs or restore unsafe deletion fallbacks.

Future CRM reuse: the HTTP adapter authenticates existing admins, the command RPC owns transactions/financial state, shared builders own clauses/calculations, and the existing pure letterhead renderer owns presentation. React does not own payment or lifecycle authority. A future multi-business CRM can reuse those interfaces; a separate issuer/tenant model and authorization review would be required before replacing today's global corporate singleton. No new dashboard, CRM, PDF engine or organization database was built.

## Verification and remaining gates

Actual final command results and generated artifacts are retained in `tmp/document-remediation-20261031/`. Tests use synthetic organizations and payments, actual local HTTP handlers, actual PostgreSQL execution and Chrome. Supabase authentication is substituted with a synthetic identity fixture; that is not deployed Auth verification.

| Executed gate | Actual result |
|---|---|
| `npm run lint` (TypeScript) | PASS |
| `npm run build` (Node 24.19.0) | PASS; existing large-chunk warning remains |
| `node scripts/test_audit_regressions.cjs` | PASS: 18 safe regression suites, including emergency privacy, B2C/B2B separation, CHIP test safeguards, admin isolation, documents and native ESM startup |
| `node scripts/test_document_lifecycle.cjs` | PASS: 77 actual HTTP/embedded-PostgreSQL checks, including install/rerun, unknown-constraint abort and retained evidence |
| `node scripts/test_document_lifecycle_browser.cjs` | PASS: 15 browser gates; 56 family/mode renderings using actual existing builders; 75-row/long-text stress PDF |
| `node scripts/test_s1_browser.cjs` | PASS: 22 synthetic emergency/privacy/account browser checks |
| `node scripts/test_corporate_documents.cjs` (final renderer rerun) | PASS: 50 checks |
| Existing legal/workforce/document-centre suites (within safe runner) | PASS: 78 / 29 / 65 checks respectively |
| `git diff --check` | PASS; unrelated existing line-ending notices only |
| Independent PostgreSQL-session contention / isolated Supabase acceptance | BLOCKED: no approved external isolated database or synthetic Supabase credentials available |
| Deployed production RLS/RPC/ownership and real Auth | NOT VERIFIED; no live access performed |

The two logged synthetic 503 responses in the browser run are deliberate failure-injection checks; both recovery gates pass. Earlier test failures exposed JSONB serialization ordering, SQL operator precedence, a test assuming a race winner, and the fixture's RESTRICT error-code expectation; these were corrected and the final gates above passed. No authorization or immutability guard was weakened.

Artifacts (all synthetic, in the existing project directory):

- `tmp/document-remediation-20261031/browser/saved-documents.png` and `mobile-bm.png`.
- `tmp/document-remediation-20261031/browser/SYNTHETIC_PARTIAL_RECEIPT.pdf` and `SYNTHETIC_FINAL_RECEIPT.pdf`: actual downloads through the application PDF exporter; partial RM20.00, remaining RM33.94, final settlement RM53.94.
- `tmp/document-remediation-20261031/browser/commercial-quotation.pdf`, `jaga-b2b-service.pdf`, and the other existing-family previews: generated using the actual shared builders and letterhead, not another PDF engine.
- `tmp/document-remediation-20261031/browser/SYNTHETIC_LONG_INVOICE.pdf`: 75 financial rows plus long text, 13 A4 pages in visual review; synthetic Unicode names render in the recipient block.
- 17 sample PDFs total; main receipt confirmed A4 (595.28 × 841.89 pt), one page. Receipt and long-invoice pages were rendered with Poppler for visual inspection; signature fit, image loading and overflow were checked in Chrome.
- `tmp/document-remediation-20261031/isolated-function-catalog.json`, `api-results.json`, browser `results.json`, `full-regression.log`, `lint.log`, `build.log`, `browser-run.log` and `emergency-browser.log` retain verification evidence.

**Locally / isolated verified:** migration installation/rerun, ownership, immutable JSONB versions, admin denials, actor/signature checks, transactional rollback, retry/stale-revision handling, quotation-to-invoice-to-partial/final-receipt journey, duplicate billing-cycle/source guards, 1,500+ record pagination, archive/rename retention, browser refresh/fresh context, mobile/BM, failure recovery and A4 signature pagination.

**Production verified: none in this task.** No real catalog, customer row, founder asset or applied function was queried or changed.

Remaining gates/limitations:

- Reviewed installation on isolated Supabase with approved deployed-equivalent catalog, then independently connected PostgreSQL contention tests. PGlite serializes requests; its passing race checks do not prove multi-session row-lock behavior.
- Real Supabase Auth/RLS/function-owner/grant compatibility and protected founder provisioning. Actual organization/customer deletion compatibility remains a deployment gate; historical financial records must be archived/retained.
- Paid-invoice credit notes and actual refund/reversal workflows are intentionally unavailable, not simulated. They require an approved accounting policy and evidence-backed adjustment path. Receipt void/replacement does not reverse money.
- Existing legacy documents require reviewed reconciliation before managed lifecycle actions. No live backfill has been performed. References/cutoff records prevent known duplicate sources/cycles; documents do not infer physical-sticker billing ownership from counts or rewrite the existing sticker inventory ledger.
- The older untracked quotation/signature prototype test expects ordinary-admin asset uploads and raw-asset responses. Those expectations conflict with the required founder-only boundary; it is preserved but not used as a release gate. New isolated tests cover the corrected boundary. No old tests or advanced legal-library controls were deleted.
- No actual gateway settlement, printing, mobile-app release or production emergency scan was performed. Existing emergency/security regression results do not constitute a production smoke test.

**NO-GO for production deployment now.** The local implementation is reviewable; database prerequisites and the above acceptance gates must be completed before a production readiness claim.
