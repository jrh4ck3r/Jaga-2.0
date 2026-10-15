// Factual fields only. Prices, contract clauses, signatures, consent and activation are not writable.
export const localDocumentFields = {
  organization_business_type: 'Organization legal structure (verify against SSM)',
  organization_representative_title: 'Verified representative designation',
  organization_business_email: 'Organization notices email and delivery channel',
  organization_privacy_contact: 'Organization privacy contact',
  worksite_name: 'Confirmed worksite',
  administrator_names: 'Named authorized administrators',
  administrator_scope: 'Approved administrator access scope',
  agreement_start_date: 'Confirmed service / disclosure start date',
  agreement_end_date: 'Confirmed disclosure / appointment end date',
  billing_cutoff: 'Agreed billing cutoff and timezone',
  processing_schedule: 'Confirmed processing instructions',
  hosting_and_subprocessors: 'Verified providers and processing locations',
  cross_border_details: 'Verified transfer recipients and safeguards',
  retention_schedule: 'Agreed retention, return and deletion schedule',
  support_terms: 'Agreed support arrangements',
} as const;
export type LocalDocumentValues = Partial<Record<keyof typeof localDocumentFields, string>>;
export function validLocalDocumentValues(input: unknown): input is LocalDocumentValues {
  return !!input && typeof input === 'object' && !Array.isArray(input)
    && (!('agreement_start_date' in input) || !('agreement_end_date' in input)
      || !(input as LocalDocumentValues).agreement_start_date || !(input as LocalDocumentValues).agreement_end_date
      || (input as LocalDocumentValues).agreement_end_date! >= (input as LocalDocumentValues).agreement_start_date!)
    && Object.entries(input).every(([key, value]) => Object.hasOwn(localDocumentFields, key)
      && typeof value === 'string' && value.length <= 1800 && !/[\u0000]|\{\{|\}\}/.test(value)
      && (!['agreement_start_date', 'agreement_end_date'].includes(key) || !value
        || /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value));
}
