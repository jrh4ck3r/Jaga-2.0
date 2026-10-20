# JAGA 2.0 — MASTER TECHNICAL & OPERATIONAL SPECIFICATION

**Document Version:** 2.0.0  
**Effective Date:** 21 October 2026  
**Status:** Production Operational Reference  
**System Repository:** `jrh4ck3r/Jaga-2.0`  
**Production URL:** https://www.jagamy.com  
**Primary Market:** Malaysia (MYR)  
**Operating Entity:** JAGA TECHNOLOGIES (Sole Proprietorship, SSM: `202603261151 (JM1050899-T)`)

---

## 1. Project Overview

JAGA 2.0 is an enterprise emergency identity, personal medical QR, and workforce safety compliance platform designed specifically for the Malaysian market.

The platform solves a critical operational challenge: bridging the vital minutes between a sudden medical incident, workplace accident, or road trauma, and the arrival of professional emergency medical services (999 / ambulance). It achieves this by providing instant, authenticated, and secure access to voluntary emergency medical particulars and next-of-kin contacts through scannable physical QR codes attached to helmets, safety vests, motorbikes, or wallet cards.

### Core Product Divisions
1. **JAGA Personal (B2C)**: Direct-to-consumer emergency safety platform offering personal emergency QR stickers, voluntary medical profile hosting, next-of-kin contact linking, physical sticker purchasing (RM5.00/unit), and personal monthly subscriptions (RM3.99/month).
2. **JAGA Workforce (B2B)**: Enterprise safety solution enabling Malaysian employers, main contractors, and industrial operators to manage worker emergency profiles across worksites, ensure statutory Personal Data Protection Act 2010 (Act 709) compliance, automate worker field collections, verify identities, issue bulk QR sheets, and execute commercial legal frameworks.

JAGA is an operational, production-critical system handling sensitive personal and medical data. Rescuer emergency access, data isolation, and statutory privacy take strict precedence over cosmetic improvements. JAGA does not replace 999 or statutory emergency services.

---

## 2. System Architecture

JAGA 2.0 uses a hybrid architecture built for high availability, zero rescuer friction, and strict security isolation.

```
                          [ Client Browsers & Rescuer Smartphones ]
                                             │
                       ┌─────────────────────┴─────────────────────┐
                       ▼                                           ▼
             [ Vercel Edge CDN ]                         [ Public QR Scans ]
         (React 19 SPA + Static)                       (https://jagamy.com/s/:pin)
                       │                                           │
                       ├─────────────────────┬─────────────────────┤
                       │                     │                     │
                       ▼                     ▼                     ▼
             [ Express API Server ]   [ Supabase Auth ]   [ CHIP Collect API ]
             (/api/* Serverless / Node)  (JWT Sessions)    (Hosted Checkout & Webhooks)
                       │                     │                     │
                       └─────────────────────┼─────────────────────┘
                                             ▼
                             [ Supabase PostgreSQL Database ]
                               (Tables, RLS, RPC Triggers)
                                             │
                                             ▼
                                  [ Resend Email API ]
                               (Supplementary Alert Emails)
```

### Architectural Tenets
1. **Public Emergency Access Resilience**: Rescuers scanning an emergency QR sticker (`/s/:pin`) never require an account, app installation, or authentication. Emergency data is delivered via cached serverless endpoints in sub-second response times. Rescuer access is completely decoupled from payment gateways, SMS delivery providers, or third-party uptime.
2. **Strict B2C vs B2B Segregation**: B2C personal sticker workflows and B2B corporate workforce logic are completely decoupled. B2C stickers contain zero corporate or employer references. B2B bulk QR sheets contain organization identifiers and worksite details.
3. **Server-Side Authorization Boundary**: All financial calculations, sticker activations, entitlement extensions, and document snapshots are validated server-side. No client-side request or redirect can grant subscription entitlements or mark orders paid.
4. **Immutable Audit & Snapshot Trail**: Legal contracts, quotations, tax invoices, and payment events persist as immutable snapshots. Changes in organization profiles or subscription rates do not alter previously issued documents.

