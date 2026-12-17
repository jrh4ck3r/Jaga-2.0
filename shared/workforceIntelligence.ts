import {
  CORRECTIVE_ACTION_PRIORITIES,
  ROOT_CAUSE_CATEGORIES,
  SAFETY_REPORT_CATEGORIES,
  SAFETY_REPORT_SEVERITIES,
  isActionOpen,
  isActionOverdue,
  isPendingReportStatus,
  isVerifiedReportStatus,
  type OrgMemberRole,
  type PdpaSafeWorkerSummary,
} from './workforceSafety.js';

export const HONEST_ANALYTICS_NOTICE_EN =
  'Honest Safety Intelligence: Metrics summarize verified historical reports, CAPA closure records, and current emergency profile readiness. JAGA does not predict accidents or certify DOSH/regulatory site compliance.';

export const HONEST_ANALYTICS_NOTICE_BM =
  'Analitik Keselamatan Telus: Metrik meringkaskan laporan sejarah yang telah disahkan, rekod penutupan CAPA, dan kesediaan profil kecemasan semasa. JAGA tidak meramal kemalangan atau mengesahkan pematuhan peraturan/JKKP secara rasmi.';

export interface SiteComparisonRow {
  siteId: string;
  siteName: string;
  siteCode: string;
  siteStatus: string;
  workersCount: number;
  qrActivatedCount: number;
  readinessPct: number;
  submittedInPeriod: number;
  verifiedInPeriod: number;
  verifiedAccidents: number;
  verifiedNearMisses: number;
  verifiedHazards: number;
  pendingReviewCount: number;
  openActions: number;
  overdueActions: number;
  closedActionsInPeriod: number;
}

export interface MonthlyTrendBucket {
  month: string;
  submitted: number;
  verifiedAccidents: number;
  verifiedNearMisses: number;
  verifiedHazards: number;
  capaClosed: number;
}

export interface RecurringPatternFlag {
  kind: 'category' | 'root_cause';
  siteId: string;
  siteName: string;
  siteCode: string;
  key: string;
  verifiedCount: number;
  latestOccurredAt: string | null;
}

export interface MonthlySafetyReportSnapshot {
  meta: {
    referenceCode: string;
    reportMonth: string;
    scopeType: 'company' | 'site';
    organizationId: string;
    organizationName: string;
    organizationSsm: string | null;
    siteId: string | null;
    siteName: string | null;
    siteCode: string | null;
    generatedAt: string;
    generatedByName: string;
    generatedByRole: OrgMemberRole | string;
    honestAnalyticsNoticeEn: string;
    honestAnalyticsNoticeBm: string;
  };
  executiveSummary: {
    reportingPeriodLabel: string;
    sitesCoveredCount: number;
    totalSitesCount: number;
    keyObservations: string[];
    outstandingHighlights: string[];
  };
  workforceReadiness: {
    registeredWorkers: number;
    activeWorkers: number;
    inactiveWorkers: number;
    qrActivatedCount: number;
    qrCoveragePct: number;
    emergencyReadyCount: number;
    readinessPct: number;
  };
  incidentSummary: {
    totalSubmitted: number;
    verifiedTotal: number;
    verifiedAccidents: number;
    verifiedNearMisses: number;
    verifiedHazards: number;
    verifiedProcedureViolations: number;
    verifiedOther: number;
    pendingReviewCount: number;
    rejectedCount: number;
    closedCount: number;
    byCategory: Record<string, number>;
    bySeverity: Record<string, number>;
    byRootCause: Record<string, number>;
  };
  correctiveActions: {
    createdInPeriod: number;
    completedInPeriod: number;
    openTotal: number;
    overdueTotal: number;
    unresolvedCriticalCount: number;
    closedWithDurationCount: number;
    avgClosureDays: number | null;
  };
  siteComparison: SiteComparisonRow[];
  managementRecommendations: string[];
  supportingRecords: {
    reports: Array<{
      referenceCode: string;
      occurredAt: string;
      siteName: string;
      category: string;
      severity: string;
      status: string;
      isVerified: boolean;
      rootCauseCategory: string | null;
      reviewedAt: string | null;
      closedAt: string | null;
    }>;
    actions: Array<{
      referenceCode: string;
      reportRef: string | null;
      siteName: string;
      title: string;
      priority: string;
      dueDate: string;
      status: string;
      isOverdue: boolean;
      assignedToName: string;
      verifiedAt: string | null;
    }>;
  };
}

