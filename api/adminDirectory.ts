import type { Router } from 'express';
import { actorArguments } from './masterAdminControls.js';

/** Database-side filtering/counting before pagination, including never-paid users. */
export function registerSubscriptionDirectory(master: Router, database: () => any) {
  master.get('/subscriptions', async (req,res)=> {
    const db=database();
    if (!db) return res.status(503).json({success:false,error:'Directory unavailable / Direktori tidak tersedia'});
    const number=(input:unknown,fallback:number)=>{const parsed=Number(input);return Number.isSafeInteger(parsed)?parsed:fallback;};
    const limit=Math.min(100,Math.max(1,number(req.query.limit,50)));
    const offset=Math.max(0,number(req.query.offset,0));
    const status=typeof req.query.status==='string'?req.query.status:'all';
    if (!['all','active','no_subscription','past_due','grace_period','expired','cancelled','suspended','revoked'].includes(status))
      return res.status(400).json({success:false,error:'Invalid status / Status tidak sah'});
    try {
      const {data,error}=await db.rpc('jaga_master_subscription_directory',{...actorArguments(req),
        p_query:typeof req.query.q==='string'?req.query.q.trim().slice(0,200):'',p_status:status,p_limit:limit,p_offset:offset});
      if (error || !data?.success) return res.status(503).json({success:false,code:'DIRECTORY_DATABASE_UPGRADE_REQUIRED',error:'Directory unavailable. Reviewed database functions are required / Direktori tidak tersedia. Fungsi pangkalan data yang disemak diperlukan'});
      return res.json(data);
    } catch {return res.status(503).json({success:false,error:'Directory unavailable / Direktori tidak tersedia'});}
  });
}
