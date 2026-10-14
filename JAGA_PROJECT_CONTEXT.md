# JAGA_PROJECT_CONTEXT.md

# Jaga Technologies — Project Knowledge and Engineering Handover

**Document version:** 1.0  
**Prepared:** October 2026  
**Project:** Jaga 2.0  
**Website:** https://jagamy.com

## 1. Executive overview

Jaga Technologies is developing a Malaysian emergency information and workforce safety platform.

Its primary functionality allows authorized emergency information to be accessed by scanning a QR code on a physical item such as a motorcycle helmet.

The platform also supports organizations managing emergency information for their workforce.

Jaga is designed to reduce friction in accessing relevant information and contacting designated emergency contacts.

It is not an ambulance dispatch service, medical diagnosis system, or replacement for emergency services.

## 2. Brand and positioning

Jaga derives from the Malay word associated with guarding, watching, and protecting.

Core positioning:

**Personal emergency information, accessible when it matters.**

Primary market: Malaysia.

The business has two major product lines:

### Jaga Personal — B2C

Target customers:

- Motorcyclists
- Daily commuters
- Delivery riders
- Individuals who want accessible emergency information
- Families managing eligible emergency profiles

The physical helmet sticker is an important distribution and branding product.

### Jaga Workforce — B2B

Target organizations:

- Construction contractors
- Earthwork and heavy machinery companies
- Factories and warehouses
- Maintenance and field-service organizations
- Other employers with workers in operational environments

Long-term strategic direction:

**Jaga QR + Workforce Management + Safety Intelligence + AI-Assisted Operations**

B2B is intended to be the primary commercial growth engine, while B2C builds consumer awareness and recurring relationships.

## 3. Known technical architecture

Previously documented stack:

- React 19
- TypeScript
- Vite
- Tailwind CSS
- Three.js and postprocessing for landing-page graphics
- Express API
- Vercel deployment
- Supabase PostgreSQL
- Supabase Authentication
- Supabase RLS
- Resend for email notifications
- QR generation and PDF/print workflows

Historically important files:

- `src/App.tsx` — main frontend application
- `src/lib/db.ts` — client-side Supabase/data utilities
- `src/lib/translations.ts` — English/BM translations
- `api/index.ts` — Express API endpoints
- `server.ts` — server bootstrap
- `src/components/B2CStickerCard.tsx`
- `src/components/AdminB2CPrintQueueView.tsx`
- `src/components/AdminOrganizationsView.tsx`
- `src/components/AdminReviewQueueView.tsx`
- `src/components/AdminStickerLookupView.tsx`
- `src/components/Hyperspeed.tsx`

Verify paths and implementation against the current checkout.

## 4. B2C product and pricing

### Physical sticker

Base price: RM5 per unit.

The physical sticker carries a QR code associated with a Jaga sticker identifier/PIN.

Purchased stickers can remain unclaimed until the customer completes linking and activation.

A purchased sticker does not automatically establish an active subscription.

### Monthly service

Price: RM3.99/month.

The subscription controls access to paid personal-service features according to the actual implemented and approved product policy.

Automatic recurring billing is not yet confirmed as implemented.

### Digital QR

Jaga has digital QR functionality.

A revised digital-only onboarding path is being considered to allow customers to subscribe without first purchasing a physical sticker.

The current implementation must be audited before assuming that this fully works.

## 5. Existing B2C workflow decisions

Previously agreed operational principles:

- An authenticated Jaga account is required for website sticker checkout.
- An active subscription is not required merely to buy stickers.
- Offline retail stickers may be bought before account registration.
- An offline sticker stays unclaimed until activated.
- Sticker activation requires appropriate account, profile, consent, and subscription checks.
- Website orders belong to authenticated users.
- Additional stickers must not trigger unnecessary duplicate subscriptions.
- PDPA consent must be explicit.

## 6. Known onboarding UX issue — OPEN PRODUCT DECISION

In October 2026, a real user journey revealed a confusing registration flow:

