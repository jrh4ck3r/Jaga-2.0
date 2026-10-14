# JAGA 2.0 — FINAL SQL SECURITY MIGRATION REVIEW
**Lead PostgreSQL Security Engineer (Antigravity) | October 14, 2026**

---

## Executive Summary

This document provides the final, comprehensive engineering review of the database security hardening migration prepared for Jaga Technologies:
- **Migration Candidate File:** `JAGA_SUPABASE_SECURITY_FIX.sql`
- **Release and Recovery Plan:** `JAGA_SUPABASE_RELEASE_PLAN.md`
- **Catalog Audit Evidence:** `JAGA_LIVE_SUPABASE_SECURITY_REPORT.md`

Following direct founder feedback, all unsafe rollback mechanisms have been eliminated, admin and identity column protections have been hardened against Supabase JWT behaviors, every privileged RPC overload has been enumerated and restricted, and comprehensive pre-commit verification assertions have been integrated.

**Current Status:** **READY FOR FOUNDER REVIEW (NOT EXECUTED)**

---

## 1. Complete Itemized List of SQL Changes

The migration candidate executes within an atomic PostgreSQL transaction with strict timeouts (`statement_timeout = '15s'`, `lock_timeout = '3s'`). The changes are structured into 7 distinct sections:

### Section 0: Environment & Role Integrity Guard
- **Action:** Validates that standard Supabase operational roles exist: `service_role` (with `rolbypassrls = true`), `authenticated`, and `anon`.
- **Purpose:** Prevents running the script against an uninitialized or incompatible database cluster.

### Section 1: Isolate B2B & Internal Audit Relations (Fix 1)
- **Target Objects:** `public.organizations`, `public.field_collections`, `public.quotations`, `public.sticker_lookup_audit`, `public.admin_audit_log`.
- **Actions:**
  1. `DROP POLICY IF EXISTS "Service role access on ..."` on all 4 B2B tables. (Removes the misleading policies that applied `USING (true)` to role `{public}`).
  2. `REVOKE ALL PRIVILEGES ON TABLE ... FROM PUBLIC, anon, authenticated;` on all 5 tables.
  3. `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;` on all 5 tables.
  4. Drops any lingering permissive policies matching `anon`, `authenticated`, or `public`.
  5. `GRANT ALL ON TABLE ... TO service_role;`
- **Security Outcome:** Direct client-side access over PostgREST is completely severed. Sensitive worker medical data, NRICs, phone numbers, quotations, and scan audit logs can now be accessed **only by the authorized Express backend via `service_role`**.

### Section 2: Secure Physical QR Sticker View (Fix 2)
- **Target Object:** `public.qr_stickers` (view).
- **Actions:**
  1. `REVOKE ALL PRIVILEGES ON TABLE public.qr_stickers FROM PUBLIC, anon, authenticated;`
  2. `ALTER VIEW public.qr_stickers SET (security_invoker = true);`
  3. `GRANT SELECT ON public.qr_stickers TO service_role;`
- **Security Outcome:** Eliminates the view-level bypass that allowed anonymous visitors to harvest unassigned and assigned physical sticker PIN codes.

### Section 3: Restrict Financial Orders Table (Fix 3)
- **Target Object:** `public.orders`.
- **Actions:**
  1. `DROP POLICY IF EXISTS "Users can insert own orders" ON public.orders;`
  2. `REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.orders FROM PUBLIC, anon, authenticated;`
  3. Preserves / creates owner `SELECT` policy: `"Users can view own orders" FOR SELECT TO authenticated USING (auth.uid() = user_id);`
  4. `GRANT SELECT ON public.orders TO authenticated;`
  5. `GRANT ALL ON public.orders TO service_role;`
- **Security Outcome:** Completely closes the ability of authenticated clients to forge pre-paid physical sticker orders by calling `POST /rest/v1/orders`. Order creation is strictly restricted to `/api/shop/checkout` via `service_role`.

### Section 4: Defense-in-Depth on Subscriptions (Fix 4)
- **Target Object:** `public.subscriptions`.
- **Actions:**
  1. `REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.subscriptions FROM PUBLIC, anon, authenticated;`
  2. `GRANT SELECT ON public.subscriptions TO authenticated;`
  3. `GRANT ALL ON public.subscriptions TO service_role;`
