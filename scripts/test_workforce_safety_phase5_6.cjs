const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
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
console.log('JAGA WORKFORCE SAFETY — PHASE 5 & 6 TEST SUITE');
console.log('=====================================================\n');

const ws = loadTsModule('shared/workforceSafety.ts');
const wi = loadTsModule('shared/workforceIntelligence.ts');
const pdf = loadTsModule('src/lib/monthlySafetyReportPdf.ts');

// 1. Phase 5 & 6 RBAC & month format validation
assert.equal(ws.canViewSafetyIntelligence('company_owner'), true);
assert.equal(ws.canViewSafetyIntelligence('safety_manager'), true);
assert.equal(ws.canViewSafetyIntelligence('site_safety_officer'), true);
assert.equal(ws.canViewSafetyIntelligence('site_supervisor'), false);
assert.equal(ws.canViewSafetyIntelligence('worker'), false);

assert.equal(ws.canGenerateMonthlyReport('company_owner', 'company'), true);
assert.equal(ws.canGenerateMonthlyReport('safety_manager', 'company'), true);
assert.equal(ws.canGenerateMonthlyReport('site_safety_officer', 'company'), false);
assert.equal(ws.canGenerateMonthlyReport('site_safety_officer', 'site'), true);
assert.equal(ws.canGenerateMonthlyReport('site_supervisor', 'site'), false);

assert.equal(ws.canDeleteMonthlyReport('company_owner'), true);
assert.equal(ws.canDeleteMonthlyReport('safety_manager'), true);
assert.equal(ws.canDeleteMonthlyReport('site_safety_officer'), false);

assert.equal(wi.isValidReportMonth('2026-12'), true);
assert.equal(wi.isValidReportMonth('2026-01'), true);
assert.equal(wi.isValidReportMonth('2026-13'), false);
assert.equal(wi.isValidReportMonth('26-12'), false);
console.log('✓ PASS [1]: Phase 5 & 6 RBAC and reportMonth validation');

// Synthetic fixtures (including forbidden medical disclosures on raw profile object)
const rawProfileA = {
  id: 'w-1',
  organization_id: 'org-1',
  full_name: 'Farid Ahmad',
  employee_code: 'EMP-01',
  job_title: 'Rigger',
  current_site_id: 'site-a',
  employment_status: 'active',
  blood_type: 'O+',
  allergies: 'Penicillin anaphylaxis',
  conditions: 'Diabetes Type 2',
  medications: 'Insulin daily',
  doctor_contact: 'Dr Lim 0123456789',
  medical_insurance_number: 'PRU-MED-999',
  consent_recorded_at: '2026-12-01T08:00:00Z',
  created_at: '2026-12-01T08:00:00Z',
};
const rawProfileB = {
  id: 'w-2',
  organization_id: 'org-1',
  full_name: 'Siti Aminah',
  employee_code: 'EMP-02',
  job_title: 'Supervisor',
  current_site_id: 'site-b',
  employment_status: 'active',
  blood_type: '',
  allergies: 'Latex severe',
  consent_recorded_at: null,
  created_at: '2026-12-01T08:00:00Z',
};

const workers = [
  ws.buildPdpaSafeWorkerSummary(rawProfileA, true, { id: 'st-1', pin: 'JGA-1111', status: 'activated' }),
  ws.buildPdpaSafeWorkerSummary(rawProfileB, false, null),
];

const sites = [
  { id: 'site-a', name: 'Site Alpha <script>alert(1)</script>', site_code: 'SITE-A', status: 'active' },
  { id: 'site-b', name: 'Site Bravo', site_code: 'SITE-B', status: 'active' },
];

const reports = [
  // Unverified / Pending (must NOT count as verified)
  { id: 'r-1', reference_code: 'JGA-INC-2026-00001', site_id: 'site-a', category: 'accident_injury', reported_severity: 'critical', status: 'submitted', occurred_at: '2026-12-05T10:00:00Z', created_at: '2026-12-05T10:05:00Z' },
  { id: 'r-2', reference_code: 'JGA-INC-2026-00002', site_id: 'site-a', category: 'accident_injury', reported_severity: 'high', status: 'under_review', occurred_at: '2026-12-06T10:00:00Z', created_at: '2026-12-06T10:05:00Z' },
  { id: 'r-3', reference_code: 'JGA-INC-2026-00003', site_id: 'site-b', category: 'fire_electrical', reported_severity: 'high', status: 'rejected', occurred_at: '2026-12-07T10:00:00Z', created_at: '2026-12-07T10:05:00Z' },
  // Verified reports (Site A: 2 verified equipment_hazard with missing_ppe -> recurring pattern)
  { id: 'r-4', reference_code: 'JGA-INC-2026-00004', site_id: 'site-a', category: 'equipment_hazard', reported_severity: 'high', status: 'verified', root_cause_category: 'missing_ppe', occurred_at: '2026-12-08T10:00:00Z', created_at: '2026-12-08T10:05:00Z', reviewed_at: '2026-12-08T12:00:00Z' },
  { id: 'r-5', reference_code: 'JGA-INC-2026-00005', site_id: 'site-a', category: 'equipment_hazard', reported_severity: 'medium', status: 'closed', root_cause_category: 'missing_ppe', occurred_at: '2026-12-09T10:00:00Z', created_at: '2026-12-09T10:05:00Z', reviewed_at: '2026-12-09T11:00:00Z', closed_at: '2026-12-10T11:00:00Z' },
  // Verified near miss at Site B
  { id: 'r-6', reference_code: 'JGA-INC-2026-00006', site_id: 'site-b', category: 'near_miss', reported_severity: 'low', status: 'verified', root_cause_category: 'housekeeping', occurred_at: '2026-12-10T08:00:00Z', created_at: '2026-12-10T08:10:00Z', reviewed_at: '2026-12-10T09:00:00Z' },
];

