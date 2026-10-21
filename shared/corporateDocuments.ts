import type { WorkforceFinancialInput } from './workforceDocuments';
export const documentKinds = ['agreement', 'nda', 'dpa', 'letter', 'worker_form', 'consent', 'quotation', 'invoice', 'handover'] as const;
export type DocumentKind = typeof documentKinds[number];
export interface CorporateSettings {
  logoDataUrl: string;
  businessName: string;
  ssmNumber: string;
  address: string;
  email: string;
  telephone: string;
  website: string;
  signatory: string;
  businessType: 'sole_proprietorship';
  proprietorName: string;
  signatoryDesignation: string;
  commencementDate: string;
  registrationDate: string;
  registrationExpiry: string;
  contactDetailsApproved: boolean;
}
export const blankCorporateSettings: CorporateSettings = {
  logoDataUrl: '', businessName: 'JAGA TECHNOLOGIES', ssmNumber: '', address: '',
  email: '', telephone: '', website: 'jagamy.com', signatory: '',
  businessType: 'sole_proprietorship', proprietorName: '', signatoryDesignation: 'Founder & Proprietor',
  commencementDate: '', registrationDate: '', registrationExpiry: '', contactDetailsApproved: false,
};
export interface DocumentSection { heading: string; paragraphs: string[] }
export interface FinancialRow { description: string; quantity: number; amount: number }
export interface CorporateDocument {
  kind: DocumentKind;
  language: 'en' | 'bm';
  reference: string;
  date: string;
  recipient: string;
  version: string;
  sections: DocumentSection[];
  financialRows?: FinancialRow[];
  total?: number;
  paymentStatus?: 'unpaid' | 'pending' | 'paid' | 'not_applicable';
  signatures: string[];
  title?: string;
  workforce?: WorkforceFinancialInput;
  legal?: { templateId: string; templateVersion: string; values: Record<string, string>; organizationId?: string };
}
export interface DocumentSnapshot {
  schemaVersion: 1;
  settings: CorporateSettings;
  document: CorporateDocument;
  status: 'draft' | 'review_requested' | 'legal_approved' | 'issued';
  workflow?: { type: 'template_review' | 'template_approval' | 'document_issue'; templateId: string; templateVersion: string; templateDigest: string; actor: string; at: string; reviewReference?: string; reviewer?: string; sourceId?: string; approvalId?: string };
  renderedHtml?: string;
}
export const documentTitles: Record<DocumentKind, [string, string]> = {
  agreement: ['Company agreement', 'Perjanjian syarikat'], nda: ['Non-disclosure agreement', 'Perjanjian kerahsiaan'],
  dpa: ['Data protection / PDPA document', 'Dokumen perlindungan data / PDPA'], letter: ['Official letter', 'Surat rasmi'],
  worker_form: ['Worker collection form', 'Borang pengumpulan maklumat pekerja'], consent: ['Privacy notice & consent', 'Notis privasi & persetujuan'],
  quotation: ['Quotation', 'Sebut harga'], invoice: ['Invoice', 'Invois'], handover: ['Handover certificate', 'Sijil serahan'],
};
export function missingCorporateFields(settings: CorporateSettings): string[] {
  return Object.keys(blankCorporateSettings).filter(k => k !== 'contactDetailsApproved').filter(k =>
    typeof settings[k as keyof CorporateSettings] !== 'string' || !(settings[k as keyof CorporateSettings] as string).trim())
    .concat(settings.contactDetailsApproved === true ? [] : ['contactDetailsApproved']);
}
export function normalizeCorporateSettings(value: Partial<CorporateSettings>): CorporateSettings {
  // Missing fields in older settings are blank, not silently attributed to a different legal party.
  return Object.fromEntries(Object.keys(blankCorporateSettings).map(key => [key,
    value[key as keyof CorporateSettings] ?? blankCorporateSettings[key as keyof CorporateSettings]])) as unknown as CorporateSettings;
}
function text(value: unknown, max: number): value is string { return typeof value === 'string' && value.length <= max && !value.includes('\u0000'); }
export function validCorporateSettings(value: unknown): value is CorporateSettings {
  if (!value || typeof value !== 'object') return false;
  const s = value as CorporateSettings;
  // Raster data only: no remote fetching, SVG scripts, or arbitrary file paths. PNG/JPEG uploads are embedded in every snapshot.
  if (!text(s.logoDataUrl, 400000) || (s.logoDataUrl && !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(s.logoDataUrl))) return false;
  if (s.logoDataUrl && !s.logoDataUrl.startsWith('data:image/png;base64,iVBORw0KGgo') && !s.logoDataUrl.startsWith('data:image/jpeg;base64,/9j/')) return false;
  if (!Object.keys(blankCorporateSettings).filter(k => !['logoDataUrl', 'contactDetailsApproved'].includes(k)).every(k => text(s[k as keyof CorporateSettings], k === 'address' ? 800 : 200))) return false;
  if (s.businessType !== 'sole_proprietorship' || typeof s.contactDetailsApproved !== 'boolean') return false;
  // Reject customer registration numbers (including SPS 202503028247 / 003692557-X) in JAGA issuer settings
  if (s.ssmNumber && /202503028247|003692557/i.test(s.ssmNumber)) return false;
  if (/\bdirector\b|\bpengarah\b/i.test(s.signatoryDesignation)) return false;
  for (const key of ['commencementDate', 'registrationDate', 'registrationExpiry'] as const) {
    const date = s[key];
    if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)) return false;
  }
  return !s.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email);
}
export function validCorporateDocument(value: unknown): value is CorporateDocument {
  if (!value || typeof value !== 'object') return false;
  const d = value as CorporateDocument;
  return documentKinds.includes(d.kind) && ['en', 'bm'].includes(d.language) && text(d.reference, 100) && !!d.reference.trim()
    && text(d.date, 40) && text(d.recipient, 1000) && text(d.version, 80)
    && Array.isArray(d.sections) && d.sections.length <= 100 && d.sections.every(s => s && text(s.heading, 200)
      && Array.isArray(s.paragraphs) && s.paragraphs.length <= 30 && s.paragraphs.every(p => text(p, 12000)))
    && Array.isArray(d.signatures) && d.signatures.length <= 6 && d.signatures.every(s => text(s, 200))
    && (!d.financialRows || (Array.isArray(d.financialRows) && d.financialRows.length <= 200 && d.financialRows.every(r =>
      r && text(r.description, 800) && Number.isSafeInteger(r.quantity) && r.quantity >= 0 && Number.isFinite(r.amount) && r.amount >= 0 && r.amount <= 1e9)))
    && (d.total === undefined || (Number.isFinite(d.total) && d.total >= 0 && d.total <= 1e9))
    && (d.paymentStatus === undefined || ['unpaid', 'pending', 'paid', 'not_applicable'].includes(d.paymentStatus));
}
