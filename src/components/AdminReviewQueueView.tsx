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
  X
} from 'lucide-react';
import { getT, Language } from '../lib/translations';
import { FieldCollectionRecord, Organization, ReviewStatus } from '../types';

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

  // Fetch review records and org info
  const fetchRecords = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/admin/organizations/${organizationId}/review`, {
        headers: { 'x-user-id': userId },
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
  }, [organizationId]);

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
      const edits = editStates[record.id] || {};
      const res = await fetch(`/api/admin/field-collections/${record.id}/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': userId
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

        // Update local list
        setRecords(prev => prev.map(r => r.id === record.id ? { ...r, review_status: 'approved' } : r));

        // Open approval result modal with live URL
        setApprovalResult({
          profileId: data.profileId,
          pin: data.pin,
          stickerUrl: data.stickerUrl || `/s/${data.pin}`,
          workerName: (getVal(record, 'full_name') as string) || record.full_name
        });
      } else {
        showToast(data.error || 'Failed to approve record', 'error');
      }
    } catch (err) {
      console.error('Approve record error:', err);
      showToast('Network error during approval', 'error');
    } finally {
      setIsProcessingAction(false);
    }
  };

  // Reject a record
  const handleConfirmReject = async () => {
    if (!rejectingRecord) return;
    setIsProcessingAction(true);
    try {
      const res = await fetch(`/api/admin/field-collections/${rejectingRecord.id}/reject`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': userId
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

            <div className="space-y-3 pt-2">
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
    </div>
  );
}
