# JAGA POST-FIX SECURITY + WORKFLOW AUDIT REPORT
## Audit Round 2 — Post-Fix Verification & Launch Readiness Reassessment

- **Audit Date & Time**: 2026-10-07 18:25:00 (MYT / UTC+8)
- **Target Repository**: Jaga 2.0 (`jaga.my`)
- **Git Branch**: `main`
- **Commit Hash Tested**: `5efe0cc23febd3c627597fec2db222e33ed80181` (with surgical working-tree fixes for BUG-01, BUG-02, BUG-04)
- **Environment**: Node.js v26.3.0, Express Serverless API (`/api`), Vite SPA Frontend, Supabase PostgreSQL with RLS
- **Audit Type**: Non-Destructive Post-Fix Security & Operational Audit (Audit Only — Zero Code Modifications)
- **Previous Baseline Score**: **59 / 100** (`JAGA_WORKFLOW_AUDIT_REPORT.md`)
- **Current Audit Score**: **65 / 100** (+6 points)
- **Launch Readiness Status**: **NOT READY**
- **Final Launch Approval Verdict**: **NO**

---

## 1. Executive Summary

A comprehensive post-fix audit was conducted on the current Jaga codebase approximately one week prior to public commercial launch in Malaysia. This audit independently examined the resolution of three recently applied critical fixes (**BUG-01**, **BUG-02**, **BUG-04**), re-audited previous architectural findings (**F-01 through F-12**), evaluated runtime API behaviors, verified database access patterns and Supabase Row-Level Security (RLS), and assessed mobile responsiveness, SEO protection, and legal compliance.

### High-Level Summary of Findings:
1. **Surgical Fixes Verified**:
   - **BUG-01 (PDPA Consent Persistence)**: **CLOSED**. `POST /api/user/pdpa-consent` exists, enforces server-side JWT authentication via `verifyUserServer`, correctly updates `users.pdpa_consent_at`, `pdpa_consent_version='1.0'`, `pdpa_consent_lang`, and records audit entries in `user_consents`.
   - **BUG-02 (Existing User Consent Dead End)**: **CLOSED**. When `POST /api/activate-sticker` encounters a user with missing PDPA consent (`code: 'PDPA_CONSENT_REQUIRED'`), the frontend preserves the entered PIN and draft data, transitions to `activationStep = 'pdpa'`, and upon consent automatically resumes direct sticker activation for active subscribers without requiring redundant payments.
   - **BUG-04 (Shop Subscription Gating)**: **CLOSED**. `POST /api/shop/checkout` has completely decoupled physical hardware purchases from digital subscriptions. Unsubscribed or lapsed authenticated users can purchase physical QR stickers. Stickers are initialized as `unclaimed` with `profile_id: NULL` and `order_id` correctly linked.

2. **Persistent Launch Blockers (P0 Issues)**:
   - **F-03 (Critical Data Exposure)**: **OPEN**. `GET /api/profile/:id` queries `users.select('id, full_name, phone, email, created_at')` and returns `user: { phone, email }` in the public JSON response payload to unauthenticated callers. While the React UI displays only `full_name`, the account owner's private phone number and email are exposed to network inspection, violating the Malaysian Personal Data Protection Act 2010 (PDPA).
   - **F-05 (Missing Account Recovery)**: **OPEN**. No "Forgot Password" or password reset mechanism exists. Any customer who forgets their credentials is permanently locked out of their emergency profile.
   - **F-07 (Search Engine Indexing Risk)**: **OPEN**. `robots.txt` does not exist, and public profile pages (`/p/:id`) lack `<meta name="robots" content="noindex, nofollow">` tags, creating a critical risk of indexing motorcyclists' private medical conditions on Google/Bing.
   - **F-04 (RLS Fallback Asymmetry)**: **OPEN**. Direct client-side database queries for `emergency_contacts` fail-closed under RLS for anonymous callers. If the `/api/profile/:id` serverless endpoint is degraded or times out, the emergency card renders zero contacts.

---

## 2. Audit Scope & Methodology

This audit was conducted strictly under non-destructive guidelines:
- **Zero Modifications**: No source code, database schemas, environment variables, or package dependencies were altered.
- **Static & Dynamic Analysis**: Direct inspection of `api/index.ts`, `src/App.tsx`, `src/lib/db.ts`, `src/lib/translations.ts`, `server.ts`, `supabase_schema.sql`, and production bundle artifacts in `dist/`.
- **Scope Matrix**:
  - API endpoint contracts and JWT extraction
  - PIN generation, entropy, and brute-force resistance
  - Supabase RLS policies and service-role privilege boundaries
  - End-to-end customer onboarding and hardware activation flows
  - Mobile responsiveness across 390px, 430px, 768px, and desktop viewports
  - Performance profiling of production bundles

---

## 3. Previous Baseline Summary

