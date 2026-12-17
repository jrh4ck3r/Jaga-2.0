// scripts/test_corporate_identity_separation.cjs
// Verification of strict corporate identity separation:
// JAGA TECHNOLOGIES (Issuer / Service Provider): 202603261151 (JM1050899-T)
// SPS (B2B Customer / Recipient): 202503028247 (003692557-X)

const assert = require('node:assert/strict');
const path = require('node:path');
const { buildSync } = require('esbuild');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const bundle = buildSync({
  stdin: {
    contents: `
      export * from './shared/corporateDocuments';
      export * from './shared/jagaCorporateDefaults';
      export * from './shared/legalTemplates';
      export * from './shared/workforceDocuments';
      export * from './shared/serviceOverviewDocument';
      export * from './src/lib/corporateLetterhead';
    `,
    resolveDir: root
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs'
});

const context = { module: { exports: {} }, crypto: require('node:crypto') };
vm.runInNewContext(bundle.outputFiles[0].text, context);
const lib = context.module.exports;

console.log('--- TEST SUITE: Corporate Identity Separation (JAGA vs Customer) ---');

let passed = 0;
function check(condition, message) {
  assert.ok(condition, message);
  passed++;
  console.log(`PASS [${passed}]: ${message}`);
}

const JAGA_SSM = '202603261151 (JM1050899-T)';
const SPS_SSM = '202503028247 (003692557-X)';
const JAGA_NAME = 'JAGA TECHNOLOGIES';
const SPS_NAME = 'SPS';

// 1. JAGA verified corporate defaults
check(lib.verifiedJagaCorporateSettings.businessName === JAGA_NAME, 'JAGA businessName is JAGA TECHNOLOGIES');
check(lib.verifiedJagaCorporateSettings.ssmNumber === JAGA_SSM, `JAGA ssmNumber is ${JAGA_SSM}`);
check(!lib.verifiedJagaCorporateSettings.ssmNumber.includes('202503028247'), 'JAGA settings do NOT contain SPS SSM');

// 2. validCorporateSettings rejects customer SSMs
check(lib.validCorporateSettings(lib.verifiedJagaCorporateSettings), 'Verified JAGA corporate settings are valid');
const invalidSettingsWithSps = { ...lib.verifiedJagaCorporateSettings, ssmNumber: SPS_SSM };
check(!lib.validCorporateSettings(invalidSettingsWithSps), 'validCorporateSettings rejects SPS SSM in JAGA issuer settings');

// 3. SPS Legal Document Generation
const spsLegalValues = {
  agreement_reference: 'JAGA-SPS-MSA-2026-001',
  agreement_date: '2026-10-21',
  organization_name: SPS_NAME,
  organization_ssm: SPS_SSM,
  organization_address: 'Level 12, Tower 1, Kuala Lumpur',
  organization_representative: 'Farid Ahmad',
  organization_representative_title: 'Operations Director',
  organization_business_email: 'procurement@sps.com.my',
  organization_business_phone: '+60388889999',
  organization_privacy_contact: 'privacy@sps.com.my',
  organization_verified: 'yes',
  worksite_name: 'SPS Central Logistic Hub',
  administrator_names: 'Farid Ahmad',
  administrator_scope: 'Workforce safety profile collection',
  recurring_worker_rate: '3.99',
  initial_sticker_unit_price: '5.00',
  agreed_price: 'RM 3.99 per active worker/mo',
  contract_duration: '12 months',
  agreement_start_date: '2026-11-01',
  agreement_end_date: '2027-10-31',
  service_scope: 'Emergency QR identity platform',
  billing_cutoff: 'Last day of month',
  billing_frequency: 'monthly',
  payment_terms: '14 days',
  support_terms: 'Standard business hours',
  support_contact: 'jagamybiz@gmail.com',
  privacy_notice_version: '1.0.0',
  processing_schedule: 'Emergency profiles',
  hosting_and_subprocessors: 'Supabase Singapore, Vercel',
  cross_border_details: 'Secure cloud hosting',
  retention_schedule: 'Duration of agreement plus 7 years',
  qr_sticker_quantity: '50',
  worker_profiles_provisioned: '50',
  activation_status: 'Pre-issuance',
  delivery_date: '2026-10-21',
  responsible_officer: 'Farid Ahmad'
};

const spsDoc = lib.buildLegalDocument('jaga-b2b-service', spsLegalValues, lib.verifiedJagaCorporateSettings, true);
check(spsDoc.recipient.includes(SPS_NAME), 'SPS document recipient contains customer company name SPS');
check(spsDoc.recipient.includes(SPS_SSM), `SPS document recipient contains customer registration ${SPS_SSM}`);
check(!spsDoc.recipient.includes(JAGA_SSM), 'SPS document recipient does NOT contain JAGA SSM');

// Render SPS Document HTML Letterhead
const spsSnapshot = { schemaVersion: 1, status: 'draft', settings: lib.verifiedJagaCorporateSettings, document: spsDoc };
const spsHtml = lib.renderCorporateDocument(spsSnapshot);
check(spsHtml.includes(JAGA_NAME), 'Rendered letterhead header contains JAGA TECHNOLOGIES');
check(spsHtml.includes(`SSM: ${JAGA_SSM}`), `Rendered letterhead header contains JAGA SSM: ${JAGA_SSM}`);
check(spsHtml.includes(SPS_NAME), 'Rendered HTML contains recipient organization SPS');
check(spsHtml.includes(SPS_SSM), `Rendered HTML contains recipient SSM: ${SPS_SSM}`);
check(!spsHtml.includes(`header><div><strong>${SPS_NAME}</strong>`), 'Letterhead brand header is NOT replaced by SPS');
check(!spsHtml.includes(`SSM: ${SPS_SSM}</p><p>Sole Proprietorship`), 'Letterhead brand SSM is NOT replaced by SPS SSM');

// 4. Second Customer Isolation (Different Company & SSM)
const SECOND_ORG_NAME = 'MEGA INFRA BUILDERS SDN BHD';
const SECOND_ORG_SSM = '202401088777 (1558777-K)';
const secondLegalValues = {
  ...spsLegalValues,
  agreement_reference: 'JAGA-MEGA-MSA-2026-002',
  organization_name: SECOND_ORG_NAME,
  organization_ssm: SECOND_ORG_SSM,
  worksite_name: 'MRT Line 4 Extension Tapak A'
};

const secondDoc = lib.buildLegalDocument('jaga-b2b-service', secondLegalValues, lib.verifiedJagaCorporateSettings, true);
check(secondDoc.recipient.includes(SECOND_ORG_NAME), 'Second customer document recipient contains MEGA INFRA BUILDERS');
check(secondDoc.recipient.includes(SECOND_ORG_SSM), `Second customer document recipient contains ${SECOND_ORG_SSM}`);
check(!secondDoc.recipient.includes(SPS_SSM), 'Second customer document has ZERO leakage of SPS SSM');
check(!secondDoc.recipient.includes(SPS_NAME), 'Second customer document has ZERO leakage of SPS name');

const secondSnapshot = { schemaVersion: 1, status: 'draft', settings: lib.verifiedJagaCorporateSettings, document: secondDoc };
const secondHtml = lib.renderCorporateDocument(secondSnapshot);
check(secondHtml.includes(`SSM: ${JAGA_SSM}`), 'Second customer letterhead maintains JAGA SSM');
check(!secondHtml.includes(SPS_SSM), 'Second customer HTML contains no SPS SSM');

// 5. Missing Customer SSM does not default to JAGA SSM or SPS SSM
assert.throws(() => {
  lib.buildLegalDocument('jaga-b2b-service', { ...spsLegalValues, organization_ssm: '' }, lib.verifiedJagaCorporateSettings, true);
}, /Missing fields:.*organization_ssm/);
check(true, 'Strict buildLegalDocument throws when customer organization_ssm is missing');

// 6. Identity collision rejection (Attempting to set customer SSM equal to JAGA SSM)
assert.throws(() => {
  lib.buildLegalDocument('jaga-b2b-service', { ...spsLegalValues, organization_ssm: JAGA_SSM }, lib.verifiedJagaCorporateSettings, false);
}, /Corporate identity violation/);
check(true, 'buildLegalDocument rejects setting customer SSM equal to JAGA issuer SSM');

// 7. Service Overview Document Separation
const spsOverview = lib.buildServiceOverviewDocument({
  reference: 'JAGA-SPS-OVERVIEW-001',
  date: '2026-10-21',
  recipient: `${SPS_NAME}\nLevel 12, Tower 1, KL`,
  organizationName: SPS_NAME,
  organizationSsm: SPS_SSM,
  language: 'en'
}, lib.verifiedJagaCorporateSettings);

check(spsOverview.sections[0].paragraphs[0].includes(`developed by ${JAGA_NAME} (SSM ${JAGA_SSM})`), 'Service overview developer is JAGA TECHNOLOGIES');
check(spsOverview.sections[0].paragraphs[1].includes(`established for ${SPS_NAME} (SSM: ${SPS_SSM})`), 'Service overview deployment is for SPS with SPS SSM');
check(!spsOverview.sections[0].paragraphs[0].includes(SPS_SSM), 'Developer section does not contain SPS SSM');

console.log(`\nALL ${passed} CORPORATE IDENTITY SEPARATION TESTS PASSED! ✓\n`);
