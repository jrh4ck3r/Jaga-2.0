import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  Plus,
  CheckCircle2,
  XCircle,
  MessageSquare,
  Clock,
  FileImage,
  X,
  Upload,
  ShieldCheck,
  CheckSquare,
  FileSearch,
  Lock,
} from 'lucide-react';
import type { Language } from '../../lib/translations';
import { db } from '../../lib/db';
import {
  ALLOWED_EVIDENCE_MIME_TYPES,
  CORRECTIVE_ACTION_PRIORITIES,
  MAX_EVIDENCE_FILE_BYTES,
  ROOT_CAUSE_CATEGORIES,
  SAFETY_REPORT_CATEGORIES,
  SAFETY_REPORT_SEVERITIES,
  canCloseSafetyReport,
  canCreateOrVerifyActions,
  canReviewSafetyReports,
  canSubmitSafetyReports,
  isPendingReportStatus,
  isVerifiedReportStatus,
  type CorrectiveActionPriority,
  type CorrectiveActionStatus,
  type OrgMemberRole,
  type RootCauseCategory,
  type SafetyReportCategory,
  type SafetyReportSeverity,
} from '../../../shared/workforceSafety';
import {
  ACTION_PRIORITY_LABELS,
  ACTION_STATUS_LABELS,
  CATEGORY_LABELS,
  REPORT_STATUS_LABELS,
  ROOT_CAUSE_LABELS,
  SEVERITY_LABELS,
  type OrganizationMember,
  type OrganizationSite,
} from './types';

interface SafetyReportsSectionProps {
  orgId: string;
  role: OrgMemberRole;
  sites: OrganizationSite[];
  workers: Array<{ id: string; full_name: string; current_site_id: string | null }>;
  members?: OrganizationMember[];
  siteFilter: string;
  onSiteFilterChange: (siteId: string) => void;
  lang: Language;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onReportUpdated: () => Promise<void>;
  onNavigateToActions?: () => void;
}

