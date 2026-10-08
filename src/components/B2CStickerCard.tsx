import React from 'react';

export interface B2CStickerCardProps {
  pin: string;
  qrDataUrl: string;
  className?: string;
  onPrint?: () => void;
  showPrintAction?: boolean;
}

/**
 * Generates the standalone print-ready HTML for a B2C Personal Emergency QR Sticker.
 * Strictly formatted for physical consumer stickers (helmets, phone cases, wallets, bags).
 */
export function generateB2CStickerPrintHtml(pin: string, qrDataUrl: string): string {
  const escapeHtml = (str: string) => {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  };

  const safePin = escapeHtml(pin.trim());

  return `<!DOCTYPE html>
<html>
  <head>
    <title>JAGA Personal Emergency Sticker - ${safePin}</title>
    <style>
      @page {
        size: auto;
        margin: 10mm;
      }
      * {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
      }
      body {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        background: #ffffff;
        color: #0f172a;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        min-height: 100vh;
        padding: 20px;
      }
      .b2c-sticker {
        width: 65mm;
        min-height: 88mm;
        border: 2.5px solid #0f172a;
        border-radius: 16px;
        padding: 5mm 4mm;
        background: #ffffff;
        text-align: center;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: space-between;
        box-sizing: border-box;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .brand {
        font-size: 15pt;
        font-weight: 900;
        letter-spacing: 3px;
        color: #dc2626;
        text-transform: uppercase;
        line-height: 1;
        margin-top: 1mm;
        margin-bottom: 2mm;
      }
      .instruction {
        font-size: 8pt;
        font-weight: 900;
        color: #0f172a;
        text-transform: uppercase;
        letter-spacing: 0.8px;
        line-height: 1.2;
        margin-bottom: 2.5mm;
      }
      .qr-frame {
        background: #ffffff;
        padding: 1.5mm;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .qr-img {
        width: 36mm;
        height: 36mm;
        display: block;
        margin: 0 auto;
      }
      .pin-badge {
        background: #f1f5f9;
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        padding: 1.5mm 3.5mm;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 10.5pt;
        font-weight: 900;
        letter-spacing: 2px;
        color: #0f172a;
        margin-top: 2.5mm;
        margin-bottom: 1.5mm;
        display: inline-block;
        line-height: 1;
      }
      .subtext {
        font-size: 6.5pt;
        font-weight: 800;
        color: #64748b;
        text-transform: uppercase;
        letter-spacing: 1.2px;
        line-height: 1;
        margin-bottom: 1mm;
      }
    </style>
  </head>
  <body>
    <div class="b2c-sticker">
      <div class="brand">JAGA</div>
      <div class="instruction">SCAN IN CASE OF EMERGENCY</div>
      <div class="qr-frame">
        <img class="qr-img" src="${qrDataUrl}" alt="Emergency QR Code" />
      </div>
      <div>
        <div class="pin-badge">${safePin}</div>
        <div class="subtext">EMERGENCY INFO</div>
      </div>
    </div>
    <script>
      window.onload = function() {
        window.print();
        setTimeout(function() { window.close(); }, 500);
      };
    </script>
  </body>
</html>`;
}

export interface B2CBatchStickerItem {
  id?: string;
  pin: string;
  qrDataUrl: string;
  orderId?: string | null;
}

/**
 * Generates the multi-page A4 print-ready HTML for a batch of B2C Personal Emergency QR Stickers.
 * Efficiently packs up to 12 stickers per A4 page (3 columns x 4 rows) with safe cutting margins.
 * Strictly adheres to the finalized B2C sticker visual hierarchy (JAGA / SCAN / QR / PIN / EMERGENCY INFO).
 * Excludes all private medical data or batch/order numbers from the physical stickers themselves.
 */
