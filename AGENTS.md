# AGENTS.md — Jaga 2.0 Engineering Instructions

## Project identity

**Project:** Jaga 2.0  
**Organization:** Jaga Technologies  
**Website:** https://jagamy.com  
**Primary market:** Malaysia  
**Product:** Emergency QR information and workforce safety platform

Jaga is a real commercial product approaching launch. Treat it as production-critical software, not an experimental prototype.

The system contains sensitive personal and medical information. Security, privacy, emergency accessibility, and reliable customer workflows take priority over cosmetic improvements.

## 1. Technology stack

- React 19, TypeScript, Vite
- Tailwind CSS
- Express backend
- Vercel deployment
- Supabase PostgreSQL, Authentication and RLS
- Resend for email notifications
- QR generation and physical sticker printing
- Bahasa Melayu and English interfaces

Inspect actual package versions and configuration before making changes. Historical project documentation may describe an earlier revision.

## 2. Product architecture

### B2C — Jaga Personal

Supports:

- Customer registration and authentication
- Emergency medical profiles
- Emergency contacts
- Explicit PDPA consent
- Personal digital emergency QR
- Physical QR sticker purchasing and activation
- RM3.99/month personal subscription
- RM5 physical sticker per unit
- Public emergency information pages
- Emergency scan logging and eligible notifications
- B2C admin batch-print queue

### B2B — Jaga Workforce

Supports:

- Organizations and workforce records
- Worker field-data collection
- Admin review and approval
- Worker emergency profiles
- Organization emergency contacts
- Bulk QR generation
- A4 printable workforce stickers
- Quotations and organization management
- Organization-specific authorization

**Do not mix B2C and B2B business logic, visual sticker templates, or data permissions.**

## 3. Critical safety requirements

Never introduce changes that:

- Prevent rescuers from accessing authorized emergency information because a payment or SMS provider is unavailable.
- Expose private account information through public APIs.
- Bypass Supabase RLS or ownership checks.
- Auto-accept PDPA consent.
- Activate subscriptions using frontend-only payment success messages.
- Activate or claim stickers without proper validation.
- Allow duplicate paid fulfilment from repeated payment notifications.
- Weaken PIN brute-force protection or rate limiting.
- Break emergency QR links already printed and distributed.

Do not claim Jaga replaces 999, ambulance services, or professional emergency response.

SMS and email notifications are supplementary, not guaranteed emergency delivery services.

## 4. Payment rules

Current business prices:

- Personal subscription (individual accounts only, no family multi-profile):
  - **6-Month Plan:** RM 80 upfront (RM 10/month × 6 + RM 20 registration fee). Includes 1 free pre-activated physical QR sticker delivered to customer's shipping address.
  - **1-Year Plan:** RM 100 first year (RM 10/month × 12 − RM 20 first-year discount, RM 0 registration fee; renews at RM 120/year). Includes 1 free pre-activated physical QR sticker delivered to customer's shipping address.
- Additional physical B2C sticker: RM 5 per unit, excluding any separately disclosed applicable charges (requires manual PIN activation).
- B2B: organization-specific quotations.

Core distinctions:

**Sticker purchase is not sticker activation. Sticker activation is not subscription payment.**

The website shop requires authentication but must not require an active subscription merely to purchase a sticker.

Offline retail stickers may be purchased without a Jaga account and remain unclaimed until activation.

A verified payment event, not a redirect or browser state, must authorize paid fulfilment.

Production payment provider selection is pending.

**CHIP was intentionally removed. Do not reintroduce it without explicit authorization.**

Never enable simulated payments in production.

## 5. Onboarding workflow status

A customer discovered a confusing sequence:

Register → subscription prompt → forced sticker purchase → sticker activation → monthly payment.

This is a known product workflow concern.

The proposed future experience is:

- Digital Jaga: Register → Consent → Emergency profile → Subscription → Digital QR.
- Helmet Jaga: Register → Consent → Emergency profile → Sticker/subscription checkout → Digital QR → Physical sticker delivery and linking.
- Already own sticker: Scan → Register/Login → Consent/Profile → Subscription if required → Link sticker.
- Existing subscriber: Purchase additional stickers without duplicate subscription charges.

**These are proposed target workflows, not authorization to change the current implementation.**

Audit the actual code and approved product policy before implementing onboarding changes.

## 6. Important prior fixes

Preserve the previously implemented corrections:

