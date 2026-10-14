# JAGA 2.0 — LIVE SUPABASE SECURITY VERIFICATION REPORT
**Antigravity Lead PostgreSQL Security Engineer | October 14, 2026**

---

## Executive Summary

As authorized by the Jaga Technologies CTO and founder, a comprehensive, read-only live security verification of the connected Supabase database was conducted on **October 14, 2026**.

Using the Supabase MCP connector, the deployed database catalogs were systematically inspected without reading or modifying any customer records. Every table policy, table grant, view definition, trigger, and `SECURITY DEFINER` function was queried directly from PostgreSQL system catalogs (`pg_catalog`).

### Final Security Status: **ACTION REQUIRED BEFORE COMMERCIAL LAUNCH**

While application-level defenses have been successfully hardened by Codex on branch `codex/security-lockdown-s1`, **critical database-level trust boundaries remain exposed in the deployed PostgreSQL instance**. RLS policies and table grants currently leave B2B workforce data, financial orders, physical sticker PINs, and administrative functions directly accessible to anonymous and authenticated PostgREST clients.

All confirmed vulnerabilities, deployed configurations, and recommended fixes are detailed below.

---

## 1. Connected Supabase Project Identification

| Parameter | Value | Verification Status |
| :--- | :--- | :--- |
| **Project Name** | `Jaga.my` | Verified via Supabase MCP |
| **Project Reference / ID** | `zcaanqfmmhdfulcbnbel` | Verified |
| **Organization ID / Slug** | `tghgmcbafqcsmvmvybwq` (`Jaga.my`) | Verified |
| **Organization Plan** | Free Tier (`tier_free`) | Verified |
| **Database Host** | `db.zcaanqfmmhdfulcbnbel.supabase.co` | Verified |
| **REST API URL** | `https://zcaanqfmmhdfulcbnbel.supabase.co` | Verified |
| **PostgreSQL Version** | PostgreSQL `17.6.1.141` (Release Channel: `ga`) | Verified |
| **Region** | `ap-northeast-1` (Tokyo) | Verified |
| **Environment Status** | Primary hosted project (Pre-launch, 0 customer rows) | Verified |
| **Inspection Safety** | Read-only system catalog queries (`pg_catalog`); zero customer data accessed | Verified |

---

## 2. Live Supabase Advisor & Linter Telemetry

Before catalog queries were initiated, the native Supabase Security Advisor linter was executed. The linter flagged **19 security advisories** currently active on the live instance:

1. **`0010_security_definer_view` (ERROR):** View `public.qr_stickers` is defined with the `SECURITY DEFINER` property (or lacks `security_invoker=true`), bypassing underlying table RLS.
2. **`0008_rls_enabled_no_policy` (INFO):** Table `public.admin_audit_log` has RLS enabled, but no policies exist.
3. **`0011_function_search_path_mutable` (WARN):** 8 functions have mutable `search_path` (`set_updated_at`, `handle_new_user`, `protect_user_admin_flag`, `toggle_profile_status`, `deactivate_sticker`, `reactivate_sticker`, `activate_sticker`, `approve_field_collection`).
4. **`0028_anon_security_definer_function_executable` (WARN):** All 8 `SECURITY DEFINER` functions can be directly executed over HTTP by `anon` via `/rest/v1/rpc/...`.
5. **`0029_authenticated_security_definer_function_executable` (WARN):** All 8 `SECURITY DEFINER` functions can be directly executed over HTTP by `authenticated` via `/rest/v1/rpc/...`.
6. **`auth_leaked_password_protection` (WARN):** HaveIBeenPwned password leak protection is currently disabled.

---

## 3. Detailed Catalog Inspection Findings

### A. Role and Table-Level Privilege Grants
In PostgreSQL, Row Level Security (RLS) filters rows, but permissions are governed first by table privileges. Querying `pg_class.relacl` confirmed that Supabase default grants apply to all public tables:
```text
postgres=arwdDxtm/postgres, anon=arwdDxtm/postgres, authenticated=arwdDxtm/postgres, service_role=arwdDxtm/postgres
```
**Impact:** `anon` and `authenticated` roles possess table-level `SELECT, INSERT, UPDATE, DELETE` on all tables. Therefore, any table where RLS is absent, incomplete, or uses `USING (true)` is completely exposed to unauthenticated and authenticated client tampering.

---

### B. Confirmed Vulnerability Analysis

#### 1. B2B Tables Unrestricted Access (`organizations`, `field_collections`, `quotations`, `sticker_lookup_audit`)
- **Deployed Definitions:**
  - `organizations`: Policy `Service role access on organizations`, `FOR ALL TO {public} USING (true)`
  - `field_collections`: Policy `Service role access on field_collections`, `FOR ALL TO {public} USING (true)`
  - `quotations`: Policy `Service role access on quotations`, `FOR ALL TO {public} USING (true)`
  - `sticker_lookup_audit`: Policy `Service role access on sticker_lookup_audit`, `FOR ALL TO {public} USING (true)`
