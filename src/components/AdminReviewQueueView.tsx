import React, { useState, useEffect } from 'react';
import { 
  Users, 
  CheckCircle2, 
  XCircle, 
  Edit3, 
  ArrowRight, 
  RefreshCw, 
  ShieldCheck, 
  AlertTriangle, 
  Clock, 
  ExternalLink, 
  UserCheck, 
  Building2, 
  PhoneCall, 
  HardHat, 
  Truck, 
  Tag, 
  Check, 
  X,
  QrCode,
  Download,
  Printer
} from 'lucide-react';
import QRCode from 'qrcode';
import { getT, Language } from '../lib/translations';
import { FieldCollectionRecord, Organization, ReviewStatus } from '../types';
import { db } from '../lib/db';
import { StickerQrModal, StickerQrData } from './StickerQrModal';

interface AdminReviewQueueViewProps {
  organizationId: string;
  lang: Language;
  userId: string;
  onBackToOrgs: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function AdminReviewQueueView({
  organizationId,
  lang,
  userId,
  onBackToOrgs,
  showToast
}: AdminReviewQueueViewProps) {
  const t = getT(lang);

  const [org, setOrg] = useState<Organization | null>(null);
  const [records, setRecords] = useState<FieldCollectionRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');

  // Inline edit state for records: { [recordId]: Partial<FieldCollectionRecord> }
  const [editStates, setEditStates] = useState<{ [id: string]: Partial<FieldCollectionRecord> }>({});

  // Reject modal state
  const [rejectingRecord, setRejectingRecord] = useState<FieldCollectionRecord | null>(null);
  const [rejectionReason, setRejectionReason] = useState<string>('');
  const [isProcessingAction, setIsProcessingAction] = useState<boolean>(false);

  // Success approval modal
  const [approvalResult, setApprovalResult] = useState<{
    profileId: string;
    pin: string;
    stickerUrl: string;
    workerName: string;
  } | null>(null);
  const [approvalQrUrl, setApprovalQrUrl] = useState<string>('');

  // Sticker QR display modal
  const [selectedWorkerSticker, setSelectedWorkerSticker] = useState<StickerQrData | null>(null);
  const [isUpdatingStickerStatus, setIsUpdatingStickerStatus] = useState<boolean>(false);

  // Generate QR image when approvalResult is present
  useEffect(() => {
    if (approvalResult?.pin) {
      const scanUrl = approvalResult.stickerUrl || `${window.location.origin}/s/${approvalResult.pin}`;
      QRCode.toDataURL(scanUrl, {
        width: 320,
        margin: 2,
        color: {
          dark: '#070A12',
          light: '#ffffff',
        },
      }).then(url => {
        setApprovalQrUrl(url);
      }).catch(err => {
        console.error('Failed to generate approval QR:', err);
      });
    } else {
      setApprovalQrUrl('');
    }
  }, [approvalResult]);

  const handleDownloadApprovalQr = () => {
    if (!approvalQrUrl || !approvalResult) return;
    const link = document.createElement('a');
    link.href = approvalQrUrl;
    link.download = `jaga-qr-${approvalResult.pin}-${approvalResult.workerName.replace(/[^a-zA-Z0-9]/g, '_')}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrintApprovalQr = () => {
    if (!approvalQrUrl || !approvalResult) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    const scanUrl = approvalResult.stickerUrl || `${window.location.origin}/s/${approvalResult.pin}`;
    const escapeHtml = (str: string) => {
      return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    };

    const workerName = (approvalResult.workerName || '').trim();
    const orgName = (org?.name || '').trim();

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Print QR - ${escapeHtml(workerName)}</title>
          <style>
            @page { size: auto; margin: 15mm; }
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; }
            .card { border: 2px dashed #000; border-radius: 20px; padding: 24px; text-align: center; max-width: 320px; width: 100%; box-sizing: border-box; }
            .brand { font-size: 22px; font-weight: 900; letter-spacing: 2px; color: #dc2626; margin-bottom: 6px; text-transform: uppercase; line-height: 1; }
            .worker-name { font-size: 14px; font-weight: 800; color: #000; text-transform: uppercase; margin-bottom: 4px; line-height: 1.2; word-break: break-word; max-height: 2.5em; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
            .org-name { font-size: 11px; font-weight: 700; color: #374151; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 12px; line-height: 1.25; word-break: break-word; max-height: 2.6em; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
            img { width: 190px; height: 190px; display: block; margin: 0 auto 10px; }
            .pin { font-family: monospace; font-size: 16px; font-weight: 900; letter-spacing: 1.5px; color: #000; margin-bottom: 6px; line-height: 1; }
            .instruction { font-size: 9px; font-weight: 800; color: #4b5563; text-transform: uppercase; letter-spacing: 0.5px; }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="brand">JAGA</div>
            <div class="worker-name">${escapeHtml(workerName)}</div>
            ${orgName ? `<div class="org-name">${escapeHtml(orgName)}</div>` : ''}
            <img src="${approvalQrUrl}" />
            <div class="pin">${escapeHtml(approvalResult.pin)}</div>
            <div class="instruction">SCAN FOR EMERGENCY INFO</div>
          </div>
          <script>
            window.onload = function() {
              window.print();
              window.close();
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // Fetch review records and org info
  const fetchRecords = async () => {
    setIsLoading(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/organizations/${organizationId}/review`, {
        headers: { ...authHeaders },
        cache: 'no-store'
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setRecords(data.records || []);
        if (data.organization) {
          setOrg(data.organization);
        }
      } else {
        showToast(data.error || 'Failed to load review queue', 'error');
      }
    } catch (err) {
      console.error('Fetch review queue error:', err);
      showToast('Network error loading review queue', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, [organizationId, userId]);

  // Handler for modifying an inline edited field
  const handleFieldChange = (recordId: string, field: keyof FieldCollectionRecord, value: any) => {
    setEditStates(prev => ({
      ...prev,
      [recordId]: {
        ...prev[recordId],
        [field]: value
      }
    }));
  };

  // Get current working value for a record field (from edit state or original record)
  const getVal = (record: FieldCollectionRecord, field: keyof FieldCollectionRecord) => {
    const edits = editStates[record.id];
    if (edits && edits[field] !== undefined) {
      return edits[field];
    }
    return record[field] || '';
  };

  // Approve a record
  const handleApprove = async (record: FieldCollectionRecord) => {
    setIsProcessingAction(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const edits = editStates[record.id] || {};
      const res = await fetch(`/api/admin/field-collections/${record.id}/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({ editedData: edits })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        showToast(
          lang === 'bm' 
            ? `Pekerja "${getVal(record, 'full_name')}" berjaya diluluskan & diaktifkan!` 
            : `Worker "${getVal(record, 'full_name')}" approved and activated!`,
          'success'
        );

        const approvedWorkerName = (getVal(record, 'full_name') as string) || record.full_name;
        
        // Update local list with sticker details
        setRecords(prev => prev.map(r => r.id === record.id ? { 
          ...r, 
          review_status: 'approved',
          profile_id: data.profileId,
          sticker_id: data.stickerId,
          sticker: {
            id: data.stickerId,
            pin: data.pin,
            status: 'activated',
            scan_url: data.stickerUrl || `/s/${data.pin}`,
            activated_at: new Date().toISOString()
          }
        } as any : r));

        // Open approval result modal with QR + Download + Print
        setApprovalResult({
          profileId: data.profileId,
          pin: data.pin,
          stickerUrl: data.stickerUrl || `${window.location.origin}/s/${data.pin}`,
          workerName: approvedWorkerName
        });
      } else {
        const errMsg = data.error || 'Failed to approve record';
        showToast(errMsg, 'error');
      }
    } catch (err) {
      console.error('Approve record error:', err);
      showToast('Network error during approval', 'error');
    } finally {
      setIsProcessingAction(false);
    }
  };

  // Show QR code modal for an approved worker
  const handleShowWorkerQr = async (record: FieldCollectionRecord) => {
    const recAny = record as any;
    if (recAny.sticker) {
      setSelectedWorkerSticker({
        id: recAny.sticker.id,
        pin: recAny.sticker.pin,
        status: recAny.sticker.status || 'activated',
        activated_at: recAny.sticker.activated_at,
        scan_url: recAny.sticker.scan_url || `/s/${recAny.sticker.pin}`,
        profile: {
          id: recAny.profile_id || recAny.sticker.profile_id,
          full_name: (getVal(record, 'full_name') as string) || record.full_name
        },
        organization: org ? { id: org.id, name: org.name } : null
      });
      return;
    }

    // Fallback: look up worker from organization workers endpoint
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/organizations/${organizationId}/workers`, {
        headers: { ...authHeaders },
        cache: 'no-store'
      });
      const data = await res.json();
      if (res.ok && data.success && data.workers) {
        const match = data.workers.find((w: any) => 
          w.full_name === record.full_name || (record.worker_phone && w.worker_phone === record.worker_phone)
        );
        if (match && match.sticker) {
          setSelectedWorkerSticker({
            id: match.sticker.id,
            pin: match.sticker.pin,
            status: match.sticker.status || 'activated',
            activated_at: match.sticker.activated_at,
            scan_url: match.sticker.scan_url || `/s/${match.sticker.pin}`,
            profile: {
              id: match.id,
              full_name: match.full_name
            },
            organization: org ? { id: org.id, name: org.name } : null
          });
          return;
        }
      }
      showToast(lang === 'bm' ? 'Pelekat untuk pekerja ini belum didaftarkan.' : 'No sticker found for this worker.', 'error');
    } catch (err) {
      console.error('Failed to lookup worker sticker:', err);
      showToast('Error looking up worker sticker', 'error');
    }
  };

  const handleUpdateStickerStatus = async (stickerId: string, newStatus: string) => {
    setIsUpdatingStickerStatus(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/stickers/${stickerId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({ status: newStatus })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSelectedWorkerSticker(prev => prev ? { ...prev, status: newStatus } : null);
        showToast(
          lang === 'bm' 
            ? `Status pelekat dikemas kini ke: ${newStatus.toUpperCase()}` 
            : `Sticker status updated to: ${newStatus.toUpperCase()}`,
          'success'
        );
        await fetchRecords();
      } else {
        showToast(data.error || 'Failed to update status', 'error');
      }
    } catch (err) {
      console.error('Failed to update status:', err);
      showToast('Error updating sticker status', 'error');
    } finally {
      setIsUpdatingStickerStatus(false);
    }
  };

  // Reject a record
  const handleConfirmReject = async () => {
    if (!rejectingRecord) return;
    setIsProcessingAction(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/field-collections/${rejectingRecord.id}/reject`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({ reason: rejectionReason.trim() })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        showToast(lang === 'bm' ? 'Rekod ditolak.' : 'Record rejected.', 'info');
        setRecords(prev => prev.map(r => r.id === rejectingRecord.id ? { ...r, review_status: 'rejected', rejection_reason: rejectionReason.trim() } : r));
        setRejectingRecord(null);
        setRejectionReason('');
      } else {
        showToast(data.error || 'Failed to reject record', 'error');
      }
    } catch (err) {
      console.error('Reject record error:', err);
      showToast('Network error during rejection', 'error');
    } finally {
      setIsProcessingAction(false);
    }
  };

  // Filter records based on active tab
  const filteredRecords = records.filter(r => {
    if (activeTab === 'all') return true;
    return r.review_status === activeTab;
  });

  const pendingCount = records.filter(r => r.review_status === 'pending').length;

  return (
    <div className="space-y-6">
      {/* Top Navigation & Info Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="space-y-1">
          <button
            onClick={onBackToOrgs}
            className="text-xs text-white/60 hover:text-white flex items-center gap-1.5 transition pb-1"
          >
            <ArrowRight size={14} className="rotate-180 text-amber-400" />
            <span>{lang === 'bm' ? 'Kembali ke Senarai Organisasi' : 'Back to Organizations'}</span>
          </button>

          <h2 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
            <Users size={24} className="text-amber-400" />
            <span>{t.reviewQueueTitle}</span>
          </h2>

          {org && (
            <p className="text-xs text-white/60">
              <strong className="text-amber-400">{org.name}</strong> | {t.reviewQueueSubtitle}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchRecords}
            disabled={isLoading}
            className="liquid-glass hover:bg-white/10 px-4 py-2 rounded-2xl text-xs font-bold text-white flex items-center gap-2 transition border border-white/10"
          >
            <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
            <span>{lang === 'bm' ? 'Muat Semula' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-white/10">
        <button
          onClick={() => setActiveTab('pending')}
          className={`px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 ${
            activeTab === 'pending'
              ? 'bg-amber-500 text-slate-950 font-black shadow-lg'
              : 'liquid-glass text-white/70 hover:text-white'
          }`}
        >
          <span>{lang === 'bm' ? 'Menunggu Kelulusan' : 'Pending Review'}</span>
          {pendingCount > 0 && (
            <span className="bg-slate-950 text-amber-400 text-[10px] px-1.5 py-0.2 rounded-full ml-1 font-mono">
              {pendingCount}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('approved')}
          className={`px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 ${
            activeTab === 'approved'
              ? 'bg-emerald-500 text-slate-950 font-black shadow-lg'
              : 'liquid-glass text-white/70 hover:text-white'
          }`}
        >
          <CheckCircle2 size={14} />
          <span>{lang === 'bm' ? 'Telah Diluluskan' : 'Approved'}</span>
        </button>

        <button
          onClick={() => setActiveTab('rejected')}
          className={`px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 ${
            activeTab === 'rejected'
              ? 'bg-red-500 text-white font-black shadow-lg'
              : 'liquid-glass text-white/70 hover:text-white'
          }`}
        >
          <XCircle size={14} />
          <span>{lang === 'bm' ? 'Ditolak' : 'Rejected'}</span>
        </button>

        <button
          onClick={() => setActiveTab('all')}
          className={`px-4 py-2 rounded-2xl text-xs font-bold transition shrink-0 ${
            activeTab === 'all'
              ? 'bg-white text-slate-950 font-black shadow-lg'
              : 'liquid-glass text-white/70 hover:text-white'
          }`}
        >
          <span>{lang === 'bm' ? 'Semua Rekod' : 'All Records'}</span>
        </button>
      </div>

      {/* Main Records List */}
      {isLoading ? (
        <div className="py-16 text-center">
          <RefreshCw size={28} className="animate-spin text-amber-400 mx-auto" />
          <p className="text-xs text-white/60 pt-3">{lang === 'bm' ? 'Memuatkan barisan semakan...' : 'Loading review queue...'}</p>
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="liquid-glass rounded-3xl p-12 text-center space-y-3 border border-white/10">
          <Users size={36} className="text-white/30 mx-auto" />
          <h3 className="text-base font-bold text-white">
            {activeTab === 'pending'
              ? (lang === 'bm' ? 'Tiada Pekerja Menunggu Kelulusan' : 'No Workers Pending Review')
              : (lang === 'bm' ? 'Tiada Rekod Ditemui' : 'No Records Found')}
          </h3>
          <p className="text-xs text-white/50 max-w-sm mx-auto">
            {activeTab === 'pending'
              ? (lang === 'bm' ? 'Semua data yang dihantar oleh petugas lapangan telah disemak.' : 'All field entries submitted by on-site collectors have been reviewed.')
              : ''}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {filteredRecords.map(record => {
            const isPending = record.review_status === 'pending';
            const isApproved = record.review_status === 'approved';
            const isRejected = record.review_status === 'rejected';

            return (
              <div
                key={record.id}
                className={`liquid-glass-strong rounded-3xl p-6 border transition-all space-y-6 shadow-2xl ${
                  isPending 
                    ? 'border-amber-500/40 hover:border-amber-500/60' 
                    : isApproved 
                    ? 'border-emerald-500/30' 
                    : 'border-red-500/30'
                }`}
              >
                {/* Entry Meta Header */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-white/10 pb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-base font-black text-white">
                        {record.full_name}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${
                        isPending 
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' 
                          : isApproved 
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' 
                          : 'bg-red-500/20 text-red-300 border border-red-500/30'
                      }`}>
                        {record.review_status}
                      </span>
                    </div>

                    <p className="text-xs text-white/50 font-mono">
                      {t.fieldCollectorName}: <strong className="text-white/80">{record.collected_by}</strong> | {new Date(record.created_at).toLocaleString(lang === 'bm' ? 'ms-MY' : 'en-US')}
                    </p>
                  </div>

                  {/* Verbal Consent Confirmation Badge */}
                  <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-semibold">
                    <CheckCircle2 size={14} />
                    <span>{lang === 'bm' ? 'Persetujuan Lisan Disahkan' : 'Verbal Consent Confirmed'}</span>
                  </div>
                </div>

                {/* Inline Editable Fields Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-left">
                  {/* Worker Name */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-white/50 uppercase">
                      {t.workerFullName}
                    </label>
                    {isPending ? (
                      <input
                        type="text"
                        value={getVal(record, 'full_name') as string}
                        onChange={(e) => handleFieldChange(record.id, 'full_name', e.target.value)}
                        className="w-full bg-slate-900 border border-white/20 rounded-xl py-2 px-3 text-xs text-white font-bold focus:outline-none focus:border-amber-400"
                      />
                    ) : (
                      <p className="text-xs font-bold text-white">{record.full_name}</p>
                    )}
                  </div>

                  {/* Worker Phone */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-white/50 uppercase">
                      {t.workerPhoneLabel}
                    </label>
                    {isPending ? (
                      <input
                        type="tel"
                        value={(getVal(record, 'worker_phone') as string) || ''}
                        onChange={(e) => handleFieldChange(record.id, 'worker_phone', e.target.value)}
                        placeholder="012-3456789"
                        className="w-full bg-slate-900 border border-white/20 rounded-xl py-2 px-3 text-xs text-white font-mono focus:outline-none focus:border-amber-400"
                      />
                    ) : (
                      <p className="text-xs font-bold text-white font-mono">{record.worker_phone || '-'}</p>
                    )}
                  </div>

                  {/* Blood Type */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-white/50 uppercase">
                      {t.bloodTypeHeader}
                    </label>
                    {isPending ? (
                      <select
                        value={getVal(record, 'blood_type') as string}
                        onChange={(e) => handleFieldChange(record.id, 'blood_type', e.target.value)}
                        className="w-full bg-slate-900 border border-white/20 rounded-xl py-2 px-3 text-xs text-white font-bold focus:outline-none focus:border-amber-400"
                      >
                        <option value="Unknown">Unknown</option>
                        <option value="O+">O+</option>
                        <option value="A+">A+</option>
                        <option value="B+">B+</option>
                        <option value="AB+">AB+</option>
                        <option value="O-">O-</option>
                        <option value="A-">A-</option>
                        <option value="B-">B-</option>
                        <option value="AB-">AB-</option>
                      </select>
                    ) : (
                      <p className="text-xs font-bold text-amber-400 font-mono">{record.blood_type || 'Unknown'}</p>
                    )}
                  </div>

                  {/* Allergies */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-white/50 uppercase">
                      {t.allergiesHeader}
                    </label>
                    {isPending ? (
                      <input
                        type="text"
                        value={getVal(record, 'allergies') as string}
                        onChange={(e) => handleFieldChange(record.id, 'allergies', e.target.value)}
                        placeholder="None"
                        className="w-full bg-slate-900 border border-white/20 rounded-xl py-2 px-3 text-xs text-white focus:outline-none focus:border-amber-400"
                      />
                    ) : (
                      <p className="text-xs text-white/80">{record.allergies || '-'}</p>
                    )}
                  </div>

                  {/* Conditions */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-white/50 uppercase">
                      {t.conditionsHeader}
                    </label>
                    {isPending ? (
                      <input
                        type="text"
                        value={getVal(record, 'conditions') as string}
                        onChange={(e) => handleFieldChange(record.id, 'conditions', e.target.value)}
                        placeholder="None"
                        className="w-full bg-slate-900 border border-white/20 rounded-xl py-2 px-3 text-xs text-white focus:outline-none focus:border-amber-400"
                      />
                    ) : (
                      <p className="text-xs text-white/80">{record.conditions || '-'}</p>
                    )}
                  </div>

                  {/* Medications */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-white/50 uppercase">
                      {t.medicationsHeader}
                    </label>
                    {isPending ? (
                      <input
                        type="text"
                        value={getVal(record, 'medications') as string}
                        onChange={(e) => handleFieldChange(record.id, 'medications', e.target.value)}
                        placeholder="None"
                        className="w-full bg-slate-900 border border-white/20 rounded-xl py-2 px-3 text-xs text-white focus:outline-none focus:border-amber-400"
                      />
                    ) : (
                      <p className="text-xs text-white/80">{record.medications || '-'}</p>
                    )}
                  </div>

                  {/* Emergency Contact Name */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-white/50 uppercase">
                      {lang === 'bm' ? 'Nama Waris' : 'Contact Name'}
                    </label>
                    {isPending ? (
                      <input
                        type="text"
                        value={getVal(record, 'emergency_contact_name') as string}
                        onChange={(e) => handleFieldChange(record.id, 'emergency_contact_name', e.target.value)}
                        className="w-full bg-slate-900 border border-white/20 rounded-xl py-2 px-3 text-xs text-white focus:outline-none focus:border-amber-400"
                      />
                    ) : (
                      <p className="text-xs text-white/80">{record.emergency_contact_name || '-'}</p>
                    )}
                  </div>

                  {/* Emergency Contact Phone */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-white/50 uppercase">
                      {lang === 'bm' ? 'Telefon Waris' : 'Contact Phone'}
                    </label>
                    {isPending ? (
                      <input
                        type="tel"
                        value={getVal(record, 'emergency_contact_phone') as string}
                        onChange={(e) => handleFieldChange(record.id, 'emergency_contact_phone', e.target.value)}
                        className="w-full bg-slate-900 border border-white/20 rounded-xl py-2 px-3 text-xs text-white font-mono focus:outline-none focus:border-amber-400"
                      />
                    ) : (
                      <p className="text-xs text-white/80 font-mono">{record.emergency_contact_phone || '-'}</p>
                    )}
                  </div>

                  {/* Emergency Contact Relationship */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-white/50 uppercase">
                      {lang === 'bm' ? 'Hubungan Waris' : 'Relationship'}
                    </label>
                    {isPending ? (
                      <input
                        type="text"
                        value={getVal(record, 'emergency_contact_relationship') as string}
                        onChange={(e) => handleFieldChange(record.id, 'emergency_contact_relationship', e.target.value)}
                        className="w-full bg-slate-900 border border-white/20 rounded-xl py-2 px-3 text-xs text-white focus:outline-none focus:border-amber-400"
                      />
                    ) : (
                      <p className="text-xs text-white/80">{record.emergency_contact_relationship || '-'}</p>
                    )}
                  </div>

                  {/* Site Safety Officer Name */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-amber-400 uppercase">
                      {t.siteSafetyOfficerContactTitle}
                    </label>
                    {isPending ? (
                      <input
                        type="text"
                        value={getVal(record, 'safety_officer_name') as string}
                        onChange={(e) => handleFieldChange(record.id, 'safety_officer_name', e.target.value)}
                        placeholder="Safety Officer"
                        className="w-full bg-slate-900 border border-white/20 rounded-xl py-2 px-3 text-xs text-white focus:outline-none focus:border-amber-400"
                      />
                    ) : (
                      <p className="text-xs text-white/80">{record.safety_officer_name || '-'}</p>
                    )}
                  </div>

                  {/* Safety Officer Phone */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-amber-400 uppercase">
                      {t.safetyOfficerPhoneLabel}
                    </label>
                    {isPending ? (
                      <input
                        type="tel"
                        value={getVal(record, 'safety_officer_phone') as string}
                        onChange={(e) => handleFieldChange(record.id, 'safety_officer_phone', e.target.value)}
                        placeholder="012-..."
                        className="w-full bg-slate-900 border border-white/20 rounded-xl py-2 px-3 text-xs text-white font-mono focus:outline-none focus:border-amber-400"
                      />
                    ) : (
                      <p className="text-xs text-white/80 font-mono">{record.safety_officer_phone || '-'}</p>
                    )}
                  </div>

                  {/* Site Location */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-white/50 uppercase">
                      {t.siteLocationLabel}
                    </label>
                    {isPending ? (
                      <input
                        type="text"
                        value={getVal(record, 'site_location') as string}
                        onChange={(e) => handleFieldChange(record.id, 'site_location', e.target.value)}
                        placeholder="Site location"
                        className="w-full bg-slate-900 border border-white/20 rounded-xl py-2 px-3 text-xs text-white focus:outline-none focus:border-amber-400"
                      />
                    ) : (
                      <p className="text-xs text-white/80">{record.site_location || '-'}</p>
                    )}
                  </div>

                  {/* Machinery / Vehicle */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-white/50 uppercase">
                      {record.vehicle_plate ? t.vehiclePlateLabel : t.equipmentOperatedLabel}
                    </label>
                    {isPending ? (
                      <input
                        type="text"
                        value={(getVal(record, 'vehicle_plate') || getVal(record, 'equipment_operated')) as string}
                        onChange={(e) => {
                          if (record.vehicle_plate !== null && record.vehicle_plate !== undefined) {
                            handleFieldChange(record.id, 'vehicle_plate', e.target.value);
                          } else {
                            handleFieldChange(record.id, 'equipment_operated', e.target.value);
                          }
                        }}
                        placeholder="Plate or Machinery"
                        className="w-full bg-slate-900 border border-white/20 rounded-xl py-2 px-3 text-xs text-white focus:outline-none focus:border-amber-400"
                      />
                    ) : (
                      <p className="text-xs text-white/80">{record.vehicle_plate || record.equipment_operated || '-'}</p>
                    )}
                  </div>
                </div>

                {/* Rejection reason (if rejected) */}
                {isRejected && record.rejection_reason && (
                  <div className="bg-red-500/10 border border-red-500/20 rounded-2xl p-3 text-xs text-red-300">
                    <span className="font-bold">{lang === 'bm' ? 'Sebab Penolakan:' : 'Rejection Reason:'}</span> {record.rejection_reason}
                  </div>
                )}

                {/* Bottom Actions for Pending Entry */}
                {isPending && (
                  <div className="pt-4 border-t border-white/10 flex flex-wrap justify-end items-center gap-3">
                    <button
                      onClick={() => setRejectingRecord(record)}
                      disabled={isProcessingAction}
                      className="liquid-glass hover:bg-red-500/20 text-red-400 font-bold text-xs py-2.5 px-5 rounded-2xl transition border border-red-500/30 flex items-center gap-1.5"
                    >
                      <XCircle size={15} />
                      <span>{t.rejectWorkerBtn}</span>
                    </button>

                    <button
                      onClick={() => handleApprove(record)}
                      disabled={isProcessingAction}
                      className="bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-slate-950 font-black text-xs py-2.5 px-6 rounded-2xl shadow-lg transition flex items-center gap-2"
                    >
                      {isProcessingAction ? (
                        <>
                          <RefreshCw size={14} className="animate-spin" />
                          <span>{lang === 'bm' ? 'Memproses...' : 'Processing...'}</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck size={16} />
                          <span>{t.approveWorkerBtn}</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {/* Bottom Actions for Approved Worker Entry */}
                {isApproved && (
                  <div className="pt-4 border-t border-white/10 flex flex-wrap justify-between items-center gap-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-mono text-emerald-400 font-bold uppercase px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20">
                        {lang === 'bm' ? 'Telah Diluluskan & Aktif' : 'Approved & Active'}
                      </span>
                      {(record as any).sticker?.pin && (
                        <span className="text-xs font-mono font-black text-amber-400">
                          PIN: {(record as any).sticker.pin}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleShowWorkerQr(record)}
                        className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs py-2 px-4 rounded-xl shadow transition flex items-center gap-1.5 hover:scale-105 cursor-pointer"
                      >
                        <QrCode size={14} />
                        <span>{t.showQrBtn}</span>
                      </button>

                      {((record as any).profile_id || (record as any).sticker?.profile_id) && (
                        <a
                          href={`/p/${(record as any).profile_id || (record as any).sticker?.profile_id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="liquid-glass hover:bg-white/10 text-white font-bold text-xs py-2 px-3.5 rounded-xl border border-white/20 transition flex items-center gap-1.5"
                        >
                          <span>{lang === 'bm' ? 'Laman Kecemasan' : 'Emergency Page'}</span>
                          <ExternalLink size={13} />
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* REJECT CONFIRMATION MODAL */}
      {rejectingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="max-w-md w-full liquid-glass-strong rounded-3xl p-6 border border-white/20 shadow-2xl space-y-5 text-left">
            <div className="flex justify-between items-center border-b border-white/10 pb-3">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <XCircle size={18} className="text-red-400" />
                <span>{lang === 'bm' ? 'Tolak Rekod Pekerja' : 'Reject Worker Record'}</span>
              </h3>
              <button 
                onClick={() => setRejectingRecord(null)}
                className="text-white/50 hover:text-white transition"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-white/70">
              {lang === 'bm'
                ? `Adakah anda pasti ingin menolak rekod "${rejectingRecord.full_name}"? Rekod akan kekal untuk audit tetapi profil / pelekat tidak akan dicipta.`
                : `Are you sure you want to reject "${rejectingRecord.full_name}"? The entry will be marked rejected for records, and no live profile/sticker will be generated.`}
            </p>

            <div className="space-y-1.5">
              <label className="text-[11px] font-mono text-white/70 uppercase">
                {t.rejectionReasonPrompt}
              </label>
              <textarea
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="cth. Pekerja meninggalkan tapak sebelum melengkapkan borang."
                rows={3}
                className="w-full bg-slate-900 border border-white/20 rounded-2xl py-2.5 px-4 text-xs text-white placeholder-white/30 focus:outline-none focus:border-red-400"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRejectingRecord(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white/60 hover:text-white transition"
              >
                {lang === 'bm' ? 'Batal' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                disabled={isProcessingAction}
                className="bg-red-500 hover:bg-red-600 text-white font-bold text-xs px-5 py-2 rounded-xl shadow-lg transition"
              >
                {isProcessingAction ? (lang === 'bm' ? 'Menolak...' : 'Rejecting...') : (lang === 'bm' ? 'Sahkan Penolakan' : 'Confirm Reject')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INSTANT APPROVAL SUCCESS MODAL */}
      {approvalResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
          <div className="max-w-md w-full liquid-glass-strong rounded-3xl p-6 sm:p-8 border border-emerald-500/40 shadow-2xl text-center space-y-6">
            <div className="w-16 h-16 bg-emerald-500/20 text-emerald-400 rounded-3xl flex items-center justify-center mx-auto border border-emerald-500/30">
              <ShieldCheck size={36} />
            </div>

            <div className="space-y-2">
              <span className="text-[10px] font-mono font-black text-emerald-400 uppercase tracking-widest px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20">
                Pelekat Diaktifkan & Live Segera
              </span>
              <h3 className="text-xl font-black text-white tracking-tight">
                {approvalResult.workerName}
              </h3>
              <p className="text-xs text-white/70 leading-relaxed">
                {lang === 'bm'
                  ? 'Profil pekerja telah dicipta dan pelekat fizikal diaktifkan secara rasmi. Profil kecemasan kini live di URL pelekat.'
                  : 'Worker profile created and physical sticker officially activated. The emergency profile is now live.'}
              </p>
            </div>

            {/* QR Code Container */}
            <div className="bg-white p-4 rounded-2xl mx-auto w-fit shadow-lg border-2 border-white/20">
              {approvalQrUrl ? (
                <img
                  src={approvalQrUrl}
                  alt={`QR Code for ${approvalResult.workerName}`}
                  className="w-44 h-44 mx-auto block"
                />
              ) : (
                <div className="w-44 h-44 flex items-center justify-center text-slate-400">
                  <RefreshCw size={24} className="animate-spin text-amber-500" />
                </div>
              )}
            </div>

            <div className="bg-slate-950/80 border border-white/10 rounded-2xl p-4 space-y-2 text-left">
              <div className="flex justify-between items-center text-xs">
                <span className="text-white/50 font-mono uppercase">Kod PIN Pelekat:</span>
                <span className="font-mono font-black text-emerald-400 text-base">{approvalResult.pin}</span>
              </div>
              <div className="flex justify-between items-center text-xs pt-1 border-t border-white/10">
                <span className="text-white/50 font-mono uppercase">URL Imbasan:</span>
                <span className="font-mono text-white/90 text-[11px] truncate max-w-[200px]">{approvalResult.stickerUrl}</span>
              </div>
            </div>

            {/* Quick Actions: Download PNG & Print */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleDownloadApprovalQr}
                className="liquid-glass hover:bg-white/15 text-white font-bold text-xs py-2.5 px-3 rounded-xl border border-white/15 flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Download size={14} className="text-emerald-400" />
                <span>{lang === 'bm' ? 'Muat Turun PNG' : 'Download PNG'}</span>
              </button>

              <button
                type="button"
                onClick={handlePrintApprovalQr}
                className="liquid-glass hover:bg-white/15 text-white font-bold text-xs py-2.5 px-3 rounded-xl border border-white/15 flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Printer size={14} className="text-amber-400" />
                <span>{lang === 'bm' ? 'Cetak Pelekat' : 'Print Sticker'}</span>
              </button>
            </div>

            <div className="space-y-3 pt-1">
              <a
                href={`/p/${approvalResult.profileId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full bg-[#FF2A2A] hover:bg-red-600 text-white font-bold text-xs py-3.5 px-4 rounded-2xl shadow-xl transition flex items-center justify-center gap-2"
              >
                <span>{lang === 'bm' ? 'Buka Laman Kecemasan Awam' : 'Open Public Emergency Page'}</span>
                <ExternalLink size={14} />
              </a>

              <button
                onClick={() => setApprovalResult(null)}
                className="w-full liquid-glass hover:bg-white/10 text-white/80 text-xs py-3 rounded-2xl transition border border-white/10 font-bold"
              >
                {lang === 'bm' ? 'Tutup & Teruskan Semakan' : 'Close & Continue Review'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STICKER QR DISPLAY MODAL */}
      <StickerQrModal
        isOpen={!!selectedWorkerSticker}
        onClose={() => setSelectedWorkerSticker(null)}
        sticker={selectedWorkerSticker}
        lang={lang}
        onStatusChange={handleUpdateStickerStatus}
        isUpdatingStatus={isUpdatingStickerStatus}
      />
    </div>
  );
}
