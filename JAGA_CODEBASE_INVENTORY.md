# JAGA 2.0 — COMPREHENSIVE CODEBASE INVENTORY

**Date:** October 9, 2026  
**Audit Phase:** Round 1 — Discovery & Read-Only Inventory  
**Auditor:** Antigravity Advanced Agentic AI Assistant  
**Repository:** `jrh4ck3r/Jaga-2.0` (`d:\Jaga 2.0`)

---

## 1. Executive Summary & Repository Metrics

This inventory provides an exhaustive accounting of every directory, source file, static asset, third-party dependency, database migration, and test suite currently residing in the Jaga 2.0 repository.

```
Total Workspace Footprint:    ~195 MB (including node_modules & dist)
Active Source Code Footprint: ~625 KB (TypeScript/CSS/HTML)
Dependencies in node_modules: ~140 MB
Build Output (dist/):         ~2.2 MB
Foreign/Nested Repositories:  ~15 MB (NullMotion/)
Orphan Media in Root:         ~5.0 MB (Loose banner & logo drafts)
Marketing Renders:            ~3.8 MB (brag-output/)
Scratch Test Artifacts:       ~1.0 MB (scratch/)
Total Database Migrations:    15 SQL files in workspace root
Total Production Routes:      34 API endpoints (api/index.ts) + 1 SPA handler
```

---

## 2. Directory & Architecture Layout

