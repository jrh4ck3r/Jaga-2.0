import React, { useState, useRef } from 'react';
import {
  X,
  UserPlus,
  Table2,
  FileSpreadsheet,
  Plus,
  Trash2,
  Download,
  Upload,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  QrCode,
  ShieldCheck
} from 'lucide-react';
import { Language } from '../lib/translations';
import { Organization } from '../types';
import { db } from '../lib/db';

interface AdminAddWorkersModalProps {
  org: Organization;
  lang: Language;
  onClose: () => void;
  onSuccess: (autoApprovedCount: number) => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type EntryMode = 'single' | 'table' | 'import';

interface WorkerDraft {
  id: string;
  full_name: string;
  worker_phone: string;
  blood_type: string;
  allergies: string;
  conditions: string;
  medications: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  emergency_contact_relationship: string;
  site_location: string;
  equipment_operated: string;
  vehicle_type: string;
  vehicle_plate: string;
}

interface BatchResultItem {
  rowIndex: number;
  full_name: string;
  status: 'approved' | 'pending' | 'error';
  error?: string;
  recordId?: string;
  profileId?: string;
  stickerId?: string;
  pin?: string;
  stickerUrl?: string;
}

const BLOOD_TYPES = ['O+', 'A+', 'B+', 'AB+', 'O-', 'A-', 'B-', 'AB-', 'Unknown'];
const RELATIONSHIPS = ['Spouse', 'Parent', 'Sibling', 'Supervisor', 'Colleague'];

const makeDraft = (overrides: Partial<WorkerDraft> = {}): WorkerDraft => ({
  id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
  full_name: '',
  worker_phone: '',
  blood_type: 'Unknown',
  allergies: '',
  conditions: '',
  medications: '',
  emergency_contact_name: '',
  emergency_contact_phone: '',
  emergency_contact_relationship: '',
  site_location: '',
  equipment_operated: '',
  vehicle_type: '',
  vehicle_plate: '',
  ...overrides
});

const parseCsvLine = (line: string, delimiter: string): string[] => {
  if (delimiter === '\t') {
    return line.split('\t').map(cell => cell.trim());
  }
  const out: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current.trim());
  return out;
};

const normalizeBlood = (raw: string): string => {
  const upper = (raw || '').trim().toUpperCase().replace(/\s+/g, '');
  if (BLOOD_TYPES.map(b => b.toUpperCase()).includes(upper)) {
    return upper === 'UNKNOWN' ? 'Unknown' : upper;
  }
  return 'Unknown';
};