---

## 3. Technology Stack

| Layer | Technologies | Version / Spec |
|---|---|---|
| **Frontend Framework** | React, TypeScript, Vite | React 19.0.1, TS 5.8.2, Vite 6.2.3 |
| **Styling & Design System** | Tailwind CSS, Lucide React, HugeIcons | Tailwind CSS 4.1.14, Lucide 0.546.0 |
| **Animation & 3D** | Motion, Three.js, Postprocessing | Motion 12.23, Three 0.186.0 |
| **Backend Runtime** | Express, Node.js (Vercel Serverless & Node) | Express 4.21.2, Node 24.x |
| **Database & Auth** | Supabase PostgreSQL, GoTrue Auth, RLS | `@supabase/supabase-js` 2.110.2 |
| **Payment Gateway** | CHIP Collect API | REST v1 (`gate.chip-in.asia`), RSA SHA-256 Webhooks |
| **Document Export** | jsPDF, html2canvas | jsPDF 4.2.1, html2canvas 1.4.1 |
| **QR Generation** | `qrcode` | qrcode 1.5.4 |
| **Email Delivery** | Resend API | Resend 6.21.0 |
| **Hosting & Deployment** | Vercel Serverless & Edge | SPA Rewrites, Edge Caching, Node Serverless |

---

## 4. Directory Structure

