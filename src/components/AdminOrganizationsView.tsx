import React, { useState, useEffect } from 'react';
import { 
  Building2, 
  PlusCircle, 
  Users, 
  FileText, 
  Printer, 
  ExternalLink, 
  Copy, 
  Check, 
  ArrowRight, 
  AlertCircle, 
  DollarSign, 
  Tag, 
  Calendar, 
  RefreshCw, 
  CheckCircle2, 
  Clock, 
  HardHat, 
  Truck, 
  Briefcase,
  X
} from 'lucide-react';
import { getT, Language } from '../lib/translations';
import { Organization, Quotation, OrgCategory, QuotationStatus } from '../types';

interface AdminOrganizationsViewProps {
  organizations: Organization[];
  lang: Language;
  userId: string;
  onRefresh: () => Promise<void>;
  onNavigateToReview: (orgId: string) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function AdminOrganizationsView({
  organizations,
  lang,
  userId,
  onRefresh,
  onNavigateToReview,
  showToast
}: AdminOrganizationsViewProps) {
  const t = getT(lang);

  // Modals state
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [isCreatingOrg, setIsCreatingOrg] = useState<boolean>(false);

  // New Org Form
  const [name, setName] = useState('');
  const [category, setCategory] = useState<OrgCategory>('construction_heavy_machinery');
  const [contactPerson, setContactPerson] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [billingRate, setBillingRate] = useState<number>(3.99);
  const [stickerPrice, setStickerPrice] = useState<number>(5.00);

  // Quotation Generation Modal
  const [selectedOrgForQuotation, setSelectedOrgForQuotation] = useState<Organization | null>(null);
  const [qWorkerCount, setQWorkerCount] = useState<number>(0);
  const [qStickerPrice, setQStickerPrice] = useState<number>(5.00);
  const [qMonthlyRate, setQMonthlyRate] = useState<number>(3.99);
  const [qNotes, setQNotes] = useState<string>('');
  const [isSubmittingQuotation, setIsSubmittingQuotation] = useState<boolean>(false);

  // View Org Quotations History Modal
  const [historyOrg, setHistoryOrg] = useState<Organization | null>(null);
  const [orgQuotations, setOrgQuotations] = useState<Quotation[]>([]);
  const [isLoadingQuotations, setIsLoadingQuotations] = useState<boolean>(false);

  // Printable Quotation Modal
  const [printableQuotation, setPrintableQuotation] = useState<{ quotation: Quotation; org: Organization } | null>(null);

  // Copy status tracker
  const [copiedOrgId, setCopiedOrgId] = useState<string | null>(null);

  // Helper to copy field collect link
  const handleCopyFieldLink = (orgId: string) => {
    const url = `${window.location.origin}/field-collect/${orgId}`;
    navigator.clipboard.writeText(url);
    setCopiedOrgId(orgId);
    showToast(lang === 'bm' ? 'Pautan tapak disalin ke papan keratan!' : 'Worksite link copied to clipboard!', 'success');
    setTimeout(() => setCopiedOrgId(null), 3000);
  };

  // Create new organization handler
  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setIsCreatingOrg(true);
    try {
      const res = await fetch('/api/admin/organizations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': userId
        },
        body: JSON.stringify({
          name: name.trim(),
          category,
          contact_person: contactPerson.trim() || null,
          contact_email: contactEmail.trim() || null,
          contact_phone: contactPhone.trim() || null,
          billing_rate_per_worker: Number(billingRate),
          sticker_unit_price: Number(stickerPrice)
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        showToast(lang === 'bm' ? 'Organisasi berjaya didaftarkan!' : 'Organization registered successfully!', 'success');
        setShowCreateModal(false);
        setName('');
        setContactPerson('');
        setContactEmail('');
        setContactPhone('');
        await onRefresh();
      } else {
        showToast(data.error || 'Failed to create organization', 'error');
      }
    } catch (err) {
      console.error('Create organization error:', err);
      showToast('Network error creating organization', 'error');
    } finally {
      setIsCreatingOrg(false);
    }
  };

  // Open quotation creation modal
  const handleOpenQuotationModal = (org: Organization) => {
    setSelectedOrgForQuotation(org);
    setQWorkerCount(org.worker_count || 0);
    setQStickerPrice(Number(org.sticker_unit_price) || 5.00);
    setQMonthlyRate(Number(org.billing_rate_per_worker) || 3.99);
    setQNotes('');
  };

  // Calculated quotation values
  const totalStickerCost = Number((qWorkerCount * qStickerPrice).toFixed(2));
  const totalMonthlyCost = Number((qWorkerCount * qMonthlyRate).toFixed(2));
  const grandTotal = Number((totalStickerCost + totalMonthlyCost).toFixed(2));

  // Submit new quotation
  const handleCreateQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrgForQuotation) return;

