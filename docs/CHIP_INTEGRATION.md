# CHIP Collect integration — implementation and operations

Date: 20 October 2026.

**Release state: fail closed. Not ready to accept payments.** Credentials are absent and the supplied ledger migration does not include the atomic fulfilment operations required below. Adding credentials alone will not enable checkout until Antigravity implements and verifies that contract. No SQL, RLS, customer data, SMS configuration, or print geometry was changed.

## Audit and scope

Existing endpoints:

- `POST /api/activate-with-payment`: legacy simulation endpoint; retains its explicit loopback-only test guard. Production, Vercel Preview, remote databases, and delivery credentials all disable it.
- `POST /api/shop/checkout`: legacy sticker simulation endpoint; same guard. Physical sticker purchasing is not enabled by this subscription integration.
- `POST /api/subscription/:userId/reactivate`: legacy endpoint remains closed; no direct entitlement mutation.
- `POST /api/activate-sticker`: existing validated linking for eligible subscribers remains unchanged.
- `GET /api/subscription/:userId`: existing subscription read/grace-period handling remains unchanged.
- `POST /api/profile`: existing profile/consent flow remains unchanged.

The current public emergency route requires an activated or previously activated sticker. This release preserves that rule and does not implement the proposed digital-only onboarding journey. A new `subscription` purpose is supported for an owned personal profile with existing activated/disabled B2C sticker eligibility; first-time users use `activation`. B2B invoices and sticker-order purchases are rejected by the new endpoint.

Supabase currently resolves the authenticated identity to `public.users` through `id` or `auth_user_id`. The new ledger stores the **auth identity** in `chip_payments.user_id`; `chip_response.customer_id` stores the resolved public customer ID for the transactional contract. Payment writes require a server secret/service-role key, not the existing anonymous-key fallback.

Source additions:

- `api/chipService.ts`: server configuration health, typed provider adapter, timeout, HTTPS host allowlists, amount/environment/brand/reference validation, raw RSA signature verification.
- `api/chipPayments.ts`: checkout, payment-status and reconciliation routes; private ledger access; recoverable webhook tracking.
- `src/components/ChipPaymentStatus.tsx`: hosted checkout navigation and authenticated status panel.
- `scripts/test_chip_payments.cjs`: synthetic provider/database contract tests.
- `docs/superpowers/plans/2026-10-20-chip-integration.md`: implementation plan and baseline.

Source modifications:

- `api/index.ts`: raw JSON webhook parsing **before** general JSON parsing, existing authentication/limiter/service-role wiring.
- `src/App.tsx`: existing activation and renewal buttons now request CHIP checkout; payment method is selected on CHIP; removes activation simulation UI.
- `scripts/test_s1_browser.cjs`: new unavailable-payment expectation and payment state/mobile/network tests.

## Routes and payment sequence

1. Authenticated `POST /api/payments/chip/checkout` accepts only `purpose`, optional `profileId`, and activation-only `pin`. Price, user ID, status, redirects and browser idempotency keys are rejected.
2. Explicit consent, owned B2C profile, sticker eligibility, and existing subscription are checked server-side. Existing active subscribers are directed to normal linking instead of another activation payment.
3. Configuration and a read-only database capability probe must pass **before** a ledger reservation or provider purchase.
4. Server derives a stable key from auth ID and current subscription period. The database unique `(environment,idempotency_key)` elects one create winner, including concurrent requests.
5. The winner inserts a pending 399-sen MYR payment and calls CHIP once. Purchase ID and checkout URL are saved before the URL is returned.
6. All three provider redirects return to `https://jagamy.com/?payment=<ledger UUID>`. Query parameters never grant access. The return page asks the authenticated server for status.
7. Signed webhook or authenticated `POST /api/payments/chip/:id/refresh` retrieves authoritative provider state, validates it, and calls the transactional reconciliation contract.
8. `GET /api/payments/chip/:id` exposes only owner-visible status, test flag, fulfilment flag, and validated checkout URL. No PIN, raw provider data, account details or webhook ledger is exposed.
9. UI says successful only when paid **and** transactionally processed in live mode. Test payments never grant real access. Manual renewal extends the existing subscription by 30 days, matching historical implementation.

Additional health route: authenticated `GET /api/payments/chip/health`.

Provider POST creation is deliberately not retried automatically: official docs do not specify an idempotency header for this operation. A timeout leaves the reservation intact. A genuine signed webhook carrying `reference=<ledger UUID>` can recover an unrecorded provider purchase ID. Uncertain creation without a callback requires operator reconciliation. Failed attempts can reuse the same checkout. A definitively cancelled checkout requires support; automatic replacement and automated refunds are not implemented.

## Official provider contract

