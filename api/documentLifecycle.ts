import express from 'express';
import crypto from 'node:crypto';
import { validCorporateDocument, normalizeCorporateSettings, validCorporateSettings, type CorporateDocument, type DocumentSnapshot } from '../shared/corporateDocuments.js';
import { renderCorporateDocument } from '../src/lib/corporateLetterhead.js';
import { isMasterAdminIdentity } from './masterAdmin.js';
import { buildWorkforceFinancialDocument } from '../shared/workforceDocuments.js';

const uuid = (v: unknown): v is string => typeof v === 'string' && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(v);
const date = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v;
const stableId = (request: string, purpose: string) => {
  const h = crypto.createHash('sha256').update(`${request}:${purpose}`).digest('hex');
  return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20,32)}`;
};
const hash = (v: unknown) => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const privateSettings = (s: any) => {
  const { signatureAssetDataUrl: _asset, signatureAssetUpdatedBy: _by, signatureAssetUpdatedAt: _at, ...publicSettings } = s;
  return publicSettings;
};
export const documentSettingsWithoutSignature = privateSettings;
function money(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1e9 || Math.abs(v * 100 - Math.round(v * 100)) > .0001) throw new Error('INVALID_MONEY');
  return Math.round(v * 100);
}
export function prepareDocument(value: unknown): CorporateDocument {
  if (JSON.stringify(value).length > 180000 || !validCorporateDocument(value)) throw new Error('INVALID_DOCUMENT');
  const d = structuredClone(value);
  if (!date(d.date) || d.kind === 'receipt' || d.paymentRecord || d.acceptanceRecord || d.paymentStatus === 'paid') throw new Error('INVALID_DRAFT');
  if(d.validityDays!==undefined && (!Number.isSafeInteger(d.validityDays)||d.validityDays<1||d.validityDays>365))throw new Error('INVALID_DOCUMENT');
  if(d.dueDate!==undefined && !date(d.dueDate))throw new Error('INVALID_DOCUMENT');
  if (d.financialRows) {
    const total = d.financialRows.reduce((sum,r) => {
      const sen = money(r.amount);
      if((r.quantity===0 && sen!==0)||(r.quantity>0 && sen%r.quantity!==0))throw new Error('INVALID_LINE_TOTAL');
      if (r.unitPrice !== undefined && money(r.unitPrice) * r.quantity !== sen) throw new Error('INVALID_LINE_TOTAL');
      return sum + sen;
    },0);
    if (d.subtotal!==undefined && money(d.subtotal)!==total)throw new Error('INVALID_DOCUMENT_TOTAL');
    const discount=d.discountAmount===undefined?0:money(d.discountAmount);
    const tax=d.taxAmount===undefined?0:money(d.taxAmount);
    if(discount>total || money(d.total)!==total-discount+tax)throw new Error('INVALID_DOCUMENT_TOTAL');
  } else if (d.kind === 'invoice' || d.kind === 'quotation') throw new Error('FINANCIAL_ROWS_REQUIRED');
  // No client-supplied issuer approval, identity or signature image is ever retained in a draft.
  d.signatureSettings = { mode: d.signatureSettings?.mode || 'no_signature',
    clientSignatoryName: d.signatureSettings?.clientSignatoryName,
    clientSignatoryDesignation: d.signatureSettings?.clientSignatoryDesignation,
    acceptanceInstruction: d.signatureSettings?.acceptanceInstruction };
  d.paymentStatus = d.kind === 'invoice' ? 'unpaid' : 'not_applicable';
  delete d.acceptanceStatus;
  return d;
}

export function registerDocumentLifecycleRoutes(router: express.Router, admin: express.RequestHandler, client: () => any) {
  const unavailable = (res: express.Response) => res.status(503).json({ success:false, code:'DOCUMENT_STORAGE_UNAVAILABLE', error:'Document storage unavailable; no change confirmed / Storan dokumen tidak tersedia; perubahan belum disahkan.' });
  const failure = (res: express.Response, e: any) => {
    const msg = String(e?.message || '');
    if(msg.includes('corporate_documents_billing_cycle'))return res.status(409).json({success:false,code:'DOCUMENT_BILLING_CYCLE_EXISTS',error:'An invoice for this recorded billing cycle already exists. Open its draft or retained record / Invois bagi kitaran ini sudah wujud. Buka rekod sedia ada.'});
    if(msg.includes('corporate_documents_source_invoice'))return res.status(409).json({success:false,code:'SOURCE_INVOICE_EXISTS',error:'This quotation already has an invoice. Open the related document / Sebut harga ini sudah mempunyai invois. Buka dokumen berkaitan.'});
    if(msg.includes('corporate_documents_reference_key'))return res.status(409).json({success:false,code:'DOCUMENT_REFERENCE_EXISTS',error:'This document reference already exists / Rujukan dokumen ini sudah wujud.'});
    if (/^(INVALID_DOCUMENT|INVALID_DRAFT|INVALID_MONEY|INVALID_LINE_TOTAL|INVALID_DOCUMENT_TOTAL|FINANCIAL_ROWS_REQUIRED|EXPLICIT_OWNER_REQUIRED|BILLING_CONFIRMATION_REQUIRED|INVALID_ORGANIZATION|INVALID_WORKFORCE_SOURCE)$/.test(msg)) return res.status(400).json({success:false,error:'Invalid document fields / Medan dokumen tidak sah.'});
    if (/DOCUMENT_NOT_FOUND|ORGANIZATION_NOT_FOUND/.test(msg)) return res.status(404).json({success:false,error:'Document or organization not found / Dokumen atau organisasi tidak ditemui.'});
    if (/42501|SIGNATORY_AUTHORIZATION|DOCUMENT_ADMIN/.test(`${e?.code} ${msg}`)) return res.status(403).json({success:false,error:'Authorized signatory required / Penandatangan diberi kuasa diperlukan.'});
    if (/INVALID|REQUIRED|CONFLICT|EXPIRED|IMMUTABLE|CONTENT_CHANGED|RECEIPT_ALREADY|REQUIRES_ADJUSTMENT|duplicate key/.test(msg)) return res.status(409).json({success:false,code:'DOCUMENT_COMMAND_REJECTED',error:'Document action conflicts with the current version, evidence or permitted state. Reload and check details / Tindakan bercanggah dengan versi, bukti atau status semasa. Muat semula dan semak butiran.'});
    return unavailable(res);
  };
  const head = async (db: any,id: string) => {
    const q = await db.from('corporate_documents').select('*').eq('id',id).maybeSingle();
    if (q.error) throw q.error;
    if (!q.data) throw new Error('DOCUMENT_NOT_FOUND');
    return q.data;
  };
  const snapshot = async (db:any,id:string) => {
    const q = await db.from('corporate_document_snapshots').select('snapshot').eq('id',id).maybeSingle();
    if(q.error) throw q.error; if(!q.data) throw new Error('DOCUMENT_NOT_FOUND'); return q.data.snapshot as DocumentSnapshot;
  };
  const command = async (req:express.Request,res:express.Response,action:string,build:(db:any,request:string)=>Promise<{id:string;expected:number;input:any}>) => {
    const request = req.get('Idempotency-Key');
    if(!uuid(request)) return res.status(400).json({success:false,error:'A valid Idempotency-Key is required / Idempotency-Key yang sah diperlukan.'});
    try {
      const db=client(); if(!db) return unavailable(res);
      const args=await build(db,request);
      if(!uuid(args.id)||!Number.isSafeInteger(args.expected)||args.expected<0)throw new Error('INVALID_DOCUMENT');
      const result=await db.rpc('jaga_document_command',{p_actor:(req as any).authUser.id,p_request:request,p_action:action,p_id:args.id,
        p_expected:args.expected,p_input:{...args.input,clientHash:hash(req.body)}});
      if(result.error) throw result.error;
      const data=result.data;
      const id=data.receiptId || data.id;
      const saved = data.receiptId ? await head(db,id) : null;
      const snap=await snapshot(db,saved?.current_snapshot_id || data.snapshotId);
      return res.status(201).json({success:true,...data,id,snapshot:snap,acceptanceStatus:data.state,
        record:{status:data.state},paymentRecord:data.paymentId ? {id:data.paymentId} : undefined});
    } catch(e) { return failure(res,e); }
  };
  const ownership = (body:any) => {
    const org=body.organizationId || body.legal?.organizationId || (uuid(body.workforce?.organizationReference) ? body.workforce.organizationReference : undefined);
    const customer=body.customerId;
    if((!uuid(org) && !uuid(customer)) || (org && customer)) throw new Error('EXPLICIT_OWNER_REQUIRED');
    if(body.organizationId && body.legal?.organizationId && body.organizationId!==body.legal.organizationId) throw new Error('INVALID_ORGANIZATION');
    if(body.workforce && body.workforce.organizationReference!==org) throw new Error('INVALID_ORGANIZATION');
    return {organizationId:org || null,customerId:customer || null};
  };
  const frozen=(settings:any,document:CorporateDocument,status:'draft'|'issued',recordVersion=1):DocumentSnapshot => {
    const s:DocumentSnapshot={schemaVersion:1,recordVersion,status,settings:privateSettings(settings),document};
    return {...s,renderedHtml:renderCorporateDocument(s)};
  };
  const save = (req:express.Request,res:express.Response,revise=false) => command(req,res,revise?'revise':'create',async(db,key)=>{
    const {documentId: _id,expectedRevision:_revision,billingSnapshotConfirmed:_billing,...raw}=req.body;
    if(raw.kind==='invoice' && raw.workforce && _billing!==true) throw new Error('BILLING_CONFIRMATION_REQUIRED');
    const owner=ownership(raw);
    if(raw.financialAdjustmentReason!==undefined && (typeof raw.financialAdjustmentReason!=='string'||raw.financialAdjustmentReason.length>2000))throw new Error('INVALID_DOCUMENT');
    const d=prepareDocument(raw);
    d.organizationId=owner.organizationId || undefined; d.customerId=owner.customerId || undefined;
    const q=await db.from('corporate_document_settings').select('settings').eq('id',1).maybeSingle();
    if(q.error || !q.data) throw new Error('STORAGE_UNAVAILABLE');
    const settings=normalizeCorporateSettings(q.data.settings); if(!validCorporateSettings(settings)) throw new Error('INVALID_SETTINGS');
    if (owner.customerId) {
      const customer=await db.from('users').select('id').eq('id',owner.customerId).maybeSingle();
      if(customer.error)throw customer.error;if(!customer.data)throw new Error('DOCUMENT_NOT_FOUND');
    }
    if(revise && ['invoice','quotation'].includes(d.kind)){
      const prior=await head(db,req.params.id);const retained=await snapshot(db,prior.current_snapshot_id);
      if((money(d.total)!==Number(prior.total_sen)||JSON.stringify(d.financialRows?.map(r=>({description:r.description,quantity:r.quantity,amount:money(r.amount),billingType:r.billingType || null})))!==JSON.stringify(retained.document.financialRows?.map((r:any)=>({description:r.description,quantity:r.quantity,amount:money(r.amount),billingType:r.billingType || null})))) &&
        (typeof d.financialAdjustmentReason!=='string'||d.financialAdjustmentReason.trim().length<10))throw new Error('FINANCIAL_ADJUSTMENT_REASON_REQUIRED');
    }
    if(d.workforce){
      let canonical:CorporateDocument;
      try{canonical=buildWorkforceFinancialDocument(d.workforce,settings);}catch{throw new Error('INVALID_WORKFORCE_SOURCE');}
      const amounts=(rows:any[])=>JSON.stringify(rows.map(r=>({quantity:r.quantity,sen:money(r.amount)})));
      if(amounts(canonical.financialRows || [])!==amounts(d.financialRows || []) &&
        (typeof d.financialAdjustmentReason!=='string'||d.financialAdjustmentReason.trim().length<10))throw new Error('FINANCIAL_ADJUSTMENT_REASON_REQUIRED');
    }
    return {id:revise?req.params.id:stableId(key,'document'),expected:Number(req.body.expectedRevision || 0),
      input:{...owner,parentId:raw.parentDocumentId || null,adjustmentReason:d.financialAdjustmentReason || null,snapshotId:stableId(key,'snapshot'),totalSen:d.total===undefined?0:money(d.total),snapshot:frozen(settings,d,'draft',revise?Number(req.body.expectedRevision)+1:1)}};
  });
  router.get('/admin/documents',admin,async(req,res)=>{
    const org=req.query.organizationId, page=Number(req.query.page || 1);
    if((org && !uuid(org)) || !Number.isSafeInteger(page) || page<1 || page>100000 || String(req.query.search || '').length>200) return res.status(400).json({success:false,error:'Invalid document filter'});
    try {const db=client(); if(!db)return unavailable(res);
      const q=await db.rpc('jaga_document_list',{p_actor:(req as any).authUser.id,p_org:org || null,p_kind:req.query.kind || null,p_state:req.query.status || null,p_search:req.query.search || '',p_page:page});
      if(q.error)throw q.error; res.json({success:true,...q.data});
    } catch(e){failure(res,e);}
  });
  router.get('/admin/documents/reconciliation',admin,async(req,res)=>{
    try {const db=client();if(!db)return unavailable(res);
      const page=Number(req.query.page || 1);
      if(!Number.isSafeInteger(page)||page<1||page>100000)return res.status(400).json({success:false,error:'Invalid page'});
      const q=await db.rpc('jaga_document_reconciliation',{p_actor:(req as any).authUser.id,p_page:page});
      if(q.error)throw q.error;
      res.json({success:true,...q.data,notice:'Candidates are read-only. Confirm explicit IDs and complete source chains before an approved backfill. No name-based links or automatic adoption.'});
    }catch(e){failure(res,e);}
  });
  router.post('/admin/documents',admin,(req,res)=>save(req,res));
  router.post('/admin/documents/:id/revise',admin,(req,res)=>save(req,res,true));
  router.get('/admin/documents/:id',admin,async(req,res)=>{
    if(!uuid(req.params.id))return res.status(400).json({success:false,error:'Invalid document id'});
    try {const db=client();if(!db)return unavailable(res);
      const page=Number(req.query.page || 1);if(!Number.isSafeInteger(page)||page<1||page>100000)throw new Error('INVALID_DOCUMENT');const from=(page-1)*100;
      const h=await db.from('corporate_documents').select('*').eq('id',req.params.id).maybeSingle();if(h.error)throw h.error;
      if(!h.data)return res.json({success:true,legacy:true,snapshot:await snapshot(db,req.params.id),history:[],payments:[]});
      const [s,events,payments,versions,children]=await Promise.all([snapshot(db,h.data.current_snapshot_id),
        db.from('corporate_document_events').select('id,action,revision,actor_id,details,created_at',{count:'exact'}).eq('document_id',h.data.id).order('created_at',{ascending:false}).range(from,from+99),
        db.from('corporate_document_payments').select('*',{count:'exact'}).eq('invoice_id',h.data.id).order('created_at',{ascending:false}).range(from,from+99),
        db.from('corporate_document_versions').select('snapshot_id,revision',{count:'exact'}).eq('document_id',h.data.id).order('revision',{ascending:false}).range(from,from+99),db.from('corporate_documents').select('id,reference,kind,state',{count:'exact'}).eq('parent_id',h.data.id).order('created_at',{ascending:false}).range(from,from+99)]);
      if(events.error||payments.error||versions.error||children.error)throw new Error('STORAGE_UNAVAILABLE');
      res.json({success:true,document:h.data,snapshot:s,history:events.data,historyTotal:events.count,payments:payments.data,versions:versions.data,associatedDocuments:children.data,page,paymentTotal:payments.count,versionTotal:versions.count,associatedTotal:children.count});
    }catch(e){failure(res,e);}
  });
  router.get('/admin/documents/:id/versions/:snapshotId',admin,async(req,res)=>{
    try{const db=client();if(!db)return unavailable(res);const q=await db.from('corporate_document_versions').select('snapshot_id').eq('document_id',req.params.id).eq('snapshot_id',req.params.snapshotId).maybeSingle();
      if(q.error)throw q.error;if(!q.data)throw new Error('DOCUMENT_NOT_FOUND');res.json({success:true,snapshot:await snapshot(db,q.data.snapshot_id)});
    }catch(e){failure(res,e);}
  });
  const authorizeSignature=async(req:express.Request,db:any,d:CorporateDocument)=>{
    if(['issuer_only','both'].includes(d.signatureSettings?.mode || '')){
      if(!isMasterAdminIdentity((req as any).authUser,(req as any).user) || req.body.issuerSignatureApproved!==true)throw new Error('SIGNATORY_AUTHORIZATION_REQUIRED');
      const [signatory,asset]=await Promise.all([db.from('corporate_document_signatories').select('name,designation,enabled').eq('auth_user_id',(req as any).authUser.id).maybeSingle(),db.from('corporate_document_signature_assets').select('data_url').eq('auth_user_id',(req as any).authUser.id).maybeSingle()]);
      if(signatory.error || asset.error || !signatory.data?.enabled || !asset.data)throw new Error('SIGNATORY_AUTHORIZATION_REQUIRED');
      d.signatureSettings={...d.signatureSettings!,issuerSignatureApproved:true,issuerSignatoryId:(req as any).authUser.id,issuerSignatoryName:signatory.data.name,issuerSignatoryDesignation:signatory.data.designation,issuerSignatureImageUrl:asset.data.data_url};
    }
  };
  router.post('/admin/documents/:id/finalize',admin,(req,res)=>command(req,res,'finalize',async(db,key)=>{
    const h=await head(db,req.params.id);const s=await snapshot(db,h.current_snapshot_id);const d=structuredClone(s.document);
    await authorizeSignature(req,db,d);
    return {id:h.id,expected:req.body.expectedRevision,input:{organizationId:h.organization_id,customerId:h.customer_id,totalSen:h.total_sen,snapshotId:stableId(key,'snapshot'),snapshot:frozen(s.settings,d,'issued',h.revision+1)}};
  }));
  const transition=(req:express.Request,res:express.Response)=>command(req,res,req.body.action,async(db)=>{
    const h=await head(db,req.params.id);
    return {id:h.id,expected:req.body.expectedRevision,input:{method:req.body.method,evidenceReference:req.body.evidenceReference,reason:req.body.reason || req.body.evidenceNotes}};
  });
  router.post('/admin/documents/:id/transition',admin,transition);
  router.post('/admin/quotations/:id/transition',admin,transition);
  router.get('/admin/quotations/:id/acceptance',admin,async(req,res)=>{
    try{const db=client();if(!db)return unavailable(res);const h=await head(db,req.params.id);const q=await db.from('corporate_document_events').select('id,action,details,created_at').eq('document_id',h.id).order('created_at',{ascending:false}).limit(100);if(q.error)throw q.error;
      res.json({success:true,currentStatus:h.state,history:q.data.map((e:any)=>({...e,status:e.action,createdAt:e.created_at,transitionMethod:e.details.method,...e.details}))});
    }catch(e){failure(res,e);}
  });
  router.post('/admin/documents/:id/invoice',admin,(req,res)=>command(req,res,'create',async(db,key)=>{
    const h=await head(db,req.params.id);const source=await snapshot(db,h.current_snapshot_id);
    if(h.kind!=='quotation'||h.state!=='accepted')throw new Error('ACCEPTED_QUOTATION_REQUIRED');
    if(!date(req.body.date)||!date(req.body.dueDate)||req.body.dueDate<req.body.date)throw new Error('INVALID_INVOICE_DATES');
    const d:CorporateDocument={...structuredClone(source.document),kind:'invoice',reference:req.body.reference,date:req.body.date,dueDate:req.body.dueDate,title:source.document.language==='bm'?'Invois':'Invoice',paymentStatus:'unpaid',parentDocumentId:h.id,sourceReferences:{quotation:h.reference}};
    delete d.acceptanceStatus;delete d.acceptanceRecord;delete d.workforce;
    d.signatureSettings={mode:'no_signature'};
    return {id:stableId(key,'document'),expected:0,input:{organizationId:h.organization_id,customerId:h.customer_id,parentId:h.id,totalSen:h.total_sen,snapshotId:stableId(key,'snapshot'),snapshot:frozen(source.settings,d,'draft')}};
  }));
  router.post('/admin/documents/:id/record-payment',admin,(req,res)=>command(req,res,'payment',async(db,key)=>{
    const b=req.body; if(!date(b.paymentDate)||!['bank_transfer','cheque','cash','credit_card'].includes(b.paymentMethod)||typeof b.paymentReference!=='string'||b.paymentReference.trim().length<3||b.paymentReference.length>255||b.reconciled!==true)throw new Error('RECONCILED_PAYMENT_EVIDENCE_REQUIRED');
    return {id:req.params.id,expected:b.expectedRevision,input:{paymentId:stableId(key,'payment'),method:b.paymentMethod,evidenceReference:b.paymentReference.trim(),amountSen:money(b.paymentAmount),paidAt:b.paymentDate,notes:typeof b.notes==='string'?b.notes.slice(0,2000):''}};
  }));
  router.post('/admin/documents/:id/receipt',admin,(req,res)=>command(req,res,'receipt',async(db,key)=>{
    const h=await head(db,req.params.id);const source=await snapshot(db,h.current_snapshot_id);
    const p=await db.from('corporate_document_payments').select('*').eq('invoice_id',h.id).eq('id',req.body.paymentId).maybeSingle();
    if(p.error)throw p.error;if(!p.data||!date(req.body.date))throw new Error('RECONCILED_PAYMENT_REQUIRED');
    const payment=p.data, bm=source.document.language==='bm';
    const d:CorporateDocument={kind:'receipt',language:source.document.language,reference:req.body.reference,date:req.body.date,recipient:source.document.recipient,version:'1',title:bm?'Resit Rasmi':'Official Payment Receipt',
      organizationId:h.organization_id || undefined,customerId:h.customer_id || undefined,parentDocumentId:h.id,signatures:[],signatureSettings:{mode:'no_signature'},
      sourceReferences:{quotation:source.document.sourceReferences?.quotation,invoice:h.reference,paymentId:payment.id,replacesReceiptId:req.body.replaceReceiptId || undefined},
      total:payment.amount_sen/100,financialRows:[{description:`${bm?'Bayaran untuk invois':'Payment toward invoice'} ${h.reference}`,quantity:1,amount:payment.amount_sen/100,unitPrice:payment.amount_sen/100}],
      paymentStatus:payment.balance_after_sen===0?'paid':'pending',paymentRecord:{method:payment.method,reference:payment.evidence_reference,amount:payment.amount_sen/100,paidAt:payment.paid_at instanceof Date?payment.paid_at.toISOString().slice(0,10):String(payment.paid_at).slice(0,10),recordedBy:payment.actor_id},
      sections:[{heading:bm?'Bukti bayaran':'Payment evidence',paragraphs:[`${bm?'Rekonsiliasi manual pentadbir; bukan pengesahan gerbang':'Administrator-reconciled manual payment; not gateway verification'}. ${bm?'Invois':'Invoice'}: ${h.reference}. ${bm?'Baki selepas bayaran ini':'Balance after this payment'}: RM ${(payment.balance_after_sen/100).toFixed(2)}.`,payment.balance_after_sen===0?(bm?'DIBAYAR SEPENUHNYA':'PAID IN FULL'):(bm?'BAYARAN SEBAHAGIAN':'PARTIAL PAYMENT')]}]};
    const mode=req.body.signatureMode || 'no_signature';
    if(!['no_signature','issuer_only','customer_only','both'].includes(mode))throw new Error('INVALID_DOCUMENT');
    d.signatureSettings={mode};
    await authorizeSignature(req,db,d);
    return {id:h.id,expected:req.body.expectedRevision,input:{paymentId:payment.id,replaceReceiptId:req.body.replaceReceiptId || null,receiptId:stableId(key,'receipt'),snapshotId:stableId(key,'snapshot'),snapshot:frozen(source.settings,d,'issued')}};
  }));
}
