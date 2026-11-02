// api/masterAdmin.ts
/**
 * JAGA 2.0 — MASTER ADMIN PRIVILEGE & CONTROL SYSTEM
 * 
 * Server-authoritative two-tier administrative authorization:
 * 1. MASTER_ADMIN: Exclusive to designated founder account (JAGA_MASTER_ADMIN_EMAIL & JAGA_MASTER_ADMIN_USER_ID)
 * 2. ADMIN: Existing normal administrator role (is_admin = true)
 * 
 * Fail-closed design: If master identity is unconfigured, mismatched, or altered, master access returns 404.
 */

import express from 'express';
import { registerSubscriptionDirectory } from './adminDirectory.js';
import crypto from 'crypto';
import { actorArguments, masterControlRpc, subscriptionGrantHandler, validMasterMutation, uuid } from './masterAdminControls.js';
import { subscriptionEffectiveStatus, subscriptionGraceDays } from '../shared/subscriptionPolicy.js';

export interface MasterAuditDetails {
  actor_email: string;
  actor_role: 'master_admin';
  target_entity: 'user' | 'sticker' | 'subscription' | 'organization' | 'system';
  target_id?: string | null;
  previous_values?: any;
  new_values?: any;
  reason: string;
  request_id: string;
  timestamp: string;
  [key: string]: any;
}

export function isDesignatedFounderRecord(user: any): boolean {
  const id = (process.env.JAGA_MASTER_ADMIN_USER_ID || '').trim();
  return !!id && !!user && (user.id === id || user.auth_user_id === id);
}

/**
 * Server-authoritative check verifying if an authenticated user is the designated founder Master Admin.
 * Strictly checks both email and Supabase user ID against server-only environment variables.
 */
export function isMasterAdminIdentity(authUser: any, dbUser: any): boolean {
  const masterEmail = (process.env.JAGA_MASTER_ADMIN_EMAIL || '').trim().toLowerCase();
  const masterUserId = (process.env.JAGA_MASTER_ADMIN_USER_ID || '').trim();

  // Fail closed if server env vars are missing or empty
  if (!masterEmail || !masterUserId) {
    return false;
  }

  // Ensure DB user is explicitly marked as admin
  if (!dbUser || dbUser.is_admin !== true) {
    return false;
  }

  // Ensure auth user email matches masterEmail (case-insensitive)
  const authEmail = (authUser?.email || '').trim().toLowerCase();
  if (!authEmail || authEmail !== masterEmail) {
    return false;
  }

  // Ensure auth user id matches masterUserId exactly
  const authId = (authUser?.id || '').trim();
  if (!authId || authId !== masterUserId) {
    return false;
  }

  // Ensure dbUser id or auth_user_id matches masterUserId
  if (dbUser.id !== masterUserId && dbUser.auth_user_id !== masterUserId) {
    return false;
  }

  return true;
}

/**
 * Audit log recorder for Master Admin actions into public.admin_audit_log
 */
export async function logMasterAudit(
  supabase: any,
  entry: {
    actorUserId: string;
    actorEmail: string;
    action: string;
    targetEntity: 'user' | 'sticker' | 'subscription' | 'organization' | 'system';
    targetId?: string | null;
    previousValues?: any;
    newValues?: any;
    reason: string;
    requestId?: string;
    extraDetails?: Record<string, any>;
  }
) {
  if (!supabase) return;
  try {
    const details: MasterAuditDetails = {
      actor_email: entry.actorEmail,
      actor_role: 'master_admin',
      target_entity: entry.targetEntity,
      target_id: entry.targetId || null,
      previous_values: entry.previousValues ?? null,
      new_values: entry.newValues ?? null,
      reason: entry.reason,
      request_id: entry.requestId || crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      ...(entry.extraDetails || {})
    };

    await supabase.from('admin_audit_log').insert([{
      admin_user_id: entry.actorUserId,
      action: entry.action,
      target_user_id: entry.targetEntity === 'user' ? (entry.targetId || null) : null,
      details,
      created_at: new Date().toISOString()
    }]);
  } catch (err: any) {
    console.warn('[MasterAdminAudit] Failed to record audit log');
  }
}

/**
 * Register all Master Admin endpoints on the Express router
 */
