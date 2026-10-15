import React, { useEffect, useState } from 'react';
import type { CorporateDocument, DocumentSnapshot } from '../../shared/corporateDocuments';
import { verifiedJagaCorporateSettings } from '../../shared/jagaCorporateDefaults';
import type { LocalDocumentValues } from '../../shared/localDocumentFields';
import { CorporateDocumentPreview } from './CorporateDocumentPreview';

type Entry = { id: string; file: string; title: string; reference: string; document: CorporateDocument };
type Package = { company: { id: string; name: string; registration: string }; documents: Entry[];
  fields: Record<string, string>; values: LocalDocumentValues; packagePath: string;
  terms: { workerRate: string; stickerRate: string; initialWorkers: number; initialStickers: number; initialTotal: string;
    initialTermMonths: number; noticeDays: number; earlyTerminationFee: string; continuation: string } };

const classes = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500';
const capability = () => document.querySelector<HTMLMetaElement>('meta[name="jaga-local-document-token"]')?.content || '';
async function request(url: string, method = 'GET', body?: unknown) {
  const response = await fetch('/api/local-documents/package' + url, { method, cache: 'no-store',
    headers: { 'X-Jaga-Local-Document-Token': capability(), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  if (!response.ok) { const result = await response.json().catch(() => ({})); throw new Error(result.error || 'Open the authorized localhost document workspace to use project files.'); }
  return response;
}
export function SimpleDocumentMaker() {
  const [data, setData] = useState<Package | null>(null);
  const [values, setValues] = useState<LocalDocumentValues>({});
  const [selected, setSelected] = useState('');
  const [preview, setPreview] = useState<DocumentSnapshot | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  useEffect(() => {
    let active = true;
    request('').then(r => r.json()).then((next: Package) => { if (active) { setData(next); setValues(next.values); setSelected(next.documents.find(item => item.document.kind === 'agreement')?.id || next.documents[0]?.id || ''); } })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, []);
  const entry = data?.documents.find(item => item.id === selected);
  const operation = async (work: () => Promise<void>) => {
    setBusy(true); setError(''); setNotice(''); try { await work(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const generate = async () => {
    const next: Package = await (await request('/generate', 'POST', values)).json();
    setData(next); setValues(next.values);
    const current = next.documents.find(item => item.id === selected)!;
    const html = await (await request(`/document/${selected}/html`)).text();
    setPreview({ schemaVersion: 1, status: 'draft', settings: verifiedJagaCorporateSettings, document: current.document, renderedHtml: html });
    setNotice(`Source details and PDFs saved in ${next.packagePath}/. They remain available after closing the browser.`);
  };
  return <section className="mx-auto max-w-6xl space-y-6 rounded-2xl bg-white p-5 text-slate-900 shadow-sm sm:p-8">
    <header className="flex items-center gap-4 border-b border-red-600 pb-5">
      <img src="/logo.png" alt="Jaga Technologies official logo" className="h-16 w-16 object-contain" />
      <div><p className="text-xs font-semibold uppercase tracking-widest text-red-700">Jaga Technologies</p><h1 className="text-2xl font-semibold">Company documents</h1>
        <p className="mt-1 text-sm text-slate-600">Select company → select document → edit details → preview → download PDF</p></div>
    </header>
    {error && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">{error}</p>}
    {!data ? <p className="text-sm text-slate-600">{error ? 'Check the selected local package and reload to retry. Existing project documents are preserved.' : 'Loading project documents…'}</p> : <>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-2 text-sm font-medium">Company<select aria-label="Company" className={classes} value={data.company.id} disabled={busy}><option value={data.company.id}>{data.company.name} · {data.company.registration}</option></select></label>
        <label className="space-y-2 text-sm font-medium">Document<select aria-label="Document" className={classes} disabled={busy} value={selected} onChange={e => { setSelected(e.target.value); setPreview(null); setNotice(''); }}>
          {data.documents.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>
      </div>
      <div className="rounded-xl bg-slate-50 p-4 text-sm leading-6">
        <b>Agreed rates:</b> RM{data.terms.workerRate} per active enrolled worker/month · RM{data.terms.stickerRate} per physical sticker.
        {entry?.document.kind === 'quotation' && <p data-testid="quotation-total">Initial order only: {data.terms.initialWorkers} workers + {data.terms.initialStickers} stickers = <strong>RM{data.terms.initialTotal} before applicable taxes.</strong></p>}
        <p>{data.terms.initialTermMonths}-month initial term · termination notice: {data.terms.noticeDays} calendar days · early termination fee: {data.terms.earlyTerminationFee} · continuation: {data.terms.continuation}.</p>
      </div>
      <div><h2 className="text-lg font-semibold">Required details</h2><p className="mt-1 text-sm text-slate-600">Enter confirmed facts only. Blank fields remain identified as pending in the document. Signing dates and signatures stay blank.</p></div>
      <div className="grid gap-4 sm:grid-cols-2">
        {Object.entries(data.fields).filter(([key]) => {
          const relevant = entry?.document.legal?.templateId;
          if (!relevant) return ['organization_business_type', 'organization_representative_title', 'agreement_start_date', 'billing_cutoff'].includes(key);
          if (relevant.includes('privacy')) return ['organization_privacy_contact', 'worksite_name', 'hosting_and_subprocessors', 'cross_border_details', 'retention_schedule'].includes(key);
          if (relevant.includes('worker') || relevant.includes('qr-disclosure')) return ['organization_privacy_contact', 'worksite_name'].includes(key);
          return entry?.document.legal?.values && Object.hasOwn(entry.document.legal.values, key);
        }).map(([key, label]) => <label className="space-y-1 text-sm" key={key}>{label}
          {key.endsWith('_date') ? <input aria-label={label} type="date" className={classes} disabled={busy} value={values[key as keyof LocalDocumentValues] || ''}
            onChange={e => { setValues(v => ({ ...v, [key]: e.target.value })); setPreview(null); }} />
            : <textarea aria-label={label} className={classes} rows={2} maxLength={1800} disabled={busy} placeholder="Pending confirmation"
              value={values[key as keyof LocalDocumentValues] || ''} onChange={e => { setValues(v => ({ ...v, [key]: e.target.value })); setPreview(null); }} />}
        </label>)}
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
        <button type="button" disabled={busy} className="rounded-lg bg-red-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50" onClick={() => void operation(generate)}>{busy ? 'Preparing documents…' : 'Preview'}</button>
        <button type="button" disabled={busy || !preview} className="rounded-lg border border-slate-400 px-5 py-3 text-sm font-semibold disabled:opacity-40" onClick={() => void operation(async () => {
          const blob = await (await request(`/document/${selected}/pdf`)).blob();
          if (!blob.size || !(await blob.slice(0, 5).text()).startsWith('%PDF-')) throw new Error('PDF download was empty or invalid. The project PDF is preserved; please retry.');
          const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = entry!.file.split('/').pop()!; document.body.append(link); link.click(); link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 60000); setNotice('PDF downloaded. The original PDF and editable source remain in the project folder.');
        })}>Download PDF</button>
        <span className="text-xs text-slate-500">{entry?.reference} · A4 · official letterhead</span>
      </div>
      {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
      {preview && <CorporateDocumentPreview snapshot={preview} controls={false} />}
    </>}
  </section>;
}
