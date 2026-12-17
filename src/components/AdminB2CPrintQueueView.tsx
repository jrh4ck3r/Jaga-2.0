import React, { useState, useEffect, useMemo } from 'react';
import { 
  Printer, 
  CheckSquare, 
  Square, 
  RefreshCw, 
  Search, 
  Calendar, 
  ShoppingBag, 
  Layers, 
  CheckCircle2, 
  AlertCircle, 
  Eye, 
  X, 
  Filter, 
  RotateCcw,
  FileText,
  Clock,
  Sparkles
} from 'lucide-react';
import QRCode from 'qrcode';
import { Language, getT } from '../lib/translations';
import { db } from '../lib/db';
import { 
  B2CStickerCard, 
  generateB2CBatchStickerPrintHtml, 
  generateB2CStickerPrintHtml,
  B2CBatchStickerItem 
} from './B2CStickerCard';

export interface B2CQueueSticker {
  id: string;
  pin: string;
  status: string;
  print_status: 'unprinted' | 'printed';
  printed_at: string | null;
  batch_id: string | null;
  created_at: string;
  order_id: string | null;
  order_quantity: number;
  order_status: string | null;
  order_created_at: string | null;
  scan_url: string;
}

export interface B2CQueueCounts {
  unprinted: number;
  printed: number;
  today_unprinted: number;
  total: number;
}

