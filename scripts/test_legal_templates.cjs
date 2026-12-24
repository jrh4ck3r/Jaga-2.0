// Synthetic only. Existing VM fixture replaces dotenv, auth, Supabase, email and outbound fetch.
const assert = require('node:assert/strict');
const { library, sample } = require('./test_corporate_documents.cjs');
const { fixture } = require('./test_s1_security.cjs');
const lib = library();
function syntheticValues() {
  const values = Object.fromEntries(Object.entries(lib.legalVariables).filter(([, f]) => f.group !== 'automatic').map(([key]) => [key, `Synthetic QA ${key.replaceAll('_', ' ')}`]));
  return { ...values, organization_name: 'SPS SYNTHETIC QA SERVICES — NOT A REAL REGISTERED CUSTOMER', organization_ssm: 'SYNTHETIC-REGISTRATION-FOR-TESTS-ONLY',
    organization_address: 'Synthetic QA address, Malaysia', organization_representative: 'Synthetic officer', organization_verified: 'yes',
    organization_business_email: 'synthetic@example.invalid', organization_privacy_contact: 'Synthetic privacy officer, synthetic@example.invalid',
    agreement_reference: 'JAGA-SPS-SYNTHETIC-QA', agreement_date: '2026-10-15', agreement_start_date: '2026-10-15', agreement_end_date: '2027-10-14',
    worker_name: '', worker_employee_id: '', worker_profile_reference: '', privacy_notice_version: '1.0.0',
    agreed_price: 'SYNTHETIC QUOTE ONLY: RM 10 for QA; no real transaction or tax determination', qr_sticker_quantity: '0', worker_profiles_provisioned: '0',
    recurring_worker_rate: '3.99', billing_cutoff: 'Synthetic agreed cutoff only: 23:59 Asia/Kuala_Lumpur on the previous month final day',
    initial_sticker_unit_price: '5.00',
    activation_status: 'Not activated — synthetic test', delivery_date: 'Not yet delivered', outstanding_issues: 'Synthetic test; no delivery or acceptance has occurred',
  };
}
async function run() {
  let count = 0; const check = (ok, label) => { assert(ok, label); count++; console.log('PASS ' + label); };
  const settings = sample().settings; const values = syntheticValues();
  check(lib.legalTemplates.length === 9 && new Set(lib.legalTemplates.map(t => t.id)).size === 9, 'eight masters plus a separately versioned BM privacy notice');
  for (const template of lib.legalTemplates) {
    check(template.approvalStatus === 'DRAFT — PENDING LEGAL REVIEW' && template.changeHistory.length > 0 && template.effectiveDate, `${template.id} starts pending legal review with version history`);
    check(template.clauses.length >= 6 && template.clauses.every(c => c.paragraphs.join(' ').length > 140), `${template.id} has full substantive clauses`);
    const document = lib.buildLegalDocument(template.id, values, settings);
    check(lib.validCorporateDocument(document) && !JSON.stringify(document.sections).includes('{{'), `${template.id} safely binds all variables`);
    const changed = lib.buildLegalDocument(template.id, { ...values, organization_name: 'SECOND SYNTHETIC ORGANIZATION', organization_address: 'Second synthetic address', organization_ssm: 'SECOND-SYNTHETIC-REG' }, settings);
    check(JSON.stringify(changed).includes('SECOND SYNTHETIC ORGANIZATION') && !JSON.stringify(changed).includes(values.organization_name), `${template.id} reuses wording for a different organization`);
    check(document.sections.map(c => c.heading).join('|') === changed.sections.map(c => c.heading).join('|'), `${template.id} preserves clause structure`);
  }
  const worker = lib.buildLegalDocument('jaga-worker-consent', values, settings);
  check(JSON.stringify(worker).includes('Unknown') && !/[☑✅]/.test(JSON.stringify(worker)), 'worker form has Unknown blood group and no selected consent');
  check(!JSON.stringify(worker.sections).includes('Synthetic QA worker name'), 'blank worker information stays blank');
  const malicious = lib.buildLegalDocument('jaga-mutual-nda', { ...values, organization_name: '<img src=x onerror=alert(1)>' }, settings);
  check(!lib.renderCorporateDocument({ schemaVersion: 1, status: 'draft', settings, document: malicious }).includes('<img src=x'), 'organization input cannot inject HTML');
  check(!lib.validateLegalValues({ ...values, organization_name: '{{jaga_business_name}}' }), 'nested variable/document logic injection rejected');
  check(!lib.validateLegalValues(JSON.parse('{"__proto__":"unapproved key"}')), 'prototype-named keys are outside the variable whitelist');
  assert.throws(() => lib.buildLegalDocument('jaga-b2b-service', { ...values, organization_ssm: '', organization_verified: '' }, settings)); count++; console.log('PASS unverified SPS / missing registration blocks strict generation');
  const bmNotice = lib.buildLegalDocument('jaga-worker-privacy-bm', values, settings);
  check(bmNotice.language === 'bm' && bmNotice.sections.some(s => s.heading === 'Hak dan aduan anda') && JSON.stringify(bmNotice.sections).includes('Pesuruhjaya'), 'BM notice contains substantive worker rights and complaint wording');
  check(bmNotice.signatures.length === 0 && lib.buildLegalDocument('jaga-worker-privacy-en', values, settings).signatures.length === 0, 'privacy notices do not become consent or signature forms');
  const f = fixture({ JAGA_LEGAL_APPROVER_AUTH_IDS: 'admin', JAGA_DOCUMENT_ISSUER_AUTH_IDS: 'admin' });
  const organizationId = '00000000-0000-4000-8000-000000000010';
  f.state.organizations.push({ id: organizationId, name: 'SPS' });
  f.state.corporate_document_settings = [{ id: 1, settings }];
  const server = f.app.listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = async (url, method = 'GET', body, token = 'admin') => {
    const res = await fetch(base + '/api/admin/legal/' + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: res.status, body: await res.json() };
  };
  try {
    for (const token of ['', 'a', 'b']) {
      check((await request('templates', 'GET', undefined, token)).status === 404, `legal library denies ${token || 'anonymous'} non-admin`);
      check((await request('drafts', 'POST', { templateId: 'jaga-b2b-service', variables: values }, token)).status === 404, `legal write denies ${token || 'anonymous'} non-admin`);
    }
    const masters = await request('templates'); check(masters.body.templates.length === 9 && !Object.keys(masters.body.approvals).length, 'server exposes no automatically approved master');
    check((await request('drafts', 'POST', { templateId: 'jaga-b2b-service', variables: { ...values, organization_ssm: '' }, organizationId })).status === 400, 'API rejects missing organization values');
    const saved = await request('drafts', 'POST', { templateId: 'jaga-b2b-service', variables: values, organizationId });
    check(saved.status === 201 && saved.body.snapshot.status === 'draft' && !saved.body.snapshot.renderedHtml.includes('PENDING LEGAL REVIEW'), 'server retains draft metadata without printing internal review labels');
    const id = saved.body.id;
    const linked = await request('drafts', 'POST', { templateId: 'jaga-company-authorization', variables: values, organizationId });
    check(linked.status === 201 && linked.body.snapshot.document.legal.organizationId === organizationId, 'retained variables link to an existing authorized organization record');
    check((await request('drafts', 'POST', { templateId: 'jaga-company-authorization', variables: values, organizationId: '00000000-0000-4000-8000-000000000099' })).status === 404, 'nonexistent organization record rejected');
    const history = await request('history');
    check(history.status === 200 && !JSON.stringify(history.body).includes('logoDataUrl') && !JSON.stringify(history.body).includes('renderedHtml'), 'history lists bounded metadata instead of full embedded documents');
    check((await request(`documents/${id}/issue`, 'POST', { acknowledgedTerms: true })).status === 409, 'unapproved template cannot issue');
    const evidence = { reviewer: 'Synthetic legal reviewer', reviewReference: 'SYNTHETIC LEGAL REVIEW EVIDENCE — NOT A LIVE LEGAL APPROVAL' };
    check((await request('templates/jaga-b2b-service/review', 'POST', { ...evidence, action: 'approve', acknowledgedLegalReview: true })).status === 409, 'approval requires an exact-version review request');
    check((await request('templates/jaga-b2b-service/review', 'POST', { ...evidence, action: 'request_review' })).status === 201, 'internal legal review request retained');
    check((await request('templates/jaga-b2b-service/review', 'POST', { ...evidence, action: 'approve', acknowledgedLegalReview: true })).status === 201, 'configured legal approver can record reviewed master version');
    const tamperedId = '00000000-0000-4000-8000-000000000020';
    const tampered = JSON.parse(JSON.stringify(saved.body.snapshot)); tampered.document.sections[0].paragraphs[0] = 'Unreviewed replacement wording';
    f.state.corporate_document_snapshots.push({ id: tamperedId, reference: values.agreement_reference, snapshot: tampered });
    check((await request(`documents/${tamperedId}/issue`, 'POST', { acknowledgedTerms: true })).status === 409, 'unreviewed custom clauses cannot use a master approval');
    const before = JSON.stringify(f.state.corporate_document_snapshots[0]);
    const issued = await request(`documents/${id}/issue`, 'POST', { acknowledgedTerms: true });
    check(issued.status === 201 && issued.body.snapshot.status === 'issued' && !issued.body.snapshot.renderedHtml.includes('ISSUED • UNSIGNED'), 'approved document keeps issue status in metadata and genuine blank signatures');
    check(JSON.stringify(f.state.corporate_document_snapshots[0]) === before, 'issue appends a new snapshot without altering the original');
    const duplicate = await request(`documents/${id}/issue`, 'POST', { acknowledgedTerms: true });
    check(duplicate.status === 200 && duplicate.body.id === issued.body.id && duplicate.body.duplicate, 'duplicate issue request returns same retained record');
    const approvalRow = f.state.corporate_document_snapshots.find(row => row.snapshot.status === 'legal_approved');
    approvalRow.snapshot.workflow.templateDigest = 'stale-digest';
    check((await request(`documents/${id}/issue`, 'POST', { acknowledgedTerms: true })).status === 409, 'changed master wording invalidates prior approval');
    f.fail(); check((await request('drafts', 'POST', { templateId: 'jaga-mutual-nda', variables: values, organizationId })).status === 503, 'failed legal draft write never reports completion');
  } finally { await new Promise(r => server.close(r)); }
  const unconfigured = fixture(); unconfigured.state.corporate_document_settings = [{ id: 1, settings }];
  const denied = unconfigured.app.listen(0, '127.0.0.1'); await new Promise(r => denied.once('listening', r));
  try {
    const url = `http://127.0.0.1:${denied.address().port}/api/admin/legal/`;
    for (const endpoint of ['templates/jaga-b2b-service/review', 'documents/00000000-0000-4000-8000-000000000000/issue']) {
      const response = await fetch(url + endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer admin' }, body: JSON.stringify({ action: 'approve', reviewer: 'Synthetic reviewer', reviewReference: 'Synthetic review evidence', acknowledgedLegalReview: true, acknowledgedTerms: true }) });
      check(response.status === 403, 'ordinary admin cannot self-enable approval or issuance');
    }
  } finally { await new Promise(r => denied.close(r)); }
  console.log(`Legal template checks: ${count} PASS; production, notifications and applied database permissions NOT ACCESSED.`);
}
module.exports = { syntheticValues };
if (require.main === module) run().catch(error => { console.error(error); process.exitCode = 1; });
