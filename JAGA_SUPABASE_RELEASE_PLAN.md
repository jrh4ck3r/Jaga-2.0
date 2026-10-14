# JAGA 2.0 — SECURE DATABASE RELEASE & CONTINGENCY PLAN (CORRECTED)
**Antigravity Lead PostgreSQL Security Engineer | October 14, 2026**

---

## 1. Executive Status & Ground Truth

Following the live catalog inspection of Supabase project `Jaga.my` (`zcaanqfmmhdfulcbnbel`, PostgreSQL 17), the security posture of the Jaga 2.0 platform is split into two halves:

1. **Application Layer (Codex on `codex/security-lockdown-s1`):** **CONDITIONALLY READY**  
   Application fixes for unpaid renewal denial, production simulation locking, withdrawn profile privacy, and access-code validation are implemented and synthetically tested.
2. **Database Layer (Deployed PostgreSQL Catalogs):** **UNHARDENED / ACTION REQUIRED**  
   The deployed database exhibits 5 confirmed critical vulnerabilities (DB-01 through DB-05) allowing B2B data exposure, physical PIN dumping, admin escalation, forged orders, and unauthenticated RPC execution.

---

## 2. Issues Definitely Present in Deployed Supabase

The following vulnerabilities were **directly confirmed in live `pg_catalog` system catalogs**:

| Issue | Target Object | Direct Catalog Evidence |
| :--- | :--- | :--- |
| **1. B2B Table Exposure** | `organizations`, `field_collections`, `quotations`, `sticker_lookup_audit` | Policies use `FOR ALL TO {public} USING (true)`. `anon` and `authenticated` have `arwdDxtm` grants. Direct unrestricted SELECT/INSERT/UPDATE/DELETE is open to the public. |
| **2. Physical PIN Code Theft** | `public.qr_stickers` (view) | Created without `security_invoker=true`, owned by `postgres`. `anon` has SELECT. Completely bypasses `stickers` table RLS; all physical PINs are queryable anonymously. |
| **3. Admin Privilege Escalation** | `public.users` table & `protect_user_admin_flag()` | Trigger only fires `BEFORE UPDATE` (INSERT allows `is_admin: true`). Function is `SECURITY DEFINER` owned by `postgres`, so `current_user` is always `'postgres'`, causing the admin check to return `TRUE` for all users on UPDATE. |
| **4. Forged Paid Orders** | `public.orders` table | `Users can insert own orders` policy only checks `auth.uid() = user_id`. An attacker can insert orders with `status = 'paid'`, `unit_price = 0`, bypassing payment gateways. |
| **5. Unauthenticated RPC Execution** | `activate_sticker`, `approve_field_collection`, etc. | 8 `SECURITY DEFINER` functions have `EXECUTE` granted to `PUBLIC, anon, authenticated`. `approve_field_collection` has no caller check. Mutable search_path on all functions. |

---

## 3. Corrected SQL Hardening Changes

The corrected migration candidate is prepared at:
`d:\Jaga 2.0\JAGA_SUPABASE_SECURITY_FIX.sql`

It performs the following atomic operations within an explicit transaction:
1. **Drop `{public}` broad policies** on `organizations`, `field_collections`, `quotations`, and `sticker_lookup_audit`.
2. **Revoke all privileges** on internal B2B tables from `PUBLIC`, `anon`, and `authenticated`. Grant strictly to `service_role`.
3. **Revoke privileges on `qr_stickers` view** and alter the view to set `(security_invoker = true)`.
4. **Revoke client `INSERT, UPDATE, DELETE` on `orders`** and drop policy `"Users can insert own orders"`. Preserve owner `SELECT` (`"Users can view own orders"`).
5. **Revoke `EXECUTE`** on all 8 `SECURITY DEFINER` mutation functions (and all overloads) from `PUBLIC`, `anon`, and `authenticated`. Grant strictly to `service_role`.
6. **Set explicit `search_path = public, pg_temp`** on all functions.
7. **Redefine `protect_user_admin_flag()`** to run on `BEFORE INSERT OR UPDATE`, silently force `NEW.is_admin := false` and `NEW.auth_user_id := auth.uid()` on client registration/insert, and prohibit admin or identity alteration on update without `service_role` credentials.
8. **Execute pre-commit verification assertions** across tables, views, orders, subscriptions, and routines.

---

## 4. Application Compatibility Matrix

| SQL Change | Affected Application Area | Compatibility Assessment | Coordination with Codex Required? |
| :--- | :--- | :--- | :--- |
| **B2B Table Revocation** | `/api/b2b/*`, `/api/admin/*` | **Compatible.** Express API uses `getSupabaseServer()` with `service_role` key. | No change needed. |
| **`qr_stickers` View Revocation** | Legacy view | **Compatible.** Neither frontend nor backend queries `qr_stickers`. | No change needed. |
| **`orders` Client INSERT Revocation** | Shop sticker purchasing | **Compatible.** Frontend checkout submits to Express `/api/shop/checkout`, which creates orders via `service_role`. | No change needed. |
| **Privileged RPC Revocation** | Sticker activation & B2B approval | **Compatible.** `/api/stickers/activate` and `/api/admin/b2b/approve-field-collection` invoke RPCs via `service_role`. | No change needed. |
| **Admin Trigger Hardening** | Customer signup (`db.ts:signUp()`) | **Compatible.** Frontend signup calls `supabase.from('users').upsert(newUser)` without `is_admin`. Hardened trigger forces `is_admin := false` on insert instead of throwing errors. | Documented and verified. |

> [!IMPORTANT]
> **No Claim of 100% Compatibility Without Isolated Execution:** While the migration has been carefully designed against active codebase calls, true end-to-end compatibility must be confirmed in an isolated staging environment before production traffic is admitted.