export interface SafetyIntelligenceSummary {
  months: 1 | 3 | 6 | 12;
  siteIdFilter: string | null;
  generatedAt: string;
  honestAnalyticsNoticeEn: string;
  honestAnalyticsNoticeBm: string;
  kpis: {
    totalSites: number;
    activeWorkers: number;
    readinessPct: number;
    totalSubmittedInWindow: number;
    verifiedTotalInWindow: number;
    pendingReviewCount: number;
    rejectedCount: number;
    openActionsCount: number;
    overdueActionsCount: number;
    avgCapaClosureDays: number | null;
  };
  byCategory: Record<string, number>;
  byRootCause: Record<string, number>;
  bySeverity: Record<string, number>;
  monthlyTrend: MonthlyTrendBucket[];
  siteComparison: SiteComparisonRow[];
  recurringPatterns: RecurringPatternFlag[];
}

export interface IntelligenceSiteInput {
  id: string;
  name: string;
  site_code: string;
  status?: string | null;
}

export interface IntelligenceReportInput {
  id: string;
  reference_code: string;
  site_id: string;
  category: string;
  reported_severity: string;
  status: string;
  occurred_at?: string | null;
  created_at: string;
  reviewed_at?: string | null;
  closed_at?: string | null;
  root_cause_category?: string | null;
}

export interface IntelligenceActionInput {
  id: string;
  reference_code: string;
  report_id?: string | null;
  site_id: string;
  title: string;
  priority: string;
  due_date: string;
  status: string;
  assigned_to_name: string;
  created_at: string;
  completed_at?: string | null;
  verified_at?: string | null;
}

export interface BuildMonthlySnapshotInput {
  organization: {
    id: string;
    name: string;
    registration_number?: string | null;
  };
  sites: IntelligenceSiteInput[];
  workers: PdpaSafeWorkerSummary[];
  reports: IntelligenceReportInput[];
  actions: IntelligenceActionInput[];
  reportMonth: string;
  scopeType: 'company' | 'site';
  siteId?: string | null;
  referenceCode: string;
  generatedByName: string;
  generatedByRole: OrgMemberRole | string;
  nowIso?: string;
}

export interface BuildIntelligenceInput {
  sites: IntelligenceSiteInput[];
  workers: PdpaSafeWorkerSummary[];
  reports: IntelligenceReportInput[];
  actions: IntelligenceActionInput[];
  months: 1 | 3 | 6 | 12;
  siteIdFilter?: string | null;
  nowIso?: string;
}

const HAZARD_CATEGORIES = new Set([
  'unsafe_condition',
  'equipment_hazard',
  'fire_electrical',
  'environmental',
]);

export function isValidReportMonth(month: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(month || '').trim());
}

function monthKeyFromIso(value: string | null | undefined): string {
  const s = String(value || '').trim();
  if (s.length >= 7 && /^\d{4}-\d{2}/.test(s)) {
    return s.slice(0, 7);
  }
  return '';
}

