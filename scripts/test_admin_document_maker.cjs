// Synthetic in-memory Supabase/Auth only. Never load .env or call real services.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { build } = require('esbuild');
const { chromium } = require(process.argv[2] || 'playwright');
const { fixture } = require('./test_s1_security.cjs');
const { library, sample } = require('./test_corporate_documents.cjs');
const root = path.resolve(__dirname, '..');
const lib = library();
let checks = 0;
const check = (ok, label) => { assert(ok, label); checks++; console.log('PASS ' + label); };
async function run() {
  const f = fixture();
  const first = '11111111-1111-4111-8111-111111111111';
  const second = '22222222-2222-4222-8222-222222222222';
  f.state.organizations = [
    { id: first, name: 'Synthetic Company Alpha', contact_person: 'Synthetic Officer', contact_email: 'officer@example.invalid', contact_phone: 'SYNTHETIC-PHONE',
      status: 'inactive', category: 'other', billing_rate_per_worker: 3.99, sticker_unit_price: 5 },
    { id: second, name: 'Synthetic Company Beta', status: 'inactive', category: 'other', billing_rate_per_worker: 7, sticker_unit_price: 9 },
  ];
  const corporate = sample().settings;
  f.state.corporate_document_settings = [{ id: 1, settings: corporate }];
  f.state.corporate_document_snapshots = [];
  const orgsBefore = JSON.stringify(f.state.organizations), settingsBefore = JSON.stringify(f.state.corporate_document_settings);
  const qa = path.join(root, 'tmp/pdfs', 'admin-maker-' + Date.now()); fs.mkdirSync(qa, { recursive: true });
  const bundle = await build({ stdin: { contents: `import React from 'react'; import {createRoot} from 'react-dom/client';
    import {AdminOrganizationsView} from './src/components/AdminOrganizationsView';
    createRoot(document.getElementById('root')).render(<AdminOrganizationsView organizations={${JSON.stringify(f.state.organizations)}} lang="en" userId="admin" onRefresh={async()=>{}} onNavigateToReview={()=>{}} showToast={()=>{}}/>);`,
    resolveDir: root, loader: 'tsx' }, bundle: true, platform: 'browser', write: false, metafile: true,
    define: { 'process.env.NODE_ENV': '"test"' }, plugins: [{ name: 'synthetic-auth-only', setup(b) {
      b.onLoad({ filter: /[\\/]src[\\/]lib[\\/]db\.ts$/ }, () => ({ contents: `export const db={getAuthHeaders:async()=>({Authorization:'Bearer '+(new URL(location.href).searchParams.get('token')||'admin')})};`, loader: 'ts' }));
    } }] });
  check(!Object.keys(bundle.metafile.inputs).some(file => /spsOnboarding|scripts\/localDocuments/.test(file)), 'production UI graph has no customer preset or filesystem adapter');
  f.app.get('/qa.js', (_req, res) => res.type('js').send(bundle.outputFiles[0].text));
  f.app.get('/logo.png', (_req, res) => res.sendFile(path.join(root, 'public/logo.png')));
  f.app.get('/qa.css', (_req, res) => {
    const folder = path.join(root, 'dist/assets'); const file = fs.readdirSync(folder).find(name => /^index.*\.css$/.test(name));
    res.type('css').send(fs.readFileSync(path.join(folder, file)));
  });
  f.app.get('/qa', (_req, res) => res.type('html').send('<!doctype html><html><head><link rel="stylesheet" href="/qa.css"></head><body class="bg-slate-950"><div id="root"></div><script src="/qa.js"></script></body></html>'));
  const server = f.app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  async function request(endpoint, method = 'GET', body, token = 'admin') {
    const response = await fetch(base + '/api/admin/' + endpoint, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const text = await response.text(); let result;
    try { result = JSON.parse(text); } catch { result = { error: text }; }
    return { status: response.status, body: result };
  }
  let browser;
  try {
    const initial = lib.buildLegalDocument('jaga-b2b-service', { organization_name: f.state.organizations[0].name,
      organization_representative: 'Synthetic Officer', agreement_reference: 'SYNTHETIC-LEGAL-API', agreement_date: '', organization_verified: '' }, corporate, false, first);
    for (const token of ['', 'a']) {
      for (const endpoint of ['organizations', 'document-settings', 'documents']) check((await request(endpoint, 'GET', undefined, token)).status === 404, 'unauthorized ' + (token || 'anonymous') + ' denied ' + endpoint);
      check((await request('documents', 'POST', initial, token)).status === 404, 'unauthorized draft write denied');
    }
    const saved = await request('documents', 'POST', initial);
    check(saved.status === 201 && saved.body.snapshot.status === 'draft', 'pending factual fields save through basic draft API without lifecycle migration');
    for (const token of ['', 'a']) check((await request('documents/' + saved.body.id, 'GET', undefined, token)).status === 404, 'unauthorized snapshot retrieval denied');
    check(saved.body.snapshot.document.date === '' && saved.body.snapshot.document.legal.values.organization_verified === '', 'dates and identity confirmation are never fabricated');
    const old = JSON.stringify(f.state.corporate_document_snapshots[0]);
    const forged = structuredClone(initial); forged.sections[0].paragraphs[0] = 'Forged contractual clause';
    check((await request('documents', 'POST', forged)).status === 400, 'forged clauses inconsistent with variables rejected');
    const wrongValues = structuredClone(initial); wrongValues.legal.values.organization_name = 'Different unseen name';
    check((await request('documents', 'POST', wrongValues)).status === 400, 'factual variables cannot disagree with printed text');
    const missingOrg = lib.buildLegalDocument('jaga-b2b-service', initial.legal.values, corporate, false, '33333333-3333-4333-8333-333333333333');
    check((await request('documents', 'POST', missingOrg)).status === 404, 'nonexistent organization rejected');
    const badDate = structuredClone(initial); badDate.legal.values.agreement_date = '2026-02-30';
    check((await request('documents', 'POST', badDate)).status === 400, 'invalid factual date rejected');
    const metadata = (await request('documents')).body.documents;
    check(metadata[0].organizationId === first && !metadata[0].snapshot, 'bounded history exposes existing organization linkage without full snapshots');
    check((await request('documents/' + saved.body.id)).body.snapshot.document.legal.values.agreement_reference === 'SYNTHETIC-LEGAL-API', 'existing retrieval API returns retained factual values');
    check((await request('documents/' + saved.body.id, 'PUT', initial)).status === 404, 'snapshot update endpoint remains absent');
    browser = await chromium.launch({ headless: true, channel: 'chrome' });
    const context = await browser.newContext({ viewport: { width: 1280, height: 960 }, acceptDownloads: true });
    const external = [], requests = [];
    await context.route('**/*', route => {
      const url = route.request().url();
      if (url.startsWith(base + '/') || url.startsWith('data:') || url.startsWith('blob:')) { requests.push({ url, method: route.request().method() }); return route.continue(); }
      external.push(url); return route.abort();
    });
    const page = await context.newPage();
    await page.goto(base + '/qa');
    await page.getByRole('button', { name: 'Organization documents', exact: true }).first().click();
    const select = page.getByRole('combobox', { name: 'Document organization', exact: true });
    await select.waitFor();
    check(await select.inputValue() === first, 'Organizations → Documents selects existing organization');
    check(await page.getByLabel('Document date (YYYY-MM-DD)', { exact: true }).inputValue() === '', 'new agreement date starts blank');
    check(!await page.getByLabel('Organization identity checked', { exact: true }).isChecked(), 'organization verification starts explicitly unchecked');
    await page.getByLabel('Document / package reference', { exact: true }).fill('SYNTHETIC-BROWSER-AGREEMENT');
    await page.getByLabel('Organization identity checked', { exact: true }).check();
    await page.getByLabel('Organization registration / SSM', { exact: true }).fill('SYNTHETIC-REG-ONLY');
    check(!await page.getByLabel('Organization identity checked', { exact: true }).isChecked(), 'changing identity facts clears earlier verification acknowledgement');
    await page.getByRole('button', { name: 'Preview', exact: true }).click();
    await page.frameLocator('iframe').locator('html[data-ready=true]').waitFor();
    const text = await page.frameLocator('iframe').locator('body').innerText();
    check(text.includes('SYNTHETIC-REG-ONLY') && text.includes('Synthetic Company Alpha'), 'agreement preview consistently uses entered organization facts');
    await page.getByRole('button', { name: 'Save draft', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'Draft snapshot saved' }).waitFor();
    const firstBrowser = f.state.corporate_document_snapshots.find(row => row.reference === 'SYNTHETIC-BROWSER-AGREEMENT');
    const frozenFirst = JSON.stringify(firstBrowser);
    const downloadAgreement = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download PDF', exact: true }).click();
    const agreement = await downloadAgreement; const agreementFile = path.join(qa, 'agreement.pdf'); await agreement.saveAs(agreementFile);
    check(fs.readFileSync(agreementFile).subarray(0, 5).toString() === '%PDF-' && fs.statSync(agreementFile).size > 3000, 'existing PDF renderer downloads agreement PDF');
    await page.getByLabel('Organization registration / SSM', { exact: true }).fill('SYNTHETIC-REG-V2');
    await page.getByRole('button', { name: 'Save new version', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'Draft snapshot saved' }).waitFor();
    const versions = f.state.corporate_document_snapshots.filter(row => row.reference === 'SYNTHETIC-BROWSER-AGREEMENT');
    check(versions.length === 2 && versions[0].id !== versions[1].id && JSON.stringify(firstBrowser) === frozenFirst, 'new version appends a distinct immutable snapshot');
    f.state.corporate_document_settings[0].settings = { ...corporate, businessName: 'SYNTHETIC UPDATED BRAND' };
    await page.reload(); await page.getByRole('button', { name: 'Organization documents', exact: true }).first().click();
    await page.getByRole('button', { name: new RegExp(firstBrowser.id) }).click();
    await page.getByRole('status').filter({ hasText: 'Retained draft loaded' }).waitFor();
    check(await page.getByLabel('Organization registration / SSM', { exact: true }).inputValue() === 'SYNTHETIC-REG-ONLY', 'browser refresh and reopen restores earlier exact factual version');
    await page.getByRole('button', { name: 'Preview', exact: true }).click();
    await page.frameLocator('iframe').locator('html[data-ready=true]').waitFor();
    check(!(await page.frameLocator('iframe').locator('body').innerText()).includes('SYNTHETIC UPDATED BRAND'), 'reopened preview preserves historical branding after global settings change');
    f.state.corporate_document_settings[0].settings = corporate;
    await page.reload(); await page.getByRole('button', { name: 'Organization documents', exact: true }).first().click();
    await page.getByRole('button', { name: new RegExp(firstBrowser.id) }).click();
    await page.getByRole('status').filter({ hasText: 'Retained draft loaded' }).waitFor();
    await page.getByRole('combobox', { name: 'Document template', exact: true }).selectOption('workforce-quotation');
    const facts = { 'Quotation reference': 'SYNTHETIC-BROWSER-QUOTE', 'Quotation date': '2026-10-15',
      'Recipient details (confirmed identity and address)': 'Synthetic Company Alpha\nSYNTHETIC-REG-ONLY\nSynthetic address only',
      'Initial worker quantity': '6', 'Initial sticker quantity': '6', 'Recurring rate per worker (RM/month)': '3.99', 'Sticker unit price (RM)': '5.00' };
    for (const [label, value] of Object.entries(facts)) await page.getByLabel(label, { exact: true }).fill(value);
    await page.getByRole('button', { name: 'Preview', exact: true }).click();
    await page.frameLocator('iframe').locator('html[data-ready=true]').waitFor();
    check((await page.frameLocator('iframe').locator('body').innerText()).includes('53.94'), 'quotation uses existing canonical builder: RM53.94');
    await page.getByRole('button', { name: 'Save draft', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'Draft snapshot saved' }).waitFor();
    const retainedQuote = f.state.corporate_document_snapshots.find(row => row.reference === 'SYNTHETIC-BROWSER-QUOTE');
    check(retainedQuote.snapshot.document.paymentStatus === 'not_applicable' && retainedQuote.snapshot.document.workforce.organizationReference === first, 'quotation retains organization source without asserting payment');
    const forgedQuote = structuredClone(retainedQuote.snapshot.document); forgedQuote.total = 0.01;
    check((await request('documents', 'POST', forgedQuote)).status === 400, 'forged quotation total rejected');
    const downloadQuote = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download PDF', exact: true }).click();
    const quoteDownload = await downloadQuote; const quoteFile = path.join(qa, 'quotation.pdf'); await quoteDownload.saveAs(quoteFile);
    check(fs.readFileSync(quoteFile).subarray(0, 5).toString() === '%PDF-' && fs.statSync(quoteFile).size > 3000, 'existing PDF renderer downloads quotation PDF');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(qa, 'mobile.png') });
    await select.selectOption(second);
    check(await page.getByLabel('Quotation reference', { exact: true }).inputValue() !== 'SYNTHETIC-BROWSER-QUOTE', 'switching organization clears prior organization factual defaults');
    check(await page.getByRole('button', { name: /SYNTHETIC-BROWSER-/ }).count() === 0, 'history filters by existing organization id');
    await select.selectOption(first);
    await page.getByRole('button', { name: new RegExp(retainedQuote.id) }).click();
    await page.getByRole('status').filter({ hasText: 'Retained draft loaded' }).waitFor();
    check(await page.getByLabel('Recipient details (confirmed identity and address)', { exact: true }).inputValue() === facts['Recipient details (confirmed identity and address)'], 'quotation reopen preserves exact recipient and source values');
    await page.getByLabel('Agreed payment terms', { exact: true }).fill('Synthetic retry input');
    f.fail();
    const countBeforeFailure = f.state.corporate_document_snapshots.length;
    await page.getByRole('button', { name: 'Save new version', exact: true }).click();
    await page.getByRole('alert').waitFor();
    check(f.state.corporate_document_snapshots.length === countBeforeFailure && await page.getByLabel('Agreed payment terms', { exact: true }).inputValue() === 'Synthetic retry input', 'failed persistence preserves input and never claims a new snapshot');
    check(JSON.stringify(f.state.organizations) === orgsBefore && JSON.stringify(f.state.corporate_document_settings) === settingsBefore, 'no organization activation or global corporate-default writes');
    check(f.writes.every(item => item.table === 'corporate_document_snapshots' && item.operation === 'insert'), 'all writes are append-only snapshot inserts');
    check(JSON.stringify(f.state.corporate_document_snapshots[0]) === old, 'original pending draft remains byte-for-byte unchanged');
    check(external.length === 0 && !requests.some(item => /local-documents|\/scan|payment|subscription|sms/i.test(item.url)), 'no external services, file API, scans, payments or messages invoked');
    await context.close();
    console.log(`Admin document maker: ${checks} PASS; synthetic PDF/browser artifacts: ${qa}`);
  } finally { if (browser) await browser.close(); await new Promise(resolve => server.close(resolve)); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