interface AdminB2CPrintQueueViewProps {
  lang: Language;
  userId: string;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function AdminB2CPrintQueueView({
  lang,
  userId,
  showToast
}: AdminB2CPrintQueueViewProps) {
  const t = getT(lang);

  // Filter and view states
  const [activeTab, setActiveTab] = useState<'unprinted' | 'printed' | 'today' | 'all'>('unprinted');
  const [searchPin, setSearchPin] = useState<string>('');
  const [selectedOrderId, setSelectedOrderId] = useState<string>('all');
  const [selectedBatchFilter, setSelectedBatchFilter] = useState<string>('');
  
  // Data states
  const [stickers, setStickers] = useState<B2CQueueSticker[]>([]);
  const [counts, setCounts] = useState<B2CQueueCounts>({ unprinted: 0, printed: 0, today_unprinted: 0, total: 0 });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  
  // Batch identifier
  const [batchId, setBatchId] = useState<string>(() => generateNewBatchId());

  // Generation & Modal states
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState<boolean>(false);
  const [previewSticker, setPreviewSticker] = useState<{ pin: string; qrDataUrl: string } | null>(null);
  const [batchModalOpen, setBatchModalOpen] = useState<boolean>(false);
  const [generatedBatchItems, setGeneratedBatchItems] = useState<B2CBatchStickerItem[]>([]);

  function generateNewBatchId(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const randomSeq = String(Math.floor(Math.random() * 900) + 100);
    return `JAGA-B2C-${year}${month}${day}-${randomSeq}`;
  }

  // Load Print Queue from API
  const loadQueue = async () => {
    setIsLoading(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      let queryStatus = 'all';
      let isToday = 'false';

      if (activeTab === 'unprinted') {
        queryStatus = 'unprinted';
      } else if (activeTab === 'printed') {
        queryStatus = 'printed';
      } else if (activeTab === 'today') {
        queryStatus = 'unprinted';
        isToday = 'true';
      }

      const params = new URLSearchParams();
      params.set('status', queryStatus);
      if (isToday === 'true') params.set('today', 'true');
      if (searchPin.trim()) params.set('search', searchPin.trim());
      if (selectedOrderId !== 'all') params.set('order_id', selectedOrderId);
      if (selectedBatchFilter.trim()) params.set('batch_id', selectedBatchFilter.trim());

      const res = await fetch(`/api/admin/b2c-print-queue?${params.toString()}`, {
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        }
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: Failed to fetch queue`);
      }

      const data = await res.json();
      if (data.success) {
        setStickers(data.stickers || []);
        if (data.counts) setCounts(data.counts);
      } else {
        showToast(data.error || 'Failed to load print queue', 'error');
      }
    } catch (err: any) {
      console.error('Queue load error:', err);
      showToast(err.message || 'Error loading print queue', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadQueue();
    // Clear selection when switching tabs to prevent accidental duplicate actions
    setSelectedIds(new Set());
  }, [activeTab, selectedOrderId, selectedBatchFilter]);

  // Handle Search on enter or button click
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadQueue();
  };

  // Unique orders for dropdown filter
  const uniqueOrders = useMemo(() => {
    const map = new Map<string, { id: string; count: number; date: string }>();
    stickers.forEach(s => {
      if (s.order_id) {
        const existing = map.get(s.order_id);
        if (existing) {
          existing.count += 1;
        } else {
          map.set(s.order_id, {
            id: s.order_id,
            count: 1,
            date: s.order_created_at || s.created_at
          });
        }
      }
    });
    return Array.from(map.values());
  }, [stickers]);

  // Order Grouping
  const ordersGrouped = useMemo<Record<string, B2CQueueSticker[]>>(() => {
    const groups: Record<string, B2CQueueSticker[]> = {};
    stickers.forEach(s => {
      const key = s.order_id || 'manual_unassigned';
      if (!groups[key]) groups[key] = [];
      groups[key].push(s);
    });
    return groups;
  }, [stickers]);

  // Selection handlers
  const handleToggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    if (selectedIds.size === stickers.length && stickers.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(stickers.map(s => s.id)));
    }
  };

  const handleSelectOrder = (orderStickers: B2CQueueSticker[]) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      const allSelected = orderStickers.every(s => next.has(s.id));
      orderStickers.forEach(s => {
        if (allSelected) {
          next.delete(s.id);
        } else {
          next.add(s.id);
        }
      });
      return next;
    });
  };

  // Helper to generate QR code data URL for a sticker
  const getStickerQrDataUrl = async (s: B2CQueueSticker): Promise<string> => {
    const fullUrl = s.scan_url?.startsWith('http')
      ? s.scan_url
      : `${window.location.origin}${s.scan_url || `/s/${s.pin}`}`;
    return await QRCode.toDataURL(fullUrl, {
      width: 420,
      margin: 1,
      color: {
        dark: '#070A12',
        light: '#ffffff'
      }
    });
  };

  // Preview a single sticker
  const handlePreviewSingle = async (s: B2CQueueSticker) => {
    try {
      const qrUrl = await getStickerQrDataUrl(s);
      setPreviewSticker({ pin: s.pin, qrDataUrl: qrUrl });
    } catch (err: any) {
      showToast('Gagal menjana QR pratonton', 'error');
    }
  };

  // Print a single sticker directly
  const handlePrintSingle = async (s: B2CQueueSticker) => {
    try {
      const qrUrl = await getStickerQrDataUrl(s);
      const printHtml = generateB2CStickerPrintHtml(s.pin, qrUrl);
      const printWindow = window.open('', '_blank', 'width=750,height=900');
      if (printWindow) {
        printWindow.document.open();
        printWindow.document.write(printHtml);
        printWindow.document.close();
      }
    } catch (err: any) {
      showToast('Gagal memulakan cetakan', 'error');
    }
  };

  // Batch Generation: Prepare QR items and trigger Batch PDF / Print window
  const handleGenerateBatchPdf = async (customStickers?: B2CQueueSticker[]) => {
    const targetStickers = customStickers || stickers.filter(s => selectedIds.has(s.id));
    if (targetStickers.length === 0) {
      showToast(lang === 'bm' ? 'Sila pilih sekurang-kurangnya satu pelekat.' : 'Please select at least one sticker.', 'error');
      return;
    }

    setIsGenerating(true);
    try {
      // Generate QR codes for all selected stickers concurrently
      const items: B2CBatchStickerItem[] = await Promise.all(
        targetStickers.map(async s => {
          const qrDataUrl = await getStickerQrDataUrl(s);
          return {
            id: s.id,
            pin: s.pin,
            qrDataUrl,
            orderId: s.order_id
          };
        })
      );

      setGeneratedBatchItems(items);

      // Open print window with A4 packed layout
      const printHtml = generateB2CBatchStickerPrintHtml(items, batchId);
      const printWindow = window.open('', '_blank', 'width=950,height=1100');
      if (printWindow) {
        printWindow.document.open();
        printWindow.document.write(printHtml);
        printWindow.document.close();
      }

      showToast(
        lang === 'bm' 
          ? `Kelompok PDF sedia! (${items.length} pelekat, ${Math.ceil(items.length / 12)} muka surat A4). Sila sahkan cetakan setelah selesai.`
          : `Batch PDF generated! (${items.length} stickers, ${Math.ceil(items.length / 12)} A4 pages). Please mark as printed once complete.`,
        'success'
      );
    } catch (err: any) {
      console.error('Batch generation error:', err);
      showToast(err.message || 'Error generating batch PDF', 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  // Mark Selected Batch as PRINTED (Requires explicit admin confirmation)
  const handleMarkSelectedAsPrinted = async () => {
    const targetIds = Array.from(selectedIds);
    if (targetIds.length === 0) {
      showToast(lang === 'bm' ? 'Tiada pelekat dipilih.' : 'No stickers selected.', 'error');
      return;
    }

    setIsUpdatingStatus(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch('/api/admin/b2c-print-queue/mark-printed', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({
          sticker_ids: targetIds,
          batch_id: batchId
        })
      });

      const data = await res.json();
      if (data.success) {
        showToast(
          lang === 'bm'
            ? `Berjaya! ${data.updated_count} pelekat ditandakan sebagai DICETAK (${batchId}).`
            : `Success! ${data.updated_count} stickers marked as PRINTED (${batchId}).`,
          'success'
        );
        // Reset batch ID sequence for next batch run
        setBatchId(generateNewBatchId());
        setSelectedIds(new Set());
        setBatchModalOpen(false);
        loadQueue();
      } else {
        showToast(data.error || 'Failed to update print status', 'error');
      }
    } catch (err: any) {
      console.error('Mark printed error:', err);
      showToast(err.message || 'Network error updating print status', 'error');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  // Explicit Reprint Action
  const handleReprintStickers = async (idsToReprint: string[]) => {
    if (idsToReprint.length === 0) return;

    const confirmMsg = lang === 'bm'
      ? `Adakah anda pasti ingin mencetak semula ${idsToReprint.length} pelekat ini? Ia akan dikembalikan ke giliran Belum Dicetak.`
      : `Are you sure you want to reprint these ${idsToReprint.length} stickers? They will be returned to the Pending Print queue.`;

    if (!window.confirm(confirmMsg)) return;

    setIsUpdatingStatus(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch('/api/admin/b2c-print-queue/reprint', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({
          sticker_ids: idsToReprint
        })
      });

      const data = await res.json();
      if (data.success) {
        showToast(
          lang === 'bm'
            ? `${data.reset_count} pelekat dikembalikan ke giliran cetakan semula.`
            : `${data.reset_count} stickers returned to pending print queue.`,
          'success'
        );
        loadQueue();
      } else {
        showToast(data.error || 'Failed to reset stickers for reprinting', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Network error', 'error');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const selectedCount = selectedIds.size;
  const calculatedPages = Math.max(1, Math.ceil(selectedCount / 12));

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="liquid-glass rounded-3xl p-6 sm:p-8 border border-white/10 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-mono font-bold mb-3 uppercase tracking-wider">
              <Printer size={13} />
              {lang === 'bm' ? 'Pengurusan Cetakan Fizikal B2C' : 'B2C Physical Print Operations'}
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              {lang === 'bm' ? 'Giliran Cetakan Pelekat B2C' : 'B2C Physical Sticker Print Queue'}
            </h2>
            <p className="text-sm text-white/60 max-w-2xl mt-1">
              {lang === 'bm'
                ? 'Kumpulkan pelekat fizikal pengguna yang telah dibayar ke dalam satu dokumen A4 berbilang muka surat (~12 pelekat/helai) untuk dicetak secara pukal.'
                : 'Compile paid consumer stickers into one multi-page A4 print document (~12 stickers/sheet) for fast, batch fulfilment.'}
            </p>
          </div>

          {/* Quick Counters */}
          <div className="flex items-center gap-3">
            <div className="liquid-glass-card border border-white/10 rounded-2xl px-4 py-3 text-center min-w-[100px]">
              <span className="block text-[10px] font-mono text-amber-400 font-bold uppercase tracking-wider">
                {lang === 'bm' ? 'Belum Cetak' : 'Pending'}
              </span>
              <span className="text-2xl font-black text-amber-400">{counts.unprinted}</span>
            </div>
            <div className="liquid-glass-card border border-white/10 rounded-2xl px-4 py-3 text-center min-w-[100px]">
              <span className="block text-[10px] font-mono text-emerald-400 font-bold uppercase tracking-wider">
                {lang === 'bm' ? 'Hari Ini' : 'Today'}
              </span>
              <span className="text-2xl font-black text-emerald-400">{counts.today_unprinted}</span>
            </div>
            <div className="liquid-glass-card border border-white/10 rounded-2xl px-4 py-3 text-center min-w-[100px]">
              <span className="block text-[10px] font-mono text-blue-400 font-bold uppercase tracking-wider">
                {lang === 'bm' ? 'Telah Cetak' : 'Printed'}
              </span>
              <span className="text-2xl font-black text-blue-400">{counts.printed}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Tab Navigation */}
      <div className="liquid-glass rounded-3xl p-5 border border-white/10 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Main Queue Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              onClick={() => setActiveTab('unprinted')}
              className={`px-4 py-2 rounded-xl text-xs font-black transition flex items-center gap-2 shrink-0 ${
                activeTab === 'unprinted'
                  ? 'bg-amber-500 text-slate-950 shadow-lg'
                  : 'bg-white/5 text-white/70 hover:text-white hover:bg-white/10'
              }`}
            >
              <Clock size={14} />
              {lang === 'bm' ? 'Belum Dicetak' : 'Pending Print'}
              <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-slate-950/30 text-current font-mono">
                {counts.unprinted}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('today')}
              className={`px-4 py-2 rounded-xl text-xs font-black transition flex items-center gap-2 shrink-0 ${
                activeTab === 'today'
                  ? 'bg-emerald-500 text-slate-950 shadow-lg'
                  : 'bg-white/5 text-white/70 hover:text-white hover:bg-white/10'
              }`}
            >
              <Calendar size={14} />
              {lang === 'bm' ? 'Pesanan Hari Ini' : "Today's Purchases"}
              <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-slate-950/30 text-current font-mono">
                {counts.today_unprinted}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('printed')}
              className={`px-4 py-2 rounded-xl text-xs font-black transition flex items-center gap-2 shrink-0 ${
                activeTab === 'printed'
                  ? 'bg-blue-500 text-slate-950 shadow-lg'
                  : 'bg-white/5 text-white/70 hover:text-white hover:bg-white/10'
              }`}
            >
              <CheckCircle2 size={14} />
              {lang === 'bm' ? 'Telah Dicetak' : 'Printed Archive'}
              <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-slate-950/30 text-current font-mono">
                {counts.printed}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('all')}
              className={`px-4 py-2 rounded-xl text-xs font-black transition flex items-center gap-2 shrink-0 ${
                activeTab === 'all'
                  ? 'bg-white text-slate-950 shadow-lg'
                  : 'bg-white/5 text-white/70 hover:text-white hover:bg-white/10'
              }`}
            >
              <Layers size={14} />
              {lang === 'bm' ? 'Semua' : 'All B2C'}
            </button>
          </div>

          {/* Refresh Action */}
          <button
            onClick={loadQueue}
            disabled={isLoading}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white/80 hover:text-white text-xs font-bold transition flex items-center gap-1.5 shrink-0 self-end md:self-auto"
          >
            <RefreshCw size={13} className={isLoading ? 'animate-spin text-amber-400' : ''} />
            {lang === 'bm' ? 'Muat Semula' : 'Refresh'}
          </button>
        </div>

        {/* Search & Filter Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-white/5">
          {/* PIN Search */}
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" />
            <input
              type="text"
              placeholder={lang === 'bm' ? 'Cari PIN (cth. JGA-4PX8)...' : 'Search PIN (e.g. JGA-4PX8)...'}
              value={searchPin}
              onChange={e => setSearchPin(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-950/50 border border-white/10 rounded-xl text-xs text-white placeholder-white/40 focus:outline-none focus:border-amber-400/50"
            />
          </form>

          {/* Filter by Order */}
          <div className="relative">
            <ShoppingBag size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" />
            <select
              value={selectedOrderId}
              onChange={e => setSelectedOrderId(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-950/50 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-amber-400/50 appearance-none cursor-pointer"
            >
              <option value="all">{lang === 'bm' ? 'Semua Pesanan' : 'All Orders'}</option>
              {uniqueOrders.map(ord => (
                <option key={ord.id} value={ord.id}>
                  Order #{ord.id.slice(0, 8).toUpperCase()} ({ord.count} unit)
                </option>
              ))}
            </select>
          </div>

          {/* Filter by Batch ID */}
          <div className="relative">
            <Layers size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" />
            <input
              type="text"
              placeholder={lang === 'bm' ? 'Tapis ID Kelompok...' : 'Filter Batch ID...'}
              value={selectedBatchFilter}
              onChange={e => setSelectedBatchFilter(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-950/50 border border-white/10 rounded-xl text-xs text-white placeholder-white/40 focus:outline-none focus:border-amber-400/50"
            />
          </div>

          {/* Reset Filters */}
          {(searchPin || selectedOrderId !== 'all' || selectedBatchFilter) && (
            <button
              onClick={() => {
                setSearchPin('');
                setSelectedOrderId('all');
                setSelectedBatchFilter('');
              }}
              className="px-3 py-2 rounded-xl bg-red-500/10 text-red-400 hover:bg-red-500/20 text-xs font-bold transition flex items-center justify-center gap-1.5"
            >
              <X size={13} />
              {lang === 'bm' ? 'Kosongkan Penapis' : 'Clear Filters'}
            </button>
          )}
        </div>
      </div>

      {/* Batch Control Action Bar (Sticky at top when items are selected) */}
      <div className="liquid-glass rounded-3xl p-4 sm:p-5 border border-amber-500/30 bg-amber-500/5 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            onClick={handleSelectAll}
            disabled={stickers.length === 0}
            className="flex items-center gap-2 text-xs font-bold text-white/90 hover:text-white transition cursor-pointer select-none"
          >
            {selectedIds.size > 0 && selectedIds.size === stickers.length ? (
              <CheckSquare size={18} className="text-amber-400" />
            ) : selectedIds.size > 0 ? (
              <CheckSquare size={18} className="text-amber-400 opacity-60" />
            ) : (
              <Square size={18} className="text-white/40" />
            )}
            <span>{selectedIds.size === stickers.length && stickers.length > 0 ? (lang === 'bm' ? 'Nyahpilih Semua' : 'Deselect All') : (lang === 'bm' ? 'Pilih Semua' : 'Select All')}</span>
          </button>

          <div className="h-4 w-px bg-white/20" />

          <div>
            <span className="text-xs font-black text-white">
              {lang === 'bm' ? 'Dipilih:' : 'Selected:'}{' '}
              <span className="text-amber-400 font-mono text-sm">{selectedCount}</span>{' '}
              {lang === 'bm' ? 'pelekat' : 'stickers'}
            </span>
            {selectedCount > 0 && (
              <span className="text-[11px] text-white/60 ml-2 font-mono">
                (~{calculatedPages} {lang === 'bm' ? 'helai A4' : 'A4 sheet(s)'})
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Current Batch Identifier */}
          <div className="flex items-center gap-1.5 bg-white/[0.04] border border-white/10 rounded-xl px-3 py-1.5 text-xs font-mono">
            <span className="text-white/40 text-[10px] uppercase font-bold tracking-wider">BATCH:</span>
            <span className="text-amber-300 font-bold">{batchId}</span>
            <button
              onClick={() => setBatchId(generateNewBatchId())}
              title={lang === 'bm' ? 'Jana ID Kelompok Baru' : 'Generate New Batch ID'}
              className="text-white/40 hover:text-white ml-1 transition"
            >
              <RotateCcw size={11} />
            </button>
          </div>

          {/* Generate Batch PDF Button */}
          <button
            onClick={() => handleGenerateBatchPdf()}
            disabled={selectedCount === 0 || isGenerating}
            className={`px-4 py-2.5 rounded-xl font-black text-xs transition flex items-center gap-2 shadow-lg ${
              selectedCount > 0 && !isGenerating
                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                : 'bg-white/10 text-white/30 cursor-not-allowed'
            }`}
          >
            <Printer size={15} className={isGenerating ? 'animate-bounce' : ''} />
            {isGenerating
              ? (lang === 'bm' ? 'Menjana PDF...' : 'Generating PDF...')
              : (lang === 'bm' ? 'Jana PDF Kelompok (A4)' : 'Generate Batch PDF')}
          </button>

          {/* Explicit Mark as Printed Button */}
          {activeTab !== 'printed' && selectedCount > 0 && (
            <button
              onClick={handleMarkSelectedAsPrinted}
              disabled={isUpdatingStatus}
              className="px-4 py-2.5 rounded-xl font-bold text-xs bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition flex items-center gap-1.5 shadow-lg cursor-pointer"
            >
              <CheckCircle2 size={15} />
              {isUpdatingStatus
                ? (lang === 'bm' ? 'Mengemas kini...' : 'Updating...')
                : (lang === 'bm' ? 'Tanda Telah Dicetak' : 'Mark Batch as Printed')}
            </button>
          )}

          {/* Explicit Reprint Button for Printed tab */}
          {activeTab === 'printed' && selectedCount > 0 && (
            <button
              onClick={() => handleReprintStickers(Array.from(selectedIds))}
              disabled={isUpdatingStatus}
              className="px-4 py-2.5 rounded-xl font-bold text-xs bg-blue-500 hover:bg-blue-400 text-slate-950 transition flex items-center gap-1.5 shadow-lg cursor-pointer"
            >
              <RotateCcw size={15} />
              {lang === 'bm' ? 'Cetak Semula Terpilih' : 'Reprint Selected'}
            </button>
          )}
        </div>
      </div>

      {/* Privacy Notice Banner */}
      <div className="bg-blue-500/10 border border-blue-500/20 rounded-2xl p-3.5 px-4 text-xs text-blue-300 flex items-center gap-2.5">
        <AlertCircle size={15} className="shrink-0 text-blue-400" />
        <span>
          {lang === 'bm'
            ? 'Perlindungan Privasi: Barisan cetakan ini hanya mengandungi metadata operasi (PIN, ID Pesanan, Tarikh). Maklumat perubatan peribadi dan kontak kecemasan TIDAK dipaparkan.'
            : 'Privacy Protection: This print queue displays operational metadata only (PIN, Order ID, Date). Private medical conditions and emergency contacts are never exposed.'}
        </span>
      </div>

      {/* Queue Content (Order Grouped View) */}
      {isLoading ? (
        <div className="liquid-glass rounded-3xl p-16 text-center border border-white/10 space-y-3">
          <RefreshCw size={28} className="animate-spin text-amber-400 mx-auto" />
          <p className="text-sm font-bold text-white/70">
            {lang === 'bm' ? 'Memuatkan giliran cetakan pelekat...' : 'Loading print queue...'}
          </p>
        </div>
      ) : stickers.length === 0 ? (
        <div className="liquid-glass rounded-3xl p-16 text-center border border-white/10 space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mx-auto text-white/40">
            <Printer size={24} />
          </div>
          <h3 className="text-base font-bold text-white">
            {lang === 'bm' ? 'Tiada Pelekat Dijumpai' : 'No Stickers Found'}
          </h3>
          <p className="text-xs text-white/50 max-w-sm mx-auto">
            {activeTab === 'unprinted'
              ? (lang === 'bm' ? 'Semua pelekat fizikal B2C telah dicetak. Tiada giliran tertunggak!' : 'All B2C physical stickers are printed. No pending queue!')
              : (lang === 'bm' ? 'Tiada rekod pelekat sepadan dengan tapisan semasa.' : 'No sticker records matching current filters.')}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {(Object.entries(ordersGrouped) as [string, B2CQueueSticker[]][]).map(([orderKey, orderStickers]) => {
            const firstSticker = orderStickers[0];
            const isManual = orderKey === 'manual_unassigned';
            const orderIdShort = isManual ? 'ADMIN' : orderKey.slice(0, 8).toUpperCase();
            const orderDate = firstSticker.order_created_at
              ? new Date(firstSticker.order_created_at).toLocaleDateString()
              : new Date(firstSticker.created_at).toLocaleDateString();
            const allOrderSelected = orderStickers.every(s => selectedIds.has(s.id));
            const someOrderSelected = orderStickers.some(s => selectedIds.has(s.id));

            return (
              <div 
                key={orderKey}
                className="liquid-glass rounded-3xl p-5 sm:p-6 border border-white/10 space-y-4 hover:border-white/20 transition"
              >
                {/* Order Group Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/5">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => handleSelectOrder(orderStickers)}
                      className="cursor-pointer text-white/60 hover:text-white transition"
                    >
                      {allOrderSelected ? (
                        <CheckSquare size={18} className="text-amber-400" />
                      ) : someOrderSelected ? (
                        <CheckSquare size={18} className="text-amber-400 opacity-60" />
                      ) : (
                        <Square size={18} className="text-white/40" />
                      )}
                    </button>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-black text-white tracking-wider">
                          {isManual ? 'MANUAL / ADMIN GENERATED' : `ORDER #${orderIdShort}`}
                        </span>
                        {!isManual && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 uppercase">
                            {firstSticker.order_status || 'PAID'}
                          </span>
                        )}
                        <span className="text-xs text-white/50 font-mono">
                          • {orderStickers.length} {lang === 'bm' ? 'pelekat' : 'sticker(s)'}
                        </span>
                      </div>
                      <span className="text-[11px] text-white/40 flex items-center gap-1 mt-0.5">
                        <Calendar size={11} /> {orderDate}
                      </span>
                    </div>
                  </div>

                  {/* Order-specific Actions */}
                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    <button
                      onClick={() => handleGenerateBatchPdf(orderStickers)}
                      disabled={isGenerating}
                      className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-white/80 hover:text-white text-xs font-bold transition flex items-center gap-1.5"
                    >
                      <Printer size={13} />
                      {lang === 'bm' ? 'Cetak Pesanan Ini' : 'Print This Order'}
                    </button>
                  </div>
                </div>

                {/* Sticker Rows / Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                  {orderStickers.map(sticker => {
                    const isSelected = selectedIds.has(sticker.id);
                    const isPrinted = sticker.print_status === 'printed';

                    return (
                      <div
                        key={sticker.id}
                        onClick={() => handleToggleSelect(sticker.id)}
                        className={`p-3.5 rounded-2xl border transition flex flex-col justify-between gap-3 cursor-pointer select-none ${
                          isSelected
                            ? 'bg-amber-500/10 border-amber-500/40 shadow-lg'
                            : 'bg-white/[0.03] border-white/10 hover:border-white/25 hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleSelect(sticker.id);
                              }}
                              className="text-white/60 hover:text-white cursor-pointer"
                            >
                              {isSelected ? (
                                <CheckSquare size={16} className="text-amber-400" />
                              ) : (
                                <Square size={16} className="text-white/40" />
                              )}
                            </button>
                            <div>
                              <span className="block font-mono text-sm font-black text-white tracking-widest">
                                {sticker.pin}
                              </span>
                              <span className="block text-[10px] font-mono text-white/40">
                                {new Date(sticker.created_at).toLocaleDateString()}
                              </span>
                            </div>
                          </div>

                          {/* Print status badge */}
                          <div>
                            {isPrinted ? (
                              <span className="px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-500/30">
                                PRINTED
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                PENDING
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Batch / Meta Details */}
                        {isPrinted && sticker.batch_id && (
                          <div className="text-[10px] font-mono text-white/50 bg-white/[0.04] p-1.5 rounded-lg border border-white/10 truncate">
                            <span className="text-white/30 mr-1">BATCH:</span>
                            {sticker.batch_id}
                          </div>
                        )}

                        {/* Row Actions */}
                        <div className="flex items-center justify-between gap-1 pt-1 border-t border-white/5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePreviewSingle(sticker);
                            }}
                            className="text-[11px] font-bold text-white/60 hover:text-white flex items-center gap-1 transition p-1"
                            title={lang === 'bm' ? 'Pratonton Pelekat' : 'Preview Sticker'}
                          >
                            <Eye size={12} />
                            {lang === 'bm' ? 'Pratonton' : 'Preview'}
                          </button>

                          {isPrinted ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleReprintStickers([sticker.id]);
                              }}
                              className="text-[11px] font-bold text-blue-400 hover:text-blue-300 flex items-center gap-1 transition p-1"
                              title={lang === 'bm' ? 'Cetak Semula' : 'Reprint'}
                            >
                              <RotateCcw size={12} />
                              {lang === 'bm' ? 'Cetak Semula' : 'Reprint'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handlePrintSingle(sticker);
                              }}
                              className="text-[11px] font-bold text-amber-400 hover:text-amber-300 flex items-center gap-1 transition p-1"
                              title={lang === 'bm' ? 'Cetak Segera' : 'Print Single'}
                            >
                              <Printer size={12} />
                              {lang === 'bm' ? 'Cetak' : 'Print'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Single Sticker Preview Modal */}
      {previewSticker && (
        <div className="fixed inset-0 z-50 bg-[#060911]/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="liquid-glass-strong border border-white/15 rounded-3xl p-6 max-w-sm w-full space-y-5 text-center shadow-2xl relative">
            <button
              onClick={() => setPreviewSticker(null)}
              className="absolute top-4 right-4 text-white/40 hover:text-white transition"
            >
              <X size={20} />
            </button>

            <div>
              <span className="text-[10px] font-mono text-amber-400 font-bold uppercase tracking-wider">
                {lang === 'bm' ? 'Pratonton Pelekat Fizikal B2C' : 'Physical B2C Sticker Preview'}
              </span>
              <h3 className="text-xl font-black text-white mt-0.5">
                {previewSticker.pin}
              </h3>
            </div>

            {/* Finalized B2C Sticker Render */}
            <div className="p-2">
              <B2CStickerCard
                pin={previewSticker.pin}
                qrDataUrl={previewSticker.qrDataUrl}
              />
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                onClick={() => setPreviewSticker(null)}
                className="flex-1 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white font-bold text-xs transition"
              >
                {lang === 'bm' ? 'Tutup' : 'Close'}
              </button>
              <button
                onClick={() => {
                  const printHtml = generateB2CStickerPrintHtml(previewSticker.pin, previewSticker.qrDataUrl);
                  const win = window.open('', '_blank', 'width=750,height=900');
                  if (win) {
                    win.document.open();
                    win.document.write(printHtml);
                    win.document.close();
                  }
                }}
                className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition flex items-center justify-center gap-1.5"
              >
                <Printer size={14} />
                {lang === 'bm' ? 'Cetak Pelekat' : 'Print Sticker'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