function formatMonthLabel(reportMonth: string): string {
  if (!isValidReportMonth(reportMonth)) return reportMonth;
  const [y, m] = reportMonth.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return dt.toLocaleDateString('en-MY', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function computeAvgClosureDays(
  actions: IntelligenceActionInput[]
): { count: number; avgDays: number | null } {
  let totalDays = 0;
  let count = 0;
  for (const a of actions) {
    if (a.status !== 'verified_complete') continue;
    const endRaw = a.verified_at || a.completed_at;
    if (!endRaw || !a.created_at) continue;
    const startMs = Date.parse(a.created_at);
    const endMs = Date.parse(endRaw);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) continue;
    totalDays += (endMs - startMs) / (1000 * 60 * 60 * 24);
    count += 1;
  }
  if (count === 0) return { count: 0, avgDays: null };
  return { count, avgDays: Math.round((totalDays / count) * 10) / 10 };
}

function buildEmptyRecord<T extends string>(keys: readonly T[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of keys) out[k] = 0;
  return out;
}

function computeSiteComparisonRows(
  sites: IntelligenceSiteInput[],
  workers: PdpaSafeWorkerSummary[],
  reports: IntelligenceReportInput[],
  actions: IntelligenceActionInput[],
  todayIso: string,
  allowedMonths: Set<string> | null
): SiteComparisonRow[] {
  const rows: SiteComparisonRow[] = sites.map((site) => {
    const siteWorkers = workers.filter((w) => w.current_site_id === site.id && w.employment_status === 'active');
    const qrCount = siteWorkers.filter((w) => w.readiness.hasQr).length;
    const readyCount = siteWorkers.filter((w) => w.readiness.isReady).length;
    const readinessPct = siteWorkers.length > 0 ? Math.round((readyCount / siteWorkers.length) * 100) : 0;

    const siteReportsInPeriod = reports.filter((r) => {
      if (r.site_id !== site.id) return false;
      if (!allowedMonths) return true;
      const m = monthKeyFromIso(r.occurred_at || r.created_at);
      return allowedMonths.has(m);
    });

    const verifiedReports = siteReportsInPeriod.filter((r) => isVerifiedReportStatus(r.status));
    const verifiedAccidents = verifiedReports.filter((r) => r.category === 'accident_injury').length;
    const verifiedNearMisses = verifiedReports.filter((r) => r.category === 'near_miss').length;
    const verifiedHazards = verifiedReports.filter((r) => HAZARD_CATEGORIES.has(r.category)).length;
    const pendingReviewCount = siteReportsInPeriod.filter((r) => isPendingReportStatus(r.status)).length;

    const siteActions = actions.filter((a) => a.site_id === site.id);
    const openActions = siteActions.filter((a) => isActionOpen(a.status)).length;
    const overdueActions = siteActions.filter((a) => isActionOverdue(a, todayIso)).length;
    const closedActionsInPeriod = siteActions.filter((a) => {
      if (a.status !== 'verified_complete') return false;
      if (!allowedMonths) return true;
      const m = monthKeyFromIso(a.verified_at || a.completed_at || a.created_at);
      return allowedMonths.has(m);
    }).length;

    return {
      siteId: site.id,
      siteName: site.name,
      siteCode: site.site_code,
      siteStatus: site.status || 'active',
      workersCount: siteWorkers.length,
      qrActivatedCount: qrCount,
      readinessPct,
      submittedInPeriod: siteReportsInPeriod.length,
      verifiedInPeriod: verifiedReports.length,
      verifiedAccidents,
      verifiedNearMisses,
      verifiedHazards,
      pendingReviewCount,
      openActions,
      overdueActions,
      closedActionsInPeriod,
    };
  });

  rows.sort((a, b) => {
    if (b.overdueActions !== a.overdueActions) return b.overdueActions - a.overdueActions;
    if (b.verifiedInPeriod !== a.verifiedInPeriod) return b.verifiedInPeriod - a.verifiedInPeriod;
    return a.siteName.localeCompare(b.siteName);
  });

  return rows;
}

export function buildMonthlySafetyReportSnapshot(
  input: BuildMonthlySnapshotInput
): MonthlySafetyReportSnapshot {
  const nowIso = input.nowIso || new Date().toISOString();
  const todayIso = nowIso.slice(0, 10);
  const scopeSite =
    input.scopeType === 'site' && input.siteId
      ? input.sites.find((s) => s.id === input.siteId) || null
      : null;

  const scopedSites = scopeSite ? [scopeSite] : input.sites;
  const scopedSiteIds = new Set(scopedSites.map((s) => s.id));
  const siteMap = new Map(input.sites.map((s) => [s.id, s]));

  // Scope workers & point-in-time operational items cleanly
  const scopedWorkers = input.workers.filter((w) =>
    scopeSite ? w.current_site_id === scopeSite.id : true
  );
  const activeWorkers = scopedWorkers.filter((w) => w.employment_status === 'active');
  const inactiveWorkers = scopedWorkers.length - activeWorkers.length;
  const qrActivatedCount = activeWorkers.filter((w) => w.readiness.hasQr).length;
  const emergencyReadyCount = activeWorkers.filter((w) => w.readiness.isReady).length;
  const qrCoveragePct =
    activeWorkers.length > 0 ? Math.round((qrActivatedCount / activeWorkers.length) * 100) : 0;
  const readinessPct =
    activeWorkers.length > 0 ? Math.round((emergencyReadyCount / activeWorkers.length) * 100) : 0;

  // Scope reports & filter period to input.reportMonth (YYYY-MM)
  const scopedReportsAll = input.reports.filter((r) => scopedSiteIds.has(r.site_id));
  const periodReports = scopedReportsAll.filter(
    (r) => monthKeyFromIso(r.occurred_at || r.created_at) === input.reportMonth
  );

  // Submission != Verification invariant
  const verifiedReports = periodReports.filter((r) => isVerifiedReportStatus(r.status));
  const pendingReports = periodReports.filter((r) => isPendingReportStatus(r.status));
  const rejectedReports = periodReports.filter((r) => r.status === 'rejected');
  const closedReports = verifiedReports.filter((r) => r.status === 'closed');

  const verifiedAccidents = verifiedReports.filter((r) => r.category === 'accident_injury').length;
  const verifiedNearMisses = verifiedReports.filter((r) => r.category === 'near_miss').length;
  const verifiedHazards = verifiedReports.filter((r) => HAZARD_CATEGORIES.has(r.category)).length;
  const verifiedProcedureViolations = verifiedReports.filter(
    (r) => r.category === 'procedure_violation'
  ).length;
  const verifiedOther = verifiedReports.filter((r) => r.category === 'other').length;

  const byCategory = buildEmptyRecord(SAFETY_REPORT_CATEGORIES);
  const bySeverity = buildEmptyRecord(SAFETY_REPORT_SEVERITIES);
  const byRootCause = buildEmptyRecord(ROOT_CAUSE_CATEGORIES);

  for (const r of verifiedReports) {
    if (r.category in byCategory) byCategory[r.category] += 1;
    else byCategory.other = (byCategory.other || 0) + 1;

    if (r.reported_severity in bySeverity) bySeverity[r.reported_severity] += 1;

    if (r.root_cause_category) {
      if (r.root_cause_category in byRootCause) byRootCause[r.root_cause_category] += 1;
      else byRootCause.other = (byRootCause.other || 0) + 1;
    }
  }

  // Scope corrective actions
  const scopedActions = input.actions.filter((a) => scopedSiteIds.has(a.site_id));
  const createdInPeriod = scopedActions.filter(
    (a) => monthKeyFromIso(a.created_at) === input.reportMonth
  ).length;
  const completedActionsInPeriod = scopedActions.filter(
    (a) =>
      a.status === 'verified_complete' &&
      monthKeyFromIso(a.verified_at || a.completed_at || a.created_at) === input.reportMonth
  );
  const openActions = scopedActions.filter((a) => isActionOpen(a.status));
  const overdueActions = openActions.filter((a) => isActionOverdue(a, todayIso));
  const unresolvedCriticalCount = openActions.filter(
    (a) => a.priority === 'critical'
  ).length;

  const durationActions =
    completedActionsInPeriod.length > 0
      ? completedActionsInPeriod
      : scopedActions.filter((a) => a.status === 'verified_complete');
  const closureStats = computeAvgClosureDays(durationActions);

  const allowedMonths = new Set([input.reportMonth]);
  const siteComparison = computeSiteComparisonRows(
    scopedSites,
    input.workers,
    input.reports,
    input.actions,
    todayIso,
    allowedMonths
  );

  // Evidence-based Management Recommendations (Section F) — deterministic & non-predictive
  const recommendations: string[] = [];
  if (overdueActions.length > 0) {
    recommendations.push(
      `Prioritize closure of ${overdueActions.length} overdue corrective action(s) currently past due date.`
    );
  }
  if (unresolvedCriticalCount > 0) {
    recommendations.push(
      `Escalate ${unresolvedCriticalCount} open critical-priority corrective action(s) for urgent verification.`
    );
  }
  if (activeWorkers.length > 0 && readinessPct < 85) {
    recommendations.push(
      `Raise workforce emergency readiness from ${readinessPct}% toward >=85% by completing QR activations, emergency contacts, and PDPA consents.`
    );
  }
  if (pendingReports.length > 0) {
    recommendations.push(
      `Review ${pendingReports.length} submitted safety report(s) from ${input.reportMonth} awaiting officer classification.`
    );
  }

  for (const row of siteComparison) {
    const siteVerifiedHazards = row.verifiedAccidents + row.verifiedNearMisses + row.verifiedHazards;
    if (siteVerifiedHazards >= 2) {
      recommendations.push(
        `Conduct a focused safety toolbox briefing at ${row.siteName} (${row.siteCode}) following ${siteVerifiedHazards} verified incident/hazard reports in ${input.reportMonth}.`
      );
    }
  }

  if (recommendations.length === 0) {
    recommendations.push(
      `Maintain current monthly inspection discipline, verified report turnaround, and emergency QR readiness checks across covered sites.`
    );
  }

  const keyObservations: string[] = [
    `${periodReports.length} safety submission(s) logged in ${formatMonthLabel(input.reportMonth)}: ${verifiedReports.length} verified (${verifiedAccidents} accident/injury, ${verifiedNearMisses} near miss, ${verifiedHazards} hazards), ${pendingReports.length} pending review, ${rejectedReports.length} rejected.`,
    `Active workforce readiness stands at ${readinessPct}% (${emergencyReadyCount}/${activeWorkers.length} workers equipped with activated QR, contact, and PDPA consent).`,
    `CAPA status: ${completedActionsInPeriod.length} action(s) verified complete during period; ${openActions.length} currently open (${overdueActions.length} overdue).`,
  ];

  const outstandingHighlights: string[] = [];
  if (overdueActions.length > 0) {
    outstandingHighlights.push(`${overdueActions.length} overdue CAPA task(s) require immediate follow-up.`);
  }
  if (pendingReports.length > 0) {
    outstandingHighlights.push(`${pendingReports.length} submitted report(s) awaiting officer verification.`);
  }
  if (activeWorkers.length > 0 && emergencyReadyCount < activeWorkers.length) {
    outstandingHighlights.push(
      `${activeWorkers.length - emergencyReadyCount} active worker(s) missing complete QR/contact/PDPA readiness.`
    );
  }
  if (outstandingHighlights.length === 0) {
    outstandingHighlights.push('No overdue CAPA tasks or unreviewed period submissions outstanding at generation time.');
  }

  const reportMap = new Map(input.reports.map((r) => [r.id, r]));

  const supportingReports = [...periodReports]
    .sort((a, b) => String(b.occurred_at || b.created_at).localeCompare(String(a.occurred_at || a.created_at)))
    .map((r) => {
      const site = siteMap.get(r.site_id);
      return {
        referenceCode: r.reference_code,
        occurredAt: r.occurred_at || r.created_at,
        siteName: site ? `${site.name} (${site.site_code})` : 'Unknown Site',
        category: r.category,
        severity: r.reported_severity,
        status: r.status,
        isVerified: isVerifiedReportStatus(r.status),
        rootCauseCategory: r.root_cause_category || null,
        reviewedAt: r.reviewed_at || null,
        closedAt: r.closed_at || null,
      };
    });

  const periodActionIds = new Set<string>();
  const relevantActions = scopedActions.filter((a) => {
    const createdIn = monthKeyFromIso(a.created_at) === input.reportMonth;
    const verifiedIn = monthKeyFromIso(a.verified_at || a.completed_at) === input.reportMonth;
    const stillOpen = isActionOpen(a.status);
    return createdIn || verifiedIn || stillOpen;
  });

  const supportingActions = relevantActions
    .filter((a) => {
      if (periodActionIds.has(a.id)) return false;
      periodActionIds.add(a.id);
      return true;
    })
    .map((a) => {
      const site = siteMap.get(a.site_id);
      const linkedReport = a.report_id ? reportMap.get(a.report_id) : null;
      return {
        referenceCode: a.reference_code,
        reportRef: linkedReport?.reference_code || null,
        siteName: site ? `${site.name} (${site.site_code})` : 'Unknown Site',
        title: a.title,
        priority: CORRECTIVE_ACTION_PRIORITIES.includes(a.priority as any) ? a.priority : 'medium',
        dueDate: a.due_date,
        status: a.status,
        isOverdue: isActionOverdue(a, todayIso),
        assignedToName: a.assigned_to_name,
        verifiedAt: a.verified_at || null,
      };
    });

  return {
    meta: {
      referenceCode: input.referenceCode,
      reportMonth: input.reportMonth,
      scopeType: input.scopeType,
      organizationId: input.organization.id,
      organizationName: input.organization.name,
      organizationSsm: input.organization.registration_number || null,
      siteId: scopeSite ? scopeSite.id : null,
      siteName: scopeSite ? scopeSite.name : null,
      siteCode: scopeSite ? scopeSite.site_code : null,
      generatedAt: nowIso,
      generatedByName: input.generatedByName,
      generatedByRole: input.generatedByRole,
      honestAnalyticsNoticeEn: HONEST_ANALYTICS_NOTICE_EN,
      honestAnalyticsNoticeBm: HONEST_ANALYTICS_NOTICE_BM,
    },
    executiveSummary: {
      reportingPeriodLabel: formatMonthLabel(input.reportMonth),
      sitesCoveredCount: scopedSites.filter((s) => (s.status || 'active') === 'active').length,
      totalSitesCount: scopedSites.length,
      keyObservations,
      outstandingHighlights,
    },
    workforceReadiness: {
      registeredWorkers: scopedWorkers.length,
      activeWorkers: activeWorkers.length,
      inactiveWorkers,
      qrActivatedCount,
      qrCoveragePct,
      emergencyReadyCount,
      readinessPct,
    },
    incidentSummary: {
      totalSubmitted: periodReports.length,
      verifiedTotal: verifiedReports.length,
      verifiedAccidents,
      verifiedNearMisses,
      verifiedHazards,
      verifiedProcedureViolations,
      verifiedOther,
      pendingReviewCount: pendingReports.length,
      rejectedCount: rejectedReports.length,
      closedCount: closedReports.length,
      byCategory,
      bySeverity,
      byRootCause,
    },
    correctiveActions: {
      createdInPeriod,
      completedInPeriod: completedActionsInPeriod.length,
      openTotal: openActions.length,
      overdueTotal: overdueActions.length,
      unresolvedCriticalCount,
      closedWithDurationCount: closureStats.count,
      avgClosureDays: closureStats.avgDays,
    },
    siteComparison,
    managementRecommendations: recommendations,
    supportingRecords: {
      reports: supportingReports,
      actions: supportingActions,
    },
  };
}

function getRecentMonthsList(months: number, nowIso: string): string[] {
  const baseDate = new Date(nowIso);
  const year = baseDate.getUTCFullYear();
  const monthIdx = baseDate.getUTCMonth();
  const out: string[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const dt = new Date(Date.UTC(year, monthIdx - i, 1));
    out.push(`${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

export function buildSafetyIntelligenceSummary(
  input: BuildIntelligenceInput
): SafetyIntelligenceSummary {
  const nowIso = input.nowIso || new Date().toISOString();
  const todayIso = nowIso.slice(0, 10);
  const validMonths: 1 | 3 | 6 | 12 =
    input.months === 1 || input.months === 3 || input.months === 12 ? input.months : 6;

  const monthList = getRecentMonthsList(validMonths, nowIso);
  const allowedMonths = new Set(monthList);

  const filteredSite = input.siteIdFilter
    ? input.sites.find((s) => s.id === input.siteIdFilter) || null
    : null;
  const scopedSites = filteredSite ? [filteredSite] : input.sites;
  const scopedSiteIds = new Set(scopedSites.map((s) => s.id));
  const siteMap = new Map(input.sites.map((s) => [s.id, s]));

  const activeWorkers = input.workers.filter(
    (w) =>
      w.employment_status === 'active' &&
      (filteredSite ? w.current_site_id === filteredSite.id : true)
  );
  const readyCount = activeWorkers.filter((w) => w.readiness.isReady).length;
  const readinessPct =
    activeWorkers.length > 0 ? Math.round((readyCount / activeWorkers.length) * 100) : 0;

  const windowReports = input.reports.filter((r) => {
    if (!scopedSiteIds.has(r.site_id)) return false;
    const m = monthKeyFromIso(r.occurred_at || r.created_at);
    return allowedMonths.has(m);
  });

  // Strict Submission != Verification invariant
  const verifiedWindowReports = windowReports.filter((r) => isVerifiedReportStatus(r.status));
  const pendingReviewCount = windowReports.filter((r) => isPendingReportStatus(r.status)).length;
  const rejectedCount = windowReports.filter((r) => r.status === 'rejected').length;

  const byCategory = buildEmptyRecord(SAFETY_REPORT_CATEGORIES);
  const byRootCause = buildEmptyRecord(ROOT_CAUSE_CATEGORIES);
  const bySeverity = buildEmptyRecord(SAFETY_REPORT_SEVERITIES);

  for (const r of verifiedWindowReports) {
    if (r.category in byCategory) byCategory[r.category] += 1;
    else byCategory.other = (byCategory.other || 0) + 1;

    if (r.reported_severity in bySeverity) bySeverity[r.reported_severity] += 1;

    if (r.root_cause_category) {
      if (r.root_cause_category in byRootCause) byRootCause[r.root_cause_category] += 1;
      else byRootCause.other = (byRootCause.other || 0) + 1;
    }
  }

  const scopedActions = input.actions.filter((a) => scopedSiteIds.has(a.site_id));
  const openActionsCount = scopedActions.filter((a) => isActionOpen(a.status)).length;
  const overdueActionsCount = scopedActions.filter((a) => isActionOverdue(a, todayIso)).length;
  const windowClosedActions = scopedActions.filter(
    (a) =>
      a.status === 'verified_complete' &&
      allowedMonths.has(monthKeyFromIso(a.verified_at || a.completed_at || a.created_at))
  );
  const closureStats = computeAvgClosureDays(
    windowClosedActions.length > 0
      ? windowClosedActions
      : scopedActions.filter((a) => a.status === 'verified_complete')
  );

  // Monthly Trend Buckets
  const monthlyTrend: MonthlyTrendBucket[] = monthList.map((m) => {
    const mReports = windowReports.filter(
      (r) => monthKeyFromIso(r.occurred_at || r.created_at) === m
    );
    const mVerified = mReports.filter((r) => isVerifiedReportStatus(r.status));
    const mCapaClosed = scopedActions.filter(
      (a) =>
        a.status === 'verified_complete' &&
        monthKeyFromIso(a.verified_at || a.completed_at || a.created_at) === m
    ).length;
    return {
      month: m,
      submitted: mReports.length,
      verifiedAccidents: mVerified.filter((r) => r.category === 'accident_injury').length,
      verifiedNearMisses: mVerified.filter((r) => r.category === 'near_miss').length,
      verifiedHazards: mVerified.filter((r) => HAZARD_CATEGORIES.has(r.category)).length,
      capaClosed: mCapaClosed,
    };
  });

  // Site comparison
  const siteComparison = computeSiteComparisonRows(
    scopedSites,
    input.workers,
    input.reports,
    input.actions,
    todayIso,
    allowedMonths
  );

  // Recurring Verified Patterns (>= 2 verified reports at the same site for category or root cause)
  const catBuckets = new Map<string, { siteId: string; key: string; count: number; latest: string | null }>();
  const rcBuckets = new Map<string, { siteId: string; key: string; count: number; latest: string | null }>();

  for (const r of verifiedWindowReports) {
    const occ = r.occurred_at || r.created_at || null;
    const catId = `${r.site_id}::${r.category}`;
    const existingCat = catBuckets.get(catId) || { siteId: r.site_id, key: r.category, count: 0, latest: occ };
    existingCat.count += 1;
    if (occ && (!existingCat.latest || occ > existingCat.latest)) existingCat.latest = occ;
    catBuckets.set(catId, existingCat);

    if (r.root_cause_category) {
      const rcId = `${r.site_id}::${r.root_cause_category}`;
      const existingRc = rcBuckets.get(rcId) || {
        siteId: r.site_id,
        key: r.root_cause_category,
        count: 0,
        latest: occ,
      };
      existingRc.count += 1;
      if (occ && (!existingRc.latest || occ > existingRc.latest)) existingRc.latest = occ;
      rcBuckets.set(rcId, existingRc);
    }
  }

  const recurringPatterns: RecurringPatternFlag[] = [];
  for (const entry of catBuckets.values()) {
    if (entry.count < 2) continue;
    const site = siteMap.get(entry.siteId);
    recurringPatterns.push({
      kind: 'category',
      siteId: entry.siteId,
      siteName: site?.name || 'Unknown Site',
      siteCode: site?.site_code || '-',
      key: entry.key,
      verifiedCount: entry.count,
      latestOccurredAt: entry.latest,
    });
  }
  for (const entry of rcBuckets.values()) {
    if (entry.count < 2) continue;
    const site = siteMap.get(entry.siteId);
    recurringPatterns.push({
      kind: 'root_cause',
      siteId: entry.siteId,
      siteName: site?.name || 'Unknown Site',
      siteCode: site?.site_code || '-',
      key: entry.key,
      verifiedCount: entry.count,
      latestOccurredAt: entry.latest,
    });
  }
  recurringPatterns.sort((a, b) => b.verifiedCount - a.verifiedCount || a.siteName.localeCompare(b.siteName));

  return {
    months: validMonths,
    siteIdFilter: filteredSite ? filteredSite.id : null,
    generatedAt: nowIso,
    honestAnalyticsNoticeEn: HONEST_ANALYTICS_NOTICE_EN,
    honestAnalyticsNoticeBm: HONEST_ANALYTICS_NOTICE_BM,
    kpis: {
      totalSites: scopedSites.length,
      activeWorkers: activeWorkers.length,
      readinessPct,
      totalSubmittedInWindow: windowReports.length,
      verifiedTotalInWindow: verifiedWindowReports.length,
      pendingReviewCount,
      rejectedCount,
      openActionsCount,
      overdueActionsCount,
      avgCapaClosureDays: closureStats.avgDays,
    },
    byCategory,
    byRootCause,
    bySeverity,
    monthlyTrend,
    siteComparison,
    recurringPatterns,
  };
}
