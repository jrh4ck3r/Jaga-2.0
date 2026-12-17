import React, { useState, useEffect } from 'react';
import { 
  X, 
  QrCode, 
  Download, 
  Printer, 
  Copy, 
  Check, 
  ExternalLink, 
  ShieldCheck, 
  ShieldOff, 
  AlertCircle,
  Building2,
  User,
  Clock,
  RefreshCw
} from 'lucide-react';
import QRCode from 'qrcode';
import { Language, getT } from '../lib/translations';
import { B2CStickerCard, generateB2CStickerPrintHtml } from './B2CStickerCard';

export interface StickerQrData {
  id?: string;
  pin: string;
  status?: string;
  activated_at?: string | null;
  created_at?: string;
  scan_url?: string;
  profile_id?: string | null;
  profile?: {
    id?: string;
    full_name?: string;
    profile_label?: string;
    site_location?: string;
    worker_phone?: string;
  } | null;
  organization?: {
    id?: string;
    name?: string;
    category?: string;
  } | null;
  order?: {
    id?: string;
    quantity?: number;
    status?: string;
  } | null;
}

interface StickerQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  sticker: StickerQrData | null;
  lang: Language;
  onStatusChange?: (stickerId: string, newStatus: string) => Promise<void>;
  isUpdatingStatus?: boolean;
}

