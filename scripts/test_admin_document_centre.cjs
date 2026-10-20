// End-to-end verification for Admin Document Centre: 12 document families, builders, punctuation & snapshot safety.
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const vm = require('node:vm');
const path = require('node:path');
const fs = require('node:fs');

function loadModules() {
  const bundle = buildSync({
    stdin: {
      contents: `
        export * from './shared/corporateDocuments';
        export * from './shared/jagaCorporateDefaults';
        export * from './shared/legalTemplates';
        export * from './shared/workforceDocuments';
        export * from './shared/serviceOverviewDocument';
        export * from './shared/documentPresentation';
        export * from './src/lib/corporateLetterhead';
      `,
      resolveDir: path.resolve(__dirname, '..')
    },
    bundle: true,
    format: 'cjs',
    platform: 'node',
    write: false
  });
  const context = { module: { exports: {} }, exports: {}, crypto: require('node:crypto') };
  vm.runInNewContext(bundle.outputFiles[0].text, context);
  return context.module.exports;
}

const lib = loadModules();

async function run() {
  let passed = 0;
  const check = (value, label) => {
    assert(value, label);
    passed++;
    console.log('PASS ' + label);
  };

  console.log('=== ADMIN DOCUMENT CENTRE EXTENDED VERIFICATION SUITE ===');

  // 1. Corporate settings verification
  check(lib.validCorporateSettings(lib.verifiedJagaCorporateSettings), 'Verified JAGA corporate settings pass validation');
  check(lib.verifiedJagaCorporateSettings.businessName === 'JAGA TECHNOLOGIES', 'Business name is JAGA TECHNOLOGIES');
  check(lib.verifiedJagaCorporateSettings.ssmNumber === '202603261151 (JM1050899-T)', 'SSM registration number is verified');
  check(lib.verifiedJagaCorporateSettings.signatory === 'THARSHANN RAO A/L NAGESRAW', 'Signatory is founder & proprietor');

  // 2. Test punctuation normalization across all text - NO EM DASHES (\u2014) in customer PDFs
  const textWithEmDash = 'Jaga platform — workforce safety and emergency response — guaranteed.';
  const normalizedText = lib.customerDocumentText(textWithEmDash);
  check(!normalizedText.includes('\u2014'), 'customerDocumentText replaces em dash with standard spaced hyphen');
  check(normalizedText.includes(' - '), 'customerDocumentText inserts standard spaced hyphen');
  assert.doesNotThrow(() => lib.assertCustomerDocumentText(normalizedText), 'assertCustomerDocumentText passes for normalized text');

  // 3. Organization auto-fill mapping
  const sampleOrg = {
    id: 'org-test-uuid',
    name: 'Mega Bina Construction Sdn Bhd',
    ssm_registration_number: '202301012345',
    business_address: 'Level 12, Menara Mega, 50450 Kuala Lumpur',
    contact_person: 'En. Ahmad bin Razak',
    contact_email: 'ahmad@megabina.com.my',
    contact_phone: '+60123456789',
    billing_rate_per_worker: 3.99,
    sticker_unit_price: 5.00
  };

  const recipientString = [
    sampleOrg.name,
    sampleOrg.ssm_registration_number ? `SSM: ${sampleOrg.ssm_registration_number}` : '',
    `Attn: ${sampleOrg.contact_person}`,
    sampleOrg.business_address,
    `Tel: ${sampleOrg.contact_phone} | Email: ${sampleOrg.contact_email}`
  ].filter(Boolean).join('\n');

  check(recipientString.includes('Mega Bina Construction Sdn Bhd'), 'Recipient string contains organization name');
  check(recipientString.includes('SSM: 202301012345'), 'Recipient string contains SSM');
  check(recipientString.includes('En. Ahmad bin Razak'), 'Recipient string contains contact person');

  // 4. Test B2B Service Overview Builder in EN & BM
  const serviceOverviewEN = lib.buildServiceOverviewDocument({
    reference: 'JAGA-SO-2026-001',
    date: '2026-10-21',
    language: 'en',
    recipient: recipientString,
    commencementDate: '2026-11-01',
    pricingSummary: 'RM3.99 / worker / month + RM5.00 / sticker',
    notes: 'Includes on-site briefing.'
  });
  check(serviceOverviewEN.kind === 'letter' || serviceOverviewEN.kind === 'agreement', 'B2B Service Overview uses letter or agreement kind');
  check(serviceOverviewEN.sections.length >= 5, 'B2B Service Overview EN has complete structured sections');
  check(serviceOverviewEN.sections.some(s => s.heading.includes('Platform Architecture')), 'EN Service Overview covers Platform Architecture');
  check(lib.validCorporateDocument(serviceOverviewEN), 'B2B Service Overview EN passes validCorporateDocument');

  const serviceOverviewBM = lib.buildServiceOverviewDocument({
    reference: 'JAGA-SO-2026-002',
    date: '2026-10-21',
    language: 'bm',
    recipient: recipientString,
    commencementDate: '2026-11-01',
    pricingSummary: 'RM3.99 / pekerja / bulan + RM5.00 / pelekat'
  });
  check(serviceOverviewBM.sections.some(s => s.heading.includes('Seni Bina')), 'BM Service Overview covers Seni Bina Platform');
  check(lib.validCorporateDocument(serviceOverviewBM), 'B2B Service Overview BM passes validCorporateDocument');

  // 5. Test Quotation Builder
  const quoteDoc = lib.buildWorkforceFinancialDocument({
    kind: 'quotation',
    reference: 'JAGA-QUO-2026-001',
    date: '2026-10-21',
    organizationReference: sampleOrg.name,
    recipient: recipientString,
    commencementDate: '2026-11-01',
    paymentTerms: '30 days upon invoice issuance',
    taxTreatment: 'Prices in Ringgit Malaysia (MYR), zero-rated or exclusive of SST if applicable',
    initialWorkers: 50,
    initialStickers: 50,
    recurringRate: '3.99',
    stickerUnitPrice: '5.00',
  }, lib.verifiedJagaCorporateSettings);
  check(quoteDoc.kind === 'quotation', 'Workforce quotation matches kind');
  check(quoteDoc.financialRows && quoteDoc.financialRows.length >= 2, 'Workforce quotation has line items table');
  check(quoteDoc.total.toFixed(2) === '449.50', 'Quotation calculates exact RM 449.50 for 50 workers & 50 stickers');
  check(lib.validCorporateDocument(quoteDoc), 'Quotation passes validCorporateDocument');

  // 6. Test Tax Invoice Builder
  const invoiceDoc = lib.buildWorkforceFinancialDocument({
    kind: 'invoice',
    reference: 'JAGA-INV-2026-001',
    date: '2026-10-21',
    organizationReference: sampleOrg.name,
    recipient: recipientString,
    commencementDate: '2026-11-01',
    paymentTerms: 'Payment due within 14 days',
    taxTreatment: 'Prices in Ringgit Malaysia (MYR)',
    billingSnapshot: {
      reference: 'SNAP-2026-001',
      organizationReference: sampleOrg.name,
      periodStart: '2026-10-01',
      periodEnd: '2026-10-31',
      cutoffRule: 'End of month',
      cutoffAt: '2026-10-31T17:00:00.000Z',
      confirmedAt: '2026-10-31T17:30:00.000Z',
      billableWorkers: 30,
      unitRate: '3.99'
    }
  }, lib.verifiedJagaCorporateSettings);
  check(invoiceDoc.kind === 'invoice', 'Workforce invoice matches kind');
  check(invoiceDoc.financialRows && invoiceDoc.financialRows.length >= 1, 'Workforce invoice has line items table');
  check(invoiceDoc.total.toFixed(2) === '119.70', 'Monthly invoice calculates RM 119.70 for 30 active workers');
  check(lib.validCorporateDocument(invoiceDoc), 'Tax Invoice passes validCorporateDocument');

  // 7. Test all 9 Legal Master Templates
  const legalTemplateIds = [
    'jaga-b2b-service',
    'jaga-mutual-nda',
    'jaga-data-processing',
    'jaga-worker-privacy-en',
    'jaga-worker-privacy-bm',
    'jaga-worker-consent',
    'jaga-qr-disclosure',
    'jaga-company-authorization',
    'jaga-handover-acceptance'
  ];

  for (const tid of legalTemplateIds) {
    const tmpl = lib.getLegalTemplate(tid);
    check(!!tmpl, `Template ${tid} exists in registry`);
    const legalValues = {
      agreement_reference: `JAGA-LEG-${tid.toUpperCase().slice(5, 12)}`,
      agreement_date: '2026-10-21',
      organization_name: sampleOrg.name,
      organization_representative: sampleOrg.contact_person,
      organization_business_email: sampleOrg.contact_email,
      organization_business_phone: sampleOrg.contact_phone,
      recurring_worker_rate: '3.99',
      initial_sticker_unit_price: '5.00',
      organization_verified: 'true'
    };
    const rendered = lib.buildLegalDocument(tid, legalValues, lib.verifiedJagaCorporateSettings, false);
    check(!!rendered && rendered.sections.length > 0, `Template ${tid} builds document with sections`);
    check(lib.validCorporateDocument(rendered), `Template ${tid} passes validCorporateDocument`);

    // Verify rendered customer text contains NO em dashes
    const allText = rendered.sections.map(s => s.heading + ' ' + (s.paragraphs || []).join(' ')).join(' ');
    check(!allText.includes('\u2014'), `Template ${tid} contains no unescaped em dashes`);
  }

  // 8. Test HTML rendering with JAGA letterhead & logo
  const logoDataUrl = 'data:image/png;base64,' + fs.readFileSync(path.resolve(__dirname, '../public/logo.png')).toString('base64');
  const settingsWithLogo = { ...lib.verifiedJagaCorporateSettings, logoDataUrl };
  const renderedHtml = lib.renderCorporateDocument({
    schemaVersion: 1,
    status: 'draft',
    settings: settingsWithLogo,
    document: quoteDoc
  });

  check(renderedHtml.includes('JAGA TECHNOLOGIES'), 'Rendered HTML contains JAGA TECHNOLOGIES');
  check(renderedHtml.includes('202603261151 (JM1050899-T)'), 'Rendered HTML contains SSM number');
  check(renderedHtml.includes('THARSHANN RAO A/L NAGESRAW'), 'Rendered HTML contains signatory');
  check(renderedHtml.includes('data:image/png;base64,'), 'Rendered HTML contains embedded logo');
  check(renderedHtml.includes('449.50'), 'Rendered HTML contains financial total');
  check(!renderedHtml.includes('\u2014'), 'Rendered HTML contains no em dashes');

  console.log(`\n=====================================================`);
  console.log(`ADMIN DOCUMENT CENTRE VERIFICATION: ${passed} PASS, 0 FAIL`);
  console.log(`=====================================================\n`);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