```
d:\Jaga 2.0
├── api/                             # Express backend API controller (monolith)
│   └── index.ts                     # 3,876 lines | 143.6 KB (Core API routes & handlers)
├── server.ts                        # 66 lines | 1.9 KB (Node server bootstrap & static serve)
├── src/                             # React 19 Frontend application
│   ├── App.tsx                      # 6,585 lines | 352.8 KB (Monolithic main application)
│   ├── main.tsx                     # 13 lines | 231 B (Vite DOM entrypoint)
│   ├── index.css                    # 127 lines | 3.7 KB (Tailwind v4 tokens & liquid-glass)
│   ├── types.ts                     # 211 lines | 6.1 KB (TypeScript domain interfaces)
│   ├── vite-env.d.ts                # 3 lines | 38 B (Vite client types declaration)
│   ├── components/                  # React UI components (14 files | 335.6 KB)
│   │   ├── AdminB2CPrintQueueView.tsx   # 951 lines | 40.7 KB (B2C bulk print operations)
│   │   ├── AdminOrganizationsView.tsx   # 2,050 lines | 87.8 KB (B2B corporate dashboard)
│   │   ├── AdminReviewQueueView.tsx     # 1,102 lines | 47.4 KB (B2B field collection review)
│   │   ├── AdminStickerLookupView.tsx   # 548 lines | 23.7 KB (PIN verification & audit trail)
│   │   ├── B2CStickerCard.tsx           # 399 lines | 12.8 KB (Finalized consumer QR & A4 batch)
│   │   ├── CodeSlots.tsx                # 501 lines | 17.5 KB (PIN visual character input slots)
│   │   ├── CodeSlots.css                # 175 lines | 4.3 KB (CSS animations for CodeSlots)
│   │   ├── FaqSection.tsx               # 102 lines | 4.3 KB (FAQ accordion section)
│   │   ├── FieldCollectPage.tsx         # 860 lines | 36.9 KB (Worksite field submission page)
│   │   ├── Hyperspeed.tsx               # 1,213 lines | 41.0 KB (Three.js WebGL hero animation)
│   │   ├── Hyperspeed.css               # 12 lines | 166 B (WebGL container styles)
│   │   ├── PrivacyNotice.tsx            # 225 lines | 9.7 KB (PDPA disclosure document)
│   │   ├── StickerQrModal.tsx           # 380 lines | 15.6 KB (Digital QR modal generator)
│   │   └── TermsOfService.tsx           # 265 lines | 16.1 KB (Bilingual legal terms of service)
│   └── lib/                         # Client infrastructure libraries
│       ├── db.ts                    # 900 lines | 29.2 KB (Supabase client & fallback store)
│       └── translations.ts          # 1,054 lines | 68.8 KB (Bilingual BM/EN dictionary)
├── public/                          # Static assets served directly by Vite/Express
│   ├── _redirects                   # Netlify/SPA route redirect rules (24 B)
│   ├── jaga_social_media_banner.jpg # 816.2 KB (OG banner image)
│   ├── jaga_social_media_banner_v3.jpg # 817.4 KB (Alternative OG banner)
│   ├── logo.png                     # 75.2 KB (Main brand logo)
│   └── robots.txt                   # 29 lines | 618 B (Search engine crawl rules)
├── scripts/                         # Automated test suites & verification runners
│   ├── test_b2c_batch_print.cjs     # 395 lines | 19.0 KB (B2C batch print queue test suite)
│   ├── test_b2b_suite.cjs           # 481 lines | 20.1 KB (B2B hardening & roster test suite)
│   ├── test_pre_launch_security.cjs # 206 lines | 8.0 KB (Security, privacy & rate limit suite)
│   ├── test_b2c_b2b_separation.cjs  # 224 lines | 9.1 KB (Design & data separation test)
│   ├── test_sticker_template.cjs    # 142 lines | 7.0 KB (Dynamic org name binding test)
│   ├── run_all_security_tests.cjs   # 344 lines | 15.4 KB (Past consolidated security suite)
│   ├── run_verified_security_tests.cjs # 70 lines | 2.8 KB (Lightweight verification test)
│   ├── test_admin_user_deletion.cjs # 248 lines | 11.1 KB (Admin user deletion test)
│   ├── test_bug_chain.cjs           # 225 lines | 10.2 KB (Legacy bug chain test)
│   ├── test_e2e_flows.cjs           # 153 lines | 6.7 KB (E2E purchase & activation flow)
│   ├── test_fixes_suite.cjs         # 352 lines | 15.7 KB (Past regression fixes suite)
│   ├── test_step2_rls_lockdown.cjs  # 72 lines | 3.2 KB (RLS lockdown validation)
│   ├── test_sticker_lookup.cjs      # 195 lines | 8.5 KB (Sticker lookup audit test)
│   ├── test_with_server.cjs         # 48 lines | 1.9 KB (Test server runner utility)
│   ├── qa_b2c_physical_analysis.py  # Python layout analysis script (9.4 KB)
│   └── qa_generate_batch_html.cjs   # Node HTML generator testing script (11.4 KB)
├── scratch/                         # Scratch output files & manual test logs
│   ├── batch_12_*                   # Generated HTML, PDF, PNG & metadata for 12 stickers (364 KB)
│   ├── batch_20_*                   # Generated HTML, PDF, PNG & metadata for 20 stickers (587 KB)
│   ├── qa_12_results.json           # QA verification JSON log (3.1 KB)
│   ├── verify_activation_gate.ps1   # PowerShell activation check script (9.2 KB)
│   └── verify_family_privacy.ps1    # PowerShell privacy check script (14.8 KB)
├── NullMotion/                      # FOREIGN REPOSITORY (Unrelated standalone project)
│   ├── .git/                        # Own independent git repository
│   ├── package.json                 # Own independent package configuration
│   ├── server.js                    # Own independent web server
│   ├── data/, docs/, public/, test/ # Independent project structure
│   └── showcase/                    # Independent media & assets (~15 MB)
├── brag-output/                     # Marketing video & render generation output
│   ├── brag.mp4                     # 1.84 MB (Generated promotional video)
│   ├── brag-vertical.mp4            # 1.69 MB (Vertical promotional video)
│   ├── brag.jpg / brag-vertical.jpg # 278 KB (Video cover stills)
│   └── composition/                 # Composition configuration markdown
├── dist/                            # Production build output (generated by npm run build)
│   ├── index.html                   # 0.98 KB (Minified HTML root)
│   ├── server.cjs                   # 122.1 KB (Bundled Node Express server)
│   ├── server.cjs.map               # 227.5 KB (Server sourcemap)
│   └── assets/
│       ├── index-g5sCLB_L.css       # 84.05 KB / 13.51 KB gzip (Tailwind styles)
│       └── index-C4YLeTte.js        # 1,776.63 KB / 489.13 KB gzip (Client application bundle)
└── Root Configuration & SQL:
    ├── .env                         # Environment variables (1.1 KB)
    ├── .env.example                 # Environment template (690 B)
    ├── .gitignore                   # Git exclusion configuration (303 B)
    ├── package.json                 # Dependency manifest (1.3 KB)
    ├── package-lock.json            # Exact lockfile (184.7 KB)
    ├── tsconfig.json                # TypeScript compiler configuration (564 B)
    ├── vite.config.ts               # Vite build configuration (730 B)
    ├── vercel.json                  # Vercel deployment rewrites (267 B)
    ├── index.html                   # HTML entrypoint (879 B)
    ├── metadata.json                # Project description metadata (362 B)
    ├── README.md                    # Project README (542 B)
    ├── test_b2b_suite.cjs           # DUPLICATE of scripts/test_b2b_suite.cjs in root (20.2 KB)
    ├── supabase_schema.sql          # Base PostgreSQL schema (20.9 KB)
    ├── supabase_migration_v2.sql through v15.sql # 14 separate migration files (43.2 KB)
    └── Loose Image Drafts in Root:  # 7 orphan images totaling ~5.0 MB
        ├── Jaga logo.jpg            # 2.02 MB
        ├── Jaga_logo-removebg-preview.png # 75.2 KB (Duplicate of public/logo.png)
        ├── Untitled design.png      # 49.6 KB
        ├── jaga_social_media_banner.jpg # 816.2 KB (Duplicate of public/)
        ├── jaga_social_media_banner_v1_refined.jpg # 816.2 KB
        ├── jaga_social_media_banner_v2.jpg # 422.2 KB
        └── jaga_social_media_banner_v3.jpg # 817.4 KB (Duplicate of public/)
```

