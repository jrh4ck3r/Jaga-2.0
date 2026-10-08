# Jaga Workflow Audit Report

## 1. Audit Information
- **Date & Time**: 2026-10-07 16:50:00 (MYT)
- **Git Branch**: `main`
- **Current Commit Hash**: `5efe0cc`
- **Local Environment**: Windows (Node.js v26.3.0, Express + Vite on port 3000, Supabase PostgreSQL with RLS)
- **Build / Runtime Status**:
  - `tsc --noEmit`: Clean (Exit Code 0)
  - `npm run build`: Clean (Exit Code 0)
  - Standalone Server: Active on `http://127.0.0.1:3000` (PID 26288)

---

## 2. Current Intended Workflow

### Flow A: Physical QR Activation & Onboarding
```
1. Customer buys physical Jaga sticker (e.g. offline store, event, or /shop).
2. Customer scans physical sticker QR (URL: https://jaga.my/s/:identifier).
3. System checks status:
   - If unclaimed: Redirects to /activate?pin=:pin&unactivated=true
4. Customer enters / confirms PIN (JGA-XXXX).
5. Customer registers account or logs in.
6. Customer reviews and accepts PDPA consent policies.
7. Customer enters emergency medical data (blood type, allergies, conditions) and >= 1 emergency contact.
8. Customer subscribes to Jaga Active Protection (RM 3.99 / month).
9. Payment processed (simulated locally, gateway in production).
10. System activates sticker (status = 'activated', profile_id linked).
11. System creates active subscription (status = 'active').
12. Digital QR and public emergency profile (/p/:id) become live 24/7.
```

### Flow B: Web-First Registration then QR Activation
```
1. Customer registers on website (/register).
2. Customer accepts PDPA policies during registration.
3. Customer navigates to Dashboard or /activate.
4. Customer inputs physical sticker PIN.
5. Customer completes profile and activates subscription.
```

---

## 3. Actual Workflow Tested

During live automated and manual testing against the local instance (`http://127.0.0.1:3000`), the following sequence was executed:

1. **PIN Check**: Submitted `POST /api/activate-sticker/check-pin` with unclaimed PIN `JGA-NDBY`.
   - **Result**: Returned HTTP 200 `{ success: true, valid: true, pin: 'JGA-NDBY' }`.
2. **User Registration**: Registered a new account `audit_tester_...@example.com` via client-side Auth.
   - **Result**: User authenticated with access token. Trigger `on_auth_user_created` created `public.users` row.
   - **Database State**: `public.users.pdpa_consent_at` was `NULL`.
3. **Activation Attempt (Without Active Subscription)**:
   - Flow proceeded through wizard:
     - **Step 1 (PDPA)**: Checked both consent checkboxes. Clicked *"Teruskan ke Maklumat Perubatan"*.
     - **Step 2 (Profile)**: Input emergency contact Kak Long (+60123456789). Clicked *"Simpan Draf & Teruskan ke Pembayaran"*.
     - **Step 3 (Payment)**: Clicked *"Bayar & Aktifkan Perlindungan (RM 3.99)"*.
   - **API Request**: `POST /api/activate-with-payment`.
   - **API Response**: **HTTP 400 Bad Request**:
     `{"success": false, "error": "Persetujuan PDPA diperlukan sebelum mengaktifkan pelekat. / PDPA consent is required before activating stickers.", "code": "PDPA_CONSENT_REQUIRED"}`
   - **UI Behavior**: Toast displayed error. User was redirected to `/dashboard`.
   - **Outcome**: **FAILED**. Physical sticker was **NOT** linked (`profile_id` remained `null`, status remained `unclaimed`). Subscription was **NOT** created.
4. **Activation Attempt (With User having `pdpa_consent_at` in DB)**:
   - Explicitly verified an authenticated user whose `users.pdpa_consent_at` had been timestamped in the database.
   - Submitted `POST /api/activate-with-payment`.
   - **Result**: HTTP 200 OK. Sticker status became `activated`, `profile_id` linked, and subscription created with `status: 'active'`.

---

## 4. Workflow Test Results

