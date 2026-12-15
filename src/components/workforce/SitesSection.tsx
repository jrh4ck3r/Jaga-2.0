import React, { useState } from 'react';
import {
  MapPin,
  Plus,
  QrCode,
  Printer,
  RefreshCw,
  Pencil,
  Users,
  ShieldCheck,
  AlertTriangle,
  ArrowLeft,
  X,
  CheckCircle2,
  Building2,
} from 'lucide-react';
import QRCode from 'qrcode';
import type { Language } from '../../lib/translations';
import { db } from '../../lib/db';
import { canManageSites, canReviewSafetyReports, type OrgMemberRole, type OrgPlanTier } from '../../../shared/workforceSafety';
import type { OrganizationSite } from './types';

interface SitesSectionProps {
  orgId: string;
  orgName: string;
  planTier: OrgPlanTier;
  role: OrgMemberRole;
  sites: OrganizationSite[];
  lang: Language;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onRefresh: () => Promise<void>;
  onSelectSiteReports: (siteId: string) => void;
  onSelectSiteWorkers: (siteId: string) => void;
}

export function SitesSection({
  orgId,
  orgName,
  planTier,
  role,
  sites,
  lang,
  showToast,
  onRefresh,
  onSelectSiteReports,
  onSelectSiteWorkers,
}: SitesSectionProps) {
  const [selectedSiteId, setSelectedSiteId] = useState<string | null>(null);
  const [siteDashboard, setSiteDashboard] = useState<any | null>(null);
  const [isLoadingSiteDetail, setIsLoadingSiteDetail] = useState(false);

  const [showSiteModal, setShowSiteModal] = useState(false);
  const [editingSite, setEditingSite] = useState<OrganizationSite | null>(null);
  const [siteName, setSiteName] = useState('');
  const [siteCodeInput, setSiteCodeInput] = useState('');
  const [siteAddress, setSiteAddress] = useState('');
  const [siteDescription, setSiteDescription] = useState('');
  const [pmName, setPmName] = useState('');
  const [pmPhone, setPmPhone] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [siteStatus, setSiteStatus] = useState<'active' | 'suspended' | 'completed'>('active');
  const [isSavingSite, setIsSavingSite] = useState(false);

  const [posterSite, setPosterSite] = useState<OrganizationSite | null>(null);
  const [posterQrDataUrl, setPosterQrDataUrl] = useState<string>('');
  const [isRotatingCode, setIsRotatingCode] = useState(false);

  const openCreateModal = () => {
    setEditingSite(null);
    setSiteName('');
    setSiteCodeInput('');
    setSiteAddress('');
    setSiteDescription('');
    setPmName('');
    setPmPhone('');
    setStartDate('');
    setEndDate('');
    setSiteStatus('active');
    setShowSiteModal(true);
  };

  const openEditModal = (site: OrganizationSite) => {
    setEditingSite(site);
    setSiteName(site.name);
    setSiteCodeInput(site.site_code);
    setSiteAddress(site.address || '');
    setSiteDescription(site.description || '');
    setPmName(site.project_manager_name || '');
    setPmPhone(site.project_manager_phone || '');
    setStartDate(site.start_date || '');
    setEndDate(site.expected_end_date || '');
    setSiteStatus(site.status);
    setShowSiteModal(true);
  };

  const handleSaveSite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteName.trim() || isSavingSite) return;
    setIsSavingSite(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const url = editingSite
        ? `/api/org/${orgId}/sites/${editingSite.id}`
        : `/api/org/${orgId}/sites`;
      const res = await fetch(url, {
        method: editingSite ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          name: siteName.trim(),
          ...(editingSite ? {} : { site_code: siteCodeInput.trim() || undefined }),
          address: siteAddress.trim() || null,
          description: siteDescription.trim() || null,
          project_manager_name: pmName.trim() || null,
          project_manager_phone: pmPhone.trim() || null,
          start_date: startDate || null,
          expected_end_date: endDate || null,
          ...(editingSite ? { status: siteStatus } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to save site', 'error');
        return;
      }
      showToast(
        editingSite
          ? lang === 'bm' ? 'Tapak berjaya dikemas kini' : 'Site updated successfully'
          : lang === 'bm' ? 'Tapak baharu berjaya dicipta' : 'Site created successfully',
        'success'
      );
      setShowSiteModal(false);
      await onRefresh();
      if (selectedSiteId && data.site?.id === selectedSiteId) {
        await loadSiteDashboard(selectedSiteId);
      }
    } catch {
      showToast('Network error saving site', 'error');
    } finally {
      setIsSavingSite(false);
    }
  };

  const loadSiteDashboard = async (siteId: string) => {
    setSelectedSiteId(siteId);
    setIsLoadingSiteDetail(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/org/${orgId}/sites/${siteId}/dashboard`, {
        headers: { ...authHeaders },
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSiteDashboard(data);
      } else {
        showToast(data.error || 'Failed to load site dashboard', 'error');
      }
    } catch {
      showToast('Network error loading site dashboard', 'error');
    } finally {
      setIsLoadingSiteDetail(false);
    }
  };

  const openPosterModal = async (site: OrganizationSite) => {
    setPosterSite(site);
    const reportUrl = `${window.location.origin}/site-report/${encodeURIComponent(site.site_code)}`;
    try {
      const url = await QRCode.toDataURL(reportUrl, {
        width: 360,
        margin: 2,
        color: { dark: '#070A12', light: '#ffffff' },
      });
      setPosterQrDataUrl(url);
    } catch {
      setPosterQrDataUrl('');
    }
  };

  const handleRotateCode = async (site: OrganizationSite) => {
    if (isRotatingCode) return;
    setIsRotatingCode(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/org/${orgId}/sites/${site.id}/rotate-code`, {
        method: 'POST',
        headers: { ...authHeaders },
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to rotate code', 'error');
        return;
      }
      setPosterSite(data.site);
      showToast(lang === 'bm' ? 'Kod akses tapak dikemas kini' : 'Site reporting code rotated', 'success');
      await onRefresh();
    } catch {
      showToast('Network error rotating code', 'error');
    } finally {
      setIsRotatingCode(false);
    }
  };

  const handlePrintPoster = () => {
    if (!posterSite || !posterQrDataUrl) return;
    const win = window.open('', '_blank');
    if (!win) {
      showToast('Pop-up blocked. Please allow pop-ups to print.', 'error');
      return;
    }
    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const urlText = `${window.location.origin}/site-report/${posterSite.site_code}`;
    win.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>JAGA Site Safety Poster - ${esc(posterSite.site_code)}</title>
          <style>
            @page { size: A4 portrait; margin: 14mm; }
            body { font-family: Arial, sans-serif; margin: 0; color: #0f172a; display: flex; justify-content: center; }
            .poster { width: 100%; max-width: 680px; border: 4px solid #dc2626; border-radius: 18px; overflow: hidden; }
            .banner { background: #dc2626; color: #fff; padding: 20px 24px; text-align: center; }
            .banner h1 { margin: 0; font-size: 28px; letter-spacing: 0.04em; }
            .banner p { margin: 6px 0 0; font-size: 14px; font-weight: bold; opacity: 0.95; }
            .body { padding: 28px 24px; text-align: center; }
            .org { font-size: 14px; font-weight: 700; text-transform: uppercase; color: #475569; letter-spacing: 0.08em; }
            .site-name { font-size: 26px; font-weight: 900; margin: 6px 0 4px; }
            .site-code { font-family: monospace; font-size: 14px; color: #64748b; margin-bottom: 18px; }
            .qr-box { display: inline-block; padding: 14px; border: 2px solid #cbd5e1; border-radius: 14px; background: #fff; }
            .qr-box img { width: 250px; height: 250px; display: block; }
            .code-box { margin: 20px auto 0; max-width: 340px; background: #fef3c7; border: 2px dashed #d97706; border-radius: 12px; padding: 12px 16px; }
            .code-label { font-size: 11px; font-weight: 700; text-transform: uppercase; color: #92400e; }
            .code-val { font-family: monospace; font-size: 28px; font-weight: 900; letter-spacing: 0.16em; color: #0f172a; margin-top: 4px; }
            .steps { text-align: left; margin-top: 22px; background: #f8fafc; border-radius: 12px; padding: 16px 20px; font-size: 13px; line-height: 1.6; }
            .footer { padding: 12px 24px; background: #0f172a; color: #cbd5e1; font-size: 11px; display: flex; justify-content: space-between; }
          </style>
        </head>
        <body>
          <div class="poster">
            <div class="banner">
              <h1>LAPOR BAHAYA &amp; INSIDEN / REPORT HAZARD &amp; INCIDENT</h1>
              <p>IMBAS QR UNTUK HANTAR LAPORAN KESELAMATAN TAPAK DALAM 20 SAAT</p>
            </div>
            <div class="body">
              <div class="org">${esc(orgName)}</div>
              <div class="site-name">${esc(posterSite.name)}</div>
              <div class="site-code">Site Code: ${esc(posterSite.site_code)}${posterSite.address ? ' · ' + esc(posterSite.address) : ''}</div>
              <div class="qr-box"><img src="${posterQrDataUrl}" alt="Site Safety QR" /></div>
              <div class="code-box">
                <div class="code-label">Kod Akses Tapak / Site Access Code</div>
                <div class="code-val">${esc(posterSite.report_access_code)}</div>
              </div>
              <div class="steps">
                <strong>Cara Melapor / How to Report:</strong>
                <ol style="margin:6px 0 0;padding-left:18px;">
                  <li>Imbas kod QR menggunakan kamera telefon / Scan QR code with phone camera.</li>
                  <li>Masukkan Kod Akses Tapak di atas / Enter the Site Access Code above.</li>
                  <li>Pilih kategori (Kemalangan, Near Miss, Bahaya), ambil gambar &amp; hantar.</li>
                  <li>Untuk kecemasan nyawa, dail <strong>999</strong> serta-merta / For life-threatening emergencies, call <strong>999</strong>.</li>
                </ol>
              </div>
            </div>
            <div class="footer">
              <span>JAGA Workforce Safety</span>
              <span>${esc(urlText)}</span>
            </div>
          </div>
          <script>window.onload = () => { window.print(); };</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  if (selectedSiteId && siteDashboard) {
    const s = siteDashboard.site as OrganizationSite;
    const m = siteDashboard.metrics;
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedSiteId(null);
              setSiteDashboard(null);
            }}
            className="liquid-glass hover:bg-white/10 text-white/80 font-bold text-xs px-3.5 py-2 rounded-xl border border-white/15 flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>{lang === 'bm' ? 'Semua Tapak' : 'All Sites'}</span>
          </button>

          <div className="flex items-center gap-2">
            {planTier === 'workforce_safety_pro' && (
              <button
                type="button"
                onClick={() => openPosterModal(s)}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <QrCode size={14} />
                <span>{lang === 'bm' ? 'Poster QR Tapak' : 'Site Safety QR Poster'}</span>
              </button>
            )}
            {canManageSites(role) && (
              <button
                type="button"
                onClick={() => openEditModal(s)}
                className="liquid-glass hover:bg-white/10 text-white font-bold text-xs px-3.5 py-2 rounded-xl border border-white/15 flex items-center gap-1.5 cursor-pointer"
              >
                <Pencil size={13} />
                <span>{lang === 'bm' ? 'Edit Tapak' : 'Edit Site'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="liquid-glass rounded-3xl border border-white/15 p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-white/10 text-white/80">
                  {s.site_code}
                </span>
                <span
                  className={`text-[10px] font-mono uppercase font-bold px-2.5 py-0.5 rounded-full ${
                    s.status === 'active'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {s.status}
                </span>
              </div>
              <h3 className="text-2xl font-display font-black text-white">{s.name}</h3>
              {s.address && <p className="text-xs text-white/60 mt-1">{s.address}</p>}
            </div>

            {s.project_manager_name && (
              <div className="text-right text-xs text-white/70">
                <p className="text-white/40 uppercase font-mono text-[10px]">
                  {lang === 'bm' ? 'Pengurus Projek' : 'Project Manager'}
                </p>
                <p className="font-bold text-white">{s.project_manager_name}</p>
                {s.project_manager_phone && <p className="font-mono text-white/60">{s.project_manager_phone}</p>}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 mt-6">
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
              <p className="text-[10px] font-mono uppercase text-white/50">{lang === 'bm' ? 'Pekerja Tapak' : 'Assigned Workers'}</p>
              <p className="text-2xl font-black text-white mt-1">{m.totalWorkers}</p>
            </div>
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
              <p className="text-[10px] font-mono uppercase text-white/50">{lang === 'bm' ? 'QR Aktif' : 'Active QR Stickers'}</p>
              <p className="text-2xl font-black text-emerald-400 mt-1">{m.activeQrStickers}</p>
            </div>
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
              <p className="text-[10px] font-mono uppercase text-white/50">{lang === 'bm' ? 'Kesediaan Kecemasan' : 'Emergency Readiness'}</p>
              <p className="text-2xl font-black text-amber-300 mt-1">{m.readinessPct}%</p>
            </div>
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
              <p className="text-[10px] font-mono uppercase text-white/50">{lang === 'bm' ? 'Menunggu Pengesahan' : 'Awaiting Review'}</p>
              <p className="text-2xl font-black text-amber-300 mt-1">{m.awaitingVerification}</p>
            </div>
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
              <p className="text-[10px] font-mono uppercase text-white/50">{lang === 'bm' ? 'Tindakan Terbuka' : 'Open Actions'}</p>
              <p className="text-2xl font-black text-white mt-1">{m.openActionsCount ?? 0}</p>
            </div>
            <div className="rounded-2xl bg-white/5 border border-red-500/25 p-4">
              <p className="text-[10px] font-mono uppercase text-red-300/80">{lang === 'bm' ? 'Lewat Tempoh' : 'Overdue Tasks'}</p>
              <p className="text-2xl font-black text-red-400 mt-1">{m.overdueActionsCount ?? 0}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 mt-5">
            <button
              type="button"
              onClick={() => onSelectSiteWorkers(s.id)}
              className="liquid-glass hover:bg-white/10 text-white font-bold text-xs px-4 py-2 rounded-xl border border-white/15 flex items-center gap-1.5 cursor-pointer"
            >
              <Users size={14} />
              <span>{lang === 'bm' ? 'Lihat Pekerja Tapak' : 'View Site Workers'}</span>
            </button>
            {planTier === 'workforce_safety_pro' && (
              <button
                type="button"
                onClick={() => onSelectSiteReports(s.id)}
                className="liquid-glass hover:bg-white/10 text-amber-300 font-bold text-xs px-4 py-2 rounded-xl border border-amber-500/25 flex items-center gap-1.5 cursor-pointer"
              >
                <AlertTriangle size={14} />
                <span>{lang === 'bm' ? 'Lihat Laporan Tapak' : 'View Site Reports'}</span>
              </button>
            )}
          </div>
        </div>

        {isLoadingSiteDetail && (
          <p className="text-xs text-white/50">{lang === 'bm' ? 'Menyegar semula...' : 'Refreshing...'}</p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-display font-black text-white">
            {lang === 'bm' ? 'Pengurusan Tapak Kerja' : 'Site Management'}
          </h3>
          <p className="text-xs text-white/50">
            {lang === 'bm'
              ? 'Urus tapak projek, kesediaan QR pekerja, dan poster pelaporan tapak.'
              : 'Manage active project sites, worker QR readiness, and site safety reporting posters.'}
          </p>
        </div>

        {canManageSites(role) && (
          <button
            type="button"
            onClick={openCreateModal}
            className="bg-red-600 hover:bg-red-500 text-white font-bold text-xs px-4 py-2.5 rounded-2xl shadow-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Plus size={15} />
            <span>{lang === 'bm' ? 'Tambah Tapak Baharu' : 'Add Site'}</span>
          </button>
        )}
      </div>

      {sites.length === 0 ? (
        <div className="liquid-glass rounded-3xl border border-white/10 p-10 text-center space-y-3">
          <MapPin size={32} className="mx-auto text-white/30" />
          <p className="text-sm font-bold text-white">
            {lang === 'bm' ? 'Belum ada tapak didaftarkan' : 'No sites configured yet'}
          </p>
          <p className="text-xs text-white/50 max-w-md mx-auto">
            {lang === 'bm'
              ? 'Cipta tapak projek pertama anda untuk menugaskan pekerja, mencetak poster QR keselamatan, dan menjejak laporan.'
              : 'Create your first project site to assign workers, print a site safety QR poster, and track hazard reports.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sites.map((site) => (
            <div
              key={site.id}
              className="liquid-glass rounded-3xl border border-white/15 p-5 flex flex-col justify-between gap-4 hover:border-white/25 transition"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-white/10 text-white/75">
                        {site.site_code}
                      </span>
                      <span
                        className={`text-[10px] font-mono uppercase font-bold px-2 py-0.5 rounded-full ${
                          site.status === 'active'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : site.status === 'completed'
                            ? 'bg-slate-500/20 text-slate-300 border border-slate-500/30'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        {site.status}
                      </span>
                    </div>
                    <h4 className="text-base font-black text-white">{site.name}</h4>
                    {site.address && <p className="text-xs text-white/55 mt-0.5 line-clamp-1">{site.address}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 mt-4">
                  <div className="rounded-xl bg-white/5 px-3 py-2">
                    <p className="text-[10px] font-mono text-white/45">{lang === 'bm' ? 'Pekerja' : 'Workers'}</p>
                    <p className="text-sm font-black text-white">{site.worker_count ?? 0}</p>
                  </div>
                  <div className="rounded-xl bg-white/5 px-3 py-2">
                    <p className="text-[10px] font-mono text-white/45">{lang === 'bm' ? 'Kesediaan' : 'Readiness'}</p>
                    <p className="text-sm font-black text-emerald-400">{site.readiness_pct ?? 0}%</p>
                  </div>
                  <div className="rounded-xl bg-white/5 px-3 py-2">
                    <p className="text-[10px] font-mono text-white/45">{lang === 'bm' ? 'Semakan' : 'Pending'}</p>
                    <p className="text-sm font-black text-amber-300">{site.pending_reports_count ?? 0}</p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => loadSiteDashboard(site.id)}
                  className="bg-white/10 hover:bg-white/15 text-white font-bold text-xs px-3 py-2 rounded-xl transition cursor-pointer"
                >
                  {lang === 'bm' ? 'Buka Tapak' : 'Open Site'}
                </button>
                {planTier === 'workforce_safety_pro' && (
                  <button
                    type="button"
                    onClick={() => openPosterModal(site)}
                    className="liquid-glass hover:bg-white/10 text-amber-300 font-bold text-xs px-3 py-2 rounded-xl border border-amber-500/25 flex items-center gap-1.5 cursor-pointer"
                  >
                    <QrCode size={13} />
                    <span>{lang === 'bm' ? 'Poster QR' : 'QR Poster'}</span>
                  </button>
                )}
                {canManageSites(role) && (
                  <button
                    type="button"
                    onClick={() => openEditModal(site)}
                    className="liquid-glass hover:bg-white/10 text-white/75 font-bold text-xs px-3 py-2 rounded-xl border border-white/15 flex items-center gap-1 cursor-pointer ml-auto"
                  >
                    <Pencil size={12} />
                    <span>Edit</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* CREATE / EDIT SITE MODAL */}
      {showSiteModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <form
            onSubmit={handleSaveSite}
            className="liquid-glass rounded-3xl border border-white/20 w-full max-w-lg p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 size={18} className="text-red-400" />
                <h3 className="text-lg font-black text-white">
                  {editingSite
                    ? lang === 'bm' ? 'Edit Maklumat Tapak' : 'Edit Site Details'
                    : lang === 'bm' ? 'Tambah Tapak Projek Baharu' : 'Create Project Site'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSiteModal(false)}
                className="text-white/50 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                  {lang === 'bm' ? 'Nama Tapak *' : 'Site Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                  placeholder="e.g. MRT Putrajaya Package V203"
                  className="w-full rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2 text-xs text-white"
                />
              </div>

              {!editingSite && (
                <div>
                  <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                    {lang === 'bm' ? 'Kod Rujukan (Auto jika kosong)' : 'Site Code (Auto if blank)'}
                  </label>
                  <input
                    type="text"
                    value={siteCodeInput}
                    onChange={(e) => setSiteCodeInput(e.target.value.toUpperCase())}
                    placeholder="SITE-KL-01"
                    className="w-full rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2 text-xs text-white font-mono"
                  />
                </div>
              )}

              {editingSite && (
                <div>
                  <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                    {lang === 'bm' ? 'Status Tapak' : 'Site Status'}
                  </label>
                  <select
                    value={siteStatus}
                    onChange={(e) => setSiteStatus(e.target.value as any)}
                    className="w-full rounded-xl bg-slate-950 border border-white/15 px-3 py-2 text-xs text-white"
                  >
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                  {lang === 'bm' ? 'Pengurus Projek' : 'Project Manager'}
                </label>
                <input
                  type="text"
                  value={pmName}
                  onChange={(e) => setPmName(e.target.value)}
                  className="w-full rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                  {lang === 'bm' ? 'Telefon Pengurus' : 'Manager Phone'}
                </label>
                <input
                  type="text"
                  value={pmPhone}
                  onChange={(e) => setPmPhone(e.target.value)}
                  placeholder="+601..."
                  className="w-full rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                  {lang === 'bm' ? 'Alamat Tapak' : 'Site Address'}
                </label>
                <input
                  type="text"
                  value={siteAddress}
                  onChange={(e) => setSiteAddress(e.target.value)}
                  className="w-full rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                  {lang === 'bm' ? 'Tarikh Mula' : 'Start Date'}
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                  {lang === 'bm' ? 'Jangka Tamat' : 'Expected End Date'}
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                  {lang === 'bm' ? 'Penerangan' : 'Description'}
                </label>
                <textarea
                  rows={2}
                  value={siteDescription}
                  onChange={(e) => setSiteDescription(e.target.value)}
                  className="w-full rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSiteModal(false)}
                className="liquid-glass text-white/75 text-xs font-bold px-4 py-2 rounded-xl border border-white/15 cursor-pointer"
              >
                {lang === 'bm' ? 'Batal' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={isSavingSite}
                className="bg-red-600 hover:bg-red-500 text-white text-xs font-bold px-4 py-2 rounded-xl cursor-pointer disabled:opacity-50"
              >
                {isSavingSite
                  ? (lang === 'bm' ? 'Menyimpan...' : 'Saving...')
                  : (lang === 'bm' ? 'Simpan Tapak' : 'Save Site')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SITE SAFETY QR POSTER MODAL */}
      {posterSite && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="liquid-glass rounded-3xl border border-amber-500/30 w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-black text-white">
                  {lang === 'bm' ? 'Poster QR Keselamatan Tapak' : 'Site Safety QR Poster'}
                </h3>
                <p className="text-xs text-white/55">{posterSite.name} ({posterSite.site_code})</p>
              </div>
              <button type="button" onClick={() => setPosterSite(null)} className="text-white/50 hover:text-white cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="bg-white rounded-2xl p-4 flex flex-col items-center gap-3 text-slate-900">
              {posterQrDataUrl ? (
                <img src={posterQrDataUrl} alt="Site Safety QR" className="w-48 h-48" />
              ) : (
                <div className="w-48 h-48 flex items-center justify-center text-xs text-slate-500">Generating QR...</div>
              )}
              <div className="w-full bg-amber-50 border border-amber-300 rounded-xl p-2.5 text-center">
                <p className="text-[10px] font-bold uppercase text-amber-800">
                  {lang === 'bm' ? 'Kod Akses Tapak' : 'Site Access Code'}
                </p>
                <p className="text-2xl font-mono font-black tracking-widest text-slate-950">
                  {posterSite.report_access_code}
                </p>
              </div>
              <p className="text-[11px] font-mono text-slate-500 break-all text-center">
                {`${window.location.origin}/site-report/${posterSite.site_code}`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePrintPoster}
                className="flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer size={14} />
                <span>{lang === 'bm' ? 'Cetak Poster A4' : 'Print A4 Poster'}</span>
              </button>
              {canReviewSafetyReports(role) && (
                <button
                  type="button"
                  disabled={isRotatingCode}
                  onClick={() => handleRotateCode(posterSite)}
                  className="liquid-glass hover:bg-white/10 text-white font-bold text-xs py-2.5 px-3 rounded-xl border border-white/15 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={13} className={isRotatingCode ? 'animate-spin' : ''} />
                  <span>{lang === 'bm' ? 'Tukar Kod' : 'Rotate Code'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