---

## 3. Dependency Inventory & Usage Audit

### 3.1 Production Dependencies (`package.json.dependencies`)

| Package | Declared Version | Actual Usage in Code | Status | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **`@google/genai`** | `^2.4.0` | **NONE (0 occurrences)** | **DEAD / UNUSED** | Residual AI placeholder; zero imports in `src/` or `api/`. |
| **`@hugeicons/core-free-icons`** | `^4.3.5` | `src/components/CodeSlots.tsx` (1 icon) | ACTIVE | Used for single checkmark icon (`Tick02Icon`). |
| **`@hugeicons/react`** | `^1.1.10` | `src/components/CodeSlots.tsx` | ACTIVE | Icon wrapper component for `CodeSlots`. |
| **`@supabase/supabase-js`** | `^2.110.2` | `api/index.ts`, `src/lib/db.ts` | **CRITICAL** | Core database, auth, and RLS client. |
| **`@tailwindcss/vite`** | `^4.1.14` | `vite.config.ts` | MISPLACED | Build plugin; should be in `devDependencies`. |
| **`@types/qrcode`** | `^1.5.6` | TypeScript types | MISPLACED | Type definitions; should be in `devDependencies`. |
| **`@types/three`** | `^0.186.0` | TypeScript types | MISPLACED | Type definitions; should be in `devDependencies`. |
| **`@vitejs/plugin-react`** | `^5.0.4` | `vite.config.ts` | MISPLACED | Build plugin; should be in `devDependencies`. |
| **`dotenv`** | `^17.2.3` | `api/index.ts`, `scripts/*.cjs` | **CRITICAL** | Environment variable loader. |
| **`express`** | `^4.21.2` | `api/index.ts`, `server.ts` | **CRITICAL** | Core backend HTTP framework. |
| **`lucide-react`** | `^0.546.0` | Ubiquitous across `src/` | **CRITICAL** | Primary UI icon library. |
| **`motion`** | `^12.23.24` | `src/App.tsx` (`motion/react`) | ACTIVE | UI animations and transition effects. |
| **`postprocessing`** | `^6.39.5` | `src/components/Hyperspeed.tsx` | ACTIVE (HEAVY) | Bloom & SMAA WebGL shaders for hero effect. |
| **`qrcode`** | `^1.5.4` | `B2CStickerCard.tsx`, modals, etc. | **CRITICAL** | Vector QR generation engine. |
| **`react`** | `^19.0.1` | Core React framework | **CRITICAL** | Application runtime. |
| **`react-dom`** | `^19.0.1` | Core React DOM framework | **CRITICAL** | Application runtime. |
| **`resend`** | `^6.21.0` | `api/index.ts` (Dynamic import) | **CRITICAL** | Emergency scan email dispatch provider. |
| **`three`** | `^0.186.0` | `src/components/Hyperspeed.tsx` | ACTIVE (HEAVY) | 3D WebGL engine (~600 KB bundle impact). |
| **`twilio`** | `^6.0.2` | **NONE (0 occurrences)** | **DEAD / UNUSED** | SMS uses native REST `fetch(smsApiEndpoint)`. |
| **`vite`** | `^6.2.3` | Build tool | **DUPLICATE** | Listed in BOTH `dependencies` AND `devDependencies`. |