export function generateB2CBatchStickerPrintHtml(
  stickers: B2CBatchStickerItem[],
  batchId: string
): string {
  const escapeHtml = (str: string) => {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  };

  const safeBatchId = escapeHtml(batchId.trim());
  const STICKERS_PER_PAGE = 12;
  const totalPages = Math.max(1, Math.ceil(stickers.length / STICKERS_PER_PAGE));

  // Partition stickers into pages of 12
  const pages: B2CBatchStickerItem[][] = [];
  for (let i = 0; i < stickers.length; i += STICKERS_PER_PAGE) {
    pages.push(stickers.slice(i, i + STICKERS_PER_PAGE));
  }
  if (pages.length === 0) {
    pages.push([]);
  }

  const pagesHtml = pages.map((pageItems, pageIdx) => {
    const isLastPage = pageIdx === pages.length - 1;
    const cardsHtml = pageItems.map(item => {
      const safePin = escapeHtml(item.pin.trim());
      return `
        <div class="b2c-sticker">
          <div class="brand">JAGA</div>
          <div class="instruction">SCAN IN CASE OF EMERGENCY</div>
          <div class="qr-frame">
            <img class="qr-img" src="${item.qrDataUrl}" alt="Emergency QR for ${safePin}" />
          </div>
          <div>
            <div class="pin-badge">${safePin}</div>
            <div class="subtext">EMERGENCY INFO</div>
          </div>
        </div>`;
    }).join('\n');

    return `
      <section class="a4-page ${isLastPage ? 'last-page' : ''}">
        <header class="sheet-meta">
          <span class="sheet-title">JAGA PHYSICAL STICKER BATCH — ${safeBatchId}</span>
          <span class="sheet-page">PAGE ${pageIdx + 1} OF ${totalPages} (${pageItems.length} STICKERS)</span>
        </header>
        <div class="sticker-grid">
          ${cardsHtml}
        </div>
        <footer class="sheet-footer">
          <span>A4 STANDARD CUTTING GRID • DO NOT DISTORT SCALE (100% SIZE)</span>
          <span>CONFIDENTIAL PRODUCTION RUN</span>
        </footer>
      </section>`;
  }).join('\n');

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${safeBatchId}</title>
    <style>
      @page {
        size: A4 portrait;
        margin: 6mm 5mm 6mm 5mm;
      }
      * {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
      }
      body {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        background: #f8fafc;
        color: #0f172a;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .a4-page {
        width: 200mm;
        height: 284mm;
        max-height: 284mm;
        margin: 0 auto 10mm auto;
        padding: 3mm 4mm 3mm 4mm;
        background: #ffffff;
        box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08);
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        page-break-after: always;
        break-after: page;
        box-sizing: border-box;
      }
      .a4-page.last-page {
        page-break-after: avoid;
        break-after: avoid;
        margin-bottom: 0;
      }
      .sheet-meta {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 0 1mm 2mm 1mm;
        border-bottom: 1px dashed #cbd5e1;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 6.5pt;
        font-weight: 700;
        color: #64748b;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }
      .sheet-title {
        color: #0f172a;
        font-weight: 800;
      }
      .sticker-grid {
        display: grid;
        grid-template-columns: repeat(3, 61mm);
        grid-template-rows: repeat(4, 64mm);
        gap: 3.5mm 4mm;
        justify-content: center;
        align-content: center;
        margin: auto 0;
      }
      .b2c-sticker {
        width: 61mm;
        height: 64mm;
        border: 2px solid #0f172a;
        border-radius: 12px;
        padding: 3mm 2.5mm;
        background: #ffffff;
        text-align: center;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: space-between;
        box-sizing: border-box;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .brand {
        font-size: 13pt;
        font-weight: 900;
        letter-spacing: 2.5px;
        color: #dc2626;
        text-transform: uppercase;
        line-height: 1;
        margin-top: 0.5mm;
        margin-bottom: 1mm;
      }
      .instruction {
        font-size: 6.5pt;
        font-weight: 900;
        color: #0f172a;
        text-transform: uppercase;
        letter-spacing: 0.6px;
        line-height: 1.1;
        margin-bottom: 1.5mm;
      }
      .qr-frame {
        background: #ffffff;
        padding: 0.8mm;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .qr-img {
        width: 32mm;
        height: 32mm;
        display: block;
        margin: 0 auto;
      }
      .pin-badge {
        background: #f1f5f9;
        border: 1px solid #cbd5e1;
        border-radius: 5px;
        padding: 1mm 3mm;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 8.5pt;
        font-weight: 900;
        letter-spacing: 1.5px;
        color: #0f172a;
        margin-bottom: 1mm;
        display: inline-block;
        line-height: 1;
      }
      .subtext {
        font-size: 5.5pt;
        font-weight: 800;
        color: #64748b;
        text-transform: uppercase;
        letter-spacing: 1px;
        line-height: 1;
      }
      .sheet-footer {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 2mm 1mm 0 1mm;
        border-top: 1px dashed #cbd5e1;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 5.5pt;
        color: #94a3b8;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }

      @media print {
        body {
          background: #ffffff;
        }
        .a4-page {
          margin: 0;
          padding: 3mm 4mm 3mm 4mm;
          box-shadow: none;
          width: 100%;
          height: 100%;
          max-height: none;
        }
      }
    </style>
  </head>
  <body>
    ${pagesHtml}
    <script>
      window.onload = function() {
        window.print();
      };
    </script>
  </body>
</html>`;
}


/**
 * Visual badge component representing the B2C Personal Emergency QR Sticker.
 * Displayed in the consumer portal and preview modals.
 */
export function B2CStickerCard({
  pin,
  qrDataUrl,
  className = ''
}: B2CStickerCardProps) {
  return (
    <div
      className={`bg-white border-2 border-slate-900 rounded-3xl p-5 sm:p-6 text-center text-slate-900 shadow-2xl flex flex-col items-center justify-between select-none max-w-[260px] mx-auto ${className}`}
      style={{ aspectRatio: '1 / 1.35' }}
    >
      {/* Brand Header */}
      <div className="space-y-1 w-full pt-1">
        <span className="block text-red-600 font-black tracking-[3px] text-lg leading-none uppercase">
          JAGA
        </span>
        <span className="block text-[10px] font-black text-slate-900 tracking-wider uppercase leading-tight pt-1">
          SCAN IN CASE OF EMERGENCY
        </span>
      </div>

      {/* High-Contrast QR Code Centerpiece */}
      <div className="my-2 p-2 bg-white rounded-2xl border border-slate-100 shadow-sm flex items-center justify-center">
        {qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt={`Emergency QR for ${pin}`}
            className="w-36 h-36 sm:w-40 sm:h-40 object-contain block mx-auto"
          />
        ) : (
          <div className="w-36 h-36 sm:w-40 sm:h-40 bg-slate-100 rounded-xl flex items-center justify-center text-slate-400 text-xs font-mono">
            Loading QR...
          </div>
        )}
      </div>

      {/* PIN & Emergency Identifier Footer */}
      <div className="space-y-1 w-full pb-1">
        <div className="inline-block bg-slate-100 border border-slate-200 rounded-lg px-3 py-1 font-mono text-xs sm:text-sm font-black text-slate-900 tracking-widest">
          {pin}
        </div>
        <span className="block text-[8px] font-extrabold text-slate-500 tracking-widest uppercase">
          EMERGENCY INFO
        </span>
      </div>
    </div>
  );
}
