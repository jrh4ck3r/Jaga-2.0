import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  FileDown,
  FileText,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { Language } from '../../lib/translations';
import { db } from '../../lib/db';
import {
  canDeleteMonthlyReport,
  canGenerateMonthlyReport,
  type OrgMemberRole,
} from '../../../shared/workforceSafety';
import type {
  MonthlySafetyReportSnapshot,
  SafetyIntelligenceSummary,
} from '../../../shared/workforceIntelligence';
import { openMonthlySafetyReportPrintWindow } from '../../lib/monthlySafetyReportPdf';
import {
  CATEGORY_LABELS,
  ROOT_CAUSE_LABELS,
  type OrganizationSite,
} from './types';

interface SafetyIntelligenceSectionProps {
  orgId: string;
  role: OrgMemberRole;
  sites: OrganizationSite[];
  siteFilter: string;
  onSiteFilterChange: (siteId: string) => void;
  lang: Language;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

interface MonthlyReportListItem {
  id: string;
  reference_code: string;
  organization_id: string;
  site_id: string | null;
  report_month: string;
  scope_type: 'company' | 'site';
  title: string;
  generated_by_name: string;
  generated_by_role: string;
  created_at: string;
  summary: {
    totalSubmitted: number;
    verifiedTotal: number;
    openActions: number;
    overdueActions: number;
    readinessPct: number;
  };
}

interface SavedMonthlyReportRecord extends MonthlyReportListItem {
  snapshot: MonthlySafetyReportSnapshot;
}

export function SafetyIntelligenceSection({
  orgId,
  role,
  sites,
  siteFilter,
  onSiteFilterChange,
  lang,
  showToast,
}: SafetyIntelligenceSectionProps) {
  const bm = lang === 'bm';
  const [subTab, setSubTab] = useState<'intelligence' | 'reports'>('intelligence');

  // Phase 6 state
  const [monthsWindow, setMonthsWindow] = useState<1 | 3 | 6 | 12>(6);
  const [intelligence, setIntelligence] = useState<SafetyIntelligenceSummary | null>(null);
  const [isLoadingIntel, setIsLoadingIntel] = useState(false);

  // Phase 5 state
  const [reportMonth, setReportMonth] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [scopeChoice, setScopeChoice] = useState<string>(() =>
    canGenerateMonthlyReport(role, 'company') ? 'company' : sites[0]?.id || ''
  );
  const [reportsList, setReportsList] = useState<MonthlyReportListItem[]>([]);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [selectedReport, setSelectedReport] = useState<SavedMonthlyReportRecord | null>(null);
  const [isLoadingReports, setIsLoadingReports] = useState(false);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [migrationPending, setMigrationPending] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const canDoCompany = canGenerateMonthlyReport(role, 'company');
  const canDelete = canDeleteMonthlyReport(role);

  useEffect(() => {
    if (!canDoCompany && (!scopeChoice || scopeChoice === 'company')) {
      setScopeChoice(sites[0]?.id || '');
    }
  }, [canDoCompany, sites, scopeChoice]);

  const loadIntelligence = async () => {
    if (!orgId) return;
    setIsLoadingIntel(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const params = new URLSearchParams({ months: String(monthsWindow) });
      if (siteFilter) params.set('siteId', siteFilter);
      const res = await fetch(`/api/org/${orgId}/intelligence?${params.toString()}`, {
        headers: { ...authHeaders },
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setIntelligence(data.intelligence);
      } else {
        showToast(data.error || 'Failed to load safety intelligence', 'error');
      }
    } catch {
      showToast('Network error loading safety intelligence', 'error');
    } finally {
      setIsLoadingIntel(false);
    }
  };

  const loadReportDetail = async (reportId: string) => {
    if (!orgId || !reportId) return;
    setIsLoadingDetail(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/org/${orgId}/monthly-reports/${reportId}`, {
        headers: { ...authHeaders },
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSelectedReport(data.report);
      } else {
        showToast(data.error || 'Failed to load report details', 'error');
      }
    } catch {
      showToast('Network error loading report details', 'error');
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const loadMonthlyReports = async () => {
    if (!orgId) return;
    setIsLoadingReports(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const params = new URLSearchParams();
      if (siteFilter) params.set('siteId', siteFilter);
      const res = await fetch(`/api/org/${orgId}/monthly-reports?${params.toString()}`, {
        headers: { ...authHeaders },
        cache: 'no-store',
      });
      const data = await res.json();
      if (data?.code === 'MIGRATION_PENDING') {
        setMigrationPending(true);
        setReportsList([]);
        setSelectedReport(null);
        return;
      }
      setMigrationPending(false);
      if (res.ok && data.success) {
        const list = (data.reports || []) as MonthlyReportListItem[];
        setReportsList(list);
        if (list.length > 0) {
          const nextId = selectedReportId && list.some((r) => r.id === selectedReportId)
            ? selectedReportId
            : list[0].id;
          setSelectedReportId(nextId);
          await loadReportDetail(nextId);
        } else {
          setSelectedReportId(null);
          setSelectedReport(null);
        }
      } else {
        showToast(data.error || 'Failed to load monthly reports', 'error');
      }
    } catch {
      showToast('Network error loading monthly reports', 'error');
    } finally {
      setIsLoadingReports(false);
    }
  };

  useEffect(() => {
    loadIntelligence();
  }, [orgId, monthsWindow, siteFilter]);

  useEffect(() => {
    if (subTab === 'reports') {
      loadMonthlyReports();
    }
  }, [orgId, siteFilter, subTab]);

  const handleGenerateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId || isGenerating) return;

    const isCompanyScope = scopeChoice === 'company';
    const scopeType: 'company' | 'site' = isCompanyScope ? 'company' : 'site';
    if (!canGenerateMonthlyReport(role, scopeType)) {
      showToast(bm ? 'Tiada kebenaran untuk menjana skop ini.' : 'You do not have permission for this report scope.', 'error');
      return;
    }
    if (scopeType === 'site' && !scopeChoice) {
      showToast(bm ? 'Sila pilih tapak terlebih dahulu.' : 'Please select a site first.', 'error');
      return;
    }

    setIsGenerating(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/org/${orgId}/monthly-reports/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          reportMonth,
          scopeType,
          siteId: scopeType === 'site' ? scopeChoice : null,
        }),
      });
      const data = await res.json();
      if (data?.code === 'MIGRATION_PENDING') {
        setMigrationPending(true);
        showToast(data.error || 'Phase 5-6 database migration is pending.', 'error');
        return;
      }
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to generate monthly report', 'error');
        return;
      }
      const created = data.report as SavedMonthlyReportRecord;
      showToast(
        bm
          ? `Laporan bulanan ${created.reference_code} berjaya dijana & disimpan`
          : `Monthly report ${created.reference_code} generated & archived`,
        'success'
      );
      setSelectedReportId(created.id);
      setSelectedReport(created);
      await loadMonthlyReports();
    } catch {
      showToast('Network error generating monthly report', 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    if (!canDelete || isDeleting) return;
    setIsDeleting(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/org/${orgId}/monthly-reports/${reportId}`, {
        method: 'DELETE',
        headers: { ...authHeaders },
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to delete monthly report', 'error');
        return;
      }
      showToast(bm ? 'Rekod laporan dipadamkan' : 'Saved report removed', 'success');
      setConfirmDeleteId(null);
      if (selectedReportId === reportId) {
        setSelectedReportId(null);
        setSelectedReport(null);
      }
      await loadMonthlyReports();
    } catch {
      showToast('Network error removing report', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const handlePrintPdf = (snap: MonthlySafetyReportSnapshot) => {
    const ok = openMonthlySafetyReportPrintWindow(snap, lang);
    if (!ok) {
      showToast(
        bm
          ? 'Tetingkap cetak disekat oleh pelayar. Sila benarkan pop-up untuk eksport PDF.'
          : 'Print window was blocked by browser popup settings. Please allow popups to export PDF.',
        'error'
      );
    }
  };

  const categoryEntries: Array<[string, number]> = intelligence
    ? (Object.entries(intelligence.byCategory) as Array<[string, number]>).sort((a, b) => b[1] - a[1])
    : [];
  const maxCatCount = Math.max(1, ...categoryEntries.map(([, c]) => c));

  const rootCauseEntries: Array<[string, number]> = intelligence
    ? (Object.entries(intelligence.byRootCause) as Array<[string, number]>).sort((a, b) => b[1] - a[1])
    : [];
  const maxRcCount = Math.max(1, ...rootCauseEntries.map(([, c]) => c));

  const maxTrendBar = intelligence
    ? Math.max(
        1,
        ...intelligence.monthlyTrend.map((m) =>
          Math.max(m.submitted, m.verifiedAccidents + m.verifiedNearMisses + m.verifiedHazards, m.capaClosed)
        )
      )
    : 1;

  return (
    <div className="space-y-6">
      {/* Sub-navigation + Site Filter Header */}
      <div className="sentinel-card rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('intelligence')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer border ${
              subTab === 'intelligence'
                ? 'bg-[#FF2A2A] text-white border-[#FF2A2A] shadow-lg shadow-red-600/20'
                : 'bg-white/[0.04] text-white/70 hover:text-white border-white/10'
            }`}
          >
            <BarChart3 size={14} />
            <span>{bm ? 'Analitik & Perbandingan Tapak' : 'Safety Intelligence & Site Comparison'}</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('reports')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer border ${
              subTab === 'reports'
                ? 'bg-[#FF2A2A] text-white border-[#FF2A2A] shadow-lg shadow-red-600/20'
                : 'bg-white/[0.04] text-white/70 hover:text-white border-white/10'
            }`}
          >
            <FileText size={14} />
            <span>{bm ? 'Laporan Bulanan & Arkib PDF' : 'Monthly Reports & PDF Archive'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {subTab === 'intelligence' && (
            <div className="inline-flex rounded-xl bg-white/[0.04] border border-white/10 p-1">
              {([1, 3, 6, 12] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMonthsWindow(m)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold transition cursor-pointer ${
                    monthsWindow === m
                      ? 'bg-white/15 text-white'
                      : 'text-white/50 hover:text-white'
                  }`}
                >
                  {m}M
                </button>
              ))}
            </div>
          )}

          <select
            id="intelligence-site-filter"
            name="intelligenceSiteFilter"
            aria-label={bm ? 'Tapis mengikut tapak' : 'Filter by site'}
            value={siteFilter}
            onChange={(e) => onSiteFilterChange(e.target.value)}
            className="rounded-xl bg-slate-950/90 border border-white/15 px-3 py-2 text-xs text-white font-semibold cursor-pointer"
          >
            <option value="">{bm ? 'Semua Tapak Dibenarkan' : 'All Authorized Sites'}</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.site_code})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => (subTab === 'intelligence' ? loadIntelligence() : loadMonthlyReports())}
            className="liquid-glass-pill hover:bg-white/10 text-white/85 font-bold text-xs px-3 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer transition"
          >
            <RefreshCw size={13} className={isLoadingIntel || isLoadingReports ? 'animate-spin' : ''} />
            <span>{bm ? 'Segarkan' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Honest Analytics Notice */}
      <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] px-4 py-3 flex items-start gap-3 text-xs text-amber-200/90">
        <ShieldAlert size={16} className="text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <p className="font-bold text-amber-300 uppercase font-mono text-[10px] tracking-wider">
            {bm ? 'Prinsip Analitik Telus & Pengasingan Pengesahan' : 'Honest Analytics & Submission != Verification'}
          </p>
          <p className="text-white/75 leading-relaxed">
            {bm ? intelligence?.honestAnalyticsNoticeBm || 'Metrik meringkaskan laporan yang telah disahkan, penutupan CAPA, dan kesediaan QR semasa.' : intelligence?.honestAnalyticsNoticeEn || 'Metrics summarize verified historical reports, CAPA closure records, and current emergency readiness. JAGA does not predict accidents or certify DOSH compliance.'}
          </p>
        </div>
      </div>

      {/* PHASE 6: SAFETY INTELLIGENCE & SITE COMPARISON */}
      {subTab === 'intelligence' && (
        <div className="space-y-6">
          {!intelligence && isLoadingIntel ? (
            <div className="sentinel-card rounded-3xl p-12 text-center text-xs text-white/50">
              {bm ? 'Mengira analitik keselamatan...' : 'Computing safety intelligence...'}
            </div>
          ) : intelligence ? (
            <>
              {/* 4 KPI Strip */}
              <div className="sentinel-card rounded-3xl overflow-hidden grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08]">
                <div className="p-5 bg-emerald-500/[0.03]">
                  <div className="flex items-center justify-between text-emerald-300/75 mb-2">
                    <span className="text-[10px] font-mono uppercase">01 {bm ? 'Kesediaan Kecemasan' : 'Emergency Readiness'}</span>
                    <ShieldCheck size={14} className="text-emerald-400" />
                  </div>
                  <p className="text-3xl font-display font-extrabold text-emerald-400 tabular-nums">
                    {intelligence.kpis.readinessPct}%
                  </p>
                  <p className="text-[11px] text-white/55 mt-1">
                    {intelligence.kpis.activeWorkers} {bm ? 'pekerja aktif' : 'active workers'} · {intelligence.kpis.totalSites} {bm ? 'tapak' : 'site(s)'}
                  </p>
                </div>

                <div className="p-5">
                  <div className="flex items-center justify-between text-white/50 mb-2">
                    <span className="text-[10px] font-mono uppercase">02 {bm ? 'Disahkan (Tempoh)' : 'Verified Incidents'}</span>
                    <AlertTriangle size={14} className="text-[#FF4D4D]" />
                  </div>
                  <p className="text-3xl font-display font-extrabold text-white tabular-nums">
                    {intelligence.kpis.verifiedTotalInWindow}
                  </p>
                  <p className="text-[11px] text-white/55 mt-1">
                    {intelligence.kpis.totalSubmittedInWindow} {bm ? 'dihantar' : 'submitted'} ·{' '}
                    <span className="text-amber-300">{intelligence.kpis.pendingReviewCount} {bm ? 'menunggu' : 'pending'}</span> ·{' '}
                    <span>{intelligence.kpis.rejectedCount} {bm ? 'ditolak' : 'rejected'}</span>
                  </p>
                </div>

                <div className={`p-5 ${intelligence.kpis.overdueActionsCount > 0 ? 'bg-red-950/30' : ''}`}>
                  <div className="flex items-center justify-between text-white/50 mb-2">
                    <span className="text-[10px] font-mono uppercase">03 {bm ? 'CAPA Terbuka / Lewat' : 'Open / Overdue CAPA'}</span>
                    <Activity size={14} className="text-red-400" />
                  </div>
                  <p className="text-3xl font-display font-extrabold text-white tabular-nums">
                    {intelligence.kpis.openActionsCount}{' '}
                    <span className={`text-xl ${intelligence.kpis.overdueActionsCount > 0 ? 'text-red-400' : 'text-white/40'}`}>
                      / {intelligence.kpis.overdueActionsCount}
                    </span>
                  </p>
                  <p className="text-[11px] text-white/55 mt-1">
                    {bm ? 'Tindakan pembetulan aktif semasa' : 'Active site corrective tasks'}
                  </p>
                </div>

                <div className="p-5">
                  <div className="flex items-center justify-between text-white/50 mb-2">
                    <span className="text-[10px] font-mono uppercase">04 {bm ? 'Purata Penutupan CAPA' : 'Avg CAPA Closure'}</span>
                    <Clock size={14} className="text-white/55" />
                  </div>
                  <p className="text-3xl font-display font-extrabold text-white tabular-nums">
                    {intelligence.kpis.avgCapaClosureDays !== null ? `${intelligence.kpis.avgCapaClosureDays}d` : 'N/A'}
                  </p>
                  <p className="text-[11px] text-white/55 mt-1">
                    {intelligence.kpis.avgCapaClosureDays !== null
                      ? (bm ? 'Dari tarikh dicipta hingga disahkan' : 'Created to verified completion')
                      : (bm ? 'Belum cukup CAPA ditutup' : 'Insufficient closed CAPA records')}
                  </p>
                </div>
              </div>

              {/* Trend + Breakdown Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Monthly Trend */}
                <div className="sentinel-card rounded-3xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-white">
                      {bm ? 'Trend Bulanan (Disahkan vs CAPA)' : 'Monthly Verified Trend'}
                    </h3>
                    <span className="text-[10px] font-mono text-white/45 uppercase">{monthsWindow}M</span>
                  </div>
                  <div className="space-y-2.5">
                    {intelligence.monthlyTrend.map((b) => {
                      const verifiedSum = b.verifiedAccidents + b.verifiedNearMisses + b.verifiedHazards;
                      const verifiedPct = Math.round((verifiedSum / maxTrendBar) * 100);
                      const closedPct = Math.round((b.capaClosed / maxTrendBar) * 100);
                      return (
                        <div key={b.month} className="space-y-1 text-[11px]">
                          <div className="flex items-center justify-between font-mono text-white/75">
                            <span>{b.month}</span>
                            <span className="text-[10px] text-white/55">
                              {b.submitted} sub · <span className="text-red-300">{verifiedSum} ver</span> ·{' '}
                              <span className="text-emerald-300">{b.capaClosed} CAPA</span>
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden flex gap-0.5">
                            <div
                              className="h-full bg-[#FF2A2A] rounded-full transition-all"
                              style={{ width: `${verifiedPct}%` }}
                              title={`Verified: ${verifiedSum}`}
                            />
                            <div
                              className="h-full bg-emerald-400 rounded-full transition-all"
                              style={{ width: `${closedPct}%` }}
                              title={`CAPA closed: ${b.capaClosed}`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Verified Category Breakdown */}
                <div className="sentinel-card rounded-3xl p-5 space-y-4">
                  <h3 className="text-sm font-black text-white">
                    {bm ? 'Pecahan Kategori (Disahkan Sahaja)' : 'Verified Reports by Category'}
                  </h3>
                  <div className="space-y-2.5">
                    {categoryEntries.map(([cat, count]) => (
                      <div key={cat} className="space-y-1 text-[11px]">
                        <div className="flex items-center justify-between">
                          <span className="text-white/80 truncate pr-2">
                            {(CATEGORY_LABELS as any)[cat]?.[lang] || cat}
                          </span>
                          <span className="font-mono font-bold text-white tabular-nums">{count}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                          <div
                            className="h-full bg-[#FF2A2A] rounded-full"
                            style={{ width: `${count > 0 ? Math.max(8, Math.round((count / maxCatCount) * 100)) : 0}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Verified Root Cause Breakdown */}
                <div className="sentinel-card rounded-3xl p-5 space-y-4">
                  <h3 className="text-sm font-black text-white">
                    {bm ? 'Punca Utama Siasatan (Disahkan)' : 'Verified Root Causes'}
                  </h3>
                  <div className="space-y-2.5">
                    {rootCauseEntries.map(([rc, count]) => (
                      <div key={rc} className="space-y-1 text-[11px]">
                        <div className="flex items-center justify-between">
                          <span className="text-white/80 truncate pr-2">
                            {(ROOT_CAUSE_LABELS as any)[rc]?.[lang] || rc}
                          </span>
                          <span className="font-mono font-bold text-white tabular-nums">{count}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                          <div
                            className="h-full bg-amber-400 rounded-full"
                            style={{ width: `${count > 0 ? Math.max(8, Math.round((count / maxRcCount) * 100)) : 0}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Site Comparison Table */}
              <div className="sentinel-card rounded-3xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-white">
                    {bm ? 'Jadual Perbandingan Tapak Projek' : 'Multi-Site Safety Comparison'}
                  </h3>
                  <span className="text-[11px] font-mono text-white/45">
                    {intelligence.siteComparison.length} {bm ? 'tapak dalam skop' : 'site(s) in scope'}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-[10px] font-mono uppercase text-white/50">
                        <th className="py-2.5 pr-4">{bm ? 'Tapak' : 'Site'}</th>
                        <th className="py-2.5 px-3 text-right">{bm ? 'Pekerja' : 'Workers'}</th>
                        <th className="py-2.5 px-3 text-right">{bm ? 'Kesediaan' : 'Readiness'}</th>
                        <th className="py-2.5 px-3 text-right">{bm ? 'Kemalangan' : 'Accidents'}</th>
                        <th className="py-2.5 px-3 text-right">{bm ? 'Hampir' : 'Near Miss'}</th>
                        <th className="py-2.5 px-3 text-right">{bm ? 'Bahaya' : 'Hazards'}</th>
                        <th className="py-2.5 px-3 text-right">{bm ? 'Menunggu' : 'Pending'}</th>
                        <th className="py-2.5 pl-3 text-right">{bm ? 'CAPA Terbuka / Lewat' : 'Open / Overdue CAPA'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {intelligence.siteComparison.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-white/45">
                            {bm ? 'Tiada data tapak tersedia.' : 'No sites available in current filter.'}
                          </td>
                        </tr>
                      ) : (
                        intelligence.siteComparison.map((row) => (
                          <tr key={row.siteId} className="hover:bg-white/[0.02]">
                            <td className="py-3 pr-4">
                              <p className="font-bold text-white">{row.siteName}</p>
                              <p className="text-[10px] font-mono text-white/45">{row.siteCode}</p>
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-white/80">{row.workersCount}</td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-400 font-bold">{row.readinessPct}%</td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-white/85">{row.verifiedAccidents}</td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-white/85">{row.verifiedNearMisses}</td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-white/85">{row.verifiedHazards}</td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-300">{row.pendingReviewCount}</td>
                            <td className="py-3 pl-3 text-right font-mono tabular-nums">
                              <span className="text-white/85">{row.openActions}</span> /{' '}
                              <span className={row.overdueActions > 0 ? 'text-red-400 font-bold' : 'text-white/45'}>
                                {row.overdueActions}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Recurring Verified Patterns */}
              <div className="sentinel-card rounded-3xl p-5 space-y-3">
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <AlertTriangle size={15} className="text-amber-400" />
                  <span>{bm ? 'Isu Berulang Yang Telah Disahkan (>= 2 Laporan)' : 'Recurring Verified Hazard Patterns (>= 2 Reports)'}</span>
                </h3>
                {intelligence.recurringPatterns.length === 0 ? (
                  <p className="text-xs text-white/50">
                    {bm
                      ? 'Tiada corak bahaya atau punca utama berulang (>= 2 laporan disahkan) dikesan dalam tempoh yang dipilih.'
                      : 'No recurring verified category or root-cause clusters (>= 2 verified reports at the same site) detected in this window.'}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {intelligence.recurringPatterns.map((p) => {
                      const label =
                        p.kind === 'category'
                          ? (CATEGORY_LABELS as any)[p.key]?.[lang] || p.key
                          : (ROOT_CAUSE_LABELS as any)[p.key]?.[lang] || p.key;
                      return (
                        <div
                          key={`${p.siteId}-${p.kind}-${p.key}`}
                          className="rounded-2xl bg-red-950/20 border border-red-500/30 p-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <span className="text-[10px] font-mono uppercase text-amber-300">
                              {p.kind === 'category' ? (bm ? 'KATEGORI BERULANG' : 'RECURRING CATEGORY') : (bm ? 'PUNCA BERULANG' : 'RECURRING ROOT CAUSE')} · {p.siteCode}
                            </span>
                            <p className="text-xs font-bold text-white truncate">{label}</p>
                            <p className="text-[11px] text-white/55 truncate">{p.siteName}</p>
                          </div>
                          <span className="shrink-0 px-2.5 py-1 rounded-full bg-[#FF2A2A]/20 border border-[#FF2A2A]/40 text-[#FF4D4D] font-mono font-black text-xs">
                            {p.verifiedCount}x
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* PHASE 5: MONTHLY SAFETY REPORTS & IMMUTABLE PDF ARCHIVE */}
      {subTab === 'reports' && (
        <div className="space-y-6">
          {migrationPending && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
              {bm
                ? 'Jadual pangkalan data Phase 5-6 (monthly_safety_reports) belum dijalankan di Supabase. Sila luluskan migrasi SQL Phase 5-6.'
                : 'The Phase 5-6 database table (monthly_safety_reports) has not been applied to Supabase yet. Apply the Phase 5-6 SQL migration to persist monthly archives.'}
            </div>
          )}

          {/* Generator Form */}
          <form onSubmit={handleGenerateReport} className="sentinel-card rounded-3xl p-5 grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
            <div>
              <label htmlFor="msr-month-input" className="block text-[10px] font-mono uppercase text-white/55 mb-1.5">
                {bm ? 'Bulan Laporan (YYYY-MM)' : 'Reporting Month (YYYY-MM)'}
              </label>
              <input
                id="msr-month-input"
                name="reportMonth"
                type="month"
                required
                value={reportMonth}
                onChange={(e) => setReportMonth(e.target.value)}
                className="w-full rounded-xl bg-slate-950/85 border border-white/15 px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="msr-scope-select" className="block text-[10px] font-mono uppercase text-white/55 mb-1.5">
                {bm ? 'Skop Laporan' : 'Report Scope'}
              </label>
              <select
                id="msr-scope-select"
                name="reportScope"
                value={scopeChoice}
                onChange={(e) => setScopeChoice(e.target.value)}
                className="w-full rounded-xl bg-slate-950/85 border border-white/15 px-3 py-2 text-xs text-white"
              >
                {canDoCompany && (
                  <option value="company">
                    {bm ? 'Laporan Disatukan Syarikat (Semua Tapak)' : 'Company Consolidated Report (All Sites)'}
                  </option>
                )}
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.site_code})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={isGenerating || (!canDoCompany && !scopeChoice)}
              className="w-full bg-[#FF2A2A] hover:bg-red-500 text-white font-bold text-xs py-2.5 px-4 rounded-xl cursor-pointer transition disabled:opacity-50"
            >
              {isGenerating
                ? (bm ? 'Menjana...' : 'Generating...')
                : (bm ? 'Jana & Simpan Laporan Bulanan' : 'Generate & Save Monthly Report')}
            </button>
          </form>

          {/* Two-pane Archive Browser & 7-Section Inspector */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Left Saved Reports List */}
            <div className="sentinel-card rounded-3xl p-4 space-y-3 h-fit">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-mono uppercase tracking-wider text-white/60">
                  {bm ? 'Arkib Laporan Bulanan' : 'Saved Report History'}
                </h3>
                <span className="text-[11px] font-mono text-white/45">{reportsList.length}</span>
              </div>
              {reportsList.length === 0 ? (
                <p className="text-xs text-white/45 text-center py-8">
                  {bm ? 'Belum ada laporan bulanan disimpan.' : 'No monthly safety reports archived yet.'}
                </p>
              ) : (
                <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                  {reportsList.map((item) => {
                    const active = selectedReportId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setSelectedReportId(item.id);
                          loadReportDetail(item.id);
                        }}
                        className={`w-full text-left rounded-2xl p-3.5 border transition cursor-pointer space-y-1.5 ${
                          active
                            ? 'bg-red-600/15 border-red-500/45 text-white'
                            : 'bg-white/[0.03] border-white/10 text-white/75 hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono font-bold text-[#FF4D4D]">
                            {item.reference_code}
                          </span>
                          <span className="text-[10px] font-mono text-white/45">{item.report_month}</span>
                        </div>
                        <p className="text-xs font-bold text-white truncate">{item.title}</p>
                        <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-white/55">
                          <span>{item.summary.verifiedTotal} ver</span>
                          <span>·</span>
                          <span>{item.summary.overdueActions} overdue</span>
                          <span>·</span>
                          <span className="text-emerald-400">{item.summary.readinessPct}% ready</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right 7-Section Inspector */}
            <div className="lg:col-span-2 sentinel-card rounded-3xl p-5 space-y-5">
              {isLoadingDetail ? (
                <p className="text-xs text-white/50 text-center py-12">
                  {bm ? 'Memuatkan butiran laporan...' : 'Loading report snapshot...'}
                </p>
              ) : !selectedReport ? (
                <div className="text-center py-12 space-y-2">
                  <FileText size={28} className="mx-auto text-white/30" />
                  <p className="text-xs text-white/50">
                    {bm
                      ? 'Pilih laporan dari arkib atau jana laporan bulanan baharu di atas.'
                      : 'Select an archived report on the left or generate a new monthly report above.'}
                  </p>
                </div>
              ) : (
                (() => {
                  const snap = selectedReport.snapshot;
                  return (
                    <div className="space-y-5">
                      {/* Header + Actions */}
                      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-white/10">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[10px] font-mono font-black px-2.5 py-0.5 rounded-full bg-red-500/15 text-[#FF4D4D] border border-red-500/30">
                              {snap.meta.referenceCode}
                            </span>
                            <span className="text-[10px] font-mono uppercase text-white/55">
                              {snap.meta.scopeType === 'site'
                                ? `${snap.meta.siteName} (${snap.meta.siteCode})`
                                : bm ? 'Disatukan Syarikat' : 'Company Consolidated'}
                            </span>
                          </div>
                          <h3 className="text-lg font-display font-extrabold text-white">
                            {snap.executiveSummary.reportingPeriodLabel}
                          </h3>
                          <p className="text-[11px] text-white/55">
                            {bm ? 'Dijana oleh' : 'Generated by'}: {snap.meta.generatedByName} ({snap.meta.generatedByRole})
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handlePrintPdf(snap)}
                            className="bg-white text-slate-950 hover:bg-slate-200 font-bold text-xs px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer transition"
                          >
                            <FileDown size={14} />
                            <span>{bm ? 'Muat Turun / Cetak PDF A4' : 'Download / Print A4 PDF'}</span>
                          </button>

                          {canDelete && (
                            confirmDeleteId === selectedReport.id ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => handleDeleteReport(selectedReport.id)}
                                  className="bg-red-600 hover:bg-red-500 text-white font-bold text-xs px-3 py-2 rounded-xl cursor-pointer"
                                >
                                  {bm ? 'Sahkan Padam' : 'Confirm Delete'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="bg-white/10 hover:bg-white/15 text-white text-xs px-2.5 py-2 rounded-xl cursor-pointer"
                                >
                                  {bm ? 'Batal' : 'Cancel'}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(selectedReport.id)}
                                className="bg-white/[0.05] hover:bg-red-500/20 text-white/65 hover:text-red-300 border border-white/10 font-bold text-xs px-3 py-2 rounded-xl flex items-center gap-1 cursor-pointer transition"
                                title={bm ? 'Padam rekod laporan' : 'Delete saved report'}
                              >
                                <Trash2 size={13} />
                              </button>
                            )
                          )}
                        </div>
                      </div>

                      {/* A. Executive Summary */}
                      <div className="space-y-2">
                        <h4 className="text-[11px] font-mono font-bold uppercase tracking-wider text-red-400">
                          A. {bm ? 'Ringkasan Eksekutif' : 'Executive Summary'}
                        </h4>
                        <ul className="space-y-1 text-xs text-white/80 list-disc pl-5">
                          {snap.executiveSummary.keyObservations.map((obs, idx) => (
                            <li key={idx}>{obs}</li>
                          ))}
                        </ul>
                      </div>

                      {/* B. Workforce Readiness + C. Incident Summary + D. Corrective Actions */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-3.5 space-y-1">
                          <span className="text-[10px] font-mono uppercase text-emerald-400">B. Readiness</span>
                          <p className="text-xl font-display font-extrabold text-emerald-400">{snap.workforceReadiness.readinessPct}%</p>
                          <p className="text-[11px] text-white/55">
                            {snap.workforceReadiness.qrActivatedCount}/{snap.workforceReadiness.activeWorkers} QR active
                          </p>
                        </div>
                        <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-3.5 space-y-1">
                          <span className="text-[10px] font-mono uppercase text-amber-300">C. Incidents</span>
                          <p className="text-xl font-display font-extrabold text-white">{snap.incidentSummary.verifiedTotal} verified</p>
                          <p className="text-[11px] text-white/55">
                            {snap.incidentSummary.totalSubmitted} submitted · {snap.incidentSummary.pendingReviewCount} pending
                          </p>
                        </div>
                        <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-3.5 space-y-1">
                          <span className="text-[10px] font-mono uppercase text-red-400">D. CAPA Closure</span>
                          <p className="text-xl font-display font-extrabold text-white">
                            {snap.correctiveActions.avgClosureDays !== null ? `${snap.correctiveActions.avgClosureDays}d` : 'N/A'}
                          </p>
                          <p className="text-[11px] text-white/55">
                            {snap.correctiveActions.openTotal} open · {snap.correctiveActions.overdueTotal} overdue
                          </p>
                        </div>
                      </div>

                      {/* E. Site Comparison Snapshot */}
                      <div className="space-y-2">
                        <h4 className="text-[11px] font-mono font-bold uppercase tracking-wider text-red-400">
                          E. {bm ? 'Perbandingan Tapak' : 'Site Comparison'}
                        </h4>
                        <div className="overflow-x-auto rounded-2xl border border-white/10">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-white/[0.04] text-[10px] font-mono uppercase text-white/50">
                              <tr>
                                <th className="p-2.5">Site</th>
                                <th className="p-2.5 text-right">Readiness</th>
                                <th className="p-2.5 text-right">Verified</th>
                                <th className="p-2.5 text-right">Open / Overdue CAPA</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/[0.06]">
                              {snap.siteComparison.map((r) => (
                                <tr key={r.siteId}>
                                  <td className="p-2.5 text-white font-semibold">{r.siteName}</td>
                                  <td className="p-2.5 text-right font-mono text-emerald-400">{r.readinessPct}%</td>
                                  <td className="p-2.5 text-right font-mono text-white/80">{r.verifiedInPeriod}</td>
                                  <td className="p-2.5 text-right font-mono">
                                    {r.openActions} / <span className={r.overdueActions > 0 ? 'text-red-400 font-bold' : 'text-white/50'}>{r.overdueActions}</span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* F. Management Recommendations */}
                      <div className="space-y-2">
                        <h4 className="text-[11px] font-mono font-bold uppercase tracking-wider text-red-400">
                          F. {bm ? 'Cadangan Pengurusan' : 'Management Recommendations'}
                        </h4>
                        <ul className="space-y-1.5">
                          {snap.managementRecommendations.map((rec, idx) => (
                            <li key={idx} className="flex items-start gap-2 text-xs text-white/80">
                              <CheckCircle2 size={14} className="text-emerald-400 shrink-0 mt-0.5" />
                              <span>{rec}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* G. Supporting Records Counts */}
                      <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-3.5 text-[11px] font-mono text-white/65 flex flex-wrap items-center justify-between gap-2">
                        <span>
                          G. {bm ? 'Rekod Sokongan' : 'Supporting Records'}: {snap.supportingRecords.reports.length}{' '}
                          {bm ? 'laporan' : 'report(s)'} · {snap.supportingRecords.actions.length}{' '}
                          {bm ? 'tindakan CAPA' : 'CAPA record(s)'}
                        </span>
                        <span className="text-white/45">{bm ? 'Eksport PDF untuk lampiran penuh A-G' : 'Export A4 PDF for full tables'}</span>
                      </div>
                    </div>
                  );
                })()
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
