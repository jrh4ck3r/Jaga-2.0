// Synthetic data and in-memory API only. No .env/live Supabase/payments/alerts.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { library, sample } = require('./test_corporate_documents.cjs');
const { syntheticValues } = require('./test_legal_templates.cjs');
const { fixture } = require('./test_s1_security.cjs');
const ORG_ID = '00000000-0000-4000-8000-000000000010';
const OTHER_ORG_ID = '00000000-0000-4000-8000-000000000011';
function syntheticFinancial(kind = 'invoice', workers = 8) {
  return { kind, reference: kind === 'invoice' ? 'SYNTHETIC-INV-202611' : 'SYNTHETIC-INITIAL-QUOTE', date: '2026-11-01',
    organizationReference: ORG_ID, recipient: 'SPS — SYNTHETIC PREVIEW ONLY\nSynthetic registration/address/officer; no customer record',
    commencementDate: '', paymentTerms: '', taxTreatment: '',
    ...(kind === 'quotation' ? { recurringRate: '3.99', initialWorkers: 6, initialStickers: 6, stickerUnitPrice: '5.00' }
      : { billingSnapshot: { reference: 'SYNTHETIC-SNAPSHOT-202611', organizationReference: ORG_ID, periodStart: '2026-11-01', periodEnd: '2026-11-30',
        cutoffRule: 'SYNTHETIC AGREED RULE ONLY: final day before cycle, 23:59 Asia/Kuala_Lumpur', cutoffAt: '2026-10-31T15:59:00Z', confirmedAt: '2026-10-31T16:00:00Z', billableWorkers: workers, unitRate: '3.99' } }) };
}
async function run() {
  const lib = library(); const settings = { ...lib.verifiedJagaCorporateSettings, logoDataUrl: sample().settings.logoDataUrl };
  let checks = 0; const check = (value, label) => { assert(value, label); checks++; console.log('PASS ' + label); };
  const quote = lib.buildWorkforceFinancialDocument(syntheticFinancial('quotation'), settings);
  check(quote.financialRows[0].quantity === 6 && quote.financialRows[0].amount === 30 && quote.financialRows[1].amount === 23.94 && quote.total === 53.94, 'initial six workers and six RM5 stickers use exact cents');
  const source = syntheticFinancial(); const invoice = lib.buildWorkforceFinancialDocument(source, settings);
  check(invoice.financialRows.length === 1 && invoice.financialRows[0].quantity === 8 && invoice.total === 31.92, 'monthly invoice uses eight source-snapshot workers, not initial six or stickers');
  source.billingSnapshot.billableWorkers = 900; source.billingSnapshot.unitRate = '99.00';
  check(invoice.total === 31.92 && invoice.workforce.billingSnapshot.billableWorkers === 8 && invoice.workforce.billingSnapshot.unitRate === '3.99', 'later source/roster/rate mutation cannot alter constructed invoice');
  const next = syntheticFinancial('invoice', 9); next.billingSnapshot.reference = 'SYNTHETIC-SNAPSHOT-202612'; next.billingSnapshot.periodStart = '2026-12-01'; next.billingSnapshot.periodEnd = '2026-12-31';
  next.billingSnapshot.cutoffAt = '2026-11-30T15:59:00Z'; next.billingSnapshot.confirmedAt = '2026-11-30T16:00:00Z'; next.reference = 'SYNTHETIC-INV-202612';
  check(lib.buildWorkforceFinancialDocument(next, settings).total === 35.91 && invoice.total === 31.92, 'next-cycle snapshot produces its own invoice without repricing earlier cycle');
  check(lib.buildWorkforceFinancialDocument(syntheticFinancial('invoice', 0), settings).total === 0, 'zero billable workers is explicit and never replaced by initial allocation');
  const other = syntheticFinancial('quotation'); other.organizationReference = OTHER_ORG_ID; other.recipient = 'OTHER SYNTHETIC ORGANIZATION'; other.recurringRate = '4.25'; other.initialWorkers = 2; other.initialStickers = 1;
  check(lib.buildWorkforceFinancialDocument(other, settings).total === 13.5, 'other organizations can use configurable quantities and worker rates');
  for (const [label, mutate] of [
    ['missing snapshot', x => delete x.billingSnapshot], ['wrong organization', x => x.billingSnapshot.organizationReference = 'OTHER'],
    ['fractional headcount', x => x.billingSnapshot.billableWorkers = 1.5], ['negative headcount', x => x.billingSnapshot.billableWorkers = -1],
    ['invalid rate', x => x.billingSnapshot.unitRate = '3.999'], ['invalid date', x => x.billingSnapshot.periodStart = '2026-02-30'],
    ['reversed period', x => x.billingSnapshot.periodEnd = '2026-10-01'], ['missing cutoff', x => x.billingSnapshot.cutoffRule = ''],
    ['confirmation before cutoff', x => x.billingSnapshot.confirmedAt = '2026-10-01T00:00:00Z'],
  ]) { const input = syntheticFinancial(); mutate(input); assert.throws(() => lib.buildWorkforceFinancialDocument(input, settings)); check(true, label + ' rejected'); }
  const values = { ...syntheticValues(), agreement_start_date: '', recurring_worker_rate: '3.99', service_scope: 'Synthetic workforce emergency QR service; dynamic enrollment' };
  const agreement = lib.buildLegalDocument('jaga-b2b-service', values, settings, false);
  const clauses = JSON.stringify(agreement.sections);
  check(agreement.version === '1.1.0' && !clauses.match(/six|6 workers|6 stickers/i), 'new master version contains no initial six-worker/sticker allocation');
  check(clauses.includes('12 months') && clauses.includes('seven days') && clauses.includes('without an early termination fee') && clauses.includes('month to month') && clauses.includes('following billing cycle'), 'required term/termination/continuation and workforce-change clauses preserved');
  check(clauses.includes('Required: Service start date') && !clauses.includes('term begins 2026-11'), 'commencement is pending and not inferred from document date');
  assert.throws(() => lib.buildLegalDocument('jaga-b2b-service', values, settings, true)); check(true, 'unconfirmed commencement blocks strict legal generation');
  const f = fixture(); f.state.corporate_document_settings = [{ id: 1, settings }];
  f.state.organizations.push({ id: ORG_ID, name: 'SPS Synthetic' });
  const server = f.app.listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r));
  async function post(document, token = 'admin') { const r = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/documents`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID(), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(document) }); return { status: r.status, body: await r.json() }; }
  try {
    for (const token of ['', 'a', 'b']) check((await post(invoice, token)).status === 404, `${token || 'anonymous'} cannot save workforce financial drafts`);
    check((await post(invoice)).status === 400, 'invoice snapshot confirmation required server-side');
    const tampered = JSON.parse(JSON.stringify(invoice)); tampered.financialRows[0].quantity = 600; tampered.total = 0;
    check((await post({ ...tampered, billingSnapshotConfirmed: true })).status === 400, 'forged quantities/totals rejected against canonical source snapshot');
    check((await post({ ...invoice, paymentStatus: 'paid', billingSnapshotConfirmed: true })).status === 400, 'financial drafts cannot grant paid status');
    const saved = await post({ ...invoice, billingSnapshotConfirmed: true });
    check(saved.status === 201 && saved.body.snapshot.status === 'draft' && saved.body.snapshot.document.total === 31.92, 'admin retains canonical unpaid invoice draft and snapshot basis');
    const original = JSON.stringify(f.state.corporate_document_snapshots);
    check((await post(quote)).status === 201 && JSON.stringify(f.state.corporate_document_snapshots[0]) === JSON.stringify(JSON.parse(original)[0]), 'new quotation appends without rewriting retained invoice');
    f.fail('corporate_document_snapshots');
    check((await post({ ...invoice, billingSnapshotConfirmed: true })).status === 503, 'failed snapshot persistence reports failure');
  } finally { await new Promise(r => server.close(r)); }
  console.log(`Workforce document checks: ${checks} PASS; production NOT ACCESSED.`);
}
module.exports = { syntheticFinancial };
if (require.main === module) run().catch(e => { console.error(e); process.exitCode = 1; });