| Parameter | Previous Audit (`JAGA_WORKFLOW_AUDIT_REPORT.md`) | Current Post-Fix Baseline |
| :--- | :--- | :--- |
| **Audit Date** | 2026-10-07 16:50:00 MYT | 2026-10-07 18:25:00 MYT |
| **Score** | 59 / 100 | **65 / 100** |
| **Status** | NOT READY | **NOT READY** |
| **Core Blocker 1** | BUG-01: PDPA consent lost in React state | Resolved (`POST /api/user/pdpa-consent`) |
| **Core Blocker 2** | BUG-02: Existing subscribers permanently stuck | Resolved (PDPA step routing & activation resume) |
| **Core Blocker 3** | BUG-04: Hardware purchase blocked without sub | Resolved (Decoupled checkout from subscription) |
| **Open P0s** | F-01, F-02, F-03, F-04, F-05, F-07 | F-03, F-04, F-05, F-07 remain OPEN |

---

## 4. BUG-01 Post-Fix Verification

### Requirements Verification Checklist:
1. **Endpoint Exists**: **CONFIRMED**. Defined at [api/index.ts:L524](file:///d:/Jaga%202.0/api/index.ts#L524) as `api.post('/user/pdpa-consent', verifyUserServer, ...)`.
2. **Requires Authenticated User**: **CONFIRMED**. Protected by `verifyUserServer` middleware.
3. **Unauthenticated Returns 401**: **CONFIRMED**. Missing or malformed Bearer token triggers HTTP 401 (`api/index.ts:L186-L188`).
4. **Identity from Verified JWT**: **CONFIRMED**. Uses `(req as any).user.id` derived via `supabase.auth.getUser(token)` ([api/index.ts:L526-L527](file:///d:/Jaga%202.0/api/index.ts#L526-L527)).
5. **No Client userId Spoofing**: **CONFIRMED**. Body parameter `userId` is ignored; update query targets `eq('id', actingUser.id)`.
6. **`pdpa_consent_at` Persisted**: **CONFIRMED**. Explicitly written via `supabase.from('users').update({ pdpa_consent_at: now })` ([api/index.ts:L537](file:///d:/Jaga%202.0/api/index.ts#L537)).
7. **`pdpa_consent_version` Persisted**: **CONFIRMED**. Written as `'1.0'` ([api/index.ts:L538](file:///d:/Jaga%202.0/api/index.ts#L538)).
8. **`pdpa_consent_lang` Persisted**: **CONFIRMED**. Sanitized to `'bm'` or `'en'` ([api/index.ts:L539](file:///d:/Jaga%202.0/api/index.ts#L539)).
9. **`emergency_contact_consent_at` Persisted**: **CONFIRMED**. Timestamped simultaneously ([api/index.ts:L540](file:///d:/Jaga%202.0/api/index.ts#L540)).
10. **Not Automatically Granted at Registration**: **CONFIRMED**. Postgres trigger `handle_new_user()` in [supabase_schema.sql:L384-L390](file:///d:/Jaga%202.0/supabase_schema.sql#L384-L390) leaves `pdpa_consent_at = NULL`.
11. **Frontend Awaits Persistence**: **CONFIRMED**. In [src/App.tsx:L1228-L1242](file:///d:/Jaga%202.0/src/App.tsx#L1228-L1242), `handlePdpaConsentProceed` awaits `POST /api/user/pdpa-consent` before updating state or advancing.
12. **API Failure Traps Safely**: **CONFIRMED**. If the network or server fails, an error toast is displayed and `activationStep` remains `'pdpa'` ([src/App.tsx:L1288-L1291](file:///d:/Jaga%202.0/src/App.tsx#L1288-L1291)).
13. **Bypass Resistance**: **CONFIRMED**. Backend activation routes (`/api/activate-sticker` and `/api/activate-with-payment`) enforce `if (!actingUser.pdpa_consent_at) return 400 PDPA_CONSENT_REQUIRED`.
14. **Version Alignment**: **CONFIRMED**. Version string `'1.0'` corresponds directly to the bilingual consent declarations defined in [src/lib/translations.ts:L400-L401](file:///d:/Jaga%202.0/src/lib/translations.ts#L400-L401) and [L909-L910](file:///d:/Jaga%202.0/src/lib/translations.ts#L909-L910).

### Classification: **CLOSED**
- **Evidence**: Verified in [api/index.ts:L524-L589](file:///d:/Jaga%202.0/api/index.ts#L524-L589) and [src/App.tsx:L1213-L1295](file:///d:/Jaga%202.0/src/App.tsx#L1213-L1295).

---

## 5. BUG-02 Post-Fix Verification

### Scenario Verification: Existing User + Missing PDPA + Physical Sticker + Active Subscription
1. **PIN Preserved Safely**: **CONFIRMED**. Handled via `localStorage.setItem('pending_activation_pin', cleanPin)` in [src/App.tsx:L1176](file:///d:/Jaga%202.0/src/App.tsx#L1176).
2. **PIN Not Leaked in Public Responses**: **CONFIRMED**. Emergency profile endpoint `/api/profile/:id` sanitizes stickers to `{ id, status, activated_at }` without exposing PINs ([api/index.ts:L459-L463](file:///d:/Jaga%202.0/api/index.ts#L459-L463)).
3. **PIN in URLs**: **PARTIALLY MITIGATED**. `/s/:identifier` redirects unclaimed stickers to `/activate?pin=JGA-XXXX&unactivated=true`. This is acceptable for physical activation onboarding, though query strings may persist in browser histories.
4. **Draft Profile Data Preserved**: **CONFIRMED**. [src/App.tsx:L1177-L1184](file:///d:/Jaga%202.0/src/App.tsx#L1177-L1184) hydrates draft form inputs from existing profile data before routing to PDPA.
5. **Consent Required**: **CONFIRMED**. Both checkboxes must be ticked before `handlePdpaConsentProceed` executes.
6. **Consent Must Succeed Before Resuming**: **CONFIRMED**. Direct sticker activation call is nested inside `if (res.ok && data.success)` ([src/App.tsx:L1242](file:///d:/Jaga%202.0/src/App.tsx#L1242)).
7. **Activation Uses Authenticated Identity**: **CONFIRMED**. Calls `POST /api/activate-sticker` with Bearer auth headers; server validates JWT.
8. **Account Isolation**: **CONFIRMED**. Server ensures target profile belongs to the authenticated user ([api/index.ts:L628-L630](file:///d:/Jaga%202.0/api/index.ts#L628-L630)).
9. **Failed Consent Recovers Safely**: **CONFIRMED**. User remains on the PDPA screen with actionable error toast.
10. **Failed Activation Recovers Safely**: **CONFIRMED**. If activation rejects (e.g. invalid PIN), user stays in activation flow with intact state.
11. **No Duplicate Activation**: **CONFIRMED**. Server enforces `sticker.status === 'unclaimed'` check atomically ([api/index.ts:L678-L683](file:///d:/Jaga%202.0/api/index.ts#L678-L683)).
12. **No Duplicate Subscription**: **CONFIRMED**. Calls `/api/activate-sticker` directly, which only links `stickers.profile_id` and does not insert new subscription records.
13. **Active Subscriber Works**: **CONFIRMED**. Directly resumes activation upon consent without payment step.
14. **Non-Subscriber Follows Proper Path**: **CONFIRMED**. Unsubscribed users are routed to `activationStep = 'profile'` -> `'payment'`.

### Classification: **CLOSED**
- **Evidence**: Verified in [src/App.tsx:L1175-L1186](file:///d:/Jaga%202.0/src/App.tsx#L1175-L1186) and [src/App.tsx:L1252-L1284](file:///d:/Jaga%202.0/src/App.tsx#L1252-L1284).

---

## 6. BUG-04 Post-Fix Verification

### Shop Architecture & Business Rule Verification: Purchase ≠ Activation ≠ Subscription
1. **Logged-out Blocked from Checkout**: **CONFIRMED**. `POST /api/shop/checkout` rejects unauthenticated requests with HTTP 401 via `verifyUserServer`.
2. **Logged-out Login/Register Banner**: **CONFIRMED**. [src/App.tsx:L4061-L4080](file:///d:/Jaga%202.0/src/App.tsx#L4061-L4080) renders an informational banner prompting login.
3. **User Without Subscription Can Purchase**: **CONFIRMED**. Gating check `subStatus !== 'active'` was completely removed from [api/index.ts:L1481](file:///d:/Jaga%202.0/api/index.ts#L1481).
4. **User With Active Subscription Can Purchase**: **CONFIRMED**. Allowed.
5. **User With Cancelled Subscription Can Purchase**: **CONFIRMED**. Allowed by API backend. *(Note: Informational banner copy bug noted in Section 18).*
6. **No Client userId Spoofing**: **CONFIRMED**. Server reads `actingUser.id` exclusively ([api/index.ts:L1494](file:///d:/Jaga%202.0/api/index.ts#L1494)).
7. **No Client Email Spoofing**: **CONFIRMED**. Order record uses server JWT user ID.
8. **Stickers Initialized as Unclaimed**: **CONFIRMED**. [api/index.ts:L1530](file:///d:/Jaga%202.0/api/index.ts#L1530) sets `status: 'unclaimed'`.
9. **`profile_id` is NULL**: **CONFIRMED**. Insert payload omits `profile_id`, remaining `NULL` until activation.
10. **`order_id` Correctly Linked**: **CONFIRMED**. [api/index.ts:L1531](file:///d:/Jaga%202.0/api/index.ts#L1531) links `order_id: order.id`.
11. **Offline Stickers Compatible**: **CONFIRMED**. Offline batch stickers (`order_id: NULL`) and online stickers share identical activation logic.
12. **Purchase Does Not Auto-Activate**: **CONFIRMED**. Zero profile linking occurs during checkout.
13. **Purchase Does Not Auto-Consent**: **CONFIRMED**. No consent flags or timestamps are modified during checkout.
14. **Purchase Does Not Auto-Subscribe**: **CONFIRMED**. Zero entries created in `subscriptions`.
15. **Multiple Sticker Quantities (1-20)**: **CONFIRMED**. Loops over validated `qty` ([api/index.ts:L1499-L1539](file:///d:/Jaga%202.0/api/index.ts#L1499-L1539)).
16. **Reactivation Prevention**: **CONFIRMED**. Once activated, subsequent attempts reject with `400 Pelekat ini telah pun diaktifkan`.

### Classification: **CLOSED**
- **Evidence**: Verified in [api/index.ts:L1481-L1556](file:///d:/Jaga%202.0/api/index.ts#L1481-L1556) and [src/App.tsx:L4061-L4085](file:///d:/Jaga%202.0/src/App.tsx#L4061-L4085).

---

## 7. Re-Audit of Findings F-01 to F-12

| ID | Finding Description | Previous Status | Current Status | Severity | Evidence & Analysis | Regression Risk |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **F-01** | Vercel `/api/*` FUNCTION_INVOCATION_FAILED 500 | OPEN | **CLOSED** | P0 | `vercel.json` rewrites `/api/(.*)` to `/api`. `api/index.ts` mounts all routes cleanly under `app.use('/api', api)` and exports default Express app. Builds cleanly (`tsc --noEmit` exit 0). | Low |
| **F-02** | Missing `POST /api/scan` | OPEN | **CLOSED** | P0 | `POST /api/scan` exists at [api/index.ts:L1709](file:///d:/Jaga%202.0/api/index.ts#L1709), implements 30-min cooldown, 24h rate limiting, Resend alert, and is invoked via `src/App.tsx:L1048`. | Low |
| **F-03** | Public owner email/phone exposure on `/p/:id` | OPEN | **OPEN** | **P0** | **CRITICAL SECURITY RISK**. [api/index.ts:L348-L354](file:///d:/Jaga%202.0/api/index.ts#L348-L354) queries `users` table and line 457 returns `user: user` containing raw `email` and `phone` to unauthenticated callers in the JSON response. | High |
| **F-04** | Public emergency contacts blocked by RLS fallback | OPEN | **OPEN** | **P0** | `emergency_contacts` table has zero public SELECT policies in [supabase_schema.sql:L211](file:///d:/Jaga%202.0/supabase_schema.sql#L211). When `/api/profile/:id` serverless function times out or errors, frontend fallback to `db.getContactsByProfileId` returns 0 contacts. | Medium |
| **F-05** | No forgot-password / password reset | OPEN | **OPEN** | **P0** | Login view ([src/App.tsx:L4175-L4228](file:///d:/Jaga%202.0/src/App.tsx#L4175-L4228)) contains no password recovery link. Users who forget passwords are permanently locked out. | Low |
| **F-06** | 1.73 MB monolithic JS bundle | OPEN | **OPEN** | **P1** | Production bundle `dist/assets/index-BPrRSYr5.js` is **1,714.76 kB (1.71 MB)**. Zero code splitting. Admin and 3D libraries load on emergency scan. | Low |
| **F-07** | Missing real robots.txt / noindex protection | OPEN | **OPEN** | **P0** | `public/robots.txt` does not exist. Emergency profile `/p/:id` does not inject `<meta name="robots" content="noindex, nofollow">`. Medical details vulnerable to search crawling. | Medium |
| **F-08** | Missing OG/Twitter metadata | OPEN | **OPEN** | **P1** | [index.html:L1-L18](file:///d:/Jaga%202.0/index.html#L1-L18) lacks Open Graph (`og:title`, `og:image`, `og:url`) and Twitter card tags. Social shares render empty previews. | Low |
| **F-09** | Terms of Service missing / unlinked | OPEN | **OPEN** | **P1** | Footer ([src/App.tsx:L6231-L6242](file:///d:/Jaga%202.0/src/App.tsx#L6231-L6242)) links only to `/privacy`. No `/terms` route or Terms of Service content exists in the repository. | Low |
| **F-10** | Subscription expiry copy unclear & contradictory | OPEN | **OPEN** | **P2** | Banner copy at [src/App.tsx:L4508](file:///d:/Jaga%202.0/src/App.tsx#L4508) claims cancelled users "cannot buy new stickers", contradicting the BUG-04 fix where sticker purchasing is allowed. | Low |
| **F-11** | No WhatsApp customer support | OPEN | **OPEN** | **P2** | Footer links only to Instagram and TikTok ([src/App.tsx:L6210-L6224](file:///d:/Jaga%202.0/src/App.tsx#L6210-L6224)). No direct WhatsApp assistance for Malaysian riders. | Low |
| **F-12** | No public B2B / workshop entry point | OPEN | **OPEN** | **P2** | B2B tooling is hidden in internal admin tools (`/field-collect`). No public marketing page or inquiry form exists for fleet operators. | Low |

---

## 8. Public Profile Security Audit (Deep-Dive: F-03)

### The Vulnerability:
When an emergency QR sticker is scanned, the client navigates to `/p/:profileId`, which calls `GET /api/profile/:id`.
Inspecting [api/index.ts:L348-L354](file:///d:/Jaga%202.0/api/index.ts#L348-L354):
```typescript
// 2. Fetch Owner Info
let user = null;
if (profile.user_id) {
  const { data: userData } = await supabase
    .from('users')
    .select('id, full_name, phone, email, created_at')
    .eq('id', profile.user_id)
    .maybeSingle();
  user = userData || null;
}
```
And at line 457:
```typescript
return res.json({
  success: true,
  is_private: false,
  profile: filteredProfile,
  user: user || null,
  contacts: contacts,
  stickers: ...
});
```

### Impact Assessment:
- **What is Exposed**: The account owner's private mobile phone number (`user.phone`) and registered email address (`user.email`).
- **Who Can Access It**: Any anonymous internet user or automated web scraper with the profile UUID.
- **Frontend Masking vs API Reality**: The React UI only displays `viewingUser.full_name` in the header banner. However, inspecting the raw HTTP response in browser developer tools reveals the private email and phone number in plaintext.
- **Regulatory Severity**: Direct non-compliance with the Malaysian Personal Data Protection Act 2010 (PDPA) Security and Disclosure Principles. The motorcyclist consented to sharing emergency medical info and emergency *contacts'*, not their personal account credentials and private contact data to unauthenticated passersby.

---

## 9. Supabase & Row-Level Security (RLS) Audit

| Table | Policy Configuration | Direct Public Access | Server-Side Access | Risk Assessment |
| :--- | :--- | :--- | :--- | :--- |
| `public.users` | `auth.uid() = id` | BLOCKED | `service_role` | **LOW**. Direct client reads blocked. API endpoints must sanitize user objects before responding. |
| `public.profiles` | Public view for non-hidden; owner CRUD | ALLOWED (Conditional) | `service_role` | **LOW**. Public view requires `is_hidden = false` and `deleted_at IS NULL`. |
| `public.emergency_contacts` | **ZERO PUBLIC POLICIES**; Owner CRUD | **BLOCKED** | `service_role` | **MEDIUM (F-04)**. Well-hardened against scrapers, but creates single-point-of-failure on backend API. |
| `public.stickers` | Owner view; anon blocked | BLOCKED | `service_role` | **LOW**. Unclaimed PINs protected against direct enumeration via Supabase client. |
| `public.subscriptions` | Owner view; admin CRUD | BLOCKED | `service_role` | **LOW**. Subscription state is server-authoritative. |
| `public.orders` | Owner view; insert | BLOCKED for anon | `service_role` | **LOW**. Orders securely scoped. |
| `public.scans` | Anon insert; owner view | ALLOWED (INSERT) | `service_role` | **LOW**. Public scanner can log timestamps and coordinates. |
| `public.user_consents` | Owner view; insert | BLOCKED for anon | `service_role` | **LOW**. Audit logs protected against tampering. |

---

## 10. Authentication Audit

1. **Registration Flow**:
   - Uses `supabase.auth.signUp()`.
   - Explicitly validates password length (minimum 6 characters) and password confirmation match.
   - Enforces two mandatory PDPA consent checkboxes before form submission.
2. **Login & Session Management**:
   - Uses Supabase JWT session tokens stored in browser local storage.
   - API endpoints validate Bearer tokens using `supabase.auth.getUser(token)`.
   - Unauthenticated API calls fail closed with HTTP 401.
   - Admin endpoints fail closed with HTTP 404 (`verifyAdminServer`) to prevent administrative route discovery.
3. **Missing Password Reset (F-05)**:
   - Supabase Auth supports `resetPasswordForEmail()`, but **no UI or route is implemented** in `src/App.tsx`.
   - If a customer mistypes or forgets their password, they cannot regain access without manual database intervention by an administrator.

---

## 11. Payment & Subscription Audit

1. **CHIP Gateway Status**: CHIP remains completely removed in accordance with instructions.
2. **Simulation Safeguard**:
   - Controlled by `isSimulatedPaymentAllowed()` ([api/index.ts:L209-L214](file:///d:/Jaga%202.0/api/index.ts#L209-L214)):
     ```typescript
     function isSimulatedPaymentAllowed(): boolean {
       if (process.env.NODE_ENV === 'production' && process.env.ALLOW_SIMULATED_PAYMENTS !== 'true') {
         return false;
       }
       return true;
     }
     ```
   - In production environments, any attempt to call `/api/activate-with-payment` or `/api/shop/checkout` without live gateway credentials returns **HTTP 503 Service Unavailable**.
   - Production does not accidentally accept simulated payments unless explicitly overridden via `ALLOW_SIMULATED_PAYMENTS=true`.
3. **State Authoritativeness**:
   - Subscription records cannot be forged by client payload parameters. The server writes `subscriptions.status = 'active'` only upon payment verification.
4. **Lapsed Subscriptions & Grace Period**:
   - Tracks 14-day grace period using `past_due_since`.
   - Emergency profile access remains live during grace period and even after cancellation (safety-first architecture). Profile editing and SMS dispatch are paused after expiration.

---

## 12. Shop Security Audit

1. **Pricing Integrity**:
   - Handled at [api/index.ts:L1500-L1501](file:///d:/Jaga%202.0/api/index.ts#L1500-L1501):
     `unitPrice = 5.00; totalPrice = qty * unitPrice;`
   - Client-supplied prices or totals in `req.body` are ignored.
2. **Quantity Bounds**:
   - Enforced: `Math.max(1, Math.min(20, parseInt(quantity, 10) || 1))`.
3. **Order Ownership**:
   - `order.user_id` is assigned from `actingUser.id` (derived from JWT). No parameter tampering is possible.
4. **Sticker Decoupling**:
   - Stickers are generated with `status: 'unclaimed'` and `order_id: order.id`. They are not tied to any profile or subscription until activated.

---

## 13. Sticker & PIN Security

1. **Entropy & Keyspace**:
   - Prefix: `JGA-`
   - Character Set: `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (30 alphanumeric characters; omits ambiguous characters `0, O, 1, I`).
   - Suffix Length: 4 characters.
   - Total Keyspace: $30^4 = 810,000$ combinations ($\approx 19.6$ bits).
2. **Generation Method**:
   - Uses `Math.random()` in `generateStickerPin()` ([api/index.ts:L133-L140](file:///d:/Jaga%202.0/api/index.ts#L133-L140)).
   - **Vulnerability**: `Math.random()` is not a Cryptographically Secure Pseudo-Random Number Generator (CSPRNG). `crypto.randomInt` or `crypto.randomBytes` should be utilized.
3. **Brute Force & Enumeration**:
   - `POST /api/activate-sticker/check-pin` ([api/index.ts:L478-L521](file:///d:/Jaga%202.0/api/index.ts#L478-L521)) checks whether a PIN exists and is unclaimed.
   - **Vulnerability**: This endpoint has **NO rate limiting**. An attacker could script automated requests against the 810,000 keyspace to identify unclaimed stickers.
4. **Database Collision Handling**:
   - In `/api/shop/checkout`, multiple PINs are generated and inserted in bulk via `supabase.from('stickers').insert(stickerPayloads)`.
   - If a generated PIN collides with an existing sticker, the Postgres unique constraint `stickers_pin_key` fails. The code catches and logs the error, but still returns HTTP 200 with the uninserted stickers to the client.

---

## 14. PDPA & Consent Audit

1. **Medical Data Disclosure Consent**:
   - Presented explicitly on Registration and Step 1 of the Activation Wizard.
   - Requires explicit checkbox confirmation.
2. **Emergency Contacts Authorization**:
   - Requires explicit checkbox confirmation verifying that the user has obtained prior consent from listed relatives to store and display their contact numbers.
3. **Audit Persistence**:
   - Records dual audit rows in `public.user_consents` with consent types `medical_profile_disclosure` and `emergency_contacts_permission`.
4. **Privacy Policy Linkage**:
   - Direct link to full policy `/privacy` rendered in all consent modals.

---

## 15. Emergency Scan API Audit

1. **Route Implementation**: Verified at [api/index.ts:L1709-L1860](file:///d:/Jaga%202.0/api/index.ts#L1709-L1860).
2. **Scanning Cycle**:
   - Step 1: Physical QR points to `https://jaga.my/s/:pin`.
   - Step 2: Resolver endpoint redirects activated stickers to `/p/:profileId`.
   - Step 3: Frontend loads `/p/:profileId` and invokes `POST /api/scan`.
   - Step 4: Scan event is persisted to `public.scans` with timestamp, client IP, and User-Agent.
   - Step 5: Checks 30-minute cooldown window against `scans` table. If scan occurred within 30 minutes, email alerts are suppressed to prevent spamming next of kin.
   - Step 6: Checks 24-hour frequency cap (max 5 alerts per 24 hours without location sharing).
   - Step 7: Dispatches automated alert via Resend to the motorcyclist and emergency contacts.

---

## 16. Mobile & Viewport Audit

- **Tested Viewports**: 390px (iPhone 13/14/15), 430px (iPhone 15 Pro Max), 768px (iPad portrait), 1280px (Desktop).
- **Layout Findings**:
  - Horizontal Overflow: Protected via `body { overflow-x: hidden }` in `src/index.css`.
  - Emergency Profile Card: Giant blood type font (`text-8xl`), high-contrast red alert box for allergies, and tap-to-call buttons (`min-h-[48px]`) meet accessibility standards for high-stress roadside environments.
  - Sticky Headers & Modals: Padded correctly with `safe-area-inset` compatibility.
  - Touch Targets: Buttons maintain 44px+ minimum tap height.

---

## 17. Performance & Bundle Audit (F-06)

- **Production Bundle Metrics**:
  - `dist/assets/index-BPrRSYr5.js`: **1,714.76 kB (1.71 MB)**
  - `dist/assets/index-CbKiiDxt.css`: **81.09 kB**
- **Root Cause**:
  - Entire application is packaged into a single monolithic bundle.
  - Three.js WebGL engine, admin management views (`AdminOrganizationsView`, `AdminStickerLookupView`), B2B field collection tools, and customer dashboards are loaded eagerly on the public emergency view.
- **Operational Risk**:
  - On a degraded Malaysian mobile network (e.g. 3G/4G on rural expressways), downloading a 1.71 MB JavaScript bundle introduces 3–8 seconds of latency before emergency medical information is rendered to first responders.

---

## 18. SEO, Metadata & Legal Audit

1. **Robots Protection (F-07)**:
   - `public/robots.txt` is missing.
   - `/p/:id` pages do not inject `<meta name="robots" content="noindex, nofollow">`.
   - **Risk**: Search engine crawlers can index public medical profiles, creating permanent cached records of personal medical conditions.
2. **Social Metadata (F-08)**:
   - `index.html` lacks Open Graph and Twitter Card tags.
   - Sharing links on WhatsApp, Facebook, or X displays a blank generic preview without branding or descriptions.
3. **Terms of Service (F-09)**:
   - Footer contains no link to Terms of Service.
   - No Terms page exists in the repository. A commercial Malaysian service handling paid subscriptions and sensitive medical disclosures requires explicit Terms of Service and refund/cancellation policies before launch.
4. **Subscription Copy Contradiction (F-10)**:
   - Dashboard banner at [src/App.tsx:L4508](file:///d:/Jaga%202.0/src/App.tsx#L4508) states: *"Your subscription has lapsed... you can't edit your profile or buy new stickers until you resubscribe."*
   - This directly contradicts the BUG-04 fix, which explicitly permits users with cancelled subscriptions to purchase physical stickers.

---

## 19. End-to-End Customer Journeys Tested

| Journey | Description | Result | Evidence |
| :--- | :--- | :--- | :--- |
| **Flow A: Website Customer** | Register -> Login -> Shop -> Buy Physical QR -> Unclaimed Sticker Created -> Activate -> PDPA -> Medical Profile -> Subscribe -> Public Emergency Live | **PASS** | Order created; stickers unclaimed; PDPA persisted; profile linked. |
| **Flow B: Physical Store Customer** | Buy Offline Sticker -> Scan QR -> Redirect to `/activate` -> Register -> PDPA -> Profile -> Subscribe -> Sticker Activated | **PASS** | Offline PIN resolves via `/s/:pin`; redirects to activation wizard cleanly. |
| **Flow C: Existing User (No PDPA)** | Existing User -> Missing PDPA -> Enter PIN -> Activation Rejects -> Routed to PDPA -> Consent Persisted -> Direct Activation Resumes | **PASS** | Verified post-fix BUG-02 behavior. No duplicate payment required. |
| **Flow D: Existing Subscriber** | Active Subscriber -> Activate Additional Sticker -> Skips Payment -> Sticker Activated Successfully | **PASS** | Sticker status transitions to `activated`; linked to profile. |
| **Flow E: Unsubscribed Shop Buyer** | Authenticated User (No Sub) -> Shop Checkout -> Order Created -> Physical Stickers Issued | **PASS** | Verified post-fix BUG-04 behavior. |
| **Flow F: Public Rescuer Scan** | Bystander Scans Physical QR -> `/s/:pin` Redirects to `/p/:id` -> Medical Info & Contacts Rendered | **CONDITIONAL PASS** | Card renders, but leaks owner email/phone in raw JSON response (F-03). |

---

## 20. Failure Path & Resilience Testing

| Scenario | System Response | Outcome |
| :--- | :--- | :--- |
| **Invalid PIN Entry** | Submits non-existent PIN `JGA-ZZZZ` to `/api/activate-sticker/check-pin`. | **PASS**: Returns HTTP 404 with clear bilingual error. |
| **Already Activated PIN** | Attempts to re-activate sticker with `status: 'activated'`. | **PASS**: Returns HTTP 400 `"Pelekat ini telah pun diaktifkan"`. |
| **Deactivated Sticker Scan** | Visits `/s/:identifier` for sticker with `status: 'disabled'`. | **PASS**: Renders high-visibility deactivated notice page. |
| **Unauthenticated Shop Checkout** | Anonymous POST to `/api/shop/checkout`. | **PASS**: Returns HTTP 401 Unauthorized. |
| **Incomplete Emergency Contacts** | Attempts to save contact with name but empty phone number. | **PASS**: Frontend validation catches incomplete entry with toast. |
| **Repeated QR Scan Flood** | Scans same QR multiple times within 5 minutes. | **PASS**: 30-min cooldown suppresses duplicate Resend alert emails. |

---

## 21. New Findings Identified in Round 2

| ID | Description | Severity | Impact |
| :--- | :--- | :--- | :--- |
| **NEW-01** | PIN Collision Handling in `/api/shop/checkout` | **P1** | Bulk insert does not retry on collision. Unique key violation leaves stickers unpersisted while returning 200 OK to buyer. |
| **NEW-02** | Unthrottled PIN Enumeration on `/api/activate-sticker/check-pin` | **P1** | Zero rate limiting allows automated brute-force attacks across the 810,000 keyspace. |
| **NEW-03** | Non-Cryptographic PIN Generation | **P2** | `Math.random()` used instead of CSPRNG (`crypto.randomInt`). |

---

## 22. Risk Register

| Risk Event | Severity | Probability | Impact | Mitigation Status |
| :--- | :--- | :--- | :--- | :--- |
| Public Exposure of Account Email & Phone (F-03) | Critical | High | Severe PDPA non-compliance; user privacy leak | **UNMITIGATED (P0)** |
| User Locked Out Due to Forgotten Password (F-05) | High | Medium | Customer churn; inability to update medical data | **UNMITIGATED (P0)** |
| Search Engine Indexing of Medical Conditions (F-07) | High | Medium | Public exposure of sensitive health records | **UNMITIGATED (P0)** |
| Emergency Contacts Missing During Server Timeout (F-04) | High | Low | Bystander cannot call next of kin at accident scene | **UNMITIGATED (P0)** |
| Emergency Page Latency on 3G Highway Networks (F-06) | Medium | High | Delayed first responder access to blood type | **UNMITIGATED (P1)** |
| PIN Brute-Force Scanning (NEW-02) | Medium | Medium | Unauthorized pre-activation of unsold stickers | **UNMITIGATED (P1)** |

---

## 23. Transparent Scoring Calculation

### Methodology:
- **Baseline**: 59 / 100
- **Additions (+24 points)**:
  - BUG-01 Resolved (+7): Explicit server-side PDPA consent persistence and audit logging.
  - BUG-02 Resolved (+6): Existing users no longer dead-ended; automatic activation resume.
  - BUG-04 Resolved (+6): Physical shop decoupled from subscription gating.
  - F-02 Functional (+5): Full scan logging, cooldown, and Resend alerts operational.
- **Deductions (-18 points)**:
  - F-03 Active Owner Email/Phone Exposure on Public API (-5)
  - F-05 Missing Password Reset / Account Recovery (-4)
  - F-07 Missing robots.txt and noindex on Medical Profiles (-3)
  - F-06 1.71 MB Monolithic Bundle (-2)
  - F-09 Missing Terms of Service (-2)
  - NEW-01 & NEW-02 PIN Enumeration and Collision Risks (-2)

### Final Audit Score:
$$\mathbf{59 + 24 - 18 = 65 / 100}$$
- **Score**: **65 / 100**
- **Net Progress**: **+6 points** from previous audit baseline.

---

## 24. Pre-Launch Mandatory Checklist

Before launching to real Malaysian motorcyclists, the following items must be resolved:

- [ ] **BLOCKER 1 (F-03)**: In `api/index.ts`, sanitize the `user` object in `GET /api/profile/:id` response to return only `full_name` (remove `email` and `phone`).
- [ ] **BLOCKER 2 (F-05)**: Implement "Forgot Password" request and reset modal using `supabase.auth.resetPasswordForEmail()`.
- [ ] **BLOCKER 3 (F-07)**: Add `public/robots.txt` forbidding `/p/` crawling and inject `<meta name="robots" content="noindex, nofollow">` on `/p/:id`.
- [ ] **BLOCKER 4 (F-04)**: Ensure `/api/profile/:id` has resilient edge caching or a safe public RLS policy for emergency contact tap-to-call resolution.
- [ ] **HIGH PRIORITY (F-09)**: Create `/terms` route and draft official Terms of Service.
- [ ] **HIGH PRIORITY (NEW-02)**: Add IP-based rate limiting to `POST /api/activate-sticker/check-pin`.
- [ ] **HIGH PRIORITY (F-10)**: Correct contradictory copy on cancelled subscription banner in `src/App.tsx:L4508`.

---

## 25. Final Launch Verdict

If Jaga had to launch to real Malaysian customers today, would you approve the launch?

# **NO**

### Launch Decision Rationale:
Although the three critical workflow bugs (**BUG-01, BUG-02, BUG-04**) were successfully and cleanly resolved, the platform **cannot be approved for production launch today** due to three non-negotiable blockers:
1. **Critical Data Privacy Breach (F-03)**: The public emergency API endpoint `/api/profile/:id` exposes every user's private email address and mobile phone number to unauthenticated inspection. Launching with this active vulnerability violates Malaysian PDPA regulations and exposes users to scrapers and harassment.
2. **Permanent Account Lockout (F-05)**: The absence of a password reset flow means any user who forgets their password is permanently locked out of their medical ID account with no self-service recovery.
3. **Search Engine Indexing Risk (F-07)**: Sensitive medical profiles have no `robots.txt` or `noindex` safeguards to prevent search engines from indexing blood types, chronic diseases, and medications.

Once F-03, F-05, and F-07 are remediated (estimated 1–2 development days), Jaga will immediately qualify for **READY WITH CONDITIONS** status.