    setIsSubmittingQuotation(true);
    try {
      const res = await fetch(`/api/admin/organizations/${selectedOrgForQuotation.id}/quotations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': userId
        },
        body: JSON.stringify({
          worker_count: Number(qWorkerCount),
          sticker_cost: totalStickerCost,
          monthly_service_cost: totalMonthlyCost,
          total_amount: grandTotal,
          notes: qNotes.trim() || null
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        showToast(lang === 'bm' ? 'Sebut harga berjaya dijana!' : 'Quotation generated successfully!', 'success');
        const createdQuotation = data.quotation;
        setSelectedOrgForQuotation(null);
        // Automatically open printable summary
        setPrintableQuotation({ quotation: createdQuotation, org: selectedOrgForQuotation });
      } else {
        showToast(data.error || 'Failed to generate quotation', 'error');
      }
    } catch (err) {
      console.error('Create quotation error:', err);
      showToast('Network error creating quotation', 'error');
    } finally {
      setIsSubmittingQuotation(false);
    }
  };

  // Load quotation history for an org
  const handleOpenHistoryModal = async (org: Organization) => {
    setHistoryOrg(org);
    setIsLoadingQuotations(true);
    try {
      const res = await fetch(`/api/admin/organizations/${org.id}/quotations`, {
        headers: { 'x-user-id': userId },
        cache: 'no-store'
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setOrgQuotations(data.quotations || []);
      }
    } catch (err) {
      console.error('Load quotations error:', err);
    } finally {
      setIsLoadingQuotations(false);
    }
  };

  // Update quotation status
  const handleUpdateStatus = async (quotationId: string, newStatus: QuotationStatus) => {
    try {
      const res = await fetch(`/api/admin/quotations/${quotationId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': userId
        },
        body: JSON.stringify({ status: newStatus })
      });
      if (res.ok) {
        setOrgQuotations(prev => prev.map(q => q.id === quotationId ? { ...q, status: newStatus } : q));
        showToast(lang === 'bm' ? 'Status sebut harga dikemas kini.' : 'Quotation status updated.', 'success');
      }
    } catch (err) {
      console.error('Failed to update quotation status:', err);
    }
  };

  const getCategoryBadge = (cat: OrgCategory) => {
    if (cat === 'construction_heavy_machinery') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
          <HardHat size={12} />
          <span>{lang === 'bm' ? 'Pembinaan & Jentera Berat' : 'Construction & Heavy Machinery'}</span>
        </span>
      );
    }
    if (cat === 'fleet_gig_logistics') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-mono font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
          <Truck size={12} />
          <span>{lang === 'bm' ? 'Armada & Logistik Gig' : 'Fleet & Gig Logistics'}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-mono font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30">
        <Briefcase size={12} />
        <span>{lang === 'bm' ? 'Lain-lain / Korporat' : 'Other / Corporate'}</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
            <Building2 size={24} className="text-amber-400" />
            <span>{t.b2bTitle}</span>
          </h2>
          <p className="text-xs text-white/60 pt-0.5">
            {t.b2bSubtitle}
          </p>
        </div>

        <button
          onClick={() => setShowCreateModal(true)}
          className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs px-5 py-2.5 rounded-2xl shadow-lg transition flex items-center gap-2 shrink-0"
        >
          <PlusCircle size={16} />
          <span>{lang === 'bm' ? 'Daftar Organisasi Baharu' : 'Register Organization'}</span>
        </button>
      </div>

      {/* Organizations Grid */}
      {organizations.length === 0 ? (
        <div className="liquid-glass rounded-3xl p-12 text-center space-y-4 border border-white/10">
          <Building2 size={40} className="text-white/30 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-base font-bold text-white">
              {lang === 'bm' ? 'Tiada Organisasi Didaftarkan' : 'No Organizations Registered'}
            </h3>
            <p className="text-xs text-white/60 max-w-md mx-auto">
              {lang === 'bm'
                ? 'Daftarkan organisasi pelanggan pertama anda untuk mula mengumpul data pekerja di tapak kerja.'
                : 'Register your first client organization to start worksite worker collections.'}
            </p>
          </div>
          <button
            onClick={() => setShowCreateModal(true)}
            className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs px-5 py-2.5 rounded-2xl shadow-lg transition inline-flex items-center gap-2"
          >
            <PlusCircle size={16} />
            <span>{lang === 'bm' ? 'Daftar Sekarang' : 'Register Now'}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {organizations.map(org => {
            const workerCount = org.worker_count || 0;
            const pendingReviews = (org as any).pending_review_count || 0;

            return (
              <div 
                key={org.id}
                className="liquid-glass-strong rounded-3xl p-6 border border-white/15 space-y-5 shadow-2xl flex flex-col justify-between"
              >
                <div className="space-y-4">
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-lg font-black text-white tracking-tight">{org.name}</h3>
                        {getCategoryBadge(org.category)}
                      </div>
                      <p className="text-xs text-white/50 font-mono">
                        ID: {org.id.slice(0, 8)}... | {lang === 'bm' ? 'Kadar' : 'Rate'}: RM{Number(org.billing_rate_per_worker).toFixed(2)}/bln/pekerja | Pelekat: RM{Number(org.sticker_unit_price).toFixed(2)}
                      </p>
                    </div>

                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase shrink-0 ${
                      org.status === 'active' 
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        : 'bg-red-500/20 text-red-400 border border-red-500/30'
                    }`}>
                      {org.status}
                    </span>
                  </div>

                  {/* Worker & Collection Metrics */}
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 space-y-1">
                      <span className="text-[10px] font-mono text-white/50 uppercase block">
                        {t.activeWorkerCount}
                      </span>
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-2xl font-black text-white">{workerCount}</span>
                        <span className="text-[10px] text-emerald-400 font-semibold">{lang === 'bm' ? 'aktif' : 'active'}</span>
                      </div>
                    </div>

                    <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 space-y-1">
                      <span className="text-[10px] font-mono text-amber-400 uppercase block">
                        {lang === 'bm' ? 'Menunggu Semakan' : 'Pending Reviews'}
                      </span>
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-2xl font-black text-amber-400">{pendingReviews}</span>
                        <span className="text-[10px] text-white/50">{lang === 'bm' ? 'pekerja' : 'workers'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Contact Info */}
                  {(org.contact_person || org.contact_email || org.contact_phone) && (
                    <div className="text-xs text-white/70 space-y-0.5 pt-1">
                      {org.contact_person && (
                        <p><span className="text-white/40">{lang === 'bm' ? 'Wakil' : 'Contact'}:</span> {org.contact_person}</p>
                      )}
                      {org.contact_phone && (
                        <p><span className="text-white/40">{lang === 'bm' ? 'Tel' : 'Phone'}:</span> {org.contact_phone}</p>
                      )}
                    </div>
                  )}

                  {/* Field Collection Link Copy Box */}
                  <div className="bg-slate-950/70 border border-white/10 rounded-2xl p-3 flex items-center justify-between gap-3">
                    <div className="truncate text-left">
                      <span className="text-[10px] font-mono text-white/40 uppercase block">
                        {lang === 'bm' ? 'Pautan Petugas Lapangan' : 'Worksite Collector URL'}
                      </span>
                      <span className="text-xs font-mono text-white/90 truncate block">
                        /field-collect/{org.id.slice(0, 10)}...
                      </span>
                    </div>

                    <button
                      onClick={() => handleCopyFieldLink(org.id)}
                      className="liquid-glass hover:bg-white/10 px-3 py-1.5 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 transition shrink-0 border border-white/10"
                    >
                      {copiedOrgId === org.id ? (
                        <>
                          <Check size={14} className="text-emerald-400" />
                          <span className="text-emerald-400">{lang === 'bm' ? 'Disalin' : 'Copied'}</span>
                        </>
                      ) : (
                        <>
                          <Copy size={14} />
                          <span>{lang === 'bm' ? 'Salin Pautan' : 'Copy Link'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Bottom Actions */}
                <div className="pt-4 border-t border-white/10 flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={() => onNavigateToReview(org.id)}
                    className="flex-1 min-w-[130px] bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs py-2.5 px-4 rounded-xl shadow transition flex items-center justify-center gap-1.5"
                  >
                    <Users size={14} />
                    <span>{t.reviewQueueTitle}</span>
                    {pendingReviews > 0 && (
                      <span className="bg-slate-950 text-amber-400 text-[10px] px-1.5 py-0.2 rounded-full ml-1">
                        {pendingReviews}
                      </span>
                    )}
                  </button>

                  <button
                    onClick={() => handleOpenQuotationModal(org)}
                    className="liquid-glass hover:bg-white/10 text-white font-bold text-xs py-2.5 px-3.5 rounded-xl transition flex items-center gap-1.5 border border-white/10"
                  >
                    <DollarSign size={14} className="text-emerald-400" />
                    <span>{t.generateQuotationBtn}</span>
                  </button>

                  <button
                    onClick={() => handleOpenHistoryModal(org)}
                    className="liquid-glass hover:bg-white/10 text-white/80 hover:text-white text-xs py-2.5 px-3 rounded-xl transition border border-white/10"
                    title={lang === 'bm' ? 'Lihat Rekod Sebut Harga' : 'View Quotation Records'}
                  >
                    <FileText size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* CREATE NEW ORGANIZATION MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="max-w-lg w-full liquid-glass-strong rounded-3xl p-6 sm:p-8 border border-white/20 shadow-2xl space-y-6">
            <div className="flex justify-between items-center border-b border-white/10 pb-4">
              <h3 className="text-lg font-black text-white flex items-center gap-2">
                <Building2 size={20} className="text-amber-400" />
                <span>{lang === 'bm' ? 'Daftar Organisasi Baharu' : 'Register New Organization'}</span>
              </h3>
              <button 
                onClick={() => setShowCreateModal(false)}
                className="text-white/50 hover:text-white transition"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateOrg} className="space-y-4 text-left">
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono text-white/70 uppercase">
                  {lang === 'bm' ? 'Nama Organisasi / Syarikat' : 'Organization Name'} *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="cth. Gamuda Berhad / Lalamove Fleet"
                  className="w-full bg-slate-900 border border-white/20 rounded-2xl py-3 px-4 text-sm text-white focus:outline-none focus:border-amber-400 transition"
                  required
                  autoFocus
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-mono text-white/70 uppercase">
                  {lang === 'bm' ? 'Kategori Industri' : 'Industry Category'} *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as OrgCategory)}
                  className="w-full bg-slate-900 border border-white/20 rounded-2xl py-3 px-4 text-sm text-white focus:outline-none focus:border-amber-400 transition"
                >
                  <option value="construction_heavy_machinery">
                    {lang === 'bm' ? 'Pembinaan & Jentera Berat (Construction)' : 'Construction & Heavy Machinery'}
                  </option>
                  <option value="fleet_gig_logistics">
                    {lang === 'bm' ? 'Armada & Logistik Gig (Fleet / Logistics)' : 'Fleet & Gig Logistics'}
                  </option>
                  <option value="other">
                    {lang === 'bm' ? 'Lain-lain / Korporat (Other / Corporate)' : 'Other / Corporate'}
                  </option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-white/70 uppercase">
                    {lang === 'bm' ? 'Nama Pegawai Dihubungi' : 'Contact Person'}
                  </label>
                  <input
                    type="text"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    placeholder="cth. En. Razak"
                    className="w-full bg-slate-900 border border-white/20 rounded-2xl py-2.5 px-4 text-sm text-white focus:outline-none focus:border-amber-400 transition"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-white/70 uppercase">
                    {lang === 'bm' ? 'No. Telefon' : 'Contact Phone'}
                  </label>
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="012-3456789"
                    className="w-full bg-slate-900 border border-white/20 rounded-2xl py-2.5 px-4 text-sm text-white focus:outline-none focus:border-amber-400 transition"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-mono text-white/70 uppercase">
                  {lang === 'bm' ? 'Emel Pegawai / Bil' : 'Contact Email'}
                </label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="admin@company.com"
                  className="w-full bg-slate-900 border border-white/20 rounded-2xl py-2.5 px-4 text-sm text-white focus:outline-none focus:border-amber-400 transition"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-white/70 uppercase">
                    {lang === 'bm' ? 'Kadar Servis / Pekerja (RM)' : 'Monthly Rate / Worker (RM)'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={billingRate}
                    onChange={(e) => setBillingRate(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-900 border border-white/20 rounded-2xl py-2.5 px-4 text-sm text-white focus:outline-none focus:border-amber-400 transition font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-white/70 uppercase">
                    {lang === 'bm' ? 'Harga Unit Pelekat (RM)' : 'Sticker Unit Price (RM)'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={stickerPrice}
                    onChange={(e) => setStickerPrice(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-900 border border-white/20 rounded-2xl py-2.5 px-4 text-sm text-white focus:outline-none focus:border-amber-400 transition font-mono"
                  />
                </div>
              </div>

              <div className="pt-4 flex justify-end gap-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-5 py-2.5 rounded-2xl text-xs font-bold text-white/70 hover:text-white transition"
                >
                  {lang === 'bm' ? 'Batal' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isCreatingOrg}
                  className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs px-6 py-2.5 rounded-2xl shadow-lg transition flex items-center gap-2"
                >
                  {isCreatingOrg ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>{lang === 'bm' ? 'Mendaftar...' : 'Registering...'}</span>
                    </>
                  ) : (
                    <span>{lang === 'bm' ? 'Daftar Organisasi' : 'Register Org'}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* GENERATE QUOTATION MODAL */}
      {selectedOrgForQuotation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="max-w-lg w-full liquid-glass-strong rounded-3xl p-6 sm:p-8 border border-white/20 shadow-2xl space-y-6">
            <div className="flex justify-between items-center border-b border-white/10 pb-4">
              <div>
                <h3 className="text-lg font-black text-white flex items-center gap-2">
                  <DollarSign size={20} className="text-emerald-400" />
                  <span>{t.generateQuotationBtn}</span>
                </h3>
                <p className="text-xs text-amber-400 font-bold">{selectedOrgForQuotation.name}</p>
              </div>
              <button 
                onClick={() => setSelectedOrgForQuotation(null)}
                className="text-white/50 hover:text-white transition"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateQuotation} className="space-y-4 text-left">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono text-white/70 uppercase">
                    {t.activeWorkerCount}
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={qWorkerCount}
                    onChange={(e) => setQWorkerCount(parseInt(e.target.value, 10) || 0)}
                    className="w-full bg-slate-900 border border-white/20 rounded-2xl py-2.5 px-3 text-sm text-white font-mono font-bold focus:outline-none focus:border-emerald-400"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono text-white/70 uppercase">
                    {lang === 'bm' ? 'Kos/Pelekat (RM)' : 'Price/Sticker (RM)'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={qStickerPrice}
                    onChange={(e) => setQStickerPrice(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-900 border border-white/20 rounded-2xl py-2.5 px-3 text-sm text-white font-mono focus:outline-none focus:border-emerald-400"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono text-white/70 uppercase">
                    {lang === 'bm' ? 'Kadar/Pekerja (RM)' : 'Monthly/Worker (RM)'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={qMonthlyRate}
                    onChange={(e) => setQMonthlyRate(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-900 border border-white/20 rounded-2xl py-2.5 px-3 text-sm text-white font-mono focus:outline-none focus:border-emerald-400"
                    required
                  />
                </div>
              </div>

              {/* Automatic Calculation Display */}
              <div className="bg-slate-950/80 border border-emerald-500/30 rounded-2xl p-4 space-y-2.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-white/60">{t.stickerCostLabel} ({qWorkerCount} × RM{qStickerPrice.toFixed(2)}):</span>
                  <span className="font-mono font-bold text-white">RM {totalStickerCost.toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-white/60">{t.monthlyServiceCostLabel} ({qWorkerCount} × RM{qMonthlyRate.toFixed(2)}):</span>
                  <span className="font-mono font-bold text-white">RM {totalMonthlyCost.toFixed(2)}</span>
                </div>
                <div className="pt-2 border-t border-white/10 flex justify-between items-center text-sm font-black">
                  <span className="text-emerald-400 uppercase tracking-wide">{t.quotationTotalLabel}:</span>
                  <span className="text-xl font-mono text-emerald-400">RM {grandTotal.toFixed(2)}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-mono text-white/70 uppercase">
                  {lang === 'bm' ? 'Nota Tambahan (Pilihan)' : 'Notes / Remarks (Optional)'}
                </label>
                <textarea
                  value={qNotes}
                  onChange={(e) => setQNotes(e.target.value)}
                  placeholder="cth. Pakej Fasa 1 bagi 50 orang pemandu lori."
                  rows={2}
                  className="w-full bg-slate-900 border border-white/20 rounded-2xl py-2.5 px-4 text-xs text-white placeholder-white/30 focus:outline-none focus:border-emerald-400"
                />
              </div>

              <div className="pt-4 flex justify-end gap-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setSelectedOrgForQuotation(null)}
                  className="px-5 py-2.5 rounded-2xl text-xs font-bold text-white/70 hover:text-white transition"
                >
                  {lang === 'bm' ? 'Batal' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingQuotation || qWorkerCount <= 0}
                  className="bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-slate-950 font-black text-xs px-6 py-2.5 rounded-2xl shadow-lg transition flex items-center gap-2"
                >
                  {isSubmittingQuotation ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>{lang === 'bm' ? 'Menjana...' : 'Generating...'}</span>
                    </>
                  ) : (
                    <span>{lang === 'bm' ? 'Sahkan & Jana Sebut Harga' : 'Confirm & Generate'}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QUOTATIONS HISTORY MODAL */}
      {historyOrg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="max-w-3xl w-full liquid-glass-strong rounded-3xl p-6 sm:p-8 border border-white/20 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-white/10 pb-4">
              <div>
                <h3 className="text-lg font-black text-white flex items-center gap-2">
                  <FileText size={20} className="text-amber-400" />
                  <span>{t.quotationsTitle}</span>
                </h3>
                <p className="text-xs text-white/60">{historyOrg.name}</p>
              </div>
              <button 
                onClick={() => setHistoryOrg(null)}
                className="text-white/50 hover:text-white transition"
              >
                <X size={20} />
              </button>
            </div>

            {isLoadingQuotations ? (
              <div className="py-12 text-center">
                <RefreshCw size={24} className="animate-spin text-amber-400 mx-auto" />
              </div>
            ) : orgQuotations.length === 0 ? (
              <div className="py-12 text-center text-white/50 space-y-2">
                <FileText size={32} className="mx-auto text-white/20" />
                <p className="text-xs">{lang === 'bm' ? 'Tiada rekod sebut harga untuk organisasi ini.' : 'No quotation records found for this organization.'}</p>
              </div>
            ) : (
              <div className="space-y-4">
                {orgQuotations.map(q => (
                  <div 
                    key={q.id}
                    className="bg-white/5 border border-white/10 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-white">#{q.id.slice(0, 8)}</span>
                        <span className="text-[10px] text-white/40">
                          {new Date(q.created_at).toLocaleDateString(lang === 'bm' ? 'ms-MY' : 'en-US')}
                        </span>
                      </div>
                      <p className="text-xs text-white/70">
                        {q.worker_count} {lang === 'bm' ? 'pekerja' : 'workers'} | Pelekat: RM{Number(q.sticker_cost).toFixed(2)} | Servis Bulanan: RM{Number(q.monthly_service_cost).toFixed(2)}
                      </p>
                      {q.notes && (
                        <p className="text-[11px] text-amber-300/80 italic">"{q.notes}"</p>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <span className="text-[10px] font-mono text-white/40 uppercase block">Jumlah</span>
                        <span className="text-base font-black font-mono text-emerald-400">
                          RM {Number(q.total_amount).toFixed(2)}
                        </span>
                      </div>

                      <select
                        value={q.status}
                        onChange={(e) => handleUpdateStatus(q.id, e.target.value as QuotationStatus)}
                        className="bg-slate-900 border border-white/20 rounded-xl px-2.5 py-1.5 text-xs text-white font-bold focus:outline-none focus:border-amber-400 uppercase"
                      >
                        <option value="pending">Pending</option>
                        <option value="sent">Sent</option>
                        <option value="paid">Paid</option>
                        <option value="overdue">Overdue</option>
                        <option value="cancelled">Cancelled</option>
                      </select>

                      <button
                        onClick={() => setPrintableQuotation({ quotation: q, org: historyOrg })}
                        className="liquid-glass hover:bg-white/10 p-2 rounded-xl text-white transition border border-white/10"
                        title={t.printQuotationBtn}
                      >
                        <Printer size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PRINTABLE / DOWNLOADABLE QUOTATION SUMMARY VIEW */}
      {printableQuotation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
          <div className="max-w-2xl w-full bg-white text-slate-900 rounded-3xl p-8 sm:p-10 shadow-2xl space-y-6 max-h-[95vh] overflow-y-auto print:p-0 print:shadow-none">
            {/* Action Bar for modal */}
            <div className="flex justify-between items-center border-b border-slate-200 pb-4 print:hidden">
              <span className="text-xs font-mono font-bold text-slate-500 uppercase tracking-widest">
                Pratonton Sebut Harga Rasmi
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="bg-[#070A12] hover:bg-slate-800 text-white font-bold text-xs px-4 py-2 rounded-xl flex items-center gap-1.5 transition shadow"
                >
                  <Printer size={14} />
                  <span>{t.printQuotationBtn}</span>
                </button>
                <button
                  onClick={() => setPrintableQuotation(null)}
                  className="text-slate-400 hover:text-slate-700 transition"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Official Printable Sheet Header */}
            <div className="flex justify-between items-start border-b-2 border-slate-900 pb-6">
              <div>
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[#FF2A2A] flex items-center justify-center text-white font-black text-sm">
                    J
                  </div>
                  <h1 className="text-2xl font-black tracking-tight text-slate-950 font-display">JAGA.MY</h1>
                </div>
                <p className="text-xs text-slate-500 pt-1">
                  Sistem Respons Kecemasan Pintar & Keselamatan Pekerja Tapak
                </p>
                <p className="text-xs text-slate-500 font-mono">b2b@jaga.my | Kuala Lumpur, Malaysia</p>
              </div>

              <div className="text-right">
                <span className="text-xs font-mono font-bold text-slate-400 uppercase tracking-widest block">
                  SEBUT HARGA / QUOTATION
                </span>
                <span className="text-sm font-mono font-bold text-slate-900 block">
                  #Q-{printableQuotation.quotation.id.slice(0, 8).toUpperCase()}
                </span>
                <span className="text-xs text-slate-500 block pt-0.5">
                  Tarikh: {new Date(printableQuotation.quotation.created_at).toLocaleDateString('ms-MY')}
                </span>
                <span className="inline-block mt-2 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase bg-slate-100 text-slate-700 border border-slate-300">
                  Status: {printableQuotation.quotation.status}
                </span>
              </div>
            </div>

            {/* Client Info */}
            <div className="bg-slate-50 rounded-2xl p-5 border border-slate-200">
              <span className="text-[10px] font-mono font-bold text-slate-400 uppercase block mb-1">
                Disediakan Untuk:
              </span>
              <h3 className="text-base font-black text-slate-900">{printableQuotation.org.name}</h3>
              {printableQuotation.org.contact_person && (
                <p className="text-xs text-slate-600 pt-0.5">Pegawai: {printableQuotation.org.contact_person}</p>
              )}
              {printableQuotation.org.contact_email && (
                <p className="text-xs text-slate-600 font-mono">Emel: {printableQuotation.org.contact_email}</p>
              )}
            </div>

            {/* Breakdown Table */}
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 border-b border-slate-300 text-slate-600 font-mono uppercase text-[10px]">
                <tr>
                  <th className="py-3 px-4">Perkara</th>
                  <th className="py-3 px-4 text-center">Kuantiti (Pekerja)</th>
                  <th className="py-3 px-4 text-right">Kadar Seunit</th>
                  <th className="py-3 px-4 text-right">Jumlah (RM)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                <tr>
                  <td className="py-3 px-4 font-bold">
                    Pelekat Pintar QR Kecemasan Jaga (Kalis Air / Cuaca)
                  </td>
                  <td className="py-3 px-4 text-center font-mono">{printableQuotation.quotation.worker_count}</td>
                  <td className="py-3 px-4 text-right font-mono">RM {printableQuotation.org.sticker_unit_price}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold">
                    {Number(printableQuotation.quotation.sticker_cost).toFixed(2)}
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-bold">
                    Langganan Perkhidmatan Hos & Respons Kecemasan 24/7 (Bulanan)
                  </td>
                  <td className="py-3 px-4 text-center font-mono">{printableQuotation.quotation.worker_count}</td>
                  <td className="py-3 px-4 text-right font-mono">RM {printableQuotation.org.billing_rate_per_worker}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold">
                    {Number(printableQuotation.quotation.monthly_service_cost).toFixed(2)}
                  </td>
                </tr>
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-900 bg-slate-50">
                  <td colSpan={3} className="py-4 px-4 font-black uppercase text-right text-slate-900">
                    Jumlah Keseluruhan (RM):
                  </td>
                  <td className="py-4 px-4 text-right font-mono text-lg font-black text-[#FF2A2A]">
                    RM {Number(printableQuotation.quotation.total_amount).toFixed(2)}
                  </td>
                </tr>
              </tfoot>
            </table>

            {printableQuotation.quotation.notes && (
              <div className="text-xs text-slate-600 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-700 block mb-0.5">Catatan Tambahan:</span>
                <p>{printableQuotation.quotation.notes}</p>
              </div>
            )}

            {/* Payment & Bank Transfer Details */}
            <div className="bg-slate-100 p-5 rounded-2xl text-xs space-y-1 text-slate-700">
              <span className="font-bold text-slate-900 uppercase block font-mono">
                Maklumat Pembayaran (Pindahan Bank Langsung / IBG):
              </span>
              <p>Nama Akaun: <strong className="text-slate-900">JAGA DIGITAL ENTERPRISE</strong></p>
              <p>Bank: <strong className="text-slate-900">Maybank Berhad</strong> | No. Akaun: <strong className="font-mono text-slate-900">5140 1234 5678</strong></p>
              <p className="text-[11px] text-slate-500 pt-1">
                Sila lampirkan rujukan sebut harga semasa menghantar resit pindahan bank kepada b2b@jaga.my.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
