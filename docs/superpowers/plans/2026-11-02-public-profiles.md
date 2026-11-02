# Public business profiles implementation plan

**Goal:** Two unlisted, independent business information pages without loading account or emergency application code.

**Architecture:** Dedicated Vite HTML entries share centralized approved public content and a small React entry that lazily loads each page. Existing application entry and API routes remain unchanged. HTML metadata is rendered at build/dev time for non-JavaScript sharing crawlers.

**Tech stack:** Existing React, Vite, TypeScript, QRCode and Playwright. No new dependencies.

- [x] Inspect repository, feature branch, verified contacts, logo and TypeScript baseline. Preserve original configuration in `tmp/public-profiles-checkpoint/`.
- [x] Create public content, accessible brochure/card, vCard utility and isolated CSS.
- [x] Add two HTML build entries and explicit Vercel static rewrites, preserving emergency/API routes.
- [x] Test production assets with loopback-only browser tests, metadata, vCard, QR, responsive layouts, print and refresh. Capture screenshots.
- [x] Run TypeScript, production build and existing safe synthetic security/emergency regressions. Report limitations without production access. The broader existing browser suite timed out after synthetic login; its preceding emergency checks passed.

No Git commit, push, deployment, database operation or notification is part of this implementation.
