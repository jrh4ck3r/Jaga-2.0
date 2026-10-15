// Synthetic, offline native-print PDFs; no environment files or database access.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');
const { buildSync } = require('esbuild');
const { chromium } = require(process.argv[2] || 'playwright');
const { sample } = require('./test_corporate_documents.cjs');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'tmp/pdfs', 'presentation-' + Date.now());
const bundle = buildSync({ stdin: { contents: "export * from './shared/documentPresentation'; export * from './shared/legalTemplates'; export * from './src/lib/corporateLetterhead';", resolveDir: root }, bundle: true, write: false, platform: 'node', format: 'cjs' });
const context = { module: { exports: {} }, crypto: require('node:crypto') };
vm.runInNewContext(bundle.outputFiles[0].text, context);
const lib = context.module.exports;
async function run() {
  fs.mkdirSync(output, { recursive: true });
  const original = sample();
  original.document.title = 'Synthetic agreement \u2014 bilingual';
  original.document.sections[0].paragraphs.push('DRAFT \u2014 PENDING LEGAL REVIEW', 'Date of Signing: ____________________ (Actual execution date, not the PDF preparation date)');
  const before = JSON.stringify(original);
  const html = lib.renderCorporateDocument(original);
  assert.equal(JSON.stringify(original), before, 'renderer must not mutate snapshot');
  assert(!html.includes('\u2014') && !html.includes('Actual execution date'));
  assert.throws(() => lib.assertCustomerDocumentText('Retained \u2014 snapshot'), /new draft version/);
  assert.throws(() => lib.assertCustomerDocumentText('NOT FOR SIGNATURE'), /new draft version/);
  const snapshots = [original, ...['quotation', 'invoice', 'handover', 'worker_form', 'letter'].map(kind => sample(kind)), ...lib.legalTemplates.map(t => ({ ...sample(), document: lib.buildLegalDocument(t.id, { organization_name: 'Synthetic Organization', agreement_reference: 'SYNTHETIC-REFERENCE' }, original.settings, false) }))];
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const files = [];
  try {
    const page = await browser.newPage(); await page.route('**/*', route => route.abort());
    for (let index = 0; index < snapshots.length; index++) {
      await page.setContent(lib.renderCorporateDocument(snapshots[index]));
      await page.waitForFunction(() => document.documentElement.dataset.ready === 'true' || !!document.documentElement.dataset.error);
      assert.equal(await page.locator('html').getAttribute('data-error'), null);
      lib.assertCustomerDocumentText(await page.locator('body').innerText());
      const file = path.join(output, `synthetic-${index}.pdf`); files.push(file);
      await page.pdf({ path: file, preferCSSPageSize: true, printBackground: true });
    }
    const python = process.env.DOCUMENT_QA_PYTHON || 'python';
    const verify = args => spawnSync(python, [path.join(root, 'scripts/verify_document_pdf_text.py'), ...args], { encoding: 'utf8' });
    const result = verify(files); assert.equal(result.status, 0, result.stdout + result.stderr); process.stdout.write(result.stdout);
    const retained = { ...sample(), renderedHtml: html.replace('Synthetic agreement - bilingual', 'Retained \u2014 original') };
    const retainedBefore = JSON.stringify(retained);
    const exporter = buildSync({ stdin: { contents: `import {downloadCorporatePdfs} from './src/lib/corporatePdfExport'; globalThis.exportRetained=()=>downloadCorporatePdfs([${JSON.stringify(retained)}], 'synthetic.pdf');`, resolveDir: root }, bundle: true, write: false, platform: 'browser', format: 'iife' });
    await page.setContent('<html><body></body></html>');
    await page.addScriptTag({ content: exporter.outputFiles[0].text });
    const rejection = await page.evaluate(async () => { try { await globalThis.exportRetained(); return ''; } catch (error) { return error.message; } });
    assert.match(rejection, /new draft version/, 'actual raster exporter must reject retained em dash');
    assert.equal(JSON.stringify(retained), retainedBefore);
    await page.setContent('<p>Deliberate regression: forbidden \u2014 punctuation</p>');
    const bad = path.join(output, 'negative-em-dash.pdf'); await page.pdf({ path: bad });
    assert.notEqual(verify([bad]).status, 0, 'extraction must fail on an em dash');
    console.log('PASS negative extracted-PDF regression, immutable input, retained-version guard, all legal masters');
    console.log('Synthetic PDFs: ' + output);
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
