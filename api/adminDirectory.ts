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
      const page = Math.floor(offset / limit) + 1;
      const { data, error } = await db.rpc('jaga_master_subscription_directory', {
        ...actorArguments(req),
        p_search: typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 200) : '',
        p_filter: status,
        p_page: page,
        p_page_size: limit
      });
      if (error || !data?.success) return res.status(503).json({success:false,code:'DIRECTORY_DATABASE_UPGRADE_REQUIRED',error:'Directory unavailable. Reviewed database functions are required / Direktori tidak tersedia. Fungsi pangkalan data yang disemak diperlukan'});
      const rows = Array.isArray(data.subscriptions) ? data.subscriptions : [];
      return res.json({
        success: true,
        subscriptions: rows,
        total: typeof data.total === 'number' ? data.total : rows.length,
        limit,
        offset
      });
    } catch {return res.status(503).json({success:false,error:'Directory unavailable / Direktori tidak tersedia'});}
  });
}