Verified against [CHIP API documentation](https://developer.chip-in.asia/api.html) and its linked [machine-readable specification](https://swagger.chip-in.asia/json).

- Base API: `https://gate.chip-in.asia/api/v1/`.
- Authentication: server-side Bearer API key.
- Create: `POST purchases/`; retrieve: `GET purchases/{id}/`.
- Product price uses integer minor units: RM3.99 = **399 sen**.
- `is_test` is read-only and determined by the API key; it is not sent as a create parameter.
- Registered webhooks use their **webhook-specific** RSA public key. Purchase `success_callback` uses a different company key; this integration intentionally uses registered webhooks only.
- `X-Signature` contains a Base64 RSA PKCS#1 v1.5 signature over SHA-256 of the exact request bytes.
- Returning through `cancel_redirect` does not cancel the purchase. Cancellation is displayed only from a verified provider state.
- `error` represents a failed attempt and can later become paid. Expired purchases can also receive late success.

Provider request timeout is 12 seconds. Redirect following is disabled for server requests. Logs contain error codes only.

## Environment configuration

Configure server-side Vercel environment variables, never `VITE_` variables:

| Variable | Value / source |
|---|---|
| `CHIP_MODE` | `test` or `live`; must match the API key and callback `is_test` |
| `CHIP_API_BASE_URL` | `https://gate.chip-in.asia/api/v1/` (default; other hosts rejected) |
| `CHIP_API_KEY` | Secret test/live API key from CHIP merchant portal, Developers → Keys |
| `CHIP_BRAND_ID` | Brand UUID from CHIP merchant portal Developers/Brands |
| `CHIP_WEBHOOK_PUBLIC_KEY` | PEM RSA key from the registered webhook, not company `/public_key/` |
| `CHIP_WEBHOOK_VERIFY_SIGNATURE` | Must be exactly `true`; disabling it disables payments |

Existing Supabase URL and server secret/service-role key are also required. Public/anonymous keys cannot write payment records. No keys have been generated or configured by this work.

Register webhook URL: **`https://jagamy.com/api/payments/chip/webhook`**.

Subscribe to relevant purchase events offered by the merchant portal, including `purchase.paid`, `purchase.payment_failure`, and `purchase.cancelled`. For refund monitoring use purchase-shaped updates; payment-shaped refund objects are not supported by this endpoint. Reconcile refunds through authenticated status refresh and operator review. No automatic refunds, charges, alert delivery, or recurring card tokenization is implemented.

### Enable Test Mode later

1. Have Antigravity implement and verify the transaction contract below; publish capability version 1 only after its real database tests pass.
2. Obtain a **test API key** and the correct brand UUID. Create a **test registered webhook** at the URL above and copy its public key.
3. In the existing Vercel project's Settings → Environment Variables set all six variables for the intended deployment target. Do not select live credentials.
4. Redeploy the same project. Check authenticated `/api/payments/chip/health`; it must return `ready:true,test:true`.
5. Use an explicitly designated test account and start checkout. Confirm the provider purchase reports `is_test:true`, `MYR`, and total `399`.
6. Use CHIP's currently documented sandbox payment instruments in the hosted page. Do not use a real payment transaction to test this release.
7. Test success, failed attempt, return without payment, duplicate callback, delayed callback and refresh. Verify ledger/event records and verify **no production subscription or sticker entitlement changed**.
8. Before live enablement, separately validate the transaction against a safe database fixture and obtain explicit authorization to enable real payments. This session does not authorize live transactions.

Live switch requires matching live API key/webhook key, `CHIP_MODE=live`, and a deployment with verified database capabilities. No application rewrite should be required once the documented contract exists.

## Antigravity database handoff — REQUIRED, not executed

The supplied migration has the expected ledger columns and uniqueness constraints. It contains **no** entitlement transaction or capability probe. Its `jaga_chip_set_updated_at` trigger is unrelated to fulfilment. There are no approved SQL changes in this release.

Required functions (names/signatures are application contracts, **not claims that these already exist**):

### `jaga_chip_payment_capabilities() → jsonb`

Read-only, service-role-only. Return `{"version":1,"atomic_fulfilment":true}` only when the deployed ledger schema, grants, and reconciliation function have been validated. Until then return unavailable or leave absent. Checkout returns `PAYMENT_DATABASE_NOT_READY` before contacting CHIP.

### `jaga_chip_reconcile_payment(...) → jsonb`

Named arguments:

| Argument | PostgreSQL type |
|---|---|
| `p_payment_id` | uuid |
| `p_environment` | text |
| `p_purchase_id` | text |
| `p_status` | text |
| `p_amount_cents` | bigint |
| `p_currency` | text |
| `p_brand_id` | text |
| `p_is_test` | boolean |

Return `{"success":true}` only after commit or verified idempotent replay. Errors roll back the complete operation. This function must be callable only with service-role authority; revoke public/anon/authenticated execution, use a restricted search path and schema-qualified objects.

Required transactional behavior:

1. Lock the target ledger row and serialize all subscription fulfilments for its customer (including absent subscription rows), using a transaction-scoped customer advisory lock or equivalent. Revalidate environment, purpose, amount=399, currency=MYR and test flag. Reject a conflicting stored purchase ID; bind a null ID only to the verified purchase supplied by the trusted backend.
2. Resolve ledger `user_id` back to `public.users` through the actual live mapping (`id` / `auth_user_id`). Check `chip_response.customer_id` agrees. Never let browser input supply this mapping. Confirm the profile still belongs to that customer, has not been deleted and is B2C. Recheck explicit PDPA consent for first fulfilment. Respect account deletion and withdrawals.
3. Preserve monotonic paid/refunded/processed state. Failed, pending or cancelled snapshots must not regress paid/refunded entitlements. Unknown/hold/authorization states must not grant access. A failed attempt/expired snapshot can subsequently become paid. Map created/sent/viewed/overdue and processing states to pending, error/expired to failed, cancelled/released to cancelled, refunded to refunded. Chargebacks/retrievals require manual review and must not activate anything.
4. For verified paid **test** records, record payment completion and processed timestamp without touching subscriptions, profiles or stickers.
5. For first verified paid **live** records, lock/check the existing subscription and use `max(transaction_timestamp(), current_period_end) + interval '30 days'`. Preserve phone verification and other unrelated fields; set active, clear past-due timestamp, and set monthly_amount=3.99. If inserting, use the actual unique `user_id` constraint.
6. For activation, obtain sticker ID from the server-created `chip_response.sticker_id`. Lock the sticker; require B2C and unclaimed, or already linked to the exact target by this same processed payment. Reject a sticker claimed by someone else. Set activated/profile/activation timestamp within this same transaction. Do not call a separate REST operation or silently overwrite another owner's claim.
7. Update ledger `chip_purchase_id`, `chip_status`, `status=paid`, `paid_at`, and `processed_at` in that same transaction. If the row already has `processed_at`, never add another period or relink a sticker. Do not overwrite `chip_response` intent metadata with a provider payload.
8. Refunds/chargebacks are financial records for operator review. Do not autonomously erase emergency data or cut off existing emergency access. Refunds may be partial; no automatic entitlement refund policy is assumed.
9. If any ownership, consent, sticker, subscription or ledger write fails, roll back. Backend returns non-2xx, records sanitized failed-event status, and allows provider retry or owner refresh. Do not mark processed before successful entitlement commit.

Antigravity must test real transactional rollback at each write, simultaneous callbacks, simultaneous different payments for one customer, lost HTTP responses after commit, deleted profiles, consent withdrawal, sticker claimed during checkout, and test/live separation. The JavaScript mock tests do **not** substitute for this.

### Operator recovery

- Authentic unknown/mismatched callbacks are retained as failed events; no entitlement is granted.
- Failed fulfilment: correct the underlying condition through an approved process, then replay the provider callback or have the owner use Refresh status. Never manually grant access from a browser receipt.
- Uncertain create with no recorded purchase ID: find the purchase by merchant reference (ledger UUID) in CHIP. Verify brand, environment, owner context, MYR/399 before approved reconciliation. Do not delete the reservation and blindly create a new charge.
- Do not change historical payment intent or reuse a purchase ID. A cancelled purchase needing replacement requires a separate approved reconciliation workflow.

## Verification and limitations

- TypeScript: PASS.
- Production build: PASS; existing large-chunk warnings remain.
- Payment mock suite: 42 checks PASS, including no credentials, provider auth errors, concurrency, manipulated price, invalid signatures, mismatch checks, transaction failure/retry, activation/renewal replay and test-mode isolation.
- Existing synthetic security suite: 48 PASS.
- B2C/B2B separation: 6 PASS.
- Serverless native ESM startup: PASS, complete 13-module graph and production credential-free HTTP smoke checks.
- Historical pre-launch security, batch-print and root B2B mutation suites: BLOCKED by their isolation guard. No isolated loopback Supabase exists; these were not run against production.
- Live CHIP API, actual schema/RLS and transactional RPC: NOT VERIFIED.
- Browser: 19 PASS using headless Chromium and intercepted synthetic traffic. Includes emergency privacy, login, missing configuration, mobile fit, forged browser-success parameter, network failure, pending/failed/cancelled/paid and test-mode states.
- Deployment: **NOT DEPLOYED — user explicitly instructed “Dont deploy”.** Vercel CLI was logged out during the read-only check. No project was created/linked, no environment variables were changed, and no deploy command was run.
- Git publication: local commit only. Push withheld because it may trigger the existing Vercel Git deployment integration.

Existing rate limiting is per-process, as before; distributed enforcement remains a separate infrastructure concern. No automatic recurring billing, replacement checkout after cancellation, sticker shop payment, B2B invoicing, refund execution, or notification integration is claimed.

## Rollback

Revert the payment commit and redeploy the previous known-good release. Keep ledger records for reconciliation; do not delete customer or payment records. Disabling/removing CHIP configuration immediately blocks new checkout but also prevents automatic webhook verification, so reconcile any already-paid purchases before a planned shutdown. Emergency profile routes are independent of CHIP and remain available under existing privacy rules.
