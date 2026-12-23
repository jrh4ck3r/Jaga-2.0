import type { CorporateDocument, CorporateSettings, QuotationSignatureSettings } from './corporateDocuments';

export interface WorkforceBillingSnapshot {
  reference: string; organizationReference: string; periodStart: string; periodEnd: string;
  cutoffRule: string; cutoffAt: string; confirmedAt: string; billableWorkers: number; unitRate: string;
}
export interface WorkforceFinancialInput {
  kind: 'quotation' | 'invoice'; reference: string; date: string; organizationReference: string; recipient: string;
  commencementDate: string; paymentTerms: string; taxTreatment: string;
  recurringRate?: string; initialWorkers?: number; initialStickers?: number; stickerUnitPrice?: string;
  billingSnapshot?: WorkforceBillingSnapshot;
  signatureSettings?: QuotationSignatureSettings;
}
function required(value: unknown, label: string, max = 1000): asserts value is string {
  if (typeof value !== 'string' || !value.trim() || value.length > max || value.includes('\u0000')) throw new Error(`Required or invalid: ${label}`);
}
function date(value: unknown, label: string): asserts value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) throw new Error(`Invalid ${label}`);
}
export function moneyCents(value: unknown): number {
  if (typeof value !== 'string' || !/^(0|[1-9]\d{0,5})(\.\d{1,2})?$/.test(value)) throw new Error('Use a non-negative RM rate with at most two decimal places');
  const [whole, fraction = ''] = value.split('.'); return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}