1. Customer registers.
2. Application prompts for monthly subscription.
3. Customer is redirected toward physical sticker purchase.
4. Sticker activation becomes necessary.
5. Subscription is only offered later.

This was not the intended customer experience.

The system previously passed multiple technical audits despite this UX issue.

A comprehensive root-to-end workflow audit was requested to investigate actual frontend, backend and database causes.

### Proposed new customer journeys

**Digital Jaga**

Register/Login → Consent → Emergency Profile → Subscription → Digital QR.

**Helmet Jaga**

Register/Login → Consent → Emergency Profile → Choose Helmet Kit → Pay for applicable products → Digital QR ready upon subscription activation → Receive physical sticker → Link to existing profile.

**Already Have a Sticker**

Scan → Register/Login → Consent → Profile → Subscribe if needed → Activate existing sticker.

**Existing Subscriber**

Dashboard → Purchase additional physical sticker → Link sticker without duplicate subscription charge.

These flows are proposals pending implementation approval.

### Important questions

- Does the backend require a sticker before subscription?
- Does the frontend incorrectly enforce this?
- Can a digital QR exist independently of a physical sticker?
- When should payment happen?
- Can physical-sticker activation occur only after delivery?
- What does subscription expiry mean for a rescuer scanning a helmet?

Do not implement assumptions as business rules.

## 7. B2B platform

Jaga Workforce includes:

- Admin organization creation
- Organization records
- Field-worker registration/collection
- Emergency contact consent
- Admin review queue
- Approval and worker onboarding
- Worker emergency profiles
- Organization-based stickers
- Worker roster management
- Bulk QR generation
- Printable A4 sheets
- Dynamic organization names
- Organization quotations
- Organization and user isolation

Worker approvals have previously used an atomic database function to avoid partially created records.

B2B must remain separate from B2C subscription assumptions and consumer sticker design.

## 8. B2C print queue

A completed administrative print workflow has been reported.

Features include:

- Pending/unprinted queue
- Purchased sticker records
- Multiple orders in one batch
- A4 batch printing
- Printed archive
- Explicit mark-as-printed
- Reprint workflow
- Batch identifiers
- Duplicate protection

Important operational rule:

**Generating a PDF must not automatically mark stickers as printed.**

### Previously tested physical specification

The production batch-print QA reported:

- Approximate 61 × 64 mm consumer stickers
- 12 stickers per A4 page
- Three columns by four rows
- Consistent margins and cutting gutters
- QR scan decoding validated in generated print tests
- No medical information printed on stickers

This was the previously tested batch layout.

### New helmet-sticker concept

A separate slim, horizontally elongated helmet-sticker design was explored, approximately 70 × 24 mm in the visual concept.

This is a design exploration, not a verified manufacturing specification.

Do not automatically substitute it into production printing.

Before adoption, evaluate QR module size, camera recognition, quiet zones, helmet curvature, adhesive suitability, weathering, and physical dimensions.

## 9. Security and privacy decisions

Jaga handles personal and medical information.

Key requirements:

- Explicit PDPA consent
- Account authorization
- Server-side owner verification
- RLS enforcement
- Separate administrator authorization
- Protected medical records
- Public emergency-profile field allowlists
- No owner account email/phone leak
- No public sticker PIN exposure
- Rate-limited PIN validation
- Secure PIN generation
- Audit records for sensitive administrative actions
- Emergency profile indexing protection

The emergency profile deliberately displays the information authorized for emergency access.

Emergency-contact telephone links must be treated as personal data, even when they are not visibly printed as text.

Robots directives and noindex headers reduce indexing but do not replace access control.

Jaga must not claim formal PDPA certification solely on the basis of an internal engineering audit.

## 10. Historical engineering fixes

### BUG-01 — PDPA persistence

Fixed explicit consent persistence using authenticated API handling.

The backend records consent information and the frontend only advances after successful confirmation.

### BUG-02 — Missing consent during activation

