import { CorporateDocument, CorporateSettings } from './corporateDocuments';
import { legalMasterContent } from './legalMasterContent.js';

export interface VariableDefinition { label: string; group: 'organization' | 'commercial' | 'processing' | 'worker' | 'handover' | 'automatic'; required: boolean }
const field = (label: string, group: VariableDefinition['group'], required = true): VariableDefinition => ({ label, group, required });
export const legalVariables: Record<string, VariableDefinition> = {
  organization_name: field('Verified registered organization name', 'organization'), organization_ssm: field('Organization registration / SSM', 'organization'),
  organization_business_phone: field('Organization business telephone', 'organization', false),
  organization_business_type: field('Organization legal structure (pending SSM verification)', 'organization', false),
  organization_address: field('Registered organization address', 'organization'), organization_representative: field('Authorized representative', 'organization'),
  organization_representative_title: field('Representative title', 'organization'), organization_business_email: field('Organization business email / notices', 'organization'),
  organization_privacy_contact: field('Organization privacy contact (name and contact channel)', 'organization'), organization_verified: field('Registered identity verified (yes)', 'organization'),
  worksite_name: field('Project / worksite', 'organization'), administrator_names: field('Named administrator appointees', 'organization'), administrator_scope: field('Requested administrator scope', 'organization'),
  agreement_reference: field('Document / package reference', 'commercial'), agreement_date: field('Document date (YYYY-MM-DD)', 'commercial'),
  agreement_start_date: field('Service start date (YYYY-MM-DD)', 'commercial'), agreement_end_date: field('Service end date (YYYY-MM-DD)', 'commercial'),
  contract_duration: field('Agreed duration', 'commercial'), service_scope: field('Agreed service scope / quantities', 'commercial'),
  agreed_price: field('Agreed price, currency, taxes and one-off/recurring charges', 'commercial'), billing_frequency: field('Billing frequency', 'commercial'), payment_terms: field('Payment terms', 'commercial'),
  recurring_worker_rate: field('Recurring rate (RM per active enrolled worker per month)', 'commercial'),
  initial_sticker_unit_price: field('Physical sticker unit price (RM, one-off)', 'commercial', false),
  billing_cutoff: field('Agreed billing cutoff (date/time rule and timezone)', 'commercial'),
  support_terms: field('Agreed support arrangements (no assumed SLA)', 'commercial'), support_contact: field('Agreed support contact', 'commercial'),
  processing_schedule: field('Approved processing instructions / schedule', 'processing'), hosting_and_subprocessors: field('Actual providers and processing locations', 'processing'),
  cross_border_details: field('Verified transfer countries, recipients and safeguards', 'processing'), retention_schedule: field('Retention, exit export/deletion and backup rotation schedule', 'processing'),
  privacy_notice_version: field('Privacy notice version', 'processing'), worker_name: field('Worker name (optional for blank forms)', 'worker', false), worker_employee_id: field('Internal employee reference (optional)', 'worker', false),
  worker_profile_reference: field('Existing worker profile reference (optional)', 'worker', false),
  qr_sticker_quantity: field('Checked QR sticker quantity', 'handover'), worker_profiles_provisioned: field('Checked profiles provisioned', 'handover'), activation_status: field('Actual activation status', 'handover'),
  delivery_date: field('Actual delivery / inspection date, or not yet delivered', 'handover'), outstanding_issues: field('Outstanding issues, or explicit checked absence', 'handover'), responsible_officer: field('Responsible receiving officer', 'handover'),
  jaga_business_name: field('Jaga business name', 'automatic'), jaga_ssm: field('Jaga SSM', 'automatic'), jaga_address: field('Jaga address', 'automatic'),
  jaga_proprietor: field('Jaga proprietor', 'automatic'), jaga_signatory_name: field('Jaga signatory', 'automatic'), jaga_signatory_title: field('Jaga designation', 'automatic'),
  jaga_business_email: field('Approved Jaga business email', 'automatic'), jaga_business_phone: field('Approved Jaga business telephone', 'automatic'),
};
export const LEGAL_VERSION = '1.0.0';
export const legalTemplates = legalMasterContent.map(master => {
  const tokens = [...new Set(JSON.stringify(master.clauses).match(/\{\{[a-z_]+\}\}/g) ?? [])].map(t => t.slice(2, -2));
  // Identity confirmation is required for each organization package, never inferred from the SPS working label.
  const variables = [...new Set([...tokens, 'organization_verified'])];
  return { ...master, version: master.id === 'jaga-b2b-service' ? '1.1.0' : LEGAL_VERSION, effectiveDate: '2026-10-15', approvalStatus: 'DRAFT — PENDING LEGAL REVIEW' as const,
    variables: variables.map(key => ({ key, ...legalVariables[key] })), requiredFields: variables.filter(key => legalVariables[key]?.required),
    changeHistory: [...(master.id === 'jaga-b2b-service' ? [{ version: '1.1.0', date: '2026-10-15', change: 'Dynamic workforce pricing and frozen cutoff snapshots; 12-month initial term, seven-day termination and month-to-month continuation. Pending legal review.' }] : []), { version: LEGAL_VERSION, date: '2026-10-15', change: 'Initial complete master wording; not approved for commercial issue.' }],
  };
});
export type LegalTemplate = typeof legalTemplates[number];
export type LegalValues = Record<string, string>;
export function getLegalTemplate(id: string): LegalTemplate {
  const template = legalTemplates.find(t => t.id === id); if (!template) throw new Error('Unknown legal template'); return template;
}
export function bindCorporateValues(values: LegalValues, settings: CorporateSettings): LegalValues {
  const clean = Object.fromEntries(Object.entries(values).filter(([key, value]) => Object.hasOwn(legalVariables, key) && legalVariables[key].group !== 'automatic' && typeof value === 'string'));
  return { ...clean, jaga_business_name: settings.businessName, jaga_ssm: settings.ssmNumber, jaga_address: settings.address.replace(/\s*\r?\n\s*/g, ' ').trim().replace(/\.+$/, ''),
    jaga_proprietor: settings.proprietorName, jaga_signatory_name: settings.signatory, jaga_signatory_title: settings.signatoryDesignation,
    jaga_business_email: settings.contactDetailsApproved ? settings.email : '', jaga_business_phone: settings.contactDetailsApproved ? settings.telephone : '',
  };
}
export function missingLegalFields(template: LegalTemplate, values: LegalValues): string[] {
  return template.requiredFields.filter(key => !values[key]?.trim() || (key === 'organization_verified' && values[key] !== 'yes'));
}
export function validateLegalValues(values: unknown): values is LegalValues {
  return !!values && typeof values === 'object' && !Array.isArray(values) && Object.keys(values).length <= 60 && Object.entries(values).every(([key, value]) =>
    Object.hasOwn(legalVariables, key) && typeof value === 'string' && value.length <= 2400 && !/[\u0000]|\{\{|\}\}/.test(value));
}
export function buildLegalDocument(id: string, input: LegalValues, settings: CorporateSettings, strict = true, organizationId?: string): CorporateDocument {
  const template = getLegalTemplate(id); const values = bindCorporateValues(input, settings);
  if (!validateLegalValues(input)) throw new Error('Invalid document variables');
  if (values.recurring_worker_rate && !/^(0|[1-9]\d{0,5})(\.\d{1,2})?$/.test(values.recurring_worker_rate)) throw new Error('Invalid recurring worker rate');
  const missing = missingLegalFields(template, values); if (strict && missing.length) throw new Error('Missing fields: ' + missing.join(', '));
  if (values.organization_ssm && values.jaga_ssm && values.organization_ssm.trim().toUpperCase() === values.jaga_ssm.trim().toUpperCase()) {
    throw new Error('Corporate identity violation: Customer organization registration cannot be identical to JAGA service provider registration.');
  }
  if (values.agreement_reference?.length > 100) throw new Error('Document reference exceeds 100 characters');
  for (const key of ['agreement_date', 'agreement_start_date', 'agreement_end_date']) {
    if (values[key] && (!/^\d{4}-\d{2}-\d{2}$/.test(values[key]) || !Number.isFinite(Date.parse(values[key])) || new Date(values[key]).toISOString().slice(0, 10) !== values[key])) throw new Error('Invalid date: ' + key);
  }
  if (values.agreement_start_date && values.agreement_end_date && values.agreement_end_date < values.agreement_start_date) throw new Error('Service end date precedes start');
  for (const key of ['qr_sticker_quantity', 'worker_profiles_provisioned']) if (values[key] && !/^\d{1,7}$/.test(values[key])) throw new Error('Invalid checked quantity: ' + key);
  const substitute = (text: string) => text.replace(/\{\{([a-z_]+)\}\}/g, (_token, key) => values[key]?.trim() || (legalVariables[key]?.required ? `⟦Required: ${legalVariables[key].label}⟧` : '____________________'));
  return { kind: template.kind, language: template.language, reference: values.agreement_reference || 'REFERENCE REQUIRED', date: values.agreement_date || '',
    recipient: [values.organization_name, values.organization_ssm && `Registration: ${values.organization_ssm}`, values.organization_address, values.organization_business_phone && `Telephone: ${values.organization_business_phone}`, values.organization_business_type && `Legal structure: ${values.organization_business_type}`, values.organization_representative].filter(Boolean).join('\n'), version: template.version,
    title: template.title, legal: { templateId: id, templateVersion: template.version, values: Object.fromEntries(Object.entries(input).filter(([key]) => legalVariables[key].group !== 'automatic')), ...(organizationId ? { organizationId } : {}) },
    sections: template.clauses.map(c => ({ heading: c.heading, paragraphs: c.paragraphs.map(substitute) })),
    signatures: ['worker_form', 'consent'].includes(template.kind) || id.startsWith('jaga-worker-privacy-') ? [] : [settings.signatory, values.organization_representative || 'Authorized organization representative'],
  };
}
