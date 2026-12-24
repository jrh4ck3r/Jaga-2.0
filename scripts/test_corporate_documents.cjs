// In-memory API fixture only. No .env, live Supabase, legal issuance or notification clients.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { buildSync } = require('esbuild');
const vm = require('node:vm');
const path = require('node:path');
const { fixture } = require('./test_s1_security.cjs');
const SYNTHETIC_ORG_ID = '00000000-0000-4000-8000-000000000010';
function library() {
  const bundle = buildSync({ stdin: { contents: "export * from './shared/corporateDocuments'; export * from './shared/jagaCorporateDefaults'; export * from './shared/legalTemplates'; export * from './shared/workforceDocuments'; export * from './src/lib/corporateLetterhead';", resolveDir: path.resolve(__dirname, '..') }, bundle: true, format: 'cjs', platform: 'node', write: false });
  const context = { module: { exports: {} }, exports: {}, crypto: require('node:crypto') };
  vm.runInNewContext(bundle.outputFiles[0].text, context); return context.module.exports;
}
const lib = library();
function sample(kind = 'agreement', language = 'en') {
  const logo = 'data:image/png;base64,' + require('node:fs').readFileSync(path.resolve(__dirname, '../public/logo.png')).toString('base64');
  return {
    schemaVersion: 1, status: 'draft', settings: {
      ...lib.blankCorporateSettings, proprietorName: 'Synthetic proprietor',
      commencementDate: '2026-09-30', registrationDate: '2026-10-01', registrationExpiry: '2027-09-30', contactDetailsApproved: true,
      logoDataUrl: logo, businessName: 'JAGA TECHNOLOGIES',
      ssmNumber: 'SYNTHETIC - NOT A REGISTRATION', address: 'Synthetic QA address only. Not a registered business address.\nMalaysia',
      email: 'synthetic@example.invalid', telephone: 'NOT A LIVE NUMBER', website: 'jagamy.com', signatory: 'Synthetic signatory'
    },
    document: {
      kind, language, organizationId: SYNTHETIC_ORG_ID, reference: `JAGA-DRAFT-QA-${kind.toUpperCase()}`, date: '2026-10-15', version: 'QA 1.0',
      ...(kind === 'quotation' || kind === 'invoice' || kind === 'receipt'
        ? { financialRows: [{ description: 'Synthetic QA item', quantity: 2, unitPrice: 5, amount: 10 }], subtotal: 10, total: 10 }
        : {}),
      recipient: 'SYNTHETIC COMPANY - NOT A LIVE CUSTOMER\nNur Aisyah binti Abdullah / 王伟 / தமிழ்ச் செல்வன்\nSynthetic site address, Malaysia',
      sections: [{ heading: language === 'bm' ? 'Tujuan sampel' : 'Sample purpose', paragraphs: [language === 'bm' ? 'Dokumen ini menggunakan data sintetik untuk semakan reka bentuk sahaja. Ini bukan dokumen undang-undang yang dikeluarkan.' : 'This document uses synthetic information for design review only. It is not an issued legal document.'] }],
      signatures: ['Synthetic Jaga signatory', language === 'bm' ? 'Wakil penerima' : 'Recipient representative']
    }
  };
}
async function run() {
  let passed = 0; const check = (value, label) => { assert(value, label); passed++; console.log('PASS ' + label); };
  const f = fixture(); f.state.organizations.push({ id: SYNTHETIC_ORG_ID, name: 'Synthetic Company' });
  const server = f.app.listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  async function request(url, method = 'GET', body, token = 'admin') {
    const response = await fetch(base + '/api/admin/' + url, { method, headers: { 'Content-Type': 'application/json', ...(method === 'POST' ? { 'Idempotency-Key': crypto.randomUUID() } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, data: await response.json() };
  }
  try {
    for (const token of ['', 'a', 'b']) for (const url of ['document-settings', 'documents']) {
      check((await request(url, 'GET', undefined, token)).status === 404, `non-admin ${token || 'anonymous'} cannot read ${url}`);
      check((await request(url, url === 'document-settings' ? 'PUT' : 'POST', {}, token)).status === 404, `non-admin ${token || 'anonymous'} cannot write ${url}`);
    }
    check((await request('document-settings', 'PUT', { ...sample().settings, logoDataUrl: 'https://example.invalid/logo.svg' })).status === 400, 'remote/SVG logo denied');
    check((await request('document-settings', 'PUT', sample().settings)).status === 200, 'admin settings persisted with embedded official PNG');
    const verified = { ...lib.verifiedJagaCorporateSettings, logoDataUrl: sample().settings.logoDataUrl };
    check(lib.validCorporateSettings(verified), 'founder-verified registration profile passes validation');
    const verifiedSave = await request('document-settings', 'PUT', { ...verified, mykad: 'FORBIDDEN_SYNTHETIC_VALUE', dateOfBirth: 'FORBIDDEN_SYNTHETIC_VALUE' });
    check(verifiedSave.status === 200 && verifiedSave.data.settings.registrationExpiry === '2027-09-30', 'approved admin path stores renewable registration expiry');
    check(!('mykad' in verifiedSave.data.settings) && !('dateOfBirth' in verifiedSave.data.settings), 'personal identifiers are excluded from persisted settings');
    // The lightweight fixture appends upserts; emulate the real database primary-key replacement for subsequent reads.
    f.state.corporate_document_settings = [{ id: 1, settings: verifiedSave.data.settings }];
    const verifiedHtml = lib.renderCorporateDocument({ ...sample(), settings: verified });
    check(verifiedHtml.includes('THARSHANN RAO A/L NAGESRAW carrying on business as JAGA TECHNOLOGIES'), 'agreement uses proprietor as contracting party');
    check(verifiedHtml.includes('Founder &amp; Proprietor') && verifiedHtml.includes('Sole Proprietorship / Pemilikan Tunggal'), 'correct legal structure and signature designation');
    check(!lib.validCorporateSettings({ ...verified, signatoryDesignation: 'Company Director' }), 'incorporated-company director designation rejected');
    check(!lib.validCorporateSettings({ ...verified, registrationExpiry: '2027-02-30' }), 'invalid renewal date rejected');
    const withheldHtml = lib.renderCorporateDocument({ ...sample(), settings: { ...verified, contactDetailsApproved: false } });
    check(!withheldHtml.includes('jagamybiz@gmail.com') && !withheldHtml.includes('+601171113184'), 'unapproved business contacts omitted from generated HTML');
    for (const kind of lib.documentKinds) {
      const draft = sample(kind); check(lib.validCorporateDocument(draft.document), `${kind} document validation`);
      const saved = await request('documents', 'POST', draft.document);
      if (kind === 'receipt') {
        check(saved.status === 400, 'receipt cannot be created directly as an unpaid draft');
      } else {
        check(saved.status === 201 && saved.data.snapshot.renderedHtml.includes('data:image/png;base64,'), `${kind} immutable draft stores shared HTML and logo`);
      }
    }
    const original = JSON.stringify(f.state.corporate_document_snapshots);
    f.state.corporate_document_settings[0].settings = { ...sample().settings, address: 'Updated synthetic address' };
    check(JSON.stringify(f.state.corporate_document_snapshots) === original, 'branding changes do not mutate saved snapshots');
    const old = await request('documents/' + f.state.corporate_document_snapshots[0].id);
    check(old.data.snapshot.settings.address !== 'Updated synthetic address', 'snapshot retrieval preserves original settings');
    check((await request('documents', 'POST', { ...sample('invoice').document, paymentStatus: 'paid' })).status === 400, 'draft endpoint cannot assert paid status');
    check((await request('documents', 'POST', { ...sample().document, kind: 'bad' })).status === 400, 'unknown template rejected');
    const dangerous = sample('letter'); dangerous.document.recipient = '<img src=x onerror=alert(1)>';
    check(!lib.renderCorporateDocument(dangerous).includes('<img src=x'), 'customer text escaped before HTML rendering');
    check(!lib.validCorporateDocument({ ...sample('invoice').document, financialRows: [{ description: 'Bad', quantity: 1, amount: Infinity }] }), 'nonfinite financial values rejected');
    f.fail(); check((await request('document-settings', 'PUT', sample().settings)).status === 503, 'failed settings write never reports success');
    check((await request('documents', 'POST', sample().document)).status === 503, 'failed snapshot write never reports success');
    console.log(`Corporate document checks: ${passed} PASS. Database grants: NOT VERIFIED (no live database contacted).`);
  } finally { await new Promise(r => server.close(r)); }
}
module.exports = { library, sample };
if (require.main === module) run().catch(e => { console.error(e); process.exitCode = 1; });
