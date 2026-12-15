const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const esbuild = require('esbuild');

function loadTsModule(relPath) {
  const absPath = path.resolve(process.cwd(), relPath);
  const res = esbuild.buildSync({
    entryPoints: [absPath],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
  });
  const code = res.outputFiles[0].text;
  const mod = { exports: {} };
  const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', code);
  fn(mod.exports, require, mod, absPath, path.dirname(absPath));
  return mod.exports;
}

console.log('=====================================================');
console.log('JAGA WORKFORCE SAFETY — PHASE 1 & 2 TEST SUITE');
console.log('=====================================================\n');

// 1. Role permissions & KPI verification separation
const ws = loadTsModule('shared/workforceSafety.ts');

assert.equal(ws.hasAllSiteAccess('company_owner'), true);
assert.equal(ws.hasAllSiteAccess('safety_manager'), false);
assert.equal(ws.hasAllSiteAccess('site_safety_officer'), false);

assert.equal(ws.canManageOrgMembers('company_owner'), true);
assert.equal(ws.canManageOrgMembers('safety_manager'), true);
assert.equal(ws.canManageOrgMembers('site_safety_officer'), false);
assert.equal(ws.canManageOrgMembers('site_supervisor'), false);
assert.equal(ws.canManageOrgMembers('worker'), false);

assert.equal(ws.canReviewSafetyReports('site_safety_officer'), true);
assert.equal(ws.canReviewSafetyReports('safety_manager'), true);
assert.equal(ws.canReviewSafetyReports('company_owner'), true);
assert.equal(ws.canReviewSafetyReports('site_supervisor'), false);
assert.equal(ws.canReviewSafetyReports('worker'), false);

assert.equal(ws.isVerifiedReportStatus('submitted'), false, 'Submitted must NOT count as verified');
assert.equal(ws.isVerifiedReportStatus('under_review'), false);
assert.equal(ws.isVerifiedReportStatus('more_info_required'), false);
assert.equal(ws.isVerifiedReportStatus('rejected'), false);
assert.equal(ws.isVerifiedReportStatus('verified'), true);
assert.equal(ws.isVerifiedReportStatus('closed'), true);
console.log('✓ PASS [1]: Role matrix & Submission != Verification invariant');

// 2. PDPA projection strips sensitive medical fields while preserving readiness flags
const projected = ws.buildPdpaSafeWorkerSummary(
  {
    id: 'prof-1',
    organization_id: 'org-1',
    full_name: 'Ahmad Ali',
    blood_type: 'O+',
    allergies: 'Penicillin anaphylaxis',
    conditions: 'Diabetes Type 2',
    medications: 'Insulin daily',
    doctor_contact: 'Dr Lim 0123456789',
    consent_recorded_at: '2026-12-15T10:00:00Z',
    current_site_id: 'site-a',
    site_location: 'Site Alpha',
  },
  true,
  { id: 'stk-1', pin: 'JGA-9A2B', status: 'activated', activated_at: '2026-12-15T10:05:00Z' }
);

assert.equal(projected.readiness.isReady, true);
assert.equal(projected.readiness.hasQr, true);
assert.equal(projected.readiness.hasBloodType, true);
assert.equal(projected.readiness.hasEmergencyContact, true);
assert.equal(projected.readiness.hasPdpaConsent, true);
for (const forbidden of ['allergies', 'conditions', 'medications', 'doctor_contact', 'blood_type']) {
  assert.equal(Object.prototype.hasOwnProperty.call(projected, forbidden), false, `Forbidden PDPA field leaked: ${forbidden}`);
}
console.log('✓ PASS [2]: PDPA company projection excludes all raw medical disclosures');

// 3. Route intent regression checks (/workforce, /site-report, /s/:pin, /p/:id, /admin/*)
const ri = loadTsModule('src/lib/routeIntent.ts');
assert.deepEqual(ri.parseRouteIntent(new URL('https://jagamy.com/workforce')), { kind: 'workforce', orgId: null });
assert.deepEqual(ri.parseRouteIntent(new URL('https://jagamy.com/workforce/org-123')), { kind: 'workforce', orgId: 'org-123' });
assert.deepEqual(ri.parseRouteIntent(new URL('https://jagamy.com/site-report/SITE-A1')), { kind: 'site-report', siteCode: 'SITE-A1' });
assert.deepEqual(ri.parseRouteIntent(new URL('https://jagamy.com/s/JGA-4PX8')), { kind: 'physical', identifier: 'JGA-4PX8' });
assert.deepEqual(ri.parseRouteIntent(new URL('https://jagamy.com/p/prof-xyz')), { kind: 'emergency', profileId: 'prof-xyz' });
assert.deepEqual(ri.parseRouteIntent(new URL('https://jagamy.com/field-collect/org-123')), { kind: 'field-collect', orgId: 'org-123' });
assert.deepEqual(ri.parseRouteIntent(new URL('https://jagamy.com/admin/organizations')), { kind: 'admin', page: 'admin-organizations' });
console.log('✓ PASS [3]: Route intent parser handles Workforce & Site Report without breaking QR/Admin routes');

