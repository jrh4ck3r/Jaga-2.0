# JAGA 2.0 — Emergency QR & Workforce Safety Platform

**Organization:** JAGA Technologies  
**Website:** [https://www.jagamy.com](https://www.jagamy.com)  
**Primary Market:** Malaysia (MYR)  
**Stack:** React 19, TypeScript, Express, Supabase (PostgreSQL, Auth, RLS), CHIP Collect, Vercel

JAGA 2.0 provides rapid emergency identity, voluntary medical information access, and workforce safety compliance across Malaysia. In an emergency incident, any rescuer can scan a worker's physical QR sticker without an app or login, gaining immediate access to vital medical particulars and one-tap next-of-kin emergency calling.

---

## Documentation

The complete technical and operational documentation is consolidated in:
**[docs/JAGA_MASTER_DOCUMENTATION.md](docs/JAGA_MASTER_DOCUMENTATION.md)**

It covers:
- Complete System & Runtime Architecture
- Directory Structure & Environment Configurations
- Frontend (React 19, Glassmorphism, Bilingual BM/EN)
- Backend API & Security Controllers
- Supabase PostgreSQL Database (19 tables, RLS, Triggers)
- CHIP Collect Payment Integration (Subscriptions & RM5 Sticker Shop)
- Admin Document Centre (12 Corporate & Legal Document Families)
- PDPA 2010 Statutory Compliance & Privacy Architecture
- Vercel Deployment & Disaster Recovery
- Step-by-Step Clean Database Reconstruction Guide

---

## Quick Start (Development)

### Prerequisites
- Node.js 24.x
- npm

### Installation & Execution
```bash
# Install dependencies
npm install

# Start local full-stack server
npm run dev

# Run TypeScript type check
npm run lint

# Build production bundle
npm run build
```

---

## Automated Test Suites

```bash
# Corporate document settings & snapshot immutability
node scripts/test_corporate_documents.cjs

# Canonical legal templates & RBAC authorization
node scripts/test_legal_templates.cjs

# Workforce financial mathematics & cutoff snapshots
node scripts/test_workforce_documents.cjs

# Admin Document Centre 12 families & formatting
node scripts/test_admin_document_centre.cjs

# B2C & B2B sticker separation and print styling
node scripts/test_b2c_b2b_separation.cjs

# Root B2B regression suite
node test_b2b_suite.cjs
```

---

## License & Ownership
Copyright © 2026 JAGA TECHNOLOGIES (Sole Proprietorship, SSM: `202603261151 (JM1050899-T)`). All rights reserved.
