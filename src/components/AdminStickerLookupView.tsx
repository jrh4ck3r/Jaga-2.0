import React, { useState } from 'react';
import { 
  Search, 
  QrCode, 
  Download, 
  Printer, 
  Copy, 
  Check, 
  ExternalLink, 
  ShieldCheck, 
  ShieldOff, 
  AlertCircle, 
  CheckCircle2, 
  RefreshCw,
  Building2,
  User,
  ShoppingBag,
  Calendar,
  Lock
} from 'lucide-react';
import QRCode from 'qrcode';
import { Language, getT } from '../lib/translations';
import { StickerQrModal, StickerQrData } from './StickerQrModal';
import { B2CStickerCard, generateB2CStickerPrintHtml } from './B2CStickerCard';
import { db } from '../lib/db';

interface AdminStickerLookupViewProps {
  lang: Language;
  userId: string;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function AdminStickerLookupView({
  lang,
  userId,
  showToast
}: AdminStickerLookupViewProps) {
  const t = getT(lang);

  const [pinInput, setPinInput] = useState<string>('');
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [searchAttempted, setSearchAttempted] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [foundSticker, setFoundSticker] = useState<StickerQrData | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState<boolean>(false);
  const [copiedUrl, setCopiedUrl] = useState<boolean>(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [isGeneratingQr, setIsGeneratingQr] = useState<boolean>(false);

  // Generate QR image when sticker is found
  const generateQrImage = async (sticker: StickerQrData) => {
    setIsGeneratingQr(true);
    try {
      const fullUrl = sticker.scan_url?.startsWith('http')
        ? sticker.scan_url
        : `${window.location.origin}${sticker.scan_url || `/s/${sticker.pin}`}`;

      const url = await QRCode.toDataURL(fullUrl, {
        width: 480,
        margin: 2,
        color: {
          dark: '#070A12',
          light: '#ffffff'
        }
      });
      setQrDataUrl(url);
    } catch (err) {
      console.error('QR generation error:', err);
    } finally {
      setIsGeneratingQr(false);
    }
  };

  const handleLookup = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const raw = pinInput.trim();
    if (!raw) {
      setErrorMessage(lang === 'bm' ? 'Sila masukkan kod PIN pelekat.' : 'Please enter a sticker PIN.');
      return;
    }

    setErrorMessage('');
    setIsSearching(true);
    setSearchAttempted(true);
    setFoundSticker(null);
    setQrDataUrl('');

    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch('/api/admin/sticker-lookup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({ pin: raw })
      });

      const data = await res.json().catch(() => null);

      if (res.status === 429) {
        setErrorMessage(
          lang === 'bm'
            ? 'Kadar carian melebihi had (30 seminit). Sila tunggu sebentar.'
            : 'Rate limit exceeded (30 lookups per minute). Please wait a moment.'
        );
        return;
      }

      if (res.status === 404) {
        if (data?.error && (data.error.includes('PIN') || data.error.includes('pelekat') || data.error.includes('No sticker found'))) {
          setErrorMessage(t.noStickerFoundMsg);
        } else {
          setErrorMessage(
            lang === 'bm'
              ? 'Akses dinafikan atau laluan tidak dijumpai (404).'
              : 'Access denied or endpoint not found (404).'
          );
        }
        return;
      }

      if (res.ok && data?.success && data?.found && data?.sticker) {
        setFoundSticker(data.sticker);
        await generateQrImage(data.sticker);
        showToast(
          lang === 'bm' ? `Pelekat "${data.sticker.pin}" dijumpai!` : `Sticker "${data.sticker.pin}" found!`,
          'success'
        );
      } else {
        setErrorMessage(data?.error || t.noStickerFoundMsg);
      }
    } catch (err) {
      console.error('Sticker lookup client error:', err);
      setErrorMessage(lang === 'bm' ? 'Ralat rangkaian semasa carian.' : 'Network error during lookup.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (!foundSticker?.id) return;
    setIsUpdatingStatus(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/stickers/${foundSticker.id}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({ status: newStatus })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setFoundSticker(prev => prev ? { ...prev, status: newStatus } : null);
        showToast(
          lang === 'bm' 
            ? `Status pelekat dikemas kini ke: ${newStatus.toUpperCase()}` 
            : `Sticker status updated to: ${newStatus.toUpperCase()}`,
          'success'
        );
      } else {
        showToast(data.error || 'Failed to update status', 'error');
      }
    } catch (err) {
      console.error('Update sticker status error:', err);
      showToast('Network error updating status', 'error');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const fullScanUrl = foundSticker?.scan_url?.startsWith('http')
    ? foundSticker.scan_url
    : `${window.location.origin}${foundSticker?.scan_url || `/s/${foundSticker?.pin}`}`;

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(fullScanUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2500);
    showToast(lang === 'bm' ? 'Pautan imbasan disalin!' : 'Scan URL copied!', 'info');
  };

  const handleDownloadPng = () => {
    if (!qrDataUrl || !foundSticker) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `JAGA-${foundSticker.pin}-QR.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handlePrint = () => {
    if (!foundSticker) return;
    const printWindow = window.open('', '_blank', 'width=650,height=750');
    if (!printWindow) return;

    const isB2B = Boolean(foundSticker.organization?.name);

    if (!isB2B) {
      // B2C Personal Emergency QR Sticker
      printWindow.document.write(generateB2CStickerPrintHtml(foundSticker.pin, qrDataUrl));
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

    const workerName = (foundSticker.profile?.full_name || '').trim();
    const orgName = (foundSticker.organization?.name || '').trim();

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>JAGA QR Sticker - ${escapeHtml(foundSticker.pin)}</title>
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
            <div class="pin">${escapeHtml(foundSticker.pin)}</div>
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

  const status = foundSticker?.status || 'unclaimed';
  const isActivated = status === 'activated';
  const isDisabled = status === 'disabled';

  return (
    <div className="space-y-8 animate-fadeIn max-w-4xl mx-auto">
      {/* Header Banner */}
      <div className="liquid-glass rounded-3xl p-6 sm:p-8 border border-white/10 shadow-2xl relative overflow-hidden text-left">
        <div className="absolute top-0 right-0 w-80 h-80 bg-amber-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        
        <div className="relative z-10 space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-mono font-bold uppercase tracking-wider">
            <Lock size={12} />
            <span>{lang === 'bm' ? 'Alat Dalaman Pentadbir Sahaja' : 'Admin-Only Internal Tool'}</span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight flex items-center gap-3">
            <QrCode className="text-amber-400 shrink-0" size={32} />
            <span>{t.stickerLookupTitle}</span>
          </h2>

          <p className="text-sm text-white/70 max-w-2xl leading-relaxed">
            {t.stickerLookupSubtitle}
          </p>

          <p className="text-[11px] text-white/40 font-mono flex items-center gap-1.5 pt-1">
            <AlertCircle size={13} className="text-amber-400 shrink-0" />
            <span>{t.auditLoggedNotice}</span>
          </p>
        </div>
      </div>

      {/* Lookup Form */}
      <div className="liquid-glass-strong rounded-3xl p-6 sm:p-8 border border-white/15 shadow-2xl space-y-4 text-left">
        <form onSubmit={handleLookup} className="space-y-4">
          <label className="block text-xs font-mono font-bold text-white/80 uppercase tracking-wider">
            {lang === 'bm' ? 'Kod PIN Pelekat (cth: JGA-4K9W atau 4K9W)' : 'Sticker PIN Code (e.g. JGA-4K9W or 4K9W)'}
          </label>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <input
                type="text"
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  if (errorMessage) setErrorMessage('');
                }}
                placeholder={t.searchPinPlaceholder}
                autoFocus
                className="w-full bg-slate-950/80 border border-white/20 rounded-2xl py-4 pl-4 pr-12 text-lg font-mono font-bold text-amber-300 placeholder-white/30 focus:outline-none focus:border-amber-400 uppercase tracking-wider shadow-inner"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-white/30 font-mono text-xs">
                PIN
              </span>
            </div>

            <button
              type="submit"
              disabled={isSearching || !pinInput.trim()}
              className="bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-sm px-8 py-4 rounded-2xl shadow-xl transition flex items-center justify-center gap-2 cursor-pointer shrink-0 hover:scale-[1.02]"
            >
              {isSearching ? (
                <>
                  <RefreshCw size={18} className="animate-spin" />
                  <span>{lang === 'bm' ? 'Mencari...' : 'Searching...'}</span>
                </>
              ) : (
                <>
                  <Search size={18} />
                  <span>{t.searchPinBtn}</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Error / Not Found Message */}
        {errorMessage && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-4 flex items-center gap-3 text-red-300 text-xs font-semibold animate-fadeIn">
            <AlertCircle size={18} className="shrink-0 text-red-400" />
            <span>{errorMessage}</span>
          </div>
        )}
      </div>

      {/* Sticker Result Display Card */}
      {foundSticker && (
        <div className="liquid-glass-strong rounded-3xl p-6 sm:p-8 border border-emerald-500/30 shadow-2xl space-y-6 text-left animate-fadeIn">
          {/* Result Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-white/10 pb-5">
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-2xl font-mono font-black text-amber-400">
                  {foundSticker.pin}
                </span>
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
              <p className="text-xs text-white/50 font-mono mt-1">
                ID: {foundSticker.id} | {lang === 'bm' ? 'Dicipta' : 'Created'}: {new Date(foundSticker.created_at || '').toLocaleDateString(lang === 'bm' ? 'ms-MY' : 'en-US')}
              </p>
            </div>

            {/* Admin Status Actions */}
            <div className="flex items-center gap-2">
              {isActivated && (
                <button
                  onClick={() => handleStatusChange('disabled')}
                  disabled={isUpdatingStatus}
                  className="liquid-glass hover:bg-red-500/20 text-red-400 border border-red-500/30 px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                >
                  <ShieldOff size={14} />
                  <span>{isUpdatingStatus ? 'Updating...' : t.disableStickerBtn}</span>
                </button>
              )}

              {isDisabled && (
                <button
                  onClick={() => handleStatusChange('activated')}
                  disabled={isUpdatingStatus}
                  className="bg-emerald-500 hover:bg-emerald-600 text-slate-950 px-4 py-2 rounded-xl text-xs font-black shadow-lg transition flex items-center gap-1.5"
                >
                  <ShieldCheck size={14} />
                  <span>{isUpdatingStatus ? 'Updating...' : t.reenableStickerBtn}</span>
                </button>
              )}
            </div>
          </div>

          {/* QR Code and Quick Actions Layout */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            {/* QR Visual */}
            <div className="md:col-span-5 flex flex-col items-center justify-center p-4 bg-slate-950/60 rounded-3xl border border-white/10 text-center">
              {!foundSticker.organization?.name ? (
                <B2CStickerCard pin={foundSticker.pin} qrDataUrl={qrDataUrl} />
              ) : (
                <div className="bg-white p-4 rounded-2xl shadow-2xl border-4 border-slate-900 inline-block">
                  {isGeneratingQr ? (
                    <div className="w-48 h-48 flex flex-col items-center justify-center gap-2">
                      <RefreshCw size={24} className="animate-spin text-slate-800" />
                      <span className="text-xs font-mono text-slate-600">Generating QR...</span>
                    </div>
                  ) : qrDataUrl ? (
                    <img 
                      src={qrDataUrl} 
                      alt={`QR Code for ${foundSticker.pin}`} 
                      className="w-48 h-48 block rounded"
                    />
                  ) : (
                    <div className="w-48 h-48 flex items-center justify-center text-xs text-red-500">
                      Failed to render QR
                    </div>
                  )}
                </div>
              )}

              <div className="flex gap-2.5 mt-4 w-full justify-center">
                <button
                  onClick={handleDownloadPng}
                  disabled={!qrDataUrl}
                  className="bg-white hover:bg-slate-100 text-slate-950 font-bold text-xs py-2 px-3 rounded-xl shadow transition flex items-center gap-1.5 hover:scale-105"
                >
                  <Download size={13} />
                  <span>PNG</span>
                </button>

                <button
                  onClick={handlePrint}
                  disabled={!qrDataUrl}
                  className="liquid-glass hover:bg-white/10 text-white font-bold text-xs py-2 px-3 rounded-xl border border-white/20 transition flex items-center gap-1.5"
                >
                  <Printer size={13} />
                  <span>{lang === 'bm' ? 'Cetak' : 'Print'}</span>
                </button>
              </div>
            </div>

            {/* Metadata & Links Details */}
            <div className="md:col-span-7 space-y-4 text-xs">
              {/* Scan URL copy box */}
              <div className="bg-slate-950/80 border border-white/10 rounded-2xl p-3 space-y-1">
                <span className="text-[10px] font-mono text-white/50 uppercase block">
                  {lang === 'bm' ? 'Pautan Imbasan QR Fizikal (/s/:pin)' : 'Physical QR Scan URL (/s/:pin)'}
                </span>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-amber-400 truncate select-all">
                    {fullScanUrl}
                  </span>
                  <button
                    onClick={handleCopyUrl}
                    className="liquid-glass hover:bg-white/10 p-1.5 rounded-lg text-white transition shrink-0"
                    title="Copy URL"
                  >
                    {copiedUrl ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                  </button>
                </div>
              </div>

              {/* Linked Profile Card */}
              <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 space-y-1.5">
                <span className="text-[10px] font-mono text-white/50 uppercase flex items-center gap-1.5">
                  <User size={13} className="text-amber-400" />
                  <span>{lang === 'bm' ? 'Profil Pengguna / Pekerja Berpaut' : 'Linked User / Worker Profile'}</span>
                </span>

                {foundSticker.profile ? (
                  <div className="flex justify-between items-center gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-white">
                        {foundSticker.profile.full_name || foundSticker.profile.profile_label}
                      </h4>
                      {foundSticker.profile.site_location && (
                        <p className="text-[11px] text-white/50 font-mono">
                          {foundSticker.profile.site_location}
                        </p>
                      )}
                    </div>

                    <a
                      href={`/p/${foundSticker.profile.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bg-[#FF2A2A] hover:bg-red-600 text-white font-bold text-[11px] py-1.5 px-3 rounded-xl transition flex items-center gap-1 shrink-0"
                    >
                      <span>{lang === 'bm' ? 'Laman Kecemasan' : 'Emergency Page'}</span>
                      <ExternalLink size={12} />
                    </a>
                  </div>
                ) : (
                  <p className="text-white/40 italic">
                    {lang === 'bm' ? 'Belum dipautkan ke mana-mana profil (Pelekat Stok Baru).' : 'Not linked to any profile yet (New Stock Sticker).'}
                  </p>
                )}
              </div>

              {/* Organization Info (if B2B) */}
              {foundSticker.organization && (
                <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 space-y-1">
                  <span className="text-[10px] font-mono text-white/50 uppercase flex items-center gap-1.5">
                    <Building2 size={13} className="text-amber-400" />
                    <span>{lang === 'bm' ? 'Organisasi / Syarikat B2B' : 'Organization / B2B Client'}</span>
                  </span>
                  <p className="text-sm font-bold text-white">
                    {foundSticker.organization.name}
                  </p>
                  <p className="text-[11px] font-mono text-white/50 capitalize">
                    {foundSticker.organization.category?.replace(/_/g, ' ')}
                  </p>
                </div>
              )}

              {/* Order Info (if purchased via shop) */}
              {foundSticker.order && (
                <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 space-y-1">
                  <span className="text-[10px] font-mono text-white/50 uppercase flex items-center gap-1.5">
                    <ShoppingBag size={13} className="text-amber-400" />
                    <span>{lang === 'bm' ? 'Pesanan Pembelian' : 'Purchase Order'}</span>
                  </span>
                  <p className="text-xs font-mono text-white/80">
                    Order ID: {foundSticker.order.id?.slice(0, 8)}... | Status: <strong className="text-emerald-400 uppercase">{foundSticker.order.status}</strong>
                  </p>
                </div>
              )}

              {/* Activation Date */}
              {foundSticker.activated_at && (
                <div className="flex items-center gap-2 text-white/50 text-[11px] font-mono pt-1">
                  <Calendar size={13} />
                  <span>
                    {lang === 'bm' ? 'Tarikh Pengaktifan:' : 'Activated At:'} {new Date(foundSticker.activated_at).toLocaleString(lang === 'bm' ? 'ms-MY' : 'en-US')}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