| Step | Expected Behavior | Actual Behavior | Status |
| :--- | :--- | :--- | :--- |
| **Registration** | Creates Auth user, `public.users` row, and default profile | Created Auth user & profile; `pdpa_consent_at` left `NULL` in Postgres trigger | **FAIL** (Incomplete state) |
| **Login** | Obtains JWT access token and loads user profile | Succeeded, returns JWT access token | **PASS** |
| **Dashboard** | Displays subscription status and profiles | Succeeded, shows warning banner for pending activation | **PASS** |
| **QR PIN Validation** | Validates unclaimed status and formats `JGA-XXXX` | Succeeded via `/api/activate-sticker/check-pin` | **PASS** |
| **PDPA Consent (Wizard)** | User accepts PDPA on Step 1; consent is persisted to DB | User checks boxes, but click **only updates local React state**; zero DB/API persistence | **FAIL** (Critical) |
| **QR Linking (Direct)** | Active subscriber links sticker via `/api/activate-sticker` | Rejects with 400 `PDPA_CONSENT_REQUIRED` if `pdpa_consent_at` is `NULL`; no UI to fix | **FAIL** (Blocker) |
| **QR Linking (With Payment)** | First-time user links sticker via `/api/activate-with-payment` | Rejects with 400 `PDPA_CONSENT_REQUIRED` because Step 1 never saved consent to DB | **FAIL** (Blocker) |
| **Simulated Payment** | Processes test payment in development environment | Succeeded when `pdpa_consent_at` present; gates cleanly in production | **PASS** (Conditional) |
| **Digital QR** | Dashboard renders SVG/PNG QR linking to `/p/:id` | Succeeded; generates high-res QR for activated profiles | **PASS** |
| **Public Emergency Scan** | Visitor scans `/p/:id`, logs scan, dispatches Resend alert | Succeeded; 30-min cooldown active, tap-to-call buttons functional | **PASS** |
| **Shop Purchasing** | New visitor buys physical stickers from `/shop` | **Blocked**: Requires active subscription before allowing physical sticker purchase | **FAIL** (UX/Logic Bug) |

---

## 5. Critical Bugs

### BUG-01: PDPA Acceptance on Activation Wizard is Never Persisted to Server
- **Severity**: **P0 (Launch Blocker)**
- **Reproduction**:
  1. Open `/activate?pin=JGA-XXXX` while logged in.
  2. Complete PIN check. Wizard navigates to `activationStep === 'pdpa'`.
  3. Tick both consent checkboxes (`regConsentMedical`, `regConsentContacts`).
  4. Click *"Teruskan ke Maklumat Perubatan"*.
  5. Fill in profile and click *"Simpan Draf & Teruskan ke Pembayaran"*.
  6. Click *"Bayar & Aktifkan Perlindungan (RM 3.99)"*.