- BUG-01: Explicit PDPA consent persisted through an authenticated API.
- BUG-02: Existing users with missing PDPA consent can resume activation after explicit confirmation.
- BUG-04: Authenticated shop purchases are permitted without active subscriptions.
- F-03: Public account phone, email, user identifiers, and sticker PINs excluded from unauthenticated responses.
- F-05: Password recovery.
- F-07: Emergency-profile indexing protection.
- PIN collision handling and cryptographically secure generation.
- PIN-check rate limiting.
- B2C batch-print queue.
- B2B/B2C sticker separation.

Consult the current source and regression tests to confirm these remain intact.

## 7. Physical QR and printing

### B2C

The previously tested batch-print layout uses approximately 61 × 64 mm stickers, arranged 12 per A4 page.

Keep:

- Legible emergency scan instruction
- Jaga branding
- Scannable QR code and quiet zone
- Correct QR destination
- Printable sizing
- B2C-only content

A newer slim, elongated helmet-sticker design has been explored conceptually. It is **not automatically the approved production print specification**.

Do not replace the tested template without explicit approval and physical validation.

### B2B

Maintain dynamic organization names, workforce information where appropriate, QR codes, and existing bulk-print operations.

Do not change printing geometry without approval.

## 8. Production deployment and Git

GitHub is the central source of truth.

Before editing:

1. Read project context.
2. Inspect Git branch, HEAD, and working-tree status.
3. Identify existing uncommitted changes.
4. Confirm actual deployment configuration.
5. Establish relevant test baselines.

During implementation:

- Work on feature branches.
- Make small, reversible changes.
- Keep backend authorization checks server-side.
- Avoid unrelated refactors.
- Preserve backward-compatible QR URLs and API contracts.

Never automatically:

- Push to GitHub
- Merge to main
- Deploy to Vercel
- Execute production database migrations
- Mutate production customer data
- Rotate credentials
- Initiate financial transactions
- Send real emergency alerts

Require explicit user authorization.

## 9. Mandatory verification

Use the actual repository scripts.

Previously used checks include:

- `npx tsc --noEmit`
- `npm run build`
- `node scripts/test_pre_launch_security.cjs`
- `node scripts/test_b2c_batch_print.cjs`
- `node test_b2b_suite.cjs`
- `node scripts/test_b2c_b2b_separation.cjs`

The B2B test command intentionally uses the root test file in the historical verified configuration.

Do not delete or substitute it merely because another file has a similar name.

When changes affect a customer journey, perform browser testing in addition to automated tests.

When relevant, validate:

- Direct emergency QR access
- Registration and login
- Explicit consent
- Sticker activation
- Subscription enforcement
- Public privacy
- B2C print operations
- B2B organization management
- Failed network requests
- Mobile layouts
- Vercel Preview behavior

Report PASS, FAIL, BLOCKED or NOT VERIFIED accurately.

## 10. Current integration priorities

### Payment gateway

Provider selection is pending.

Research requirements include:

- Malaysian merchant eligibility
- RM5 sticker payments
- RM3.99 recurring subscriptions
- Fees and minimum charges
- Secure webhooks
- Idempotent order fulfilment
- Renewal and cancellation
- Refunds and reconciliation

No gateway selection should be assumed.

### SMS

Emergency SMS integration is planned.

iSMS and other Malaysian providers are under evaluation.

No confirmed iSMS account or API credentials were available at the time this context was prepared.

Review static outbound IP requirements, pricing, content restrictions, delivery receipts and provider error handling before implementation.

Preserve public emergency-profile accessibility during SMS outages.

## 11. AI integration rules

Future AI possibilities include:

- Customer-support assistant
- Assisted emergency-profile entry
- Worker roster import with human review
- B2B safety analytics
- Admin analytics copilot

Do not allow AI to autonomously modify medical records, bypass consent, issue medical diagnoses, or access unrestricted private records.

Use approved server-side tools, minimum necessary data, structured output, and explicit human confirmation.

AI functionality is not the current launch priority.

## 12. Communication and execution style

Act as a careful senior engineer and CTO.

- Inspect code before making claims.
- Explain the root cause of issues.
- Separate facts, assumptions and proposals.
- Provide precise files and functions.
- Prefer minimal fixes.
- Report risks and rollback steps.
- Do not claim tests passed unless executed.
- Ask approval before high-risk changes.
- Do not silently redesign business workflows.

When requested to audit, **audit only**.

When requested to implement, implement only the approved scope.

## 13. Required reading

At the beginning of a substantial task:

1. Read `AGENTS.md`.
2. Read `JAGA_PROJECT_CONTEXT.md`.
3. Inspect relevant source files.
4. Inspect relevant recent commits.
5. Review existing tests for the affected workflow.

Repository evidence takes precedence over historical documentation when determining current implementation behavior.

**Primary principle: Jaga must remain safe, secure, reliable, and understandable to real customers.**