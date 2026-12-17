import React, { useEffect, useRef, useState } from 'react';
import {documentStateLabel} from '../../shared/documentLabels';
import { db } from '../lib/db';
import { CorporateDocumentPreview } from './CorporateDocumentPreview';
import { downloadCorporatePdfs } from '../lib/corporatePdfExport';

/** Detail surface in the existing Document Centre; all authority and balances come from the API. */
export function DocumentRecordDetails({id,language,onClose,onChanged}:{id:string;language:'en'|'bm';onClose:()=>void;onChanged:()=>Promise<void>}) {
  const bm=language==='bm';
  const [data,setData]=useState<any>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [reference,setReference]=useState(''),[date,setDate]=useState(''),[dueDate,setDueDate]=useState('');
  const [evidence,setEvidence]=useState(''),[reason,setReason]=useState(''),[method,setMethod]=useState('purchase_order');
  const [approved,setApproved]=useState(false);
  const [detailPage,setDetailPage]=useState(1);
  const [replacementId,setReplacementId]=useState('');
  const [receiptSignatureMode,setReceiptSignatureMode]=useState('no_signature');
  const keys=useRef(new Map<string,string>());
  const load=async()=>{
    const r=await fetch(`/api/admin/documents/${id}?page=${detailPage}`,{headers:await db.getAuthHeaders()});const d=await r.json();
    if(!r.ok||!d.success)throw new Error(d.error||'Document unavailable');setData(d);
  };
  useEffect(()=>{void load().catch(e=>setError(e.message));},[id,detailPage]);
  const act=async(path:string,body:any)=>{
    setBusy(true);setError('');
    const payload={...body,expectedRevision:data.document.revision};const fingerprint=path+JSON.stringify(payload);
    if(!keys.current.has(fingerprint))keys.current.set(fingerprint,crypto.randomUUID());
    try{
      const r=await fetch(path,{method:'POST',headers:{...await db.getAuthHeaders(),'Content-Type':'application/json','Idempotency-Key':keys.current.get(fingerprint)!},body:JSON.stringify(payload)});
      const result=await r.json();if(!r.ok||!result.success)throw new Error(result.error||'Document action failed');
      keys.current.delete(fingerprint);setApproved(false);await load();await onChanged();
      if(result.receiptId)await downloadCorporatePdfs([result.snapshot],`${result.snapshot.document.reference}.pdf`);
    }catch(e:any){setError(e.message);}finally{setBusy(false);}
  };
  const h=data?.document;
  const input='w-full rounded-lg border border-white/20 bg-slate-900 p-2 text-white';
  return <section role="dialog" aria-modal="true" aria-label={bm?'Butiran dokumen':'Document details'} className="fixed inset-0 z-[100] overflow-y-auto bg-[#060911]/92 backdrop-blur-xl p-4 sm:p-8 text-white">
    <div className="mx-auto max-w-6xl space-y-4">
      <button type="button" onClick={onClose} className="rounded-lg border px-4 py-2">{bm?'Tutup':'Close'}</button>
      {error&&<p role="alert" className="text-red-300">{error}</p>}
      {!data?<p>{bm?'Memuatkan…':'Loading…'}</p>:<>
        <h2 className="text-xl font-bold">{data.snapshot.document.reference}</h2>
        {data.legacy?<p>{bm?'Salinan lama: pautan identiti mesti disemak sebelum perubahan.':'Legacy snapshot: identity reconciliation is required before lifecycle changes.'}</p>:<>
          <p>{bm?'Status':'Status'}: {documentStateLabel(h.state,language)} · {bm?'Versi':'Revision'}: {h.revision} · {bm?'Baki':'Balance'}: RM {((h.total_sen-h.paid_sen)/100).toFixed(2)}</p>
          <p className="text-xs break-all">ID: {h.id}</p>
          <div className="flex flex-wrap gap-3">
            {['draft','review'].includes(h.state)&&<>
              <label className="text-sm"><input type="checkbox" checked={approved} onChange={e=>setApproved(e.target.checked)}/> {bm?'Kebenaran tandatangan pengasas (jika dipilih)':'Founder signature authorization (if selected)'}</label>
              <button disabled={busy} onClick={()=>act(`/api/admin/documents/${id}/finalize`,{issuerSignatureApproved:approved})} className="rounded-lg bg-red-600 px-4 py-2">{bm?'Muktamadkan':'Finalize'}</button>
            </>}
            {h.state==='draft'&&<button disabled={busy} onClick={()=>act(`/api/admin/documents/${id}/transition`,{action:'review'})}>{bm?'Minta semakan':'Request review'}</button>}
            {h.state==='issued'&&<button disabled={busy} onClick={()=>act(`/api/admin/documents/${id}/transition`,{action:'sent'})}>{bm?'Rekod dihantar':'Record as sent'}</button>}
          </div>
          {h.kind==='receipt'&&h.state==='issued'&&<label className="block text-sm">{bm?'Sebab pembatalan resit':'Reason to void receipt'}<input aria-label="Receipt void reason" className={input} value={reason} onChange={e=>setReason(e.target.value)}/><button disabled={busy||reason.trim().length<3} onClick={()=>act(`/api/admin/documents/${id}/transition`,{action:'void',reason})}>{bm?'Batal resit (bukti bayaran dikekalkan)':'Void receipt (payment evidence retained)'}</button></label>}
          {h.kind==='quotation'&&h.state==='sent'&&<div className="grid gap-3 sm:grid-cols-2 rounded-xl border border-white/20 p-4">
            <label>{bm?'Kaedah bukti':'Evidence method'}<select aria-label="Evidence method" className={input} value={method} onChange={e=>setMethod(e.target.value)}>{['purchase_order','signed_document','email_confirmation','written_contract'].map(m=><option key={m}>{m}</option>)}</select></label>
            <label>{bm?'Rujukan bukti':'Evidence reference'}<input aria-label="Evidence reference" className={input} value={evidence} onChange={e=>setEvidence(e.target.value)}/></label>
            <label>{bm?'Sebab / nota':'Reason / notes'}<input aria-label="Reason / notes" className={input} value={reason} onChange={e=>setReason(e.target.value)}/></label>
            <div className="flex gap-4">{['accept','reject','expire'].map(action=><button key={action} disabled={busy} onClick={()=>act(`/api/admin/documents/${id}/transition`,{action,method,evidenceReference:evidence,reason})}>{bm?({accept:'Terima',reject:'Tolak',expire:'Luput'} as any)[action]:action}</button>)}</div>
          </div>}
          {(h.kind==='quotation'&&h.state==='accepted'||h.kind==='invoice'&&data.payments?.length>0)&&<div className="grid gap-3 sm:grid-cols-3 rounded-xl border border-white/20 p-4">
            <label>{bm?'Rujukan dokumen baharu':'New document reference'}<input aria-label="New document reference" className={input} value={reference} onChange={e=>setReference(e.target.value)}/></label>
            <label>{bm?'Tarikh dokumen':'Document date'}<input aria-label="Derived document date" type="date" className={input} value={date} onChange={e=>setDate(e.target.value)}/></label>
            {h.kind==='quotation'&&<><label>{bm?'Tarikh akhir bayaran':'Payment due date'}<input aria-label="Payment due date" type="date" className={input} value={dueDate} onChange={e=>setDueDate(e.target.value)}/></label>
              <button disabled={busy||!reference||!date||!dueDate} onClick={()=>act(`/api/admin/documents/${id}/invoice`,{reference,date,dueDate})}>{bm?'Cipta invois daripada sebut harga':'Create invoice from quotation'}</button></>}
          </div>}
          {data.payments?.length>0&&<div><h3>{bm?'Bayaran direkonsiliasi':'Reconciled payments'}</h3><label>{bm?'Tandatangan resit':'Receipt signatures'}<select aria-label="Receipt signatures" className={input} value={receiptSignatureMode} onChange={e=>setReceiptSignatureMode(e.target.value)}><option value="no_signature">{bm?'Tiada tandatangan':'No signature'}</option><option value="issuer_only">{bm?'JAGA diberi kuasa':'Authorized JAGA'}</option><option value="customer_only">{bm?'Pengakuan penerima':'Recipient acknowledgement'}</option><option value="both">{bm?'Kedua-dua tandatangan':'Both signatures'}</option></select></label>{['issuer_only','both'].includes(receiptSignatureMode)&&<label><input type="checkbox" checked={approved} onChange={e=>setApproved(e.target.checked)}/>{bm?'Kebenaran tandatangan pengasas untuk resit ini':'Founder signature authorization for this receipt'}</label>}<label className="block text-sm">{bm?'ID resit dibatalkan untuk diganti (pilihan)':'Voided receipt ID to replace (optional)'}<input aria-label="Voided receipt ID to replace" className={input} value={replacementId} onChange={e=>setReplacementId(e.target.value)}/></label>{data.payments.map((p:any)=><div key={p.id} className="flex flex-wrap gap-3 border-b border-white/10 py-2">
            <span>{p.evidence_reference} · RM {(p.amount_sen/100).toFixed(2)} · {p.evidence_type}</span>
            <button disabled={busy||!reference||!date} onClick={()=>act(`/api/admin/documents/${id}/receipt`,{paymentId:p.id,reference,date,replaceReceiptId:replacementId || undefined,signatureMode:receiptSignatureMode,issuerSignatureApproved:approved})}>{bm?'Keluarkan resit':'Issue receipt'}</button>
          </div>)}</div>}
          {data.associatedDocuments?.length>0&&<section><h3>{bm?'Dokumen berkaitan':'Related documents'}</h3>{data.associatedDocuments.map((child:any)=><div key={child.id} className="flex gap-3 py-2 text-sm"><span>{child.reference} · {child.kind} · {child.state}</span><button onClick={async()=>{try{const r=await fetch(`/api/admin/documents/${child.id}`,{headers:await db.getAuthHeaders()});const d=await r.json();if(!r.ok)throw new Error(d.error);await downloadCorporatePdfs([d.snapshot],`${child.reference}.pdf`);}catch(e:any){setError(e.message);}}}>{bm?'Muat turun':'Download'}</button></div>)}</section>}
          <details><summary>{bm?'Sejarah dan versi':'History and versions'} ({data.historyTotal || 0})</summary>
            <p className="text-xs">{bm?'Sejarah berhalaman; sehingga 100 rekod setiap halaman.':'History is paginated; up to 100 records per page.'}</p>
            <ol>{data.history?.map((e:any)=><li key={e.id}>{e.created_at} · {documentStateLabel(e.action,language)} · {bm?'Versi':'Revision'} {e.revision} · {e.details.evidenceReference || e.details.reason}</li>)}</ol>
            {data.versions?.map((v:any)=><button key={v.snapshot_id} className="m-2 border p-2" onClick={async()=>{try{const r=await fetch(`/api/admin/documents/${id}/versions/${v.snapshot_id}`,{headers:await db.getAuthHeaders()});const d=await r.json();if(!r.ok)throw new Error(d.error);await downloadCorporatePdfs([d.snapshot],`${data.snapshot.document.reference}-v${v.revision}.pdf`);}catch(e:any){setError(e.message);}}}>{bm?'Muat turun versi':'Download version'} {v.revision}</button>)}
          </details>
          <div className="flex gap-4 text-sm"><button disabled={detailPage<=1} onClick={()=>setDetailPage(p=>p-1)}>{bm?'Sebelumnya':'Previous records'}</button><span>{bm?'Halaman':'Page'} {detailPage}</span><button disabled={Math.max(data.historyTotal||0,data.paymentTotal||0,data.versionTotal||0,data.associatedTotal||0)<=detailPage*100} onClick={()=>setDetailPage(p=>p+1)}>{bm?'Seterusnya':'Next records'}</button></div>
        </>}
        <button onClick={()=>downloadCorporatePdfs([data.snapshot],`${data.snapshot.document.reference}.pdf`).catch(e=>setError(e.message))} className="rounded-lg bg-red-600 px-4 py-2">{bm?'Muat turun PDF':'Download PDF'}</button>
        <CorporateDocumentPreview snapshot={data.snapshot}/>
      </>}
    </div>
  </section>;
}