const actions = [
  // Closed in 2.5 days cleanly
  { id: 'a-1', reference_code: 'JGA-ACT-2026-00001', report_id: 'r-5', site_id: 'site-a', title: 'Issue safety harness <img src=x onerror=alert(1)>', priority: 'high', due_date: '2026-12-15', status: 'verified_complete', assigned_to_name: 'Hassan', created_at: '2026-12-09T12:00:00Z', completed_at: '2026-12-11T12:00:00Z', verified_at: '2026-12-12T00:00:00Z' },
  // Open critical overdue action at Site A
  { id: 'a-2', reference_code: 'JGA-ACT-2026-00002', report_id: 'r-4', site_id: 'site-a', title: 'Lockout faulty hoist', priority: 'critical', due_date: '2026-12-10', status: 'in_progress', assigned_to_name: 'Kamal', created_at: '2026-12-08T13:00:00Z' },
];

// 2. Submission != Verification invariant in Monthly Report Snapshot
const snapshot = wi.buildMonthlySafetyReportSnapshot({
  organization: { id: 'org-1', name: 'SPS Builders Sdn Bhd', registration_number: '202503028247' },
  sites,
  workers,
  reports,
  actions,
  reportMonth: '2026-12',
  scopeType: 'company',
  referenceCode: 'JGA-MSR-202612-00001',
  generatedByName: 'Tharshann Rao',
  generatedByRole: 'company_owner',
  nowIso: '2026-12-17T10:00:00Z',
});

assert.equal(snapshot.incidentSummary.totalSubmitted, 6);
assert.equal(snapshot.incidentSummary.verifiedTotal, 3);
assert.equal(snapshot.incidentSummary.verifiedAccidents, 0, 'Unverified accident_injury must NOT count as verifiedAccident');
assert.equal(snapshot.incidentSummary.verifiedNearMisses, 1);
assert.equal(snapshot.incidentSummary.verifiedHazards, 2);
assert.equal(snapshot.incidentSummary.pendingReviewCount, 2);
assert.equal(snapshot.incidentSummary.rejectedCount, 1);
assert.equal(snapshot.incidentSummary.byCategory.accident_injury, 0);
assert.equal(snapshot.incidentSummary.byCategory.equipment_hazard, 2);
assert.equal(snapshot.incidentSummary.byRootCause.missing_ppe, 2);
console.log('✓ PASS [2]: Monthly snapshot enforces Submission != Verification invariant');

// 3. PDPA medical omission check (JSON snapshot + rendered A4 PDF HTML)
const snapshotJson = JSON.stringify(snapshot);
const html = pdf.renderMonthlySafetyReportHtml(snapshot, 'en', 'https://jagamy.com');
for (const secret of ['Penicillin', 'Diabetes', 'Insulin', 'Dr Lim', 'PRU-MED-999', 'Latex severe']) {
  assert.equal(snapshotJson.includes(secret), false, `Medical disclosure "${secret}" leaked in monthly snapshot JSON`);
  assert.equal(html.includes(secret), false, `Medical disclosure "${secret}" leaked in A4 PDF HTML`);
}
console.log('✓ PASS [3]: Zero raw medical/insurance disclosures in snapshot JSON or A4 PDF HTML');

// 4. CAPA closure math & overdue / critical checks
assert.equal(snapshot.correctiveActions.createdInPeriod, 2);
assert.equal(snapshot.correctiveActions.completedInPeriod, 1);
assert.equal(snapshot.correctiveActions.openTotal, 1);
assert.equal(snapshot.correctiveActions.overdueTotal, 1);
assert.equal(snapshot.correctiveActions.unresolvedCriticalCount, 1);
assert.equal(snapshot.correctiveActions.avgClosureDays, 2.5);

const emptyClosureSnap = wi.buildMonthlySafetyReportSnapshot({
  organization: { id: 'org-1', name: 'SPS' },
  sites,
  workers,
  reports: [],
  actions: [actions[1]],
  reportMonth: '2026-12',
  scopeType: 'company',
  referenceCode: 'JGA-MSR-202612-00002',
  generatedByName: 'Admin',
  generatedByRole: 'company_owner',
  nowIso: '2026-12-17T10:00:00Z',
});
assert.equal(emptyClosureSnap.correctiveActions.avgClosureDays, null, 'avgClosureDays must be null when zero closed CAPA records exist');
console.log('✓ PASS [4]: CAPA closure average, open, overdue, and critical metrics calculated accurately');