---

## 5. Deployment Phasing: Staging vs Production

### Phase 1 — Pre-Flight Validation
1. **Founder Review:** Founder reviews `JAGA_SQL_FINAL_REVIEW.md`, `JAGA_LIVE_SUPABASE_SECURITY_REPORT.md`, and `JAGA_SUPABASE_SECURITY_FIX.sql`.
2. **Dedicated Test Runner Check:** Ensure synthetic test suites pass with no regressions.

### Phase 2 — Execution in Supabase SQL Editor
1. Log into the Supabase Dashboard for project `Jaga.my` (`zcaanqfmmhdfulcbnbel`).
2. Open the **SQL Editor**.
3. Paste and run the entire contents of `JAGA_SUPABASE_SECURITY_FIX.sql`.
4. Confirm successful transaction commit (`COMMIT`). The script contains automated post-migration assertion blocks that will abort and roll back if any privilege remains open.

### Phase 3 — Post-Migration Catalog Verification
Execute the following verification queries in SQL Editor:
```sql
-- 1. Confirm client cannot query B2B field collections
SELECT has_table_privilege('anon', 'public.field_collections', 'SELECT') AS anon_can_read_b2b; -- MUST BE FALSE

-- 2. Confirm client cannot query qr_stickers view
SELECT has_table_privilege('anon', 'public.qr_stickers', 'SELECT') AS anon_can_read_pins; -- MUST BE FALSE

-- 3. Confirm client cannot insert into orders
SELECT has_table_privilege('authenticated', 'public.orders', 'INSERT') AS auth_can_insert_orders; -- MUST BE FALSE

-- 4. Confirm client cannot execute B2B approval RPC
SELECT has_function_privilege('anon', 'public.approve_field_collection(uuid, text, text, text, text, text, text, text, text, text, text, text, text, text, text, text)', 'EXECUTE') AS anon_can_approve; -- MUST BE FALSE

-- 5. Confirm trigger exists and is active on users
SELECT tgname, tgenabled FROM pg_trigger WHERE tgname = 'trg_protect_user_admin_flag';
```

---

## 6. Secure Recovery & Contingency Strategy (Zero-Exposure)

### Strict Safety Invariants
Under NO circumstances will a production recovery or rollback:
- ❌ Re-create `FOR ALL USING (true)` policies on internal B2B tables.
- ❌ Grant `INSERT` on `orders` to unauthenticated or authenticated clients.
- ❌ Grant `EXECUTE` on `SECURITY DEFINER` mutation RPCs to `PUBLIC`, `anon`, or `authenticated`.
- ❌ Alter or revert existing user privacy withdrawals (`is_hidden = true`, `is_active = false`, or `deleted_at IS NOT NULL`).

### Component-by-Component Incident Handling

#### Scenario A: Client Registration / Upsert Hits Permission Errors
- **Symptom:** Customers report errors during `/register` or onboarding.
- **Root Cause Analysis:** Check if `users` table trigger is rejecting legitimate fields or if `user_consents` insert is failing.
- **Secure Compensating Action:**
  Do NOT disable the admin trigger. If an unexpected non-admin field is being blocked, apply a targeted column-level permission adjustment for `authenticated` on `users` (`full_name`, `phone`, `email`, `pdpa_consent_at`, etc.). Ensure `is_admin` remains strictly protected.
- **Fail-Closed Threshold:** If registration cannot be secured immediately, **temporarily disable new public signups** on the frontend/API while debugging. Never drop the admin protection trigger in production.

#### Scenario B: Express Backend Fails to Access B2B or Execute RPCs
- **Symptom:** Admin dashboard or B2B field approval shows `500 Internal Server Error` or `permission denied for table ...`.
- **Root Cause Analysis:** The Express backend may be executing with an `anon` or misconfigured JWT rather than a valid `service_role` key.
- **Secure Compensating Action:**
  1. Verify backend environment variable `SUPABASE_SERVICE_ROLE_KEY` in Vercel.
  2. Verify that `getSupabaseServer()` correctly initializes the client with the secret key.
  3. Ensure `service_role` has explicit table grants (`GRANT ALL ON TABLE ... TO service_role;`).
- **Fail-Closed Threshold:** **B2B field collection and admin approval must remain temporarily unavailable** until the backend server key configuration is corrected. **NEVER grant client roles access to B2B tables or RPCs as a temporary fix.**

#### Scenario C: Sticker Activation via Server Route Fails
- **Symptom:** Physical sticker activation returns RPC permission error.
- **Root Cause Analysis:** Server key issue or signature mismatch on `activate_sticker`.
- **Secure Compensating Action:**
  Verify `GRANT EXECUTE ON FUNCTION public.activate_sticker(text, uuid, uuid) TO service_role`.
- **Fail-Closed Threshold:** Physical sticker activation must remain temporarily paused with an explanatory bilingual user notification. **NEVER re-grant public EXECUTE.**

---

## 7. Outstanding Launch Prerequisites

Before commercial billing and production traffic are officially opened:
1. **Payment Gateway Integration:** As established by Codex, simulated payments are locked down and unpaid renewals fail closed. A real Malaysian payment gateway (FPX / Card) with server-side webhook validation must be selected and integrated.
2. **SMS Delivery Provider:** SMS notification credentials (e.g. iSMS) must be configured and tested for emergency scan alerts.
3. **Database HaveIBeenPwned Protection:** In Supabase Dashboard > Authentication > Security, enable "Leaked Password Protection" (flagged as advisory by Supabase).
4. **Physical Sticker Printing Validation:** Confirm batch-print PDF geometry with the approved printer prior to dispatch.