### 3.2 Development Dependencies (`package.json.devDependencies`)

| Package | Declared Version | Purpose |
| :--- | :--- | :--- |
| **`@types/express`** | `^4.17.21` | Express TypeScript definitions |
| **`@types/node`** | `^22.14.0` | Node.js runtime TypeScript definitions |
| **`autoprefixer`** | `^10.4.21` | CSS vendor prefixer |
| **`esbuild`** | `^0.25.0` | High-speed server bundler for `dist/server.cjs` |
| **`tailwindcss`** | `^4.1.14` | Tailwind CSS v4 compiler |
| **`tsx`** | `^4.21.0` | TypeScript Node execution for `npm run dev` |
| **`typescript`** | `~5.8.2` | Type-checking engine |
| **`vite`** | `^6.2.3` | Development server & production bundler |

---

## 4. API & Backend Route Inventory (`api/index.ts`)

`api/index.ts` is currently a single monolithic file of **3,876 lines** exporting an Express router mounted under `/api` and `/s/:identifier`.

### 4.1 Route Table

| HTTP Method | Route Path | Access Level | Auth Middleware | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/config` | Public | None | Status & configured features |
| `GET` | `/api/profile/:id` | Public | None | Scrapes private PII; sets `X-Robots-Tag: noindex` |
| `POST` | `/api/activate-sticker/check-pin` | Public | Rate-limited (10/min) | Validates candidate sticker PIN |
| `POST` | `/api/scan` | Public | 30m cooldown + 24h limit | Logs scan event & dispatches alerts |
| `POST` | `/api/field-collections` | Public | Rate-limited | Worksite worker submission |
| `GET` | `/api/organizations/:id/field-info` | Public | None | Organization metadata for field worker form |
| `GET` | `/s/:identifier` | Public | None | Physical QR resolver -> `/p/:id` or `/activate` |
| `POST` | `/api/user/pdpa-consent` | Authenticated | `verifyUserServer` | Persists explicit PDPA & contact consent |
| `POST` | `/api/activate-sticker` | Authenticated | `verifyUserServer` | Binds sticker PIN to user profile |
| `POST` | `/api/activate-with-payment` | Authenticated | `verifyUserServer` | Gated by `isSimulatedPaymentAllowed()` |
| `POST` | `/api/profile/toggle-status` | Authenticated | `verifyUserServer` | Toggles emergency profile active/hidden |
| `PUT` | `/api/profile/:id` | Authenticated | `verifyUserServer` | Updates medical fields with IDOR check |
| `POST` | `/api/stickers/:stickerId/deactivate` | Authenticated | `verifyUserServer` | Deactivates sticker with ownership check |
| `POST` | `/api/profiles/add-family` | Authenticated | `verifyUserServer` | Creates secondary dependent profile |
| `POST` | `/api/profile/:profileId/delete` | Authenticated | `verifyUserServer` | Soft-deletes user profile |
| `DELETE`| `/api/profile/:profileId` | Authenticated | `verifyUserServer` | Soft-deletes user profile |
| `POST` | `/api/account/delete` | Authenticated | `verifyUserServer` | Initiates complete user deletion |
| `GET` | `/api/profiles/user/:userId` | Authenticated | `verifyUserServer` | Fetches owner's profiles (`req.user.id == userId`) |
| `POST` | `/api/sticker/reactivate` | Authenticated | `verifyUserServer` | Reactivates previously disabled sticker |
| `POST` | `/api/shop/checkout` | Authenticated | `verifyUserServer` | Purchases stickers; generates unique PINs |
| `GET` | `/api/subscription/:userId` | Authenticated | `verifyUserServer` | Fetches subscription status |
| `POST` | `/api/subscription/:userId/reactivate`| Authenticated| `verifyUserServer` | Gated by `isSimulatedPaymentAllowed()` |
| `GET` | `/api/admin/check-access` | Admin | `verifyAdminServer` (404) | Verifies administrator credentials |
| `GET` | `/api/admin/overview` | Admin | `verifyAdminServer` (404) | System-wide statistics |
| `GET` | `/api/admin/users` | Admin | `verifyAdminServer` (404) | User roster & management |
| `PUT` | `/api/admin/users/:userId/admin-flag`| Admin | `verifyAdminServer` (404) | Promotes/demotes admin privileges |
| `DELETE`| `/api/admin/users/:userId` | Admin | `verifyAdminServer` (404) | Admin soft-deletes account & assets |
| `POST` | `/api/admin/users/:userId/restore` | Admin | `verifyAdminServer` (404) | Restores soft-deleted account |
| `GET` | `/api/admin/stickers` | Admin | `verifyAdminServer` (404) | Global sticker registry |
| `POST` | `/api/admin/stickers/generate` | Admin | `verifyAdminServer` (404) | Pre-generates batches of unclaimed stickers |
| `PUT` | `/api/admin/stickers/:id/status` | Admin | `verifyAdminServer` (404) | Updates sticker status |
| `POST` | `/api/admin/sticker-lookup` | Admin | `verifyAdminServer` (404) | Exact PIN lookup with audit logging (30/min) |
| `GET` | `/api/admin/b2c-print-queue` | Admin | `verifyAdminServer` (404) | Unprinted/printed B2C fulfillment queue |
| `POST` | `/api/admin/b2c-print-queue/mark-printed` | Admin | `verifyAdminServer` (404) | Explicitly marks batch as printed |
| `POST` | `/api/admin/b2c-print-queue/reprint` | Admin | `verifyAdminServer` (404) | Resets printed sticker back to unprinted queue |
| `GET` | `/api/admin/orders` | Admin | `verifyAdminServer` (404) | Order registry & shipping status |
| `PUT` | `/api/admin/orders/:id/status` | Admin | `verifyAdminServer` (404) | Updates order shipping status |
| `GET` | `/api/admin/subscriptions` | Admin | `verifyAdminServer` (404) | Global subscription registry |
| `PUT` | `/api/admin/subscriptions/:userId/status`| Admin | `verifyAdminServer` (404) | Admin updates subscription status |
| `GET` | `/api/admin/organizations` | Admin | `verifyAdminServer` (404) | B2B organization registry |
| `POST` | `/api/admin/organizations` | Admin | `verifyAdminServer` (404) | Creates new corporate organization |
| `GET` | `/api/admin/organizations/:id` | Admin | `verifyAdminServer` (404) | Organization details |
| `GET` | `/api/admin/organizations/:id/review` | Admin | `verifyAdminServer` (404) | Worker review queue |
| `GET` | `/api/admin/organizations/:id/workers`| Admin | `verifyAdminServer` (404) | Approved workforce roster with QR |
| `POST` | `/api/admin/field-collections/:id/approve` | Admin | `verifyAdminServer` (404) | Atomic approval via Postgres function |
| `POST` | `/api/admin/field-collections/:id/reject` | Admin | `verifyAdminServer` (404) | Rejects worker submission |
| `POST` | `/api/admin/organizations/:id/quotations` | Admin | `verifyAdminServer` (404) | Generates quotation |
| `GET` | `/api/admin/organizations/:id/quotations` | Admin | `verifyAdminServer` (404) | Fetches quotation history |
| `PUT` | `/api/admin/quotations/:id/status` | Admin | `verifyAdminServer` (404) | Updates quotation status |

---

## 5. Database Schema & Migration Inventory

### 5.1 Tables in Supabase Database

| Table Name | Primary Key | Key Columns | RLS Status |
| :--- | :--- | :--- | :--- |
| **`users`** | `id` (UUID) | `email`, `phone`, `full_name`, `is_admin`, `pdpa_consent_at`, `is_deleted` | **ENABLED** |
| **`profiles`** | `id` (UUID) | `user_id`, `blood_type`, `allergies`, `conditions`, `medications`, `is_active`, `is_hidden` | **ENABLED** |
| **`emergency_contacts`** | `id` (UUID) | `profile_id`, `name`, `phone`, `relationship`, `is_primary` | **ENABLED** |
| **`stickers`** | `id` (UUID) | `pin`, `status`, `profile_id`, `order_id`, `organization_id`, `print_status`, `batch_id` | **ENABLED** |
| **`orders`** | `id` (UUID) | `user_id`, `quantity`, `unit_price`, `total_price`, `status`, `shipping_address` | **ENABLED** |
| **`subscriptions`** | `id` (UUID) | `user_id`, `status`, `current_period_end`, `past_due_since` | **ENABLED** |
| **`scans`** | `id` (UUID) | `profile_id`, `scanned_at`, `location_shared`, `latitude`, `longitude`, `alert_suppressed` | **ENABLED** |
| **`organizations`** | `id` (UUID) | `name`, `category`, `contact_person`, `contact_phone`, `contact_email`, `status` | **ENABLED** |
| **`field_collections`** | `id` (UUID) | `organization_id`, `full_name`, `phone`, `emergency_contact_phone`, `status` | **ENABLED** |
| **`quotations`** | `id` (UUID) | `organization_id`, `quote_number`, `quantity`, `total_amount`, `status` | **ENABLED** |
| **`admin_audit_log`** | `id` (UUID) | `admin_user_id`, `searched_pin`, `found`, `created_at` | **ENABLED** |
| **`sticker_lookup_audit`** | `id` (UUID) | `admin_user_id`, `searched_pin`, `found`, `sticker_id`, `ip_address`, `user_agent` | **ENABLED** |
| **`user_consents`** | `id` (UUID) | `user_id`, `consent_type`, `consent_version`, `language`, `consented_at` | **ENABLED** |

### 5.2 SQL Migration Files (Currently in Workspace Root)

| File Name | Size | Purpose |
| :--- | :--- | :--- |
| `supabase_schema.sql` | 20.9 KB | Base baseline schema definition |
| `supabase_migration_v2.sql` | 6.6 KB | Profile fields & visible fields |
| `supabase_migration_v3_admin.sql` | 1.9 KB | Admin role flags & audit logging |
| `supabase_migration_v4_grace_period.sql` | 664 B | Subscription grace period tracking |
| `supabase_migration_v5_activation_gate.sql` | 2.8 KB | Strict activation gate enforcement |
| `supabase_migration_v6_family_privacy_lifecycle.sql` | 5.0 KB | Family members & privacy lifecycle |
| `supabase_migration_v7_insurance.sql` | 1.5 KB | Optional insurance fields |
| `supabase_migration_v8_b2b_organizations.sql` | 4.2 KB | Corporate organizations table & schema |
| `supabase_migration_v9_b2b_placeholder_and_phone.sql`| 1.5 KB | Field worker placeholder user links |
| `supabase_migration_v10_sticker_audit.sql` | 2.1 KB | Detailed lookup audit trail table |
| `supabase_migration_v11_security_hardening.sql` | 3.1 KB | RLS hardening & index optimization |
| `supabase_migration_v12_b2b_atomic_and_roster.sql` | 6.8 KB | Atomic approval RPC function |
| `supabase_migration_v13_b2b_fixes_and_cleanup.sql` | 7.5 KB | Scan alert suppression & worker roster |
| `supabase_migration_v14_admin_user_deletion.sql` | 1.8 KB | Soft deletion & restore logic |
| `supabase_migration_v15_b2c_print_queue.sql` | 875 B | B2C print queue status, batch_id & index |

---

## 6. Test Suite & Verification Scripts Inventory

| Script Path | Purpose | Active Status |
| :--- | :--- | :--- |
| `scripts/test_pre_launch_security.cjs` | Core 20-point pre-launch security & privacy suite | **ACTIVE (Primary CI)** |
| `scripts/test_b2c_batch_print.cjs` | 58-assertion B2C batch print queue verification | **ACTIVE (Primary CI)** |
| `scripts/test_b2b_suite.cjs` | B2B organization, roster, and atomic approval suite | **ACTIVE (Primary CI)** |
| `scripts/test_b2c_b2b_separation.cjs` | Visual & data separation validation suite | **ACTIVE (Primary CI)** |
| `scripts/test_sticker_template.cjs` | Dynamic organization name binding validation | **ACTIVE** |
| `scripts/test_admin_user_deletion.cjs` | Admin soft deletion & cascade recovery test | Archive / Secondary |
| `scripts/test_bug_chain.cjs` | Historical bug chain test (uses hardcoded mock IDs) | Legacy / Redundant |
| `scripts/test_fixes_suite.cjs` | Consolidated regressions test suite | Archive / Secondary |
| `scripts/run_all_security_tests.cjs` | Large historical consolidated suite | Archive / Secondary |
| `scripts/run_verified_security_tests.cjs` | Shortened security test runner | Archive / Secondary |
| `scripts/test_step2_rls_lockdown.cjs` | Standalone RLS lockdown test | Archive / Secondary |
| `scripts/test_sticker_lookup.cjs` | Standalone sticker lookup rate limit test | Archive / Secondary |
| `scripts/test_e2e_flows.cjs` | Basic user purchase flow test | Archive / Secondary |
| `scripts/test_with_server.cjs` | Server spawn helper test | Archive / Secondary |
| `scripts/qa_b2c_physical_analysis.py` | Python image analysis script for A4 layouts | Utility |
| `scripts/qa_generate_batch_html.cjs` | HTML generator test utility | Utility |
| `test_b2b_suite.cjs` (in root) | Exact duplicate of `scripts/test_b2b_suite.cjs` | **DUPLICATE** |

---

## 7. Foreign & Orphan Assets Inventory

### 7.1 Foreign Project: `NullMotion/`
- Contains an entire foreign repository with its own `.git`, `package.json`, `server.js`, `public/`, `docs/`, `showcase/`, `data/`, `test/`.
- **Zero references in Jaga 2.0**: Neither `src/`, `api/`, `package.json`, nor `server.ts` import or reference `NullMotion`.
- **Size:** ~15 MB of unreferenced code and static showcase media.

### 7.2 Marketing Output: `brag-output/`
- Contains video and promotional rendering outputs (`brag.mp4`, `brag-vertical.mp4`, `brag.jpg`, `brag-vertical.jpg`).
- **Zero references in Jaga 2.0 runtime**: Purely offline promotional renders.
- **Size:** ~3.81 MB.

### 7.3 Orphan Root Images
- 7 image files in workspace root:
  - `Jaga logo.jpg` (2.02 MB)
  - `Jaga_logo-removebg-preview.png` (75.2 KB — identical to `public/logo.png`)
  - `Untitled design.png` (49.6 KB)
  - `jaga_social_media_banner.jpg` (816.2 KB — identical to `public/jaga_social_media_banner.jpg`)
  - `jaga_social_media_banner_v1_refined.jpg` (816.2 KB)
  - `jaga_social_media_banner_v2.jpg` (422.2 KB)
  - `jaga_social_media_banner_v3.jpg` (817.4 KB — identical to `public/jaga_social_media_banner_v3.jpg`)
- **Total Root Image Size:** ~5.01 MB unreferenced by the build.

### 7.4 Scratch Output: `scratch/`
- Contains 11 temporary test renders from earlier A4 PDF and verification scripts (`batch_12_*`, `batch_20_*`, `.ps1` scripts).
- **Total Scratch Size:** ~950 KB.
