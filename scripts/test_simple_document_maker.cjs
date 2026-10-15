// Synthetic package only. Never start the customer localhost server or load .env.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const express = require('express');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { buildSync } = require('esbuild');
const { chromium } = require(process.argv[2] || 'playwright');
const { sample, library } = require('./test_corporate_documents.cjs');
const root = path.resolve(__dirname, '..');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const json = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2));
let checks = 0;
const check = (ok, label) => { assert(ok, label); checks++; console.log('PASS ' + label); };
async function run() {
  const cache = path.join(root, 'tmp/pdfs'); fs.mkdirSync(cache, { recursive: true });
  const testRoot = fs.mkdtempSync(path.join(cache, 'synthetic-maker-'));
  const folder = path.join(testRoot, 'documents/b2b/SYNTHETIC_CO');
  const source = path.join(folder, 'source'); fs.mkdirSync(path.join(source, 'rendered'), { recursive: true });
  fs.mkdirSync(path.join(testRoot, 'shared'), { recursive: true });
  fs.mkdirSync(path.join(testRoot, 'src/lib'), { recursive: true });
  fs.copyFileSync(path.join(root, 'src/lib/corporateLetterhead.ts'), path.join(testRoot, 'src/lib/corporateLetterhead.ts'));
  const docs = [sample('quotation'), sample('agreement')];
  docs[0].document.financialRows = [{ description: 'Synthetic initial subscription', quantity: 6, amount: 23.94 },
    { description: 'Synthetic stickers', quantity: 6, amount: 30 }]; docs[0].document.total = 53.94;
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  let server;
  try {
    const render = await browser.newPage();
    for (const [index, snapshot] of docs.entries()) {
      const html = library().renderCorporateDocument(snapshot);
      fs.writeFileSync(path.join(source, 'rendered', index + '.html'), html);
      await render.setContent(html); await render.locator('html[data-ready=true]').waitFor();
      await render.pdf({ path: path.join(folder, index + '.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true });
    }
    await render.close();
    const documents = docs.map((snapshot, index) => ({ file: index + '.pdf', document: snapshot.document,
      sha256: sha(fs.readFileSync(path.join(folder, index + '.pdf'))) }));
    const manifest = { executed: false, legal_approved: false, prepared_at: '2000-01-01T00:00:00Z', documents };
    json(path.join(source, 'package_manifest.json'), manifest);
    json(path.join(source, 'generated_documents.json'), { documents });
    json(path.join(source, 'identity.json'), { business_name: 'Synthetic Company Only', registration_number: 'SYNTHETIC-REG' });
    json(path.join(source, 'pending_fields.json'), {});
    json(path.join(source, 'commercial_terms.json'), { recurring_rate: { amount: '3.99' }, physical_sticker: { unit_price: '5.00' },
      initial_order_only: { worker_allocation: 6, physical_stickers: 6, illustrative_first_invoice_before_tax_cents: 5394 },
      initial_term_months: 12, termination_notice_calendar_days: 7, early_termination_fee: 0, continuation: 'month-to-month' });
    // Test-only generator records invocation. PDF bytes above use the existing shared letterhead.
    fs.writeFileSync(path.join(source, 'generate_package.cjs'), `
const fs=require('fs'),path=require('path');
if(fs.existsSync(path.join(__dirname,'fail-generation')))process.exit(1);
fs.writeFileSync(path.join(__dirname,'generator-invoked'),'synthetic-only');
`);
    const bundled = buildSync({ entryPoints: [path.join(root, 'scripts/localDocuments.ts')], bundle: true,
      platform: 'node', format: 'cjs', packages: 'external', write: false }).outputFiles[0].text;
    const scope = { module: { exports: {} }, require, URL, process: { argv: ['node', 'test', '--local-documents'], env: { NODE_ENV: 'test' }, execPath: process.execPath } };
    vm.runInNewContext(bundled, scope);
    const app = express();
    const ui = buildSync({ entryPoints: [path.join(root, 'src/localDocumentMain.tsx')], bundle: true,
      platform: 'browser', write: false, loader: { '.css': 'empty' }, define: { 'process.env.NODE_ENV': '"test"' } }).outputFiles[0].text;
    app.get('/qa.js', (_req, res) => res.type('js').send(ui));
    app.get('/logo.png', (_req, res) => res.sendFile(path.join(root, 'public/logo.png')));
    scope.module.exports.registerLocalDocuments(app, testRoot, 'unused-test-renderer', async html => html.replace('/src/localDocumentMain.tsx', '/qa.js'));
    app.use((_req, res) => res.status(404).json({ error: 'No production API' }));
    server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const initial = await fetch(base + '/local-documents');
    const html = await initial.text(); assert.equal(initial.status, 200, html);
    const token = html.match(/name="jaga-local-document-token" content="([a-f0-9]+)"/)[1];
    const headers = { 'X-Jaga-Local-Document-Token': token, 'Content-Type': 'application/json' };
    const get = (suffix, extra = {}) => fetch(base + '/api/local-documents/' + suffix, { headers: { ...headers, ...extra } });
    const post = body => fetch(base + '/api/local-documents/package/generate', { method: 'POST', headers, body: JSON.stringify(body) });
    check((await fetch(base + '/api/local-documents/package')).status === 403, 'missing capability denied');
    check((await get('package', { Origin: 'https://untrusted.invalid' })).status === 403, 'cross-origin denied');
    const hostDenied = await new Promise((resolve, reject) => {
      http.get(base + '/api/local-documents/package', { headers: { ...headers, Host: 'untrusted.invalid' } }, res => {
        res.resume(); res.on('end', () => resolve(res.statusCode));
      }).on('error', reject);
    });
    check(hostDenied === 403, 'non-loopback host denied');
    check((await get('OTHER_CO')).status === 404, 'another package denied');
    check((await get('package/document/0/other')).status === 404, 'invalid file format denied');
    check((await post({ path: '../escape', recurring_worker_rate: '0.01' })).status === 400, 'paths and rate forgery denied');
    check((await fetch(base + '/api/admin/overview')).status === 404, 'production API absent from local workspace');
    check((await get('SYNTHETIC_CO')).status === 200, 'legacy selected-package URL remains compatible');
    const external = [];
    async function open() {
      const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 390, height: 844 } });
      await context.route('**/*', route => { const url = route.request().url();
        if (url.startsWith(base + '/') || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
        external.push(url); return route.abort(); });
      const page = await context.newPage(); await page.goto(base + '/local-documents');
      await page.getByRole('combobox', { name: 'Company', exact: true }).waitFor();
      return { page, context };
    }
    let { page, context } = await open();
    check(await page.getByRole('combobox', { name: 'Company', exact: true }).inputValue() === 'SYNTHETIC_CO', 'generic company loads from private local JSON');
    for (const [index, name] of [[1, 'Service Agreement'], [0, 'Quotation']]) {
      await page.getByRole('combobox', { name: 'Document', exact: true }).selectOption(String(index));
      await page.getByRole('textbox', { name: 'Organization legal structure (verify against SSM)', exact: true }).fill('Synthetic test designation');
      await page.getByRole('button', { name: 'Preview', exact: true }).click();
      await page.getByRole('status').waitFor();
      await page.frameLocator('iframe').locator('html[data-ready=true]').waitFor();
      const downloadEvent = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Download PDF', exact: true }).click();
      const download = await downloadEvent;
      const downloaded = path.join(testRoot, 'download-' + index + '.pdf'); await download.saveAs(downloaded);
      check(sha(fs.readFileSync(downloaded)) === documents[index].sha256, name + ' download matches retained PDF');
    }
    check(fs.existsSync(path.join(source, 'generator-invoked')), 'only the fixed private generator was invoked');
    await context.close();
    ({ page, context } = await open());
    check(await page.getByRole('textbox', { name: 'Organization legal structure (verify against SSM)', exact: true }).inputValue() === 'Synthetic test designation', 'fresh browser context reloads persisted source');
    for (const item of documents) check(sha(fs.readFileSync(path.join(folder, item.file))) === item.sha256, 'retained PDF unchanged after reopening');
    json(path.join(source, 'package_manifest.json'), { ...manifest, status: 'issued' });
    const before = fs.readFileSync(path.join(source, 'maker_values.json'), 'utf8');
    check((await post({ support_terms: 'Do not overwrite issued material' })).status === 503, 'issued package write denied');
    check(fs.readFileSync(path.join(source, 'maker_values.json'), 'utf8') === before, 'issued source unchanged on denial');
    json(path.join(source, 'package_manifest.json'), manifest);
    fs.writeFileSync(path.join(source, 'fail-generation'), 'synthetic failure');
    check((await post({ support_terms: 'Synthetic safe retry' })).status === 503, 'generator failure never reports success');
    check(JSON.parse(fs.readFileSync(path.join(source, 'maker_values.json'), 'utf8')).support_terms === 'Synthetic safe retry', 'failed-generation input remains available for retry');
    check(external.length === 0, 'no external requests, accounts, notifications or database calls');
    await context.close();
    // Exercise the actual server.ts/Vite deny rules with this same synthetic package.
    const reserve = http.createServer(); reserve.listen(0, '127.0.0.1');
    await new Promise(resolve => reserve.once('listening', resolve));
    const port = reserve.address().port; await new Promise(resolve => reserve.close(resolve));
    for (const name of ['tmp', 'output']) {
      fs.mkdirSync(path.join(testRoot, name), { recursive: true });
      fs.writeFileSync(path.join(testRoot, name, 'private-synthetic.txt'), 'synthetic private fixture');
    }
    const env = { NODE_ENV: 'development' };
    for (const name of ['SystemRoot', 'WINDIR', 'PATH', 'TEMP', 'TMP']) if (process.env[name]) env[name] = process.env[name];
    const child = spawn(process.execPath, ['--import', pathToFileURL(require.resolve('tsx/esm')).href,
      path.join(root, 'server.ts'), '--local-documents', '--document-package', 'SYNTHETIC_CO', '--port', String(port)],
      { cwd: testRoot, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    try {
      await new Promise((resolve, reject) => {
        let log = ''; const timer = setTimeout(() => reject(new Error('Synthetic local server startup timeout: ' + log.slice(-1500))), 30000);
        child.stdout.on('data', chunk => { log += chunk; if (log.includes('Local document workspace:')) { clearTimeout(timer); resolve(); } });
        child.stderr.on('data', chunk => { log += chunk; });
        child.once('error', error => { clearTimeout(timer); reject(error); });
        child.once('exit', code => { clearTimeout(timer); reject(new Error('Synthetic local server exited: ' + code + ' ' + log.slice(-1500))); });
      });
      for (const file of [path.join(source, 'identity.json'), path.join(testRoot, 'tmp/private-synthetic.txt'), path.join(testRoot, 'output/private-synthetic.txt')]) {
        const response = await fetch(`http://127.0.0.1:${port}/@fs/` + file.replaceAll('\\', '/'));
        check(response.status === 403, 'actual Vite server denies private file: ' + path.relative(testRoot, file));
      }
      check((await fetch(`http://127.0.0.1:${port}/api/admin/overview`)).status === 404, 'actual local server keeps production API unmounted');
    } finally { child.kill(); }
    console.log(`Simple document maker: ${checks} PASS; synthetic artifacts retained at ${testRoot}`);
  } finally { if (server) await new Promise(resolve => server.close(resolve)); await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