- **Catastrophic Exposure:** While named "Service role access", the policies were created without a `TO service_role` clause. In PostgreSQL, omitting `TO` defaults to `TO public`! Combined with `anon=arwdDxtm` and `authenticated=arwdDxtm`, **any anonymous visitor can query, modify, or truncate all B2B workforce medical records, NRIC/phone data, organization accounts, quotations, and sticker audit logs directly over PostgREST**.

#### 2. Physical PIN Exposure via `public.qr_stickers` View
- **Deployed Definition:** `CREATE VIEW public.qr_stickers AS SELECT id, pin, status, profile_id, order_id, activated_at, created_at, organization_id FROM stickers;`
- **View Owner:** `postgres`. `reloptions: null` (no `security_invoker = true`).
- **Exposure:** In PostgreSQL, views without `security_invoker = true` execute with the privileges of the view owner (`postgres`), completely bypassing Row Level Security on the underlying `stickers` table. Because `anon` has `SELECT` on `qr_stickers`, **anyone can execute `GET /rest/v1/qr_stickers` and dump all physical helmet sticker PINs before they are claimed or sold**.

#### 3. Admin Privilege Escalation on `public.users`
- **Deployed Definition:** Trigger `trg_protect_user_admin_flag BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION protect_user_admin_flag()`
- **Vulnerabilities:**
  1. **Bypass on INSERT:** The trigger is `BEFORE UPDATE` only. When a user registers via `supabase.auth.signUp()`, the frontend calls `supabase.from('users').upsert(...)`. An attacker can send `is_admin: true` during initial user record creation, completely bypassing the update trigger.
  2. **Bypass on UPDATE via `SECURITY DEFINER`:** The trigger function `protect_user_admin_flag()` is defined as `SECURITY DEFINER` owned by `postgres`. Inside a `SECURITY DEFINER` function, `current_user` is always the function owner (`postgres`). The function contains:
     ```sql
     IF current_user IN ('postgres', 'service_role', 'supabase_admin', 'dashboard_user') THEN
       RETURN NEW;
     END IF;
     ```
     Because `current_user` is always `'postgres'`, this check evaluates to `TRUE` for every caller (including standard `authenticated` users), completely nullifying the admin check!

#### 4. Forged Paid Orders on `public.orders`
- **Deployed Definition:** Policy `Users can insert own orders` FOR INSERT WITH CHECK `(auth.uid() = user_id)`.
- **Exposure:** The check only validates that `user_id` matches the caller's JWT. It performs no validation on `status`, `payment_status`, `unit_price`, or `total_price`. Any authenticated user can issue a direct PostgREST insert:
  ```json
  POST /rest/v1/orders
  { "user_id": "<auth_uid>", "status": "paid", "unit_price": 0, "total_price": 0, "quantity": 20 }
  ```
  creating legitimate-looking paid sticker orders without payment gateway authorization.

#### 5. Public RPC Execution on `SECURITY DEFINER` Mutation Functions
- **Deployed Functions:**
  - `public.activate_sticker(text, uuid, uuid)`
  - `public.approve_field_collection(uuid, text, ... 16 parameters)`
  - `public.deactivate_sticker(text, uuid)`
  - `public.reactivate_sticker(text, uuid)`
  - `public.toggle_profile_status(uuid, boolean)`
  - `public.handle_new_user()`
  - `public.protect_user_admin_flag()`
  - `public.rls_auto_enable()`
- **Exposure:** All 8 functions have explicit `EXECUTE` grants to `PUBLIC`, `anon`, and `authenticated`.
  - `approve_field_collection` has **zero caller identity checks**. Any anonymous user can call `/rest/v1/rpc/approve_field_collection` with an unapproved record ID to approve B2B worker rosters and generate sticker associations.
  - `activate_sticker` takes `p_user_id` as an argument without checking `auth.uid() = p_user_id`.
  - All 8 functions lack a fixed `search_path`, creating search-path manipulation risks.

---

## 4. Master Verified Findings Table