```
D:\Jaga 2.0\
├── api/                           # Backend API route controllers & services
│   ├── chipPayments.ts            # CHIP Collect checkout, status, webhook routes
│   ├── chipService.ts             # CHIP HTTP adapter, RSA signature verification
│   ├── corporateDocuments.ts      # Document Centre snapshot & settings endpoints
│   ├── index.ts                   # Core Express application entry & legacy router
│   ├── legalDocuments.ts          # Legal master templates & issuance endpoints
│   └── security.ts               # Admin auth middleware & token validation
├── docs/                          # Project technical documentation
│   ├── JAGA_MASTER_DOCUMENTATION.md # Single source of truth (this document)
│   └── CHIP_INTEGRATION.md        # Detailed CHIP gateway operational manual
├── migrations/                    # Database schema migrations
│   ├── 00_supabase_schema.sql     # Base database schema definition
│   ├── 20261015_corporate_document_centre.sql # Document Centre settings & snapshots
│   ├── 20261015_legal_document_lifecycle.sql  # Document status lifecycle check
│   ├── 20261020_chip_sticker_order_reconciliation.sql # CHIP payments & sticker orders
│   └── archive/                   # Historical applied schema migrations (v2 - v15)
├── public/                        # Public static assets & images
│   ├── logo.png                   # Official JAGA corporate logo
│   ├── robots.txt                 # Search engine crawling rules
│   └── _redirects                 # Hosting redirect rules
├── scripts/                       # Automated testing & operational verification
│   ├── require_isolated_test.cjs  # Test isolation guard (loopback required)
│   ├── run_all_security_tests.cjs # Security test runner
│   ├── test_admin_document_centre.cjs # 12 document families & formatting suite
│   ├── test_b2b_suite.cjs         # B2B workforce platform suite
│   ├── test_b2c_b2b_separation.cjs # B2C/B2B isolation & print hierarchy suite
│   ├── test_b2c_batch_print.cjs   # Batch print queue verification
│   ├── test_chip_payments.cjs     # CHIP subscriptions & webhook tests
│   ├── test_chip_sticker_shop.cjs # CHIP physical sticker orders & webhooks
│   ├── test_corporate_documents.cjs # Corporate settings & snapshot immutability
│   ├── test_legal_templates.cjs   # Canonical legal contracts & RBAC suite
│   ├── test_pre_launch_security.cjs # Pre-launch security baseline suite
│   └── test_workforce_documents.cjs # Financial math & cutoff snapshot suite
├── shared/                        # Isomorphic TypeScript models & pure builders
│   ├── corporateDocuments.ts      # Document types, settings & HTML renderer
│   ├── documentPresentation.ts    # Punctuation normalization (em dash removal)
│   ├── jagaCorporateDefaults.ts   # Founder-verified corporate business profile
│   ├── legalMasterContent.ts      # Canonical Malaysian legal clauses
│   ├── legalTemplates.ts          # Master contract definitions & variable bindings
│   ├── serviceOverviewDocument.ts # B2B Service Overview builder (EN/BM)
│   └── workforceDocuments.ts      # Quotation & Tax Invoice financial builders
├── src/                           # React frontend source
│   ├── App.tsx                    # Main router, navigation & consumer pages
│   ├── index.css                  # Global styles, glassmorphism & print CSS
│   ├── main.tsx                   # React 19 application mounting
│   ├── types.ts                   # Frontend interface definitions
│   ├── components/                # Modular React UI components
│   │   ├── AdminB2CPrintQueueView.tsx # B2C physical sticker print queue
│   │   ├── AdminDocumentCentre.tsx    # Unified 6-area Document Centre
│   │   ├── AdminOrganizationsView.tsx # B2B client management & worker roster
│   │   ├── AdminReviewQueueView.tsx   # Worker field collection review & approval
│   │   ├── AdminStickerLookupView.tsx # Physical sticker PIN auditing & lookup
│   │   ├── B2CStickerCard.tsx         # B2C sticker rendering component
│   │   ├── ChipPaymentStatus.tsx      # CHIP checkout redirection & return handler
│   │   ├── CorporateDocumentPreview.tsx # Live A4 document preview modal
│   │   ├── CorporateQuotationPreview.tsx # Legacy quotation preview
│   │   ├── FieldCollectPage.tsx       # Mobile field worker self-collection page
│   │   ├── PrivacyNotice.tsx          # Public PDPA 2010 statutory notice
│   │   ├── StickerQrModal.tsx         # Worker sticker QR generation modal
│   │   └── TermsOfService.tsx         # Customer terms of service
│   └── lib/                       # Frontend utility libraries
│       ├── corporateLetterhead.ts # A4 HTML letterhead & styling engine
│       ├── corporatePdfExport.ts  # jsPDF & html2canvas PDF exporter
│       ├── db.ts                  # Supabase client & authenticated API wrapper
│       └── translations.ts        # Bahasa Melayu & English translations
├── server.ts                      # Standalone Node/Express server bootstrap
├── test_b2b_suite.cjs             # Root B2B regression suite (preserved)
├── package.json                   # Dependencies, scripts & engine specifications
├── tsconfig.json                  # TypeScript compiler options
├── vercel.json                    # Vercel serverless routing & SPA rewrites
└── vite.config.ts                 # Vite bundler & Tailwind configuration
```

---

## 5. Environment Configuration

All environment variables must be configured in Vercel project settings (for cloud execution) and `.env` (for local development). **Never expose secret keys via `VITE_` prefixes.**

### Variable Specifications

| Variable Name | Environment | Description & Formatting Rules |
|---|---|---|
| `VITE_SUPABASE_URL` | Frontend & Server | Supabase project HTTPS endpoint (`https://<ref>.supabase.co`). |
| `VITE_SUPABASE_ANON_KEY` | Frontend & Server | Supabase public anonymous API key for owner client reads. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server Only | **Secret** service-role key for backend mutations, payments, and admin verification. |
| `CHIP_MODE` | Server Only | Gateway mode: `'test'` or `'live'`. Must match provider API key. |
| `CHIP_API_KEY` | Server Only | **Secret** Bearer API key obtained from CHIP portal (Developers → Keys). |
| `CHIP_BRAND_ID` | Server Only | Brand UUID from CHIP portal (Developers → Brands). |
| `CHIP_API_BASE_URL` | Server Only | Provider base URL. Defaults to `https://gate.chip-in.asia/api/v1/`. |
| `CHIP_WEBHOOK_PUBLIC_KEY` | Server Only | **Secret** Webhook RSA Public Key (PEM format). Parses multiline, single-line with literal `\n`, or raw headers. |
| `CHIP_WEBHOOK_VERIFY_SIGNATURE`| Server Only | Must be set to `'true'` in production to enforce RSA signature validation. |
| `RESEND_API_KEY` | Server Only | API key for Resend email service for transactional scan alerts. |
| `NODE_ENV` | Server Only | Environment flag: `'production'`, `'development'`, or `'test'`. |

