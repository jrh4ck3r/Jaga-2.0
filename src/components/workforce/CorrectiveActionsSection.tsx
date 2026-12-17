import React, { useState, useEffect } from 'react';
import {
  CheckSquare,
  AlertTriangle,
  Clock,
  CheckCircle2,
  XCircle,
  Upload,
  FileImage,
  ShieldCheck,
  X,
  Play,
} from 'lucide-react';
import type { Language } from '../../lib/translations';
import { db } from '../../lib/db';
import {
  ALLOWED_EVIDENCE_MIME_TYPES,
  MAX_EVIDENCE_FILE_BYTES,
  canCreateOrVerifyActions,
  canExecuteCorrectiveActions,
  type CorrectiveActionPriority,
  type CorrectiveActionStatus,
  type OrgMemberRole,
} from '../../../shared/workforceSafety';
import {
  ACTION_PRIORITY_LABELS,
  ACTION_STATUS_LABELS,
  type OrganizationSite,
} from './types';

interface CorrectiveActionsSectionProps {
  orgId: string;
  role: OrgMemberRole;
  sites: OrganizationSite[];
  siteFilter: string;
  onSiteFilterChange: (siteId: string) => void;
  lang: Language;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onActionUpdated: () => Promise<void>;
}

export function CorrectiveActionsSection({
  orgId,
  role,
  sites,
  siteFilter,
  onSiteFilterChange,
  lang,
  showToast,
  onActionUpdated,
}: CorrectiveActionsSectionProps) {
  const [actions, setActions] = useState<any[]>([]);
  const [summary, setSummary] = useState({
    open: 0,
    in_progress: 0,
    submitted_for_verification: 0,
    verified_complete: 0,
    overdue: 0,
  });
  const [bucketTab, setBucketTab] = useState<'active' | 'overdue' | 'awaiting' | 'completed' | 'all'>('active');
  const [isLoading, setIsLoading] = useState(false);

  const [selectedActionId, setSelectedActionId] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [detailData, setDetailData] = useState<{ action: any; attachments: any[]; events: any[] } | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  const [completionNotes, setCompletionNotes] = useState('');
  const [proofFiles, setProofFiles] = useState<File[]>([]);
  const [isUpdatingProgress, setIsUpdatingProgress] = useState(false);

  const [verifyNotes, setVerifyNotes] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);

  const loadActions = async () => {
    setIsLoading(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const params = new URLSearchParams();
      if (siteFilter) params.set('siteId', siteFilter);
      const res = await fetch(`/api/org/${orgId}/actions?${params.toString()}`, {
        headers: { ...authHeaders },
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setActions(data.actions || []);
        setSummary(
          data.summary || {
            open: 0,
            in_progress: 0,
            submitted_for_verification: 0,
            verified_complete: 0,
            overdue: 0,
          }
        );
      }
    } catch {
      showToast('Failed to load corrective actions', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadActions();
  }, [orgId, siteFilter]);

  const visibleActions = actions.filter((a) => {
    if (bucketTab === 'overdue') return !!a.is_overdue;
    if (bucketTab === 'awaiting') return a.status === 'submitted_for_verification';
    if (bucketTab === 'active') return a.status !== 'verified_complete';
    if (bucketTab === 'completed') return a.status === 'verified_complete';
    return true;
  });

  useEffect(() => {
    if (visibleActions.length > 0 && !selectedActionId && typeof window !== 'undefined' && window.innerWidth >= 1280) {
      void openActionDetail(visibleActions[0].id, false);
    }
  }, [actions, bucketTab]);

  const openActionDetail = async (actionId: string, openMobileModal = true) => {
    setSelectedActionId(actionId);
    if (openMobileModal) setMobileDetailOpen(true);
    setDetailData(null);
    setIsLoadingDetail(true);
    setProofFiles([]);
    setVerifyNotes('');
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/org/${orgId}/actions/${actionId}`, {
        headers: { ...authHeaders },
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setDetailData({
          action: data.action,
          attachments: data.attachments || [],
          events: data.events || [],
        });
        setCompletionNotes(data.action.completion_notes || '');
      } else {
        showToast(data.error || 'Failed to load action details', 'error');
      }
    } catch {
      showToast('Network error loading action details', 'error');
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const handleProofFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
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
    setProofFiles(valid);
  };

  const handleProgressUpdate = async (targetStatus: 'in_progress' | 'submitted_for_verification') => {
    if (!selectedActionId || isUpdatingProgress) return;
    if (targetStatus === 'submitted_for_verification' && completionNotes.trim().length < 3) {
      showToast(
        lang === 'bm'
          ? 'Sila masukkan nota kerja pembaikan sebelum menghantar untuk pengesahan'
          : 'Please describe the completed fix before submitting for verification',
        'error'
      );
      return;
    }

    setIsUpdatingProgress(true);
    try {
      const authHeaders = await db.getAuthHeaders();

      for (const file of proofFiles) {
        const upRes = await fetch(`/api/org/${orgId}/actions/${selectedActionId}/attachments/upload-url`, {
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

      const res = await fetch(`/api/org/${orgId}/actions/${selectedActionId}/progress`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          status: targetStatus,
          completion_notes: completionNotes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to update action progress', 'error');
        return;
      }

      showToast(
        targetStatus === 'submitted_for_verification'
          ? (lang === 'bm' ? 'Bukti dihantar untuk pengesahan pegawai' : 'Submitted for Officer verification')
          : (lang === 'bm' ? 'Status ditukar kepada Sedang Dijalankan' : 'Marked as In Progress'),
        'success'
      );
      setProofFiles([]);
      await openActionDetail(selectedActionId);
      await loadActions();
      await onActionUpdated();
    } catch {
      showToast('Network error updating action progress', 'error');
    } finally {
      setIsUpdatingProgress(false);
    }
  };

  const handleVerifyDecision = async (decision: 'verified_complete' | 'reject') => {
    if (!selectedActionId || isVerifying) return;
    if (decision === 'reject' && verifyNotes.trim().length < 3) {
      showToast(
        lang === 'bm'
          ? 'Sila nyatakan sebab penolakan bukti pembaikan'
          : 'Please explain why completion proof is being rejected',
        'error'
      );
      return;
    }

    setIsVerifying(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/org/${orgId}/actions/${selectedActionId}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          decision,
          notes: verifyNotes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to verify corrective action', 'error');
        return;
      }

      showToast(
        decision === 'verified_complete'
          ? (lang === 'bm' ? 'Tindakan pembetulan disahkan selesai!' : 'Corrective action verified complete!')
          : (lang === 'bm' ? 'Dikembalikan kepada Sedang Dijalankan' : 'Rejected & returned to In Progress'),
        'success'
      );
      setVerifyNotes('');
      await openActionDetail(selectedActionId);
      await loadActions();
      await onActionUpdated();
    } catch {
      showToast('Network error verifying corrective action', 'error');
    } finally {
      setIsVerifying(false);
    }
  };

  const renderActionInspector = (isModal = false) => (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-black text-amber-300">
            {detailData?.action?.reference_code || (selectedActionId ? 'Loading...' : '')}
          </p>
          <h3 className="text-lg font-black text-white">
            {detailData?.action?.title || (lang === 'bm' ? 'Pemeriksa Tindakan CAPA' : 'Corrective Action Inspector')}
          </h3>
        </div>
        {isModal && (
          <button
            type="button"
            onClick={() => setMobileDetailOpen(false)}
            className="text-white/50 hover:text-white cursor-pointer"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {!selectedActionId ? (
        <div className="py-16 text-center text-xs text-white/45 space-y-2">
          <CheckSquare size={28} className="mx-auto text-white/25" />
          <p>{lang === 'bm' ? 'Pilih tindakan dari senarai kiri untuk kemas kini atau pengesahan.' : 'Select a corrective action from the queue to upload proof or verify completion.'}</p>
        </div>
      ) : isLoadingDetail || !detailData ? (
        <p className="text-xs text-white/50 py-10 text-center">{lang === 'bm' ? 'Memuatkan...' : 'Loading...'}</p>
      ) : (
        <>
          <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-2 text-xs">
            <div className="flex flex-wrap gap-2 text-[11px] font-mono text-white/65">
              <span>Site: {detailData.action.organization_sites?.name}</span>
              <span>·</span>
              <span>Report: {detailData.action.safety_reports?.reference_code}</span>
              <span>·</span>
              <span>Assignee: {detailData.action.assigned_to_name}</span>
              <span>·</span>
              <span>Due: {detailData.action.due_date}</span>
            </div>
            <p className="text-white leading-relaxed">{detailData.action.required_action}</p>
            {detailData.action.completion_notes && (
              <p className="text-emerald-300">
                <strong>{lang === 'bm' ? 'Nota Pembaikan:' : 'Completion Notes:'}</strong> {detailData.action.completion_notes}
              </p>
            )}
          </div>

          {detailData.action.rejection_reason && detailData.action.status !== 'verified_complete' && (
            <div className="rounded-2xl bg-red-500/15 border border-red-500/35 p-3.5 text-xs text-red-200 flex items-start gap-2">
              <AlertTriangle size={15} className="shrink-0 mt-0.5 text-red-400" />
              <div>
                <div className="font-bold">
                  {lang === 'bm' ? 'Bukti Ditolak oleh Pegawai Keselamatan' : 'Proof Rejected by Safety Officer'}
                </div>
                <p className="mt-0.5">{detailData.action.rejection_reason}</p>
              </div>
            </div>
          )}

          {detailData.attachments.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-mono uppercase text-white/60 flex items-center gap-1.5">
                <FileImage size={14} />
                <span>{lang === 'bm' ? 'Bukti Pembaikan' : 'Completion Proof Attachments'}</span>
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {detailData.attachments.map((att) => (
                  <a
                    key={att.id}
                    href={att.signed_url || '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-xl overflow-hidden border border-white/15 bg-black/40 block hover:border-emerald-400/50 transition"
                  >
                    {att.mime_type?.startsWith('image/') && att.signed_url ? (
                      <img src={att.signed_url} alt={att.file_name || 'Proof'} className="w-full h-28 object-cover" />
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

          {canExecuteCorrectiveActions(role) && detailData.action.status !== 'verified_complete' && (
            <div className="rounded-2xl bg-slate-950/70 border border-white/15 p-4 space-y-3">
              <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                <Clock size={14} className="text-amber-300" />
                <span>{lang === 'bm' ? 'Kemas Kini Kemajuan & Muat Naik Bukti' : 'Update Progress & Upload Proof'}</span>
              </h4>
              <textarea
                rows={2}
                value={completionNotes}
                onChange={(e) => setCompletionNotes(e.target.value)}
                placeholder={lang === 'bm' ? 'Terangkan pembaikan yang telah dibuat di tapak...' : 'Describe the corrective work completed on site...'}
                className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white"
              />
              <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-white/25 bg-white/5 hover:bg-white/10 p-2.5 text-xs text-white/75 cursor-pointer">
                <Upload size={14} />
                <span>
                  {proofFiles.length > 0
                    ? `${proofFiles.length} proof file(s) ready`
                    : (lang === 'bm' ? 'Muat Naik Foto Bukti (Pilihan, Maks 3)' : 'Upload Proof Photos (Optional, Max 3)')}
                </span>
                <input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" onChange={handleProofFileSelect} className="hidden" />
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isUpdatingProgress}
                  onClick={() => handleProgressUpdate('in_progress')}
                  className="liquid-glass hover:bg-white/10 text-white font-bold text-xs px-3.5 py-2 rounded-xl border border-white/15 flex items-center gap-1.5 cursor-pointer"
                >
                  <Play size={13} />
                  <span>{lang === 'bm' ? 'Sedang Dijalankan' : 'Mark In Progress'}</span>
                </button>
                <button
                  type="button"
                  disabled={isUpdatingProgress}
                  onClick={() => handleProgressUpdate('submitted_for_verification')}
                  className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload size={13} />
                  <span>{lang === 'bm' ? 'Hantar untuk Pengesahan' : 'Submit for Verification'}</span>
                </button>
              </div>
            </div>
          )}

          {canCreateOrVerifyActions(role) && detailData.action.status !== 'verified_complete' && (
            <div className="rounded-2xl bg-slate-950/70 border border-emerald-500/25 p-4 space-y-3">
              <h4 className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                <ShieldCheck size={15} />
                <span>{lang === 'bm' ? 'Pengesahan Pegawai Keselamatan' : 'Officer Verification'}</span>
              </h4>
              <input
                type="text"
                value={verifyNotes}
                onChange={(e) => setVerifyNotes(e.target.value)}
                placeholder={lang === 'bm' ? 'Nota pengesahan (wajib jika ditolak)' : 'Verification notes (required if rejecting proof)'}
                className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isVerifying}
                  onClick={() => handleVerifyDecision('verified_complete')}
                  className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 size={13} />
                  <span>{lang === 'bm' ? 'Sahkan Selesai' : 'Verify Complete'}</span>
                </button>
                <button
                  type="button"
                  disabled={isVerifying}
                  onClick={() => handleVerifyDecision('reject')}
                  className="bg-red-600 hover:bg-red-500 text-white font-bold text-xs px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <XCircle size={13} />
                  <span>{lang === 'bm' ? 'Tolak & Pulangkan' : 'Reject Proof'}</span>
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <h4 className="text-xs font-mono uppercase text-white/60">
              {lang === 'bm' ? 'Jejak Audit Tindakan' : 'Action Audit Timeline'}
            </h4>
            <div className="space-y-2">
              {detailData.events.map((ev) => (
                <div key={ev.id} className="rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 text-xs flex items-center justify-between gap-2">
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
  );

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white/5 border border-white/15 px-4 py-3 flex items-start gap-2.5 text-xs text-white/80">
        <CheckSquare size={16} className="shrink-0 mt-0.5 text-emerald-400" />
        <span>
          {lang === 'bm'
            ? 'Aliran Tindakan Pembetulan (CAPA): Dicipta dari laporan yang disahkan → Penyelia memuat naik bukti pembaikan → Pegawai Keselamatan mengesahkan selesai atau menolak semula ke Sedang Dijalankan.'
            : 'Corrective Action Lifecycle: Created from verified reports → Site team uploads proof photos & submits → Safety Officer verifies complete or rejects back to In Progress.'}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {([
            { id: 'active', label: lang === 'bm' ? 'Aktif' : 'Open / Active', count: summary.open + summary.in_progress + summary.submitted_for_verification },
            { id: 'overdue', label: lang === 'bm' ? 'Lewat Tempoh' : 'Overdue', count: summary.overdue },
            { id: 'awaiting', label: lang === 'bm' ? 'Menunggu Pengesahan' : 'Awaiting Verify', count: summary.submitted_for_verification },
            { id: 'completed', label: lang === 'bm' ? 'Selesai Disahkan' : 'Verified Complete', count: summary.verified_complete },
            { id: 'all', label: lang === 'bm' ? 'Semua' : 'All', count: actions.length },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setBucketTab(tab.id)}
              className={`px-3.5 py-2 rounded-2xl text-xs font-bold border transition cursor-pointer ${
                bucketTab === tab.id
                  ? 'bg-red-600 text-white border-red-500 shadow-lg'
                  : 'liquid-glass text-white/75 border-white/15 hover:bg-white/10'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>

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
      </div>

      {/* DESKTOP SPLIT-PANE CAPA WORKSPACE */}
      <div className="xl:grid xl:grid-cols-[minmax(330px,410px)_minmax(0,1fr)] gap-5 items-start">
        <div className="space-y-3">
          {isLoading ? (
            <div className="liquid-glass rounded-3xl border border-white/10 p-10 text-center text-xs text-white/50">
              {lang === 'bm' ? 'Memuatkan tindakan pembetulan...' : 'Loading corrective actions...'}
            </div>
          ) : visibleActions.length === 0 ? (
            <div className="liquid-glass rounded-3xl border border-white/10 p-10 text-center text-xs text-white/50">
              {lang === 'bm'
                ? 'Tiada tindakan pembetulan dalam kategori ini. Cipta tindakan baharu dari dalam laporan yang telah disahkan.'
                : 'No corrective actions in this view. Create actions inside any verified safety report.'}
            </div>
          ) : (
            visibleActions.map((a) => {
              const prioLabel = ACTION_PRIORITY_LABELS[a.priority as CorrectiveActionPriority]?.[lang] || a.priority;
              const statusLabel = ACTION_STATUS_LABELS[a.status as CorrectiveActionStatus]?.[lang] || a.status;
              const isSelected = selectedActionId === a.id;
              return (
                <div
                  key={a.id}
                  onClick={() => openActionDetail(a.id, typeof window !== 'undefined' ? window.innerWidth < 1280 : true)}
                  className={`liquid-glass rounded-2xl p-4 space-y-2 transition cursor-pointer ${
                    isSelected
                      ? 'border-red-500/60 bg-white/[0.06] shadow-lg shadow-red-600/10'
                      : 'border-white/15 hover:border-white/30'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-black text-amber-300">{a.reference_code}</span>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                        a.status === 'verified_complete'
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                          : a.status === 'submitted_for_verification'
                          ? 'bg-amber-500/20 text-amber-200 border-amber-500/30'
                          : 'bg-white/10 text-white/80 border-white/20'
                      }`}
                    >
                      {statusLabel}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {a.safety_reports?.reference_code && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-white/75">
                        {a.safety_reports.reference_code}
                      </span>
                    )}
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-white/10 text-white/80">
                      {a.organization_sites?.name || 'Site'}
                    </span>
                    <span
                      className={`text-[10px] font-mono uppercase font-bold px-2 py-0.5 rounded-full ${
                        a.priority === 'critical' || a.priority === 'high'
                          ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                          : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                      }`}
                    >
                      {prioLabel}
                    </span>
                    {a.is_overdue && (
                      <span className="text-[10px] font-mono uppercase font-black px-2 py-0.5 rounded-full bg-red-600 text-white">
                        OVERDUE
                      </span>
                    )}
                  </div>
                  <h4 className="text-sm font-bold text-white">{a.title}</h4>
                  <p className="text-[11px] font-mono text-white/55">
                    {lang === 'bm' ? 'Ditugas kepada' : 'Assigned'}: {a.assigned_to_name} · {lang === 'bm' ? 'Tarikh Akhir' : 'Due'}: {a.due_date}
                  </p>
                </div>
              );
            })
          )}
        </div>

        <div className="hidden xl:block liquid-glass-strong rounded-3xl p-6 sticky top-24 max-h-[calc(100vh-8rem)] overflow-y-auto">
          {renderActionInspector(false)}
        </div>
      </div>

      {/* MOBILE / TABLET ACTION DETAIL MODAL (< xl) */}
      {mobileDetailOpen && selectedActionId && (
        <div className="xl:hidden fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="liquid-glass-strong rounded-3xl w-full max-w-2xl p-6 max-h-[92vh] overflow-y-auto">
            {renderActionInspector(true)}
          </div>
        </div>
      )}
    </div>
  );
}
