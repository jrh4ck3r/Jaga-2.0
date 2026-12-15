import React, { useState, useMemo } from 'react';
import {
  Search,
  ArrowRightLeft,
  History,
  UserX,
  ShieldCheck,
  QrCode,
  Phone,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';
import type { Language } from '../../lib/translations';
import { db } from '../../lib/db';
import {
  canManageWorkforce,
  type OrgMemberRole,
  type PdpaSafeWorkerSummary,
} from '../../../shared/workforceSafety';
import type { OrganizationSite } from './types';

interface WorkforceRosterSectionProps {
  orgId: string;
  role: OrgMemberRole;
  workers: PdpaSafeWorkerSummary[];
  sites: OrganizationSite[];
  siteFilter: string;
  onSiteFilterChange: (siteId: string) => void;
  lang: Language;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onRefresh: () => Promise<void>;
}

export function WorkforceRosterSection({
  orgId,
  role,
  workers,
  sites,
  siteFilter,
  onSiteFilterChange,
  lang,
  showToast,
  onRefresh,
}: WorkforceRosterSectionProps) {
  const [search, setSearch] = useState('');

  const [transferWorker, setTransferWorker] = useState<PdpaSafeWorkerSummary | null>(null);
  const [targetSiteId, setTargetSiteId] = useState('');
  const [transferJobTitle, setTransferJobTitle] = useState('');
  const [transferReason, setTransferReason] = useState('');
  const [isTransferring, setIsTransferring] = useState(false);

  const [historyWorker, setHistoryWorker] = useState<PdpaSafeWorkerSummary | null>(null);
  const [historyRows, setHistoryRows] = useState<any[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  const [deactivateWorker, setDeactivateWorker] = useState<PdpaSafeWorkerSummary | null>(null);
  const [deactivateMode, setDeactivateMode] = useState<'suspended' | 'deactivated'>('deactivated');
  const [deactivateReason, setDeactivateReason] = useState('');
  const [isDeactivating, setIsDeactivating] = useState(false);

  const filteredWorkers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workers.filter((w) => {
      if (siteFilter && w.current_site_id !== siteFilter) return false;
      if (!q) return true;
      return (
        w.full_name.toLowerCase().includes(q) ||
        (w.employee_code || '').toLowerCase().includes(q) ||
        (w.site_location || '').toLowerCase().includes(q) ||
        (w.sticker?.pin || '').toLowerCase().includes(q)
      );
    });
  }, [workers, siteFilter, search]);

  const openTransferModal = (w: PdpaSafeWorkerSummary) => {
    setTransferWorker(w);
    const activeSites = sites.filter((s) => s.status !== 'completed');
    const alternate = activeSites.find((s) => s.id !== w.current_site_id) || activeSites[0];
    setTargetSiteId(alternate?.id || '');
    setTransferJobTitle(w.job_title || '');
    setTransferReason('');
  };

  const handleTransferSite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferWorker || !targetSiteId || isTransferring) return;
    setIsTransferring(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/org/${orgId}/workers/${transferWorker.id}/transfer-site`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          siteId: targetSiteId,
          jobTitle: transferJobTitle.trim() || undefined,
          reason: transferReason.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Transfer failed', 'error');
        return;
      }
      showToast(
        lang === 'bm'
          ? 'Pekerja dipindahkan ke tapak baharu (QR kekal aktif)'
          : 'Worker transferred to new site (QR sticker preserved)',
        'success'
      );
      setTransferWorker(null);
      await onRefresh();
    } catch {
      showToast('Network error during site transfer', 'error');
    } finally {
      setIsTransferring(false);
    }
  };

  const openHistoryModal = async (w: PdpaSafeWorkerSummary) => {
    setHistoryWorker(w);
    setHistoryRows([]);
    setIsLoadingHistory(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/org/${orgId}/workers/${w.id}/history`, {
        headers: { ...authHeaders },
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setHistoryRows(data.assignments || []);
      } else {
        showToast(data.error || 'Failed to load history', 'error');
      }
    } catch {
      showToast('Network error loading assignment history', 'error');
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const handleDeactivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deactivateWorker || isDeactivating) return;
    setIsDeactivating(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/org/${orgId}/workers/${deactivateWorker.id}/deactivate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          status: deactivateMode,
          reason: deactivateReason.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Action failed', 'error');
        return;
      }
      showToast(
        deactivateMode === 'suspended'
          ? lang === 'bm' ? 'Pekerja digantung sementara' : 'Worker suspended'
          : lang === 'bm' ? 'Pekerja dinyahaktifkan & pelekat QR dibersara' : 'Worker deactivated & QR sticker retired',
        'success'
      );
      setDeactivateWorker(null);
      setDeactivateReason('');
      await onRefresh();
    } catch {
      showToast('Network error updating worker status', 'error');
    } finally {
      setIsDeactivating(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-3 flex items-start gap-2.5 text-xs text-emerald-200">
        <ShieldCheck size={16} className="shrink-0 mt-0.5 text-emerald-400" />
        <span>
          {lang === 'bm'
            ? 'Perlindungan PDPA Aktif: Portal syarikat hanya memaparkan status kesediaan kecemasan pekerja. Maklumat perubatan terperinci hanya dipaparkan kepada penyelamat apabila pelekat QR diimbas.'
            : 'PDPA Privacy Active: Company Portal displays emergency readiness status only. Detailed medical records remain private and are revealed strictly to responders during an emergency QR scan.'}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === 'bm' ? 'Cari nama pekerja, kod QR, tapak...' : 'Search worker name, QR PIN, site...'}
            className="w-full rounded-2xl bg-slate-950/70 border border-white/15 pl-9 pr-3 py-2.5 text-xs text-white"
          />
        </div>

        <select
          value={siteFilter}
          onChange={(e) => onSiteFilterChange(e.target.value)}
          className="rounded-2xl bg-slate-950 border border-white/15 px-3.5 py-2.5 text-xs text-white"
        >
          <option value="">{lang === 'bm' ? 'Semua Tapak' : 'All Assigned Sites'}</option>
          {sites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.site_code})
            </option>
          ))}
        </select>
      </div>

      <div className="liquid-glass rounded-3xl border border-white/15 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-[10px] font-mono uppercase tracking-wider text-white/50">
                <th className="py-3.5 px-5">{lang === 'bm' ? 'Pekerja' : 'Worker'}</th>
                <th className="py-3.5 px-4">{lang === 'bm' ? 'Tapak Semasa' : 'Current Site'}</th>
                <th className="py-3.5 px-4">{lang === 'bm' ? 'Pelekat QR' : 'QR Sticker'}</th>
                <th className="py-3.5 px-4">{lang === 'bm' ? 'Kesediaan Kecemasan' : 'Emergency Readiness'}</th>
                <th className="py-3.5 px-5 text-right">{lang === 'bm' ? 'Tindakan' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10 text-xs">
              {filteredWorkers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-white/45">
                    {lang === 'bm' ? 'Tiada pekerja dijumpai.' : 'No matching workers found.'}
                  </td>
                </tr>
              ) : (
                filteredWorkers.map((w) => (
                  <tr key={w.id} className="hover:bg-white/[0.03] transition">
                    <td className="py-3.5 px-5">
                      <div className="font-bold text-white">{w.full_name}</div>
                      <div className="text-[11px] text-white/50 font-mono flex items-center gap-2 mt-0.5">
                        {w.job_title && <span>{w.job_title}</span>}
                        {w.worker_phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone size={10} />
                            {w.worker_phone}
                          </span>
                        )}
                        {w.employment_status === 'suspended' && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] uppercase">
                            Suspended
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      {w.site_location ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-xl bg-white/10 text-white/85 font-semibold text-[11px]">
                          {w.site_location}
                        </span>
                      ) : (
                        <span className="text-white/35 italic">{lang === 'bm' ? 'Belum ditugas' : 'Unassigned'}</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      {w.sticker?.pin ? (
                        <div className="flex items-center gap-1.5 font-mono">
                          <QrCode size={13} className="text-amber-400" />
                          <span className="font-bold text-white">{w.sticker.pin}</span>
                        </div>
                      ) : (
                        <span className="text-white/35 italic">{lang === 'bm' ? 'Tiada' : 'None'}</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      {w.readiness.isReady ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold text-[11px]">
                          <CheckCircle2 size={12} />
                          <span>{lang === 'bm' ? 'Sedia' : 'Ready'}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold text-[11px]">
                          <AlertCircle size={12} />
                          <span>{lang === 'bm' ? 'Tidak Lengkap' : 'Incomplete'}</span>
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {canManageWorkforce(role) && sites.length > 0 && (
                          <button
                            type="button"
                            onClick={() => openTransferModal(w)}
                            className="liquid-glass hover:bg-white/10 text-amber-300 font-bold text-[11px] py-1.5 px-2.5 rounded-xl border border-amber-500/25 flex items-center gap-1 cursor-pointer"
                            title={lang === 'bm' ? 'Pindah Tapak' : 'Transfer Site'}
                          >
                            <ArrowRightLeft size={12} />
                            <span>{lang === 'bm' ? 'Pindah' : 'Transfer'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openHistoryModal(w)}
                          className="liquid-glass hover:bg-white/10 text-white/80 font-bold text-[11px] py-1.5 px-2.5 rounded-xl border border-white/15 flex items-center gap-1 cursor-pointer"
                          title={lang === 'bm' ? 'Sejarah Tapak' : 'Site History'}
                        >
                          <History size={12} />
                        </button>
                        {(role === 'company_owner' || role === 'safety_manager' || role === 'site_safety_officer') && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeactivateWorker(w);
                              setDeactivateMode('deactivated');
                              setDeactivateReason('');
                            }}
                            className="liquid-glass hover:bg-red-500/15 text-red-400 font-bold text-[11px] py-1.5 px-2.5 rounded-xl border border-red-500/25 flex items-center gap-1 cursor-pointer"
                            title={lang === 'bm' ? 'Gantung / Nyahaktif' : 'Suspend / Deactivate'}
                          >
                            <UserX size={12} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* TRANSFER SITE MODAL */}
      {transferWorker && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <form onSubmit={handleTransferSite} className="liquid-glass rounded-3xl border border-amber-500/30 w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-white">
                {lang === 'bm' ? 'Pindah Pekerja ke Tapak Lain' : 'Transfer Worker to Site'}
              </h3>
              <button type="button" onClick={() => setTransferWorker(null)} className="text-white/50 hover:text-white cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-white/70">
              {lang === 'bm'
                ? `Rekod dan pelekat QR (${transferWorker.sticker?.pin || 'tiada'}) untuk ${transferWorker.full_name} akan dikekalkan sementara tugasan tapak dikemas kini.`
                : `Existing profile history and QR sticker (${transferWorker.sticker?.pin || 'none'}) for ${transferWorker.full_name} will be preserved.`}
            </p>
            <div>
              <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                {lang === 'bm' ? 'Tapak Destinasi *' : 'Destination Site *'}
              </label>
              <select
                required
                value={targetSiteId}
                onChange={(e) => setTargetSiteId(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-white/15 px-3 py-2 text-xs text-white"
              >
                {sites
                  .filter((s) => s.status !== 'completed')
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.site_code})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                {lang === 'bm' ? 'Jawatan / Peranan' : 'Job Title / Role'}
              </label>
              <input
                type="text"
                value={transferJobTitle}
                onChange={(e) => setTransferJobTitle(e.target.value)}
                className="w-full rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                {lang === 'bm' ? 'Sebab Pemindahan' : 'Transfer Reason'}
              </label>
              <input
                type="text"
                value={transferReason}
                onChange={(e) => setTransferReason(e.target.value)}
                placeholder="e.g. Project mobilization to Phase 2"
                className="w-full rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setTransferWorker(null)} className="liquid-glass text-white/75 text-xs font-bold px-4 py-2 rounded-xl border border-white/15 cursor-pointer">
                {lang === 'bm' ? 'Batal' : 'Cancel'}
              </button>
              <button type="submit" disabled={isTransferring} className="bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black px-4 py-2 rounded-xl cursor-pointer disabled:opacity-50">
                {isTransferring ? (lang === 'bm' ? 'Memindah...' : 'Transferring...') : (lang === 'bm' ? 'Sahkan Pindahan' : 'Confirm Transfer')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* WORKER SITE HISTORY MODAL */}
      {historyWorker && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="liquid-glass rounded-3xl border border-white/20 w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-white">{historyWorker.full_name}</h3>
                <p className="text-xs text-white/50">{lang === 'bm' ? 'Sejarah Penugasan Tapak' : 'Site Assignment History'}</p>
              </div>
              <button type="button" onClick={() => setHistoryWorker(null)} className="text-white/50 hover:text-white cursor-pointer">
                <X size={18} />
              </button>
            </div>
            {isLoadingHistory ? (
              <p className="text-xs text-white/50 py-6 text-center">{lang === 'bm' ? 'Memuatkan...' : 'Loading...'}</p>
            ) : historyRows.length === 0 ? (
              <p className="text-xs text-white/50 py-6 text-center">
                {lang === 'bm' ? 'Tiada sejarah pemindahan direkodkan lagi.' : 'No site transfer history recorded yet.'}
              </p>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto">
                {historyRows.map((row) => (
                  <div key={row.id} className="rounded-2xl bg-white/5 border border-white/10 p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">
                        {row.organization_sites?.name || 'Site'} ({row.organization_sites?.site_code || '-'})
                      </span>
                      {row.is_current && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                          CURRENT
                        </span>
                      )}
                    </div>
                    {row.job_title && <p className="text-white/70">{row.job_title}</p>}
                    <p className="text-[11px] font-mono text-white/45">
                      {new Date(row.assigned_at).toLocaleDateString()}
                      {row.unassigned_at ? ` -> ${new Date(row.unassigned_at).toLocaleDateString()}` : ''}
                    </p>
                    {row.move_reason && <p className="text-[11px] text-white/60 italic">{row.move_reason}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* DEACTIVATE / SUSPEND MODAL */}
      {deactivateWorker && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <form onSubmit={handleDeactivate} className="liquid-glass rounded-3xl border border-red-500/30 w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-white">
                {lang === 'bm' ? 'Gantung / Bersarakan Pekerja' : 'Suspend or Deactivate Worker'}
              </h3>
              <button type="button" onClick={() => setDeactivateWorker(null)} className="text-white/50 hover:text-white cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-white/75 font-bold">{deactivateWorker.full_name}</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDeactivateMode('suspended')}
                className={`p-3 rounded-2xl border text-left text-xs cursor-pointer ${
                  deactivateMode === 'suspended' ? 'border-amber-400 bg-amber-500/15 text-white' : 'border-white/15 bg-white/5 text-white/65'
                }`}
              >
                <div className="font-bold">{lang === 'bm' ? 'Gantung' : 'Suspend'}</div>
                <div className="text-[11px] opacity-75">{lang === 'bm' ? 'Kekalkan rekod & pelekat' : 'Keep record & sticker'}</div>
              </button>
              <button
                type="button"
                onClick={() => setDeactivateMode('deactivated')}
                className={`p-3 rounded-2xl border text-left text-xs cursor-pointer ${
                  deactivateMode === 'deactivated' ? 'border-red-500 bg-red-500/15 text-white' : 'border-white/15 bg-white/5 text-white/65'
                }`}
              >
                <div className="font-bold">{lang === 'bm' ? 'Nyahaktif' : 'Deactivate'}</div>
                <div className="text-[11px] opacity-75">{lang === 'bm' ? 'Bersarakan pelekat QR' : 'Retire QR sticker'}</div>
              </button>
            </div>
            <div>
              <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                {lang === 'bm' ? 'Sebab' : 'Reason'}
              </label>
              <input
                type="text"
                value={deactivateReason}
                onChange={(e) => setDeactivateReason(e.target.value)}
                placeholder={lang === 'bm' ? 'cth: Tamat kontrak / berhenti kerja' : 'e.g. Contract ended / resigned'}
                className="w-full rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setDeactivateWorker(null)} className="liquid-glass text-white/75 text-xs font-bold px-4 py-2 rounded-xl border border-white/15 cursor-pointer">
                {lang === 'bm' ? 'Batal' : 'Cancel'}
              </button>
              <button type="submit" disabled={isDeactivating} className="bg-red-600 hover:bg-red-500 text-white text-xs font-bold px-4 py-2 rounded-xl cursor-pointer disabled:opacity-50">
                {isDeactivating ? (lang === 'bm' ? 'Memproses...' : 'Processing...') : (lang === 'bm' ? 'Sahkan' : 'Confirm')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