export function StickerQrModal({
  isOpen,
  onClose,
  sticker,
  lang,
  onStatusChange,
  isUpdatingStatus = false
}: StickerQrModalProps) {
  const t = getT(lang);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedUrl, setCopiedUrl] = useState<boolean>(false);
  const [isGeneratingQr, setIsGeneratingQr] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen || !sticker) {
      setQrDataUrl('');
      return;
    }

    const generateQr = async () => {
      setIsGeneratingQr(true);
      try {
        const fullScanUrl = sticker.scan_url?.startsWith('http')
          ? sticker.scan_url
          : `${window.location.origin}${sticker.scan_url || `/s/${sticker.pin}`}`;

        const url = await QRCode.toDataURL(fullScanUrl, {
          width: 500,
          margin: 2,
          color: {
            dark: '#070A12',
            light: '#ffffff'
          }
        });
        setQrDataUrl(url);
      } catch (err) {
        console.error('Failed to generate sticker QR code:', err);
      } finally {
        setIsGeneratingQr(false);
      }
    };

    generateQr();
  }, [isOpen, sticker]);

  if (!isOpen || !sticker) return null;

  const fullScanUrl = sticker.scan_url?.startsWith('http')
    ? sticker.scan_url
    : `${window.location.origin}${sticker.scan_url || `/s/${sticker.pin}`}`;

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(fullScanUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2500);
  };

  const handleDownloadPng = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `JAGA-${sticker.pin}-QR.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const isB2B = Boolean(sticker.organization?.name);

  const handlePrint = () => {
    const printWindow = window.open('', '_blank', 'width=650,height=750');
    if (!printWindow) return;

    if (!isB2B) {
      // B2C Personal Emergency QR Sticker
      printWindow.document.write(generateB2CStickerPrintHtml(sticker.pin, qrDataUrl));
      printWindow.document.close();
      return;
    }

    // B2B Corporate Workforce QR Sticker (Completely preserved)
    const escapeHtml = (str: string) => {
      return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    };

    const workerName = (sticker.profile?.full_name || '').trim();
    const orgName = (sticker.organization?.name || '').trim();

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>JAGA QR Sticker - ${escapeHtml(sticker.pin)}</title>
          <style>
            @page { size: auto; margin: 15mm; }
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; text-align: center; color: #000; padding: 20px; }
            .sticker-card { border: 2px dashed #000; border-radius: 20px; padding: 24px; max-width: 320px; margin: 0 auto; box-sizing: border-box; text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: space-between; min-height: 380px; }
            .brand { font-size: 22px; font-weight: 900; letter-spacing: 2px; color: #dc2626; margin-bottom: 6px; text-transform: uppercase; line-height: 1; }
            .worker-name { font-size: 14px; font-weight: 800; color: #000; text-transform: uppercase; margin-bottom: 4px; line-height: 1.2; word-break: break-word; max-height: 2.5em; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
            .org-name { font-size: 11px; font-weight: 700; color: #374151; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 12px; line-height: 1.25; word-break: break-word; max-height: 2.6em; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
            .qr-img { width: 190px; height: 190px; display: block; margin: 0 auto 10px; }
            .pin { font-family: monospace; font-size: 16px; font-weight: 900; letter-spacing: 1.5px; color: #000; margin-bottom: 6px; line-height: 1; }
            .instruction { font-size: 9px; font-weight: 800; color: #4b5563; text-transform: uppercase; letter-spacing: 0.5px; }
          </style>
        </head>
        <body>
          <div class="sticker-card">
            <div class="brand">JAGA</div>
            ${workerName ? `<div class="worker-name">${escapeHtml(workerName)}</div>` : ''}
            ${orgName ? `<div class="org-name">${escapeHtml(orgName)}</div>` : ''}
            <img class="qr-img" src="${qrDataUrl}" alt="QR Code" />
            <div class="pin">${escapeHtml(sticker.pin)}</div>
            <div class="instruction">SCAN FOR EMERGENCY INFO</div>
          </div>
          <script>
            window.onload = function() {
              window.print();
              setTimeout(function() { window.close(); }, 500);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const status = sticker.status || 'unclaimed';
  const isActivated = status === 'activated';
  const isDisabled = status === 'disabled';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
      <div className="max-w-lg w-full liquid-glass-strong rounded-3xl p-6 sm:p-8 border border-white/20 shadow-2xl space-y-6 text-center my-8">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5 text-left">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center">
              <QrCode size={20} />
            </div>
            <div>
              <h3 className="text-base font-black text-white tracking-tight">
                {isB2B 
                  ? (lang === 'bm' ? 'Papar Kod QR Pekerja (B2B)' : 'Worker QR Code Display (B2B)')
                  : (lang === 'bm' ? 'Pelekat Kecemasan Peribadi (B2C)' : 'Personal Emergency QR Sticker (B2C)')}
              </h3>
              <p className="text-[11px] font-mono text-white/50">
                PIN: <strong className="text-amber-400 font-bold">{sticker.pin}</strong>
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-white/50 hover:text-white p-1 rounded-xl transition"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        {/* QR Code Container Card: B2C vs B2B */}
        <div className="relative inline-block mx-auto">
          {!isB2B ? (
            <B2CStickerCard pin={sticker.pin} qrDataUrl={qrDataUrl} />
          ) : (
            <div className="bg-white p-5 rounded-3xl shadow-2xl inline-block border-4 border-slate-900">
              {isGeneratingQr ? (
                <div className="w-56 h-56 flex flex-col items-center justify-center gap-3">
                  <RefreshCw size={28} className="animate-spin text-slate-800" />
                  <span className="text-xs font-mono text-slate-600 font-bold">Generating QR...</span>
                </div>
              ) : qrDataUrl ? (
                <img 
                  src={qrDataUrl} 
                  alt={`QR code for PIN ${sticker.pin}`} 
                  className="w-56 h-56 mx-auto block rounded-lg select-none" 
                />
              ) : (
                <div className="w-56 h-56 flex items-center justify-center text-xs text-red-500">
                  Failed to render QR
                </div>
              )}
            </div>
          )}

          {/* Status Badge overlay */}
          <div className="mt-3 flex justify-center items-center gap-2">
            <span className={`px-3 py-1 rounded-full text-xs font-mono font-bold uppercase tracking-wider ${
              isActivated 
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                : isDisabled 
                ? 'bg-red-500/20 text-red-400 border border-red-500/30' 
                : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
            }`}>
              {status}
            </span>
          </div>
        </div>

        {/* Scan URL Copy Box */}
        <div className="bg-white/[0.04] border border-white/10 rounded-2xl p-3.5 space-y-1.5 text-left">
          <div className="flex justify-between items-center text-[10px] font-mono text-white/50 uppercase">
            <span>{lang === 'bm' ? 'URL Imbasan Fizikal' : 'Physical Scan URL'}</span>
            <span className="text-white/40">/s/:pin</span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <input
              type="text"
              readOnly
              value={fullScanUrl}
              className="bg-transparent text-xs font-mono text-white/90 truncate w-full focus:outline-none select-all"
            />
            <button
              onClick={handleCopyUrl}
              className="liquid-glass hover:bg-white/10 px-3 py-1.5 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 transition shrink-0 border border-white/10"
              title="Copy URL"
            >
              {copiedUrl ? (
                <>
                  <Check size={14} className="text-emerald-400" />
                  <span className="text-emerald-400">{lang === 'bm' ? 'Disalin' : 'Copied'}</span>
                </>
              ) : (
                <>
                  <Copy size={14} />
                  <span>{lang === 'bm' ? 'Salin' : 'Copy'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Sticker & Profile Metadata Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left text-xs">
          {/* Linked Profile / Worker */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 space-y-1">
            <span className="text-[10px] font-mono text-white/50 uppercase flex items-center gap-1">
              <User size={12} /> {lang === 'bm' ? 'Profil Berpaut' : 'Linked Profile'}
            </span>
            <p className="font-bold text-white truncate">
              {sticker.profile?.full_name || sticker.profile?.profile_label || (
                <span className="text-white/40 italic">{lang === 'bm' ? 'Tiada profil' : 'Unlinked'}</span>
              )}
            </p>
            {sticker.profile?.id && (
              <a
                href={`/p/${sticker.profile.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] text-amber-400 hover:text-amber-300 font-bold inline-flex items-center gap-1 mt-1 transition"
              >
                <span>{lang === 'bm' ? 'Buka Laman Kecemasan' : 'Open Emergency Page'}</span>
                <ExternalLink size={11} />
              </a>
            )}
          </div>

          {/* Organization */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 space-y-1">
            <span className="text-[10px] font-mono text-white/50 uppercase flex items-center gap-1">
              <Building2 size={12} /> {lang === 'bm' ? 'Organisasi / B2B' : 'Organization'}
            </span>
            <p className="font-bold text-white truncate">
              {sticker.organization?.name || (
                <span className="text-white/40 italic">{lang === 'bm' ? 'Pelanggan Individu (B2C)' : 'Individual (B2C)'}</span>
              )}
            </p>
            {sticker.activated_at && (
              <p className="text-[10px] text-white/50 font-mono mt-1">
                {lang === 'bm' ? 'Aktif sejak' : 'Active since'}: {new Date(sticker.activated_at).toLocaleDateString(lang === 'bm' ? 'ms-MY' : 'en-US')}
              </p>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2.5 pt-2">
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={handleDownloadPng}
              disabled={!qrDataUrl}
              className="bg-white hover:bg-slate-100 text-slate-950 font-black text-xs py-3 px-4 rounded-2xl shadow-xl transition flex items-center justify-center gap-2 hover:scale-[1.02]"
            >
              <Download size={15} />
              <span>{t.downloadPngBtn}</span>
            </button>

            <button
              onClick={handlePrint}
              disabled={!qrDataUrl}
              className="liquid-glass hover:bg-white/10 text-white font-bold text-xs py-3 px-4 rounded-2xl border border-white/20 transition flex items-center justify-center gap-2"
            >
              <Printer size={15} />
              <span>{t.printStickerBtn}</span>
            </button>
          </div>

          {/* Admin Toggle Actions: Disable / Re-enable */}
          {onStatusChange && sticker.id && (
            <div className="pt-2 border-t border-white/10 flex justify-between items-center gap-3">
              {isActivated && (
                <button
                  onClick={() => onStatusChange(sticker.id!, 'disabled')}
                  disabled={isUpdatingStatus}
                  className="w-full liquid-glass hover:bg-red-500/20 text-red-400 font-bold text-xs py-2.5 px-4 rounded-xl border border-red-500/30 transition flex items-center justify-center gap-2"
                >
                  <ShieldOff size={14} />
                  <span>{isUpdatingStatus ? 'Memproses...' : t.disableStickerBtn}</span>
                </button>
              )}

              {isDisabled && (
                <button
                  onClick={() => onStatusChange(sticker.id!, 'activated')}
                  disabled={isUpdatingStatus}
                  className="w-full bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black text-xs py-2.5 px-4 rounded-xl shadow-lg transition flex items-center justify-center gap-2"
                >
                  <ShieldCheck size={14} />
                  <span>{isUpdatingStatus ? 'Memproses...' : t.reenableStickerBtn}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
