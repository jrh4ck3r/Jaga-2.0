// scripts/qa_generate_batch_html.cjs
const dotenv = require('dotenv');
const path = require('path');
const fs = require('fs');
const cp = require('child_process');
const QRCode = require('qrcode');
const { createClient } = require('@supabase/supabase-js');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

// Exact HTML generator from src/components/B2CStickerCard.tsx
function generateB2CBatchStickerPrintHtml(stickers, batchId) {
  const escapeHtml = (str) => {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  };

  const safeBatchId = escapeHtml(batchId.trim());
  const STICKERS_PER_PAGE = 12;
  const totalPages = Math.max(1, Math.ceil(stickers.length / STICKERS_PER_PAGE));

  const pages = [];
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
  </body>
</html>`;
}

async function main() {
  console.log('Fetching real B2C stickers from Supabase...');
  const { data: dbStickers, error } = await supabase
    .from('stickers')
    .select('id, pin, status')
    .is('organization_id', null)
    .order('created_at', { ascending: false })
    .limit(20);

  if (error || !dbStickers || dbStickers.length < 12) {
    console.error('Could not fetch at least 12 stickers:', error);
    process.exit(1);
  }

  console.log(`Fetched ${dbStickers.length} real B2C stickers from database.`);

  const scratchDir = path.resolve(__dirname, '../scratch');
  if (!fs.existsSync(scratchDir)) {
    fs.mkdirSync(scratchDir, { recursive: true });
  }

  // 1. Prepare 12 Stickers Batch
  const stickers12 = dbStickers.slice(0, 12);
  const items12 = [];
  for (const s of stickers12) {
    const qrUrl = `https://jaga.my/s/${s.pin}`;
    const qrDataUrl = await QRCode.toDataURL(qrUrl, {
      width: 480,
      margin: 1,
      color: { dark: '#070A12', light: '#ffffff' }
    });
    items12.push({
      id: s.id,
      pin: s.pin,
      qrDataUrl,
      scan_url: qrUrl
    });
  }

  const batchId12 = 'JAGA-B2C-20261008-012';
  const html12 = generateB2CBatchStickerPrintHtml(items12, batchId12);
  const html12Path = path.join(scratchDir, 'batch_12_stickers.html');
  fs.writeFileSync(html12Path, html12);
  fs.writeFileSync(path.join(scratchDir, 'batch_12_metadata.json'), JSON.stringify(items12, null, 2));
  console.log(`Saved 12-sticker HTML to ${html12Path}`);

  // 2. Prepare 20 Stickers Batch
  const stickers20 = dbStickers.slice(0, 20);
  const items20 = [];
  for (const s of stickers20) {
    const qrUrl = `https://jaga.my/s/${s.pin}`;
    const qrDataUrl = await QRCode.toDataURL(qrUrl, {
      width: 480,
      margin: 1,
      color: { dark: '#070A12', light: '#ffffff' }
    });
    items20.push({
      id: s.id,
      pin: s.pin,
      qrDataUrl,
      scan_url: qrUrl
    });
  }

  const batchId20 = 'JAGA-B2C-20261008-020';
  const html20 = generateB2CBatchStickerPrintHtml(items20, batchId20);
  const html20Path = path.join(scratchDir, 'batch_20_stickers.html');
  fs.writeFileSync(html20Path, html20);
  fs.writeFileSync(path.join(scratchDir, 'batch_20_metadata.json'), JSON.stringify(items20, null, 2));
  console.log(`Saved 20-sticker HTML to ${html20Path}`);

  // 3. Render PDFs using Chrome / Edge
  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const pdf12Path = path.join(scratchDir, 'batch_12_stickers.pdf');
  const pdf20Path = path.join(scratchDir, 'batch_20_stickers.pdf');

  console.log('\nRendering PDF for 12-sticker batch via headless Chrome...');
  cp.execSync(`"${chromePath}" --headless=new --disable-gpu --no-pdf-header-footer --print-to-pdf="${pdf12Path}" "file:///${html12Path.replace(/\\/g, '/')}"`);
  console.log(`✓ 12-sticker PDF exported: ${pdf12Path} (${(fs.statSync(pdf12Path).size / 1024).toFixed(1)} KB)`);

  console.log('\nRendering PDF for 20-sticker batch via headless Chrome...');
  cp.execSync(`"${chromePath}" --headless=new --disable-gpu --no-pdf-header-footer --print-to-pdf="${pdf20Path}" "file:///${html20Path.replace(/\\/g, '/')}"`);
  console.log(`✓ 20-sticker PDF exported: ${pdf20Path} (${(fs.statSync(pdf20Path).size / 1024).toFixed(1)} KB)`);

  // 4. Render High-Resolution Screenshots for Physical QA Analysis (300 DPI A4)
  // Standard A4 is 210mm x 297mm. At 150 DPI: 1240 x 1754 px. At 200 DPI: 1654 x 2339 px.
  const shot12Path = path.join(scratchDir, 'batch_12_page1.png');
  console.log('\nRendering high-resolution A4 image for 12-sticker batch...');
  cp.execSync(`"${chromePath}" --headless=new --disable-gpu --screenshot="${shot12Path}" --window-size=1240,1754 "file:///${html12Path.replace(/\\/g, '/')}"`);
  console.log(`✓ 12-sticker A4 render saved: ${shot12Path}`);

  const shot20Path = path.join(scratchDir, 'batch_20_render.png');
  console.log('\nRendering high-resolution A4 image for 20-sticker batch...');
  cp.execSync(`"${chromePath}" --headless=new --disable-gpu --screenshot="${shot20Path}" --window-size=1240,3508 "file:///${html20Path.replace(/\\/g, '/')}"`);
  console.log(`✓ 20-sticker multi-page render saved: ${shot20Path}`);

  console.log('\nHTML, PDF, and high-res image generation completed successfully!');
}

main().catch(err => {
  console.error('Error in batch generation:', err);
  process.exit(1);
});