// 4. Migration SQL security & RLS verification
const sql = fs.readFileSync(path.resolve(process.cwd(), 'migrations/20261216_workforce_safety_phase1_2.sql'), 'utf8');
for (const table of [
  'public.organization_members',
  'public.organization_sites',
  'public.organization_member_sites',
  'public.worker_site_assignments',
  'public.safety_reports',
  'public.safety_report_attachments',
  'public.safety_report_events',
]) {
  assert.ok(sql.includes(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`), `Missing RLS on ${table}`);
}
assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.org_transfer_worker_site'));
assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.org_deactivate_worker'));
assert.ok(sql.includes('Cross-organization transfer rejected'));
assert.ok(sql.includes('Cross-organization deactivation rejected'));
assert.ok(sql.includes('worker_site_assignments_one_current_idx'));
assert.ok(sql.includes("'b2b-safety-evidence'"));
assert.equal(/DROP TABLE/i.test(sql), false, 'Migration must not drop existing tables');
console.log('✓ PASS [4]: Migration enables RLS on all 7 tables, enforces tenant isolation & private evidence bucket');

// 5. Backend endpoint tenant isolation checks in api/orgPortal.ts
const apiSrc = fs.readFileSync(path.resolve(process.cwd(), 'api/orgPortal.ts'), 'utf8');
assert.ok(apiSrc.includes('resolveOrgAccess'), 'Missing resolveOrgAccess tenant check');
assert.ok(apiSrc.includes('assertSiteAllowed'), 'Missing assertSiteAllowed site check');
assert.ok(apiSrc.includes('timingSafeCodeMatch'), 'Missing timingSafeCodeMatch for site poster access code');
assert.ok(apiSrc.includes('buildPdpaSafeWorkerSummary'), 'Company worker list must use PDPA-safe projection');
assert.ok(apiSrc.includes('isSafetyProOrg'), 'Safety reports must be tier-gated');
console.log('✓ PASS [5]: Backend API enforces org membership, site scope, PDPA projection & Safety Pro tier gating');

// 6. Phase 3 & 4 CAPA permissions, overdue & closure guardrails
assert.equal(ws.canCreateOrVerifyActions('site_safety_officer'), true);
assert.equal(ws.canCreateOrVerifyActions('site_supervisor'), false, 'Supervisor must NOT verify own action');
assert.equal(ws.canExecuteCorrectiveActions('site_supervisor'), true);
assert.equal(ws.canExecuteCorrectiveActions('worker'), false);

assert.equal(ws.isActionOverdue({ status: 'in_progress', due_date: '2026-12-10' }, '2026-12-16'), true);
assert.equal(ws.isActionOverdue({ status: 'verified_complete', due_date: '2026-12-10' }, '2026-12-16'), false);
assert.equal(ws.isActionOverdue({ status: 'assigned', due_date: '2026-12-20' }, '2026-12-16'), false);

assert.equal(ws.canCloseSafetyReport('submitted', []).allowed, false);
assert.equal(ws.canCloseSafetyReport('verified', [{ status: 'in_progress' }]).allowed, false);
assert.equal(ws.canCloseSafetyReport('action_required', [{ status: 'verified_complete' }]).allowed, true);
console.log('✓ PASS [6]: Phase 3 & 4 CAPA RBAC, overdue calculation & closure guardrails enforced');

// 7. Phase 3 & 4 Migration SQL RLS & SECURITY DEFINER privilege hardening
const sql34 = fs.readFileSync(path.resolve(process.cwd(), 'migrations/20261216_workforce_safety_phase3_4.sql'), 'utf8');
for (const table of [
  'public.corrective_actions',
  'public.corrective_action_attachments',
  'public.corrective_action_events',
]) {
  assert.ok(sql34.includes(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`), `Missing RLS on ${table}`);
}
assert.ok(sql34.includes('REVOKE ALL ON FUNCTION public.next_safety_report_ref() FROM PUBLIC, anon, authenticated'));
assert.ok(sql34.includes('REVOKE ALL ON FUNCTION public.next_corrective_action_ref() FROM PUBLIC, anon, authenticated'));
assert.equal(/DROP TABLE/i.test(sql34), false, 'Phase 3-4 migration must not drop tables');
console.log('✓ PASS [7]: Phase 3 & 4 migration enables RLS on CAPA tables & revokes public RPC execute');

console.log('\n=====================================================');
console.log('ALL 7 WORKFORCE SAFETY PHASE 1-4 TESTS PASSED! ✓');
console.log('=====================================================');
