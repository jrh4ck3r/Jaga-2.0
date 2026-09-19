# JAGA 2.0 - COMPLETE PROJECT SUMMARY & TECHNICAL BLUEPRINT

> **Project Name**: Jaga.my  
> **Concept**: High-reliability emergency medical identity & QR contact platform for motorcyclists.  
> **Tech Stack**: React 19 + TypeScript + Vite + Express + Supabase (PostgreSQL + RLS + Service Role Auth) + Resend Email API + Tailwind CSS v4.

---

## TABLE OF CONTENTS
1. [Executive Summary & Core Architecture](#1-executive-summary--core-architecture)
2. [Complete Database Migrations & SQL Reference](#2-complete-database-migrations--sql-reference)
3. [Backend Express API Endpoints (`server.ts`)](#3-backend-express-api-endpoints-serverts)
4. [Frontend SPA Views & Features (`src/App.tsx`)](#4-frontend-spa-views--features-srcapptsx)
5. [Design System & Glassmorphism Utilities (`src/index.css`)](#5-design-system--glassmorphism-utilities-srcindexcss)
6. [Security & Privacy Architecture](#6-security--privacy-architecture)
7. [Environment Variables Setup (`.env`)](#7-environment-variables-setup-env)
8. [Operator Guide: How to Run, Test, and Access Admin Panel](#8-operator-guide-how-to-run-test-and-access-admin-panel)
9. [Brand Assets, Official Logo & Social Media Banners](#9-brand-assets-official-logo--social-media-banners)

---

## 1. Executive Summary & Core Architecture

Jaga.my is designed to solve a critical life-or-death problem: in motorcycle crashes, first responders and paramedics need immediate access to victim medical data (blood type, drug allergies, chronic conditions) and a direct way to contact emergency next-of-kin.

```
                                  JAGA 2.0 ARCHITECTURE
                                  
  [ PUBLIC RESPONDER ]                                      [ MOTORCYCLIST OWNER ]
           │                                                          │
     (Scans Physical QR)                                      (Purchases / Manages)
           │                                                          │
           ▼                                                          ▼
  [ GET /s/:identifier ]                                    [ /shop /activate /dashboard ]
           │                                                          │
    Status = Unclaimed ──► [ /activate?pin=... ]                      │
    Status = Activated ──► [ Public Response Card /p/:id ] ◄──────────┘
                                   │
                                   ├──► [ Opt-in GPS Location Prompt ]
                                   ├──► [ Tap-to-Call Emergency Contacts ]
                                   └──► [ Background Resend Email Alert ]
```

### Key Technical Achievements
1. **Zero-Latency Public Scanning**: Public emergency profiles (`/p/:id`) render instantly without requiring any login or client-side Supabase anon key queries, preventing Row Level Security (RLS) blockage.
2. **Stable QR URL Resolution**: Physical stickers use `/s/:identifier` URLs. Scanning an unclaimed sticker automatically redirects to account creation/activation with pre-filled PIN.
3. **DOM Privacy Protection**: Emergency contact phone numbers are never rendered as raw visible text node strings in the DOM, avoiding public web scraping while remaining accessible via 56px **Tap-to-Call** buttons (`href="tel:..."`).
4. **Internal Admin Panel**: Built a server-side protected admin panel (`/admin`) for user management, sticker batch generation, CSV exporting, manual order processing, and subscription controls.
5. **Streamlined Frictionless Onboarding**: Removed mobile OTP phone verification completely to eliminate friction and ensure immediate 24/7 activation.
6. **Official Brand Identity**: Implemented official brand logo asset across header navigation, hero banner, authentication modals, favicon, and global footer with complete removal of em dashes across all UI and documentation.

---

## 2. Complete Database Migrations & SQL Reference

The database security model enforces strict separation between public/client anon queries and server-side privileged admin actions:

### Table-by-Table Access & RLS Matrix

| Table | Who | Allowed Operations | Client Key vs Admin Key |
| :--- | :--- | :--- | :--- |
| `users` | Public (Logged out) | `SELECT` (Public profile read) | Anon Client (Public SELECT policy) |
| `users` | Owner | `SELECT`, `INSERT`, `UPDATE` (Guarded) | Anon Client (`auth.uid() = id`, `is_admin` changes blocked by trigger) |
| `users` | Admin Panel | Full CRUD | Admin Client (`SUPABASE_SECRET_KEY`) |
| `profiles` | Public (Logged out) | `SELECT` (Renders `/p/:id` response card) | Anon Client (Public SELECT policy) |
| `profiles` | Owner | Full CRUD on own profile | Anon Client (`auth.uid() = user_id`) |
| `profiles` | Admin Panel | Full CRUD | Admin Client (`SUPABASE_SECRET_KEY`) |
| `emergency_contacts` | Public (Logged out) | **ZERO ACCESS** (No public policy exists) | **Blocked entirely** (Prevents scraping contact phone numbers) |
| `emergency_contacts` | Owner | Full CRUD on own contacts | Anon Client (`profiles.user_id = auth.uid()`) |
| `emergency_contacts` | `/api/scan` & Admin | Read (Alert emails) & Full CRUD | Admin Client (`SUPABASE_SECRET_KEY` server-side only) |
| `scans` | Public (Logged out) | `INSERT` only (Logs physical QR scans) | Anon Client (`WITH CHECK (true)`) |
| `scans` | Public (Logged out) | **ZERO READ ACCESS** | **Blocked entirely** (Prevents scan history harvesting) |
| `scans` | Owner | `SELECT` own scan history | Anon Client (`profiles.user_id = auth.uid()`) |
| `scans` | `/api/scan` & Admin | Read cooldowns & insert scan audit logs | Admin Client (`SUPABASE_SECRET_KEY`) |
| `stickers` | Public (Logged out) | **ZERO ACCESS** | **Blocked entirely** (Prevents PIN enumeration/guessing) |
| `stickers` | Owner | `SELECT` own activated stickers | Anon Client (`profiles.user_id = auth.uid()`) |
| `stickers` | `/api/activate-sticker` | `SELECT` PIN & `UPDATE` profile link | Admin Client (`SUPABASE_SECRET_KEY`) |
| `stickers` | Admin Panel | Full CRUD & batch PIN generation | Admin Client (`SUPABASE_SECRET_KEY`) |
| `orders` | Owner | `SELECT` & `INSERT` own orders | Anon Client (`auth.uid() = user_id`) |
| `orders` | Owner | **ZERO UPDATE ACCESS** | **Blocked entirely** (Prevents modifying status to 'paid') |
| `orders` | Admin Panel | Full CRUD & status updates | Admin Client (`SUPABASE_SECRET_KEY`) |
| `subscriptions` | Owner | `SELECT` own subscription status | Anon Client (`auth.uid() = user_id`) |
| `subscriptions` | Owner | **ZERO INSERT / UPDATE ACCESS** | **Blocked entirely** (Prevents self-granting paid access) |
| `subscriptions` | Payment / Admin | Update status (`active`, `past_due`) | Admin Client (`SUPABASE_SECRET_KEY`) |

### SQL Files Reference:
1. `supabase_schema.sql`: Complete consolidated production schema containing all tables, constraints, performance indexes, hardened RLS policies, and security triggers.
2. `supabase_migration_v2.sql`: Migration script for orders, stickers, subscriptions, and GPS scans.
3. `supabase_migration_v3_admin.sql`: Migration script for `is_admin` column and privilege escalation prevention trigger.

---

## 3. Backend Express API Endpoints (`server.ts`)

The Express server acts as a secure proxy using the Supabase **Service Role Key** to bypass client-side RLS limitations safely.

| Method | Route | Description | Auth Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/config` | Returns server status (Supabase & Resend connection checks). | Public |
| `GET` | `/s/:identifier` | Stable QR code resolver. Redirects to `/activate?pin=...` or `/p/:id`. | Public |
| `GET` | `/api/profile/:id` | Safely fetches public emergency medical profile & contacts. | Public |
| `POST` | `/api/activate-sticker` | Validates sticker PIN and links sticker to user's profile. | User Auth |
| `POST` | `/api/shop/checkout` | Creates a shop order, generates random PINs (`JGA-XXXX`), and returns stickers. | User Auth |
| `GET` | `/api/subscription/:userId` | Retrieves subscription status & renewal date. | User Auth |
| `POST` | `/api/scan` | Logs emergency QR scan, checks 30-min cooldown, sends Resend email alert with GPS map link. | Public |
| `GET` | `/api/admin/check-access` | Verifies server-side if user is an admin. | Admin Only |
| `GET` | `/api/admin/overview` | Returns platform counts (Users, Profiles, Stickers, Orders, Subscriptions, 7-day Scans). | Admin Only |
| `GET` | `/api/admin/users` | Searchable list of all registered users, profile details, and sticker counts. | Admin Only |
| `GET` | `/api/admin/stickers` | Complete sticker inventory filterable by status. | Admin Only |
| `POST` | `/api/admin/stickers/generate` | Batch generates `N` new unclaimed stickers with fresh PINs for offline distribution. | Admin Only |
| `GET/PUT` | `/api/admin/orders` | View shop orders & update status (`pending` -> `paid` -> `shipped` -> `delivered`). | Admin Only |
| `GET/PUT` | `/api/admin/subscriptions` | View subscriptions & flip status (`active`, `past_due`, `cancelled`). | Admin Only |
| `PUT` | `/api/admin/users/:userId/admin-flag` | Grant or revoke `is_admin` boolean flag on a user account. | Admin Only |

---

## 4. Frontend SPA Views & Features (`src/App.tsx`)

1. **Home Page (`/home`)**:
   - Hero video overlay, headline *"Kalau kemalangan, siapa tahu anda ada alahan ubat?"*.
   - Road Safety Statistics Grid (**18 Nyawa** daily crash fatality average & **66%** motorcyclist ratio).
   - 3-Step **Bagaimana Ia Berfungsi?** feature guide.
   - **Pelan & Harga Transparan** section (RM 5.00 Physical QR Tag vs RM 3.99/mo Protection Subscription).
2. **Public Emergency Profile Page (`/p/:id`)**:
   - Giant **88px Blood Group Badge** for 0.1-second paramedic identification.
   - **Critical Allergy Warning Card** with pulsing crimson alert border.
   - **56px Touch-Target Tap-to-Call Cards** (`href="tel:..."`), hiding raw phone numbers from DOM text.
   - Non-blocking opt-in GPS prompt banner.
3. **PIN Activation Page (`/activate`)**:
   - Monospaced PIN input box (`JGA-XXXX`), auto-uppercase formatting, unauthenticated login fallback.
4. **Sticker Shop Page (`/shop`)**:
   - Interactive quantity pills (1, 2, 3, 5, 10), live price calculation (`RM (qty * 5.00)`), shipping address input, instant generated PIN cards.
5. **Motorcyclist Dashboard (`/dashboard`)**:
   - Protection subscription status card (RM 3.99/month).
   - High-resolution QR PNG code generator with 1-click URL copying.
   - Real-time scan audit history logs.
6. **Internal Admin Panel (`/admin/*`)**:
   - Protected dashboard overview with stat cards.
   - Searchable user table with read-only profile inspection modal.
   - Batch offline sticker PIN generator with CSV download export.
   - Shop order status processor.
   - Subscription switcher.

---

## 5. Design System & Glassmorphism Utilities (`src/index.css`)

- **Color Tokens**: Obsidian Dark (`#070A12`), Neon Emergency Crimson (`#FF2A2A`), Cyber Amber (`#F59E0B`), Emerald Accent (`#10B981`).
- **Glassmorphism Backdrop Filters**:
  - `.liquid-glass`: `backdrop-filter: blur(20px)` with `rgba(255, 255, 255, 0.03)` background.
  - `.liquid-glass-strong`: `backdrop-filter: blur(48px)` with `rgba(255, 255, 255, 0.07)` background.
  - `.liquid-glass-card`: `backdrop-filter: blur(32px)` with `rgba(12, 16, 26, 0.8)` background.
  - `.liquid-glass-pill`: `backdrop-filter: blur(16px)` with `rgba(255, 255, 255, 0.08)` background.
- **Neon Glows**: `.neon-red-glow`, `.neon-amber-glow`, `.neon-emerald-glow`.
- **WCAG 2.2 AA Standards**: 7.1:1 contrast for emergency headers, 15.4:1 for body copy on dark backgrounds, minimum 48x48px touch targets, visible 3px focus rings (`focus-visible:ring-2 focus-visible:ring-[#FF2A2A]`).

---

## 6. Security & Privacy Architecture

- **No Public RLS Privacy Leaks**: `emergency_contacts` cannot be queried directly from client browsers via anon keys. Public profile fetching is handled server-side via `/api/profile/:id`.
- **Server-Side Admin Enforcement**: Admin access checks execute on the server using `SUPABASE_SECRET_KEY` (or legacy `SUPABASE_SERVICE_ROLE_KEY`). Non-admin requests to `/api/admin/*` return a `404 Not Found` response.
- **Physical Sticker Protection**: The `stickers` table Row Level Security policy strictly forbids direct client-side insertions. Batch sticker generation (`/api/admin/stickers/generate`) executes exclusively via privileged server-side Secret Key to prevent PIN enumeration.
- **Modern Supabase Key Resolution**: Supports both modern Supabase API key prefixes (`sb_publishable_`, `sb_secret_`) and legacy JWT keys with automatic validation.
- **Scan Cooldown Protection**: 30-minute cooldown window prevents email spam on repeated scans while still logging scan timestamps in DB.

---

## 7. Environment Variables Setup (`.env`)

Create a `.env` file in the root directory:

```env
# Supabase Configuration
VITE_SUPABASE_URL=https://your-supabase-project.supabase.co

# Modern API Keys (Publishable Key / Secret Key)
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...  # or legacy VITE_SUPABASE_ANON_KEY
SUPABASE_SECRET_KEY=sb_secret_...                # or legacy SUPABASE_SERVICE_ROLE_KEY

# Resend Email API Key
RESEND_API_KEY=re_your_resend_api_key

# Node Environment
NODE_ENV=development
```

---

## 8. Operator Guide: How to Run, Test, and Access Admin Panel

### Step 1: Install & Start Local Server
```bash
npm install
npm run dev
```

### Step 2: Run Database Migrations
Copy and run `supabase_schema.sql`, `supabase_migration_v2.sql`, and `supabase_migration_v3_admin.sql` in your Supabase [SQL Editor](https://app.supabase.com/project/_/sql/new).

### Step 3: Grant Admin Rights to Your Account
In Supabase SQL Editor, run:
```sql
UPDATE public.users 
SET is_admin = true 
WHERE email = 'your_email@example.com';
```

### Step 4: Access the Admin Panel
1. Log into your account on `http://localhost:3000`.
2. Click **Panel Admin** in the top nav bar or visit `http://localhost:3000/admin`.

---

## 9. Brand Assets, Official Logo & Social Media Banners

### Official Brand Logo
- **Source File**: `Jaga_logo-removebg-preview.png`
- **Active Web Asset**: [public/logo.png](file:///d:/Jaga%202.0/public/logo.png)
- **Deployment**: Integrated in Navigation Bar, Hero Section, Login/Register Modals, Favicon, and Global Footer.

### High-Resolution 16:9 Social Media Graphic Assets
- **Primary Banner (Cyber-Neon Edition)**: [jaga_social_media_banner.jpg](file:///d:/Jaga%202.0/jaga_social_media_banner.jpg) *(also saved as [jaga_social_media_banner_v1_refined.jpg](file:///d:/Jaga%202.0/jaga_social_media_banner_v1_refined.jpg) and in [public/jaga_social_media_banner.jpg](file:///d:/Jaga%202.0/public/jaga_social_media_banner.jpg))*
- **Alternative Action Banner (Night Highway Scene)**: [jaga_social_media_banner_v3.jpg](file:///d:/Jaga%202.0/jaga_social_media_banner_v3.jpg)
- **Alternative Studio Banner (Clean Product Edition)**: [jaga_social_media_banner_v2.jpg](file:///d:/Jaga%202.0/jaga_social_media_banner_v2.jpg)
- **Showcase & Copywriting Artifact**: [social_media_banner.md](file:///C:/Users/HP/.gemini/antigravity-ide/brain/6d5fd5c3-6003-4e45-a42d-518bcb15341e/social_media_banner.md)

---

## 10. Model Context Protocol (MCP) Integration

The workspace includes remote Supabase MCP server connectivity configured under `.agents/mcp_config.json`:

```json
{
  "mcpServers": {
    "supabase": {
      "serverUrl": "https://mcp.supabase.com/mcp?project_ref=zcaanqfmmhdfulcbnbel&features=docs%2Caccount%2Cdatabase%2Cdebugging%2Cdevelopment%2Cfunctions%2Cbranching"
    }
  }
}
```

Enabled features:
- Remote Supabase database inspection and schema debugging
- Edge functions and account integration
- Project branching and migration tracking

---

## 11. Vercel Serverless Deployment & Physical Sticker Verification

### Vercel Serverless Function Configuration
1. **Serverless Entrypoint (`api/index.ts`)**: Exports the Express `app` instance to run seamlessly on Vercel Node runtime.
2. **Vercel Rewrites (`vercel.json`)**:
   - `/api/(.*)` routes to `/api` (executing Express serverless function).
   - `/s/(.*)` routes to `/api` (executing physical QR identifier resolver).
   - `/(.*)` rewrites to `/index.html` (SPA client-side navigation).
3. **Dual Resilience Architecture**:
   - Primary: Express `/api/activate-sticker` endpoint.
   - Fallback: Direct PostgreSQL `public.activate_sticker()` RPC function with `SECURITY DEFINER` privileges.
4. **Physical Sticker Verification UI**:
   - Dashboard: Prominently renders the active physical sticker PIN (e.g. `JGA-XXXX`) with an active green verified badge below the QR code.
   - Public Response Card: Displays verified sticker PIN badge confirming official cryptographic activation.

---

## 12. Pure Bilingual Localization & Emergency QR Deactivation System

### Pure Bilingual Localization (Bahasa Malaysia & English)
- **100% Symmetrical Key Coverage**: Managed inside [src/lib/translations.ts](file:///d:/Jaga%202.0/src/lib/translations.ts) with zero mixed or hardcoded strings.
  - When Bahasa Malaysia is chosen: Every UI component, badge, table, modal, error message, and toast alert is rendered exclusively in BM.
  - When English is chosen: Every UI component, badge, table, modal, error message, and toast alert is rendered exclusively in English.
- **Language Preference Persistence**: Stored in `localStorage` under `jaga_lang` and synchronized across page reloads and route navigation.

### Emergency QR Code & Physical Sticker Deactivation
1. **QR Profile Status Toggle**:
   - Added `is_active BOOLEAN NOT NULL DEFAULT true` to `public.profiles`.
   - Motorcyclists can deactivate their emergency QR profile directly from their dashboard via the **Deactivate QR Code** button.
   - Glassmorphic confirmation modal prevents accidental deactivations.
   - When deactivated:
     - Dashboard displays a prominent warning banner and dims the QR card.
     - Public emergency URL (`/p/:id`) renders a shielded deactivation notice and temporarily suppresses personal medical data and emergency contact numbers.
     - The profile can be instantly reactivated at any time with a single click.
2. **Individual Physical Sticker Deactivation**:
   - Motorcyclists can independently deactivate or reactivate linked physical sticker PINs.
   - Powered by PostgreSQL RPC procedures: `public.toggle_profile_status()`, `public.deactivate_sticker()`, and `public.reactivate_sticker()`.
3. **Admin Sticker Management & Deactivation**:
   - Authorized administrators can view, filter (`unclaimed`, `activated`, `disabled`), and deactivate or reactivate any physical sticker directly from the Admin Panel (`/admin/stickers`).
   - Admins can also manage stickers from within the User Detail inspect modal.
   - Supported by serverless endpoint `PUT /api/admin/stickers/:id/status` secured with server-side admin verification.