Existing users with missing PDPA consent are routed to the consent flow and can resume pending activation after explicitly consenting.

### BUG-04 — Shop subscription gate

Removed the requirement for an active subscription merely to buy a physical sticker.

Maintained authentication and order ownership.

### F-03 — Public PII disclosure

Implemented strict public-profile response shaping to exclude private account fields and sticker PINs.

### F-05 — Password recovery

Added Supabase-based recovery and password update UI flows.

Email delivery must still be independently verified in actual deployment environments.

### PIN protection

Implemented or reported:

- Cryptographically secure PIN generation
- Collision retries
- PIN-check rate limiting

### QR resilience

Retained emergency-contact access through protected backend mechanisms without weakening general Supabase RLS.

Historical test reports marked these issues resolved. Validate against the active code and deployment when relevant.

## 11. Historical audit status

Multiple engineering audits were completed during October 2026.

Reported results included:

- Final master launch audit: approximately 97.2/100
- Zero reported P0/P1 technical blockers at that audit
- B2C print queue regression checks: 58/58
- Pre-launch security checks: 20/20
- B2B hardening: 6/6
- B2C/B2B separation: 6/6

These are historical reported results, not permanent guarantees of production status.

A later real-world onboarding test identified customer journey problems not detected by the earlier engineering tests.

This reinforced the need to test the complete customer experience, not only isolated components.

## 12. Round 2A — Codebase cleanup

Reported completed in October 2026.

Branch:

`chore/safe-cleanup-round2a`

Changes included:

- Archiving the separate NullMotion project
- Archiving promotional renders
- Removing duplicate root assets
- Cleaning generated scratch artifacts
- Preserving important verification scripts
- Removing unused `@google/genai` and `twilio` dependencies
- Correcting Vite dependency declarations
- Reclassifying build-time dependencies

An important discovery:

The root `test_b2b_suite.cjs` and `scripts/test_b2b_suite.cjs` were not actually identical.

The functional root test file was preserved.

Reported workspace reduction:

Approximately 116.89 MB to 6.83 MB, excluding Git and dependencies.

## 13. Round 2B — Frontend optimization

Reported completed in October 2026.

Branch:

`perf/frontend-optimization-round2b`

Changes included:

- Lazy-loading Three.js/Hyperspeed landing animation
- Lazy-loading four administrative components
- Synchronous initial page selection from URL
- Suspense loading fallbacks

Reported benefits:

- Initial emergency route JavaScript reduced approximately 49.6%.
- Three.js removed from the initial emergency page download.
- Admin module chunks removed from the initial emergency download.
- Existing functionality preserved in reported local tests.

A final localhost QA report indicated:

- Development and local production-build checks passed
- Critical workflows passed
- Automated regression suites passed
- No reported browser console errors

The user subsequently managed Git publication/merging manually.

**Current production deployment status must be checked; do not infer it solely from the localhost report.**

## 14. Payment integration — CURRENT PRIORITY

No production payment provider has been conclusively selected.

Providers under evaluation have included:

- senangPay
- Stripe
- Billplz
- toyyibPay

CHIP was previously integrated experimentally and removed after deployment failures.

Do not reintroduce CHIP without authorization.

The previous development environment used simulated payment operations.

Simulated payments must not be available to unauthorized production customers.

### Payment design requirements

- Server-side checkout creation
- Correct customer ownership
- Server-authoritative price
- Secure provider-hosted checkout where appropriate
- Verified webhook/callback
- Idempotent fulfilment
- Accurate payment state machine
- No paid state from frontend redirect alone
- Subscription renewal and cancellation handling
- Refund and chargeback policies
- Order reconciliation
- Reliable failure recovery

The RM3.99 monthly subscription's transaction fees and recurring-billing capability need particular attention.

The onboarding workflow should be finalized before implementing new payment logic.

## 15. SMS integration — CURRENT PRIORITY

Jaga has existing notification architecture, including Resend email and historical SMS-related code.

