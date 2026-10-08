# JAGA 2.0 — CODEBASE CLEANUP & OPTIMIZATION PROPOSAL

**Date:** October 9, 2026  
**Audit Phase:** Round 1 — Audit & Proposal Only (No Modifications)  
**Target Repository:** `jrh4ck3r/Jaga-2.0` (`d:\Jaga 2.0`)  
**Companion Report:** [`JAGA_CODEBASE_INVENTORY.md`](file:///d:/Jaga%202.0/JAGA_CODEBASE_INVENTORY.md)  
**Status:** Awaiting User Explicit Approval Before Execution  

---

## 1. Executive Summary

Following a complete read-only inspection of the Jaga 2.0 codebase, this proposal outlines targeted, high-impact optimizations across four distinct areas:

1. **Repository Hygiene & Dead Assets:** Eliminating ~25 MB of unreferenced code, foreign repositories, marketing renders, and duplicate files.
2. **Dependency Rationalization:** Removing 2 completely unused runtime libraries (`@google/genai`, `twilio`), deduplicating `vite`, moving build plugins/types to `devDependencies`, and evaluating 1 single-use icon package.
3. **Frontend Performance & Critical Emergency Path:** Code-splitting heavy libraries (`three`, `postprocessing`) and administrative views away from the critical emergency profile path (`/p/:id`), slashing initial mobile payload size from **1,776 KB to <350 KB**.
4. **Backend Architecture & Production Scalability:** Structuring the monolithic `api/index.ts` (3,876 lines) and `src/App.tsx` (6,585 lines) into maintainable modules and transitioning in-memory rate-limiting maps to distributed Redis stores.

Every proposed change is ranked by **Expected Benefit** and **Regression Risk** with an explicit verification plan.

---

## 2. Prioritization & Risk Framework

| Risk Level | Definition | Guardrail / Verification Strategy |
| :--- | :--- | :--- |
| **NONE (0 Risk)** | Deleting or archiving files that have zero references in source code, build scripts, or tests. | Verification via `git status`, `rg` search, and automated CI test execution. |
| **LOW** | Minor adjustments with zero runtime logic changes (e.g., devDependency reclassification, removing unused imports, lazy loading purely visual components). | Full test suite execution (`tsc`, `npm run build`, security/b2b/batch print scripts). |
| **MEDIUM** | Structural code reorganization or bundle splitting (e.g., `React.lazy()` for admin views, modularizing `api/index.ts`). | End-to-end route verification, bundle analysis, and interactive browser testing. |
| **HIGH** | Rewriting business logic or altering database schemas. *(Explicitly avoided in this proposal)*. | Requires phased canary rollout, DB migrations, and staging regression testing. |

---

## 3. Detailed Cleanup & Optimization Proposals

### CATEGORY 1: Non-Production & Unused File Removal (Zero Code Risk)

#### Item 1.1: Remove Foreign Subproject `NullMotion/`
- **Target Path:** `d:\Jaga 2.0\NullMotion\`
- **Current Size:** ~15.2 MB (hundreds of files, separate `.git`, `package.json`, server, showcase assets)
- **Investigation Finding:** `NullMotion` is an unrelated standalone experiment. There are **zero** import statements, script references, or build configs referencing it across the entire Jaga 2.0 project.
- **Proposed Action:** Completely remove or move outside the repository workspace.
- **Expected Benefit:** Reclaims ~15.2 MB, cleans IDE indexing, eliminates potential security audit confusion.
- **Regression Risk:** **NONE (0 Risk)**.

#### Item 1.2: Remove Marketing Video Renders `brag-output/`
- **Target Path:** `d:\Jaga 2.0\brag-output\`
- **Current Size:** ~3.81 MB (`brag.mp4`, `brag-vertical.mp4`, `brag.jpg`, `brag-vertical.jpg`)
- **Investigation Finding:** Video render outputs generated offline by a promotional tool. Zero runtime or build references.
- **Proposed Action:** Move to local archive or external storage; delete from source tree.
- **Expected Benefit:** Reclaims ~3.81 MB from git history and repo clone size.
- **Regression Risk:** **NONE (0 Risk)**.

#### Item 1.3: Clean Loose Root Images & Duplicates
- **Target Paths:**
  - `d:\Jaga 2.0\Jaga logo.jpg` (2.02 MB) — unreferenced loose draft
  - `d:\Jaga 2.0\Jaga_logo-removebg-preview.png` (75.2 KB) — exact byte duplicate of `public/logo.png`
  - `d:\Jaga 2.0\Untitled design.png` (49.6 KB) — unreferenced draft
  - `d:\Jaga 2.0\jaga_social_media_banner.jpg` (816.2 KB) — exact duplicate of `public/jaga_social_media_banner.jpg`
  - `d:\Jaga 2.0\jaga_social_media_banner_v1_refined.jpg` (816.2 KB) — unreferenced draft
  - `d:\Jaga 2.0\jaga_social_media_banner_v2.jpg` (422.2 KB) — unreferenced draft
  - `d:\Jaga 2.0\jaga_social_media_banner_v3.jpg` (817.4 KB) — exact duplicate of `public/jaga_social_media_banner_v3.jpg`
- **Current Size:** ~5.01 MB in repository root.
- **Investigation Finding:** All static assets used by the web app reside inside `public/`. The files in root are duplicate copies or obsolete design drafts.
- **Proposed Action:** Delete root duplicate and draft images.
- **Expected Benefit:** Reclaims ~5.0 MB; eliminates workspace clutter.
- **Regression Risk:** **NONE (0 Risk)**.

#### Item 1.4: Delete Duplicate Root Test Script `test_b2b_suite.cjs`
- **Target Path:** `d:\Jaga 2.0\test_b2b_suite.cjs`
- **Current Size:** 20.2 KB (481 lines)
- **Investigation Finding:** Identical copy of `d:\Jaga 2.0\scripts\test_b2b_suite.cjs`. All CI runners and documentation expect scripts in `scripts/`.
- **Proposed Action:** Remove `test_b2b_suite.cjs` from workspace root.
- **Expected Benefit:** Prevents developer confusion over which test script to run.
- **Regression Risk:** **NONE (0 Risk)**.

#### Item 1.5: Clean Temporary Scratch Test Artifacts `scratch/`
- **Target Path:** `d:\Jaga 2.0\scratch\`
- **Current Size:** ~950 KB (11 files: `batch_12_*`, `batch_20_*`, `qa_12_results.json`, `.ps1` logs)
- **Investigation Finding:** Test artifacts generated during the B2C batch print queue verification. They are non-production outputs.
- **Proposed Action:** Add `scratch/` to `.gitignore` and delete temporary test outputs.
- **Expected Benefit:** Keeps workspace pristine; prevents binary PDFs and test PNGs from leaking into version control.
- **Regression Risk:** **NONE (0 Risk)**.

#### Item 1.6: Consolidate Root Database Migrations into `supabase/migrations/`
- **Target Paths:**
  - `supabase_schema.sql` (20.9 KB)
  - `supabase_migration_v2.sql` through `supabase_migration_v15_b2c_print_queue.sql` (14 files, 43.2 KB)
- **Current State:** 15 SQL migration files sit directly in the repository root directory.
- **Proposed Action:** Move all 15 SQL files into a standard `supabase/migrations/` folder (or `database/migrations/`).
- **Expected Benefit:** Standardizes database architecture according to Supabase CLI conventions and declutters repository root.
- **Regression Risk:** **LOW** (Requires updating any test or documentation paths that reference root SQL files).

#### Item 1.7: Archive Legacy One-Off Test Scripts
- **Target Paths:**
  - `scripts/test_bug_chain.cjs` (legacy hardcoded mock test)
  - `scripts/run_all_security_tests.cjs` (superseded by `test_pre_launch_security.cjs`)
  - `scripts/run_verified_security_tests.cjs` (superseded)
  - `scripts/test_fixes_suite.cjs` (superseded)
- **Proposed Action:** Move these 4 legacy scripts into `scripts/archive/` to keep `scripts/` focused on active CI validation suites (`test_pre_launch_security.cjs`, `test_b2b_suite.cjs`, `test_b2c_batch_print.cjs`, `test_b2c_b2b_separation.cjs`, `test_sticker_template.cjs`).
- **Expected Benefit:** Clear test directory structure for automated CI/CD pipelines.
- **Regression Risk:** **NONE (0 Risk)**.

---

### CATEGORY 2: Dependency Optimization (`package.json`)

#### Item 2.1: Remove Completely Unused Package `@google/genai`
- **Package:** `@google/genai` (`^2.4.0`) in `dependencies`
- **Investigation Finding:** `grep_search` across entire workspace (`src/`, `api/`, `scripts/`, `server.ts`) returned **0 matches**. It was added as a placeholder for AI features that have not yet been implemented.
- **Proposed Action:** Remove from `package.json` dependencies.
- **Expected Benefit:** Cleans dependency tree, reduces `node_modules` install overhead and potential security supply chain surface.
- **Regression Risk:** **NONE (0 Risk)**.

#### Item 2.2: Remove Completely Unused Package `twilio`
- **Package:** `twilio` (`^6.0.2`) in `dependencies`
- **Investigation Finding:** `grep_search` confirmed zero imports across all codebase files. In `api/index.ts`, SMS dispatch is performed via direct HTTP `fetch(smsApiEndpoint, ...)` to external Malaysian SMS gateway endpoints, not the Twilio SDK.
- **Proposed Action:** Remove from `package.json` dependencies.
- **Expected Benefit:** Eliminates a heavyweight third-party SDK and associated transitive dependencies.
- **Regression Risk:** **NONE (0 Risk)**.

#### Item 2.3: Deduplicate `vite` Entry in `package.json`
- **Package:** `vite` (`^6.2.3`)
- **Investigation Finding:** Listed on line 33 under `dependencies` AND on line 43 under `devDependencies`.
- **Proposed Action:** Remove `vite` from `dependencies`, keeping it in `devDependencies`.
- **Expected Benefit:** Eliminates npm manifest warning and configuration discrepancy.
- **Regression Risk:** **NONE (0 Risk)**.

#### Item 2.4: Move Build Plugins & Type Definitions to `devDependencies`
- **Packages:**
  - `@tailwindcss/vite` (`^4.1.14`)
  - `@vitejs/plugin-react` (`^5.0.4`)
  - `@types/qrcode` (`^1.5.6`)
  - `@types/three` (`^0.186.0`)
- **Investigation Finding:** These are build-time bundler plugins and TypeScript type definition packages incorrectly placed in `dependencies`.
- **Proposed Action:** Shift from `dependencies` to `devDependencies`.
- **Expected Benefit:** Standardizes production deployment containers (e.g., Docker/Vercel) when running `npm install --omit=dev`.
- **Regression Risk:** **LOW** (Verify build runs properly with clean install).

#### Item 2.5: Evaluate Single-Use `@hugeicons` Package Replacement
- **Packages:** `@hugeicons/core-free-icons` (`^4.3.5`) and `@hugeicons/react` (`^1.1.10`)
- **Investigation Finding:** Used in exactly ONE place in the entire codebase: `src/components/CodeSlots.tsx` for a single icon (`Tick02Icon`). Meanwhile, `lucide-react` is already a core dependency used across 20+ components.
- **Proposed Action:** Replace `Tick02Icon` with `Check` or `CheckCircle2` from `lucide-react`, then remove both `@hugeicons` packages.
- **Expected Benefit:** Eliminates 2 dependencies and ~25 KB of unused icon metadata.
- **Regression Risk:** **LOW** (Visual verification of the PIN entry success checkmark).

---

### CATEGORY 3: Frontend Performance & Code-Splitting Optimization

#### Item 3.1: Lazy-Load `Hyperspeed.tsx` (Three.js WebGL Hero Animation)
- **Problem Statement:**
  `Hyperspeed.tsx` imports `three` and `postprocessing` (~650 KB uncompressed JavaScript). It is statically imported at the top of `src/App.tsx`.
  Because of this static import, **any user opening an emergency QR scan (`/p/:id`) or an activation page on a mobile device is forced to download and parse the entire Three.js WebGL 3D graphics engine**, even though `Hyperspeed` is only displayed on the desktop landing hero!
- **Investigation Finding:**
  - Emergency profile pages (`/p/:id`) must load in under 1 second on low-bandwidth mobile connections.
  - Bundling 3D graphics libraries into the emergency path directly degrades rescuer response time.
- **Proposed Solution:**
  Use `React.lazy()` and `Suspense` for the `Hyperspeed` component:
  ```tsx
  const Hyperspeed = React.lazy(() => import('./components/Hyperspeed'));
  ```
- **Expected Benefit:**
  - Slashes **~650 KB** of uncompressed JavaScript from the critical mobile/emergency bundle.
  - Emergency profile pages load instantaneously without WebGL shader compilation overhead.
- **Regression Risk:** **LOW** (Requires testing desktop landing page to ensure smooth fallback/fade-in).

#### Item 3.2: Code-Split Heavy Admin Views
- **Problem Statement:**
  The admin portal views are statically imported in `src/App.tsx`:
  - `AdminOrganizationsView.tsx` (2,050 lines / 87.8 KB)
  - `AdminReviewQueueView.tsx` (1,102 lines / 47.4 KB)
  - `AdminB2CPrintQueueView.tsx` (951 lines / 40.7 KB)
  - `AdminStickerLookupView.tsx` (548 lines / 23.7 KB)
  Totaling **4,651 lines of administrative code (~200 KB)**.
  Every public consumer and rescuer currently downloads all administrative workflows, table managers, and batch print logic.
- **Proposed Solution:**
  Wrap administrative views in `React.lazy()`:
  ```tsx
  const AdminOrganizationsView = React.lazy(() => import('./components/AdminOrganizationsView'));
  const AdminReviewQueueView = React.lazy(() => import('./components/AdminReviewQueueView'));
  const AdminB2CPrintQueueView = React.lazy(() => import('./components/AdminB2CPrintQueueView'));
  const AdminStickerLookupView = React.lazy(() => import('./components/AdminStickerLookupView'));
  ```
- **Expected Benefit:**
  - Saves **~200 KB** from the public client bundle.
  - Isolates admin code so public users never load administrative business logic.
- **Regression Risk:** **LOW** (Standard React routing pattern; verify admin tab navigation functions seamlessly).

#### Item 3.3: Configure Manual Chunks in `vite.config.ts`
- **Problem Statement:**
  Vite currently outputs a single monolithic JavaScript bundle: `dist/assets/index-C4YLeTte.js` of **1,776.63 KB (489.13 KB gzip)**, triggering Vite's chunk size warning (`(!) Some chunks are larger than 500 kB after minification`).
- **Proposed Solution:**
  Configure `rollupOptions.output.manualChunks` in `vite.config.ts`:
  ```ts
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
          'vendor-ui': ['lucide-react', 'motion'],
          'vendor-three': ['three', 'postprocessing'],
          'vendor-qr': ['qrcode'],
          'vendor-supabase': ['@supabase/supabase-js']
        }
      }
    }
  }
  ```
- **Expected Benefit:**
  - Eliminates the monolithic bundle warning.
  - Maximizes HTTP/2 parallel downloading and browser caching (vendor chunks stay cached across app releases).
  - Public landing and emergency profile bundles drop to **<250 KB**.
- **Regression Risk:** **LOW** (Standard bundler configuration; verify `npm run build` succeeds).

#### Item 3.4: Compress Open Graph Social Banner Images
- **Problem Statement:**
  `public/jaga_social_media_banner.jpg` (816.2 KB) and `public/jaga_social_media_banner_v3.jpg` (817.4 KB) are large, uncompressed high-resolution images.
- **Proposed Solution:**
  Compress both images to modern web-optimized JPEG or WebP at 1200x630 (standard OG dimension), targeting ~120–150 KB with zero perceptible quality loss.
- **Expected Benefit:** Slashes ~1.3 MB of static transfer bandwidth on social shares and preview fetches.
- **Regression Risk:** **NONE (0 Risk)**.

---

### CATEGORY 4: Backend Modularization & Scalability Architecture

#### Item 4.1: Modularize Monolithic `api/index.ts` (3,876 Lines)
- **Problem Statement:**
  `api/index.ts` contains 3,876 lines encompassing:
  - Database client initializations & fallback stores
  - In-memory rate limiting and cooldown maps
  - Administrative endpoints (organizations, reviews, print queues, lookups, audits)
  - Public scan, emergency profile, and field worker registration endpoints
  - User authentication, PDPA consent, and profile updates
  - Sticker purchase, payment simulation, and activation gate logic
- **Proposed Solution (Architectural Refactor):**
  Split `api/index.ts` into a clean Express router hierarchy:
  ```
  api/
  ├── index.ts                     # Main Express router mounting sub-routers
  ├── middleware/
  │   ├── auth.ts                  # verifyUserServer & verifyAdminServer
  │   └── rateLimiter.ts           # Sliding window & cooldown middleware
  ├── routes/
  │   ├── public.ts                # /api/config, /s/:identifier, /api/profile/:id, /api/scan
  │   ├── fieldCollect.ts          # /api/field-collections
  │   ├── user.ts                  # /api/user/*, /api/profile/*, /api/profiles/*
  │   ├── stickers.ts              # /api/activate-sticker/*, /api/shop/*
  │   ├── admin/
  │   │   ├── index.ts             # Admin router aggregation
  │   │   ├── users.ts             # User management & soft-delete
  │   │   ├── stickers.ts          # Sticker lookup, audit & generation
  │   │   ├── b2cPrintQueue.ts     # B2C print queue & batch fulfillment
  │   │   └── organizations.ts     # B2B organizations, quotations, worker reviews
  ```
- **Expected Benefit:**
  - Dramatically improves code maintainability, testability, and team collaboration.
  - Reduces file cognitive overhead from 3,876 lines to focused modules of 200–400 lines each.
- **Regression Risk:** **MEDIUM** (Requires surgical route mapping and verifying all 34 endpoints against existing automated test suites).

#### Item 4.2: Abstract In-Memory Rate Limiting for Multi-Instance Production Scaling
- **Problem Statement:**
  The server currently maintains 6 stateful in-memory Maps in `api/index.ts`:
  1. `checkPinRateLimitMap` (PIN validation rate limit)
  2. `stickerLookupRateLimitMap` (Admin lookup rate limit)
  3. `fieldCollectionRateLimits` (Worker form spam prevention)
  4. `scanCooldownMap` (30-minute alert suppression cooldown)
  5. `dailyScanCountMap` (24-hour scan limits per sticker)
  6. `failedPinAttempts` (PIN brute-force lockout)
  
  *Limitation:* In-memory Maps reset whenever the server process restarts and **cannot be shared across multiple server instances** (e.g., load-balanced instances or serverless edge containers).
- **Proposed Solution:**
  Create a unified `RateLimiterStore` interface with:
  1. `MemoryStore` (default local fallback for single-node / dev).
  2. `RedisStore` / `UpstashStore` (distributed store for production multi-container scaling).
- **Expected Benefit:** Production-grade security and scalability; prevents rate limit bypass via container round-robin.
- **Regression Risk:** **LOW** (Can maintain `MemoryStore` as default fallback with zero behavior changes until Redis credentials are provided).

#### Item 4.3: Modularize Monolithic `src/App.tsx` (6,585 Lines)
- **Problem Statement:**
  `src/App.tsx` contains 6,585 lines handling landing marketing sections, hero components, shopping cart modals, consumer dashboard, QR scanner, profile editors, authentication overlays, and administrative tabs.
- **Proposed Solution:**
  Extract self-contained sub-views into dedicated components:
  - `src/views/LandingView.tsx` (Hero, features, pricing, testimonials)
  - `src/views/UserDashboardView.tsx` (Sticker inventory, profile management, family members)
  - `src/views/EmergencyProfileView.tsx` (Rescuer medical display for `/p/:id`)
  - `src/views/StickerActivationView.tsx` (Activation flow & PIN entry)
- **Expected Benefit:** Massive improvement in readability, component isolation, and faster HMR (Hot Module Replacement) during development.
- **Regression Risk:** **MEDIUM** (Requires careful prop and state lifting verification).

---

## 4. Master Prioritization & Risk Matrix

| Rank | Item ID | Category | Target File / Directory | Proposed Action | Expected Benefit | Regression Risk | Recommended Timing |
| :---: | :---: | :--- | :--- | :--- | :--- | :---: | :---: |
| **1** | **1.1** | File Hygiene | `NullMotion/` (~15.2 MB) | Remove foreign repository | **High** (Reclaims 15 MB) | **NONE** | **Immediate (Phase 1)** |
| **2** | **1.2** | File Hygiene | `brag-output/` (~3.8 MB) | Remove offline marketing video renders | **High** (Reclaims 3.8 MB) | **NONE** | **Immediate (Phase 1)** |
| **3** | **1.3** | File Hygiene | Root loose images (~5.0 MB) | Remove duplicate/draft image files | **High** (Reclaims 5.0 MB) | **NONE** | **Immediate (Phase 1)** |
| **4** | **1.4** | File Hygiene | `test_b2b_suite.cjs` (root) | Remove duplicate test script | **Medium** (Eliminates confusion) | **NONE** | **Immediate (Phase 1)** |
| **5** | **1.5** | File Hygiene | `scratch/` (~950 KB) | Ignore and clear temporary scratch files | **Medium** (Repository cleanliness) | **NONE** | **Immediate (Phase 1)** |
| **6** | **2.1** | Dependencies | `@google/genai` | Remove unused AI dependency | **Medium** (Cleans dependency tree) | **NONE** | **Immediate (Phase 1)** |
| **7** | **2.2** | Dependencies | `twilio` | Remove unused Twilio dependency | **High** (Reduces bundle/install) | **NONE** | **Immediate (Phase 1)** |
| **8** | **2.3** | Dependencies | `vite` | Deduplicate from `dependencies` | **Low** (Manifest hygiene) | **NONE** | **Immediate (Phase 1)** |
| **9** | **2.4** | Dependencies | `@tailwindcss/vite`, `@vitejs/*`, `@types/*` | Move to `devDependencies` | **Medium** (Correct packaging) | **LOW** | **Immediate (Phase 1)** |
| **10**| **3.1** | Frontend | `Hyperspeed.tsx` (Three.js) | Lazy-load WebGL hero component | **CRITICAL** (Saves 650 KB on mobile/emergency) | **LOW** | **Phase 2 (Performance)** |
| **11**| **3.2** | Frontend | Admin Views in `App.tsx` | Lazy-load administrative views | **High** (Saves 200 KB on public app) | **LOW** | **Phase 2 (Performance)** |
| **12**| **3.3** | Frontend | `vite.config.ts` | Configure Rollup manualChunks | **High** (Fixes 1.7 MB bundle warning) | **LOW** | **Phase 2 (Performance)** |
| **13**| **3.4** | Frontend | `public/jaga_social_media_banner*.jpg` | Compress OG banner images | **Medium** (Saves ~1.3 MB bandwidth) | **NONE** | **Phase 2 (Performance)** |
| **14**| **1.7** | File Hygiene | `scripts/` legacy tests | Move outdated tests to `scripts/archive/` | **Low** (Clean test directory) | **NONE** | **Phase 2 (Performance)** |
| **15**| **2.5** | Dependencies | `@hugeicons/*` | Replace single icon with `lucide-react` | **Low** (Removes 2 packages) | **LOW** | **Phase 2 (Performance)** |
| **16**| **1.6** | Database | 15 root `.sql` migration files | Move to `supabase/migrations/` | **Medium** (Standard structure) | **LOW** | **Phase 3 (Refactor)** |
| **17**| **4.1** | Backend | `api/index.ts` (3,876 lines) | Modularize into Express route controllers | **High** (Maintainability & testability) | **MEDIUM** | **Phase 3 (Refactor)** |
| **18**| **4.3** | Frontend | `src/App.tsx` (6,585 lines) | Modularize into view components | **High** (Maintainability & HMR speed) | **MEDIUM** | **Phase 3 (Refactor)** |
| **19**| **4.2** | Backend | In-memory rate limits / cooldowns | Abstract with Redis/Upstash adapter | **High** (Multi-node scalability) | **LOW** | **Phase 4 (Scale)** |

---

## 5. Phased Implementation Plan

```mermaid
graph TD
    A[Phase 1: Zero-Risk Hygiene & Dependency Pruning] --> B[Phase 2: Frontend Performance & Code-Splitting]
    B --> C[Phase 3: Codebase Modularization]
    C --> D[Phase 4: Distributed Scalability Architecture]

    subgraph "Phase 1 (Zero-Risk Quick Wins)"
        A1[Delete NullMotion, brag-output, root drafts]
        A2[Remove @google/genai, twilio, dedupe vite]
        A3[Move build types to devDependencies]
    end

    subgraph "Phase 2 (High-Impact Performance)"
        B1[React.lazy for Hyperspeed Three.js]
        B2[React.lazy for Admin views]
        B3[manualChunks in vite.config.ts]
        B4[Compress public OG banners]
    end

    subgraph "Phase 3 (Maintainability Refactoring)"
        C1[Move SQL migrations to supabase/migrations/]
        C2[Modularize api/index.ts into routes/]
        C3[Extract views from src/App.tsx]
    end

    subgraph "Phase 4 (Multi-Node Production Scaling)"
        D1[Implement Redis/Upstash rate limit store]
    end
```

### Phase 1: Zero-Risk Workspace Hygiene & Dead Dependency Pruning
- **Goal:** Free ~25 MB of disk space, remove dead dependencies, and resolve package configuration anomalies without modifying any application logic.
- **Actions:** Items 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 2.3, 2.4.
- **Verification Gate:**
  1. `npx tsc --noEmit` passes with 0 errors.
  2. `npm run build` succeeds cleanly.
  3. All 4 automated test suites pass (20/20 security, 58/58 B2C batch print, 6/6 B2B suite, 6/6 separation).

### Phase 2: Frontend Performance & Critical Emergency Path Optimization
- **Goal:** Eliminate the 1.7 MB monolithic JavaScript bundle, lazy-load Three.js WebGL graphics away from emergency scans, and code-split the admin portal.
- **Actions:** Items 3.1, 3.2, 3.3, 3.4, 1.7, 2.5.
- **Verification Gate:**
  1. Bundle analysis confirms client entry bundle drops below 350 KB.
  2. Visiting `/p/:id` in browser does not download `three.js`.
  3. Visiting `/admin` dynamically loads admin chunks without errors.
  4. Automated test suites pass 100%.

### Phase 3: Architectural Modularization
- **Goal:** Break up `api/index.ts` (3,876 lines) and `src/App.tsx` (6,585 lines) into structured, maintainable domain modules. Move 15 SQL migration files to `supabase/migrations/`.
- **Actions:** Items 1.6, 4.1, 4.3.
- **Verification Gate:**
  1. All 34 API routes verified functional via automated test suites.
  2. Frontend routes and view state verified via interactive browser testing.

### Phase 4: Production Multi-Instance Scalability
- **Goal:** Abstract in-memory state maps into an optional distributed Redis/Upstash store so rate limiting and alert cooldowns persist across restarts and scale across multiple server nodes.
- **Actions:** Item 4.2.
- **Verification Gate:**
  1. Unit tests verifying fallback to `MemoryStore` when Redis is unconfigured.
  2. Integration tests validating multi-request rate limiting with Redis store.

---

## 6. Stop & Approval Gate

In accordance with Round 1 audit instructions:
- **No production files have been deleted, moved, renamed, refactored, or modified.**
- **No dependencies have been installed, updated, or removed.**
- **The system remains 100% untouched and passing all tests.**

**Awaiting your review and explicit approval:**
Please specify which phase(s) or individual item numbers you would like to proceed with for **Round 2 execution**.