| Finding ID | Database Object | Current Applied State | Effective Role Privileges | Risk Classification | Severity | Recommended Fix | Compatibility Impact | Isolated Regression Testing |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **DB-01** | `public.users` table & `protect_user_admin_flag()` | Trigger only `BEFORE UPDATE`; `SECURITY DEFINER` makes `current_user` always `'postgres'` | `authenticated` can insert/update `is_admin = true` | **CONFIRMED DEPLOYED VULNERABILITY** | **P0 (Critical)** | Expand trigger to `BEFORE INSERT OR UPDATE`; check `auth.jwt() ->> 'role'` and force `is_admin := false` on client INSERT; remove `current_user` flaw | None on signup (signup defaults `is_admin` to false) | Required |
| **DB-02** | `organizations`, `field_collections`, `quotations`, `sticker_lookup_audit` | Policies use `FOR ALL TO {public} USING (true)` | `anon` & `authenticated` have full read/write/delete on all 4 tables | **CONFIRMED DEPLOYED VULNERABILITY** | **P0 (Critical)** | Drop `{public}` policies; `REVOKE ALL` from `PUBLIC, anon, authenticated`; `GRANT ALL` to `service_role` only | None. All B2B operations go through Express backend API | Required |
| **DB-03** | `public.qr_stickers` view | View owner `postgres`, `security_invoker=false`, SELECT granted to `anon` & `authenticated` | `anon` & `authenticated` can dump all physical sticker PINs | **CONFIRMED DEPLOYED VULNERABILITY** | **P0 (Critical)** | `REVOKE ALL` from `PUBLIC, anon, authenticated`; set `security_invoker = true` | None. App queries `stickers` table directly | Required |
| **DB-04** | `public.orders` table | Policy `Users can insert own orders` checks only `auth.uid() = user_id` | `authenticated` can directly insert paid orders with zero price | **CONFIRMED DEPLOYED VULNERABILITY** | **P0 (Critical)** | Drop insert policy; `REVOKE INSERT, UPDATE, DELETE` from clients; keep owner SELECT; server `service_role` creates orders | None. Checkout uses Express `/api/shop/checkout` | Required |
| **DB-05** | `activate_sticker`, `approve_field_collection`, `deactivate_sticker`, `reactivate_sticker`, `toggle_profile_status` | `SECURITY DEFINER`, mutable search_path, `EXECUTE` granted to `PUBLIC, anon, authenticated` | Direct PostgREST invocation by `anon` and `authenticated`; unauthenticated B2B approval | **CONFIRMED DEPLOYED VULNERABILITY** | **P0 (Critical)** | `REVOKE EXECUTE` from `PUBLIC, anon, authenticated`; `GRANT EXECUTE` to `service_role`; set `search_path = public, pg_catalog, pg_temp` | None. Express API invokes RPCs via `service_role` | Required |
| **DB-06** | `public.admin_audit_log` table | RLS enabled with 0 policies, but table privileges `arwdDxtm` granted to clients | Blocked by RLS default-deny, but excessive table grants exist | **CONFIRMED DEPLOYED CONFIGURATION RISK** | **P1 (High)** | `REVOKE ALL` from `PUBLIC, anon, authenticated`; `GRANT ALL` to `service_role` | None. Server-only audit log | Required |
| **DB-07** | `public.subscriptions` table | RLS enabled, owner SELECT policy only; client writes denied by RLS default-deny | Table grants `arwdDxtm` present, but RLS blocks direct client writes | **CONFIRMED SAFE** *(with defense-in-depth hardening)* | **P2 (Medium)** | `REVOKE INSERT, UPDATE, DELETE` from clients as defense-in-depth | None | Not required |
| **DB-08** | `public.profiles` & `emergency_contacts` | RLS enforces owner-only access; public emergency view handled via backend Express | Clients can only access their own profiles and contacts | **CONFIRMED SAFE** | **P3 (Informational)** | Maintain existing owner policies | None | Not required |
| **DB-09** | `public.scans` & `user_consents` | Scans owner-view only; consents owner-insert/select only | No client tampering possible | **CONFIRMED SAFE** | **P3 (Informational)** | Maintain existing policies | None | Not required |

---

## 5. Application Compatibility Assessment

A critical responsibility of this verification was confirming whether applying these database fixes would break existing customer workflows.

1. **User Registration & Explicit PDPA Consent:**
   - In `src/lib/db.ts:223`, `signUp()` calls `supabase.auth.signUp()`, then executes `supabase.from('users').upsert(newUser)`.
   - `newUser` does not pass `is_admin`.
   - By structuring `protect_user_admin_flag()` to force `NEW.is_admin := false;` on client-initiated inserts rather than throwing an exception, **client-side registration remains 100% operational while completely neutralizing privilege escalation attempts**.
2. **Physical Sticker Activation:**
   - Frontend calls `/api/stickers/activate` (Express backend).
   - The Express backend uses `getSupabaseServer()` with the `service_role` key.
   - Revoking `EXECUTE` on `activate_sticker` from `anon` and `authenticated` while granting to `service_role` **preserves legitimate activation while blocking rogue RPC calls**.
3. **B2B Field Collection & Approval:**
   - Worker collection forms submit to `/api/b2b/field-collection` with an access code.
   - Admin approval runs via `/api/admin/b2b/approve-field-collection`.
   - Both routes use `service_role`.
   - Removing public access from `field_collections` and `approve_field_collection()` **secures worker data without disrupting operations**.
4. **Sticker Purchasing:**
   - Sticker purchasing uses `/api/shop/checkout`, which creates orders via `service_role`.
   - Revoking direct client `INSERT` on `orders` prevents fraud without impacting normal checkout.

---

## 6. Deliverable Artifacts Produced

1. **`JAGA_LIVE_SUPABASE_SECURITY_REPORT.md`** (This comprehensive catalog audit report)
2. **`JAGA_SUPABASE_SECURITY_FIX.sql`** (Reviewed migration candidate containing precise, reversible SQL remediation)
3. **`JAGA_SUPABASE_RELEASE_PLAN.md`** (Step-by-step pre-launch deployment and rollback guide)

*Strict Safety Boundary Confirmation: Zero database mutations or customer data edits were executed during this verification. The remediation SQL is prepared for founder review.*
