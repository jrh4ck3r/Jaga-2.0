# B2B corporate letterhead implementation

15 October 2026. Branch: `codex/b2b-corporate-letterhead`. Release base: `cc3c26d`.

## Implemented

- One shared A4 corporate renderer for company agreements, NDA, DPA/PDPA documents, letters, worker forms, consent notices, quotations, invoices and handover certificates.
- Existing official `public/logo.png` embedded into the PDF print view. No replacement branding. Raster uploads preserve aspect ratio; external URLs and executable SVG content are not accepted.
- White pages, charcoal type, Jaga red rules, repeated header/footer, document references, EN/BM titles, numbered clauses, writing areas, explicit unchecked consent, financial tables with repeated headings, intact signature/witness blocks and Page X of Y.
- B2B administrator Document Centre tab with corporate settings, editable draft content, previews, draft PDF printing and immutable draft history. Handover includes QR/sticker counts and acknowledgement space.
- Existing quotation print modal now uses this renderer. Its hardcoded corporate details and bank account placeholder were removed. Quotation status is separate from payment status. No manual paid document generation is allowed.
- Server verifies bearer token and database admin flag for every new API. Settings and snapshot writes report errors without clearing draft input or reporting success.
- Saved snapshots include embedded branding, document data and frozen rendered HTML. Changing settings or the renderer does not rewrite old saved snapshots. The server always takes branding from persisted settings.

## Files

Shared model: `shared/corporateDocuments.ts`.

Renderer and UI: `src/lib/corporateLetterhead.ts`, `src/components/CorporateDocumentPreview.tsx`, `src/components/CorporateQuotationPreview.tsx`, `src/components/AdminDocumentCentre.tsx`, `src/components/AdminOrganizationsView.tsx`.

Admin API: `api/corporateDocuments.ts`, `api/index.ts`. The larger bounded JSON parser applies only to the new document endpoints.

Database: `migrations/20261015_corporate_document_centre.sql` (prepared, **NOT EXECUTED**). Two new tables have RLS and no anonymous/authenticated grants or policies. Only service-role settings SELECT/INSERT/UPDATE and snapshot SELECT/INSERT are granted; a trigger also prevents snapshot UPDATE/DELETE. No existing table or function is changed.

Tests: `scripts/test_corporate_documents.cjs`, `scripts/test_corporate_documents_browser.cjs`. Existing sticker-separation test now normalizes Windows CRLF before checking its print CSS. `.gitignore` excludes temporary PDF QA files.

## Verification

| Check | Result |
|---|---|
| `npm run lint` | PASS |
| `npm run build` | PASS; existing large-chunk warning |
| `node scripts/test_corporate_documents.cjs` | PASS, 40 checks, in-memory API only |
| `node scripts/test_s1_security.cjs` | PASS, 48 checks |
| `node scripts/test_b2c_b2b_separation.cjs` | PASS, 6 groups |
| Corporate Chrome/browser PDF suite | PASS, 16 checks; all external requests blocked |
| Nine PDF files / 33 pages | PASS: A4 dimensions, embedded logo, Chinese/Tamil name extraction; all pages rendered and visually reviewed |
| Sticker geometry | PASS: B2B print handler matches release base; B2C sticker files unchanged |
| `git diff --check` | PASS |
| Applied database RLS/grants, isolated migration execution | NOT VERIFIED; no database connected |
| Other browsers, physical A4 print and signed-document archival | NOT VERIFIED |

Run browser QA after build with:

```
node scripts/test_corporate_documents_browser.cjs <path-to-playwright>
```

The suite uses installed Chrome, a loopback server, synthetic Supabase/auth fixtures and intercepted outbound traffic. It generates the nine `output/pdf/JAGA_SAMPLE_*.pdf` design-review samples using the application renderer, not a separate sample-only template. No customer records, real payments, email or SMS are used.

## Founder review and enablement

Review the representative agreement, BM worker form and quotation PDFs before accepting the visual design. All samples prominently identify synthetic details and draft status. They are not issued legal documents.

The founder supplied verified business details on 15 October 2026. `shared/jagaCorporateDefaults.ts` now prepares that profile, including SSM, registered address, business email/phone, proprietor, designation, commencement/registration dates and renewable expiry. An administrator saves it through the existing corporate settings API; preparing defaults does not imply a deployed database write. Previously saved settings are not silently overwritten: use the founder-verified profile button and Save corporate settings. The official logo remains `public/logo.png`.

### Verified company configuration follow-up

- Legal structure: Sole Proprietorship / Pemilikan Tunggal. Agreements, NDA and DPA identify THARSHANN RAO A/L NAGESRAW carrying on business as JAGA TECHNOLOGIES. Every new document uses the saved corporate identity and default Founder & Proprietor signature designation.
- Contact email, telephone and website have explicit PDF-publication approval. Changing a contact in the admin form clears approval; unapproved contacts are omitted by the shared renderer. The founder-provided business contacts are approved in the prepared default profile.
- Date fields are validated and registration expiry remains administrator-editable for renewals. Settings and new snapshots whitelist permitted business fields. No MyKad, date of birth or Form A import fields are stored or printed.
- Existing immutable snapshots and frozen HTML are preserved. No database migration or permission changes were needed for these added JSON settings fields; the original Document Centre storage migration is still unexecuted.
- Follow-up verification: lint/build PASS; corporate API checks 48 PASS; isolated Chrome checks 18 PASS; existing S1 security checks 48 PASS; sticker-separation checks 6 groups PASS; diff check PASS. The build retains its existing large-chunk warning.
- `output/pdf/JAGA_VERIFIED_COMPANY_SAMPLE_AGREEMENT.pdf` is a one-page A4 design-review sample with actual approved business details and a synthetic counterparty. Actual PDF rendering and visual review passed: embedded official logo, correct SSM/address/proprietor/designation/expiry, aligned signatures, approved contacts and no overlap. No live agreement was issued.
- Production corporate settings persistence and isolated database migration verification remain NOT VERIFIED. Save the prepared profile through the admin settings system after the approved storage is enabled. No production data was accessed or modified.

PDF export uses the browser Print / Save as PDF dialog. Choose A4, portrait, 100% scale and disable browser-generated headers/footers. The renderer supplies its own repeated letterhead and page count. Chromium PDF rendering embeds the fonts used, including Unicode fallback fonts. Unsupported fonts/images or overflowing letterhead details disable print rather than silently clipping.

Apply the proposed migration only in an approved isolated Supabase project first. Verify unauthorized denial, admin settings save, snapshot creation, client grant denial, service-role access, and snapshot mutation rejection. Obtain separate founder approval before any production migration/deployment. Until the tables exist, storage reports unavailable; an unsaved synthetic/draft preview remains possible.

Official issuance and signing are disabled. Approved legal wording, financial-source integration for paid invoices, and retention/signing policy are required before enabling those workflows. This change supplies the shared design system and immutable draft foundation without issuing documents or inventing legal terms.

## Rollback

Restore application files from the release base and remove access to the new tab/API. Preserve any stored snapshots. Before records exist, the two new tables and `reject_corporate_snapshot_mutation()` may be removed in a separately approved database rollback. After records exist, retain them; do not delete document history. No commit, push, production migration, deployment or live document issuance was performed.