export function AdminAddWorkersModal({
  org,
  lang,
  onClose,
  onSuccess,
  showToast
}: AdminAddWorkersModalProps) {
  const fullNameInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<EntryMode>('single');

  // Shared defaults typed once
  const [safetyOfficerName, setSafetyOfficerName] = useState<string>(org.contact_person || '');
  const [safetyOfficerPhone, setSafetyOfficerPhone] = useState<string>(org.contact_phone || '');
  const [defaultSiteLocation, setDefaultSiteLocation] = useState<string>('');

  // Quick Entry (single / rapid-fire)
  const [singleWorker, setSingleWorker] = useState<WorkerDraft>(() => makeDraft());
  const [showOptionalSingle, setShowOptionalSingle] = useState<boolean>(false);
  const [sessionAddedPins, setSessionAddedPins] = useState<Array<{ name: string; pin?: string; status: string }>>([]);

  // Quick Table (multi-row)
  const [tableRows, setTableRows] = useState<WorkerDraft[]>(() => [makeDraft(), makeDraft(), makeDraft()]);

  // Paste / CSV Import
  const [rawImportText, setRawImportText] = useState<string>('');
  const [parsedImportRows, setParsedImportRows] = useState<WorkerDraft[]>([]);

  // PDPA Consent & Activation
  const [consentConfirmed, setConsentConfirmed] = useState<boolean>(false);
  const [contactConsentConfirmed, setContactConsentConfirmed] = useState<boolean>(false);
  const [autoApprove, setAutoApprove] = useState<boolean>(true);

  // Submission state & results
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [batchSummary, setBatchSummary] = useState<{
    total: number;
    succeeded: number;
    failed: number;
    results: BatchResultItem[];
  } | null>(null);

  const parseImportedContent = (text: string) => {
    setRawImportText(text);
    const lines = text
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      setParsedImportRows([]);
      return;
    }

    const firstHasTab = lines[0].includes('\t');
    const delimiter = firstHasTab ? '\t' : ',';

    const rows: WorkerDraft[] = [];
    lines.forEach((line, idx) => {
      const cols = parseCsvLine(line, delimiter);
      const firstCell = (cols[0] || '').toLowerCase();
      if (
        idx === 0 &&
        (firstCell.includes('full name') ||
          firstCell.includes('nama') ||
          firstCell === 'name' ||
          firstCell === 'worker name')
      ) {
        return;
      }
      if (cols.every(c => !c)) return;

      rows.push(
        makeDraft({
          full_name: cols[0] || '',
          blood_type: normalizeBlood(cols[1] || ''),
          emergency_contact_name: cols[2] || '',
          emergency_contact_phone: cols[3] || '',
          emergency_contact_relationship: cols[4] || '',
          allergies: cols[5] || '',
          conditions: cols[6] || '',
          worker_phone: cols[7] || '',
          site_location: cols[8] || ''
        })
      );
    });

    setParsedImportRows(rows);
  };

  const handleDownloadTemplate = () => {
    const header =
      'Full Name,Blood Type,Emergency Contact Name,Emergency Contact Phone,Relationship,Allergies,Medical Conditions,Worker Phone,Site Location';
    const example =
      'Ahmad Bin Ali,O+,Siti Binti Hassan,012-3456789,Spouse,None,None,013-9876543,Site A';
    const csv = 'data:text/csv;charset=utf-8,' + encodeURIComponent([header, example].join('\n'));
    const link = document.createElement('a');
    link.setAttribute('href', csv);
    link.setAttribute('download', 'jaga_workers_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const content = typeof ev.target?.result === 'string' ? ev.target.result : '';
      parseImportedContent(content);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const updateTableRow = (id: string, field: keyof WorkerDraft, value: string) => {
    setTableRows(prev => prev.map(r => (r.id === id ? { ...r, [field]: value } : r)));
  };

  const addTableRows = (count: number) => {
    setTableRows(prev => [...prev, ...Array.from({ length: count }, () => makeDraft())]);
  };

  const removeTableRow = (id: string) => {
    setTableRows(prev => (prev.length <= 1 ? prev : prev.filter(r => r.id !== id)));
  };

  const getActiveWorkersPayload = (): WorkerDraft[] => {
    if (mode === 'single') {
      return singleWorker.full_name.trim() ? [singleWorker] : [];
    }
    if (mode === 'table') {
      return tableRows.filter(
        r =>
          r.full_name.trim() ||
          r.emergency_contact_name.trim() ||
          r.emergency_contact_phone.trim()
      );
    }
    return parsedImportRows.filter(
      r =>
        r.full_name.trim() ||
        r.emergency_contact_name.trim() ||
        r.emergency_contact_phone.trim()
    );
  };

  const activeWorkers = getActiveWorkersPayload();
  const canSubmit =
    !isSubmitting &&
    consentConfirmed &&
    contactConsentConfirmed &&
    safetyOfficerPhone.trim().length > 0 &&
    activeWorkers.length > 0;

  const submitWorkers = async (keepOpenForNext: boolean) => {
    if (!safetyOfficerPhone.trim()) {
      showToast(
        lang === 'bm'
          ? 'Sila isi nombor telefon pegawai keselamatan tapak.'
          : 'Please enter the safety officer phone number.',
        'error'
      );
      return;
    }
    if (!consentConfirmed || !contactConsentConfirmed) {
      showToast(
        lang === 'bm'
          ? 'Sila tandakan kedua-dua pengesahan persetujuan PDPA.'
          : 'Please tick both PDPA consent confirmations.',
        'error'
      );
      return;
    }

    const payloadWorkers = getActiveWorkersPayload();
    if (payloadWorkers.length === 0) {
      showToast(
        lang === 'bm'
          ? 'Sila masukkan sekurang-kurangnya seorang pekerja.'
          : 'Please enter at least one worker.',
        'error'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/organizations/${org.id}/workers/batch`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({
          workers: payloadWorkers.map(({ id: _id, ...rest }) => rest),
          autoApprove,
          consentConfirmed: true,
          contactConsentConfirmed: true,
          defaults: {
            safety_officer_name: safetyOfficerName.trim(),
            safety_officer_phone: safetyOfficerPhone.trim(),
            site_location: defaultSiteLocation.trim()
          }
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(
          data.error || (lang === 'bm' ? 'Gagal menambah pekerja.' : 'Failed to add workers.'),
          'error'
        );
        return;
      }

      const results: BatchResultItem[] = data.results || [];
      const approvedCount = results.filter(r => r.status === 'approved').length;

      if (keepOpenForNext && mode === 'single') {
        const item = results[0];
        if (item && item.status === 'error') {
          showToast(item.error || 'Worker validation failed', 'error');
          return;
        }
        setSessionAddedPins(prev => [
          {
            name: item?.full_name || singleWorker.full_name.trim(),
            pin: item?.pin,
            status: item?.status || 'approved'
          },
          ...prev
        ]);
        showToast(
          item?.pin
            ? (lang === 'bm'
                ? `${item.full_name} ditambah (PIN: ${item.pin})`
                : `Added ${item.full_name} (PIN: ${item.pin})`)
            : (lang === 'bm'
                ? `${item?.full_name || 'Pekerja'} disimpan ke semakan`
                : `Saved ${item?.full_name || 'worker'} to review queue`),
          'success'
        );
        setSingleWorker(makeDraft());
        setShowOptionalSingle(false);
        await onSuccess(approvedCount);
        setTimeout(() => fullNameInputRef.current?.focus(), 60);
        return;
      }

      if (results.length === 1 && results[0]?.status === 'error') {
        showToast(results[0].error || 'Worker validation failed', 'error');
        return;
      }

      if (results.length === 1 && data.succeeded === 1) {
        const item = results[0];
        showToast(
          item.pin
            ? (lang === 'bm'
                ? `${item.full_name} berjaya diaktifkan! PIN: ${item.pin}`
                : `${item.full_name} activated! PIN: ${item.pin}`)
            : (lang === 'bm'
                ? `${item.full_name} berjaya disimpan!`
                : `${item.full_name} saved successfully!`),
          'success'
        );
        await onSuccess(approvedCount);
        onClose();
        return;
      }

      await onSuccess(approvedCount);
      setBatchSummary({
        total: data.total ?? results.length,
        succeeded: data.succeeded ?? 0,
        failed: data.failed ?? 0,
        results
      });
    } catch {
      showToast(
        lang === 'bm' ? 'Ralat rangkaian semasa menyimpan pekerja.' : 'Network error while saving workers.',
        'error'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="w-full max-w-5xl liquid-glass-strong rounded-3xl border border-white/20 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center shrink-0">
              <UserPlus size={20} className="text-amber-400" />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-black text-white truncate">
                {lang === 'bm' ? `Tambah Pekerja — ${org.name}` : `Add Workers — ${org.name}`}
              </h3>
              <p className="text-xs text-white/60 truncate">
                {lang === 'bm'
                  ? 'Isi butiran lalai sekali sahaja, kemudian tambah seorang demi seorang, jadual pantas, atau tampal Excel/CSV.'
                  : 'Set site defaults once, then add workers individually, via fast table, or paste straight from Excel/CSV.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/50 hover:text-white p-2 rounded-xl hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        {batchSummary ? (
          <div className="p-6 overflow-y-auto space-y-5 flex-1">
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
                <span className="text-[10px] font-mono uppercase text-white/50 block">
                  {lang === 'bm' ? 'Jumlah Diproses' : 'Total Processed'}
                </span>
                <span className="text-2xl font-black text-white">{batchSummary.total}</span>
              </div>
              <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-2xl p-4">
                <span className="text-[10px] font-mono uppercase text-emerald-300 block">
                  {lang === 'bm' ? 'Berjaya' : 'Succeeded'}
                </span>
                <span className="text-2xl font-black text-emerald-400">{batchSummary.succeeded}</span>
              </div>
              <div className="bg-red-500/10 border border-red-500/25 rounded-2xl p-4">
                <span className="text-[10px] font-mono uppercase text-red-300 block">
                  {lang === 'bm' ? 'Gagal / Ralat' : 'Failed'}
                </span>
                <span className="text-2xl font-black text-red-400">{batchSummary.failed}</span>
              </div>
            </div>

            <div className="border border-white/10 rounded-2xl overflow-hidden">
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-left text-xs text-white">
                  <thead className="bg-white/5 border-b border-white/10 text-[10px] font-mono uppercase text-white/60 sticky top-0">
                    <tr>
                      <th className="py-3 px-4">#</th>
                      <th className="py-3 px-4">{lang === 'bm' ? 'Nama Pekerja' : 'Worker Name'}</th>
                      <th className="py-3 px-4">{lang === 'bm' ? 'Status' : 'Status'}</th>
                      <th className="py-3 px-4">{lang === 'bm' ? 'PIN Pelekat / Nota' : 'Sticker PIN / Note'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {batchSummary.results.map(r => (
                      <tr key={`${r.rowIndex}_${r.full_name}`}>
                        <td className="py-2.5 px-4 font-mono text-white/50">{r.rowIndex + 1}</td>
                        <td className="py-2.5 px-4 font-bold">{r.full_name}</td>
                        <td className="py-2.5 px-4">
                          {r.status === 'approved' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                              <CheckCircle2 size={12} /> {lang === 'bm' ? 'Aktif + QR' : 'Active + QR'}
                            </span>
                          )}
                          {r.status === 'pending' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                              {lang === 'bm' ? 'Menunggu Semakan' : 'Pending Review'}
                            </span>
                          )}
                          {r.status === 'error' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 text-[10px] font-bold">
                              <AlertCircle size={12} /> {lang === 'bm' ? 'Gagal' : 'Error'}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4">
                          {r.pin ? (
                            <span className="font-mono font-bold text-amber-300 inline-flex items-center gap-1.5">
                              <QrCode size={13} /> {r.pin}
                            </span>
                          ) : (
                            <span className={r.status === 'error' ? 'text-red-300' : 'text-white/60'}>
                              {r.error || (lang === 'bm' ? 'Dalam barisan semakan' : 'Queued for review')}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs px-6 py-3 rounded-2xl shadow-lg transition cursor-pointer"
              >
                {lang === 'bm' ? 'Selesai & Lihat Senarai Pekerja' : 'Done & View Workers'}
              </button>
            </div>
          </div>
        ) : (
          <div className="p-6 overflow-y-auto space-y-5 flex-1">
            {/* Shared Defaults Strip */}
            <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase font-bold text-amber-300">
                  {lang === 'bm'
                    ? 'Tetapan Lalai Tapak (Guna Untuk Semua Pekerja)'
                    : 'Shared Site Defaults (Applied to All Workers)'}
                </span>
                <span className="text-[10px] text-white/50">
                  {lang === 'bm' ? 'Isi sekali sahaja' : 'Type once'}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-[10px] text-white/60 font-semibold block mb-1">
                    {lang === 'bm' ? 'Nama Pegawai Keselamatan' : 'Safety Officer Name'}
                  </label>
                  <input
                    type="text"
                    value={safetyOfficerName}
                    onChange={e => setSafetyOfficerName(e.target.value)}
                    placeholder={lang === 'bm' ? 'cth. En. Razak (HSE)' : 'e.g. Mr. Razak (HSE)'}
                    className="w-full bg-slate-900/80 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-white/30 focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-white/60 font-semibold block mb-1">
                    {lang === 'bm' ? 'Telefon Pegawai Keselamatan *' : 'Safety Officer Phone *'}
                  </label>
                  <input
                    type="text"
                    value={safetyOfficerPhone}
                    onChange={e => setSafetyOfficerPhone(e.target.value)}
                    placeholder="012-3456789"
                    className="w-full bg-slate-900/80 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-white/30 focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-white/60 font-semibold block mb-1">
                    {lang === 'bm' ? 'Lokasi Tapak Lalai (Pilihan)' : 'Default Site Location (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={defaultSiteLocation}
                    onChange={e => setDefaultSiteLocation(e.target.value)}
                    placeholder={lang === 'bm' ? 'cth. Tapak Bina B, KL' : 'e.g. Site B, Shah Alam'}
                    className="w-full bg-slate-900/80 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-white/30 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>
            </div>

            {/* Mode Switcher Tabs */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setMode('single')}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                  mode === 'single'
                    ? 'bg-amber-500 text-slate-950 font-black shadow'
                    : 'bg-white/5 text-white/70 hover:text-white border border-white/10'
                }`}
              >
                <UserPlus size={14} />
                <span>{lang === 'bm' ? 'Masuk Pantas (Seorang)' : 'Quick Entry (1-by-1)'}</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('table')}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                  mode === 'table'
                    ? 'bg-amber-500 text-slate-950 font-black shadow'
                    : 'bg-white/5 text-white/70 hover:text-white border border-white/10'
                }`}
              >
                <Table2 size={14} />
                <span>{lang === 'bm' ? 'Jadual Pantas (Berbilang)' : 'Quick Table (Multi-Row)'}</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('import')}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                  mode === 'import'
                    ? 'bg-amber-500 text-slate-950 font-black shadow'
                    : 'bg-white/5 text-white/70 hover:text-white border border-white/10'
                }`}
              >
                <FileSpreadsheet size={14} />
                <span>{lang === 'bm' ? 'Tampal Excel / CSV' : 'Paste Excel / CSV'}</span>
              </button>
            </div>

            {/* MODE 1: QUICK ENTRY (1-BY-1) */}
            {mode === 'single' && (
              <div className="space-y-4">
                {sessionAddedPins.length > 0 && (
                  <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-2xl px-4 py-2.5 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-emerald-300">
                      {lang === 'bm'
                        ? `Ditambah sesi ini (${sessionAddedPins.length}):`
                        : `Added this session (${sessionAddedPins.length}):`}
                    </span>
                    {sessionAddedPins.slice(0, 6).map((p, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 rounded-lg bg-slate-950/60 border border-emerald-500/30 text-emerald-200 font-mono text-[11px]"
                      >
                        {p.name} {p.pin ? `· ${p.pin}` : ''}
                      </span>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-white/80 block mb-1.5">
                      {lang === 'bm' ? 'Nama Penuh Pekerja *' : 'Worker Full Name *'}
                    </label>
                    <input
                      ref={fullNameInputRef}
                      type="text"
                      value={singleWorker.full_name}
                      onChange={e => setSingleWorker(prev => ({ ...prev, full_name: e.target.value }))}
                      placeholder={lang === 'bm' ? 'cth. Ahmad Bin Ali' : 'e.g. Ahmad Bin Ali'}
                      className="w-full bg-white/10 border border-white/20 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-white/80 block mb-1.5">
                      {lang === 'bm' ? 'Jenis Darah' : 'Blood Type'}
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {BLOOD_TYPES.map(bt => (
                        <button
                          key={bt}
                          type="button"
                          onClick={() => setSingleWorker(prev => ({ ...prev, blood_type: bt }))}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                            singleWorker.blood_type === bt
                              ? 'bg-red-600 text-white shadow'
                              : 'bg-white/10 text-white/70 hover:bg-white/15'
                          }`}
                        >
                          {bt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-white/80 block mb-1.5">
                      {lang === 'bm' ? 'Nama Waris / Kontak Kecemasan *' : 'Emergency Contact Name *'}
                    </label>
                    <input
                      type="text"
                      value={singleWorker.emergency_contact_name}
                      onChange={e =>
                        setSingleWorker(prev => ({ ...prev, emergency_contact_name: e.target.value }))
                      }
                      placeholder={lang === 'bm' ? 'cth. Siti Binti Hassan' : 'e.g. Siti Binti Hassan'}
                      className="w-full bg-white/10 border border-white/20 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-white/80 block mb-1.5">
                      {lang === 'bm' ? 'Telefon Kontak Kecemasan *' : 'Emergency Contact Phone *'}
                    </label>
                    <input
                      type="text"
                      value={singleWorker.emergency_contact_phone}
                      onChange={e =>
                        setSingleWorker(prev => ({ ...prev, emergency_contact_phone: e.target.value }))
                      }
                      placeholder="012-3456789"
                      className="w-full bg-white/10 border border-white/20 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-white/70 block mb-1.5">
                    {lang === 'bm' ? 'Hubungan Waris (Pilihan)' : 'Relationship (Optional)'}
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {RELATIONSHIPS.map(rel => (
                      <button
                        key={rel}
                        type="button"
                        onClick={() =>
                          setSingleWorker(prev => ({ ...prev, emergency_contact_relationship: rel }))
                        }
                        className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                          singleWorker.emergency_contact_relationship === rel
                            ? 'bg-amber-500 text-slate-950 font-bold'
                            : 'bg-white/10 text-white/70 hover:bg-white/15'
                        }`}
                      >
                        {rel}
                      </button>
                    ))}
                    <input
                      type="text"
                      value={singleWorker.emergency_contact_relationship}
                      onChange={e =>
                        setSingleWorker(prev => ({
                          ...prev,
                          emergency_contact_relationship: e.target.value
                        }))
                      }
                      placeholder={lang === 'bm' ? 'Lain-lain...' : 'Custom...'}
                      className="bg-white/10 border border-white/15 rounded-lg px-3 py-1 text-xs text-white placeholder-white/30 focus:outline-none focus:border-amber-400 w-36"
                    />
                  </div>
                </div>

                {/* Collapsible optional medical/worksite details */}
                <div className="border border-white/10 rounded-2xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowOptionalSingle(v => !v)}
                    className="w-full px-4 py-2.5 bg-white/5 hover:bg-white/10 flex items-center justify-between text-xs font-bold text-white/80 cursor-pointer"
                  >
                    <span>
                      {lang === 'bm'
                        ? 'Butiran Perubatan & Tapak Tambahan (Pilihan — Telefon Pekerja, Alahan, Penyakit, Kenderaan)'
                        : 'Optional Medical & Worksite Details (Worker Phone, Allergies, Conditions, Vehicle)'}
                    </span>
                    {showOptionalSingle ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>

                  {showOptionalSingle && (
                    <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-3 bg-white/[0.03]">
                      <div>
                        <label className="text-[10px] text-white/60 block mb-1">
                          {lang === 'bm' ? 'Telefon Pekerja' : 'Worker Phone'}
                        </label>
                        <input
                          type="text"
                          value={singleWorker.worker_phone}
                          onChange={e => setSingleWorker(p => ({ ...p, worker_phone: e.target.value }))}
                          placeholder="013-0000000"
                          className="w-full bg-white/10 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-white/60 block mb-1">
                          {lang === 'bm' ? 'Alahan Ubat / Makanan' : 'Allergies'}
                        </label>
                        <input
                          type="text"
                          value={singleWorker.allergies}
                          onChange={e => setSingleWorker(p => ({ ...p, allergies: e.target.value }))}
                          placeholder={lang === 'bm' ? 'Tiada / Penicillin' : 'None / Penicillin'}
                          className="w-full bg-white/10 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-white/60 block mb-1">
                          {lang === 'bm' ? 'Penyakit Kronik' : 'Medical Conditions'}
                        </label>
                        <input
                          type="text"
                          value={singleWorker.conditions}
                          onChange={e => setSingleWorker(p => ({ ...p, conditions: e.target.value }))}
                          placeholder={lang === 'bm' ? 'Asma / Diabetes' : 'Asthma / Diabetes'}
                          className="w-full bg-white/10 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-white/60 block mb-1">
                          {lang === 'bm' ? 'Ubatan Semasa' : 'Medications'}
                        </label>
                        <input
                          type="text"
                          value={singleWorker.medications}
                          onChange={e => setSingleWorker(p => ({ ...p, medications: e.target.value }))}
                          className="w-full bg-white/10 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-white/60 block mb-1">
                          {lang === 'bm' ? 'Lokasi Tapak Khusus' : 'Site Location Override'}
                        </label>
                        <input
                          type="text"
                          value={singleWorker.site_location}
                          onChange={e => setSingleWorker(p => ({ ...p, site_location: e.target.value }))}
                          placeholder={defaultSiteLocation || 'Site A'}
                          className="w-full bg-white/10 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-white/60 block mb-1">
                          {lang === 'bm' ? 'Jentera / No. Plat' : 'Equipment / Vehicle Plate'}
                        </label>
                        <input
                          type="text"
                          value={singleWorker.vehicle_plate}
                          onChange={e => setSingleWorker(p => ({ ...p, vehicle_plate: e.target.value }))}
                          placeholder="e.g. Excavator / VAA 1234"
                          className="w-full bg-white/10 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* MODE 2: QUICK TABLE (MULTI-ROW) */}
            {mode === 'table' && (
              <div className="space-y-3">
                <div className="border border-white/10 rounded-2xl overflow-x-auto">
                  <table className="w-full text-left text-xs text-white min-w-[780px]">
                    <thead className="bg-white/5 border-b border-white/10 text-[10px] font-mono uppercase text-white/60">
                      <tr>
                        <th className="py-2.5 px-3 w-8">#</th>
                        <th className="py-2.5 px-2">{lang === 'bm' ? 'Nama Penuh *' : 'Full Name *'}</th>
                        <th className="py-2.5 px-2 w-24">{lang === 'bm' ? 'Darah' : 'Blood'}</th>
                        <th className="py-2.5 px-2">{lang === 'bm' ? 'Nama Waris *' : 'Contact Name *'}</th>
                        <th className="py-2.5 px-2 w-36">{lang === 'bm' ? 'Tel Waris *' : 'Contact Phone *'}</th>
                        <th className="py-2.5 px-2">{lang === 'bm' ? 'Alahan' : 'Allergies'}</th>
                        <th className="py-2.5 px-2">{lang === 'bm' ? 'Tapak' : 'Site'}</th>
                        <th className="py-2.5 px-2 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {tableRows.map((row, idx) => (
                        <tr key={row.id}>
                          <td className="py-2 px-3 font-mono text-white/40">{idx + 1}</td>
                          <td className="py-2 px-2">
                            <input
                              type="text"
                              value={row.full_name}
                              onChange={e => updateTableRow(row.id, 'full_name', e.target.value)}
                              placeholder="Ahmad Bin Ali"
                              className="w-full bg-white/10 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <select
                              value={row.blood_type}
                              onChange={e => updateTableRow(row.id, 'blood_type', e.target.value)}
                              className="w-full bg-slate-900 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white"
                            >
                              {BLOOD_TYPES.map(bt => (
                                <option key={bt} value={bt}>
                                  {bt}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="text"
                              value={row.emergency_contact_name}
                              onChange={e =>
                                updateTableRow(row.id, 'emergency_contact_name', e.target.value)
                              }
                              placeholder="Siti"
                              className="w-full bg-white/10 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="text"
                              value={row.emergency_contact_phone}
                              onChange={e =>
                                updateTableRow(row.id, 'emergency_contact_phone', e.target.value)
                              }
                              placeholder="012-3456789"
                              className="w-full bg-white/10 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="text"
                              value={row.allergies}
                              onChange={e => updateTableRow(row.id, 'allergies', e.target.value)}
                              placeholder={lang === 'bm' ? 'Tiada' : 'None'}
                              className="w-full bg-white/10 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="text"
                              value={row.site_location}
                              onChange={e => updateTableRow(row.id, 'site_location', e.target.value)}
                              placeholder={defaultSiteLocation || 'Site'}
                              className="w-full bg-white/10 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400"
                            />
                          </td>
                          <td className="py-2 px-2 text-center">
                            <button
                              type="button"
                              onClick={() => removeTableRow(row.id)}
                              disabled={tableRows.length <= 1}
                              className="text-white/40 hover:text-red-400 disabled:opacity-20 p-1 cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => addTableRows(1)}
                    className="bg-white/10 hover:bg-white/15 text-white text-xs font-bold px-3.5 py-2 rounded-xl border border-white/15 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus size={14} /> {lang === 'bm' ? 'Tambah 1 Baris' : 'Add Row'}
                  </button>
                  <button
                    type="button"
                    onClick={() => addTableRows(5)}
                    className="bg-white/10 hover:bg-white/15 text-amber-300 text-xs font-bold px-3.5 py-2 rounded-xl border border-amber-500/25 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus size={14} /> {lang === 'bm' ? 'Tambah 5 Baris' : 'Add 5 Rows'}
                  </button>
                </div>
              </div>
            )}

            {/* MODE 3: PASTE EXCEL / CSV */}
            {mode === 'import' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-white/70">
                    {lang === 'bm'
                      ? 'Salin baris terus daripada Excel / Google Sheets atau muat naik fail CSV. Susunan lajur: Nama Penuh, Darah, Nama Waris, Tel Waris, Hubungan, Alahan, Penyakit, Tel Pekerja, Tapak.'
                      : 'Copy & paste rows straight from Excel / Google Sheets or upload a CSV file. Columns: Full Name, Blood Type, Contact Name, Contact Phone, Relationship, Allergies, Conditions, Worker Phone, Site.'}
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleDownloadTemplate}
                      className="bg-white/10 hover:bg-white/15 text-emerald-300 text-xs font-bold px-3.5 py-2 rounded-xl border border-emerald-500/25 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download size={14} />
                      <span>{lang === 'bm' ? 'Muat Turun Templat CSV' : 'Download CSV Template'}</span>
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,.tsv,.txt"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="bg-white/10 hover:bg-white/15 text-white text-xs font-bold px-3.5 py-2 rounded-xl border border-white/15 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload size={14} />
                      <span>{lang === 'bm' ? 'Muat Naik Fail CSV' : 'Upload CSV File'}</span>
                    </button>
                  </div>
                </div>

                <textarea
                  rows={5}
                  value={rawImportText}
                  onChange={e => parseImportedContent(e.target.value)}
                  placeholder={
                    'Ahmad Bin Ali\tO+\tSiti Binti Hassan\t012-3456789\tSpouse\tNone\nMuthu Kumar\tA+\tDevi\t019-2223344\tSpouse\tPenicillin'
                  }
                  className="w-full bg-slate-950/70 border border-white/15 rounded-2xl p-3.5 text-xs font-mono text-white placeholder-white/25 focus:outline-none focus:border-amber-400"
                />

                {parsedImportRows.length > 0 && (
                  <div className="border border-white/10 rounded-2xl overflow-hidden">
                    <div className="bg-white/5 px-4 py-2 text-xs font-bold text-white/80 flex justify-between">
                      <span>
                        {lang === 'bm'
                          ? `Pratonton (${parsedImportRows.length} baris dikesan)`
                          : `Preview (${parsedImportRows.length} rows detected)`}
                      </span>
                    </div>
                    <div className="max-h-48 overflow-y-auto">
                      <table className="w-full text-left text-xs text-white">
                        <thead className="bg-white/5 border-b border-white/10 text-[10px] font-mono uppercase text-white/50">
                          <tr>
                            <th className="py-2 px-3">#</th>
                            <th className="py-2 px-3">{lang === 'bm' ? 'Nama' : 'Name'}</th>
                            <th className="py-2 px-3">{lang === 'bm' ? 'Darah' : 'Blood'}</th>
                            <th className="py-2 px-3">{lang === 'bm' ? 'Waris' : 'Emergency Contact'}</th>
                            <th className="py-2 px-3">{lang === 'bm' ? 'Status' : 'Check'}</th>
                            <th className="py-2 px-3"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {parsedImportRows.map((row, idx) => {
                            const rowValid =
                              row.full_name.trim().length > 0 &&
                              row.emergency_contact_name.trim().length > 0 &&
                              row.emergency_contact_phone.trim().length > 0;
                            return (
                              <tr key={row.id}>
                                <td className="py-2 px-3 font-mono text-white/40">{idx + 1}</td>
                                <td className="py-2 px-3 font-bold">{row.full_name || '—'}</td>
                                <td className="py-2 px-3 font-mono text-red-300">{row.blood_type}</td>
                                <td className="py-2 px-3">
                                  {row.emergency_contact_name || '—'} ({row.emergency_contact_phone || '—'})
                                </td>
                                <td className="py-2 px-3">
                                  {rowValid ? (
                                    <span className="text-emerald-400 font-bold text-[10px]">OK</span>
                                  ) : (
                                    <span className="text-red-400 font-bold text-[10px]">
                                      {lang === 'bm' ? 'Tak Lengkap' : 'Incomplete'}
                                    </span>
                                  )}
                                </td>
                                <td className="py-2 px-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setParsedImportRows(prev => prev.filter(p => p.id !== row.id))
                                    }
                                    className="text-white/40 hover:text-red-400 p-1 cursor-pointer"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* PDPA Consent & Activation Options */}
            <div className="bg-amber-500/5 border border-amber-500/20 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                <ShieldCheck size={15} />
                <span>
                  {lang === 'bm'
                    ? 'Pengesahan Persetujuan PDPA & Pengaktifan'
                    : 'Explicit PDPA Consent & Activation'}
                </span>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-white/85 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentConfirmed}
                  onChange={e => setConsentConfirmed(e.target.checked)}
                  className="mt-0.5 rounded accent-amber-500"
                />
                <span>
                  {lang === 'bm'
                    ? 'Saya mengesahkan bahawa pekerja telah memberi persetujuan lisan/bertulis di bawah PDPA untuk menyimpan maklumat perubatan kecemasan mereka.'
                    : 'I confirm that each worker has given explicit verbal/written PDPA consent to store and display their emergency medical profile.'}
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-xs text-white/85 cursor-pointer">
                <input
                  type="checkbox"
                  checked={contactConsentConfirmed}
                  onChange={e => setContactConsentConfirmed(e.target.checked)}
                  className="mt-0.5 rounded accent-amber-500"
                />
                <span>
                  {lang === 'bm'
                    ? 'Saya mengesahkan kebenaran untuk memaparkan nombor waris kecemasan dan pegawai keselamatan tapak pada halaman QR kecemasan.'
                    : 'I confirm permission to display the emergency contact and site safety officer details on the emergency QR page.'}
                </span>
              </label>

              <label className="flex items-center gap-2.5 text-xs text-emerald-300 font-semibold pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoApprove}
                  onChange={e => setAutoApprove(e.target.checked)}
                  className="rounded accent-emerald-500"
                />
                <span>
                  {lang === 'bm'
                    ? 'Luluskan & jana pelekat QR dengan serta-merta (nyahanda untuk hantar ke Barisan Semakan)'
                    : 'Approve & generate QR stickers immediately (uncheck to send to Review Queue instead)'}
                </span>
              </label>
            </div>
          </div>
        )}

        {/* Footer */}
        {!batchSummary && (
          <div className="px-6 py-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0 bg-white/[0.03]">
            <span className="text-xs text-white/50">
              {activeWorkers.length > 0
                ? (lang === 'bm'
                    ? `${activeWorkers.length} pekerja sedia untuk disimpan`
                    : `${activeWorkers.length} worker(s) ready to submit`)
                : (lang === 'bm'
                    ? 'Masukkan butiran pekerja untuk meneruskan'
                    : 'Enter worker details to continue')}
            </span>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer"
              >
                {lang === 'bm' ? 'Tutup' : 'Cancel'}
              </button>

              {mode === 'single' && (
                <button
                  type="button"
                  disabled={!canSubmit}
                  onClick={() => submitWorkers(true)}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-black text-white flex items-center gap-1.5 transition cursor-pointer"
                >
                  {isSubmitting ? <RefreshCw size={14} className="animate-spin" /> : <Plus size={14} />}
                  <span>
                    {lang === 'bm' ? 'Simpan & Tambah Lagi' : 'Save & Add Another'}
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={!canSubmit}
                onClick={() => submitWorkers(false)}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-xs font-black text-slate-950 flex items-center gap-1.5 shadow-lg transition cursor-pointer"
              >
                {isSubmitting ? <RefreshCw size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                <span>
                  {mode === 'single'
                    ? (lang === 'bm' ? 'Simpan & Selesai' : 'Save & Finish')
                    : (lang === 'bm'
                        ? `Simpan ${activeWorkers.length} Pekerja`
                        : `Save ${activeWorkers.length} Worker(s)`)}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