- **Expected Behavior**: Consent accepted in Step 1 is recorded in `public.users.pdpa_consent_at` so `/api/activate-with-payment` succeeds.
- **Actual Behavior**: `handlePdpaConsentProceed()` only executes `setActivationStep('profile')`. No API call is made. When `/api/activate-with-payment` is invoked, the server checks `if (!actingUser.pdpa_consent_at)` and rejects with `400 PDPA_CONSENT_REQUIRED`.
- **Relevant Code**:
  - [src/App.tsx:L1203-L1210](file:///d:/Jaga%202.0/src/App.tsx#L1203-L1210) (`handlePdpaConsentProceed`)
  - [api/index.ts:L716-L723](file:///d:/Jaga%202.0/api/index.ts#L716-L723) (`/api/activate-with-payment`)
- **Evidence**:
  ```json
  POST /api/activate-with-payment HTTP/1.1 -> 400 Bad Request
  {
    "success": false,
    "error": "Persetujuan PDPA diperlukan sebelum mengaktifkan pelekat. / PDPA consent is required before activating stickers.",
    "code": "PDPA_CONSENT_REQUIRED"
  }
  ```
- **Recommended Fix Direction**:
  Either:
  1. Have `/api/activate-with-payment` accept `pdpaConsentConfirmed: boolean` in its request body and update `public.users.pdpa_consent_at = now()` atomically as part of the activation transaction; OR
  2. Add a lightweight endpoint `POST /api/user/pdpa-consent` called when the user clicks *"Teruskan ke Maklumat Perubatan"* in Step 1.

---

### BUG-02: Existing Active Subscribers Cannot Activate Stickers If `pdpa_consent_at` is Missing (Dead End)
- **Severity**: **P0 (Launch Blocker)**
- **Reproduction**:
  1. User has an active subscription (`subscriptions.status = 'active'`).
  2. User's `users.pdpa_consent_at` is `NULL` (e.g. registered before column was populated or created via trigger).
  3. User enters PIN on `/activate` and clicks Activate.
  4. Frontend detects active subscription and immediately calls `POST /api/activate-sticker`.
- **Expected Behavior**: If PDPA consent is missing, user should be directed to the PDPA consent modal/step to accept it.
- **Actual Behavior**: Backend returns `400 PDPA_CONSENT_REQUIRED`. Frontend enters `else` block:
  ```tsx
  setPinStatus('error');
  showToast(actData.error || t.toastErrorGeneric, 'error');
  return;
  ```
  The user is shown an error toast with **no way to consent**, creating an unrecoverable dead end.
- **Relevant Code**:
  - [src/App.tsx:L1156-L1181](file:///d:/Jaga%202.0/src/App.tsx#L1156-L1181) (`handleActivate`)
  - [api/index.ts:L534-L541](file:///d:/Jaga%202.0/api/index.ts#L534-L541) (`/api/activate-sticker`)
- **Recommended Fix Direction**:
  In `src/App.tsx`, if `actData.code === 'PDPA_CONSENT_REQUIRED'`, route the user to `setActivationStep('pdpa')` instead of showing a terminal error toast.

---

### BUG-03: Postgres Trigger `handle_new_user()` Does Not Populate `pdpa_consent_at`
- **Severity**: **P1 (High)**
- **Reproduction**:
  1. User registers via `supabase.auth.signUp()`.
  2. Postgres trigger `on_auth_user_created` fires `public.handle_new_user()`.
- **Expected Behavior**: If consent metadata is passed in `options.data`, or if registration mandates PDPA, the trigger should initialize `pdpa_consent_at`.
- **Actual Behavior**: `handle_new_user()` only inserts `(id, full_name, phone, email)` and leaves `pdpa_consent_at = NULL`. A subsequent client-side upsert in `db.signUp()` attempts to populate it, but if that client request fails or is skipped, the user remains permanently non-consented.
- **Relevant Code**:
  - [supabase_schema.sql:L381-L392](file:///d:/Jaga%202.0/supabase_schema.sql#L381-L392) (`handle_new_user`)
- **Recommended Fix Direction**:
  Update `handle_new_user()` to record `pdpa_consent_at = NOW()` if metadata indicates consent, or handle fallback gracefully server-side.

---

### BUG-04: Sticker Shop Disallows Physical Purchases for Unsubscribed Users
- **Severity**: **P1 (Business Blocker)**
- **Reproduction**:
  1. A new motorcyclist visits `jaga.my/shop` to order a physical helmet sticker (RM 5.00).
  2. User logs in.
  3. User enters address, selects quantity (e.g. 1 sticker), and clicks *"Pesan Sekarang"*.
- **Expected Behavior**: User can order a physical sticker to be shipped to their home.
- **Actual Behavior**: The order is rejected with:
  `"Langganan aktif diperlukan untuk membeli pelekat tambahan. Sila kemas kini langganan anda terlebih dahulu."` /
  `"An active subscription is required to purchase additional stickers."`
- **Relevant Code**:
  - [src/App.tsx:L1333-L1341](file:///d:/Jaga%202.0/src/App.tsx#L1333-L1341) (`handleShopCheckout`)
  - [api/index.ts:L1431-L1445](file:///d:/Jaga%202.0/api/index.ts#L1431-L1445) (`/api/shop/checkout`)
- **Analysis**:
  Physical stickers are meant to be sold first, so the user receives the physical item and PIN, and *then* activates their RM 3.99/mo subscription upon receiving the sticker. Requiring an active digital subscription *before* purchasing physical hardware prevents initial hardware sales.
- **Recommended Fix Direction**:
  Permit sticker purchases without requiring an active digital subscription; the subscription gate should only apply when activating the sticker.

---

## 6. PDPA Consent Deep-Dive

### Why Accepting PDPA Fails to Register the QR:
1. **The Architecture Gap**:
   - In Migration v11 / Step 4 hardening, the backend added a strict security rule in [api/index.ts](file:///d:/Jaga%202.0/api/index.ts#L535):
     ```ts
     if (!actingUser.pdpa_consent_at) {
       return res.status(400).json({ code: 'PDPA_CONSENT_REQUIRED' });
     }
     ```
   - This check runs in both `/api/activate-sticker` and `/api/activate-with-payment`.
   - However, the frontend activation wizard (`activationStep === 'pdpa'`) was implemented as a pure client-side step progression without an API payload.
2. **Missing State Transition**:
   - Step 1 checks checkboxes -> Click sets `activationStep = 'profile'`.
   - Step 2 fills form -> Click sets `activationStep = 'payment'` and calls `db.updateProfileAndContacts` (touches `profiles`, touches `emergency_contacts`, ignores `users`).
   - Step 3 submits payment -> Calls `/api/activate-with-payment` with `{ pin, userId, profileId, paymentMethod }`.
   - **Notice**: Neither `db.updateProfileAndContacts` nor `/api/activate-with-payment` ever sends or writes `pdpa_consent_at`.
3. **The Result**:
   - A user who accepts PDPA on screen is still recorded as `pdpa_consent_at: null` in PostgreSQL.
   - The server rejects the payment and sticker linking.
   - The user is redirected back to the dashboard with an error message accusing them of not consenting to PDPA.

---

## 7. Subscription Investigation

1. **How Subscription Currently Works**:
   - Subscriptions live in `public.subscriptions` with columns:
     - `user_id`: UUID (Primary / Unique foreign key to `users.id`)
     - `status`: `'active'` | `'past_due'` | `'cancelled'`
     - `current_period_end`: ISO Timestamp (set to `Date.now() + 30 days`)
     - `past_due_since`: Timestamp for 14-day grace period
     - `monthly_amount`: Defaults to `3.99`
2. **Simulated Payment Gate**:
   - Handled via `isSimulatedPaymentAllowed()` in [api/index.ts:L209](file:///d:/Jaga%202.0/api/index.ts#L209):
     ```ts
     function isSimulatedPaymentAllowed(): boolean {
       if (process.env.NODE_ENV === 'production' && process.env.ALLOW_SIMULATED_PAYMENTS !== 'true') {
         return false;
       }
       return true;
     }
     ```
   - In local development (`NODE_ENV !== 'production'`), clicking *"Bayar & Aktifkan"* simulates an immediate FPX / Card confirmation, upserts `public.subscriptions` with `status: 'active'`, and links the sticker.
   - In production, it cleanly returns HTTP 503 until a live gateway (e.g. CHIP) is integrated.

---

## 8. Physical QR & PIN Lifecycle Investigation

1. **Generation**:
   - Admin generates offline batches via `POST /api/admin/stickers/generate` (`JGA-XXXX`).
   - PIN characters use unambiguous alphanumeric characters: `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (omits `0`, `O`, `1`, `I`).
2. **Resolution**:
   - QR sticker encodes URL: `https://jaga.my/s/JGA-XXXX`.
   - Endpoint `GET /s/:identifier`:
     - If sticker is `unclaimed`: 302 redirects to `/activate?pin=JGA-XXXX&unactivated=true`.
     - If sticker is `activated`: 302 redirects to `/p/:profileId`.
     - If sticker is `disabled`: Returns 410 Gone / deactivation notice.
3. **Re-use & Security**:
   - Both `/api/activate-sticker` and `/api/activate-with-payment` verify `sticker.status === 'unclaimed'`.
   - Once activated, attempting to activate the same PIN from another account returns `400 "Pelekat ini telah pun diaktifkan"`.
   - Prevents sticker hijacking and double-claiming.

---

## 9. Security & Data Integrity Findings

| Area | Status | Notes |
| :--- | :--- | :--- |
| **PIN Guessing / Enumeration** | Protected | `stickers` table RLS forbids anon `SELECT`; client cannot query random PINs directly. |
| **DOM Phone Scraping** | Protected | Public profile renders `href="tel:..."` tap-to-call targets; contact numbers are never rendered in raw DOM text nodes. |
| **Emergency Contact RLS** | Hardened | `emergency_contacts` table has zero public policies; public card reads contacts via backend service key proxy. |
| **Admin Route Security** | Hardened | Non-admin requests to `/api/admin/*` fail-closed with HTTP 404 (prevents endpoint discovery). |
| **Scan Abuse & Spam** | Protected | 30-minute cooldown window prevents email flooding on repeated scans. |

---

## 10. User Experience (UX) Findings

1. **Redundant PDPA Consent**:
   - A user who signs up on `/register` must check the 2 PDPA checkboxes.
   - When redirected to `/activate`, they are forced to check the 2 PDPA checkboxes again in Step 1.
2. **Missing "Pending Activation" Recovery Modal**:
   - If a user exits Step 3 (Payment), the dashboard displays a banner: *"Pengaktifan Belum Selesai"*.
   - Clicking *"Selesaikan Pengaktifan"* jumps directly to Step 3 (Payment), which fails if Step 1 PDPA was not saved.
3. **Confusing Error Message on Activation Failure**:
   - When payment activation fails due to missing consent, the user sees: *"Persetujuan PDPA diperlukan sebelum mengaktifkan pelekat"*.
   - Because they already ticked the boxes in Step 1, this message creates significant confusion.

---

## 11. Recommended Fix Order

### P0 — Launch Blockers (Must fix before launch)
1. **Fix PDPA Persistence in Activation**:
   - Ensure `POST /api/activate-with-payment` and `POST /api/activate-sticker` either accept `pdpaConsentConfirmed: true` in the request payload and update `public.users.pdpa_consent_at`, OR add a dedicated consent persistence call when clicking *"Teruskan ke Maklumat Perubatan"*.
2. **Add PDPA Fallback for Existing Subscribers**:
   - In `handleActivate`, if the server returns `code: 'PDPA_CONSENT_REQUIRED'`, route the user to `setActivationStep('pdpa')` instead of showing a terminal error toast.

### P1 — Important Before Public Release
3. **Allow Physical Sticker Shop Orders for New Users**:
   - Remove the `subscription?.status === 'active'` check on `/api/shop/checkout` and `/shop` so new customers can order hardware tags.
4. **Update Postgres `handle_new_user()` Trigger**:
   - Ensure user rows created via database triggers default `pdpa_consent_at = NOW()` when registered through the official registration modal.

### P2 — Polish & UX Optimization
5. **Streamline Dual PDPA Checkboxes**:
   - If the user already agreed to PDPA during registration in the same session, auto-check the boxes or summarize them on Step 1.

---

## 12. Files Inspected

- [src/App.tsx](file:///d:/Jaga%202.0/src/App.tsx) (Activation wizard, auth handlers, dashboard state)
- [src/lib/db.ts](file:///d:/Jaga%202.0/src/lib/db.ts) (Client Supabase authentication and user upserts)
- [src/lib/translations.ts](file:///d:/Jaga%202.0/src/lib/translations.ts) (Bilingual validation messages and labels)
- [src/types.ts](file:///d:/Jaga%202.0/src/types.ts) (User, Profile, Sticker, Subscription interfaces)
- [api/index.ts](file:///d:/Jaga%202.0/api/index.ts) (`/api/activate-sticker`, `/api/activate-with-payment`, `/api/shop/checkout`)
- [server.ts](file:///d:/Jaga%202.0/server.ts) (Express server runtime and routing)
- [supabase_schema.sql](file:///d:/Jaga%202.0/supabase_schema.sql) (Database schema, RLS policies, `handle_new_user` trigger)

---

## 13. Files Modified

> **No application source files were modified.**  
> This task was executed strictly as a non-destructive audit. The only file created is this diagnostic report: `JAGA_WORKFLOW_AUDIT_REPORT.md`.

---

## 14. Final Verdict

### **NOT READY**

**Verdict Rationale**:  
While the core architecture (Express API, Supabase RLS, QR resolver `/s/:id`, and public emergency view `/p/:id`) is technically robust, the primary user onboarding and activation funnel has a **critical launch-blocking defect (BUG-01 & BUG-02)**:  
Users who purchase a physical sticker and go through the activation wizard cannot activate their sticker because the wizard fails to persist their PDPA consent to the database, causing the server to reject the activation request with `400 PDPA_CONSENT_REQUIRED`. Additionally, new customers cannot purchase physical stickers from the `/shop` page because checkout is gated behind an active subscription (BUG-04).  

Once the P0 PDPA persistence fixes are applied, the platform will be in a **READY WITH FIXES** state.
