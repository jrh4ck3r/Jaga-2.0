import type { Router } from 'express';
import { actorArguments } from './masterAdminControls.js';
import { subscriptionEffectiveStatus } from '../shared/subscriptionPolicy.js';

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
      const rawRows = Array.isArray(data.subscriptions) ? data.subscriptions : [];

      const userIds = rawRows.map((r: any) => r.user_id).filter(Boolean);
      const paymentsByUser = new Map<string, any[]>();
      if (userIds.length > 0 && typeof db.from === 'function') {
        try {
          const { data: chipRows } = await db
            .from('chip_payments')
            .select('id, user_id, purpose, status, amount_cents, currency, environment, chip_purchase_id, created_at, paid_at')
            .in('user_id', userIds)
            .order('created_at', { ascending: false });
          for (const p of chipRows || []) {
            const list = paymentsByUser.get(p.user_id) || [];
            list.push(p);
            paymentsByUser.set(p.user_id, list);
          }
        } catch {
          // Non-blocking: payment evidence lookup failure should not block directory rendering
        }
      }

      const nowMs = Date.now();
      const subscriptions = rawRows.map((r: any) => {
        const eff = r.userId ? (r.effectiveStatus || r.status) : subscriptionEffectiveStatus(r);
        const endMs = r.current_period_end ? Date.parse(r.current_period_end) : NaN;
        const pastDueMs = r.past_due_since ? Date.parse(r.past_due_since) : NaN;
        const daysRemaining = Number.isFinite(endMs) ? Math.ceil((endMs - nowMs) / 86_400_000) : 0;
        const gracePeriodDay = Number.isFinite(pastDueMs) && eff === 'past_due'
          ? Math.max(1, Math.floor((nowMs - pastDueMs) / 86_400_000) + 1)
          : null;

        return {
          ...r,
          id: r.id,
          userId: r.userId || r.user_id,
          userName: r.userName ?? r.full_name ?? null,
          userEmail: r.userEmail ?? r.email ?? null,
          userPhone: r.userPhone ?? r.phone ?? null,
          entitlementSource: r.entitlementSource ?? r.entitlement_source ?? 'gateway',
          paymentStatus: r.paymentStatus ?? r.payment_status ?? 'no_payment',
          status: r.status || 'no_subscription',
          effectiveStatus: eff,
          isPastDue: eff === 'past_due',
          currentPeriodEnd: r.currentPeriodEnd ?? r.current_period_end ?? null,
          daysRemaining: r.daysRemaining ?? daysRemaining,
          monthlyAmount: r.monthlyAmount ?? Number(r.monthly_amount ?? 0),
          graceDays: r.graceDays ?? 14,
          gracePeriodDay: r.gracePeriodDay !== undefined ? r.gracePeriodDay : gracePeriodDay,
          updatedAt: r.updatedAt ?? r.updated_at ?? null,
          chipPayments: r.chipPayments ?? paymentsByUser.get(r.user_id) ?? []
        };
      });

      return res.json({
        success: true,
        subscriptions,
        total: typeof data.total === 'number' ? data.total : subscriptions.length,
        limit,
        offset
      });
    } catch {return res.status(503).json({success:false,error:'Directory unavailable / Direktori tidak tersedia'});}
  });
}