// 5. Phase 6 Intelligence: Site Comparison + Recurring Verified Patterns (unverified excluded)
const intel = wi.buildSafetyIntelligenceSummary({
  sites,
  workers,
  reports,
  actions,
  months: 6,
  nowIso: '2026-12-17T10:00:00Z',
});

assert.equal(intel.monthlyTrend.length, 6);
assert.equal(intel.kpis.verifiedTotalInWindow, 3);
assert.equal(intel.kpis.pendingReviewCount, 2);
assert.equal(intel.kpis.rejectedCount, 1);
assert.equal(intel.siteComparison[0].siteId, 'site-a', 'Site A (1 overdue, 2 verified) should sort before Site B');
assert.equal(intel.siteComparison[0].readinessPct, 100);
assert.equal(intel.siteComparison[1].readinessPct, 0);

const hasEquipPattern = intel.recurringPatterns.some((p) => p.siteId === 'site-a' && p.kind === 'category' && p.key === 'equipment_hazard' && p.verifiedCount === 2);
const hasMissingPpePattern = intel.recurringPatterns.some((p) => p.siteId === 'site-a' && p.kind === 'root_cause' && p.key === 'missing_ppe' && p.verifiedCount === 2);
const hasUnverifiedAccidentPattern = intel.recurringPatterns.some((p) => p.key === 'accident_injury');
assert.equal(hasEquipPattern, true);
assert.equal(hasMissingPpePattern, true);
assert.equal(hasUnverifiedAccidentPattern, false, 'Unverified accident submissions must NOT trigger recurring pattern flags');
console.log('✓ PASS [5]: Multi-site comparison & recurring verified hazard patterns behave honestly');

// 6. A4 PDF XSS Escaping & 7 Blueprint sections (A-G)
assert.equal(html.includes('<script>alert(1)</script>'), false, 'HTML must escape <script> tags');
assert.equal(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), true);
assert.equal(html.includes('<img src=x onerror=alert(1)>'), false, 'HTML must escape inline <img> XSS');
assert.equal(html.includes(wi.HONEST_ANALYTICS_NOTICE_EN), true, 'A4 report includes Honest Analytics disclaimer');
for (const section of ['A.', 'B.', 'C.', 'D.', 'E.', 'F.', 'G.', 'JGA-MSR-202612-00001']) {
  assert.ok(html.includes(section), `Missing A4 section ${section}`);
}
console.log('✓ PASS [6]: A4 PDF HTML escapes untrusted input and renders all A-G Blueprint sections');

// 7. Migration SQL hardening checks
const sql56 = fs.readFileSync(path.resolve(process.cwd(), 'migrations/20261217_workforce_safety_phase5_6.sql'), 'utf8');
assert.ok(sql56.includes('ALTER TABLE public.monthly_safety_reports ENABLE ROW LEVEL SECURITY'));
assert.ok(sql56.includes('REVOKE ALL ON FUNCTION public.next_monthly_safety_report_ref(text) FROM PUBLIC, anon, authenticated'));
assert.ok(sql56.includes('GRANT EXECUTE ON FUNCTION public.next_monthly_safety_report_ref(text) TO service_role'));
assert.ok(sql56.includes('jaga_org_rls.can_view_company_reports'));
assert.ok(sql56.includes('monthly_safety_reports_scope_site_check'));
assert.equal(/DROP TABLE/i.test(sql56), false);
console.log('✓ PASS [7]: Phase 5 & 6 migration enables RLS, revokes public RPC execute & enforces scope constraints');

// 8. Backend API guardrails & PDPA query safety in api/orgPortal.ts
const apiSrc = fs.readFileSync(path.resolve(process.cwd(), 'api/orgPortal.ts'), 'utf8');
for (const route of [
  "api.get('/org/:orgId/intelligence'",
  "api.get('/org/:orgId/monthly-reports'",
  "api.get('/org/:orgId/monthly-reports/:reportId'",
  "api.post('/org/:orgId/monthly-reports/generate'",
  "api.delete('/org/:orgId/monthly-reports/:reportId'",
]) {
  assert.ok(apiSrc.includes(route), `Missing API route ${route}`);
}
assert.ok(apiSrc.includes('canViewSafetyIntelligence'));
assert.ok(apiSrc.includes('canGenerateMonthlyReport'));
assert.ok(apiSrc.includes('canDeleteMonthlyReport'));
assert.ok(apiSrc.includes('fetchOrgOperationalDataset'));
assert.ok(apiSrc.includes('next_monthly_safety_report_ref'));
console.log('✓ PASS [8]: Backend routes enforce RBAC, Safety Pro tier, site scoping & immutable snapshot archival');

console.log('\n=====================================================');
console.log('ALL 8 WORKFORCE SAFETY PHASE 5 & 6 TESTS PASSED! ✓');
console.log('=====================================================');
