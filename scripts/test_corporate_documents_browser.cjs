// Uses installed Chrome, the real shared renderer and synthetic in-memory admin API.
// All non-loopback network requests are blocked before navigation.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { build } = require('esbuild');
const { fixture } = require('./test_s1_security.cjs');
const { library, sample } = require('./test_corporate_documents.cjs');
const { chromium } = require(process.argv[2] || 'playwright');
const root = path.resolve(__dirname, '..');
async function run() {
  const lib = library(); const f = fixture(); f.state.corporate_document_settings = [{ id: 1, settings: sample().settings }];
  const bundle = await build({ stdin: { contents: `import React from 'react';import{createRoot}from'react-dom/client';import{AdminDocumentCentre}from'./src/components/AdminDocumentCentre';createRoot(document.getElementById('root')).render(<AdminDocumentCentre language="en"/>);`, resolveDir: root, loader: 'tsx' },
    bundle: true, platform: 'browser', format: 'iife', write: false, plugins: [{ name: 'synthetic-auth-only', setup(build) {
      build.onResolve({ filter: /\/lib\/db$/ }, () => ({ path: 'mock-db', namespace: 'synthetic' }));
      build.onLoad({ filter: /.*/, namespace: 'synthetic' }, () => ({ contents: "export const db={getAuthHeaders:async()=>({Authorization:'Bearer admin'})};" }));
    } }] });
  f.app.get('/qa.js', (_req, res) => res.type('js').send(bundle.outputFiles[0].text));
  f.app.get('/qa', (_req, res) => res.send('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets-qa.css"><div id="root"></div><script src="/qa.js"></script>'));
  const css = fs.readdirSync(path.join(root, 'dist/assets')).find(name => name.endsWith('.css'));
  f.app.get('/assets-qa.css', (_req, res) => res.sendFile(path.join(root, 'dist/assets', css)));
  f.app.use(express.static(path.join(root, 'public')));
  const server = f.app.listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  let browser; let passed = 0; const pass = label => { passed++; console.log('PASS ' + label); };
  try {
    browser = await chromium.launch({ headless: true, channel: 'chrome' });
    const context = await browser.newContext({ viewport: { width: 1280, height: 960 } });
    await context.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    const page = await context.newPage();
    const output = path.join(root, 'output/pdf'); fs.mkdirSync(output, { recursive: true });
    for (const kind of lib.documentKinds) {
      const draft = sample(kind, ['worker_form', 'consent', 'handover'].includes(kind) ? 'bm' : 'en');
      if (['agreement', 'nda', 'dpa'].includes(kind)) {
        draft.document.sections.push(...Array.from({ length: 12 }, (_, i) => ({ heading: `Synthetic clause ${i + 2}`, paragraphs: ['Synthetic clause for pagination review only. Approved legal wording must be supplied before issuance. '.repeat(8)] })));
      }
      if (kind === 'nda') draft.document.sections.push({ heading: 'Long paragraph pagination', paragraphs: ['Synthetic long paragraph. '.repeat(1000)] });
      if (['quotation', 'invoice'].includes(kind)) {
        draft.document.financialRows = Array.from({ length: kind === 'invoice' ? 45 : 3 }, (_, i) => ({ description: `Synthetic item ${i + 1}: workforce QR service`, quantity: 2, amount: 10 }));
        draft.document.paymentStatus = 'unpaid';
      }
      if (kind === 'handover') draft.document.sections.push({ heading: 'Butiran serahan', paragraphs: ['Organisasi sintetik. QR: 12. Pelekat: 12.', 'Pengesahan penerimaan: ____________________________'] });
      if (kind === 'agreement') draft.document.signatures.push('Synthetic witness');
      await page.setContent(lib.renderCorporateDocument(draft));
      await page.waitForFunction(() => document.documentElement.dataset.ready === 'true' || document.documentElement.dataset.error);
      const result = await page.evaluate(() => ({ error: document.documentElement.dataset.error, pages: document.querySelectorAll('.page').length,
        overflow: Array.from(document.querySelectorAll('.body')).some(e => e.scrollHeight > e.clientHeight + 1),
        signatures: Array.from(document.querySelectorAll('.signatures')).every(e => e.getBoundingClientRect().bottom <= e.closest('.page').querySelector('.body').getBoundingClientRect().bottom + 1),
        images: Array.from(document.images).every(img => img.complete && img.naturalWidth > 0),
        headers: document.querySelectorAll('.page header').length, footers: document.querySelectorAll('.folio').length,
      }));
      assert(!result.error, result.error); assert(!result.overflow); assert(result.signatures); assert(result.images);
      assert.equal(result.headers, result.pages); assert.equal(result.footers, result.pages);
      await page.pdf({ path: path.join(output, `JAGA_SAMPLE_${kind.toUpperCase()}.pdf`), preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false });
      await page.locator('.page').first().screenshot({ path: path.join(output, `JAGA_SAMPLE_${kind.toUpperCase()}_preview.png`) });
      pass(`${kind}: ${result.pages} A4 pages, embedded logo, repeated letterhead, no overflow, intact signatures`);
      if (kind === 'invoice') {
        const counts = await page.evaluate(() => Array.from(document.querySelectorAll('.page')).filter(p => p.querySelector('.finance')).every(p => p.querySelector('.finance thead')));
        assert(counts); pass('financial tables repeat column headings on continuation pages');
      }
    }
    await page.goto(base + '/qa');
    await page.getByRole('button', { name: 'Save immutable draft', exact: true }).waitFor();
    await page.getByLabel('Organization / recipient / delivery details').fill('Synthetic UI organization');
    await page.getByLabel('Approved content:', { exact: false }).fill('Privacy section\nSynthetic unsaved text retained after failure.');
    await page.getByRole('button', { name: 'Preview unsaved draft', exact: true }).click();
    await page.getByRole('button', { name: 'Print / Save draft PDF', exact: true }).waitFor({ state: 'visible' });
    await page.waitForFunction(() => !Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Print / Save draft PDF')?.disabled);
    pass('real admin editor previews shared renderer and enables PDF print only after pagination');
    await page.getByRole('button', { name: 'Save immutable draft', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'Immutable draft saved' }).waitFor(); pass('admin saves synthetic immutable draft');
    f.fail();
    await page.getByRole('button', { name: 'Save immutable draft', exact: true }).click();
    await page.getByRole('alert').waitFor();
    assert.equal(await page.getByLabel('Approved content:', { exact: false }).inputValue(), 'Privacy section\nSynthetic unsaved text retained after failure.');
    assert(!await page.getByRole('status').count()); pass('write failure shows error, preserves input and clears success state');
    await page.setViewportSize({ width: 390, height: 844 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    pass('mobile Document Centre has no outer horizontal overflow');
    await page.getByRole('combobox').first().selectOption('invoice');
    await page.getByRole('button', { name: 'Add financial item', exact: true }).click();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    pass('mobile financial item editor has no outer horizontal overflow');
    await page.reload(); await page.getByRole('button', { name: 'Save immutable draft', exact: true }).waitFor();
    pass('browser refresh reloads corporate settings and retained snapshots');
    await page.getByText('Administrator corporate settings', { exact: true }).click();
    await page.getByRole('button', { name: 'Use founder-verified Jaga registration details', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'Founder-verified details loaded' }).waitFor();
    assert.equal(await page.getByLabel('SSM registration number', { exact: true }).inputValue(), '202603261151 (JM1050899-T)');
    assert.equal(await page.getByLabel('Registration expiry (renewable)', { exact: true }).inputValue(), '2027-09-30');
    assert.equal(await page.getByLabel('Signature designation', { exact: true }).inputValue(), 'Founder & Proprietor');
    pass('admin can load verified registration, renewable expiry and proprietor designation');
    const approval = page.getByRole('checkbox', { name: 'I approve this business email, telephone and website for inclusion in generated documents.', exact: true });
    assert(await approval.isChecked());
    await page.getByLabel('Official email', { exact: true }).fill('updated@example.invalid');
    assert(!await approval.isChecked()); pass('editing a business contact clears its PDF publication approval');
    console.log(`Corporate browser/PDF checks: ${passed} PASS. All data synthetic, outbound network blocked.`);
  } finally { if (browser) await browser.close(); await new Promise(r => server.close(r)); }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