export function registerMasterAdminRoutes(
  api: express.Router,
  verifyMasterAdminServer: express.RequestHandler,
  getSupabaseServer: () => any
) {
  const master = express.Router();
  master.use(verifyMasterAdminServer);

  // --------------------------------------------------------------------------
  // A. USER MANAGEMENT
  // --------------------------------------------------------------------------

  // List all users with comprehensive administrative metrics
  master.get('/users', async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase().replace(/[^\p{L}\p{N}@+ ._-]/gu,'').slice(0,200) : '';
      const roleFilter = typeof req.query.role === 'string' ? req.query.role : 'all'; // all | admin | user
      const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || 50), 10)));
      const offset = Math.max(0, parseInt(String(req.query.offset || 0), 10));

      let query = supabase
        .from('users')
        .select('id, full_name, email, phone, is_admin, pdpa_consent_at, created_at, auth_user_id', { count: 'exact' });

      if (q) {
        query = query.or(`email.ilike.%${q}%,full_name.ilike.%${q}%,phone.ilike.%${q}%`);
      }

      if (roleFilter === 'admin') {
        query = query.eq('is_admin', true);
      } else if (roleFilter === 'user') {
        query = query.eq('is_admin', false);
      }

      const { data: users, count, error } = await query
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) throw error;

      const userIds = (users || []).map((u: any) => u.id);
      if (userIds.length === 0) {
        return res.json({ success: true, users: [], total: count || 0 });
      }

      // Parallel metric enrichment
      const [profilesRes, subsRes, workersRes] = await Promise.all([
        supabase.from('profiles').select('id, user_id, is_active, deleted_at').in('user_id', userIds),
        supabase.from('subscriptions').select('user_id, status, current_period_end, monthly_amount, past_due_since').in('user_id', userIds),
        supabase.from('profiles').select('id, user_id, organization_id').in('user_id', userIds).not('organization_id', 'is', null).is('deleted_at', null)
      ]);

      const profileMap = new Map<string, any[]>();
      (profilesRes.data || []).forEach((p: any) => {
        const arr = profileMap.get(p.user_id) || [];
        arr.push(p);
        profileMap.set(p.user_id, arr);
      });

      const subMap = new Map<string, any>();
      (subsRes.data || []).forEach((s: any) => subMap.set(s.user_id, s));

      const workerMap = new Map<string, any>();
      (workersRes.data || []).forEach((w: any) => workerMap.set(w.user_id, w));

      const masterUserId = (process.env.JAGA_MASTER_ADMIN_USER_ID || '').trim();

      const enriched = (users || []).map((u: any) => {
        const userProfs = profileMap.get(u.id) || [];
        const activeProfs = userProfs.filter(p => !p.deleted_at && p.is_active !== false);
        const sub = subMap.get(u.id);
        const worker = workerMap.get(u.id);

        return {
          id: u.id,
          email: u.email,
          fullName: u.full_name,
          phone: u.phone,
          isAdmin: !!u.is_admin,
          isMasterAdmin: isDesignatedFounderRecord(u),
          profileCount: userProfs.length,
          activeProfileCount: activeProfs.length,
          subscription: sub ? {
            status: sub.status,
            currentPeriodEnd: sub.current_period_end,
            monthlyAmount: sub.monthly_amount,
            isPastDue: sub.status === 'past_due' || (sub.status === 'active' && new Date(sub.current_period_end) < new Date())
          } : null,
          hasB2BWorkerRecord: !!worker,
          createdAt: u.created_at
        };
      });

      return res.json({
        success: true,
        users: enriched,
        total: count || enriched.length,
        limit,
        offset
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // Pre-action impact analysis for a user
  master.get('/users/:id/impact', async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const targetUserId = req.params.id;
      const masterUserId = (process.env.JAGA_MASTER_ADMIN_USER_ID || '').trim();

      const { data: targetUser, error: userErr } = await supabase
        .from('users')
        .select('*')
        .eq('id', targetUserId)
        .maybeSingle();

      if (userErr || !targetUser) {
        return res.status(404).json({ success: false, error: 'User not found' });
      }

      const isTargetMaster = isDesignatedFounderRecord(targetUser);

      const [profs, subs, orders, workers] = await Promise.all([
        supabase.from('profiles').select('id, profile_label, blood_type, is_active, deleted_at').eq('user_id', targetUserId),
        supabase.from('subscriptions').select('*').eq('user_id', targetUserId).maybeSingle(),
        supabase.from('orders').select('id, total_price, quantity, status, created_at').eq('user_id', targetUserId),
        supabase.from('profiles').select('id, organization_id, full_name, profile_label').eq('user_id', targetUserId).not('organization_id', 'is', null).is('deleted_at', null)
      ]);

      const profileIds = (profs.data || []).map((p: any) => p.id);
      let stickers: any[] = [];
      if (profileIds.length > 0) {
        const { data: st } = await supabase.from('stickers').select('id, pin, status, profile_id').in('profile_id', profileIds);
        stickers = st || [];
      }

      return res.json({
        success: true,
        user: {
          id: targetUser.id,
          email: targetUser.email,
          fullName: targetUser.full_name,
          phone: targetUser.phone,
          isAdmin: targetUser.is_admin,
          isMasterAdmin: isTargetMaster,
          createdAt: targetUser.created_at
        },
        impact: {
          isProtectedMaster: isTargetMaster,
          profilesCount: (profs.data || []).length,
          profiles: profs.data || [],
          stickersCount: stickers.length,
          stickers,
          ordersCount: (orders.data || []).length,
          orders: orders.data || [],
          subscription: subs.data || null,
          b2bWorkersCount: (workers.data || []).length,
          b2bWorkers: workers.data || []
        }
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // Manage administrator role (promote/demote)
  master.put('/users/:id/admin-role', async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const targetUserId = req.params.id;
      const { isAdmin, reason = 'Master Admin role update' } = req.body;
      const masterUserId = (process.env.JAGA_MASTER_ADMIN_USER_ID || '').trim();
      const actingAdmin = (req as any).user;

      if (typeof isAdmin !== 'boolean') {
        return res.status(400).json({ success: false, error: 'isAdmin boolean field is required' });
      }

      // Safeguard: Cannot demote the Master Admin founder account
      if (targetUserId === masterUserId && isAdmin === false) {
        return res.status(403).json({ success: false, error: 'Cannot revoke administrator status from the Master Admin founder account.' });
      }

      const { data: targetUser, error: fetchErr } = await supabase
        .from('users')
        .select('*')
        .eq('id', targetUserId)
        .maybeSingle();

      if (fetchErr || !targetUser) {
        return res.status(404).json({ success: false, error: 'User not found' });
      }

      if (isAdmin === false && isDesignatedFounderRecord(targetUser))
        return res.status(403).json({ success: false, error: 'Cannot revoke administrator status from the founder / Tidak boleh membatalkan status pentadbir pengasas.' });

      const previousAdminStatus = targetUser.is_admin;

      const { data: updated, error: updateErr } = await supabase
        .from('users')
        .update({ is_admin: isAdmin })
        .eq('id', targetUserId)
        .select('*')
        .single();

      if (updateErr) throw updateErr;

      await logMasterAudit(supabase, {
        actorUserId: actingAdmin.id,
        actorEmail: actingAdmin.email,
        action: isAdmin ? 'master_admin_promote_admin' : 'master_admin_demote_admin',
        targetEntity: 'user',
        targetId: targetUserId,
        previousValues: { is_admin: previousAdminStatus },
        newValues: { is_admin: isAdmin },
        reason: String(reason)
      });

      return res.json({
        success: true,
        user: updated,
        message: isAdmin
          ? 'Pengguna telah dilantik sebagai Pentadbir (Admin promoted).'
          : 'Status pentadbir telah dibatalkan (Admin revoked).'
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // Suspend user account
  master.put('/users/:id/suspend', async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const targetUserId = req.params.id;
      const { reason } = req.body;
      const masterUserId = (process.env.JAGA_MASTER_ADMIN_USER_ID || '').trim();
      const actingAdmin = (req as any).user;

      if (!reason || !String(reason).trim()) {
        return res.status(400).json({ success: false, error: 'Sebab penggantungan diperlukan / Suspension reason is required.' });
      }

      if (targetUserId === masterUserId) {
        return res.status(403).json({ success: false, error: 'Cannot suspend the Master Admin founder account.' });
      }

      const { data: target, error: lookupError } = await supabase.from('users').select('id,auth_user_id').eq('id',targetUserId).maybeSingle();
      if (lookupError || !target) return res.status(503).json({ success:false, error:'Account verification unavailable' });
      if (isDesignatedFounderRecord(target)) return res.status(403).json({ success:false, error:'Cannot suspend the founder' });

      // 1. Soft-disable profiles
      await supabase
        .from('profiles')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq('user_id', targetUserId);

      // 2. Fetch linked stickers and disable them
      const { data: profs } = await supabase.from('profiles').select('id').eq('user_id', targetUserId);
      const profIds = (profs || []).map((p: any) => p.id);
      if (profIds.length > 0) {
        await supabase
          .from('stickers')
          .update({ status: 'disabled' })
          .in('profile_id', profIds)
          .eq('status', 'activated');
      }

      // 3. Update subscription to past_due / cancelled
      await supabase
        .from('subscriptions')
        .update({ status: 'cancelled', updated_at: new Date().toISOString() })
        .eq('user_id', targetUserId);

      await logMasterAudit(supabase, {
        actorUserId: actingAdmin.id,
        actorEmail: actingAdmin.email,
        action: 'master_admin_suspend_user',
        targetEntity: 'user',
        targetId: targetUserId,
        previousValues: { active: true },
        newValues: { active: false, suspended: true },
        reason: String(reason)
      });

      return res.json({
        success: true,
        message: 'Akaun pengguna telah digantung (User suspended).'
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // Reactivate user account
  master.put('/users/:id/reactivate', async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const targetUserId = req.params.id;
      const { reason = 'Master Admin reactivation' } = req.body;
      const actingAdmin = (req as any).user;

      // Reactivate profiles
      await supabase
        .from('profiles')
        .update({ is_active: true, updated_at: new Date().toISOString() })
        .eq('user_id', targetUserId);

      // Reactivate linked stickers
      const { data: profs } = await supabase.from('profiles').select('id').eq('user_id', targetUserId);
      const profIds = (profs || []).map((p: any) => p.id);
      if (profIds.length > 0) {
        await supabase
          .from('stickers')
          .update({ status: 'activated' })
          .in('profile_id', profIds)
          .eq('status', 'disabled');
      }

      await logMasterAudit(supabase, {
        actorUserId: actingAdmin.id,
        actorEmail: actingAdmin.email,
        action: 'master_admin_reactivate_user',
        targetEntity: 'user',
        targetId: targetUserId,
        previousValues: { suspended: true },
        newValues: { active: true },
        reason: String(reason)
      });

      return res.json({
        success: true,
        message: 'Akaun pengguna telah diaktifkan semula (User reactivated).'
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // Delete user account through controlled workflow
  master.delete('/users/:id', async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const targetUserId = req.params.id;
      const { permanent = false, confirmText, reason } = req.body;
      const masterUserId = (process.env.JAGA_MASTER_ADMIN_USER_ID || '').trim();
      const actingAdmin = (req as any).user;

      // Critical safety check: Never delete the Master Admin founder account
      if (targetUserId === masterUserId) {
        return res.status(403).json({ success: false, error: 'CANNOT_DELETE_MASTER_ADMIN: The designated founder Master Admin identity cannot be deleted.' });
      }

      if (!reason || !String(reason).trim()) {
        return res.status(400).json({ success: false, error: 'Sebab pemadaman diperlukan / Reason is required.' });
      }

      const { data: protectedTarget, error: protectedError } = await supabase.from('users').select('id,auth_user_id').eq('id',targetUserId).maybeSingle();
      if (protectedError || !protectedTarget) return res.status(503).json({ success:false, error:'Account verification unavailable' });
      if (isDesignatedFounderRecord(protectedTarget)) return res.status(403).json({ success:false, error:'Cannot delete the founder' });

      if (permanent) {
        if (confirmText !== 'DELETE') {
          return res.status(400).json({
            success: false,
            error: 'Sila taip DELETE untuk mengesahkan pemadaman kekal / Type DELETE to confirm permanent purge.'
          });
        }

        // Fetch user records before deletion to record in audit details
        const { data: userRecord } = await supabase.from('users').select('*').eq('id', targetUserId).maybeSingle();
        if (!userRecord) {
          return res.status(404).json({ success: false, error: 'User not found' });
        }

        // Retire all user's sticker PINs so they are NEVER re-minted
        const { data: userProfs } = await supabase.from('profiles').select('id').eq('user_id', targetUserId);
        const pIds = (userProfs || []).map((p: any) => p.id);
        if (pIds.length > 0) {
          const { data: userStickers } = await supabase.from('stickers').select('id, pin').in('profile_id', pIds);
          if (userStickers && userStickers.length > 0) {
            const retirePayload = userStickers.map((s: any) => ({
              original_sticker_id: s.id,
              pin: s.pin,
              category: 'purged_user_sticker',
              reason: `Retired upon permanent purge of user ${userRecord.email}`,
              retired_at: new Date().toISOString()
            }));
            try {
              await supabase.from('retired_sticker_identifiers').insert(retirePayload);
            } catch {}
          }
        }

        // Delete from public.users (Foreign keys cascade to profiles, orders, etc.)
        const { error: delErr } = await supabase.from('users').delete().eq('id', targetUserId);
        if (delErr) throw delErr;

        // Try deleting from auth.users via admin API
        try {
          await supabase.auth.admin.deleteUser(targetUserId);
        } catch (authDelErr: any) {
          console.warn('[MasterAdmin] Auth user deletion requires review');
        }

        await logMasterAudit(supabase, {
          actorUserId: actingAdmin.id,
          actorEmail: actingAdmin.email,
          action: 'master_admin_delete_user_permanent',
          targetEntity: 'user',
          targetId: targetUserId,
          previousValues: { email: userRecord.email, fullName: userRecord.full_name },
          newValues: { purged: true },
          reason: String(reason)
        });

        return res.json({
          success: true,
          permanent: true,
          message: 'Akaun pengguna dan data berkaitan telah dihapuskan secara kekal (Permanently purged).'
        });
      } else {
        // Soft delete: marks deleted_at on profiles, cancels subscription, disables stickers
        const nowIso = new Date().toISOString();
        await supabase.from('profiles').update({ deleted_at: nowIso, is_active: false }).eq('user_id', targetUserId);
        await supabase.from('subscriptions').update({ status: 'cancelled' }).eq('user_id', targetUserId);

        const { data: userProfs } = await supabase.from('profiles').select('id').eq('user_id', targetUserId);
        const pIds = (userProfs || []).map((p: any) => p.id);
        if (pIds.length > 0) {
          await supabase.from('stickers').update({ status: 'disabled' }).in('profile_id', pIds);
        }

        await logMasterAudit(supabase, {
          actorUserId: actingAdmin.id,
          actorEmail: actingAdmin.email,
          action: 'master_admin_delete_user_soft',
          targetEntity: 'user',
          targetId: targetUserId,
          previousValues: { deleted_at: null },
          newValues: { deleted_at: nowIso },
          reason: String(reason)
        });

        return res.json({
          success: true,
          permanent: false,
          message: 'Akaun pengguna telah dipadam sementara (Soft-deleted).'
        });
      }
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // --------------------------------------------------------------------------
  // B. QR STICKER & PIN CONTROL
  // --------------------------------------------------------------------------

  // List all stickers with extended filter
  master.get('/stickers', async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toUpperCase() : '';
      const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'all';
      const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || 50), 10)));
      const offset = Math.max(0, parseInt(String(req.query.offset || 0), 10));

      let query = supabase
        .from('stickers')
        .select('id, pin, status, profile_id, order_id, organization_id, activated_at, created_at', { count: 'exact' });

      if (q) {
        let cleanQ = q;
        if (cleanQ.startsWith('JGA-')) cleanQ = cleanQ.slice(4);
        query = query.ilike('pin', `%${cleanQ}%`);
      }

      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter);
      }

      const { data: stickers, count, error } = await query
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) throw error;

      // Enrich stickers with profile owners and organization names
      const profileIds = (stickers || []).map((s: any) => s.profile_id).filter(Boolean);
      const orgIds = (stickers || []).map((s: any) => s.organization_id).filter(Boolean);

      const [profsRes, orgsRes] = await Promise.all([
        profileIds.length > 0
          ? supabase.from('profiles').select('id, profile_label, user_id, users(email, full_name)').in('id', profileIds)
          : { data: [] },
        orgIds.length > 0
          ? supabase.from('organizations').select('id, name').in('id', orgIds)
          : { data: [] }
      ]);

      const profMap = new Map<string, any>();
      (profsRes.data || []).forEach((p: any) => profMap.set(p.id, p));

      const orgMap = new Map<string, string>();
      (orgsRes.data || []).forEach((o: any) => orgMap.set(o.id, o.name));

      const enriched = (stickers || []).map((s: any) => {
        const prof = s.profile_id ? profMap.get(s.profile_id) : null;
        const orgName = s.organization_id ? orgMap.get(s.organization_id) : null;

        return {
          id: s.id,
          pin: s.pin,
          status: s.status,
          profileId: s.profile_id,
          profileLabel: prof?.profile_label || null,
          ownerEmail: prof?.users?.email || null,
          ownerName: prof?.users?.full_name || null,
          organizationId: s.organization_id,
          organizationName: orgName || null,
          orderId: s.order_id,
          activatedAt: s.activated_at,
          createdAt: s.created_at
        };
      });

      return res.json({
        success: true,
        stickers: enriched,
        total: count || enriched.length,
        limit,
        offset
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // Sticker activation & ownership lifecycle history
  master.get('/stickers/:idOrPin/history', async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const identifier = req.params.idOrPin.trim().toUpperCase();
      let query = supabase.from('stickers').select('*');
      if (identifier.includes('-')) {
        query = query.eq('pin', identifier);
      } else {
        query = query.or(`id.eq.${identifier},pin.eq.JGA-${identifier},pin.eq.${identifier}`);
      }

      const { data: sticker, error: stErr } = await query.maybeSingle();
      if (stErr || !sticker) {
        return res.status(404).json({ success: false, error: 'Sticker not found' });
      }

      // Parallel queries for lifecycle evidence
      const [orderRes, profileRes, scansRes, auditRes] = await Promise.all([
        sticker.order_id ? supabase.from('orders').select('*').eq('id', sticker.order_id).maybeSingle() : { data: null },
        sticker.profile_id ? supabase.from('profiles').select('*, users(*)').eq('id', sticker.profile_id).maybeSingle() : { data: null },
        sticker.profile_id ? supabase.from('scans').select('id, scanned_at, ip_address, location_shared').eq('profile_id', sticker.profile_id).order('scanned_at', { ascending: false }).limit(10) : { data: [] },
        supabase.from('admin_audit_log').select('*').or(`details->>target_id.eq.${sticker.id},searched_pin.eq.${sticker.pin}`).order('created_at', { ascending: false }).limit(20)
      ]);

      return res.json({
        success: true,
        sticker,
        lifecycle: {
          order: orderRes.data || null,
          profile: profileRes.data || null,
          owner: profileRes.data?.users || null,
          recentScansCount: (scansRes.data || []).length,
          recentScans: scansRes.data || [],
          auditEvents: auditRes.data || []
        }
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // Provision new stickers (optionally allocated to an organization)
  master.post('/stickers/provision', async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const { quantity = 10, organizationId = null, reason = 'Master Admin batch provision' } = req.body;
      const qty = Math.max(1, Math.min(500, parseInt(String(quantity), 10) || 10));
      const actingAdmin = (req as any).user;

      // 1. Fetch retired identifiers
      const { data: retiredList } = await supabase.from('retired_sticker_identifiers').select('pin');
      const retiredSet = new Set((retiredList || []).map((r: any) => r.pin));

      // Helper function to generate PIN
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      function genPin(): string {
        let pin = 'JGA-';
        for (let i = 0; i < 4; i++) {
          pin += chars.charAt(crypto.randomInt(0, chars.length));
        }
        return pin;
      }

      const payload: any[] = [];
      const generatedPins: string[] = [];

      for (let i = 0; i < qty; i++) {
        let pin = genPin();
        while (retiredSet.has(pin)) {
          pin = genPin();
        }
        retiredSet.add(pin);
        generatedPins.push(pin);
        payload.push({
          pin,
          status: organizationId ? 'assigned' : 'unclaimed',
          organization_id: organizationId || null
        });
      }

      const { data: inserted, error: insertErr } = await supabase
        .from('stickers')
        .insert(payload)
        .select('*');

      if (insertErr) throw insertErr;

      await logMasterAudit(supabase, {
        actorUserId: actingAdmin.id,
        actorEmail: actingAdmin.email,
        action: 'master_admin_provision_stickers',
        targetEntity: 'sticker',
        newValues: { count: qty, organization_id: organizationId },
        reason: String(reason),
        extraDetails: { pin_sample: generatedPins.slice(0, 5) }
      });

      return res.json({
        success: true,
        count: qty,
        organizationId: organizationId || null,
        pins: generatedPins,
        stickers: inserted || []
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // Revoke / disable sticker
  master.put('/stickers/:id/revoke', async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const stickerId = req.params.id;
      const { reason = 'Revoked by Master Admin' } = req.body;
      const actingAdmin = (req as any).user;

      const { data: sticker, error: fetchErr } = await supabase.from('stickers').select('*').eq('id', stickerId).maybeSingle();
      if (fetchErr || !sticker) {
        return res.status(404).json({ success: false, error: 'Sticker not found' });
      }

      const { data: updated, error: updateErr } = await supabase
        .from('stickers')
        .update({ status: 'disabled' })
        .eq('id', stickerId)
        .select('*')
        .single();

      if (updateErr) throw updateErr;

      await logMasterAudit(supabase, {
        actorUserId: actingAdmin.id,
        actorEmail: actingAdmin.email,
        action: 'master_admin_revoke_sticker',
        targetEntity: 'sticker',
        targetId: stickerId,
        previousValues: { status: sticker.status, pin: sticker.pin },
        newValues: { status: 'disabled' },
        reason: String(reason)
      });

      return res.json({
        success: true,
        sticker: updated,
        message: `Pelekat ${sticker.pin} telah dinyahaktifkan (Sticker revoked).`
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // Unassign sticker (safely unlinks from profile or org)
  master.put('/stickers/:id/unassign', async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const stickerId = req.params.id;
      const { reason = 'Unassigned by Master Admin' } = req.body;
      const actingAdmin = (req as any).user;

      const { data: sticker, error: fetchErr } = await supabase.from('stickers').select('*').eq('id', stickerId).maybeSingle();
      if (fetchErr || !sticker) {
        return res.status(404).json({ success: false, error: 'Sticker not found' });
      }

      const { data: updated, error: updateErr } = await supabase
        .from('stickers')
        .update({
          profile_id: null,
          organization_id: null,
          status: 'unclaimed',
          activated_at: null
        })
        .eq('id', stickerId)
        .select('*')
        .single();

      if (updateErr) throw updateErr;

      await logMasterAudit(supabase, {
        actorUserId: actingAdmin.id,
        actorEmail: actingAdmin.email,
        action: 'master_admin_unassign_sticker',
        targetEntity: 'sticker',
        targetId: stickerId,
        previousValues: { profile_id: sticker.profile_id, organization_id: sticker.organization_id, status: sticker.status },
        newValues: { profile_id: null, organization_id: null, status: 'unclaimed' },
        reason: String(reason)
      });

      return res.json({
        success: true,
        sticker: updated,
        message: `Pelekat ${sticker.pin} telah dinyahpautkan (Sticker unassigned).`
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // Reassign sticker to new profile or organization
  master.put('/stickers/:id/reassign', async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const stickerId = req.params.id;
      const { profileId = null, organizationId = null, reason } = req.body;
      const actingAdmin = (req as any).user;

      if (!profileId && !organizationId) {
        return res.status(400).json({ success: false, error: 'Either profileId or organizationId must be provided' });
      }

      if (!reason || !String(reason).trim()) {
        return res.status(400).json({ success: false, error: 'Reason for reassignment is required' });
      }

      const { data: sticker, error: fetchErr } = await supabase.from('stickers').select('*').eq('id', stickerId).maybeSingle();
      if (fetchErr || !sticker) {
        return res.status(404).json({ success: false, error: 'Sticker not found' });
      }

      // Verify destination profile or org
      if (profileId) {
        const { data: prof } = await supabase.from('profiles').select('id').eq('id', profileId).maybeSingle();
        if (!prof) return res.status(404).json({ success: false, error: 'Destination profile not found' });
      }

      if (organizationId) {
        const { data: org } = await supabase.from('organizations').select('id').eq('id', organizationId).maybeSingle();
        if (!org) return res.status(404).json({ success: false, error: 'Destination organization not found' });
      }

      const updateData: any = {
        profile_id: profileId || null,
        organization_id: organizationId || null,
        status: profileId ? 'activated' : 'assigned'
      };
      if (profileId && !sticker.activated_at) {
        updateData.activated_at = new Date().toISOString();
      }

      const { data: updated, error: updateErr } = await supabase
        .from('stickers')
        .update(updateData)
        .eq('id', stickerId)
        .select('*')
        .single();

      if (updateErr) throw updateErr;

      await logMasterAudit(supabase, {
        actorUserId: actingAdmin.id,
        actorEmail: actingAdmin.email,
        action: 'master_admin_reassign_sticker',
        targetEntity: 'sticker',
        targetId: stickerId,
        previousValues: { profile_id: sticker.profile_id, organization_id: sticker.organization_id },
        newValues: updateData,
        reason: String(reason)
      });

      return res.json({
        success: true,
        sticker: updated,
        message: `Pelekat ${sticker.pin} telah dipautkan semula (Sticker reassigned).`
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // Permanently delete sticker and retire PIN
  master.delete('/stickers/:id', async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const stickerId = req.params.id;
      const { confirmText, reason } = req.body;
      const actingAdmin = (req as any).user;

      if (!reason || !String(reason).trim()) {
        return res.status(400).json({ success: false, error: 'Sebab pemadaman pelekat diperlukan / Reason is required.' });
      }

      const { data: sticker, error: fetchErr } = await supabase.from('stickers').select('*').eq('id', stickerId).maybeSingle();
      if (fetchErr || !sticker) {
        return res.status(404).json({ success: false, error: 'Sticker not found' });
      }

      if (sticker.status === 'activated') {
        if (confirmText !== sticker.pin && confirmText !== 'DELETE') {
          return res.status(400).json({
            success: false,
            error: `Pelekat aktif! Sila taip ${sticker.pin} atau DELETE untuk mengesahkan / Active sticker! Type ${sticker.pin} to confirm.`
          });
        }
      }

      // 1. Permanently retire the PIN so it can never be re-minted
      try {
        await supabase.from('retired_sticker_identifiers').insert([{
          original_sticker_id: sticker.id,
          pin: sticker.pin,
          category: 'master_deleted_sticker',
          reason: String(reason),
          retired_at: new Date().toISOString()
        }]);
      } catch {}

      // 2. Delete row from stickers
      const { error: delErr } = await supabase.from('stickers').delete().eq('id', stickerId);
      if (delErr) throw delErr;

      await logMasterAudit(supabase, {
        actorUserId: actingAdmin.id,
        actorEmail: actingAdmin.email,
        action: 'master_admin_delete_sticker',
        targetEntity: 'sticker',
        targetId: stickerId,
        previousValues: { pin: sticker.pin, status: sticker.status },
        newValues: { deleted: true, pin_retired: true },
        reason: String(reason)
      });

      return res.json({
        success: true,
        message: `Pelekat ${sticker.pin} telah dipadam dan PIN telah dilupuskan secara kekal.`
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // --------------------------------------------------------------------------
  // C. SUBSCRIPTION CONTROL
  // --------------------------------------------------------------------------

  // --------------------------------------------------------------------------
  // C. UNIVERSAL CUSTOMER SUBSCRIPTION CONTROL
  // --------------------------------------------------------------------------

  registerSubscriptionDirectory(master, getSupabaseServer);

  const handleUniversalSubscriptionGrant = subscriptionGrantHandler(getSupabaseServer);

  master.post('/subscriptions/:userId/grant', handleUniversalSubscriptionGrant);
  master.post('/subscriptions/:userId/adjust', handleUniversalSubscriptionGrant);

  // --------------------------------------------------------------------------
  // D. B2B ORGANIZATIONS & WORKFORCE
  // --------------------------------------------------------------------------

  // List all organizations with administrative metrics
  master.get('/organizations', async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const { data: orgs, error } = await supabase
        .from('organizations')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Parallel metrics calculation
      const orgIds = (orgs || []).map((o: any) => o.id);
      let workerCounts: Record<string, number> = {};
      let stickerCounts: Record<string, number> = {};
      let quoteCounts: Record<string, number> = {};

      if (orgIds.length > 0) {
        const [wRes, sRes, qRes] = await Promise.all([
          supabase.from('profiles').select('organization_id').is('deleted_at', null).not('organization_id', 'is', null),
          supabase.from('stickers').select('organization_id'),
          supabase.from('quotations').select('organization_id')
        ]);

        (wRes.data || []).forEach((w: any) => {
          if (w.organization_id) workerCounts[w.organization_id] = (workerCounts[w.organization_id] || 0) + 1;
        });
        (sRes.data || []).forEach((s: any) => {
          if (s.organization_id) stickerCounts[s.organization_id] = (stickerCounts[s.organization_id] || 0) + 1;
        });
        (qRes.data || []).forEach((q: any) => {
          if (q.organization_id) quoteCounts[q.organization_id] = (quoteCounts[q.organization_id] || 0) + 1;
        });
      }

      const enriched = (orgs || []).map((o: any) => ({
        ...o,
        workersCount: workerCounts[o.id] || 0,
        stickersCount: stickerCounts[o.id] || 0,
        quotationsCount: quoteCounts[o.id] || 0
      }));

      return res.json({ success: true, organizations: enriched });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // Update organization fields
  master.put('/organizations/:id', async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const orgId = req.params.id;
      const {
        name,
        category,
        contactPerson,
        contactEmail,
        contactPhone,
        billingRate,
        stickerPrice,
        fieldAccessCode,
        reason = 'Master Admin org update'
      } = req.body;
      const actingAdmin = (req as any).user;

      const { data: existingOrg, error: fetchErr } = await supabase.from('organizations').select('*').eq('id', orgId).maybeSingle();
      if (fetchErr || !existingOrg) {
        return res.status(404).json({ success: false, error: 'Organization not found' });
      }

      const updateData: any = {};
      if (name) updateData.name = String(name).trim();
      if (category) updateData.category = category;
      if (contactPerson !== undefined) updateData.contact_person = contactPerson;
      if (contactEmail !== undefined) updateData.contact_email = contactEmail;
      if (contactPhone !== undefined) updateData.contact_phone = contactPhone;
      if (billingRate !== undefined) updateData.billing_rate_per_worker = parseFloat(billingRate);
      if (stickerPrice !== undefined) updateData.sticker_unit_price = parseFloat(stickerPrice);
      if (fieldAccessCode !== undefined) updateData.field_access_code = String(fieldAccessCode).trim().toUpperCase();

      const { data: updated, error: updateErr } = await supabase
        .from('organizations')
        .update(updateData)
        .eq('id', orgId)
        .select('*')
        .single();

      if (updateErr) throw updateErr;

      await logMasterAudit(supabase, {
        actorUserId: actingAdmin.id,
        actorEmail: actingAdmin.email,
        action: 'master_admin_update_organization',
        targetEntity: 'organization',
        targetId: orgId,
        previousValues: existingOrg,
        newValues: updateData,
        reason: String(reason)
      });

      return res.json({
        success: true,
        organization: updated,
        message: 'Maklumat organisasi berjaya dikemaskini.'
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // Update organization status (active, suspended, ended, archived)
  master.put('/organizations/:id/status', async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const orgId = req.params.id;
      const { status, reason } = req.body;
      const actingAdmin = (req as any).user;

      if (!['active', 'suspended', 'ended', 'archived'].includes(status)) {
        return res.status(400).json({ success: false, error: 'Status mesti active, suspended, ended, atau archived' });
      }

      if (!reason || !String(reason).trim()) {
        return res.status(400).json({ success: false, error: 'Sebab perubahan status diperlukan' });
      }

      const { data: existingOrg } = await supabase.from('organizations').select('status').eq('id', orgId).maybeSingle();
      if (!existingOrg) return res.status(404).json({ success: false, error: 'Organization not found' });
      if (status === 'archived' || existingOrg.status === 'archived') return res.status(409).json({ success: false, error: 'Use the confirmed archive/restore action / Gunakan tindakan arkib/pulih yang disahkan' });

      const { data: updated, error: updateErr } = await supabase
        .from('organizations')
        .update({ status })
        .eq('id', orgId)
        .select('*')
        .single();

      if (updateErr) throw updateErr;

      await logMasterAudit(supabase, {
        actorUserId: actingAdmin.id,
        actorEmail: actingAdmin.email,
        action: 'master_admin_update_org_status',
        targetEntity: 'organization',
        targetId: orgId,
        previousValues: { status: existingOrg.status },
        newValues: { status },
        reason: String(reason)
      });

      return res.json({
        success: true,
        organization: updated,
        message: `Status organisasi dikemaskini kepada ${status}.`
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // Lifecycle changes are transactional and audited. There is deliberately no
  // fallback to sequential destructive writes if the reviewed RPCs are missing.
  for (const operation of ['archive', 'restore'] as const) {
    master.post(`/organizations/:id/${operation}`, async (req, res) => {
      const db = getSupabaseServer();
      if (!db) return res.status(503).json({ success: false, error: 'Database service unavailable / Perkhidmatan pangkalan data tidak tersedia' });
      if (!validMasterMutation(req, res, req.params.id)) return;
      if (req.body.confirmName !== req.body.expectedName || typeof req.body.confirmName !== 'string' || !req.body.confirmName.trim())
        return res.status(400).json({ success: false, error: 'Pengesahan nama diperlukan / Organization name confirmation is required.' });
      try { return await masterControlRpc(db, 'jaga_master_organization_lifecycle', {
        ...actorArguments(req), p_organization: req.params.id, p_action: operation,
        p_confirm_name: req.body.confirmName.trim(), p_reason: req.body.reason.trim(), p_request_id: req.body.requestId
      }, res); } catch { return res.status(503).json({ success: false, error: 'Operation unavailable / Operasi tidak tersedia' }); }
    });
  }
  const handleOrgDependencyReport = async (req: express.Request, res: express.Response) => {
    const db = getSupabaseServer();
    if (!db) return res.status(503).json({ success: false, error: 'Database service unavailable' });
    try { return await masterControlRpc(db, 'jaga_master_organization_deletion_plan', { p_organization: req.params.id }, res); }
    catch { return res.status(503).json({ success: false, error: 'Dependency inspection unavailable / Pemeriksaan kebergantungan tidak tersedia' }); }
  };
  master.get('/organizations/:id/dependency-report', handleOrgDependencyReport);
  master.get('/organizations/:id/impact', handleOrgDependencyReport);
  master.delete('/organizations/:id', async (req, res) => {
    const db = getSupabaseServer();
    if (!db) return res.status(503).json({ success: false, error: 'Database service unavailable' });
    if (!validMasterMutation(req, res, req.params.id)) return;
    if (typeof req.body.confirmName !== 'string' || !req.body.confirmName.trim() || typeof req.body.previewToken !== 'string' || !/^[a-f0-9]{32}$/.test(req.body.previewToken))
      return res.status(400).json({ success: false, error: 'Current preview and exact name confirmation required / Pratonton terkini dan pengesahan nama tepat diperlukan' });
    try {
      // A successful HTTP response cannot establish that a differently installed
      // RPC preserves consent, validates previews, or binds the founder identity.
      const capability = await db.rpc('jaga_master_security_capabilities', {});
      if (capability.error || capability.data?.version !== 1 || capability.data?.founderBound !== true)
        return res.status(503).json({ success: false, code: 'MASTER_DATABASE_UPGRADE_REQUIRED', error: 'Reviewed founder-bound transactional controls required / Kawalan transaksi pengasas yang disemak diperlukan' });
      return await masterControlRpc(db, 'jaga_master_delete_organization', {
        ...actorArguments(req), p_organization: req.params.id,
        p_confirm_name: req.body.confirmName, p_reason: req.body.reason.trim(), p_request_id: req.body.requestId,
        p_preview_token: req.body.previewToken
      }, res);
    } catch { return res.status(503).json({ success: false, error: 'Operation unavailable / Operasi tidak tersedia' }); }
  });

  // --------------------------------------------------------------------------
  // B2B WORKER MANAGEMENT (MASTER ADMIN ONLY)
  // --------------------------------------------------------------------------

  // List workers belonging to an organization
  master.get('/organizations/:id/workers', async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const orgId = req.params.id;
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase().replace(/[^\p{L}\p{N}@+ ._-]/gu,'').slice(0,200) : '';
      const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'all'; // all | active | suspended
      const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || 50), 10)));
      const offset = Math.max(0, parseInt(String(req.query.offset || 0), 10));

      const { data: org, error: orgErr } = await supabase.from('organizations').select('id, name, status, category').eq('id', orgId).maybeSingle();
      if (orgErr || !org) {
        return res.status(404).json({ success: false, error: 'Organization not found' });
      }

      let query = supabase
        .from('profiles')
        .select('id, user_id, full_name, profile_label, blood_type, site_location, equipment_operated, vehicle_type, vehicle_plate, safety_officer_name, safety_officer_phone, worker_phone, is_active, created_at, updated_at', { count: 'exact' })
        .eq('organization_id', orgId)
        .is('deleted_at', null);

      if (q) {
        query = query.or(`full_name.ilike.%${q}%,profile_label.ilike.%${q}%,worker_phone.ilike.%${q}%,site_location.ilike.%${q}%`);
      }

      if (statusFilter === 'active') {
        query = query.eq('is_active', true);
      } else if (statusFilter === 'suspended') {
        query = query.eq('is_active', false);
      }

      const { data: workers, count, error } = await query
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) throw error;

      const workerIds = (workers || []).map((w: any) => w.id);
      let stickersMap = new Map<string, any>();
      let contactsCountMap = new Map<string, number>();
      let scansCountMap = new Map<string, number>();

      if (workerIds.length > 0) {
        const [stickersRes, contactsRes, scansRes] = await Promise.all([
          supabase.from('stickers').select('id, pin, status, activated_at, profile_id').in('profile_id', workerIds),
          supabase.from('emergency_contacts').select('id, profile_id').in('profile_id', workerIds),
          supabase.from('scans').select('id, profile_id').in('profile_id', workerIds)
        ]);

        (stickersRes.data || []).forEach((st: any) => {
          if (st.profile_id && !stickersMap.has(st.profile_id)) {
            stickersMap.set(st.profile_id, st);
          }
        });

        (contactsRes.data || []).forEach((c: any) => {
          contactsCountMap.set(c.profile_id, (contactsCountMap.get(c.profile_id) || 0) + 1);
        });

        (scansRes.data || []).forEach((sc: any) => {
          scansCountMap.set(sc.profile_id, (scansCountMap.get(sc.profile_id) || 0) + 1);
        });
      }

      const enriched = (workers || []).map((w: any) => {
        const st = stickersMap.get(w.id);
        return {
          id: w.id,
          userId: w.user_id,
          fullName: w.full_name || w.profile_label || 'Pekerja',
          bloodType: w.blood_type || 'Unknown',
          siteLocation: w.site_location || '',
          equipmentOperated: w.equipment_operated || '',
          vehicleType: w.vehicle_type || '',
          vehiclePlate: w.vehicle_plate || '',
          safetyOfficerName: w.safety_officer_name || '',
          safetyOfficerPhone: w.safety_officer_phone || '',
          workerPhone: w.worker_phone || null,
          isActive: w.is_active !== false,
          createdAt: w.created_at,
          updatedAt: w.updated_at,
          contactsCount: contactsCountMap.get(w.id) || 0,
          scansCount: scansCountMap.get(w.id) || 0,
          sticker: st ? {
            id: st.id,
            pin: st.pin,
            status: st.status,
            activatedAt: st.activated_at
          } : null
        };
      });

      return res.json({
        success: true,
        organization: org,
        workers: enriched,
        total: count || 0,
        limit,
        offset
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // Get specific worker impact summary prior to deletion
  master.get('/organizations/:id/workers/:workerId/impact', async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const { id: orgId, workerId } = req.params;

      const { data: worker, error: workerErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', workerId)
        .is('deleted_at', null)
        .maybeSingle();

      if (workerErr || !worker) {
        return res.status(404).json({ success: false, error: 'Worker profile not found' });
      }

      if (worker.organization_id !== orgId) {
        return res.status(403).json({ success: false, error: 'Worker does not belong to the specified organization' });
      }

      const [userRes, stickerRes, contactsRes, scansRes] = await Promise.all([
        worker.user_id ? supabase.from('users').select('id, full_name, email, is_org_placeholder').eq('id', worker.user_id).maybeSingle() : Promise.resolve({ data: null }),
        supabase.from('stickers').select('id, pin, status, activated_at').eq('profile_id', workerId).maybeSingle(),
        supabase.from('emergency_contacts').select('id, name, phone, relationship').eq('profile_id', workerId),
        supabase.from('scans').select('id').eq('profile_id', workerId)
      ]);

      return res.json({
        success: true,
        worker: {
          id: worker.id,
          fullName: worker.full_name || worker.profile_label,
          bloodType: worker.blood_type,
          siteLocation: worker.site_location,
          isActive: worker.is_active !== false,
          createdAt: worker.created_at
        },
        organizationId: orgId,
        isOrgPlaceholderUser: !!userRes.data?.is_org_placeholder,
        userAccountEmail: userRes.data?.email || null,
        sticker: stickerRes.data || null,
        contactsCount: (contactsRes.data || []).length,
        contacts: contactsRes.data || [],
        scansCount: (scansRes.data || []).length
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // Edit worker name
  master.patch('/organizations/:id/workers/:workerId', async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const { id: orgId, workerId } = req.params;
      const { fullName, name, reason } = req.body || {};
      const actingAdmin = (req as any).user;

      const newName = (fullName || name || '').trim();
      if (!newName || newName.length < 2 || newName.length > 100) {
        return res.status(400).json({
          success: false,
          error: 'Nama pekerja mestilah antara 2 hingga 100 aksara / Worker name must be between 2 and 100 characters.'
        });
      }

      // Fetch current worker profile
      const { data: worker, error: fetchErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', workerId)
        .is('deleted_at', null)
        .maybeSingle();

      if (fetchErr || !worker) {
        return res.status(404).json({ success: false, error: 'Worker profile not found' });
      }

      // Ownership verification
      if (worker.organization_id !== orgId) {
        return res.status(403).json({
          success: false,
          error: 'Cross-organization modification rejected: Worker does not belong to specified organization.'
        });
      }

      const oldName = worker.full_name || worker.profile_label || '';

      // Update authoritative profile record
      const nowIso = new Date().toISOString();
      const { data: updatedProfile, error: updateErr } = await supabase
        .from('profiles')
        .update({
          full_name: newName,
          profile_label: newName,
          updated_at: nowIso
        })
        .eq('id', workerId)
        .select()
        .single();

      if (updateErr) throw updateErr;

      // Synchronize with placeholder user if applicable (do NOT alter real consumer identities)
      if (worker.user_id) {
        const { data: userRec } = await supabase.from('users').select('id, is_org_placeholder').eq('id', worker.user_id).maybeSingle();
        if (userRec && userRec.is_org_placeholder === true) {
          await supabase.from('users').update({ full_name: newName }).eq('id', worker.user_id);
        }
      }

      // Synchronize with field_collections record if present
      try {
        await supabase.from('field_collections').update({ full_name: newName }).eq('approved_profile_id', workerId);
      } catch {}

      // Record immutable audit log
      await logMasterAudit(supabase, {
        actorUserId: actingAdmin.id,
        actorEmail: actingAdmin.email,
        action: 'master_admin_edit_org_worker',
        targetEntity: 'organization',
        targetId: workerId,
        previousValues: { full_name: oldName, organization_id: orgId },
        newValues: { full_name: newName, organization_id: orgId },
        reason: String(reason || 'Master Admin corrected worker name in organization roster')
      });

      return res.json({
        success: true,
        message: 'Nama pekerja berjaya dikemaskini / Worker name successfully updated',
        worker: updatedProfile
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // Alias PUT for PATCH worker
  master.put('/organizations/:id/workers/:workerId', async (req, res) => {
    // Delegate to PATCH logic
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const { id: orgId, workerId } = req.params;
      const { fullName, name, reason } = req.body || {};
      const actingAdmin = (req as any).user;

      const newName = (fullName || name || '').trim();
      if (!newName || newName.length < 2 || newName.length > 100) {
        return res.status(400).json({
          success: false,
          error: 'Nama pekerja mestilah antara 2 hingga 100 aksara / Worker name must be between 2 and 100 characters.'
        });
      }

      const { data: worker, error: fetchErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', workerId)
        .is('deleted_at', null)
        .maybeSingle();

      if (fetchErr || !worker) {
        return res.status(404).json({ success: false, error: 'Worker profile not found' });
      }

      if (worker.organization_id !== orgId) {
        return res.status(403).json({
          success: false,
          error: 'Cross-organization modification rejected: Worker does not belong to specified organization.'
        });
      }

      const oldName = worker.full_name || worker.profile_label || '';
      const nowIso = new Date().toISOString();
      const { data: updatedProfile, error: updateErr } = await supabase
        .from('profiles')
        .update({
          full_name: newName,
          profile_label: newName,
          updated_at: nowIso
        })
        .eq('id', workerId)
        .select()
        .single();

      if (updateErr) throw updateErr;

      if (worker.user_id) {
        const { data: userRec } = await supabase.from('users').select('id, is_org_placeholder').eq('id', worker.user_id).maybeSingle();
        if (userRec && userRec.is_org_placeholder === true) {
          await supabase.from('users').update({ full_name: newName }).eq('id', worker.user_id);
        }
      }

      try {
        await supabase.from('field_collections').update({ full_name: newName }).eq('approved_profile_id', workerId);
      } catch {}

      await logMasterAudit(supabase, {
        actorUserId: actingAdmin.id,
        actorEmail: actingAdmin.email,
        action: 'master_admin_edit_org_worker',
        targetEntity: 'organization',
        targetId: workerId,
        previousValues: { full_name: oldName, organization_id: orgId },
        newValues: { full_name: newName, organization_id: orgId },
        reason: String(reason || 'Master Admin corrected worker name in organization roster')
      });

      return res.json({
        success: true,
        message: 'Nama pekerja berjaya dikemaskini / Worker name successfully updated',
        worker: updatedProfile
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // Delete/remove worker from organization
  master.delete('/organizations/:id/workers/:workerId', async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const { id: orgId, workerId } = req.params;
      const { reason } = req.body || {};
      const actingAdmin = (req as any).user;

      // 1. Fetch current worker profile
      const { data: worker, error: fetchErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', workerId)
        .is('deleted_at', null)
        .maybeSingle();

      if (fetchErr || !worker) {
        return res.status(404).json({ success: false, error: 'Worker profile not found' });
      }

      // 2. Ownership verification: cross-organization delete check
      if (worker.organization_id !== orgId) {
        return res.status(403).json({
          success: false,
          error: 'Cross-organization deletion rejected: Worker does not belong to specified organization.'
        });
      }

      // 3. Find linked sticker
      const { data: linkedSticker } = await supabase
        .from('stickers')
        .select('id, pin, status, organization_id')
        .eq('profile_id', workerId)
        .maybeSingle();

      // 4. Safely handle assigned sticker (unlink rather than corrupting physical hardware)
      if (linkedSticker) {
        const { error: stickerUpdateErr } = await supabase.from('stickers').update({
          profile_id: null,
          status: 'unclaimed'
        }).eq('id', linkedSticker.id);
        if (stickerUpdateErr) throw stickerUpdateErr;
      }

      // 5. Soft delete the worker profile
      const nowIso = new Date().toISOString();
      const { error: profileDeleteErr } = await supabase
        .from('profiles')
        .update({
          deleted_at: nowIso,
          is_active: false
        })
        .eq('id', workerId);

      if (profileDeleteErr) throw profileDeleteErr;

      // 6. If user account was an internal org placeholder, soft delete/deactivate it without touching real consumers
      if (worker.user_id) {
        const { data: userRec } = await supabase.from('users').select('id, is_org_placeholder').eq('id', worker.user_id).maybeSingle();
        if (userRec && userRec.is_org_placeholder === true) {
          await supabase.from('users').update({ is_org_placeholder: true }).eq('id', worker.user_id);
        }
      }

      // 7. Audit log
      await logMasterAudit(supabase, {
        actorUserId: actingAdmin.id,
        actorEmail: actingAdmin.email,
        action: 'master_admin_delete_org_worker',
        targetEntity: 'organization',
        targetId: workerId,
        previousValues: {
          full_name: worker.full_name,
          organization_id: orgId,
          sticker_pin: linkedSticker?.pin || null
        },
        newValues: {
          deleted_at: nowIso,
          is_active: false,
          unassigned_sticker: linkedSticker ? { id: linkedSticker.id, pin: linkedSticker.pin } : null
        },
        reason: String(reason || 'Master Admin removed worker from organization roster')
      });

      return res.json({
        success: true,
        message: 'Pekerja berjaya dikeluarkan daripada organisasi / Worker successfully removed from organization'
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // --------------------------------------------------------------------------
  // E. SYSTEM MANAGEMENT & AUDIT LOGS
  // --------------------------------------------------------------------------

  // Safe system health & operational status
  master.get('/system/health', async (req, res) => {
    const supabase = getSupabaseServer();
    let dbStatus = false;
    let dbLatencyMs = 0;

    if (supabase) {
      const start = Date.now();
      try {
        const { error } = await supabase.from('users').select('id').limit(1);
        dbLatencyMs = Date.now() - start;
        dbStatus = !error;
      } catch {
        dbStatus = false;
      }
    }

    const masterEmail = (process.env.JAGA_MASTER_ADMIN_EMAIL || '').trim();
    const maskedEmail = masterEmail
      ? masterEmail.slice(0, 3) + '***@' + masterEmail.split('@')[1]
      : 'not_configured';

    return res.json({
      success: true,
      health: {
        status: dbStatus ? 'healthy' : 'degraded',
        timestamp: new Date().toISOString(),
        nodeVersion: process.version,
        uptimeSeconds: Math.floor(process.uptime()),
        memoryUsageMb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
        database: {
          connected: dbStatus,
          latencyMs: dbLatencyMs
        },
        services: {
          resendEmailConfigured: false,
          resendEmailEnabled: false,
          smsGatewayConfigured: !!(process.env.SMS_API_KEY && process.env.SMS_API_ENDPOINT),
          smsGatewayEnabled: false,
          chipMode: process.env.CHIP_MODE || 'test',
          chipSignatureVerification: process.env.CHIP_WEBHOOK_VERIFY_SIGNATURE === 'true'
        },
        masterAdmin: {
          configured: !!(process.env.JAGA_MASTER_ADMIN_EMAIL && process.env.JAGA_MASTER_ADMIN_USER_ID),
          designatedEmailMasked: maskedEmail
        }
      }
    });
  });

  // Paginated query for administrative audit log
  master.get('/system/audit-logs', async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const actionFilter = typeof req.query.action === 'string' ? req.query.action.trim() : '';
      const entityFilter = typeof req.query.entity === 'string' ? req.query.entity.trim() : '';
      const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || 50), 10)));
      const offset = Math.max(0, parseInt(String(req.query.offset || 0), 10));

      let query = supabase
        .from('admin_audit_log')
        .select('*', { count: 'exact' });

      if (actionFilter) {
        query = query.ilike('action', `%${actionFilter}%`);
      }

      if (entityFilter) {
        query = query.eq('details->>target_entity', entityFilter);
      }

      const { data: logs, count, error } = await query
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) throw error;

      return res.json({
        success: true,
        logs: logs || [],
        total: count || (logs || []).length,
        limit,
        offset
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // List all administrators
  master.get('/system/admins', async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ error: 'Database service unavailable' });

    try {
      const masterUserId = (process.env.JAGA_MASTER_ADMIN_USER_ID || '').trim();
      const { data: admins, error } = await supabase
        .from('users')
        .select('id, full_name, email, phone, created_at, pdpa_consent_at')
        .eq('is_admin', true)
        .order('created_at', { ascending: true });

      if (error) throw error;

      const formatted = (admins || []).map((a: any) => ({
        id: a.id,
        fullName: a.full_name,
        email: a.email,
        phone: a.phone,
        isMasterAdmin: a.id === masterUserId,
        createdAt: a.created_at
      }));

      return res.json({ success: true, admins: formatted });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  });

  // Mount the master router onto the main api router
  api.use('/admin/master', master);
}
