# Database handoff — 28 October 2026 (Audit Remediation Final Review)

**Status: locally implemented and tested in disposable PostgreSQL; verified against actual read-only Supabase schema evidence. NOT applied to production Supabase. Founder review and approval required.**

The single authoritative installation handoff file is:
`docs/database/JAGA_AUDIT_REMEDIATION_20261028.sql`.

---

## 1. Verified Founder Provisioning (`founder_identity`)

The founder identity table is defined in the private schema `jaga_master_private`:
```sql
CREATE TABLE IF NOT EXISTS jaga_master_private.founder_identity (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  public_user_id uuid NOT NULL UNIQUE REFERENCES public.users(id),
  auth_user_id uuid NOT NULL UNIQUE
);
```

### Verified Founder Identity (from live Supabase catalog):
- **Email:** `tharshannrao@gmail.com`
- **`public.users.id` (`public_user_id`):** `'5a0674fb-e556-43b5-b752-e1f982577515'`
- **`auth.users.id` (`auth_user_id`):** `'5a0674fb-e556-43b5-b752-e1f982577515'`
- **`is_admin` flag:** `true`

### Provisioning SQL (to be executed once after migration):
```sql
INSERT INTO jaga_master_private.founder_identity (public_user_id, auth_user_id)
VALUES ('5a0674fb-e556-43b5-b752-e1f982577515', '5a0674fb-e556-43b5-b752-e1f982577515')
ON CONFLICT (singleton) DO UPDATE SET
  public_user_id = EXCLUDED.public_user_id,
  auth_user_id = EXCLUDED.auth_user_id;
```
*Note:* The table columns are `public_user_id` and `auth_user_id` (not `user_id`). The empty table fails closed, disabling actor-authorized Master Admin operations until provisioned.

---

## 2. Organization Deletion (Agreed Simple Master Admin Workflow)

Organizations with workers, legacy QR assignments (`qr_stickers`), quotations, field collections, or payment records can now be permanently deleted without false blocker rejections.

- **Workers (`profiles`):**
  - Organization placeholder profiles (`u.is_org_placeholder IS TRUE AND u.auth_user_id IS NULL`) are archived and withdrawn (`is_active = false, is_hidden = true, deleted_at = now(), organization_id = NULL`).
  - Independent personal accounts are detached (`organization_id = NULL`). Independent user accounts in `public.users` and their medical profiles/consents are 100% preserved.
- **Physical Stickers (`stickers`):** Disabled and detached (`status = 'disabled', organization_id = NULL, profile_id = NULL`).
- **Legacy QR Stickers (`qr_stickers`):** Disabled and detached (`status = 'disabled', organization_id = NULL, profile_id = NULL`).
- **Financial & Operational History:**
  - `quotations`: `organization_id` column made nullable; detached to `NULL` to preserve financial quote amounts.
  - `field_collections`: `organization_id` column made nullable; detached to `NULL`.
  - `chip_payments`: detached to `NULL` to preserve payment history.
  - `orders` & `corporate_document_snapshots`: Retained as immutable legal and commercial records.
- **Audit Logging:** An immutable record of the deletion and deleted organization attributes is recorded in `public.admin_audit_log`.
- **Blocker Safety:** Only truly unknown foreign keys to third-party or unknown tables will populate `blockers` and prevent deletion.

---

## 3. Table and Schema Privileges for `service_role`

All 14 RPCs are defined as `SECURITY INVOKER`. To prevent `42501 permission denied` errors during PostgREST invocation via the service key:
- `GRANT USAGE ON SCHEMA jaga_master_private TO service_role;`
- `GRANT SELECT ON jaga_master_private.founder_identity TO service_role;`
- `GRANT SELECT, INSERT, UPDATE, DELETE ON jaga_master_private.security_windows TO service_role;`
- `GRANT ALL ON TABLE ... TO service_role;` explicitly executed for all public tables (`organizations`, `profiles`, `stickers`, `qr_stickers`, `quotations`, `field_collections`, `chip_payments`, `orders`, `corporate_document_snapshots`, `admin_audit_log`, `users`, `subscriptions`, `emergency_contacts`, `user_consents`, `scans`).
- Client roles (`anon`, `authenticated`, `PUBLIC`) have all `EXECUTE` privileges revoked on internal functions.

---

## 4. Subscription Unique Constraints & Accepted Status Values

1. **Unique Constraint:**
   `public.subscriptions(user_id)` is enforced with `CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_user_id_unique ON public.subscriptions(user_id);`. Verified in live Supabase (4 existing subscriptions, zero duplicates).
2. **Accepted Status Values:**
   Constraint `subscriptions_status_check` updated to:
   `CHECK (status IN ('active', 'past_due', 'cancelled', 'suspended', 'revoked'))`.
   Allows Master Admin administrative `suspend` and `revoke` transitions without check violation errors.
3. **Payment Status Values:**
   Recognized values in application and SQL: `'paid'`, `'unpaid'`, `'failed'`, `'no_payment'`.

---

## 5. Registration and PDPA Consent Partial Existing Data Handling

1. **`jaga_complete_registration`:**
   - Detects existing user by `id` or `auth_user_id`.
   - If user exists (e.g. created by `handle_new_user` signup trigger), updates any blank `full_name`, `phone`, or `email` fields and ensures `auth_user_id` is linked.
   - Uses `ON CONFLICT (id) DO UPDATE` to eliminate duplicate-record race conditions.
   - Atomically inserts default emergency medical profile if missing.
2. **`jaga_record_user_consent`:**
   - Uses `WHERE NOT EXISTS` to insert only missing legal consent rows (`medical_profile_disclosure`, `emergency_contacts_permission`), preventing duplicate-record errors.
   - Uses `coalesce(..., stamp)` on `users` consent timestamps so partial historical timestamps are not overwritten.

---

## 6. Compatibility with CHIP Reconciliation, Auth Triggers, and RLS

- **CHIP Reconciliation:** Existing functions `jaga_chip_reconcile_order_payment` and `jaga_chip_payment_capabilities` (from migration `20261020_chip_sticker_order_reconciliation.sql`) are completely untouched and fully compatible.
- **Supabase Auth Triggers:** Fully compatible with `handle_new_user` (signup) and `protect_user_admin_flag` (admin flag tamper protection).
- **RLS:** All existing customer RLS policies remain in full effect.

---

## 7. Migration Safety & Rollback

- **Single Transaction:** Script is enclosed in `BEGIN; ... COMMIT;`.
- **Rerun Idempotency:** Uses `CREATE OR REPLACE FUNCTION`, `IF NOT EXISTS`, `DROP POLICY IF EXISTS`, and `DROP CONSTRAINT IF EXISTS`.
- **Rollback:** In an incident, function execution can be contained immediately by executing `REVOKE EXECUTE ON FUNCTION ... FROM service_role;` without dropping tables or modifying customer records.
