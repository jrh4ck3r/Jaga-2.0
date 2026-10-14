// Approved business information + synthetic counterparty only. No database or outbound network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { library, sample } = require('./test_corporate_documents.cjs');
const { chromium } = require(process.argv[2] || 'playwright');
async function run() {
  const lib = library(); const snapshot = sample('agreement', 'en');
  snapshot.settings = { ...lib.verifiedJagaCorporateSettings, logoDataUrl: snapshot.settings.logoDataUrl };
  snapshot.document.reference = 'JAGA-DRAFT-SSM-VERIFICATION-001';
  snapshot.document.recipient = 'SYNTHETIC B2B ORGANIZATION - DESIGN REVIEW ONLY\nSynthetic representative: Nur Aisyah\nNo live customer or agreement';
  snapshot.document.sections = [
    { heading: 'Design verification', paragraphs: ['This synthetic sample verifies the approved registered business details, official Jaga logo, letterhead and signature designation. It is not an issued agreement and creates no obligations.'] },
    { heading: 'Document control', paragraphs: ['Corporate details are captured at draft creation. Later settings changes must not overwrite retained document snapshots. Approved legal clauses must be supplied before official issuance.'] },
  ];
  snapshot.document.signatures = ['Jaga signatory', 'Synthetic counterparty representative'];
  assert(lib.validCorporateSettings(snapshot.settings));
  let browser;
  try {
    browser = await chromium.launch({ headless: true, channel: 'chrome' });
    const context = await browser.newContext(); await context.route('**/*', route => route.abort());
    const page = await context.newPage(); await page.setContent(lib.renderCorporateDocument(snapshot));
    await page.waitForFunction(() => document.documentElement.dataset.ready === 'true' || document.documentElement.dataset.error);
    const result = await page.evaluate(() => ({ error: document.documentElement.dataset.error,
      pages: document.querySelectorAll('.page').length,
      overflow: Array.from(document.querySelectorAll('.body')).some(e => e.scrollHeight > e.clientHeight + 1),
      text: document.body.innerText, images: Array.from(document.images).every(i => i.naturalWidth === 500),
    }));
    assert(!result.error, result.error); assert(!result.overflow); assert(result.images);
    for (const expected of ['202603261151 (JM1050899-T)', 'THARSHANN RAO A/L NAGESRAW carrying on business as JAGA TECHNOLOGIES',
      'Founder & Proprietor', 'Sole Proprietorship / Pemilikan Tunggal', 'business@jagamy.com', '+601171113184', '08000 Sungai Petani', '2027-09-30']) assert(result.text.includes(expected), expected);
    assert(!/Sdn\.?\s*Bhd|\bDirector\b|MyKad|date of birth/i.test(result.text));
    const output = path.resolve(__dirname, '../output/pdf'); fs.mkdirSync(output, { recursive: true });
    await page.pdf({ path: path.join(output, 'JAGA_VERIFIED_COMPANY_SAMPLE_AGREEMENT.pdf'), preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false });
    await page.locator('.page').first().screenshot({ path: path.join(output, 'JAGA_VERIFIED_COMPANY_SAMPLE_AGREEMENT_preview.png') });
    console.log(`PASS verified-company sample: ${result.pages} A4 pages, official embedded logo, correct proprietor identity/designation, approved contacts, no overflow or unnecessary personal identifiers.`);
  } finally { if (browser) await browser.close(); }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
