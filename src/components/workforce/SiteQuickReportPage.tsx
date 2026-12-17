import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Globe,
  Lock,
  ShieldAlert,
  ArrowLeft,
  HardHat,
  Wrench,
  Flame,
  Leaf,
  Ban,
  MoreHorizontal,
  HeartPulse,
} from 'lucide-react';
import type { Language } from '../../lib/translations';
import {
  ALLOWED_EVIDENCE_MIME_TYPES,
  MAX_EVIDENCE_FILE_BYTES,
  SAFETY_REPORT_CATEGORIES,
  SAFETY_REPORT_SEVERITIES,
  type SafetyReportCategory,
  type SafetyReportSeverity,
} from '../../../shared/workforceSafety';
import { CATEGORY_LABELS, SEVERITY_LABELS } from './types';

interface SiteQuickReportPageProps {
  siteCode: string;
  lang: Language;
  onToggleLanguage: () => void;
  onBackHome: () => void;
}

export function SiteQuickReportPage({
  siteCode,
  lang,
  onToggleLanguage,
  onBackHome,
}: SiteQuickReportPageProps) {
  const [siteInfo, setSiteInfo] = useState<{
    siteCode: string;
    siteName: string;
    address?: string | null;
    organizationName: string;
  } | null>(null);
  const [loadError, setLoadError] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  const [accessCode, setAccessCode] = useState('');
  const [category, setCategory] = useState<SafetyReportCategory>('unsafe_condition');
  const [severity, setSeverity] = useState<SafetyReportSeverity>('medium');
  const [reporterName, setReporterName] = useState('');
  const [reporterPhone, setReporterPhone] = useState('');
  const [description, setDescription] = useState('');
  const [immediateAction, setImmediateAction] = useState('');
  const [equipmentRef, setEquipmentRef] = useState('');
  const [files, setFiles] = useState<File[]>([]);

  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setIsLoading(true);
      setLoadError('');
      try {
        const res = await fetch(`/api/public/site-report/${encodeURIComponent(siteCode)}`, { cache: 'no-store' });
        const data = await res.json();
        if (!active) return;
        if (!res.ok || !data.success) {
          setLoadError(data.error || 'Site safety reporting page unavailable');
        } else {
          setSiteInfo(data.site);
        }
      } catch {
        if (active) setLoadError('Network error loading site details');
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [siteCode]);

  const handleFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = (Array.from(e.target.files || []) as File[]).slice(0, 3);
    const valid = picked.filter(
      (f) => ALLOWED_EVIDENCE_MIME_TYPES.includes(f.type as any) && f.size > 0 && f.size <= MAX_EVIDENCE_FILE_BYTES
    );
    setFiles(valid);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setSubmitError('');
    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/public/site-report/${encodeURIComponent(siteCode)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accessCode: accessCode.trim().toUpperCase(),
          category,
          reportedSeverity: severity,
          reporterName: reporterName.trim(),
          reporterPhone: reporterPhone.trim() || undefined,
          description: description.trim(),
          immediateAction: immediateAction.trim() || undefined,
          equipmentRef: equipmentRef.trim() || undefined,
          occurredAt: new Date().toISOString(),
          attachmentsMeta: files.map((f) => ({
            fileName: f.name,
            mimeType: f.type,
            fileSizeBytes: f.size,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setSubmitError(data.error || 'Failed to submit report');
        return;
      }

      const targets = Array.isArray(data.uploadTargets) ? data.uploadTargets : [];
      for (let i = 0; i < Math.min(files.length, targets.length); i++) {
        await fetch(targets[i].uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': files[i].type },
          body: files[i],
        });
      }

      setSubmittedRef(data.referenceCode);
    } catch {
      setSubmitError('Network error submitting report');
    } finally {
      setIsSubmitting(false);
    }
  };

  const categoryIcons: Record<SafetyReportCategory, React.ReactNode> = {
    accident_injury: <HeartPulse size={18} className="text-red-400" />,
    near_miss: <AlertTriangle size={18} className="text-amber-300" />,
    unsafe_condition: <HardHat size={18} className="text-amber-400" />,
    equipment_hazard: <Wrench size={18} className="text-sky-300" />,
    fire_electrical: <Flame size={18} className="text-orange-400" />,
    environmental: <Leaf size={18} className="text-emerald-400" />,
    procedure_violation: <Ban size={18} className="text-rose-400" />,
    other: <MoreHorizontal size={18} className="text-white/70" />,
  };

  return (
    <div className="min-h-screen px-4 py-6 max-w-lg mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBackHome}
          className="liquid-glass-pill px-3.5 py-2 rounded-full text-xs font-bold text-white/85 flex items-center gap-2 cursor-pointer hover:bg-white/10 transition"
        >
          <ArrowLeft size={13} className="text-[#FF2A2A]" />
          <img src="/logo.png" alt="JAGAMY" className="h-5 w-auto object-contain" />
          <span className="font-display font-extrabold tracking-tight">JAGAMY</span>
        </button>
        <button
          type="button"
          onClick={onToggleLanguage}
          className="liquid-glass-pill px-3.5 py-2 rounded-full text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer hover:bg-white/10 transition"
        >
          <Globe size={13} className="text-[#FF2A2A]" />
          <span>{lang === 'bm' ? 'EN' : 'BM'}</span>
        </button>
      </div>

      {isLoading ? (
        <div className="liquid-glass rounded-3xl border border-white/15 p-10 text-center text-xs text-white/60">
          {lang === 'bm' ? 'Memuatkan borang tapak...' : 'Loading site report form...'}
        </div>
      ) : loadError || !siteInfo ? (
        <div className="liquid-glass rounded-3xl border border-red-500/30 p-8 text-center space-y-3">
          <ShieldAlert size={34} className="mx-auto text-red-400" />
          <h2 className="text-lg font-black text-white">{lang === 'bm' ? 'Tapak Tidak Tersedia' : 'Site Unavailable'}</h2>
          <p className="text-xs text-white/65">{loadError}</p>
        </div>
      ) : submittedRef ? (
        <div className="liquid-glass rounded-3xl border border-emerald-500/35 p-8 text-center space-y-4">
          <CheckCircle2 size={44} className="mx-auto text-emerald-400" />
          <h2 className="text-2xl font-display font-black text-white">
            {lang === 'bm' ? 'Laporan Diterima!' : 'Report Received!'}
          </h2>
          <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/30 px-4 py-3">
            <p className="text-[11px] font-mono uppercase text-emerald-200">
              {lang === 'bm' ? 'Nombor Rujukan' : 'Reference ID'}
            </p>
            <p className="text-2xl font-mono font-black text-white mt-0.5">{submittedRef}</p>
          </div>
          <p className="text-xs text-white/70">
            {lang === 'bm'
              ? 'Laporan anda dihantar kepada Pegawai Keselamatan Tapak untuk semakan dan pengesahan.'
              : 'Your report has been sent to the Site Safety Officer for review and verification.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setSubmittedRef(null);
              setDescription('');
              setImmediateAction('');
              setEquipmentRef('');
              setFiles([]);
            }}
            className="bg-red-600 hover:bg-red-500 text-white font-bold text-xs px-5 py-2.5 rounded-2xl cursor-pointer"
          >
            {lang === 'bm' ? 'Hantar Laporan Lain' : 'Submit Another Report'}
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="liquid-glass rounded-3xl border border-white/15 p-6 space-y-4">
          <div className="space-y-1 border-b border-white/10 pb-4">
            <div className="flex items-center gap-2 text-red-400 text-xs font-mono font-bold">
              <AlertTriangle size={14} />
              <span>{siteInfo.organizationName}</span>
            </div>
            <h1 className="text-xl font-display font-black text-white">{siteInfo.siteName}</h1>
            <p className="text-xs font-mono text-white/50">{siteInfo.siteCode}{siteInfo.address ? ` · ${siteInfo.address}` : ''}</p>
          </div>

          <div className="rounded-2xl bg-red-600/15 border border-red-500/30 p-3 text-[11px] text-red-200">
            {lang === 'bm'
              ? 'Jika berlaku kecemasan mengancam nyawa atau kecederaan serius, hubungi 999 serta-merta sebelum mengisi borang ini.'
              : 'For life-threatening emergencies or serious injuries, call 999 immediately before filling out this report.'}
          </div>

          <div>
            <label className="block text-[11px] font-mono uppercase text-amber-300 mb-1 flex items-center gap-1">
              <Lock size={12} />
              <span>{lang === 'bm' ? 'Kod Akses Poster Tapak *' : 'Site Poster Access Code *'}</span>
            </label>
            <input
              type="text"
              required
              value={accessCode}
              onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
              placeholder="e.g. K9M4P2"
              className="w-full rounded-xl bg-slate-950/80 border border-amber-500/40 px-3.5 py-2.5 text-sm font-mono font-bold tracking-widest text-white uppercase"
            />
          </div>

          <div>
            <label className="block text-[11px] font-mono uppercase text-white/60 mb-1.5">
              {lang === 'bm' ? 'Kategori Laporan *' : 'Report Category *'}
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {SAFETY_REPORT_CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategory(c)}
                  className={`p-3 rounded-2xl border text-left text-xs font-bold transition cursor-pointer flex flex-col gap-1.5 ${
                    category === c
                      ? 'bg-red-600/25 border-red-500 text-white shadow-lg shadow-red-600/15'
                      : 'bg-white/[0.04] border-white/10 text-white/75 hover:bg-white/10'
                  }`}
                >
                  <span>{categoryIcons[c]}</span>
                  <span>{CATEGORY_LABELS[c][lang]}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                {lang === 'bm' ? 'Nama Anda *' : 'Your Name *'}
              </label>
              <input
                type="text"
                required
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                className="w-full rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                {lang === 'bm' ? 'No. Telefon (Pilihan)' : 'Phone (Optional)'}
              </label>
              <input
                type="tel"
                value={reporterPhone}
                onChange={(e) => setReporterPhone(e.target.value)}
                placeholder="012..."
                className="w-full rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
              {lang === 'bm' ? 'Tahap Keterukan' : 'Severity'}
            </label>
            <div className="grid grid-cols-4 gap-2">
              {SAFETY_REPORT_SEVERITIES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSeverity(s)}
                  className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                    severity === s ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-white/5 text-white/70 border-white/10'
                  }`}
                >
                  {SEVERITY_LABELS[s][lang]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
              {lang === 'bm' ? 'Apa Yang Berlaku / Lokasi Tepat *' : 'What Happened / Exact Location *'}
            </label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                {lang === 'bm' ? 'Tindakan Segera (Pilihan)' : 'Immediate Action (Optional)'}
              </label>
              <input
                type="text"
                value={immediateAction}
                onChange={(e) => setImmediateAction(e.target.value)}
                className="w-full rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                {lang === 'bm' ? 'Mesin / Peralatan (Pilihan)' : 'Equipment / Asset (Optional)'}
              </label>
              <input
                type="text"
                value={equipmentRef}
                onChange={(e) => setEquipmentRef(e.target.value)}
                className="w-full rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          <div>
            <label className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-white/25 bg-white/5 p-3 text-xs text-white/80 cursor-pointer">
              <Camera size={16} />
              <span>
                {files.length > 0
                  ? `${files.length} photo(s) attached`
                  : (lang === 'bm' ? 'Ambil / Muat Naik Foto Bukti (Maks 3)' : 'Take / Upload Evidence Photos (Max 3)')}
              </span>
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={handleFiles}
                className="hidden"
              />
            </label>
          </div>

          {submitError && (
            <div className="rounded-xl bg-red-500/20 border border-red-500/40 px-3 py-2 text-xs text-red-200">
              {submitError}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-red-600 hover:bg-red-500 text-white font-black text-sm py-3 rounded-2xl shadow-lg cursor-pointer disabled:opacity-50"
          >
            {isSubmitting
              ? (lang === 'bm' ? 'Menghantar Laporan...' : 'Submitting Report...')
              : (lang === 'bm' ? 'Hantar Laporan Keselamatan' : 'Submit Safety Report')}
          </button>
        </form>
      )}
    </div>
  );
}
