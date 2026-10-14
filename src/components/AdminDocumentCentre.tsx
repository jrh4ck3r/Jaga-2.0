import React, { useEffect, useState } from 'react';
import { CorporateSettings, CorporateDocument, DocumentSnapshot, documentKinds, documentTitles, missingCorporateFields, validCorporateSettings, normalizeCorporateSettings } from '../../shared/corporateDocuments';
import { verifiedJagaCorporateSettings } from '../../shared/jagaCorporateDefaults';
import { db } from '../lib/db';
import { newDraft, officialLogoDataUrl } from '../lib/corporateLetterhead';
import { CorporateDocumentPreview } from './CorporateDocumentPreview';

async function api(path: string, method = 'GET', body?: unknown) {
  const response = await fetch(`/api/admin/${path}`, { method, headers: { ...(await db.getAuthHeaders()), 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.error || 'Document request failed');
  return result;
}
const labels: Record<Exclude<keyof CorporateSettings, 'logoDataUrl' | 'businessType' | 'contactDetailsApproved'>, string> = {
  businessName: 'Registered business name', ssmNumber: 'SSM registration number', address: 'Registered address',
  email: 'Official email', telephone: 'Telephone', website: 'Website', signatory: 'Authorized Jaga signatory',
  proprietorName: 'Registered proprietor', signatoryDesignation: 'Signature designation',
  commencementDate: 'Business commencement date', registrationDate: 'Registration date', registrationExpiry: 'Registration expiry (renewable)',
};
const input = 'w-full min-w-0 rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-white focus:border-red-400';

export function AdminDocumentCentre({ language }: { language: 'en' | 'bm' }) {
  const [settings, setSettings] = useState<CorporateSettings>({ ...verifiedJagaCorporateSettings });
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [document, setDocument] = useState<CorporateDocument>(() => newDraft('agreement', language));
  const [body, setBody] = useState('');
  const [witness, setWitness] = useState(false);
  const [handover, setHandover] = useState({ qrCount: 0, stickerCount: 0 });
  const [preview, setPreview] = useState<DocumentSnapshot | null>(null);
  const [history, setHistory] = useState<{ id: string; reference: string; kind: string; created_at: string }[]>([]);
  const load = async () => {
    setError(''); setBusy(true);
    try {
      const result = await api('document-settings');
      const next = normalizeCorporateSettings(result.settings);
      if (!next.logoDataUrl) next.logoDataUrl = await officialLogoDataUrl();
      setSettings(next); setLoaded(true);
      if (!result.persisted) setNotice('Founder-verified defaults are prepared but not yet stored. Save corporate settings to persist them.');
      setHistory((await api('documents')).documents);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };
  useEffect(() => { void load(); }, []);
  const operation = async (work: () => Promise<void>) => {
    setError(''); setNotice(''); setBusy(true);
    try { await work(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const currentDocument = (): CorporateDocument => ({ ...document,
    sections: body.trim() ? body.trim().split(/\n\s*\n/).map((text, index) => {
      const [heading, ...paragraphs] = text.split('\n'); return { heading: heading || `Clause ${index + 1}`, paragraphs };
    }) : [{ heading: document.language === 'bm' ? 'Kandungan untuk kelulusan' : 'Content awaiting approval', paragraphs: [document.language === 'bm' ? 'Masukkan kandungan yang diluluskan sebelum dokumen ini boleh dikeluarkan.' : 'Enter approved document content before this draft can be issued.'] }],
    signatures: [settings.signatory || (document.language === 'bm' ? 'Wakil Jaga yang diberi kuasa' : 'Authorized Jaga representative'), document.language === 'bm' ? 'Penerima / individu' : 'Recipient / individual',
      ...(witness ? [document.language === 'bm' ? 'Saksi' : 'Witness'] : [])],
  });
  const draftWithHandover = (): CorporateDocument => {
    const draft = currentDocument();
    if (draft.kind === 'handover') {
      if (![handover.qrCount, handover.stickerCount].every(n => Number.isSafeInteger(n) && n >= 0)) throw new Error('Use non-negative whole counts.');
      draft.sections.push({ heading: draft.language === 'bm' ? 'Butiran serahan' : 'Delivery acknowledgement', paragraphs: [
        `QR: ${handover.qrCount} · ${draft.language === 'bm' ? 'Pelekat' : 'Stickers'}: ${handover.stickerCount}`,
        draft.language === 'bm' ? 'Pengesahan penerimaan: ______________________________' : 'Receipt acknowledgement: ______________________________',
      ] });
    }
    return draft;
  };
  return <section className="rounded-2xl border border-slate-700 bg-slate-900 p-4 sm:p-6 space-y-6 text-white">
    <div><p className="text-xs uppercase tracking-widest text-red-300">Jaga Technologies / B2B</p><h2 className="text-2xl font-bold mt-1">Corporate Document Centre</h2>
      <p className="text-sm text-slate-400 mt-2">Shared letterhead · immutable draft snapshots · official issuance pending founder approval.</p></div>
    {error && <div role="alert" className="rounded-lg border border-red-500 p-3 text-red-200">{error} <button disabled={busy} onClick={() => void load()} className="underline ml-2">Retry loading</button></div>}
    {notice && <p role="status" className="text-emerald-300">{notice}</p>}
    <details className="border border-slate-700 rounded-xl p-4" open={!loaded}>
      <summary className="font-semibold cursor-pointer">Administrator corporate settings</summary>
      <p className="text-xs text-slate-400 my-3">New drafts use saved settings. Existing snapshots never change. Supply verified registration and contact details.</p>
      <p className="text-sm text-slate-300 mb-3">Legal structure: Sole Proprietorship / Pemilikan Tunggal</p>
      <button type="button" disabled={!loaded || busy} className="text-sm underline mb-4" onClick={() => void operation(async () => {
        const logoDataUrl = await officialLogoDataUrl(); setSettings({ ...verifiedJagaCorporateSettings, logoDataUrl });
        setNotice('Founder-verified details loaded into the form. Save corporate settings to persist them.');
      })}>Use founder-verified Jaga registration details</button>
      <form onSubmit={e => { e.preventDefault(); void operation(async () => {
        if (!validCorporateSettings(settings)) throw new Error('Check corporate details and PNG/JPEG logo.');
        await api('document-settings', 'PUT', settings); setNotice('Corporate settings saved. Existing snapshots are unchanged.');
      }); }} className="grid gap-4 sm:grid-cols-2">
        {Object.entries(labels).map(([key, label]) => <label className="space-y-1 text-xs text-slate-300" key={key}>{label}
          <input className={input} type={['commencementDate', 'registrationDate', 'registrationExpiry'].includes(key) ? 'date' : 'text'} value={settings[key as keyof CorporateSettings] as string} maxLength={key === 'address' ? 800 : 200} disabled={!loaded || busy}
            onChange={e => setSettings({ ...settings, [key]: e.target.value, ...(['email', 'telephone', 'website'].includes(key) ? { contactDetailsApproved: false } : {}) })} /></label>)}
        <label className="sm:col-span-2 flex gap-2 text-sm"><input type="checkbox" disabled={!loaded || busy} checked={settings.contactDetailsApproved}
          onChange={e => setSettings({ ...settings, contactDetailsApproved: e.target.checked })} />I approve this business email, telephone and website for inclusion in generated documents.</label>
        <div className="sm:col-span-2 flex flex-wrap gap-4 items-center">
          {settings.logoDataUrl && <img alt="Configured official Jaga logo" src={settings.logoDataUrl} className="w-24 h-24 object-contain bg-white rounded-lg" />}
          <label className="text-xs text-slate-300">Official logo (PNG/JPEG, max 290 KB)<input className="block mt-2" type="file" accept="image/png,image/jpeg" disabled={!loaded || busy}
            onChange={e => { const file = e.target.files?.[0]; if (!file) return; void operation(async () => {
              if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 290000) throw new Error('Use a PNG/JPEG no larger than 290 KB.');
              const url = await new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = reject; r.readAsDataURL(file); });
              const img = new Image(); img.src = url; await img.decode();
              if (img.naturalWidth < 300) throw new Error('Use a sharp logo at least 300 pixels wide.');
              setSettings(s => ({ ...s, logoDataUrl: url }));
            }); }} /></label>
          <button type="button" disabled={!loaded || busy} className="text-sm underline" onClick={() => void operation(async () => {
            const logoDataUrl = await officialLogoDataUrl(); setSettings(s => ({ ...s, logoDataUrl }));
          })}>Use repository logo</button>
        </div>
        <button className="rounded-lg bg-red-600 px-4 py-2 font-bold disabled:opacity-40" disabled={!loaded || busy}>Save corporate settings</button>
      </form>
    </details>
    {missingCorporateFields(settings).length > 0 && <p className="text-sm text-amber-300">Required before official issuance: {missingCorporateFields(settings).join(', ')}.</p>}
    <form className="space-y-4" onSubmit={e => { e.preventDefault(); void operation(async () => {
      const result = await api('documents', 'POST', draftWithHandover()); setPreview(result.snapshot);
      setHistory((await api('documents')).documents); setNotice('Immutable draft saved. Official issuance is disabled.');
    }); }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-xs space-y-1">Document type<select className={input} value={document.kind} onChange={e => { setDocument(newDraft(e.target.value as CorporateDocument['kind'], document.language)); setPreview(null); }}>
          {documentKinds.map(kind => <option key={kind} value={kind}>{documentTitles[kind][language === 'bm' ? 1 : 0]}</option>)}</select></label>
        <label className="text-xs space-y-1">Document language<select className={input} value={document.language} onChange={e => setDocument({ ...document, language: e.target.value as 'en' | 'bm' })}><option value="en">English</option><option value="bm">Bahasa Melayu</option></select></label>
        <label className="text-xs space-y-1">Reference<input className={input} required maxLength={100} value={document.reference} onChange={e => setDocument({ ...document, reference: e.target.value })} /></label>
        <label className="text-xs space-y-1">Version<input className={input} maxLength={80} value={document.version} onChange={e => setDocument({ ...document, version: e.target.value })} /></label>
      </div>
      <label className="block text-xs space-y-1">Organization / recipient / delivery details<textarea className={input} rows={3} maxLength={1000} value={document.recipient} onChange={e => setDocument({ ...document, recipient: e.target.value })} /></label>
      <label className="block text-xs space-y-1">Approved content: section heading, then body text; blank line between sections<textarea className={input} rows={9} maxLength={80000} value={body} onChange={e => setBody(e.target.value)} /></label>
      {document.kind === 'handover' && <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-xs">QR count<input className={input} type="number" min={0} step={1} value={handover.qrCount} onChange={e => setHandover({ ...handover, qrCount: Number(e.target.value) })} /></label>
        <label className="text-xs">Sticker count<input className={input} type="number" min={0} step={1} value={handover.stickerCount} onChange={e => setHandover({ ...handover, stickerCount: Number(e.target.value) })} /></label>
      </div>}
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={witness} onChange={e => setWitness(e.target.checked)} />Include witness signature block</label>
      {['quotation', 'invoice'].includes(document.kind) && <div className="space-y-2">
        <p className="text-xs text-slate-300">Itemized amounts (RM). Payment status: unpaid. This draft cannot establish payment.</p>
        {(document.financialRows ?? []).map((row, i) => <div className="grid grid-cols-[1fr_70px_100px_30px] gap-2" key={i}>
          <input aria-label="Description" className={input} value={row.description} onChange={e => setDocument({ ...document, financialRows: document.financialRows!.map((r, n) => n === i ? { ...r, description: e.target.value } : r) })} />
          <input aria-label="Quantity" className={input} type="number" min={0} step={1} value={row.quantity} onChange={e => setDocument({ ...document, financialRows: document.financialRows!.map((r, n) => n === i ? { ...r, quantity: Number(e.target.value) } : r) })} />
          <input aria-label="Line amount RM" className={input} type="number" min={0} step="0.01" value={row.amount} onChange={e => setDocument({ ...document, financialRows: document.financialRows!.map((r, n) => n === i ? { ...r, amount: Number(e.target.value) } : r) })} />
          <button type="button" aria-label="Remove item" onClick={() => setDocument({ ...document, financialRows: document.financialRows!.filter((_, n) => n !== i) })}>×</button>
        </div>)}
        <button type="button" className="text-sm underline" onClick={() => setDocument({ ...document, paymentStatus: 'unpaid', financialRows: [...(document.financialRows ?? []), { description: '', quantity: 1, amount: 0 }] })}>Add financial item</button>
      </div>}
      <div className="flex flex-wrap gap-3">
        <button type="button" className="border border-slate-500 rounded-lg px-4 py-2 disabled:opacity-40" disabled={busy} onClick={() => void operation(async () => {
          const s = { ...settings }; if (!s.logoDataUrl) s.logoDataUrl = await officialLogoDataUrl();
          setPreview({ schemaVersion: 1, status: 'draft', settings: s, document: draftWithHandover() });
        })}>Preview unsaved draft</button>
        <button disabled={!loaded || busy} className="bg-red-600 rounded-lg px-4 py-2 disabled:opacity-40">Save immutable draft</button>
      </div>
    </form>
    {preview && <CorporateDocumentPreview snapshot={preview} />}
    <div className="border-t border-slate-700 pt-4"><h3 className="font-semibold mb-3">Saved draft snapshots</h3><div className="flex flex-wrap gap-2">
      {history.map(item => <button key={item.id} disabled={busy} className="text-sm border border-slate-600 rounded-lg px-3 py-2" onClick={() => void operation(async () => setPreview((await api(`documents/${item.id}`)).snapshot))}>{item.reference}</button>)}
      {!history.length && <p className="text-sm text-slate-400">No saved drafts loaded.</p>}
    </div></div>
  </section>;
}