### RSA PEM Parsing Rule
In cloud environments like Vercel, multiline PEM keys in environment variables often get compressed into single-line strings with escaped `\n` characters. The `chipService.ts` module canonicalizes keys automatically using:
```typescript
function normalizePublicKey(raw: string): string {
  const clean = raw.replace(/\\n/g, '\n').trim();
  if (clean.startsWith('-----BEGIN PUBLIC KEY-----')) return clean;
  return `-----BEGIN PUBLIC KEY-----\n${clean}\n-----END PUBLIC KEY-----`;
}
```

---

## 6. Frontend Architecture

The frontend is built with React 19 and TypeScript, styled with Tailwind CSS, and bundled with Vite.

### Core Architecture Highlights
- **State-Based Navigation**: Utilizes browser history (`popstate`) and URL path detection for clean routing without external router bloat.
- **Glassmorphism Design System**: Custom dark-mode theme utilizing curated HSL colors, subtle borders (`liquid-glass`), and backdrop filters.
- **Bilingual Interface**: Native Bahasa Melayu (`bm`) and English (`en`) support driven by [translations.ts](file:///D:/Jaga%202.0/src/lib/translations.ts).
- **Lazy Loading**: Heavy admin views (like `AdminOrganizationsView`, `Hyperspeed`, `jsPDF`) are code-split into dynamic chunks to maintain fast sub-second landing page initial loads.

---

## 7. Backend API Architecture

The Express server acts as the secure API bridge, hosted serverless on Vercel via `vercel.json` rewrites.

### Primary API Routes
- **Public Emergency**:
  - `GET /s/:pin` — Rescuer public emergency screen. No auth.
  - `POST /api/scan-logs` — Emergency scan logging with rate limiting.
- **CHIP Payments & Sticker Shop**:
  - `POST /api/payments/chip/checkout` — Authenticated purchase creation for subscriptions or sticker linking.
  - `POST /api/shop/checkout` — Physical sticker purchase checkout.
  - `POST /api/payments/chip/webhook` — Authoritative webhook callback with RSA SHA256 validation.
  - `GET /api/payments/chip/:id` — Owner payment status inquiry.
  - `GET /api/payments/chip/health` — Authenticated diagnostic endpoint.
- **Admin Document Centre**:
  - `GET /api/admin/document-settings` — Retrieve JAGA corporate letterhead settings.
  - `PUT /api/admin/document-settings` — Save JAGA corporate letterhead settings.
  - `GET /api/admin/documents` — Search and list historical document snapshots.
  - `POST /api/admin/documents` — Save immutable document snapshot.
- **B2B Organization Administration**:
  - `GET /api/admin/organizations` — List registered B2B clients.
  - `POST /api/admin/organizations` — Register new B2B client.
  - `POST /api/admin/field-collections/:id/approve` — Atomic worker onboarding approval.
- **Health & Diagnostics**:
  - `GET /api/health` — Platform status and version diagnostics.

---

## 8. Supabase Database Design

The PostgreSQL database contains 19 core tables secured by Row Level Security (RLS) and custom triggers.

### Core Tables
1. `users`: Account identities mapping to Supabase Auth (`id`, `email`, `role`, `is_admin`, `created_at`).
2. `profiles`: Emergency medical profiles (`id`, `user_id`, `full_name`, `blood_type`, `allergies`, `medical_conditions`, `medications`).
3. `emergency_contacts`: Nominated next-of-kin contacts (`id`, `profile_id`, `name`, `relationship`, `phone_number`, `priority`).
4. `scans`: Historical emergency scan events (`id`, `sticker_id`, `scanned_at`, `location_lat`, `location_lng`, `user_agent`).
5. `stickers`: Physical and digital QR sticker records (`id`, `pin`, `status`, `profile_id`, `organization_id`, `print_status`, `batch_id`).
6. `subscriptions`: B2C recurring subscription records (`id`, `user_id`, `status`, `current_period_end`, `plan_id`).
7. `orders`: Physical sticker purchase orders (`id`, `user_id`, `quantity`, `total_amount`, `shipping_address`, `status`).
8. `user_consents`: Explicit PDPA 2010 statutory consent records (`id`, `user_id`, `consent_type`, `ip_address`, `consented_at`).
9. `organizations`: B2B corporate customer records (`id`, `name`, `ssm_registration_number`, `billing_rate_per_worker`, `sticker_unit_price`).
10. `quotations`: B2B quotation commercial drafts (`id`, `organization_id`, `worker_count`, `monthly_rate`, `total_amount`, `status`).
11. `field_collections`: Worksite worker self-collection submissions pending review (`id`, `organization_id`, `worker_data`, `status`).
12. `sticker_lookup_audit`: Rate-limiting and audit log for sticker PIN lookups.
13. `admin_audit_log`: Security log of administrative mutations and approvals.
14. `user_security_audit`: Log of privilege escalations, password recoveries, and role changes.
15. `corporate_document_settings`: JAGA official corporate letterhead, SSM, and signatory details.
16. `corporate_document_snapshots`: Immutable historical snapshots of generated corporate and legal documents.
17. `retired_sticker_identifiers`: Blocklist of deactivated, replaced, or damaged sticker PINs.
18. `chip_payments`: Authoritative ledger of all CHIP Collect transactions and fulfillment status.
19. `chip_webhook_events`: Idempotent audit ledger of incoming CHIP webhook events.

---

## 9. Authentication and Authorization

- **Client Authentication**: Handled via Supabase GoTrue Auth with secure JWT tokens stored in localStorage.
- **Server Verification**: The backend verifies incoming Bearer tokens using `supabase.auth.getUser()`.
- **Admin Privilege Enforcement**: Admin privileges are checked strictly server-side against `users.is_admin`. Client headers claiming admin status are rejected.
- **Privilege Escalation Protection**: An internal PostgreSQL trigger prevents non-service roles from updating `is_admin` flags.

---

## 10. Emergency QR Scanning

- **Direct Route**: `https://jagamy.com/s/:pin`
- **Zero Barrier Access**: Any smartphone camera scanning the physical sticker can immediately access the emergency information screen.
- **Displayed Medical Data**: Blood group, critical allergies, medical conditions, and emergency notes.
- **One-Tap Emergency Calling**: Pre-configured telephone links to primary and secondary next-of-kin contacts.
- **Privacy Protections**: Rescuer screen displays only pre-authorized emergency response fields. Account emails, passwords, sticker PINs, and full MyKad numbers are never exposed.

---

## 11. B2C Subscription Functionality

- **Subscription Rate**: RM3.99 per month for digital emergency profile hosting and monitoring.
- **Payment Lifecycle**:
  1. User triggers checkout on frontend (`/api/payments/chip/checkout`).
  2. Server verifies profile eligibility and creates a pending record in `chip_payments`.
  3. User completes payment on CHIP's secure hosted page (FPX, Card, E-Wallet).
  4. CHIP webhook sends signed `purchase.paid` notification to `/api/payments/chip/webhook`.
  5. Server verifies RSA signature and executes an atomic fulfillment transaction: updating `chip_payments.status = 'paid'`, extending `subscriptions.current_period_end` by 30 days, and marking `subscriptions.status = 'active'`.

---

## 12. B2B Organization Management

- **Client Directory**: Manage client organizations, SSM numbers, sites, and billing rates.
- **Worksite Field Collections**: Workers on worksites scan a special onboarding QR code to submit identity and emergency particulars via `FieldCollectPage.tsx`.
- **Admin Review Queue**: Safety managers review submissions in `AdminReviewQueueView.tsx`.
- **Atomic Approval RPC**: Approvals execute via `approve_worker_collection_atomic`, creating the user account, profile, emergency contacts, and allocating a sticker atomically.

---

## 13. CHIP Collect Payment Integration

- **API Base URL**: `https://gate.chip-in.asia/api/v1/`
- **Monetary Units**: Malaysian Sen (Integer minor units: RM3.99 = `399`, RM5.00 = `500`).
- **Webhook Verification**: Every webhook request contains an `X-Signature` header with a Base64 RSA PKCS#1 v1.5 signature over SHA-256 of the raw request payload.
- **Idempotency**: Webhook events are tracked in `chip_webhook_events`. Duplicate callbacks return `200 OK` immediately without re-executing fulfillment logic.

---

## 14. Physical Sticker Purchase Workflow

- **Unit Price**: RM5.00 per physical sticker.
- **Shop Endpoint**: `POST /api/shop/checkout`
- **Unauthenticated Purchases**: Retail buyers can purchase stickers without pre-registering an account. Stickers remain unlinked until physical delivery and activation.
- **Fulfillment**: Orders are saved in `orders` and queued for batch printing via `AdminB2CPrintQueueView.tsx`.

---

## 15. Admin Document Centre

The Admin Document Centre provides an executive workspace organized into 6 functional areas:

1. **Dashboard**: High-level KPIs, corporate profile readiness indicators, quick launchers, and recent documents stream.
2. **Create Document**: Document family selector, company auto-fill from B2B records, automatic reference generation, language selection, clause customization, live A4 preview modal, and PDF export.
3. **Saved Documents**: Filterable historical archive supporting keyword search, company filtering, category tags, draft status, and draft forking/revision workflows.
4. **Company Information**: Client directory with SSM numbers, contact personnel, billing terms, and quick document generation buttons.
5. **Document Templates**: Catalogue of all 12 supported document families with legal version history and required variables disclosure.
6. **Corporate Settings**: Persistent configuration of JAGA Technologies official letterhead, SSM, address, contact details, signatory, and logo.

---

## 16. Corporate and Legal Document Generation

### Supported Document Families (12 Total)
1. **Commercial Quotation**: Initial workforce onboarding quotation with RM5.00 stickers and RM3.99/mo subscription.
2. **Tax Invoice**: Monthly recurring workforce invoice based on frozen billing cutoff snapshots.
3. **B2B Service Overview**: Executive overview of platform architecture, QR flow, PDPA compliance, and 3-stage deployment methodology (English & Bahasa Melayu).
4. **Master Service Agreement (MSA)**: Comprehensive commercial contract covering service levels, cloud hosting, termination, and liability.
5. **Mutual Non-Disclosure Agreement (NDA)**: Two-way confidential information protection governed by Malaysian law.
6. **Data Processing Agreement (DPA)**: Statutory data processor terms specifying security safeguards, sub-processors, and audit rights.
7. **Worker Privacy Notice (English)**: Act 709 statutory worker notice.
8. **Worker Privacy Notice (Bahasa Melayu)**: Notis privasi pekerja mengikut Akta Perlindungan Data Peribadi 2010.
9. **Worker Information Collection Form**: Blank printable field collection form with voluntary blood group and medical declarations.
10. **Worker Personal Data and Medical Consent Form**: Explicit consent form for collection of sensitive medical data.
11. **Emergency QR Disclosure Acknowledgement**: Worker acknowledgement confirming emergency access limits and PIN isolation.
12. **Company Authorization Letter**: Employer authorization appointing worksite administrators and safety officers.
13. **Handover and Acceptance Certificate**: Formal delivery sign-off recording delivered QR sticker serials and active profiles.

### Professional A4 Printing & Typography Standards
- Standard A4 page dimensions (210 × 297 mm) with 20mm margins.
- Em dashes (`\u2014`) are strictly normalized to standard spaced hyphens (` - `) in generated customer PDFs.
- Automatic page numbering ("Page X of Y"), header letterhead, and signature blocks.

---

## 17. Email and Notification Systems

- **Provider**: Resend API (`resend.com`).
- **Emergency Scan Alerts**: When an emergency QR is scanned, an automated notification is dispatched to registered emergency contacts.
- **Supplementary Nature**: All notifications are supplementary. JAGA explicitly discloses that SMS and email alerts are subject to network availability and do not replace dialing 999.

---

## 18. Security Architecture

- **Row Level Security (RLS)**: Enforced across all PostgreSQL tables. Unauthenticated users cannot read private user data.
- **PIN Brute-Force Rate Limiting**: Sticker lookups are rate-limited and logged to `sticker_lookup_audit` to prevent enumeration attacks.
- **XSS and Injection Mitigation**: All user inputs are sanitized and HTML-escaped prior to document rendering.
- **Public API Isolation**: Unauthenticated queries to `/api/admin/*` fail closed with `404 Not Found`.

---

## 19. PDPA and Privacy Functionality

- **Malaysian Law Compliance**: Strictly conforms to the Malaysian Personal Data Protection Act 2010 (Act 709) and the 2024 Amendments.
- **Sensitive Personal Data**: Worker medical particulars (blood group, allergies, conditions) are classified as sensitive personal data under Act 709 and are processed only upon explicit, uncoerced consent.
- **Consent Tracking**: Every user consent is immutably timestamped and recorded in `user_consents` along with the client IP address.

---

## 20. Vercel Deployment

- **Deployment Model**: GitHub push to `main` branch automatically triggers production builds on Vercel.
- **Serverless API**: Requests to `/api/*` and `/s/*` are routed to the Express backend via `vercel.json`.
- **Single Page Application (SPA)**: Frontend assets are built into `dist/` and served via Vercel Edge CDN with HTML5 History fallback.

---

## 21. Development and Testing

### Local Environment Setup
```bash
# Install dependencies
npm install

# Run local development server
npm run dev

# Run TypeScript typecheck
npm run lint

# Build production bundle
npm run build
```

### Essential Automated Test Suites
```bash
# Corporate document settings & snapshot immutability (48 PASS)
node scripts/test_corporate_documents.cjs

# Legal master templates & approver RBAC (78 PASS)
node scripts/test_legal_templates.cjs

# Workforce financial math & snapshot billing (28 PASS)
node scripts/test_workforce_documents.cjs

# Admin Document Centre 12 families & formatting (65 PASS)
node scripts/test_admin_document_centre.cjs

# B2C & B2B sticker separation and print styling (6 PASS)
node scripts/test_b2c_b2b_separation.cjs

# Root B2B regression suite
node test_b2b_suite.cjs
```

---

## 22. Known Limitations

1. **Printer Hardware Tolerances**: While batch print layouts adhere to 61 × 64 mm specifications (12 per A4 page), physical laser printers may require 1-2mm margin adjustments in the print dialog.
2. **SMS Gateway Integration**: Emergency SMS notification capability is designed; provider selection (iSMS / Malaysian SMS aggregator) is pending commercial evaluation.
3. **CHIP Mode**: System is verified in CHIP Test Mode. Live commercial onboarding requires swapping credentials to production merchant keys.

---

## 23. Outstanding Tasks

1. **Live Payment Gateway Activation**: Obtain production CHIP API keys and update Vercel environment variables from `test` to `live`.
2. **Physical Sticker Commercial Print Run**: Execute final sample proofs with local printing partner using the approved batch print templates.
3. **SMS Gateway Credentials**: Connect production SMS provider credentials once commercial contracts are executed.

---

## 24. Troubleshooting Guide

| Issue / Error | Root Cause | Resolution |
|---|---|---|
| `PAYMENT_NOT_CONFIGURED` | Missing CHIP environment variables on Vercel. | Verify all six CHIP variables are set in Vercel Production Settings. |
| `INVALID_SIGNATURE` | Webhook signature mismatch. | Ensure `CHIP_WEBHOOK_PUBLIC_KEY` includes multiline PEM headers and matches registered webhook. |
| `401 Unauthorized` | Missing or expired Supabase JWT session. | Log out and log back in to refresh auth token. |
| `404 Not Found` on Admin API | Non-admin user attempted to access administrative routes. | Verify user account has `is_admin = true` in Supabase `users` table. |
| Blank PDF Download | Browser popup blocker or blocked canvas rendering. | Allow popups for `jagamy.com` and retry export. |

---

## 25. Backup and Disaster Recovery

- **Database Backups**: Managed automatically by Supabase (daily automated WAL snapshots and point-in-time recovery).
- **Logical Schema Reconstructions**: Stored in `migrations/` directory.
- **Fail-Closed Principle**: If database connectivity is degraded, public emergency QR scans continue to function using edge-cached emergency records.

---

## 26. Important Development Decisions

1. **CHIP Payment Gateway Selection**: CHIP Collect was selected for its native support for Malaysian payment rails (FPX, DuitNow, Cards) and robust RSA webhook architecture. Legacy simulation endpoints were fully retired.
2. **Document Snapshot Immutability**: All generated contracts, invoices, and quotations are frozen into JSON and HTML snapshots. Even if an organization changes its name or address later, previously issued documents remain legally tamper-proof.
3. **Em Dash Customer Document Prohibition**: Em dashes (`\u2014`) are strictly normalized to standard hyphens (` - `) in generated customer PDFs to prevent encoding corruption across international PDF viewers.
4. **B2C/B2B Visual and Logic Segregation**: Strict separation prevents corporate metadata from leaking into consumer emergency QR stickers.

---

## 27. Migration History and Schema Reconstruction

To reconstruct the JAGA 2.0 database from scratch on a clean Supabase project, execute the SQL files in the following exact chronological sequence:

1. **Base Schema**: `migrations/00_supabase_schema.sql` (Creates `users`, `profiles`, `emergency_contacts`, `scans`, `orders`, `stickers`, `subscriptions`, and `user_consents`).
2. **Historical Applied Migrations**:
   - `migrations/archive/02_supabase_migration_v2.sql` (Order & sticker enhancements)
   - `migrations/archive/03_supabase_migration_v3_admin.sql` (Admin role flags & triggers)
   - `migrations/archive/04_supabase_migration_v4_grace_period.sql` (Grace period tracking)
   - `migrations/archive/05_supabase_migration_v5_activation_gate.sql` (Activation gate)
   - `migrations/archive/06_supabase_migration_v6_family_privacy_lifecycle.sql` (Privacy lifecycle)
   - `migrations/archive/07_supabase_migration_v7_insurance.sql` (Insurance fields)
   - `migrations/archive/08_supabase_migration_v8_b2b_organizations.sql` (B2B organizations)
   - `migrations/archive/09_supabase_migration_v9_b2b_placeholder_and_phone.sql` (Worker links)
   - `migrations/archive/10_supabase_migration_v10_sticker_audit.sql` (Sticker audit log)
   - `migrations/archive/11_supabase_migration_v11_security_hardening.sql` (RLS hardening)
   - `migrations/archive/12_supabase_migration_v12_b2b_atomic_and_roster.sql` (Atomic approval RPC)
   - `migrations/archive/13_supabase_migration_v13_b2b_fixes_and_cleanup.sql` (Roster corrections)
   - `migrations/archive/14_supabase_migration_v14_admin_user_deletion.sql` (Soft deletion)
   - `migrations/archive/15_supabase_migration_v15_b2c_print_queue.sql` (Batch print queue)
3. **Document Centre Migrations**:
   - `migrations/20261015_corporate_document_centre.sql` (Document settings & snapshots)
   - `migrations/20261015_legal_document_lifecycle.sql` (Document status check constraint)
4. **Payment Reconciliation Migration**:
   - `migrations/20261020_chip_sticker_order_reconciliation.sql` (CHIP payments, orders & webhooks)

*All migrations are idempotent or structured to ensure safe, reproducible execution in fresh environments.*