- **Security Outcome:** Reinforces RLS default-deny with explicit table-level write revocations, preventing direct client manipulation of subscription statuses or dates.

### Section 5: Lock Down Privileged RPC Overloads & Fix Search Path (Fix 5)
- **Target Objects:** All overloads of:
  - `public.activate_sticker`
  - `public.approve_field_collection`
  - `public.deactivate_sticker`
  - `public.reactivate_sticker`
  - `public.toggle_profile_status`
  - `public.handle_new_user`
  - `public.protect_user_admin_flag`
  - `public.rls_auto_enable`
  - `public.set_updated_at`
- **Actions:**
  1. Executes a dynamic catalog loop over `pg_proc` resolving every existing signature by OID and regprocedure.
  2. `REVOKE EXECUTE ON FUNCTION ... FROM PUBLIC, anon, authenticated;`
  3. `GRANT EXECUTE ON FUNCTION ... TO service_role;`
  4. `ALTER FUNCTION ... SET search_path = public, pg_temp;` (Eliminates the mutable search path advisory).
  5. Appends explicit static revocation statements for all known verified signatures (`activate_sticker(text, uuid, uuid)`, `approve_field_collection(...)`, etc.) as defense-in-depth.
- **Security Outcome:** Closes unauthenticated B2B field approval and rogue sticker activations over PostgREST `/rest/v1/rpc/...`.

### Section 6: Correct Admin & Identity Privilege Protection (Fix 6)
- **Target Objects:** Function `public.protect_user_admin_flag()` and trigger `trg_protect_user_admin_flag` on `public.users`.
- **Actions:**
  1. Redefines `protect_user_admin_flag()` as a `SECURITY DEFINER` function with `SET search_path = public, pg_temp`.
  2. Evaluates Supabase JWT role:
     `v_jwt_role := COALESCE(auth.jwt() ->> 'role', '');`
     Only `v_jwt_role = 'service_role'` (or a superuser session with no `auth.uid()`) is recognized as authorized for admin or identity alterations.
  3. **On INSERT:**
     If caller is not `service_role`, silently forces:
     - `NEW.is_admin := false;`
     - `NEW.is_org_placeholder := false;`
     - `NEW.id := auth.uid();`
     - `NEW.auth_user_id := auth.uid();`
     This prevents an attacker from creating an admin user during signup, while ensuring client registration in `db.ts` succeeds smoothly without throwing runtime errors.
  4. **On UPDATE:**
     If caller is not `service_role`:
     - Prohibits ANY alteration of `is_admin`, `auth_user_id`, `is_org_placeholder`, or `id`.
     - Throws descriptive exceptions (`RAISE EXCEPTION 'Unauthorized: ...'`).
     - Explicitly prevents an admin user's browser database session from directly escalating other users; server-side audited admin endpoints must be used.
  5. `REVOKE EXECUTE ON FUNCTION public.protect_user_admin_flag() FROM PUBLIC, anon, authenticated;`
  6. Replaces the trigger on `public.users` to fire `BEFORE INSERT OR UPDATE FOR EACH ROW`.