A production Malaysian SMS provider has not been finalized.

Providers investigated include:

- iSMS Malaysia
- OneWaySMS

At the time of discussion, an iSMS account had not been registered.

### Required evaluation

- Malaysian carrier delivery performance
- Message pricing and prepaid credit terms
- Server-to-server API support
- Outbound IP whitelisting
- Compatibility with Vercel infrastructure
- Delivery status reports
- BM/English message templates
- Malaysian SMS content restrictions
- Credit exhaustion
- Provider outage handling
- Duplicate suppression
- Existing scan cooldown rules

Jaga must distinguish submitted, accepted and delivered states.

An accepted SMS API response is not proof that the recipient received the message.

Emergency profile rendering must not wait for successful SMS delivery.

Do not send live emergency alerts while performing audits.

## 16. B2C helmet product and marketing

The consumer strategy includes:

- Slim helmet-friendly QR sticker
- Weather-resistant material
- High-contrast QR presentation
- Simple activation instructions
- Compact retail packaging
- Motorcycle shop distribution
- Social video demonstrations
- Malaysian rider communities

Prototype graphics explored a black, red, white and yellow visual treatment.

Final physical artwork, sticker geometry, manufacturer, materials, printing method, and pricing require approval and validation.

Avoid claiming waterproofness, reflective performance, adhesive durability, or weather resistance until physically validated.

## 17. Go-to-market strategy

Commercial priorities:

1. Complete the customer journey.
2. Select and integrate a real payment provider.
3. Validate SMS provider capability.
4. Produce helmet sticker prototypes.
5. Secure initial B2B pilots.
6. Launch controlled B2C fulfilment.
7. Gather real customer feedback.

B2B sales targets include construction, earthworks, heavy machinery and field-worker employers.

Initial geographic focus has been Kedah and Penang.

Suggested growth channels include:

- Direct contractor outreach
- Motorcycle helmet and accessories shops
- Demonstrations
- Educational TikTok/Reels content
- Workplace safety pilots
- Local partnerships

Suggested founder priority:

**Validate paid usage and reliability before building additional AI functionality.**

## 18. Future AI strategy

Potential roadmap:

1. AI customer support
2. AI-assisted profile entry with explicit confirmation
3. B2B worker roster import
4. B2B safety analytics
5. Admin analytics copilot

Prohibit autonomous medical diagnosis and uncontrolled edits to medical information.

AI must respect privacy, consent, authorization, data minimization and auditability.

## 19. Current open decisions

### P0 — Customer billing integrity

- Finalize subscription and sticker-purchase order.
- Select production payment gateway.
- Prevent duplicate or unverified payments.
- Confirm production simulation restrictions.

### P1 — Customer onboarding

- Resolve confusing sticker/subscription dependency.
- Validate digital-only eligibility.
- Make physical-sticker linking understandable.
- Improve checkout and activation progress indicators.

### P1 — Notification readiness

- Select SMS provider.
- Confirm infrastructure compatibility.
- Validate actual handset delivery and failure paths.
- Approve message templates.

### P1 — Production fulfilment

- Finalize helmet sticker dimensions.
- Validate real printed stickers.
- Complete packaging and activation guidance.
- Test shipment-to-activation journey.

### P2 — Further engineering optimization

- Review additional route splitting if measured benefits justify it.
- Improve modularity in a separate, carefully tested project.
- Evaluate distributed rate limiting as usage scales.

Avoid major refactoring during commercial launch preparation.

## 20. Instructions for incoming AI engineers

When joining the project:

1. Read `AGENTS.md`.
2. Read this document.
3. Inspect the actual repository and latest commit.
4. Verify the relevant workflow in code.
5. Check current tests and deployment.
6. Explain discrepancies between this document and the repository.
7. Make no unauthorized production changes.

This document is historical project context and approved strategic direction, not proof that every proposed feature is implemented.

**Final product principle: Jaga should be simple for customers, reliable for rescuers, and operationally manageable for businesses.**