export function SafetyReportsSection({
  orgId,
  role,
  sites,
  workers,
  members = [],
  siteFilter,
  onSiteFilterChange,
  lang,
  showToast,
  onReportUpdated,
  onNavigateToActions,
}: SafetyReportsSectionProps) {
  const [reports, setReports] = useState<any[]>([]);
  const [summary, setSummary] = useState({ submitted: 0, under_review: 0, more_info_required: 0, verified: 0, rejected: 0 });
  const [bucketTab, setBucketTab] = useState<'pending' | 'verified' | 'closed' | 'rejected' | 'all'>('pending');
  const [isLoading, setIsLoading] = useState(false);

  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [formSiteId, setFormSiteId] = useState('');
  const [formCategory, setFormCategory] = useState<SafetyReportCategory>('unsafe_condition');
  const [formSeverity, setFormSeverity] = useState<SafetyReportSeverity>('medium');
  const [formOccurredAt, setFormOccurredAt] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formImmediateAction, setFormImmediateAction] = useState('');
  const [formEquipmentRef, setFormEquipmentRef] = useState('');
  const [formInvolvedId, setFormInvolvedId] = useState('');
  const [formFiles, setFormFiles] = useState<File[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<{ report: any; attachments: any[]; events: any[]; actions: any[] } | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [reviewSeverity, setReviewSeverity] = useState<SafetyReportSeverity>('medium');
  const [reviewNotes, setReviewNotes] = useState('');
  const [isReviewing, setIsReviewing] = useState(false);

  // Phase 3: Investigation & Closure state
  const [rootCauseCategory, setRootCauseCategory] = useState<RootCauseCategory>('unsafe_condition');
  const [rootCauseSummary, setRootCauseSummary] = useState('');
  const [investigationNotes, setInvestigationNotes] = useState('');
  const [isSavingInvestigation, setIsSavingInvestigation] = useState(false);
  const [closureNotes, setClosureNotes] = useState('');
  const [isClosingReport, setIsClosingReport] = useState(false);

  // Phase 4: Inline Corrective Action Creation state
  const [showCreateActionForm, setShowCreateActionForm] = useState(false);
  const [actionTitle, setActionTitle] = useState('');
  const [actionRequired, setActionRequired] = useState('');
  const [actionPriority, setActionPriority] = useState<CorrectiveActionPriority>('high');
  const [actionDueDate, setActionDueDate] = useState('');
  const [actionAssigneeUserId, setActionAssigneeUserId] = useState('');
  const [actionAssigneeName, setActionAssigneeName] = useState('');
  const [isCreatingAction, setIsCreatingAction] = useState(false);

  const loadReports = async () => {
    setIsLoading(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const params = new URLSearchParams();
      if (siteFilter) params.set('siteId', siteFilter);
      const res = await fetch(`/api/org/${orgId}/reports?${params.toString()}`, {
        headers: { ...authHeaders },
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setReports(data.reports || []);
        setSummary(data.summary || { submitted: 0, under_review: 0, more_info_required: 0, verified: 0, rejected: 0 });
      }
    } catch {
      showToast('Failed to load reports', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, [orgId, siteFilter]);

  const visibleReports = reports.filter((r) => {
    if (bucketTab === 'pending') return isPendingReportStatus(r.status);
    if (bucketTab === 'verified') return isVerifiedReportStatus(r.status) && r.status !== 'closed';
    if (bucketTab === 'closed') return r.status === 'closed';
    if (bucketTab === 'rejected') return r.status === 'rejected';
    return true;
  });

  const openSubmitModal = () => {
    const active = sites.filter((s) => s.status === 'active');
    setFormSiteId(siteFilter || active[0]?.id || sites[0]?.id || '');
    setFormCategory('unsafe_condition');
    setFormSeverity('medium');
    setFormOccurredAt(new Date().toISOString().slice(0, 16));
    setFormDescription('');
    setFormImmediateAction('');
    setFormEquipmentRef('');
    setFormInvolvedId('');
    setFormFiles([]);
    setShowSubmitModal(true);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = (Array.from(e.target.files || []) as File[]).slice(0, 3);
    const valid = picked.filter(
      (f) => ALLOWED_EVIDENCE_MIME_TYPES.includes(f.type as any) && f.size > 0 && f.size <= MAX_EVIDENCE_FILE_BYTES
    );
    if (valid.length !== picked.length) {
      showToast(
        lang === 'bm'
          ? 'Sebahagian fail diabaikan (hanya JPEG/PNG/WebP/PDF <= 10MB)'
          : 'Some files skipped (only JPEG/PNG/WebP/PDF <= 10MB allowed)',
        'info'
      );
    }
    setFormFiles(valid);
  };

  const handleCreateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formSiteId || !formDescription.trim() || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/org/${orgId}/sites/${formSiteId}/reports`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          category: formCategory,
          reported_severity: formSeverity,
          occurred_at: formOccurredAt ? new Date(formOccurredAt).toISOString() : new Date().toISOString(),
          description: formDescription.trim(),
          immediate_action: formImmediateAction.trim() || undefined,
          equipment_ref: formEquipmentRef.trim() || undefined,
          involved_profile_id: formInvolvedId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to submit report', 'error');
        return;
      }

      const reportId = data.report.id;
      for (const file of formFiles) {
        const upRes = await fetch(`/api/org/${orgId}/reports/${reportId}/attachments/upload-url`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify({
            fileName: file.name,
            mimeType: file.type,
            fileSizeBytes: file.size,
          }),
        });
        const upData = await upRes.json();
        if (upRes.ok && upData.uploadUrl) {
          await fetch(upData.uploadUrl, {
            method: 'PUT',
            headers: { 'Content-Type': file.type },
            body: file,
          });
        }
      }

      showToast(
        lang === 'bm'
          ? `Laporan ${data.report.reference_code} dihantar (Menunggu Pengesahan)`
          : `Report ${data.report.reference_code} submitted (Awaiting Officer Verification)`,
        'success'
      );
      setShowSubmitModal(false);
      await loadReports();
      await onReportUpdated();
    } catch {
      showToast('Network error submitting report', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const openReportDetail = async (reportId: string) => {
    setSelectedReportId(reportId);
    setDetailData(null);
    setIsLoadingDetail(true);
    setReviewNotes('');
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/org/${orgId}/reports/${reportId}`, {
        headers: { ...authHeaders },
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setDetailData({
          report: data.report,
          attachments: data.attachments || [],
          events: data.events || [],
          actions: data.actions || [],
        });
        setReviewSeverity((data.report.verified_severity || data.report.reported_severity || 'medium') as SafetyReportSeverity);
        setRootCauseCategory((data.report.root_cause_category || 'unsafe_condition') as RootCauseCategory);
        setRootCauseSummary(data.report.root_cause_summary || '');
        setInvestigationNotes(data.report.investigation_notes || '');
        setClosureNotes(data.report.closure_notes || '');
        setShowCreateActionForm(false);
        const defaultDue = new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10);
        setActionDueDate(defaultDue);
      } else {
        showToast(data.error || 'Failed to open report', 'error');
      }
    } catch {
      showToast('Network error loading report details', 'error');
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const handleReviewDecision = async (decision: 'under_review' | 'more_info_required' | 'verified' | 'rejected') => {
    if (!selectedReportId || isReviewing) return;
    if ((decision === 'rejected' || decision === 'more_info_required') && reviewNotes.trim().length < 3) {
      showToast(
        lang === 'bm'
          ? 'Sila masukkan nota semakan untuk penolakan atau maklumat lanjut'
          : 'Please enter review notes when rejecting or requesting more info',
        'error'
      );
      return;
    }

    setIsReviewing(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/org/${orgId}/reports/${selectedReportId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          decision,
          verified_severity: reviewSeverity,
          notes: reviewNotes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to update review decision', 'error');
        return;
      }
      showToast(
        lang === 'bm' ? 'Status laporan berjaya dikemas kini' : `Report marked as ${decision}`,
        'success'
      );
      setReviewNotes('');
      await openReportDetail(selectedReportId);
      await loadReports();
      await onReportUpdated();
    } catch {
      showToast('Network error submitting review', 'error');
    } finally {
      setIsReviewing(false);
    }
  };

  const handleSaveInvestigation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReportId || isSavingInvestigation) return;
    setIsSavingInvestigation(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/org/${orgId}/reports/${selectedReportId}/investigation`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          root_cause_category: rootCauseCategory,
          root_cause_summary: rootCauseSummary.trim(),
          investigation_notes: investigationNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to save investigation', 'error');
        return;
      }
      showToast(lang === 'bm' ? 'Hasil siasatan disimpan' : 'Investigation findings saved', 'success');
      await openReportDetail(selectedReportId);
      await loadReports();
      await onReportUpdated();
    } catch {
      showToast('Network error saving investigation', 'error');
    } finally {
      setIsSavingInvestigation(false);
    }
  };

  const handleCreateAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReportId || isCreatingAction) return;
    setIsCreatingAction(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const selectedMem = members.find((m) => m.user_id === actionAssigneeUserId);
      const resolvedName =
        actionAssigneeName.trim() ||
        selectedMem?.users?.full_name ||
        selectedMem?.users?.email ||
        '';
      const res = await fetch(`/api/org/${orgId}/reports/${selectedReportId}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          title: actionTitle.trim(),
          required_action: actionRequired.trim(),
          priority: actionPriority,
          due_date: actionDueDate,
          assigned_to_user_id: actionAssigneeUserId || undefined,
          assigned_to_name: resolvedName,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to create corrective action', 'error');
        return;
      }
      showToast(
        lang === 'bm'
          ? `Tindakan pembetulan ${data.action.reference_code} dicipta`
          : `Corrective action ${data.action.reference_code} assigned`,
        'success'
      );
      setActionTitle('');
      setActionRequired('');
      setActionAssigneeUserId('');
      setActionAssigneeName('');
      setShowCreateActionForm(false);
      await openReportDetail(selectedReportId);
      await loadReports();
      await onReportUpdated();
    } catch {
      showToast('Network error creating corrective action', 'error');
    } finally {
      setIsCreatingAction(false);
    }
  };

  const handleCloseReport = async () => {
    if (!selectedReportId || isClosingReport) return;
    setIsClosingReport(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/org/${orgId}/reports/${selectedReportId}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ closure_notes: closureNotes.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to close report', 'error');
        return;
      }
      showToast(lang === 'bm' ? 'Laporan berjaya ditutup' : 'Incident report verified & closed', 'success');
      await openReportDetail(selectedReportId);
      await loadReports();
      await onReportUpdated();
    } catch {
      showToast('Network error closing report', 'error');
    } finally {
      setIsClosingReport(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-200">
        <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-400" />
        <span>
          {lang === 'bm'
            ? 'Prinsip Pengesahan: Laporan yang dihantar pekerja tidak dikira sebagai insiden disahkan pada papan pemuka syarikat sehingga disemak dan disahkan oleh Pegawai Keselamatan.'
            : 'Submission ≠ Verification: Worker submissions remain unverified until reviewed and verified by an authorized Safety Officer or Safety Manager.'}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {([
            { id: 'pending', label: lang === 'bm' ? 'Menunggu Semakan' : 'Pending Review', count: summary.submitted + summary.under_review + summary.more_info_required },
            { id: 'verified', label: lang === 'bm' ? 'Aktif Disahkan' : 'Verified Active', count: reports.filter((r) => isVerifiedReportStatus(r.status) && r.status !== 'closed').length },
            { id: 'closed', label: lang === 'bm' ? 'Ditutup' : 'Closed', count: reports.filter((r) => r.status === 'closed').length },
            { id: 'rejected', label: lang === 'bm' ? 'Ditolak' : 'Rejected', count: summary.rejected },
            { id: 'all', label: lang === 'bm' ? 'Semua' : 'All', count: reports.length },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setBucketTab(tab.id)}
              className={`px-3.5 py-2 rounded-2xl text-xs font-bold border transition cursor-pointer ${
                bucketTab === tab.id
                  ? 'bg-red-600 text-white border-red-500'
                  : 'liquid-glass text-white/75 border-white/15 hover:bg-white/10'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={siteFilter}
            onChange={(e) => onSiteFilterChange(e.target.value)}
            className="rounded-2xl bg-slate-950 border border-white/15 px-3 py-2 text-xs text-white"
          >
            <option value="">{lang === 'bm' ? 'Semua Tapak' : 'All Sites'}</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          {canSubmitSafetyReports(role) && sites.length > 0 && (
            <button
              type="button"
              onClick={openSubmitModal}
              className="bg-red-600 hover:bg-red-500 text-white font-bold text-xs px-4 py-2 rounded-2xl shadow-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={14} />
              <span>{lang === 'bm' ? 'Hantar Laporan' : 'Submit Report'}</span>
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="liquid-glass rounded-3xl border border-white/10 p-10 text-center text-xs text-white/50">
          {lang === 'bm' ? 'Memuatkan laporan keselamatan...' : 'Loading safety reports...'}
        </div>
      ) : visibleReports.length === 0 ? (
        <div className="liquid-glass rounded-3xl border border-white/10 p-10 text-center text-xs text-white/50">
          {lang === 'bm' ? 'Tiada laporan dalam kategori ini.' : 'No reports in this category.'}
        </div>
      ) : (
        <div className="space-y-3">
          {visibleReports.map((r) => {
            const catLabel = CATEGORY_LABELS[r.category as SafetyReportCategory]?.[lang] || r.category;
            const statusLabel = REPORT_STATUS_LABELS[r.status as keyof typeof REPORT_STATUS_LABELS]?.[lang] || r.status;
            const sev = (r.verified_severity || r.reported_severity) as SafetyReportSeverity;
            return (
              <div
                key={r.id}
                onClick={() => openReportDetail(r.id)}
                className="liquid-glass rounded-2xl border border-white/15 hover:border-white/30 p-4 flex flex-wrap items-center justify-between gap-3 transition cursor-pointer"
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-black text-amber-300">{r.reference_code}</span>
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-white/10 text-white/80">
                      {r.organization_sites?.name || 'Site'}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/10 text-white">
                      {catLabel}
                    </span>
                    <span
                      className={`text-[10px] font-mono uppercase font-bold px-2 py-0.5 rounded-full ${
                        sev === 'critical' || sev === 'high'
                          ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                          : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                      }`}
                    >
                      {SEVERITY_LABELS[sev]?.[lang] || sev}
                    </span>
                  </div>
                  <p className="text-xs text-white/85 line-clamp-2">{r.description}</p>
                  <p className="text-[11px] font-mono text-white/45">
                    {r.submitted_by_name} · {new Date(r.occurred_at).toLocaleString()}
                  </p>
                </div>

                <div>
                  <span
                    className={`text-[11px] font-bold px-3 py-1 rounded-full border ${
                      isVerifiedReportStatus(r.status)
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                        : r.status === 'rejected'
                        ? 'bg-red-500/20 text-red-300 border-red-500/30'
                        : 'bg-amber-500/20 text-amber-200 border-amber-500/30'
                    }`}
                  >
                    {statusLabel}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* SUBMIT REPORT MODAL */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <form
            onSubmit={handleCreateReport}
            className="liquid-glass rounded-3xl border border-white/20 w-full max-w-lg p-6 space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-white">
                {lang === 'bm' ? 'Hantar Laporan Keselamatan Tapak' : 'Submit Safety Report'}
              </h3>
              <button type="button" onClick={() => setShowSubmitModal(false)} className="text-white/50 hover:text-white cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                  {lang === 'bm' ? 'Tapak *' : 'Site *'}
                </label>
                <select
                  required
                  value={formSiteId}
                  onChange={(e) => setFormSiteId(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-white/15 px-3 py-2 text-xs text-white"
                >
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.site_code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                  {lang === 'bm' ? 'Kategori *' : 'Category *'}
                </label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as SafetyReportCategory)}
                  className="w-full rounded-xl bg-slate-950 border border-white/15 px-3 py-2 text-xs text-white"
                >
                  {SAFETY_REPORT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {CATEGORY_LABELS[c][lang]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                  {lang === 'bm' ? 'Keterukan Dilaporkan' : 'Reported Severity'}
                </label>
                <select
                  value={formSeverity}
                  onChange={(e) => setFormSeverity(e.target.value as SafetyReportSeverity)}
                  className="w-full rounded-xl bg-slate-950 border border-white/15 px-3 py-2 text-xs text-white"
                >
                  {SAFETY_REPORT_SEVERITIES.map((s) => (
                    <option key={s} value={s}>
                      {SEVERITY_LABELS[s][lang]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                  {lang === 'bm' ? 'Tarikh & Masa Kejadian' : 'Occurred Date/Time'}
                </label>
                <input
                  type="datetime-local"
                  value={formOccurredAt}
                  onChange={(e) => setFormOccurredAt(e.target.value)}
                  className="w-full rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                  {lang === 'bm' ? 'Penerangan Kejadian / Bahaya *' : 'Incident / Hazard Description *'}
                </label>
                <textarea
                  required
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder={lang === 'bm' ? 'Terangkan apa yang berlaku dan lokasi tepat di tapak...' : 'Describe what happened and exact location on site...'}
                  className="w-full rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                  {lang === 'bm' ? 'Tindakan Segera Diambil' : 'Immediate Action Taken'}
                </label>
                <input
                  type="text"
                  value={formImmediateAction}
                  onChange={(e) => setFormImmediateAction(e.target.value)}
                  className="w-full rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                  {lang === 'bm' ? 'Pekerja Terlibat (Pilihan)' : 'Involved Worker (Optional)'}
                </label>
                <select
                  value={formInvolvedId}
                  onChange={(e) => setFormInvolvedId(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-white/15 px-3 py-2 text-xs text-white"
                >
                  <option value="">{lang === 'bm' ? '-- Tiada --' : '-- None --'}</option>
                  {workers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.full_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                  {lang === 'bm' ? 'Rujukan Peralatan (Pilihan)' : 'Equipment Ref (Optional)'}
                </label>
                <input
                  type="text"
                  value={formEquipmentRef}
                  onChange={(e) => setFormEquipmentRef(e.target.value)}
                  className="w-full rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                  {lang === 'bm' ? 'Bukti Foto / PDF (Maks 3 fail, <= 10MB)' : 'Photo / PDF Evidence (Max 3 files, <= 10MB)'}
                </label>
                <label className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-white/25 bg-white/5 hover:bg-white/10 p-3 text-xs text-white/75 cursor-pointer">
                  <Upload size={14} />
                  <span>
                    {formFiles.length > 0
                      ? `${formFiles.length} file(s) selected`
                      : (lang === 'bm' ? 'Pilih gambar atau PDF' : 'Choose photos or PDF')}
                  </span>
                  <input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" onChange={handleFileSelect} className="hidden" />
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowSubmitModal(false)} className="liquid-glass text-white/75 text-xs font-bold px-4 py-2 rounded-xl border border-white/15 cursor-pointer">
                {lang === 'bm' ? 'Batal' : 'Cancel'}
              </button>
              <button type="submit" disabled={isSubmitting} className="bg-red-600 hover:bg-red-500 text-white text-xs font-bold px-4 py-2 rounded-xl cursor-pointer disabled:opacity-50">
                {isSubmitting ? (lang === 'bm' ? 'Menghantar...' : 'Submitting...') : (lang === 'bm' ? 'Hantar Laporan' : 'Submit Report')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* REPORT DETAIL & OFFICER REVIEW MODAL */}
      {selectedReportId && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="liquid-glass rounded-3xl border border-white/20 w-full max-w-2xl p-6 space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-black text-amber-300">
                  {detailData?.report?.reference_code || 'Loading...'}
                </p>
                <h3 className="text-lg font-black text-white">
                  {detailData?.report
                    ? CATEGORY_LABELS[detailData.report.category as SafetyReportCategory]?.[lang] || detailData.report.category
                    : 'Safety Report'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedReportId(null);
                  setDetailData(null);
                }}
                className="text-white/50 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {isLoadingDetail || !detailData ? (
              <p className="text-xs text-white/50 py-10 text-center">{lang === 'bm' ? 'Memuatkan butiran...' : 'Loading details...'}</p>
            ) : (
              <>
                <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-2 text-xs">
                  <div className="flex flex-wrap gap-2 text-[11px] font-mono text-white/65">
                    <span>Site: {detailData.report.organization_sites?.name}</span>
                    <span>·</span>
                    <span>Reported: {detailData.report.reported_severity}</span>
                    <span>·</span>
                    <span>By: {detailData.report.submitted_by_name}</span>
                  </div>
                  <p className="text-white leading-relaxed">{detailData.report.description}</p>
                  {detailData.report.immediate_action && (
                    <p className="text-emerald-300">
                      <strong>{lang === 'bm' ? 'Tindakan Segera:' : 'Immediate Action:'}</strong> {detailData.report.immediate_action}
                    </p>
                  )}
                  {detailData.report.equipment_ref && (
                    <p className="text-white/70 font-mono">Equipment: {detailData.report.equipment_ref}</p>
                  )}
                </div>

                {detailData.attachments.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-mono uppercase text-white/60 flex items-center gap-1.5">
                      <FileImage size={14} />
                      <span>{lang === 'bm' ? 'Bukti Lampiran' : 'Attached Evidence'}</span>
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {detailData.attachments.map((att) => (
                        <a
                          key={att.id}
                          href={att.signed_url || '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-xl overflow-hidden border border-white/15 bg-black/40 block hover:border-amber-400/50 transition"
                        >
                          {att.mime_type?.startsWith('image/') && att.signed_url ? (
                            <img src={att.signed_url} alt={att.file_name || 'Evidence'} className="w-full h-28 object-cover" />
                          ) : (
                            <div className="h-28 flex items-center justify-center text-[11px] font-mono text-white/70 p-2 text-center">
                              {att.file_name || 'Attachment'}
                            </div>
                          )}
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {canReviewSafetyReports(role) && detailData.report.status !== 'closed' && (
                  <div className="rounded-2xl bg-slate-950/70 border border-amber-500/25 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                      <ShieldCheck size={15} />
                      <span>{lang === 'bm' ? 'Panel Semakan Pegawai Keselamatan' : 'Safety Officer Verification Panel'}</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[10px] font-mono uppercase text-white/55 mb-1">
                          {lang === 'bm' ? 'Keterukan Disahkan' : 'Verified Severity'}
                        </label>
                        <select
                          value={reviewSeverity}
                          onChange={(e) => setReviewSeverity(e.target.value as SafetyReportSeverity)}
                          className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white"
                        >
                          {SAFETY_REPORT_SEVERITIES.map((s) => (
                            <option key={s} value={s}>
                              {SEVERITY_LABELS[s][lang]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-mono uppercase text-white/55 mb-1">
                          {lang === 'bm' ? 'Nota Semakan / Sebab Keputusan' : 'Review Notes / Decision Reason'}
                        </label>
                        <input
                          type="text"
                          value={reviewNotes}
                          onChange={(e) => setReviewNotes(e.target.value)}
                          placeholder={lang === 'bm' ? 'Wajib diisi jika ditolak atau perlu info lanjut' : 'Required for Reject or More Info'}
                          className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isReviewing}
                        onClick={() => handleReviewDecision('under_review')}
                        className="liquid-glass hover:bg-white/10 text-white font-bold text-xs px-3 py-2 rounded-xl border border-white/15 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Clock size={13} />
                        <span>{lang === 'bm' ? 'Dalam Semakan' : 'Under Review'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isReviewing}
                        onClick={() => handleReviewDecision('more_info_required')}
                        className="liquid-glass hover:bg-amber-500/15 text-amber-300 font-bold text-xs px-3 py-2 rounded-xl border border-amber-500/30 flex items-center gap-1.5 cursor-pointer"
                      >
                        <MessageSquare size={13} />
                        <span>{lang === 'bm' ? 'Perlu Info Lanjut' : 'Need More Info'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isReviewing}
                        onClick={() => handleReviewDecision('verified')}
                        className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 size={13} />
                        <span>{lang === 'bm' ? 'Sahkan Laporan' : 'Verify Report'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isReviewing}
                        onClick={() => handleReviewDecision('rejected')}
                        className="bg-red-600 hover:bg-red-500 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer"
                      >
                        <XCircle size={13} />
                        <span>{lang === 'bm' ? 'Tolak' : 'Reject'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* PHASE 3: STRUCTURED INVESTIGATION */}
                {isVerifiedReportStatus(detailData.report.status) && (
                  <div className="rounded-2xl bg-white/5 border border-white/15 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-white">
                      <FileSearch size={15} className="text-amber-300" />
                      <span>{lang === 'bm' ? 'Siasatan & Punca Kejadian (Fasa 3)' : 'Investigation & Root Cause Analysis'}</span>
                    </div>

                    {canReviewSafetyReports(role) && detailData.report.status !== 'closed' ? (
                      <form onSubmit={handleSaveInvestigation} className="space-y-2.5 text-xs">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[10px] font-mono uppercase text-white/55 mb-1">
                              {lang === 'bm' ? 'Kategori Punca' : 'Root Cause Category'}
                            </label>
                            <select
                              value={rootCauseCategory}
                              onChange={(e) => setRootCauseCategory(e.target.value as RootCauseCategory)}
                              className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white"
                            >
                              {ROOT_CAUSE_CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                  {ROOT_CAUSE_LABELS[c][lang]}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10px] font-mono uppercase text-white/55 mb-1">
                              {lang === 'bm' ? 'Ringkasan Punca Utama' : 'Root Cause Summary'}
                            </label>
                            <input
                              type="text"
                              value={rootCauseSummary}
                              onChange={(e) => setRootCauseSummary(e.target.value)}
                              placeholder={lang === 'bm' ? 'cth: Penebat kabel rosak berhampiran perancah basah' : 'e.g. Damaged cable insulation near wet scaffolding'}
                              className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white"
                            />
                          </div>
                        </div>
                        <textarea
                          rows={2}
                          value={investigationNotes}
                          onChange={(e) => setInvestigationNotes(e.target.value)}
                          placeholder={lang === 'bm' ? 'Nota siasatan terperinci / keterangan saksi...' : 'Detailed investigation findings / witness statements...'}
                          className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white"
                        />
                        <button
                          type="submit"
                          disabled={isSavingInvestigation}
                          className="liquid-glass hover:bg-white/10 text-amber-300 font-bold text-xs px-3.5 py-2 rounded-xl border border-amber-500/30 cursor-pointer disabled:opacity-50"
                        >
                          {isSavingInvestigation
                            ? (lang === 'bm' ? 'Menyimpan...' : 'Saving...')
                            : (lang === 'bm' ? 'Simpan Hasil Siasatan' : 'Save Investigation Findings')}
                        </button>
                      </form>
                    ) : (
                      <div className="text-xs text-white/75 space-y-1">
                        {detailData.report.root_cause_category && (
                          <p className="font-mono text-[11px] text-amber-300">
                            {ROOT_CAUSE_LABELS[detailData.report.root_cause_category as RootCauseCategory]?.[lang] || detailData.report.root_cause_category}
                          </p>
                        )}
                        <p>{detailData.report.root_cause_summary || (lang === 'bm' ? 'Tiada ringkasan punca direkodkan.' : 'No root cause summary recorded yet.')}</p>
                        {detailData.report.investigation_notes && <p className="text-white/60">{detailData.report.investigation_notes}</p>}
                      </div>
                    )}
                  </div>
                )}

                {/* PHASE 4: LINKED CORRECTIVE ACTIONS (CAPA) */}
                {isVerifiedReportStatus(detailData.report.status) && (
                  <div className="rounded-2xl bg-white/5 border border-white/15 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-white">
                        <CheckSquare size={15} className="text-emerald-400" />
                        <span>
                          {lang === 'bm' ? 'Tindakan Pembetulan (CAPA)' : 'Corrective Actions'} ({detailData.actions.length})
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {onNavigateToActions && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedReportId(null);
                              onNavigateToActions();
                            }}
                            className="text-[11px] font-bold text-amber-300 hover:underline cursor-pointer"
                          >
                            {lang === 'bm' ? 'Buka Papan CAPA →' : 'Open Actions Board →'}
                          </button>
                        )}
                        {canCreateOrVerifyActions(role) && detailData.report.status !== 'closed' && (
                          <button
                            type="button"
                            onClick={() => setShowCreateActionForm((prev) => !prev)}
                            className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] px-3 py-1.5 rounded-xl flex items-center gap-1 cursor-pointer"
                          >
                            <Plus size={12} />
                            <span>{lang === 'bm' ? 'Cipta Tindakan' : 'Create Action'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {showCreateActionForm && (
                      <form onSubmit={handleCreateAction} className="rounded-xl bg-slate-950/80 border border-emerald-500/30 p-3.5 space-y-2.5 text-xs">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            required
                            value={actionTitle}
                            onChange={(e) => setActionTitle(e.target.value)}
                            placeholder={lang === 'bm' ? 'Tajuk tindakan *' : 'Action title *'}
                            className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white sm:col-span-2"
                          />
                          <textarea
                            required
                            rows={2}
                            value={actionRequired}
                            onChange={(e) => setActionRequired(e.target.value)}
                            placeholder={lang === 'bm' ? 'Langkah pembetulan diperlukan *' : 'Required corrective action *'}
                            className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white sm:col-span-2"
                          />
                          <select
                            value={actionPriority}
                            onChange={(e) => setActionPriority(e.target.value as CorrectiveActionPriority)}
                            className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white"
                          >
                            {CORRECTIVE_ACTION_PRIORITIES.map((p) => (
                              <option key={p} value={p}>
                                {ACTION_PRIORITY_LABELS[p][lang]}
                              </option>
                            ))}
                          </select>
                          <input
                            type="date"
                            required
                            value={actionDueDate}
                            onChange={(e) => setActionDueDate(e.target.value)}
                            className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white"
                          />
                          {members.length > 0 && (
                            <select
                              value={actionAssigneeUserId}
                              onChange={(e) => {
                                setActionAssigneeUserId(e.target.value);
                                const found = members.find((m) => m.user_id === e.target.value);
                                if (found?.users?.full_name) setActionAssigneeName(found.users.full_name);
                              }}
                              className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white"
                            >
                              <option value="">{lang === 'bm' ? '-- Pilih Ahli Pasukan --' : '-- Pick Team Member (Optional) --'}</option>
                              {members.map((m) => (
                                <option key={m.id} value={m.user_id}>
                                  {m.users?.full_name || m.users?.email}
                                </option>
                              ))}
                            </select>
                          )}
                          <input
                            type="text"
                            required={!actionAssigneeUserId}
                            value={actionAssigneeName}
                            onChange={(e) => setActionAssigneeName(e.target.value)}
                            placeholder={lang === 'bm' ? 'Nama PIC / Kontraktor *' : 'Assigned person / PIC name *'}
                            className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => setShowCreateActionForm(false)} className="liquid-glass text-white/70 text-xs font-bold px-3 py-1.5 rounded-xl border border-white/15 cursor-pointer">
                            {lang === 'bm' ? 'Batal' : 'Cancel'}
                          </button>
                          <button type="submit" disabled={isCreatingAction} className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs px-3.5 py-1.5 rounded-xl cursor-pointer disabled:opacity-50">
                            {isCreatingAction ? (lang === 'bm' ? 'Menyimpan...' : 'Assigning...') : (lang === 'bm' ? 'Tugaskan Tindakan' : 'Assign Action')}
                          </button>
                        </div>
                      </form>
                    )}

                    {detailData.actions.length === 0 ? (
                      <p className="text-xs text-white/50">
                        {lang === 'bm' ? 'Tiada tindakan pembetulan dicipta lagi.' : 'No corrective actions created for this report yet.'}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {detailData.actions.map((act) => (
                          <div key={act.id} className="rounded-xl bg-black/30 border border-white/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-black text-amber-300">{act.reference_code}</span>
                                <span className="font-bold text-white">{act.title}</span>
                                {act.is_overdue && (
                                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-red-600 text-white font-bold">
                                    OVERDUE
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] font-mono text-white/50">
                                {act.assigned_to_name} · Due {act.due_date}
                              </p>
                            </div>
                            <span
                              className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${
                                act.status === 'verified_complete'
                                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                                  : 'bg-amber-500/15 text-amber-200 border-amber-500/30'
                              }`}
                            >
                              {ACTION_STATUS_LABELS[act.status as CorrectiveActionStatus]?.[lang] || act.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* REPORT CLOSURE PANEL */}
                    {canReviewSafetyReports(role) && detailData.report.status !== 'closed' && (
                      (() => {
                        const closureCheck = canCloseSafetyReport(detailData.report.status, detailData.actions);
                        return (
                          <div className="border-t border-white/10 pt-3 space-y-2">
                            {!closureCheck.allowed && (
                              <p className="text-[11px] text-amber-300 flex items-center gap-1.5">
                                <Lock size={13} />
                                <span>{closureCheck.reason}</span>
                              </p>
                            )}
                            <div className="flex flex-wrap gap-2">
                              <input
                                type="text"
                                value={closureNotes}
                                onChange={(e) => setClosureNotes(e.target.value)}
                                placeholder={lang === 'bm' ? 'Nota penutupan laporan (pilihan)...' : 'Closure summary notes (optional)...'}
                                className="flex-1 min-w-[180px] rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white"
                              />
                              <button
                                type="button"
                                disabled={!closureCheck.allowed || isClosingReport}
                                onClick={handleCloseReport}
                                className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-xs px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer"
                              >
                                <CheckCircle2 size={14} />
                                <span>{isClosingReport ? (lang === 'bm' ? 'Menutup...' : 'Closing...') : (lang === 'bm' ? 'Tutup Laporan' : 'Close Report')}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })()
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <h4 className="text-xs font-mono uppercase text-white/60">
                    {lang === 'bm' ? 'Rekod Jejak Audit' : 'Audit Timeline'}
                  </h4>
                  <div className="space-y-2">
                    {detailData.events.map((ev) => (
                      <div key={ev.id} className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs flex items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-white">{ev.actor_name || ev.actor_role}</span>
                          <span className="text-white/50"> → </span>
                          <span className="font-mono text-amber-300">{ev.to_status}</span>
                          {ev.comment && <p className="text-[11px] text-white/65 mt-0.5">{ev.comment}</p>}
                        </div>
                        <span className="text-[10px] font-mono text-white/40 shrink-0">
                          {new Date(ev.created_at).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