- **Security Outcome:** Permanently resolves the vulnerability where `protect_user_admin_flag` was bypassed on INSERT (trigger didn't exist) and bypassed on UPDATE (due to `SECURITY DEFINER current_user` evaluating to `'postgres'`).

### Section 7: Pre-Commit Verification Assertions (Fix 7)
- **Target:** System catalogs (`information_schema.table_privileges`, `information_schema.routine_privileges`, `pg_trigger`).
- **Actions:**
  Runs an assertion DO block that aborts the transaction with an exception if:
  - Any client table privilege remains on B2B or audit tables.
  - Any client SELECT privilege remains on `qr_stickers`.
  - Any client INSERT/UPDATE privilege remains on `orders` or `subscriptions`.
  - Any client EXECUTE privilege remains on privileged RPC functions.
  - `service_role` lacks necessary administrative privileges.
  - The `trg_protect_user_admin_flag` trigger is missing or disabled.

---

## 2. Technical Comparison: Why the Previous Draft Was Flawed vs How Corrected

| Area | Previous S1 Draft Flaw | Corrected Fix in `JAGA_SUPABASE_SECURITY_FIX.sql` |
| :--- | :--- | :--- |
| **Admin Protection on INSERT** | Trigger was `BEFORE UPDATE` only. Client upsert during signup could insert `is_admin: true`. | Trigger now fires `BEFORE INSERT OR UPDATE`. On INSERT, `NEW.is_admin` is silently forced to `false`. |
| **Admin Protection on UPDATE** | Function was `SECURITY DEFINER` and checked `IF current_user IN ('postgres', ...)`. In `SECURITY DEFINER`, `current_user` is **always** `'postgres'`, so the check returned TRUE for all callers. | Eliminates reliance on `current_user`. Inspects `auth.jwt() ->> 'role'` and requires `service_role`. Client sessions cannot alter `is_admin`. |
| **Identity Field Spoofing** | An attacker could update or insert arbitrary `auth_user_id` values to link their account to foreign profiles. | Trigger strictly prevents client updates to `auth_user_id` and binds it to `auth.uid()` on client insert. |
| **Admin Browser Sessions** | Allowed an existing admin's browser session to modify `is_admin` directly via PostgREST. | Forbids client-side admin mutation entirely. Admin changes must be routed through audited server-side Express endpoints. |
| **RPC Overload Coverage** | Targeted only static function names. Could miss overloaded variants or legacy parameter signatures. | Combines a dynamic catalog loop across all overloads in `pg_proc` with explicit static revocations for verified signatures. |
| **Search Path Security** | Search paths were mutable (flagged by Supabase Security Advisor linter). | All functions are explicitly configured with `SET search_path = public, pg_temp;`. |
| **Rollback Strategy** | Restored dangerous `FOR ALL USING (true)` policies and public RPC execution. | Unsafe rollback is completely rejected. Replaced by a zero-exposure, fail-closed incident response plan. |

---

## 3. Deployment Prerequisites & Checklist

Before executing `JAGA_SUPABASE_SECURITY_FIX.sql`:

1. **Backend Service Key Verification:**
   - Confirm that the Express backend running on Vercel has a valid `SUPABASE_SECRET_KEY` or `SUPABASE_SERVICE_ROLE_KEY` configured in environment variables.
   - Verify that `getSupabaseServer()` in `api/index.ts` logs successful service-role initialization.
2. **Customer Registration Compatibility:**
   - Review `src/lib/db.ts:signUp()`:
     ```typescript
     const newUser: User = {
       id: data.user.id,
       auth_user_id: data.user.id,
       full_name: fullName,
       phone,
       email,
       pdpa_consent_at: now,
       pdpa_consent_version: '1.0',
       pdpa_consent_lang: consentLang,
       emergency_contact_consent_at: now,
       created_at: now
     };
     await supabase.from('users').upsert(newUser, { onConflict: 'id' });
     ```
   - Notice: `newUser` does not pass `is_admin`. The corrected trigger accepts this payload, enforces `is_admin := false`, binds `auth_user_id`, and writes the row without errors.
3. **Staging / Disposable Test Database Verification:**
   - Execute the migration script in a staging Supabase instance or test branch first.
   - Run the automated test suite `node scripts/test_s1_security.cjs`.
   - Run isolated signup and sticker activation journeys to verify end-to-end execution.

---

## 4. Execution Instructions for Founder

1. Open the Supabase Dashboard: `https://supabase.com/dashboard/project/zcaanqfmmhdfulcbnbel`.
2. Navigate to **SQL Editor** in the left sidebar.
3. Open or paste `d:\Jaga 2.0\JAGA_SUPABASE_SECURITY_FIX.sql`.
4. Click **Run**.
5. Ensure the transaction returns `Success. No rows returned` (indicating clean `COMMIT` and all assertions passed).
6. Run the post-migration verification queries listed in Section 5 of `JAGA_SUPABASE_RELEASE_PLAN.md`.

*Strict Safety Boundary Confirmation: Neither Antigravity nor Codex has executed this migration against production. The corrected script is complete, self-contained, and ready for founder execution.*