function count(value: unknown): asserts value is number {
  if (!Number.isSafeInteger(value) || (value as number) < 0 || (value as number) > 1000000) throw new Error('Invalid billable/initial quantity');
}
export function validateBillingSnapshot(value: unknown, organizationReference: string): WorkforceBillingSnapshot {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('A confirmed billing snapshot is required; current roster counts are not used');
  const s = value as WorkforceBillingSnapshot;
  required(s.reference, 'snapshot reference', 100); required(s.organizationReference, 'snapshot organization', 200);
  if (s.organizationReference !== organizationReference) throw new Error('Billing snapshot belongs to a different organization');
  date(s.periodStart, 'billing period start'); date(s.periodEnd, 'billing period end');
  const days = (Date.parse(s.periodEnd) - Date.parse(s.periodStart)) / 86400000 + 1;
  if (days < 1 || days > 32) throw new Error('Use one agreed monthly billing period');
  required(s.cutoffRule, 'agreed billing cutoff', 1000);
  for (const stamp of [s.cutoffAt, s.confirmedAt]) {
    if (typeof stamp !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(stamp) || !Number.isFinite(Date.parse(stamp)) || new Date(stamp).toISOString() !== stamp.replace(/Z$/, stamp.includes('.') ? 'Z' : '.000Z')) throw new Error('Snapshot timestamps require valid UTC instants');
  }
  if (Date.parse(s.confirmedAt) < Date.parse(s.cutoffAt)) throw new Error('Snapshot cannot be confirmed before its cutoff');
  count(s.billableWorkers); moneyCents(s.unitRate);
  return {
    reference: s.reference, organizationReference: s.organizationReference, periodStart: s.periodStart, periodEnd: s.periodEnd,
    cutoffRule: s.cutoffRule, cutoffAt: s.cutoffAt, confirmedAt: s.confirmedAt, billableWorkers: s.billableWorkers, unitRate: s.unitRate
  };
}
/** Pure draft builder: copies snapshot values; never queries or recalculates from live workforce data. */
export function buildWorkforceFinancialDocument(input: WorkforceFinancialInput, settings: CorporateSettings): CorporateDocument {
  if (!input || !['quotation', 'invoice'].includes(input.kind)) throw new Error('Invalid workforce financial document kind');
  required(input.reference, 'document reference', 100); date(input.date, 'document date');
  required(input.organizationReference, 'organization reference', 200); required(input.recipient, 'organization recipient', 1000);
  if (input.commencementDate) date(input.commencementDate, 'confirmed commencement');
  if (typeof input.commencementDate !== 'string' || typeof input.paymentTerms !== 'string' || input.paymentTerms.length > 1000 || typeof input.taxTreatment !== 'string' || input.taxTreatment.length > 1000) throw new Error('Invalid commercial terms');
  const terms = {
    heading: 'Commercial status', paragraphs: [
      `Commencement: ${input.commencementDate || 'Pending confirmation'}. Direct bank-transfer billing only via Quotation, Invoice (7-day term), and Official Receipt. A 14-day renewal grace period keeps live emergency QR profiles active.`,
      `Standard B2B terms: Free seat swaps when reassigning departing workers' seats to new hires at RM0 software cost. Additional or replacement QR stickers are RM5 per sticker (or RM50 per 10-sticker spare pack).`,
      `Payment terms: ${input.paymentTerms.trim() || 'Direct bank transfer (7-day invoice term; 14-day renewal grace period)'}. Tax treatment: ${input.taxTreatment.trim() || 'Pending confirmation; no tax amount calculated'}. No signature, payment, activation or delivery is established by this draft.`,
    ]
  };
  let source: WorkforceFinancialInput;
  let rows: NonNullable<CorporateDocument['financialRows']>;
  let sections: CorporateDocument['sections'];
  if (input.kind === 'quotation') {
    count(input.initialWorkers); count(input.initialStickers);
    const recurring = moneyCents(input.recurringRate); const sticker = moneyCents(input.stickerUnitPrice);
    source = {
      kind: input.kind, reference: input.reference, date: input.date, organizationReference: input.organizationReference, recipient: input.recipient,
      commencementDate: input.commencementDate, paymentTerms: input.paymentTerms, taxTreatment: input.taxTreatment,
      initialWorkers: input.initialWorkers, initialStickers: input.initialStickers, recurringRate: input.recurringRate, stickerUnitPrice: input.stickerUnitPrice,
      ...(input.signatureSettings ? { signatureSettings: input.signatureSettings } : {})
    };
    rows = [{ description: `Initial physical QR stickers: one-off at RM ${(sticker / 100).toFixed(2)} per unit`, quantity: input.initialStickers!, amount: input.initialStickers! * sticker / 100 },
    { description: `Initial one-month workforce subscription estimate: RM ${(recurring / 100).toFixed(2)} per active enrolled worker`, quantity: input.initialWorkers!, amount: input.initialWorkers! * recurring / 100 }];
    sections = [{
      heading: 'Initial quotation / order confirmation proposal', paragraphs: [
        'Standard JAGA Workforce packages (direct bank transfer; no monthly self-serve billing): Essential (up to 10 workers, 1 site, 10 free QR stickers) at RM800/year (RM0 setup, 2 months free, effective RM6.67/worker/mo) or RM580 for 6 months (RM480 + RM100 setup; renewal RM480/6 months; extra seat RM8/worker/mo). Professional (up to 50 workers, multi-site, 50 free QR stickers) at RM3,000/year (RM0 setup, 2 months free, effective RM5.00/worker/mo) or RM2,050 for 6 months (RM1,800 + RM250 setup; renewal RM1,800/6 months; extra seat RM6/worker/mo). Enterprise (50+ workers, multi-branch) from RM6,000/year (~RM4.50 to RM5.00/worker/mo, custom contract).',
        'Free Seat Swaps: Reassign departing workers\' seats to new hires at RM0 software cost. Additional or Replacement QR Stickers: RM5 per sticker (or RM50 per 10-sticker spare pack). Existing grandfathered customer rates remain unaffected unless formally amended.',
        'This draft is not an accepted order confirmation or proof of payment. Billing follows Quotation, Invoice (7-day term), and Official Receipt via direct bank transfer, with a 14-day renewal grace period keeping live emergency QR profiles active.',
      ]
    }, terms];
  } else {
    const snapshot = validateBillingSnapshot(input.billingSnapshot, input.organizationReference);
    const cents = moneyCents(snapshot.unitRate);
    source = {
      kind: input.kind, reference: input.reference, date: input.date, organizationReference: input.organizationReference, recipient: input.recipient,
      commencementDate: input.commencementDate, paymentTerms: input.paymentTerms, taxTreatment: input.taxTreatment, billingSnapshot: snapshot
    };
    rows = [{ description: `Active enrolled workforce subscription: RM ${(cents / 100).toFixed(2)} per worker per month (${snapshot.periodStart} to ${snapshot.periodEnd})`, quantity: snapshot.billableWorkers, amount: snapshot.billableWorkers * cents / 100 }];
    sections = [{
      heading: 'Retained billing snapshot basis', paragraphs: [
        `Source: ${snapshot.reference}. Organization reference: ${snapshot.organizationReference}. Billing period: ${snapshot.periodStart} to ${snapshot.periodEnd}.`,
        `Agreed cutoff rule: ${snapshot.cutoffRule}. Actual cutoff (UTC): ${snapshot.cutoffAt}. Source confirmation (UTC): ${snapshot.confirmedAt}. Billable active enrolled workers: ${snapshot.billableWorkers}. Agreed unit rate: RM ${(cents / 100).toFixed(2)} per worker per month.`,
        'Basis supplied from an administrator-confirmed billing snapshot. Current roster counts and the initial quotation allocation are not used. Additions, removals and suspensions apply from the following billing cycle, as commercially agreed. Later workforce or price changes do not silently recalculate this document. Corrections require a separately referenced adjustment or replacement preserving the original.',
      ]
    }, terms];
  }
  const centsTotal = rows.reduce((sum, row) => sum + Math.round(row.amount * 100), 0);
  if (centsTotal > 1e11) throw new Error('Financial draft exceeds supported amount');

  let sigs: string[];
  const sigSettings = input.signatureSettings;
  if (input.kind === 'quotation') {
    if (sigSettings?.mode === 'issuer_only') {
      sigs = [sigSettings.issuerSignatoryName || settings.signatory];
    } else if (sigSettings?.mode === 'customer_only') {
      sigs = [sigSettings.clientSignatoryName || 'Authorized organization representative'];
    } else if (sigSettings?.mode === 'both') {
      sigs = [sigSettings.issuerSignatoryName || settings.signatory, sigSettings.clientSignatoryName || 'Authorized organization representative'];
    } else if (sigSettings?.mode === 'no_signature') {
      sigs = [];
    } else {
      sigs = [settings.signatory, 'Authorized organization representative'];
    }
  } else {
    sigs = [settings.signatory, 'Authorized organization representative'];
  }

  return {
    kind: input.kind, language: 'en', title: input.kind === 'invoice' ? 'Monthly Workforce Invoice' : 'Initial Workforce Quotation',
    reference: input.reference, date: input.date, recipient: input.recipient, version: '1.0.0',
    sections, financialRows: rows, total: centsTotal / 100, paymentStatus: input.kind === 'invoice' ? 'unpaid' : 'not_applicable',
    signatures: sigs, ...(sigSettings ? { signatureSettings: sigSettings } : {}), workforce: source
  };
}
