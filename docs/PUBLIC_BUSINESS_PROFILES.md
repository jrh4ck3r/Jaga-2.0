# Company profile and founder contact card

Implemented locally on 2 November 2026, on `codex/audit-remediation-20261028` from `2039f5d0621e6c77ccd5ca589f23fd997a6bb16f`. Starting working tree was clean. No commit, push, deployment, database access or notification was performed.

## Delivered

- `/company-profile`: editorial corporate brochure, verified SSM/business structure, mission/vision, platform capabilities, development limitations, QR explanation, use cases, founder and business enquiries.
- `/founder`: separate contact card, approved business WhatsApp/email/telephone, contact download, copy/share actions and QR to `https://jagamy.com/founder`.
- Both use the existing official `public/logo.png`. No portrait or professional website was supplied; these remain empty optional configuration fields.
- Public details are centralized in `src/publicProfiles/content.ts`, deliberately separate from account records. No street address, personal identifiers or private accounts are published. Business contacts match the founder-approved business configuration.
- Dedicated Vite entries lazily load their page components. Existing `src/main.tsx`, `src/App.tsx`, authentication, emergency routes and backend source are unchanged.
- Initial HTML includes page-specific titles, description, canonical URL, Open Graph and `noindex, follow`. Sharing image uses the official logo. No navigation or sitemap entries were added; no sitemap artifact exists in this repository. Live sitemap and live sharing caches were not accessed.
- Independent light corporate / dark founder palettes, keyboard focus, skip links, reduced-motion support, system fonts and responsive styles. The existing app has no shared light/dark theme switch to reuse.
- Print proofs: company brochure four A4 pages; founder contact one A4 page. Inspected rendered pages: no clipping/overlap or orphaned section headings.

## Source files changed or added

Modified:

- `vite.config.ts` — additional HTML inputs, metadata and development/preview routing.
- `vercel.json` — two explicit static rewrites; existing API and emergency rewrites retained.

Added:

- `company-profile/index.html`
- `founder/index.html`
- `src/publicProfiles/content.ts`
- `src/publicProfiles/main.tsx`
- `src/publicProfiles/CompanyProfile.tsx`
- `src/publicProfiles/FounderCard.tsx`
- `src/publicProfiles/profiles.css`
- `src/publicProfiles/vcard.ts`
- `public/business-profile-share.png`
- `scripts/generate_public_profile_share.cjs`
- `scripts/test_public_profiles.cjs`
- `scripts/test_public_profile_routes.cjs`
- `docs/superpowers/plans/2026-11-02-public-profiles.md`
- `docs/PUBLIC_BUSINESS_PROFILES.md`

No package changes or new dependencies. Original edited configuration and baseline SHA are preserved under ignored `tmp/public-profiles-checkpoint/`.

## Verification

| Check | Actual outcome |
| --- | --- |
| `npm run lint` | PASS — TypeScript |
| `npm run build` | PASS — frontend and backend; existing large PDF chunk warning remains |
| `node scripts/test_public_profiles.cjs` | PASS — 40 checks against production-built static assets in Chrome; all external requests blocked |
| `node scripts/test_public_profile_routes.cjs` | PASS — 14 checks: canonical routes, trailing slash, query strings and root HTML in frontend-only Vite development/preview servers using the real routing/metadata plugin |
| `node scripts/test_s1_security.cjs` | PASS — 48 synthetic API checks, mocked persistence/authentication |
| `node scripts/test_b2c_b2b_separation.cjs` | PASS — 6 existing source/template checks |
| `node scripts/test_emergency_qr_offline_notifications.cjs` | PASS — 13 existing modeled notification-independent emergency checks; not live integration proof |
| `node scripts/test_serverless_esm_startup.cjs` | PASS — 23 emitted modules; configuration 200, anonymous admin denial, credential-free emergency route initialization on Node 24.22.1 |
| `node scripts/test_s1_browser.cjs` | FAIL — emergency information/contact actions, hidden/inactive/deleted refresh protection, activation form and login form passed; suite timed out waiting for the dashboard privacy button after synthetic login. Later dashboard/payment assertions did not execute. Existing application/test source unchanged. |
| Independent OpenCV QR decode | PASS — generated PNG decodes exactly to `https://jagamy.com/founder` |
| `git diff --check` | PASS |

The page browser suite checks direct navigation/refresh, desktop and 320/390/768px layouts, no horizontal overflow, initial noindex/sharing metadata, correct links, real downloaded vCard bytes, UTF-8 folding/escaping, copy and clipboard-denial feedback, static HTML aliases and zero browser exceptions. Neither page requests the application, Supabase/API, Three.js or PDF engine. Founder QR generation uses the existing QR dependency only on that page.

The vCard uses UTF-8 v3.0 with CRLF, structured name, escaped values and 75-octet folding without splitting Unicode code points. Physical-device contact import, native mobile sharing and live WhatsApp crawler preview are NOT VERIFIED. No real address-book changes or business messages were sent.

An exploratory development request to `/founder/index.html` timed out during a cold Vite probe. Canonical `/founder`, `/founder/` and query-string routes passed; both built static HTML aliases passed the full browser suite. The final routing test targets the supported public URLs and isolates HTML routing from unrelated dependency prebundling. No claim is made about full cold development prebundling or deployed Vercel behavior.

## Preview artifacts

Under `output/public-profiles/`:

- `company-profile-desktop-preview.png`, `company-profile-desktop.png`, `company-profile-mobile.png`
- `founder-desktop.png`, `founder-mobile.png`
- `company-profile-print.pdf`, `founder-print.pdf`
- `Tharshann-Rao-JAGA.vcf`, `founder-qr.png`

These are generated public-information QA artifacts, not additional application routes. They have not been staged or committed.

## Handoff

Local implementation is complete. Before any separately authorized deployment, review the copy/contact details and validate the Vercel Preview URLs and sharing preview. Investigate the wider synthetic-login browser regression before claiming a complete platform regression pass. No new Supabase configuration is required.

Rollback is limited to the two configuration additions and the new page assets/source; no database rollback is needed. Preserve unrelated work and remove only this feature's changes through normal reviewed Git operations.
