import React, { useEffect, useState } from 'react';
import type { CorporateDocument, CorporateSettings, DocumentSnapshot } from '../../shared/corporateDocuments';
import { missingCorporateFields, normalizeCorporateSettings, validCorporateSettings } from '../../shared/corporateDocuments';
import { buildLegalDocument, getLegalTemplate, legalTemplates, type LegalValues } from '../../shared/legalTemplates';
import { buildWorkforceFinancialDocument } from '../../shared/workforceDocuments';
import type { Organization } from '../types';
import { db } from '../lib/db';
import { downloadCorporatePdfs } from '../lib/corporatePdfExport';
import { CorporateDocumentPreview } from './CorporateDocumentPreview';

type HistoryEntry = { id: string; reference: string; kind: string; created_at?: string; organizationId?: string; status?: string };
type QuoteFields = { reference: string; date: string; recipient: string; commencementDate: string; paymentTerms: string;
  taxTreatment: string; initialWorkers: string; initialStickers: string; recurringRate: string; stickerUnitPrice: string };
const blankQuote = (): QuoteFields => ({ reference: '', date: '', recipient: '', commencementDate: '', paymentTerms: '',
  taxTreatment: '', initialWorkers: '', initialStickers: '', recurringRate: '', stickerUnitPrice: '' });
const reference = () => `JAGA-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
const rate = (value: number) => Number.isFinite(value) ? value.toFixed(2) : '';
const quotation = 'workforce-quotation';
const input = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500';

async function request(endpoint: string, method = 'GET', body?: unknown) {
  const response = await fetch(`/api/admin/${endpoint}`, { method, cache: 'no-store',
    headers: { ...(await db.getAuthHeaders()), 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.success) throw new Error(result.error || 'Document request unavailable or unauthorized');
  return result;
}

/** Authenticated snapshot adapter. No filesystem, organization creation or global-settings writes. */
export function AdminDocumentMaker({ initialOrganizationId = '' }: { initialOrganizationId?: string }) {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [settings, setSettings] = useState<CorporateSettings | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [organizationId, setOrganizationId] = useState('');
  const [templateId, setTemplateId] = useState(legalTemplates[0].id);
  const [values, setValues] = useState<LegalValues>({});
  const [quote, setQuote] = useState<QuoteFields>(blankQuote);
  const [preview, setPreview] = useState<DocumentSnapshot | null>(null);
  const [savedId, setSavedId] = useState('');
  const [dirty, setDirty] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const choose = (id: string, available = organizations) => {
    const org = available.find(item => item.id === id);
    setOrganizationId(org?.id || '');
    setValues({ agreement_reference: reference(), agreement_date: '', organization_name: org?.name || '',
      organization_representative: org?.contact_person || '', organization_business_email: org?.contact_email || '',
      organization_business_phone: org?.contact_phone || '', recurring_worker_rate: org ? rate(org.billing_rate_per_worker) : '',
      initial_sticker_unit_price: org ? rate(org.sticker_unit_price) : '', organization_verified: '' });
    setQuote({ ...blankQuote(), reference: reference(), recipient: [org?.name, org?.contact_person, org?.contact_email, org?.contact_phone].filter(Boolean).join('\n'),
      recurringRate: org ? rate(org.billing_rate_per_worker) : '', stickerUnitPrice: org ? rate(org.sticker_unit_price) : '' });
    setSavedId(''); setPreview(null); setDirty(true); setError(''); setNotice('');
  };
  useEffect(() => {
    let active = true;
    Promise.all([request('organizations'), request('document-settings'), request('documents')]).then(([orgs, corporate, retained]) => {
      const normalized = normalizeCorporateSettings(corporate.settings);
      if (!corporate.persisted || !validCorporateSettings(normalized) || missingCorporateFields(normalized).length)
        throw new Error('Complete the existing global corporate letterhead settings in advanced administration first. No organization defaults were saved there.');
      if (!active) return;
      setOrganizations(orgs.organizations); setSettings(normalized); setHistory(retained.documents);
      if (initialOrganizationId) choose(initialOrganizationId, orgs.organizations);
    }).catch(e => { if (active) setError(e.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [initialOrganizationId]);
  const change = () => { setDirty(true); setPreview(null); setNotice(''); setError(''); };
  const operation = async (work: () => Promise<void>) => {
    setBusy(true); setError(''); setNotice('');
    try { await work(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const build = (): CorporateDocument => {
    if (!settings || !organizations.some(org => org.id === organizationId)) throw new Error('Select an existing organization');
    if (templateId !== quotation) return buildLegalDocument(templateId, values, settings, false, organizationId);
    if (quote.initialWorkers === '' || quote.initialStickers === '') throw new Error('Enter confirmed initial quantities; use zero explicitly when appropriate.');
    return buildWorkforceFinancialDocument({ ...quote, kind: 'quotation', organizationReference: organizationId,
      initialWorkers: Number(quote.initialWorkers), initialStickers: Number(quote.initialStickers) }, settings);
  };
  const open = async (id: string) => {
    const snapshot: DocumentSnapshot = (await request(`documents/${encodeURIComponent(id)}`)).snapshot;
    const d = snapshot.document;
    if (snapshot.status !== 'draft') throw new Error('This screen reopens draft snapshots only. The retained document is unchanged.');
    if (d.legal?.organizationId === organizationId) {
      getLegalTemplate(d.legal.templateId); setTemplateId(d.legal.templateId); setValues({ ...d.legal.values });
    } else if (d.workforce?.kind === 'quotation' && d.workforce.organizationReference === organizationId) {
      const q = d.workforce; setTemplateId(quotation);
      setQuote({ reference: q.reference, date: q.date, recipient: q.recipient, commencementDate: q.commencementDate,
        paymentTerms: q.paymentTerms, taxTreatment: q.taxTreatment, initialWorkers: String(q.initialWorkers),
        initialStickers: String(q.initialStickers), recurringRate: q.recurringRate || '', stickerUnitPrice: q.stickerUnitPrice || '' });
    } else throw new Error('The saved document does not belong to the selected organization or supported template.');
    setPreview(snapshot); setSavedId(id); setDirty(false); setNotice('Retained draft loaded. Changes save a new snapshot; this version is preserved.');
  };
  const save = async () => {
    const document = build();
    const result = await request('documents', 'POST', document);
    setPreview(result.snapshot); setSavedId(result.id); setDirty(false);
    setNotice(`Draft snapshot saved: ${result.id}. Earlier snapshots are unchanged.`);
    try { setHistory((await request('documents')).documents); }
    catch { setError(`Snapshot ${result.id} was saved, but history could not refresh. Reopen Documents to retry listing.`); }
  };
  const field = (key: string, label: string, value: string, update: (value: string) => void, date = false) => <label key={key} className="space-y-1 text-sm">
    {label}{date ? <input type="date" aria-label={label} className={input} value={value} disabled={busy} onChange={e => { change(); update(e.target.value); }} />
      : <textarea aria-label={label} className={input} rows={2} maxLength={2400} value={value} disabled={busy} placeholder="Pending confirmation" onChange={e => { change(); update(e.target.value); }} />}
  </label>;
  const quoteLabels: Record<keyof QuoteFields, string> = { reference: 'Quotation reference', date: 'Quotation date', recipient: 'Recipient details (confirmed identity and address)',
    commencementDate: 'Confirmed commencement date', paymentTerms: 'Agreed payment terms', taxTreatment: 'Confirmed tax treatment', initialWorkers: 'Initial worker quantity',
    initialStickers: 'Initial sticker quantity', recurringRate: 'Recurring rate per worker (RM/month)', stickerUnitPrice: 'Sticker unit price (RM)' };
  const entries = history.filter(item => item.organizationId === organizationId && item.status === 'draft');
  return <section className="space-y-6 rounded-2xl bg-white p-5 text-slate-900 sm:p-8">
    <header className="flex items-center gap-4 border-b border-red-600 pb-5"><img src="/logo.png" alt="Jaga Technologies" className="h-16 w-16 object-contain" />
      <div><h2 className="text-2xl font-semibold">Company documents</h2><p className="mt-1 text-sm text-slate-600">Select organization → select document → edit details → preview → save draft → download PDF</p></div></header>
    {error && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">{error}</p>}
    {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
    {loading ? <p>Loading protected document workspace…</p> : !settings ? <p>Document workspace unavailable. Reopen Documents to retry; no records were changed.</p> : <>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm">Organization<select aria-label="Document organization" className={input} value={organizationId} disabled={busy} onChange={e => choose(e.target.value)}>
          <option value="">Select an existing organization</option>{organizations.map(org => <option key={org.id} value={org.id}>{org.name}</option>)}</select></label>
        <label className="space-y-1 text-sm">Document<select aria-label="Document template" className={input} value={templateId} disabled={busy || !organizationId} onChange={e => { setTemplateId(e.target.value); change(); setSavedId(''); }}>
          {legalTemplates.map(template => <option key={template.id} value={template.id}>{template.title}</option>)}<option value={quotation}>Commercial quotation</option></select></label>
      </div>
      <p className="text-sm text-slate-600">Factual edits are stored only in document snapshots. They do not update the organization, activate workers, or change global corporate settings. Leave unconfirmed dates and registration details blank.</p>
      {organizationId && <>
        <details className="rounded-lg border border-slate-300 p-3" open><summary className="cursor-pointer text-sm font-semibold">Saved draft versions (latest 100 documents)</summary>
          <div className="mt-3 flex flex-wrap gap-2">{entries.map(item => <button key={item.id} type="button" disabled={busy} className="rounded-lg border border-slate-400 px-3 py-2 text-left text-xs" onClick={() => void operation(() => open(item.id))}>
            {item.reference} · {item.kind} · {item.created_at || item.id}</button>)}{!entries.length && <p className="text-sm text-slate-500">No linked draft snapshots in the current history window.</p>}</div></details>
        <div className="grid gap-4 sm:grid-cols-2">{templateId === quotation
          ? (Object.keys(quoteLabels) as (keyof QuoteFields)[]).map(key => field(key, quoteLabels[key], quote[key], value => setQuote(q => ({ ...q, [key]: value })), ['date', 'commencementDate'].includes(key)))
          : getLegalTemplate(templateId).variables.filter(item => item.group !== 'automatic').map(item => item.key === 'organization_verified'
            ? <label key={item.key} className="flex gap-3 text-sm"><input type="checkbox" aria-label="Organization identity checked" checked={values.organization_verified === 'yes'} disabled={busy}
              onChange={e => { change(); setValues(v => ({ ...v, organization_verified: e.target.checked ? 'yes' : '' })); }} />I have checked this organization identity and representative authority. This is not worker consent or a signature.</label>
            : field(item.key, item.label, values[item.key] || '', value => setValues(v => ({ ...v, [item.key]: value,
              ...(['organization_name', 'organization_ssm', 'organization_address', 'organization_representative', 'organization_representative_title', 'organization_business_type'].includes(item.key) ? { organization_verified: '' } : {}) })), ['agreement_date', 'agreement_start_date', 'agreement_end_date'].includes(item.key)))}</div>
        <div className="flex flex-wrap gap-3 border-t border-slate-200 pt-5">
          <button type="button" className="rounded-lg border border-slate-400 px-5 py-3 text-sm font-semibold" disabled={busy} onClick={() => void operation(async () => {
            if (savedId && !dirty && preview) return; // Preserve the retained branding and wording until an edit/new save.
            setPreview({ schemaVersion: 1, status: 'draft', settings, document: build() });
          })}>Preview</button>
          <button type="button" className="rounded-lg bg-red-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50" disabled={busy} onClick={() => void operation(save)}>{busy ? 'Working…' : savedId ? 'Save new version' : 'Save draft'}</button>
          <button type="button" className="rounded-lg border border-slate-400 px-5 py-3 text-sm font-semibold disabled:opacity-40" disabled={busy || !preview || !savedId || dirty}
            onClick={() => void operation(() => downloadCorporatePdfs([preview!], `${preview!.document.reference}-draft-${savedId}.pdf`))}>Download PDF</button>
        </div>
        <p className="text-xs text-slate-500">Every save appends a draft snapshot. Pending facts stay marked as required. No document is signed, issued or paid by this screen.</p>
        {preview && <CorporateDocumentPreview snapshot={preview} controls={false} />}
      </>}
    </>}
  </section>;
}
