import type { Router, RequestHandler, Request } from 'express';
import crypto from 'crypto';
import { clientAddress, boundedWindowLimiter } from './requestSafety.js';
import {
  ALLOWED_EVIDENCE_MIME_TYPES,
  CORRECTIVE_ACTION_PRIORITIES,
  MAX_EVIDENCE_FILE_BYTES,
  ORG_MEMBER_ROLES,
  ORG_PLAN_TIERS,
  ROOT_CAUSE_CATEGORIES,
  SAFETY_REPORT_CATEGORIES,
  SAFETY_REPORT_SEVERITIES,
  buildPdpaSafeWorkerSummary,
  canCloseSafetyReport,
  canCreateOrVerifyActions,
  canDeleteMonthlyReport,
  canExecuteCorrectiveActions,
  canGenerateMonthlyReport,
  canManageOrgMembers,
  canManageSites,
  canManageWorkforce,
  canReviewSafetyReports,
  canSubmitSafetyReports,
  canViewSafetyIntelligence,
  hasAllSiteAccess,
  isActionOpen,
  isActionOverdue,
  isPendingReportStatus,
  isVerifiedReportStatus,
  type CorrectiveActionPriority,
  type OrgMemberRole,
  type OrgPlanTier,
  type PdpaSafeWorkerSummary,
  type RootCauseCategory,
  type SafetyReportCategory,
  type SafetyReportSeverity,
  type SafetyReportStatus,
} from '../shared/workforceSafety.js';
import {
  buildMonthlySafetyReportSnapshot,
  buildSafetyIntelligenceSummary,
  isValidReportMonth,
  type MonthlySafetyReportSnapshot,
} from '../shared/workforceIntelligence.js';

interface OrgAccessContext {
  organization: any;
  user: any;
  role: OrgMemberRole;
  accessMode: 'org_member' | 'platform_admin';
  hasAllSites: boolean;
  allowedSiteIds: string[];
  memberId: string | null;
}

const checkSiteReportMetaRateLimit = boundedWindowLimiter(30, 60_000);
const checkSiteReportSubmitRateLimit = boundedWindowLimiter(15, 60_000);

function generateAccessCode(length = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars.charAt(crypto.randomInt(0, chars.length));
  }
  return out;
}

function generateSiteCode(siteName: string): string {
  const prefix = siteName
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 6) || 'SITE';
  return `${prefix}-${generateAccessCode(4)}`;
}

function sanitizeFileName(name: string): string {
  const cleaned = String(name || 'evidence')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
  return cleaned || 'evidence';
}

function extFromMime(mime: string): string {
  if (mime === 'image/jpeg') return 'jpg';
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  if (mime === 'application/pdf') return 'pdf';
  return 'bin';
}

function timingSafeCodeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(String(a || '').trim().toUpperCase(), 'utf8');
  const bufB = Buffer.from(String(b || '').trim().toUpperCase(), 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function assertSiteAllowed(access: OrgAccessContext, siteId: string | null | undefined): boolean {
  if (!siteId) return access.hasAllSites;
  if (access.hasAllSites) return true;
  return access.allowedSiteIds.includes(siteId);
}

function isSafetyProOrg(org: any): boolean {
  return org?.plan_tier === 'workforce_safety_pro';
}

async function resolveOrgAccess(
  supabase: any,
  dbUser: any,
  orgId: string
): Promise<{ ok: boolean; access?: OrgAccessContext; status?: number; error?: string }> {
  if (!orgId) {
    return { ok: false, status: 400, error: 'Missing organization ID' };
  }

  const { data: organization, error: orgErr } = await supabase
    .from('organizations')
    .select('id, name, registration_number, category, contact_person, contact_email, contact_phone, billing_rate_per_worker, sticker_unit_price, status, plan_tier, created_at')
    .eq('id', orgId)
    .maybeSingle();

  if (orgErr) {
    return { ok: false, status: 500, error: 'Failed to verify organization / Gagal mengesahkan organisasi' };
  }
  if (!organization) {
    return { ok: false, status: 404, error: 'Organization not found / Organisasi tidak ditemui' };
  }

  if (dbUser?.is_admin === true) {
    return {
      ok: true,
      access: {
        organization,
        user: dbUser,
        role: 'company_owner',
        accessMode: 'platform_admin',
        hasAllSites: true,
        allowedSiteIds: [],
        memberId: null,
      },
    };
  }

  const { data: member, error: memErr } = await supabase
    .from('organization_members')
    .select('id, role, status')
    .eq('organization_id', orgId)
    .eq('user_id', dbUser.id)
    .eq('status', 'active')
    .maybeSingle();

  if (memErr) {
    return { ok: false, status: 500, error: 'Failed to verify organization membership' };
  }
  if (!member) {
    return {
      ok: false,
      status: 403,
      error: 'Akses ditolak: Anda bukan ahli aktif organisasi ini / Access denied: You are not an active member of this organization',
    };
  }

  const role = member.role as OrgMemberRole;
  const allSites = hasAllSiteAccess(role);
  let allowedSiteIds: string[] = [];

  if (!allSites) {
    const { data: siteRows, error: siteLinkErr } = await supabase
      .from('organization_member_sites')
      .select('site_id')
      .eq('organization_id', orgId)
      .eq('member_id', member.id);

    if (siteLinkErr) {
      return { ok: false, status: 500, error: 'Failed to resolve assigned site permissions' };
    }
    allowedSiteIds = (siteRows || []).map((r: any) => r.site_id).filter(Boolean);
  }

  return {
    ok: true,
    access: {
      organization,
      user: dbUser,
      role,
      accessMode: 'org_member',
      hasAllSites: allSites,
    allowedSiteIds,
      memberId: member.id,
    },
  };
}

async function requireOrgContext(supabase: any, req: Request, res: any): Promise<OrgAccessContext | null> {
  const resolved = await resolveOrgAccess(supabase, (req as any).user, req.params.orgId);
  if (!resolved.ok || !resolved.access) {
    res.status(resolved.status || 403).json({ success: false, error: resolved.error || 'Access denied' });
    return null;
  }
  return resolved.access;
}

async function fetchOrgOperationalDataset(
  supabase: any,
  orgId: string,
  allowedSiteIds: string[],
  hasAllSites: boolean,
  siteIdFilter?: string | null
): Promise<{
  sites: any[];
  workers: PdpaSafeWorkerSummary[];
  reports: any[];
  actions: any[];
}> {
  if (!hasAllSites && allowedSiteIds.length === 0) {
    return { sites: [], workers: [], reports: [], actions: [] };
  }

  let sitesQuery = supabase
    .from('organization_sites')
    .select('id, name, site_code, status')
    .eq('organization_id', orgId)
    .order('name', { ascending: true });

  if (!hasAllSites) {
    sitesQuery = sitesQuery.in('id', allowedSiteIds);
  }
  if (siteIdFilter) {
    sitesQuery = sitesQuery.eq('id', siteIdFilter);
  }

  const { data: sites, error: sitesErr } = await sitesQuery;
  if (sitesErr) throw sitesErr;
  const siteList = sites || [];
  const targetSiteIds = siteList.map((s: any) => s.id);

  let profilesQuery = supabase
    .from('profiles')
    .select('id, organization_id, full_name, profile_label, employee_code, job_title, current_site_id, site_location, employment_status, blood_type, consent_recorded_at, created_at')
    .eq('organization_id', orgId)
    .is('deleted_at', null);

  if (siteIdFilter) {
    profilesQuery = profilesQuery.eq('current_site_id', siteIdFilter);
  } else if (!hasAllSites) {
    profilesQuery = profilesQuery.in('current_site_id', targetSiteIds);
  }

  const { data: profiles, error: profErr } = await profilesQuery;
  if (profErr) throw profErr;
  const profileList = profiles || [];
  const profileIds = profileList.map((p: any) => p.id);

  const contactProfileIds = new Set<string>();
  const stickerMap = new Map<string, { id: string; pin: string; status: string; activated_at?: string | null }>();

  if (profileIds.length > 0) {
    const [{ data: contacts }, { data: stickers }] = await Promise.all([
      supabase.from('emergency_contacts').select('profile_id').in('profile_id', profileIds),
      supabase.from('stickers').select('id, profile_id, pin, status, activated_at').in('profile_id', profileIds),
    ]);
    (contacts || []).forEach((c: any) => c.profile_id && contactProfileIds.add(c.profile_id));
    (stickers || []).forEach((s: any) => {
      if (!s.profile_id) return;
      const existing = stickerMap.get(s.profile_id);
      if (!existing || s.status === 'activated') {
        stickerMap.set(s.profile_id, {
          id: s.id,
          pin: s.pin,
          status: s.status,
          activated_at: s.activated_at || null,
        });
      }
    });
  }

  const workers: PdpaSafeWorkerSummary[] = profileList.map((p: any) =>
    buildPdpaSafeWorkerSummary(p, contactProfileIds.has(p.id), stickerMap.get(p.id) || null)
  );

  let reports: any[] = [];
  if (hasAllSites || targetSiteIds.length > 0) {
    let reportsQuery = supabase
      .from('safety_reports')
      .select('id, reference_code, site_id, category, reported_severity, status, occurred_at, created_at, reviewed_at, closed_at, root_cause_category')
      .eq('organization_id', orgId);

    if (siteIdFilter) {
      reportsQuery = reportsQuery.eq('site_id', siteIdFilter);
    } else if (!hasAllSites) {
      reportsQuery = reportsQuery.in('site_id', targetSiteIds);
    }
    const { data: repRows, error: repErr } = await reportsQuery;
    if (repErr) throw repErr;
    reports = repRows || [];
  }

  let actions: any[] = [];
  if (hasAllSites || targetSiteIds.length > 0) {
    let actionsQuery = supabase
      .from('corrective_actions')
      .select('id, reference_code, report_id, site_id, title, priority, due_date, status, assigned_to_name, created_at, completed_at, verified_at')
      .eq('organization_id', orgId);

    if (siteIdFilter) {
      actionsQuery = actionsQuery.eq('site_id', siteIdFilter);
    } else if (!hasAllSites) {
      actionsQuery = actionsQuery.in('site_id', targetSiteIds);
    }
    const { data: actRows, error: actErr } = await actionsQuery;
    if (!actErr && Array.isArray(actRows)) {
      actions = actRows;
    }
  }

  return { sites: siteList, workers, reports, actions };
}

export function registerWorkforcePortalRoutes(
  api: Router,
  verifyUserServer: RequestHandler,
  verifyAdminServer: RequestHandler,
  getSupabaseServer: () => any
) {
  // ==========================================================================
  // 1. JAGA PLATFORM ADMIN PROVISIONING (TIER & COMPANY OWNERS / MEMBERS)
  // ==========================================================================

  api.patch('/admin/organizations/:id/plan-tier', verifyAdminServer, async (req, res) => {
    const orgId = req.params.id;
    const planTier = String(req.body?.plan_tier || '').trim() as OrgPlanTier;
    if (!ORG_PLAN_TIERS.includes(planTier)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid plan tier. Allowed: workforce_qr, workforce_safety_pro',
      });
    }

    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });

    try {
      const { data: org, error: updateErr } = await supabase
        .from('organizations')
        .update({ plan_tier: planTier })
        .eq('id', orgId)
        .select('id, name, plan_tier')
        .maybeSingle();

      if (updateErr) throw updateErr;
      if (!org) return res.status(404).json({ success: false, error: 'Organization not found' });

      const actingUser = (req as any).user;
      try {
        await supabase.from('admin_audit_log').insert([{
          admin_user_id: actingUser?.id || null,
          action: 'admin_update_org_plan_tier',
          details: {
            actor_email: actingUser?.email || 'admin',
            organization_id: orgId,
            organization_name: org.name,
            plan_tier: planTier,
          },
          created_at: new Date().toISOString(),
        }]);
      } catch {
        // Best-effort audit log
      }

      return res.json({ success: true, organization: org });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to update organization plan tier' });
    }
  });

  api.get('/admin/organizations/:id/members', verifyAdminServer, async (req, res) => {
    const orgId = req.params.id;
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });

    try {
      const { data: members, error } = await supabase
        .from('organization_members')
        .select('id, organization_id, user_id, role, status, invited_at, accepted_at, created_at, users:user_id (id, full_name, email, phone)')
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const memberIds = (members || []).map((m: any) => m.id);
      const siteLinkMap = new Map<string, string[]>();
      if (memberIds.length > 0) {
        const { data: links } = await supabase
          .from('organization_member_sites')
          .select('member_id, site_id')
          .eq('organization_id', orgId)
          .in('member_id', memberIds);

        (links || []).forEach((l: any) => {
          const list = siteLinkMap.get(l.member_id) || [];
          list.push(l.site_id);
          siteLinkMap.set(l.member_id, list);
        });
      }

      const enriched = (members || []).map((m: any) => ({
        ...m,
        site_ids: siteLinkMap.get(m.id) || [],
      }));

      return res.json({ success: true, members: enriched });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to load organization members' });
    }
  });

  api.post('/admin/organizations/:id/members', verifyAdminServer, async (req, res) => {
    const orgId = req.params.id;
    const email = String(req.body?.email || '').trim().toLowerCase();
    const role = String(req.body?.role || '').trim() as OrgMemberRole;
    const siteIds: string[] = Array.isArray(req.body?.siteIds) ? req.body.siteIds.filter(Boolean) : [];

    if (!email || !ORG_MEMBER_ROLES.includes(role)) {
      return res.status(400).json({
        success: false,
        error: 'Emel pengguna yang sah dan peranan adalah wajib / Valid user email and role are required',
      });
    }

    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });

    try {
      const { data: targetUser, error: userErr } = await supabase
        .from('users')
        .select('id, full_name, email, phone')
        .ilike('email', email)
        .maybeSingle();

      if (userErr) throw userErr;
      if (!targetUser) {
        return res.status(404).json({
          success: false,
          error: 'Tiada akaun JAGA ditemui untuk emel ini. Pengguna mesti mendaftar terlebih dahulu / No JAGA user account found for this email. Ask them to register first.',
        });
      }

      const actingUser = (req as any).user;
      const nowIso = new Date().toISOString();

      const { data: member, error: upsertErr } = await supabase
        .from('organization_members')
        .upsert(
          {
            organization_id: orgId,
            user_id: targetUser.id,
            role,
            status: 'active',
            invited_by: actingUser?.id || null,
            invited_at: nowIso,
            accepted_at: nowIso,
            updated_at: nowIso,
          },
          { onConflict: 'organization_id,user_id' }
        )
        .select('id, organization_id, user_id, role, status, created_at')
        .single();

      if (upsertErr || !member) throw upsertErr;

      await supabase
        .from('organization_member_sites')
        .delete()
        .eq('organization_id', orgId)
        .eq('member_id', member.id);

      if (role !== 'company_owner' && siteIds.length > 0) {
        const { data: validSites } = await supabase
          .from('organization_sites')
          .select('id')
          .eq('organization_id', orgId)
          .in('id', siteIds);

        const validIds = (validSites || []).map((s: any) => s.id);
        if (validIds.length > 0) {
          await supabase.from('organization_member_sites').insert(
            validIds.map((siteId: string) => ({
              organization_id: orgId,
              member_id: member.id,
              site_id: siteId,
            }))
          );
        }
      }

      return res.status(201).json({
        success: true,
        member: {
          ...member,
          users: targetUser,
          site_ids: siteIds,
        },
      });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to assign organization member' });
    }
  });

  api.delete('/admin/organizations/:id/members/:memberId', verifyAdminServer, async (req, res) => {
    const { id: orgId, memberId } = req.params;
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });

    try {
      const { error } = await supabase
        .from('organization_members')
        .update({ status: 'suspended', updated_at: new Date().toISOString() })
        .eq('id', memberId)
        .eq('organization_id', orgId);

      if (error) throw error;
      return res.json({ success: true });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to suspend organization member' });
    }
  });

  // ==========================================================================
  // 2. COMPANY PORTAL DISCOVERY & DASHBOARD
  // ==========================================================================

  api.get('/org/my-organizations', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const dbUser = (req as any).user;

    try {
      if (dbUser?.is_admin === true) {
        const { data: orgs, error } = await supabase
          .from('organizations')
          .select('id, name, category, plan_tier, status, registration_number, created_at')
          .order('created_at', { ascending: false });

        if (error) throw error;
        return res.json({
          success: true,
          organizations: (orgs || []).map((o: any) => ({
            ...o,
            member_role: 'company_owner' as OrgMemberRole,
            access_mode: 'platform_admin',
          })),
        });
      }

      const { data: memberships, error } = await supabase
        .from('organization_members')
        .select('role, status, organizations:organization_id (id, name, category, plan_tier, status, registration_number, created_at)')
        .eq('user_id', dbUser.id)
        .eq('status', 'active')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const organizations = (memberships || [])
        .filter((m: any) => m.organizations)
        .map((m: any) => ({
          ...m.organizations,
          member_role: m.role as OrgMemberRole,
          access_mode: 'org_member',
        }));

      return res.json({ success: true, organizations });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to resolve accessible organizations' });
    }
  });

  api.get('/org/:orgId/dashboard', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    try {
      let sitesQuery = supabase
        .from('organization_sites')
        .select('id, site_code, name, address, status, project_manager_name, start_date, expected_end_date, created_at')
        .eq('organization_id', access.organization.id)
        .order('created_at', { ascending: false });

      if (!access.hasAllSites) {
        if (access.allowedSiteIds.length === 0) {
          return res.json({
            success: true,
            organization: access.organization,
            role: access.role,
            accessMode: access.accessMode,
            hasAllSites: false,
            kpis: {
              totalWorkforce: 0,
              activeSites: 0,
              qrActivatedCount: 0,
              readinessPct: 0,
              pendingReportsCount: 0,
              verifiedReportsThisMonth: 0,
              openActionsCount: 0,
              overdueActionsCount: 0,
            },
            onboarding: {
              hasOrgDetails: true,
              hasSites: false,
              hasSafetyTeam: true,
              hasWorkers: false,
              hasActivatedQr: false,
            },
            sites: [],
          });
        }
        sitesQuery = sitesQuery.in('id', access.allowedSiteIds);
      }

      const { data: sites, error: sitesErr } = await sitesQuery;
      if (sitesErr) throw sitesErr;
      const siteList = sites || [];
      const visibleSiteIds = siteList.map((s: any) => s.id);

      let profilesQuery = supabase
        .from('profiles')
        .select('id, current_site_id, blood_type, consent_recorded_at, employment_status')
        .eq('organization_id', access.organization.id)
        .is('deleted_at', null);

      if (!access.hasAllSites) {
        profilesQuery = profilesQuery.in('current_site_id', visibleSiteIds);
      }
      const { data: profiles, error: profErr } = await profilesQuery;
      if (profErr) throw profErr;

      const profileList = profiles || [];
      const profileIds = profileList.map((p: any) => p.id);

      const contactProfileIds = new Set<string>();
      const activatedProfileIds = new Set<string>();

      if (profileIds.length > 0) {
        const [{ data: contacts }, { data: stickers }] = await Promise.all([
          supabase.from('emergency_contacts').select('profile_id').in('profile_id', profileIds),
          supabase.from('stickers').select('profile_id, status').in('profile_id', profileIds),
        ]);
        (contacts || []).forEach((c: any) => c.profile_id && contactProfileIds.add(c.profile_id));
        (stickers || []).forEach((s: any) => {
          if (s.profile_id && s.status === 'activated') activatedProfileIds.add(s.profile_id);
        });
      }

      let pendingReportsCount = 0;
      let verifiedReportsThisMonth = 0;
      let openActionsCount = 0;
      let overdueActionsCount = 0;
      const sitePendingMap = new Map<string, number>();
      const siteVerifiedMap = new Map<string, number>();
      const siteOpenActionMap = new Map<string, number>();
      const siteOverdueActionMap = new Map<string, number>();

      if (isSafetyProOrg(access.organization) && (access.hasAllSites || visibleSiteIds.length > 0)) {
        let reportsQuery = supabase
          .from('safety_reports')
          .select('id, site_id, status, created_at')
          .eq('organization_id', access.organization.id);
        if (!access.hasAllSites) {
          reportsQuery = reportsQuery.in('site_id', visibleSiteIds);
        }
        const { data: reports } = await reportsQuery;

        const now = new Date();
        const monthPrefix = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;

        (reports || []).forEach((r: any) => {
          if (isPendingReportStatus(r.status)) {
            pendingReportsCount += 1;
            sitePendingMap.set(r.site_id, (sitePendingMap.get(r.site_id) || 0) + 1);
          } else if (isVerifiedReportStatus(r.status) && String(r.created_at || '').startsWith(monthPrefix)) {
            verifiedReportsThisMonth += 1;
            siteVerifiedMap.set(r.site_id, (siteVerifiedMap.get(r.site_id) || 0) + 1);
          }
        });

        try {
          let actionsQuery = supabase
            .from('corrective_actions')
            .select('id, site_id, status, due_date')
            .eq('organization_id', access.organization.id);
          if (!access.hasAllSites) {
            actionsQuery = actionsQuery.in('site_id', visibleSiteIds);
          }
          const { data: actions, error: actErr } = await actionsQuery;
          if (!actErr && Array.isArray(actions)) {
            const todayIso = now.toISOString().slice(0, 10);
            actions.forEach((a: any) => {
              if (isActionOpen(a.status)) {
                openActionsCount += 1;
                siteOpenActionMap.set(a.site_id, (siteOpenActionMap.get(a.site_id) || 0) + 1);
              }
              if (isActionOverdue(a, todayIso)) {
                overdueActionsCount += 1;
                siteOverdueActionMap.set(a.site_id, (siteOverdueActionMap.get(a.site_id) || 0) + 1);
              }
            });
          }
        } catch {
          // Graceful fallback before Phase 3-4 migration is applied
        }
      }

      const { count: activeMembersCount } = await supabase
        .from('organization_members')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', access.organization.id)
        .eq('status', 'active');

      const totalWorkforce = profileList.length;
      const qrActivatedCount = profileList.filter((p: any) => activatedProfileIds.has(p.id)).length;
      const readyCount = profileList.filter(
        (p: any) => activatedProfileIds.has(p.id) && contactProfileIds.has(p.id) && !!p.consent_recorded_at
      ).length;
      const readinessPct = totalWorkforce > 0 ? Math.round((readyCount / totalWorkforce) * 100) : 0;

      const siteSummaries = siteList.map((site: any) => {
        const siteWorkers = profileList.filter((p: any) => p.current_site_id === site.id);
        const siteQrCount = siteWorkers.filter((p: any) => activatedProfileIds.has(p.id)).length;
        const siteReadyCount = siteWorkers.filter(
          (p: any) => activatedProfileIds.has(p.id) && contactProfileIds.has(p.id) && !!p.consent_recorded_at
        ).length;
        return {
          ...site,
          worker_count: siteWorkers.length,
          qr_activated_count: siteQrCount,
          readiness_pct: siteWorkers.length > 0 ? Math.round((siteReadyCount / siteWorkers.length) * 100) : 0,
          pending_reports_count: sitePendingMap.get(site.id) || 0,
          verified_reports_month_count: siteVerifiedMap.get(site.id) || 0,
          open_actions_count: siteOpenActionMap.get(site.id) || 0,
          overdue_actions_count: siteOverdueActionMap.get(site.id) || 0,
        };
      });

      return res.json({
        success: true,
        organization: access.organization,
        role: access.role,
        accessMode: access.accessMode,
        hasAllSites: access.hasAllSites,
        kpis: {
          totalWorkforce,
          activeSites: siteList.filter((s: any) => s.status === 'active').length,
          qrActivatedCount,
          readinessPct,
          pendingReportsCount,
          verifiedReportsThisMonth,
          openActionsCount,
          overdueActionsCount,
        },
        onboarding: {
          hasOrgDetails: !!access.organization.name,
          hasSites: siteList.length > 0,
          hasSafetyTeam: (activeMembersCount || 0) > 1,
          hasWorkers: totalWorkforce > 0,
          hasActivatedQr: qrActivatedCount > 0,
        },
        sites: siteSummaries,
      });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to load company dashboard' });
    }
  });

  // ==========================================================================
  // 3. ORGANIZATION TEAM & ROLE MANAGEMENT (PHASE 1)
  // ==========================================================================

  api.get('/org/:orgId/members', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!canManageOrgMembers(access.role)) {
      return res.status(403).json({ success: false, error: 'Only Company Owner or Safety Manager can view team access' });
    }

    try {
      const { data: members, error } = await supabase
        .from('organization_members')
        .select('id, organization_id, user_id, role, status, invited_at, accepted_at, created_at, users:user_id (id, full_name, email, phone)')
        .eq('organization_id', access.organization.id)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const memberIds = (members || []).map((m: any) => m.id);
      const siteLinkMap = new Map<string, string[]>();
      if (memberIds.length > 0) {
        const { data: links } = await supabase
          .from('organization_member_sites')
          .select('member_id, site_id')
          .eq('organization_id', access.organization.id)
          .in('member_id', memberIds);

        (links || []).forEach((l: any) => {
          const list = siteLinkMap.get(l.member_id) || [];
          list.push(l.site_id);
          siteLinkMap.set(l.member_id, list);
        });
      }

      return res.json({
        success: true,
        members: (members || []).map((m: any) => ({ ...m, site_ids: siteLinkMap.get(m.id) || [] })),
      });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to load team members' });
    }
  });

  api.post('/org/:orgId/members', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!canManageOrgMembers(access.role)) {
      return res.status(403).json({ success: false, error: 'Only Company Owner or Safety Manager can invite members' });
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const role = String(req.body?.role || '').trim() as OrgMemberRole;
    const siteIds: string[] = Array.isArray(req.body?.siteIds) ? req.body.siteIds.filter(Boolean) : [];

    if (!email || !ORG_MEMBER_ROLES.includes(role)) {
      return res.status(400).json({ success: false, error: 'Valid email and role are required' });
    }
    if (role === 'company_owner' && access.role !== 'company_owner') {
      return res.status(403).json({ success: false, error: 'Only a Company Owner can assign another Company Owner' });
    }

    try {
      const { data: targetUser, error: userErr } = await supabase
        .from('users')
        .select('id, full_name, email, phone')
        .ilike('email', email)
        .maybeSingle();

      if (userErr) throw userErr;
      if (!targetUser) {
        return res.status(404).json({
          success: false,
          error: 'Tiada akaun JAGA ditemui untuk emel ini. Pengguna mesti mendaftar di JAGA terlebih dahulu / No JAGA user account found for this email.',
        });
      }

      const nowIso = new Date().toISOString();
      const { data: member, error: upsertErr } = await supabase
        .from('organization_members')
        .upsert(
          {
            organization_id: access.organization.id,
            user_id: targetUser.id,
            role,
            status: 'active',
            invited_by: access.user.id,
            invited_at: nowIso,
            accepted_at: nowIso,
            updated_at: nowIso,
          },
          { onConflict: 'organization_id,user_id' }
        )
        .select('id, organization_id, user_id, role, status, created_at')
        .single();

      if (upsertErr || !member) throw upsertErr;

      await supabase
        .from('organization_member_sites')
        .delete()
        .eq('organization_id', access.organization.id)
        .eq('member_id', member.id);

      let persistedSites: string[] = [];
      if (role !== 'company_owner' && siteIds.length > 0) {
        const scopedRequestedIds = access.hasAllSites
          ? siteIds
          : siteIds.filter((sid) => access.allowedSiteIds.includes(sid));

        if (scopedRequestedIds.length > 0) {
          const { data: validSites } = await supabase
            .from('organization_sites')
            .select('id')
            .eq('organization_id', access.organization.id)
            .in('id', scopedRequestedIds);

          persistedSites = (validSites || []).map((s: any) => s.id);
          if (persistedSites.length > 0) {
            await supabase.from('organization_member_sites').insert(
              persistedSites.map((sid) => ({
                organization_id: access.organization.id,
                member_id: member.id,
                site_id: sid,
              }))
            );
          }
        }
      }

      return res.status(201).json({
        success: true,
        member: {
          ...member,
          users: targetUser,
          site_ids: persistedSites,
        },
      });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to save team member' });
    }
  });

  api.patch('/org/:orgId/members/:memberId', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!canManageOrgMembers(access.role)) {
      return res.status(403).json({ success: false, error: 'Only Company Owner or Safety Manager can update members' });
    }

    const { memberId } = req.params;
    const role = req.body?.role ? (String(req.body.role).trim() as OrgMemberRole) : undefined;
    const status = req.body?.status ? String(req.body.status).trim() : undefined;
    const siteIds = Array.isArray(req.body?.siteIds) ? (req.body.siteIds as string[]).filter(Boolean) : undefined;

    if (role && !ORG_MEMBER_ROLES.includes(role)) {
      return res.status(400).json({ success: false, error: 'Invalid role' });
    }
    if (status && !['active', 'suspended', 'invited'].includes(status)) {
      return res.status(400).json({ success: false, error: 'Invalid member status' });
    }

    try {
      const { data: existing, error: fetchErr } = await supabase
        .from('organization_members')
        .select('id, role, user_id')
        .eq('id', memberId)
        .eq('organization_id', access.organization.id)
        .maybeSingle();

      if (fetchErr || !existing) {
        return res.status(404).json({ success: false, error: 'Member not found' });
      }
      if ((existing.role === 'company_owner' || role === 'company_owner') && access.role !== 'company_owner') {
        return res.status(403).json({ success: false, error: 'Only a Company Owner can modify another Company Owner' });
      }

      const patchPayload: Record<string, any> = { updated_at: new Date().toISOString() };
      if (role) patchPayload.role = role;
      if (status) patchPayload.status = status;

      const { data: updated, error: updErr } = await supabase
        .from('organization_members')
        .update(patchPayload)
        .eq('id', memberId)
        .eq('organization_id', access.organization.id)
        .select('id, organization_id, user_id, role, status')
        .single();

      if (updErr) throw updErr;

      if (siteIds !== undefined) {
        await supabase
          .from('organization_member_sites')
          .delete()
          .eq('organization_id', access.organization.id)
          .eq('member_id', memberId);

        if ((updated.role as OrgMemberRole) !== 'company_owner' && siteIds.length > 0) {
          const { data: validSites } = await supabase
            .from('organization_sites')
            .select('id')
            .eq('organization_id', access.organization.id)
            .in('id', siteIds);

          const validIds = (validSites || []).map((s: any) => s.id);
          if (validIds.length > 0) {
            await supabase.from('organization_member_sites').insert(
              validIds.map((sid: string) => ({
                organization_id: access.organization.id,
                member_id: memberId,
                site_id: sid,
              }))
            );
          }
        }
      }

      return res.json({ success: true, member: updated });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to update member' });
    }
  });

  // ==========================================================================
  // 4. SITE MANAGEMENT & SITE DASHBOARD (PHASE 1)
  // ==========================================================================

  api.get('/org/:orgId/sites', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    try {
      let query = supabase
        .from('organization_sites')
        .select('*')
        .eq('organization_id', access.organization.id)
        .order('created_at', { ascending: false });

      if (!access.hasAllSites) {
        if (access.allowedSiteIds.length === 0) return res.json({ success: true, sites: [] });
        query = query.in('id', access.allowedSiteIds);
      }

      const { data: sites, error } = await query;
      if (error) throw error;
      return res.json({ success: true, sites: sites || [] });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to load sites' });
    }
  });

  api.post('/org/:orgId/sites', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!canManageSites(access.role)) {
      return res.status(403).json({ success: false, error: 'Only Company Owner or Safety Manager can create sites' });
    }

    const name = String(req.body?.name || '').trim();
    if (!name) {
      return res.status(400).json({ success: false, error: 'Nama tapak adalah wajib / Site name is required' });
    }

    const rawCode = String(req.body?.site_code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]+/g, '');
    const siteCode = rawCode || generateSiteCode(name);

    try {
      const { data: site, error } = await supabase
        .from('organization_sites')
        .insert([{
          organization_id: access.organization.id,
          site_code: siteCode,
          name,
          address: String(req.body?.address || '').trim() || null,
          description: String(req.body?.description || '').trim() || null,
          project_manager_name: String(req.body?.project_manager_name || '').trim() || null,
          project_manager_phone: String(req.body?.project_manager_phone || '').trim() || null,
          start_date: req.body?.start_date || null,
          expected_end_date: req.body?.expected_end_date || null,
          status: 'active',
          report_access_code: generateAccessCode(6),
        }])
        .select('*')
        .single();

      if (error || !site) {
        return res.status(400).json({ success: false, error: error?.message || 'Failed to create site (duplicate code?)' });
      }

      // If created by a scoped Safety Manager, also grant creator access to the newly created site
      if (!access.hasAllSites && access.memberId) {
        await supabase.from('organization_member_sites').insert([{
          organization_id: access.organization.id,
          member_id: access.memberId,
          site_id: site.id,
        }]);
      }

      return res.status(201).json({ success: true, site });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to create site' });
    }
  });

  api.patch('/org/:orgId/sites/:siteId', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!canManageSites(access.role)) {
      return res.status(403).json({ success: false, error: 'Only Company Owner or Safety Manager can update sites' });
    }

    const { siteId } = req.params;
    if (!assertSiteAllowed(access, siteId)) {
      return res.status(403).json({ success: false, error: 'Site access denied' });
    }

    const updates: Record<string, any> = { updated_at: new Date().toISOString() };
    if (req.body?.name !== undefined) {
      const cleanName = String(req.body.name || '').trim();
      if (!cleanName) return res.status(400).json({ success: false, error: 'Site name cannot be empty' });
      updates.name = cleanName;
    }
    if (req.body?.address !== undefined) updates.address = String(req.body.address || '').trim() || null;
    if (req.body?.description !== undefined) updates.description = String(req.body.description || '').trim() || null;
    if (req.body?.project_manager_name !== undefined) updates.project_manager_name = String(req.body.project_manager_name || '').trim() || null;
    if (req.body?.project_manager_phone !== undefined) updates.project_manager_phone = String(req.body.project_manager_phone || '').trim() || null;
    if (req.body?.start_date !== undefined) updates.start_date = req.body.start_date || null;
    if (req.body?.expected_end_date !== undefined) updates.expected_end_date = req.body.expected_end_date || null;
    if (req.body?.status !== undefined) {
      const status = String(req.body.status).trim();
      if (!['active', 'suspended', 'completed'].includes(status)) {
        return res.status(400).json({ success: false, error: 'Invalid site status' });
      }
      updates.status = status;
    }

    try {
      const { data: site, error } = await supabase
        .from('organization_sites')
        .update(updates)
        .eq('id', siteId)
        .eq('organization_id', access.organization.id)
        .select('*')
        .maybeSingle();

      if (error) throw error;
      if (!site) return res.status(404).json({ success: false, error: 'Site not found' });

      if (updates.name) {
        await supabase
          .from('profiles')
          .update({ site_location: updates.name })
          .eq('organization_id', access.organization.id)
          .eq('current_site_id', siteId);
      }

      return res.json({ success: true, site });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to update site' });
    }
  });

  api.post('/org/:orgId/sites/:siteId/rotate-code', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!canReviewSafetyReports(access.role)) {
      return res.status(403).json({ success: false, error: 'Unauthorized to rotate site reporting code' });
    }
    const { siteId } = req.params;
    if (!assertSiteAllowed(access, siteId)) {
      return res.status(403).json({ success: false, error: 'Site access denied' });
    }

    try {
      const newCode = generateAccessCode(6);
      const { data: site, error } = await supabase
        .from('organization_sites')
        .update({ report_access_code: newCode, updated_at: new Date().toISOString() })
        .eq('id', siteId)
        .eq('organization_id', access.organization.id)
        .select('*')
        .maybeSingle();

      if (error) throw error;
      if (!site) return res.status(404).json({ success: false, error: 'Site not found' });
      return res.json({ success: true, site });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to rotate site reporting code' });
    }
  });

  api.get('/org/:orgId/sites/:siteId/dashboard', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    const { siteId } = req.params;
    if (!assertSiteAllowed(access, siteId)) {
      return res.status(403).json({ success: false, error: 'Site access denied' });
    }

    try {
      const { data: site, error: siteErr } = await supabase
        .from('organization_sites')
        .select('*')
        .eq('id', siteId)
        .eq('organization_id', access.organization.id)
        .maybeSingle();

      if (siteErr) throw siteErr;
      if (!site) return res.status(404).json({ success: false, error: 'Site not found' });

      const { data: workers } = await supabase
        .from('profiles')
        .select('id, blood_type, consent_recorded_at')
        .eq('organization_id', access.organization.id)
        .eq('current_site_id', siteId)
        .is('deleted_at', null);

      const workerIds = (workers || []).map((w: any) => w.id);
      const contactSet = new Set<string>();
      const activeQrSet = new Set<string>();

      if (workerIds.length > 0) {
        const [{ data: contacts }, { data: stickers }] = await Promise.all([
          supabase.from('emergency_contacts').select('profile_id').in('profile_id', workerIds),
          supabase.from('stickers').select('profile_id, status').in('profile_id', workerIds),
        ]);
        (contacts || []).forEach((c: any) => c.profile_id && contactSet.add(c.profile_id));
        (stickers || []).forEach((s: any) => {
          if (s.profile_id && s.status === 'activated') activeQrSet.add(s.profile_id);
        });
      }

      const readyWorkers = (workers || []).filter(
        (w: any) => activeQrSet.has(w.id) && contactSet.has(w.id) && !!w.consent_recorded_at
      ).length;

      let recentReports: any[] = [];
      let reportsThisMonth = 0;
      let awaitingVerification = 0;
      let openActionsCount = 0;
      let overdueActionsCount = 0;

      if (isSafetyProOrg(access.organization)) {
        const { data: reports } = await supabase
          .from('safety_reports')
          .select('id, reference_code, category, reported_severity, verified_severity, status, occurred_at, submitted_by_name, created_at')
          .eq('organization_id', access.organization.id)
          .eq('site_id', siteId)
          .order('created_at', { ascending: false })
          .limit(20);

        const now = new Date();
        const monthPrefix = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
        recentReports = reports || [];
        reportsThisMonth = recentReports.filter((r: any) => String(r.created_at || '').startsWith(monthPrefix)).length;
        awaitingVerification = recentReports.filter((r: any) => isPendingReportStatus(r.status)).length;

        try {
          const { data: siteActions, error: actErr } = await supabase
            .from('corrective_actions')
            .select('id, status, due_date')
            .eq('organization_id', access.organization.id)
            .eq('site_id', siteId);
          if (!actErr && Array.isArray(siteActions)) {
            const todayIso = now.toISOString().slice(0, 10);
            openActionsCount = siteActions.filter((a: any) => isActionOpen(a.status)).length;
            overdueActionsCount = siteActions.filter((a: any) => isActionOverdue(a, todayIso)).length;
          }
        } catch {
          // Graceful fallback before Phase 3-4 migration
        }
      }

      return res.json({
        success: true,
        site,
        metrics: {
          totalWorkers: (workers || []).length,
          activeQrStickers: activeQrSet.size,
          readyWorkers,
          readinessPct: (workers || []).length > 0 ? Math.round((readyWorkers / (workers || []).length) * 100) : 0,
          reportsThisMonth,
          awaitingVerification,
          openActionsCount,
          overdueActionsCount,
        },
        recentReports: recentReports.slice(0, 8),
      });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to load site dashboard' });
    }
  });

  // ==========================================================================
  // 5. PDPA-SAFE WORKFORCE ROSTER, TRANSFERS & SAFE DEACTIVATION (PHASE 1)
  // ==========================================================================

  api.get('/org/:orgId/workers', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    const siteIdFilter = typeof req.query.siteId === 'string' && req.query.siteId ? req.query.siteId : '';
    if (siteIdFilter && !assertSiteAllowed(access, siteIdFilter)) {
      return res.status(403).json({ success: false, error: 'Requested site is outside your access scope' });
    }

    try {
      // STRICT PDPA PROJECTION: Only request non-medical columns plus blood_type/consent timestamp purely for boolean readiness flags
      let query = supabase
        .from('profiles')
        .select('id, organization_id, full_name, profile_label, employee_code, job_title, worker_phone, current_site_id, site_location, equipment_operated, vehicle_type, vehicle_plate, employment_status, blood_type, consent_recorded_at, created_at')
        .eq('organization_id', access.organization.id)
        .is('deleted_at', null)
        .order('created_at', { ascending: false });

      if (siteIdFilter) {
        query = query.eq('current_site_id', siteIdFilter);
      } else if (!access.hasAllSites) {
        if (access.allowedSiteIds.length === 0) return res.json({ success: true, workers: [] });
        query = query.in('current_site_id', access.allowedSiteIds);
      }

      const { data: profiles, error: profErr } = await query;
      if (profErr) throw profErr;

      const list = profiles || [];
      const ids = list.map((p: any) => p.id);

      const contactExistsSet = new Set<string>();
      const stickerMap = new Map<string, any>();

      if (ids.length > 0) {
        const [{ data: contacts }, { data: stickers }] = await Promise.all([
          supabase.from('emergency_contacts').select('profile_id').in('profile_id', ids),
          supabase.from('stickers').select('id, pin, status, activated_at, profile_id').in('profile_id', ids),
        ]);
        (contacts || []).forEach((c: any) => c.profile_id && contactExistsSet.add(c.profile_id));
        (stickers || []).forEach((s: any) => {
          if (s.profile_id && !stickerMap.has(s.profile_id)) {
            stickerMap.set(s.profile_id, {
              id: s.id,
              pin: s.pin,
              status: s.status,
              activated_at: s.activated_at,
            });
          }
        });
      }

      const workers = list.map((p: any) =>
        buildPdpaSafeWorkerSummary(p, contactExistsSet.has(p.id), stickerMap.get(p.id) || null)
      );

      return res.json({ success: true, workers });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to load company workforce' });
    }
  });

  api.get('/org/:orgId/workers/:workerId/history', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    try {
      const { data: worker, error: workerErr } = await supabase
        .from('profiles')
        .select('id, organization_id, full_name, current_site_id')
        .eq('id', req.params.workerId)
        .eq('organization_id', access.organization.id)
        .maybeSingle();

      if (workerErr) throw workerErr;
      if (!worker) return res.status(404).json({ success: false, error: 'Worker not found' });
      if (!assertSiteAllowed(access, worker.current_site_id)) {
        return res.status(403).json({ success: false, error: 'Worker belongs to a site outside your access scope' });
      }

      const { data: assignments, error: histErr } = await supabase
        .from('worker_site_assignments')
        .select('id, site_id, job_title, assigned_at, unassigned_at, is_current, move_reason, organization_sites:site_id (id, name, site_code)')
        .eq('organization_id', access.organization.id)
        .eq('profile_id', worker.id)
        .order('assigned_at', { ascending: false });

      if (histErr) throw histErr;

      return res.json({
        success: true,
        worker: { id: worker.id, full_name: worker.full_name },
        assignments: assignments || [],
      });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to load worker assignment history' });
    }
  });

  api.post('/org/:orgId/workers/:workerId/transfer-site', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!canManageWorkforce(access.role)) {
      return res.status(403).json({ success: false, error: 'Unauthorized to transfer worker site assignments' });
    }

    const newSiteId = String(req.body?.siteId || '').trim();
    const jobTitle = typeof req.body?.jobTitle === 'string' ? req.body.jobTitle.trim() : null;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : null;

    if (!newSiteId) {
      return res.status(400).json({ success: false, error: 'Target site ID is required' });
    }
    if (!assertSiteAllowed(access, newSiteId)) {
      return res.status(403).json({ success: false, error: 'Target site is outside your access scope' });
    }

    try {
      const { data: worker, error: wErr } = await supabase
        .from('profiles')
        .select('id, organization_id, current_site_id')
        .eq('id', req.params.workerId)
        .is('deleted_at', null)
        .maybeSingle();

      if (wErr) throw wErr;
      if (!worker) return res.status(404).json({ success: false, error: 'Worker not found' });
      if (worker.organization_id !== access.organization.id) {
        return res.status(403).json({ success: false, error: 'Cross-organization transfer rejected' });
      }
      if (worker.current_site_id && !assertSiteAllowed(access, worker.current_site_id)) {
        return res.status(403).json({ success: false, error: 'Current worker site is outside your access scope' });
      }

      const { data: result, error: rpcErr } = await supabase.rpc('org_transfer_worker_site', {
        p_organization_id: access.organization.id,
        p_profile_id: worker.id,
        p_new_site_id: newSiteId,
        p_job_title: jobTitle || null,
        p_actor_user_id: access.user.id,
        p_reason: reason || null,
      });

      if (rpcErr || !result) {
        return res.status(400).json({ success: false, error: rpcErr?.message || 'Site transfer failed' });
      }

      return res.json({ success: true, transfer: result });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to transfer worker site' });
    }
  });

  api.post('/org/:orgId/workers/:workerId/deactivate', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (access.role !== 'company_owner' && access.role !== 'safety_manager' && access.role !== 'site_safety_officer') {
      return res.status(403).json({ success: false, error: 'Only Owner, Safety Manager, or Safety Officer can suspend/deactivate workers' });
    }

    const status = String(req.body?.status || 'deactivated').trim();
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : null;
    if (status !== 'suspended' && status !== 'deactivated') {
      return res.status(400).json({ success: false, error: 'Invalid deactivation status' });
    }

    try {
      const { data: worker, error: wErr } = await supabase
        .from('profiles')
        .select('id, organization_id, current_site_id')
        .eq('id', req.params.workerId)
        .is('deleted_at', null)
        .maybeSingle();

      if (wErr) throw wErr;
      if (!worker) return res.status(404).json({ success: false, error: 'Worker not found' });
      if (worker.organization_id !== access.organization.id) {
        return res.status(403).json({ success: false, error: 'Cross-organization deactivation rejected' });
      }
      if (worker.current_site_id && !assertSiteAllowed(access, worker.current_site_id)) {
        return res.status(403).json({ success: false, error: 'Worker belongs to a site outside your scope' });
      }

      const { data: result, error: rpcErr } = await supabase.rpc('org_deactivate_worker', {
        p_organization_id: access.organization.id,
        p_profile_id: worker.id,
        p_actor_user_id: access.user.id,
        p_actor_email: String(access.user.email || 'org_member'),
        p_status: status,
        p_reason: reason || null,
      });

      if (rpcErr || !result) {
        return res.status(400).json({ success: false, error: rpcErr?.message || 'Worker status update failed' });
      }

      return res.json({ success: true, result });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to update worker status' });
    }
  });

  // ==========================================================================
  // 6. PHASE 2 + OFFICER REVIEW — SAFETY REPORTS (SAFETY PRO TIER)
  // ==========================================================================

  api.get('/org/:orgId/reports', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!isSafetyProOrg(access.organization)) {
      return res.status(403).json({
        success: false,
        code: 'SAFETY_PRO_REQUIRED',
        error: 'Modul Laporan Keselamatan memerlukan pelan Workforce Safety Pro / Safety reporting requires the Workforce Safety Pro plan tier',
      });
    }

    const siteIdFilter = typeof req.query.siteId === 'string' && req.query.siteId ? req.query.siteId : '';
    const statusFilter = typeof req.query.status === 'string' && req.query.status ? req.query.status : '';
    const categoryFilter = typeof req.query.category === 'string' && req.query.category ? req.query.category : '';

    if (siteIdFilter && !assertSiteAllowed(access, siteIdFilter)) {
      return res.status(403).json({ success: false, error: 'Requested site is outside your access scope' });
    }

    try {
      let query = supabase
        .from('safety_reports')
        .select('*, organization_sites:site_id (id, name, site_code), involved_profile:involved_profile_id (id, full_name, employee_code)')
        .eq('organization_id', access.organization.id)
        .order('created_at', { ascending: false })
        .limit(150);

      if (siteIdFilter) {
        query = query.eq('site_id', siteIdFilter);
      } else if (!access.hasAllSites) {
        if (access.allowedSiteIds.length === 0) {
          return res.json({
            success: true,
            reports: [],
            summary: { submitted: 0, under_review: 0, more_info_required: 0, verified: 0, rejected: 0 },
          });
        }
        query = query.in('site_id', access.allowedSiteIds);
      }

      if (statusFilter) query = query.eq('status', statusFilter);
      if (categoryFilter) query = query.eq('category', categoryFilter);

      const { data: reports, error } = await query;
      if (error) throw error;

      const list = reports || [];
      const summary = {
        submitted: list.filter((r: any) => r.status === 'submitted').length,
        under_review: list.filter((r: any) => r.status === 'under_review').length,
        more_info_required: list.filter((r: any) => r.status === 'more_info_required').length,
        verified: list.filter((r: any) => isVerifiedReportStatus(r.status)).length,
        rejected: list.filter((r: any) => r.status === 'rejected').length,
      };

      return res.json({ success: true, reports: list, summary });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to load safety reports' });
    }
  });

  api.post('/org/:orgId/sites/:siteId/reports', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!isSafetyProOrg(access.organization)) {
      return res.status(403).json({ success: false, code: 'SAFETY_PRO_REQUIRED', error: 'Workforce Safety Pro plan required' });
    }
    if (!canSubmitSafetyReports(access.role)) {
      return res.status(403).json({ success: false, error: 'Unauthorized to submit reports' });
    }

    const { siteId } = req.params;
    if (!assertSiteAllowed(access, siteId)) {
      return res.status(403).json({ success: false, error: 'Site access denied' });
    }

    const category = String(req.body?.category || '').trim() as SafetyReportCategory;
    const reportedSeverity = String(req.body?.reported_severity || 'medium').trim() as SafetyReportSeverity;
    const description = String(req.body?.description || '').trim();
    const occurredAt = req.body?.occurred_at ? new Date(req.body.occurred_at).toISOString() : new Date().toISOString();
    const immediateAction = String(req.body?.immediate_action || '').trim() || null;
    const equipmentRef = String(req.body?.equipment_ref || '').trim() || null;
    const involvedProfileId = req.body?.involved_profile_id ? String(req.body.involved_profile_id).trim() : null;

    if (!SAFETY_REPORT_CATEGORIES.includes(category)) {
      return res.status(400).json({ success: false, error: 'Kategori laporan tidak sah / Invalid report category' });
    }
    if (!SAFETY_REPORT_SEVERITIES.includes(reportedSeverity)) {
      return res.status(400).json({ success: false, error: 'Tahap keterukan tidak sah / Invalid severity level' });
    }
    if (description.length < 5) {
      return res.status(400).json({ success: false, error: 'Sila masukkan penerangan kejadian / Please enter a clear incident or hazard description' });
    }

    try {
      const { data: site } = await supabase
        .from('organization_sites')
        .select('id, status')
        .eq('id', siteId)
        .eq('organization_id', access.organization.id)
        .maybeSingle();

      if (!site) return res.status(404).json({ success: false, error: 'Site not found' });

      if (involvedProfileId) {
        const { data: prof } = await supabase
          .from('profiles')
          .select('id')
          .eq('id', involvedProfileId)
          .eq('organization_id', access.organization.id)
          .is('deleted_at', null)
          .maybeSingle();
        if (!prof) {
          return res.status(400).json({ success: false, error: 'Referenced worker does not belong to this organization' });
        }
      }

      const { data: report, error: insertErr } = await supabase
        .from('safety_reports')
        .insert([{
          organization_id: access.organization.id,
          site_id: siteId,
          category,
          occurred_at: occurredAt,
          description,
          reported_severity: reportedSeverity,
          immediate_action: immediateAction,
          involved_profile_id: involvedProfileId,
          equipment_ref: equipmentRef,
          submitted_by_user_id: access.user.id,
          submitted_by_name: access.user.full_name || access.user.email || 'Team Member',
          submitted_by_phone: access.user.phone || null,
          submitted_by_role: access.role,
          status: 'submitted',
        }])
        .select('*')
        .single();

      if (insertErr || !report) throw insertErr;

      await supabase.from('safety_report_events').insert([{
        organization_id: access.organization.id,
        report_id: report.id,
        actor_user_id: access.user.id,
        actor_name: access.user.full_name || access.user.email || 'Team Member',
        actor_role: access.role,
        from_status: null,
        to_status: 'submitted',
        comment: 'Initial report submitted via Company Portal',
      }]);

      return res.status(201).json({ success: true, report });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to submit safety report' });
    }
  });

  api.get('/org/:orgId/reports/:reportId', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!isSafetyProOrg(access.organization)) {
      return res.status(403).json({ success: false, code: 'SAFETY_PRO_REQUIRED', error: 'Workforce Safety Pro plan required' });
    }

    try {
      const { data: report, error } = await supabase
        .from('safety_reports')
        .select('*, organization_sites:site_id (id, name, site_code), involved_profile:involved_profile_id (id, full_name, employee_code)')
        .eq('id', req.params.reportId)
        .eq('organization_id', access.organization.id)
        .maybeSingle();

      if (error) throw error;
      if (!report) return res.status(404).json({ success: false, error: 'Safety report not found' });
      if (!assertSiteAllowed(access, report.site_id)) {
        return res.status(403).json({ success: false, error: 'Report site is outside your access scope' });
      }

      const [{ data: attachments }, { data: events }] = await Promise.all([
        supabase
          .from('safety_report_attachments')
          .select('*')
          .eq('report_id', report.id)
          .eq('organization_id', access.organization.id)
          .order('created_at', { ascending: true }),
        supabase
          .from('safety_report_events')
          .select('*')
          .eq('report_id', report.id)
          .eq('organization_id', access.organization.id)
          .order('created_at', { ascending: false }),
      ]);

      const signedAttachments = await Promise.all(
        (attachments || []).map(async (att: any) => {
          const { data: signed } = await supabase.storage
            .from(att.storage_bucket || 'b2b-safety-evidence')
            .createSignedUrl(att.storage_path, 300);
          return {
            ...att,
            signed_url: signed?.signedUrl || null,
          };
        })
      );

      let linkedActions: any[] = [];
      try {
        const { data: actionRows, error: actErr } = await supabase
          .from('corrective_actions')
          .select('id, reference_code, title, priority, assigned_to_name, due_date, status, rejection_reason, rejection_count, created_at')
          .eq('report_id', report.id)
          .eq('organization_id', access.organization.id)
          .order('created_at', { ascending: false });
        if (!actErr && Array.isArray(actionRows)) {
          const todayIso = new Date().toISOString().slice(0, 10);
          linkedActions = actionRows.map((a: any) => ({ ...a, is_overdue: isActionOverdue(a, todayIso) }));
        }
      } catch {
        // Graceful fallback before Phase 3-4 migration
      }

      return res.json({
        success: true,
        report,
        attachments: signedAttachments,
        events: events || [],
        actions: linkedActions,
      });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to load report details' });
    }
  });

  api.post('/org/:orgId/reports/:reportId/attachments/upload-url', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!isSafetyProOrg(access.organization)) {
      return res.status(403).json({ success: false, code: 'SAFETY_PRO_REQUIRED', error: 'Workforce Safety Pro plan required' });
    }

    const mimeType = String(req.body?.mimeType || '').trim().toLowerCase();
    const fileSizeBytes = Number(req.body?.fileSizeBytes || 0);
    const fileName = sanitizeFileName(req.body?.fileName || 'evidence');

    if (!ALLOWED_EVIDENCE_MIME_TYPES.includes(mimeType as any)) {
      return res.status(400).json({ success: false, error: 'Hanya fail JPEG, PNG, WebP atau PDF dibenarkan / Only JPEG, PNG, WebP, or PDF files are allowed' });
    }
    if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0 || fileSizeBytes > MAX_EVIDENCE_FILE_BYTES) {
      return res.status(400).json({ success: false, error: 'Saiz fail mesti di bawah 10MB / File size must be under 10MB' });
    }

    try {
      const { data: report } = await supabase
        .from('safety_reports')
        .select('id, organization_id, site_id')
        .eq('id', req.params.reportId)
        .eq('organization_id', access.organization.id)
        .maybeSingle();

      if (!report) return res.status(404).json({ success: false, error: 'Report not found' });
      if (!assertSiteAllowed(access, report.site_id)) {
        return res.status(403).json({ success: false, error: 'Site access denied' });
      }

      const storagePath = `${access.organization.id}/${report.site_id}/reports/${report.id}/${crypto.randomUUID()}.${extFromMime(mimeType)}`;

      const { data: signed, error: signErr } = await supabase.storage
        .from('b2b-safety-evidence')
        .createSignedUploadUrl(storagePath);

      if (signErr || !signed) throw signErr;

      const { data: attachment, error: attErr } = await supabase
        .from('safety_report_attachments')
        .insert([{
          organization_id: access.organization.id,
          report_id: report.id,
          storage_bucket: 'b2b-safety-evidence',
          storage_path: storagePath,
          file_name: fileName,
          mime_type: mimeType,
          file_size_bytes: Math.round(fileSizeBytes),
          uploaded_by: access.user.id,
        }])
        .select('*')
        .single();

      if (attErr || !attachment) throw attErr;

      return res.status(201).json({
        success: true,
        attachment,
        uploadUrl: signed.signedUrl,
        token: signed.token,
        storagePath,
      });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to prepare evidence upload URL' });
    }
  });

  api.post('/org/:orgId/reports/:reportId/review', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!isSafetyProOrg(access.organization)) {
      return res.status(403).json({ success: false, code: 'SAFETY_PRO_REQUIRED', error: 'Workforce Safety Pro plan required' });
    }
    if (!canReviewSafetyReports(access.role)) {
      return res.status(403).json({
        success: false,
        error: 'Hanya Pegawai Keselamatan atau Pengurus Keselamatan boleh mengesahkan laporan / Only Safety Officers, Safety Managers, or Owners can review reports',
      });
    }

    const decision = String(req.body?.decision || '').trim() as SafetyReportStatus;
    const notes = String(req.body?.notes || '').trim();
    const verifiedSeverityRaw = req.body?.verified_severity ? String(req.body.verified_severity).trim() : null;

    if (!['under_review', 'more_info_required', 'verified', 'rejected'].includes(decision)) {
      return res.status(400).json({ success: false, error: 'Invalid review decision' });
    }
    if ((decision === 'rejected' || decision === 'more_info_required') && notes.length < 3) {
      return res.status(400).json({
        success: false,
        error: 'Sila nyatakan sebab keputusan semakan / Please enter review notes explaining this decision',
      });
    }
    if (verifiedSeverityRaw && !SAFETY_REPORT_SEVERITIES.includes(verifiedSeverityRaw as SafetyReportSeverity)) {
      return res.status(400).json({ success: false, error: 'Invalid verified severity' });
    }

    try {
      const { data: report, error: fetchErr } = await supabase
        .from('safety_reports')
        .select('*')
        .eq('id', req.params.reportId)
        .eq('organization_id', access.organization.id)
        .maybeSingle();

      if (fetchErr) throw fetchErr;
      if (!report) return res.status(404).json({ success: false, error: 'Report not found' });
      if (!assertSiteAllowed(access, report.site_id)) {
        return res.status(403).json({ success: false, error: 'Report site is outside your access scope' });
      }

      const nowIso = new Date().toISOString();
      const { data: updated, error: updErr } = await supabase
        .from('safety_reports')
        .update({
          status: decision,
          verified_severity: verifiedSeverityRaw || report.verified_severity || report.reported_severity,
          reviewed_by_user_id: access.user.id,
          reviewed_at: nowIso,
          review_decision_notes: notes || report.review_decision_notes,
          updated_at: nowIso,
        })
        .eq('id', report.id)
        .eq('organization_id', access.organization.id)
        .select('*')
        .single();

      if (updErr || !updated) throw updErr;

      await supabase.from('safety_report_events').insert([{
        organization_id: access.organization.id,
        report_id: report.id,
        actor_user_id: access.user.id,
        actor_name: access.user.full_name || access.user.email || 'Safety Officer',
        actor_role: access.role,
        from_status: report.status,
        to_status: decision,
        comment: notes || `Officer updated status to ${decision}`,
        metadata: verifiedSeverityRaw ? { verified_severity: verifiedSeverityRaw } : {},
      }]);

      return res.json({ success: true, report: updated });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to record report review' });
    }
  });

  // ==========================================================================
  // 6B. PHASE 3 — STRUCTURED INVESTIGATION & REPORT CLOSURE
  // ==========================================================================

  api.patch('/org/:orgId/reports/:reportId/investigation', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!isSafetyProOrg(access.organization)) {
      return res.status(403).json({ success: false, code: 'SAFETY_PRO_REQUIRED', error: 'Workforce Safety Pro plan required' });
    }
    if (!canReviewSafetyReports(access.role)) {
      return res.status(403).json({ success: false, error: 'Only Safety Officers, Safety Managers, or Owners can update investigations' });
    }

    const rootCauseCategory = req.body?.root_cause_category ? String(req.body.root_cause_category).trim() : null;
    const rootCauseSummary = String(req.body?.root_cause_summary || '').trim();
    const investigationNotes = String(req.body?.investigation_notes || '').trim();

    if (rootCauseCategory && !ROOT_CAUSE_CATEGORIES.includes(rootCauseCategory as RootCauseCategory)) {
      return res.status(400).json({ success: false, error: 'Invalid root cause category' });
    }
    if (rootCauseSummary.length < 3 && investigationNotes.length < 3) {
      return res.status(400).json({ success: false, error: 'Sila masukkan ringkasan punca atau nota siasatan / Please provide a root cause summary or investigation notes' });
    }

    try {
      const { data: report, error: fetchErr } = await supabase
        .from('safety_reports')
        .select('*')
        .eq('id', req.params.reportId)
        .eq('organization_id', access.organization.id)
        .maybeSingle();

      if (fetchErr) throw fetchErr;
      if (!report) return res.status(404).json({ success: false, error: 'Safety report not found' });
      if (!assertSiteAllowed(access, report.site_id)) {
        return res.status(403).json({ success: false, error: 'Report site is outside your access scope' });
      }
      if (!isVerifiedReportStatus(report.status) || report.status === 'closed') {
        return res.status(400).json({
          success: false,
          error: 'Hanya laporan yang telah disahkan (belum ditutup) boleh disiasat / Only active verified reports can be investigated',
        });
      }

      const nowIso = new Date().toISOString();
      const nextStatus = report.status === 'verified' ? 'investigating' : report.status;
      const { data: updated, error: updErr } = await supabase
        .from('safety_reports')
        .update({
          root_cause_category: rootCauseCategory || report.root_cause_category,
          root_cause_summary: rootCauseSummary || report.root_cause_summary,
          investigation_notes: investigationNotes || report.investigation_notes,
          investigator_user_id: access.user.id,
          investigation_started_at: report.investigation_started_at || nowIso,
          status: nextStatus,
          updated_at: nowIso,
        })
        .eq('id', report.id)
        .eq('organization_id', access.organization.id)
        .select('*')
        .single();

      if (updErr || !updated) throw updErr;

      await supabase.from('safety_report_events').insert([{
        organization_id: access.organization.id,
        report_id: report.id,
        actor_user_id: access.user.id,
        actor_name: access.user.full_name || access.user.email || 'Safety Officer',
        actor_role: access.role,
        from_status: report.status,
        to_status: nextStatus,
        comment: `Investigation updated${rootCauseCategory ? ` (${rootCauseCategory})` : ''}: ${rootCauseSummary || investigationNotes}`.slice(0, 300),
      }]);

      return res.json({ success: true, report: updated });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to save investigation findings' });
    }
  });

  api.post('/org/:orgId/reports/:reportId/close', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!isSafetyProOrg(access.organization)) {
      return res.status(403).json({ success: false, code: 'SAFETY_PRO_REQUIRED', error: 'Workforce Safety Pro plan required' });
    }
    if (!canReviewSafetyReports(access.role)) {
      return res.status(403).json({ success: false, error: 'Only Safety Officers, Safety Managers, or Owners can close incident reports' });
    }

    const closureNotes = String(req.body?.closure_notes || '').trim();

    try {
      const { data: report, error: fetchErr } = await supabase
        .from('safety_reports')
        .select('*')
        .eq('id', req.params.reportId)
        .eq('organization_id', access.organization.id)
        .maybeSingle();

      if (fetchErr) throw fetchErr;
      if (!report) return res.status(404).json({ success: false, error: 'Safety report not found' });
      if (!assertSiteAllowed(access, report.site_id)) {
        return res.status(403).json({ success: false, error: 'Report site is outside your access scope' });
      }

      const { data: linkedActions, error: actErr } = await supabase
        .from('corrective_actions')
        .select('id, status')
        .eq('report_id', report.id)
        .eq('organization_id', access.organization.id);

      if (actErr) throw actErr;

      const closureCheck = canCloseSafetyReport(report.status, linkedActions || []);
      if (!closureCheck.allowed) {
        return res.status(400).json({ success: false, error: closureCheck.reason });
      }

      const nowIso = new Date().toISOString();
      const { data: updated, error: updErr } = await supabase
        .from('safety_reports')
        .update({
          status: 'closed',
          closed_by_user_id: access.user.id,
          closed_at: nowIso,
          closure_notes: closureNotes || null,
          updated_at: nowIso,
        })
        .eq('id', report.id)
        .eq('organization_id', access.organization.id)
        .select('*')
        .single();

      if (updErr || !updated) throw updErr;

      await supabase.from('safety_report_events').insert([{
        organization_id: access.organization.id,
        report_id: report.id,
        actor_user_id: access.user.id,
        actor_name: access.user.full_name || access.user.email || 'Safety Officer',
        actor_role: access.role,
        from_status: report.status,
        to_status: 'closed',
        comment: closureNotes || 'Report verified & closed',
      }]);

      return res.json({ success: true, report: updated });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to close safety report' });
    }
  });

  // ==========================================================================
  // 6C. PHASE 4 — CORRECTIVE ACTION MANAGEMENT (CAPA)
  // ==========================================================================

  api.get('/org/:orgId/actions', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!isSafetyProOrg(access.organization)) {
      return res.status(403).json({ success: false, code: 'SAFETY_PRO_REQUIRED', error: 'Workforce Safety Pro plan required' });
    }

    const siteIdFilter = typeof req.query.siteId === 'string' && req.query.siteId ? req.query.siteId : '';
    const statusFilter = typeof req.query.status === 'string' && req.query.status ? req.query.status : '';
    const reportIdFilter = typeof req.query.reportId === 'string' && req.query.reportId ? req.query.reportId : '';
    const overdueOnly = req.query.overdueOnly === 'true';

    if (siteIdFilter && !assertSiteAllowed(access, siteIdFilter)) {
      return res.status(403).json({ success: false, error: 'Requested site is outside your access scope' });
    }

    try {
      let query = supabase
        .from('corrective_actions')
        .select('*, organization_sites:site_id (id, name, site_code), safety_reports:report_id (id, reference_code, category, status)')
        .eq('organization_id', access.organization.id)
        .order('due_date', { ascending: true })
        .limit(200);

      if (siteIdFilter) {
        query = query.eq('site_id', siteIdFilter);
      } else if (!access.hasAllSites) {
        if (access.allowedSiteIds.length === 0) {
          return res.json({
            success: true,
            actions: [],
            summary: { open: 0, in_progress: 0, submitted_for_verification: 0, verified_complete: 0, overdue: 0 },
          });
        }
        query = query.in('site_id', access.allowedSiteIds);
      }

      if (reportIdFilter) query = query.eq('report_id', reportIdFilter);
      if (statusFilter) query = query.eq('status', statusFilter);

      const { data: rows, error } = await query;
      if (error) throw error;

      const todayIso = new Date().toISOString().slice(0, 10);
      const enriched = (rows || []).map((a: any) => ({
        ...a,
        is_overdue: isActionOverdue(a, todayIso),
      }));

      const summary = {
        open: enriched.filter((a: any) => a.status === 'open' || a.status === 'assigned').length,
        in_progress: enriched.filter((a: any) => a.status === 'in_progress').length,
        submitted_for_verification: enriched.filter((a: any) => a.status === 'submitted_for_verification').length,
        verified_complete: enriched.filter((a: any) => a.status === 'verified_complete').length,
        overdue: enriched.filter((a: any) => a.is_overdue).length,
      };

      const filtered = overdueOnly ? enriched.filter((a: any) => a.is_overdue) : enriched;
      return res.json({ success: true, actions: filtered, summary });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to load corrective actions' });
    }
  });

  api.post('/org/:orgId/reports/:reportId/actions', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!isSafetyProOrg(access.organization)) {
      return res.status(403).json({ success: false, code: 'SAFETY_PRO_REQUIRED', error: 'Workforce Safety Pro plan required' });
    }
    if (!canCreateOrVerifyActions(access.role)) {
      return res.status(403).json({ success: false, error: 'Only Safety Officers, Safety Managers, or Owners can create corrective actions' });
    }

    const title = String(req.body?.title || '').trim();
    const requiredAction = String(req.body?.required_action || '').trim();
    const priority = String(req.body?.priority || 'medium').trim() as CorrectiveActionPriority;
    const dueDate = String(req.body?.due_date || '').trim().slice(0, 10);
    const assignedToUserId = req.body?.assigned_to_user_id ? String(req.body.assigned_to_user_id).trim() : null;
    let assignedToName = String(req.body?.assigned_to_name || '').trim();

    if (title.length < 3 || requiredAction.length < 3) {
      return res.status(400).json({ success: false, error: 'Tajuk dan tindakan diperlukan adalah wajib / Action title and required action are mandatory' });
    }
    if (!CORRECTIVE_ACTION_PRIORITIES.includes(priority)) {
      return res.status(400).json({ success: false, error: 'Invalid priority' });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      return res.status(400).json({ success: false, error: 'Tarikh tamat tempoh sah (YYYY-MM-DD) adalah wajib / Valid due date (YYYY-MM-DD) is required' });
    }

    try {
      const { data: report, error: rErr } = await supabase
        .from('safety_reports')
        .select('*')
        .eq('id', req.params.reportId)
        .eq('organization_id', access.organization.id)
        .maybeSingle();

      if (rErr) throw rErr;
      if (!report) return res.status(404).json({ success: false, error: 'Parent safety report not found' });
      if (!assertSiteAllowed(access, report.site_id)) {
        return res.status(403).json({ success: false, error: 'Report site is outside your access scope' });
      }
      if (!isVerifiedReportStatus(report.status) || report.status === 'closed') {
        return res.status(400).json({
          success: false,
          error: 'Tindakan pembetulan hanya boleh dicipta untuk laporan yang telah disahkan (belum ditutup) / Actions can only be created from verified open reports',
        });
      }

      let validAssigneeId: string | null = null;
      if (assignedToUserId) {
        const { data: mem } = await supabase
          .from('organization_members')
          .select('user_id, users:user_id (id, full_name, email)')
          .eq('organization_id', access.organization.id)
          .eq('user_id', assignedToUserId)
          .eq('status', 'active')
          .maybeSingle();

        if (!mem || !mem.users) {
          return res.status(400).json({ success: false, error: 'Assigned user is not an active member of this organization' });
        }
        validAssigneeId = mem.user_id;
        if (!assignedToName) {
          assignedToName = (mem.users as any).full_name || (mem.users as any).email || 'Assigned Member';
        }
      }

      if (!assignedToName) {
        return res.status(400).json({ success: false, error: 'Nama orang yang ditugaskan adalah wajib / Assigned person name is required' });
      }

      const { data: action, error: insErr } = await supabase
        .from('corrective_actions')
        .insert([{
          organization_id: access.organization.id,
          site_id: report.site_id,
          report_id: report.id,
          title,
          required_action: requiredAction,
          priority,
          assigned_to_user_id: validAssigneeId,
          assigned_to_name: assignedToName,
          due_date: dueDate,
          status: 'assigned',
          created_by_user_id: access.user.id,
        }])
        .select('*')
        .single();

      if (insErr || !action) throw insErr;

      await supabase.from('corrective_action_events').insert([{
        organization_id: access.organization.id,
        action_id: action.id,
        actor_user_id: access.user.id,
        actor_name: access.user.full_name || access.user.email || 'Safety Officer',
        actor_role: access.role,
        from_status: null,
        to_status: 'assigned',
        comment: `Assigned to ${assignedToName} (due ${dueDate})`,
      }]);

      if (report.status === 'verified' || report.status === 'investigating') {
        await supabase
          .from('safety_reports')
          .update({ status: 'action_required', updated_at: new Date().toISOString() })
          .eq('id', report.id)
          .eq('organization_id', access.organization.id);

        await supabase.from('safety_report_events').insert([{
          organization_id: access.organization.id,
          report_id: report.id,
          actor_user_id: access.user.id,
          actor_name: access.user.full_name || access.user.email || 'Safety Officer',
          actor_role: access.role,
          from_status: report.status,
          to_status: 'action_required',
          comment: `Corrective action ${action.reference_code} created: ${title}`,
        }]);
      }

      return res.status(201).json({
        success: true,
        action: { ...action, is_overdue: isActionOverdue(action) },
      });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to create corrective action' });
    }
  });

  api.get('/org/:orgId/actions/:actionId', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!isSafetyProOrg(access.organization)) {
      return res.status(403).json({ success: false, code: 'SAFETY_PRO_REQUIRED', error: 'Workforce Safety Pro plan required' });
    }

    try {
      const { data: action, error } = await supabase
        .from('corrective_actions')
        .select('*, organization_sites:site_id (id, name, site_code), safety_reports:report_id (id, reference_code, category, status, description)')
        .eq('id', req.params.actionId)
        .eq('organization_id', access.organization.id)
        .maybeSingle();

      if (error) throw error;
      if (!action) return res.status(404).json({ success: false, error: 'Corrective action not found' });
      if (!assertSiteAllowed(access, action.site_id)) {
        return res.status(403).json({ success: false, error: 'Action site is outside your access scope' });
      }

      const [{ data: attachments }, { data: events }] = await Promise.all([
        supabase
          .from('corrective_action_attachments')
          .select('*')
          .eq('action_id', action.id)
          .eq('organization_id', access.organization.id)
          .order('created_at', { ascending: true }),
        supabase
          .from('corrective_action_events')
          .select('*')
          .eq('action_id', action.id)
          .eq('organization_id', access.organization.id)
          .order('created_at', { ascending: false }),
      ]);

      const signedAttachments = await Promise.all(
        (attachments || []).map(async (att: any) => {
          const { data: signed } = await supabase.storage
            .from(att.storage_bucket || 'b2b-safety-evidence')
            .createSignedUrl(att.storage_path, 300);
          return { ...att, signed_url: signed?.signedUrl || null };
        })
      );

      return res.json({
        success: true,
        action: { ...action, is_overdue: isActionOverdue(action) },
        attachments: signedAttachments,
        events: events || [],
      });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to load corrective action details' });
    }
  });

  api.post('/org/:orgId/actions/:actionId/attachments/upload-url', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!isSafetyProOrg(access.organization)) {
      return res.status(403).json({ success: false, code: 'SAFETY_PRO_REQUIRED', error: 'Workforce Safety Pro plan required' });
    }
    if (!canExecuteCorrectiveActions(access.role)) {
      return res.status(403).json({ success: false, error: 'Unauthorized to upload action completion proof' });
    }

    const mimeType = String(req.body?.mimeType || '').trim().toLowerCase();
    const fileSizeBytes = Number(req.body?.fileSizeBytes || 0);
    const fileName = sanitizeFileName(req.body?.fileName || 'proof');

    if (!ALLOWED_EVIDENCE_MIME_TYPES.includes(mimeType as any)) {
      return res.status(400).json({ success: false, error: 'Only JPEG, PNG, WebP, or PDF files are allowed' });
    }
    if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0 || fileSizeBytes > MAX_EVIDENCE_FILE_BYTES) {
      return res.status(400).json({ success: false, error: 'File size must be under 10MB' });
    }

    try {
      const { data: action } = await supabase
        .from('corrective_actions')
        .select('id, organization_id, site_id, status')
        .eq('id', req.params.actionId)
        .eq('organization_id', access.organization.id)
        .maybeSingle();

      if (!action) return res.status(404).json({ success: false, error: 'Corrective action not found' });
      if (!assertSiteAllowed(access, action.site_id)) {
        return res.status(403).json({ success: false, error: 'Site access denied' });
      }
      if (action.status === 'verified_complete') {
        return res.status(400).json({ success: false, error: 'Verified actions are locked' });
      }

      const storagePath = `${access.organization.id}/${action.site_id}/actions/${action.id}/${crypto.randomUUID()}.${extFromMime(mimeType)}`;
      const { data: signed, error: signErr } = await supabase.storage
        .from('b2b-safety-evidence')
        .createSignedUploadUrl(storagePath);

      if (signErr || !signed) throw signErr;

      const { data: attachment, error: attErr } = await supabase
        .from('corrective_action_attachments')
        .insert([{
          organization_id: access.organization.id,
          action_id: action.id,
          storage_bucket: 'b2b-safety-evidence',
          storage_path: storagePath,
          file_name: fileName,
          mime_type: mimeType,
          file_size_bytes: Math.round(fileSizeBytes),
          uploaded_by: access.user.id,
        }])
        .select('*')
        .single();

      if (attErr || !attachment) throw attErr;

      return res.status(201).json({
        success: true,
        attachment,
        uploadUrl: signed.signedUrl,
        token: signed.token,
        storagePath,
      });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to prepare proof upload URL' });
    }
  });

  api.patch('/org/:orgId/actions/:actionId/progress', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!isSafetyProOrg(access.organization)) {
      return res.status(403).json({ success: false, code: 'SAFETY_PRO_REQUIRED', error: 'Workforce Safety Pro plan required' });
    }
    if (!canExecuteCorrectiveActions(access.role)) {
      return res.status(403).json({ success: false, error: 'Unauthorized to update corrective action progress' });
    }

    const nextStatus = String(req.body?.status || '').trim();
    const completionNotes = String(req.body?.completion_notes || '').trim();

    if (nextStatus !== 'in_progress' && nextStatus !== 'submitted_for_verification') {
      return res.status(400).json({ success: false, error: 'Allowed progress statuses: in_progress, submitted_for_verification' });
    }
    if (nextStatus === 'submitted_for_verification' && completionNotes.length < 3) {
      return res.status(400).json({
        success: false,
        error: 'Sila nyatakan nota pembaikan sebelum menghantar untuk pengesahan / Please describe the fix before submitting for verification',
      });
    }

    try {
      const { data: action, error: fetchErr } = await supabase
        .from('corrective_actions')
        .select('*')
        .eq('id', req.params.actionId)
        .eq('organization_id', access.organization.id)
        .maybeSingle();

      if (fetchErr) throw fetchErr;
      if (!action) return res.status(404).json({ success: false, error: 'Corrective action not found' });
      if (!assertSiteAllowed(access, action.site_id)) {
        return res.status(403).json({ success: false, error: 'Action site is outside your access scope' });
      }
      if (action.status === 'verified_complete') {
        return res.status(400).json({ success: false, error: 'Action is already verified complete' });
      }

      const nowIso = new Date().toISOString();
      const { data: updated, error: updErr } = await supabase
        .from('corrective_actions')
        .update({
          status: nextStatus,
          completion_notes: completionNotes || action.completion_notes,
          completed_at: nextStatus === 'submitted_for_verification' ? nowIso : action.completed_at,
          updated_at: nowIso,
        })
        .eq('id', action.id)
        .eq('organization_id', access.organization.id)
        .select('*')
        .single();

      if (updErr || !updated) throw updErr;

      await supabase.from('corrective_action_events').insert([{
        organization_id: access.organization.id,
        action_id: action.id,
        actor_user_id: access.user.id,
        actor_name: access.user.full_name || access.user.email || 'Site Team',
        actor_role: access.role,
        from_status: action.status,
        to_status: nextStatus,
        comment: completionNotes || `Status updated to ${nextStatus}`,
      }]);

      return res.json({ success: true, action: { ...updated, is_overdue: isActionOverdue(updated) } });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to update corrective action progress' });
    }
  });

  api.post('/org/:orgId/actions/:actionId/verify', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!isSafetyProOrg(access.organization)) {
      return res.status(403).json({ success: false, code: 'SAFETY_PRO_REQUIRED', error: 'Workforce Safety Pro plan required' });
    }
    if (!canCreateOrVerifyActions(access.role)) {
      return res.status(403).json({ success: false, error: 'Only Safety Officers, Safety Managers, or Owners can verify completion' });
    }

    const decision = String(req.body?.decision || '').trim();
    const notes = String(req.body?.notes || '').trim();

    if (decision !== 'verified_complete' && decision !== 'reject') {
      return res.status(400).json({ success: false, error: 'Decision must be verified_complete or reject' });
    }
    if (decision === 'reject' && notes.length < 3) {
      return res.status(400).json({
        success: false,
        error: 'Sila nyatakan sebab penolakan bukti pembaikan / Please provide a reason when rejecting completion proof',
      });
    }

    try {
      const { data: action, error: fetchErr } = await supabase
        .from('corrective_actions')
        .select('*')
        .eq('id', req.params.actionId)
        .eq('organization_id', access.organization.id)
        .maybeSingle();

      if (fetchErr) throw fetchErr;
      if (!action) return res.status(404).json({ success: false, error: 'Corrective action not found' });
      if (!assertSiteAllowed(access, action.site_id)) {
        return res.status(403).json({ success: false, error: 'Action site is outside your access scope' });
      }
      if (action.status === 'verified_complete') {
        return res.status(400).json({ success: false, error: 'Action is already verified complete' });
      }

      const nowIso = new Date().toISOString();
      const targetStatus = decision === 'verified_complete' ? 'verified_complete' : 'in_progress';
      const patch =
        decision === 'verified_complete'
          ? {
              status: 'verified_complete',
              verified_by_user_id: access.user.id,
              verified_at: nowIso,
              rejection_reason: null,
              updated_at: nowIso,
            }
          : {
              status: 'in_progress',
              rejection_reason: notes,
              rejection_count: (action.rejection_count || 0) + 1,
              updated_at: nowIso,
            };

      const { data: updated, error: updErr } = await supabase
        .from('corrective_actions')
        .update(patch)
        .eq('id', action.id)
        .eq('organization_id', access.organization.id)
        .select('*')
        .single();

      if (updErr || !updated) throw updErr;

      await supabase.from('corrective_action_events').insert([{
        organization_id: access.organization.id,
        action_id: action.id,
        actor_user_id: access.user.id,
        actor_name: access.user.full_name || access.user.email || 'Safety Officer',
        actor_role: access.role,
        from_status: action.status,
        to_status: targetStatus,
        comment:
          decision === 'verified_complete'
            ? notes || 'Officer verified corrective action complete'
            : `Proof rejected (returned to In Progress): ${notes}`,
      }]);

      return res.json({ success: true, action: { ...updated, is_overdue: isActionOverdue(updated) } });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to verify corrective action' });
    }
  });

  // ==========================================================================
  // 6B. PHASE 5 & 6 — MONTHLY SAFETY REPORTS & HONEST SAFETY INTELLIGENCE
  // ==========================================================================

  api.get('/org/:orgId/intelligence', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!isSafetyProOrg(access.organization)) {
      return res.status(403).json({
        success: false,
        code: 'SAFETY_PRO_REQUIRED',
        error: 'Safety Intelligence requires JAGA Workforce Safety Pro',
      });
    }
    if (!canViewSafetyIntelligence(access.role)) {
      return res.status(403).json({
        success: false,
        error: 'Only Company Owners, Safety Managers, or Site Safety Officers can access safety intelligence',
      });
    }

    try {
      const rawMonths = Number(req.query.months || 6);
      const months: 1 | 3 | 6 | 12 =
        rawMonths === 1 || rawMonths === 3 || rawMonths === 12 ? rawMonths : 6;
      const siteIdParam = typeof req.query.siteId === 'string' ? req.query.siteId.trim() : '';

      if (siteIdParam && !assertSiteAllowed(access, siteIdParam)) {
        return res.status(403).json({ success: false, error: 'Access denied for the selected site' });
      }

      const dataset = await fetchOrgOperationalDataset(
        supabase,
        access.organization.id,
        access.allowedSiteIds,
        access.hasAllSites,
        siteIdParam || null
      );

      const intelligence = buildSafetyIntelligenceSummary({
        sites: dataset.sites,
        workers: dataset.workers,
        reports: dataset.reports,
        actions: dataset.actions,
        months,
        siteIdFilter: siteIdParam || null,
      });

      return res.json({ success: true, intelligence });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to compute safety intelligence' });
    }
  });

  api.get('/org/:orgId/monthly-reports', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!isSafetyProOrg(access.organization)) {
      return res.status(403).json({
        success: false,
        code: 'SAFETY_PRO_REQUIRED',
        error: 'Monthly safety reports require JAGA Workforce Safety Pro',
      });
    }
    if (!canViewSafetyIntelligence(access.role)) {
      return res.status(403).json({
        success: false,
        error: 'Only Company Owners, Safety Managers, or Site Safety Officers can view monthly reports',
      });
    }

    try {
      const siteIdParam = typeof req.query.siteId === 'string' ? req.query.siteId.trim() : '';
      if (siteIdParam && !assertSiteAllowed(access, siteIdParam)) {
        return res.status(403).json({ success: false, error: 'Access denied for the selected site' });
      }

      let query = supabase
        .from('monthly_safety_reports')
        .select('id, reference_code, organization_id, site_id, report_month, scope_type, title, generated_by_name, generated_by_role, created_at, snapshot')
        .eq('organization_id', access.organization.id)
        .order('report_month', { ascending: false })
        .order('created_at', { ascending: false });

      if (siteIdParam) {
        query = query.eq('site_id', siteIdParam);
      }

      const { data, error } = await query;
      if (error) {
        if ((error as any).code === '42P01') {
          return res.status(503).json({
            success: false,
            code: 'MIGRATION_PENDING',
            error: 'Monthly reports table is not migrated yet (run Phase 5-6 SQL migration)',
          });
        }
        throw error;
      }

      const canViewCompany = access.hasAllSites || access.role === 'safety_manager';
      const visible = (data || [])
        .filter((row: any) => {
          if (row.scope_type === 'company' || !row.site_id) return canViewCompany;
          return assertSiteAllowed(access, row.site_id);
        })
        .map((row: any) => {
          const snap = row.snapshot as MonthlySafetyReportSnapshot | undefined;
          return {
            id: row.id,
            reference_code: row.reference_code,
            organization_id: row.organization_id,
            site_id: row.site_id,
            report_month: row.report_month,
            scope_type: row.scope_type,
            title: row.title,
            generated_by_name: row.generated_by_name,
            generated_by_role: row.generated_by_role,
            created_at: row.created_at,
            summary: {
              totalSubmitted: snap?.incidentSummary?.totalSubmitted ?? 0,
              verifiedTotal: snap?.incidentSummary?.verifiedTotal ?? 0,
              openActions: snap?.correctiveActions?.openTotal ?? 0,
              overdueActions: snap?.correctiveActions?.overdueTotal ?? 0,
              readinessPct: snap?.workforceReadiness?.readinessPct ?? 0,
            },
          };
        });

      return res.json({ success: true, reports: visible });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to list monthly safety reports' });
    }
  });

  api.get('/org/:orgId/monthly-reports/:reportId', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!isSafetyProOrg(access.organization)) {
      return res.status(403).json({
        success: false,
        code: 'SAFETY_PRO_REQUIRED',
        error: 'Monthly safety reports require JAGA Workforce Safety Pro',
      });
    }
    if (!canViewSafetyIntelligence(access.role)) {
      return res.status(403).json({
        success: false,
        error: 'Access denied to monthly safety report details',
      });
    }

    try {
      const { data: report, error } = await supabase
        .from('monthly_safety_reports')
        .select('*')
        .eq('id', req.params.reportId)
        .eq('organization_id', access.organization.id)
        .maybeSingle();

      if (error) {
        if ((error as any).code === '42P01') {
          return res.status(503).json({
            success: false,
            code: 'MIGRATION_PENDING',
            error: 'Monthly reports table is not migrated yet',
          });
        }
        throw error;
      }
      if (!report) {
        return res.status(404).json({ success: false, error: 'Monthly safety report not found' });
      }

      const canViewCompany = access.hasAllSites || access.role === 'safety_manager';
      if (report.scope_type === 'company' || !report.site_id) {
        if (!canViewCompany) {
          return res.status(403).json({ success: false, error: 'Company-consolidated reports require Owner or Safety Manager access' });
        }
      } else if (!assertSiteAllowed(access, report.site_id)) {
        return res.status(403).json({ success: false, error: 'Access denied for this site report' });
      }

      return res.json({ success: true, report });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to load monthly safety report' });
    }
  });

  api.post('/org/:orgId/monthly-reports/generate', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!isSafetyProOrg(access.organization)) {
      return res.status(403).json({
        success: false,
        code: 'SAFETY_PRO_REQUIRED',
        error: 'Monthly report generation requires JAGA Workforce Safety Pro',
      });
    }

    const reportMonth = String(req.body?.reportMonth || '').trim();
    const scopeType = String(req.body?.scopeType || '').trim() as 'company' | 'site';
    const rawSiteId = req.body?.siteId ? String(req.body.siteId).trim() : null;

    if (!isValidReportMonth(reportMonth)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid reportMonth format. Expected YYYY-MM / Format bulan laporan tidak sah (YYYY-MM).',
      });
    }
    if (scopeType !== 'company' && scopeType !== 'site') {
      return res.status(400).json({
        success: false,
        error: 'Invalid scopeType. Must be company or site',
      });
    }
    if (!canGenerateMonthlyReport(access.role, scopeType)) {
      return res.status(403).json({
        success: false,
        error:
          scopeType === 'company'
            ? 'Only Company Owners or Safety Managers can generate consolidated company reports'
            : 'Insufficient permissions to generate monthly site reports',
      });
    }

    try {
      let validatedSite: any = null;
      if (scopeType === 'site') {
        if (!rawSiteId) {
          return res.status(400).json({ success: false, error: 'siteId is required for a site report' });
        }
        if (!assertSiteAllowed(access, rawSiteId)) {
          return res.status(403).json({ success: false, error: 'Access denied for the selected site' });
        }
        const { data: siteRow, error: siteErr } = await supabase
          .from('organization_sites')
          .select('id, name, site_code, status')
          .eq('id', rawSiteId)
          .eq('organization_id', access.organization.id)
          .maybeSingle();
        if (siteErr) throw siteErr;
        if (!siteRow) {
          return res.status(404).json({ success: false, error: 'Site not found in this organization' });
        }
        validatedSite = siteRow;
      } else {
        if (!(access.hasAllSites || access.role === 'safety_manager')) {
          return res.status(403).json({
            success: false,
            error: 'Only Company Owners or Safety Managers can generate consolidated company reports',
          });
        }
      }

      const { data: refCode, error: refErr } = await supabase.rpc('next_monthly_safety_report_ref', {
        p_month: reportMonth,
      });
      if (refErr || !refCode) {
        return res.status(503).json({
          success: false,
          code: 'MIGRATION_PENDING',
          error: 'Failed to generate monthly safety report reference (ensure Phase 5-6 migration is applied)',
        });
      }

      const dataset = await fetchOrgOperationalDataset(
        supabase,
        access.organization.id,
        access.allowedSiteIds,
        access.hasAllSites,
        scopeType === 'site' && validatedSite ? validatedSite.id : null
      );

      const generatedByName = access.user?.full_name || access.user?.email || 'Safety Manager';
      const snapshot = buildMonthlySafetyReportSnapshot({
        organization: {
          id: access.organization.id,
          name: access.organization.name,
          registration_number: access.organization.registration_number || null,
        },
        sites: dataset.sites,
        workers: dataset.workers,
        reports: dataset.reports,
        actions: dataset.actions,
        reportMonth,
        scopeType,
        siteId: validatedSite ? validatedSite.id : null,
        referenceCode: String(refCode),
        generatedByName,
        generatedByRole: access.role,
      });

      const title =
        scopeType === 'site' && validatedSite
          ? `${validatedSite.name} (${validatedSite.site_code}) — ${reportMonth}`
          : `${access.organization.name} Consolidated — ${reportMonth}`;

      const { data: inserted, error: insErr } = await supabase
        .from('monthly_safety_reports')
        .insert([{
          reference_code: String(refCode),
          organization_id: access.organization.id,
          site_id: validatedSite ? validatedSite.id : null,
          report_month: reportMonth,
          scope_type: scopeType,
          title,
          snapshot,
          generated_by_user_id: access.user.id,
          generated_by_name: generatedByName,
          generated_by_role: access.role,
        }])
        .select('*')
        .single();

      if (insErr) {
        if ((insErr as any).code === '42P01') {
          return res.status(503).json({
            success: false,
            code: 'MIGRATION_PENDING',
            error: 'Monthly reports table is not migrated yet',
          });
        }
        throw insErr;
      }

      return res.status(201).json({ success: true, report: inserted });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to generate monthly safety report' });
    }
  });

  api.delete('/org/:orgId/monthly-reports/:reportId', verifyUserServer, async (req, res) => {
    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Supabase unavailable' });
    const access = await requireOrgContext(supabase, req, res);
    if (!access) return;

    if (!isSafetyProOrg(access.organization)) {
      return res.status(403).json({
        success: false,
        code: 'SAFETY_PRO_REQUIRED',
        error: 'Monthly safety reports require JAGA Workforce Safety Pro',
      });
    }
    if (!canDeleteMonthlyReport(access.role)) {
      return res.status(403).json({
        success: false,
        error: 'Only Company Owners or Safety Managers can remove saved monthly reports',
      });
    }

    try {
      const { data: existing, error: findErr } = await supabase
        .from('monthly_safety_reports')
        .select('id, organization_id')
        .eq('id', req.params.reportId)
        .eq('organization_id', access.organization.id)
        .maybeSingle();

      if (findErr) throw findErr;
      if (!existing) {
        return res.status(404).json({ success: false, error: 'Monthly safety report not found' });
      }

      const { error: delErr } = await supabase
        .from('monthly_safety_reports')
        .delete()
        .eq('id', existing.id)
        .eq('organization_id', access.organization.id);

      if (delErr) throw delErr;
      return res.json({ success: true });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to delete monthly safety report' });
    }
  });

  // ==========================================================================
  // 7. PUBLIC SITE SAFETY POSTER QR REPORTING (PASSWORDLESS FIELD SUBMISSION)
  // ==========================================================================

  api.get('/public/site-report/:siteCode', async (req: Request, res) => {
    const ip = clientAddress(req);
    if (!checkSiteReportMetaRateLimit(`site_meta:${ip}`)) {
      return res.status(429).json({ success: false, error: 'Too many requests. Please slow down.' });
    }

    const siteCode = String(req.params.siteCode || '').trim().toUpperCase();
    if (!siteCode) return res.status(400).json({ success: false, error: 'Missing site code' });

    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Service unavailable' });

    try {
      const { data: site, error } = await supabase
        .from('organization_sites')
        .select('id, site_code, name, address, status, organization_id, organizations:organization_id (id, name, plan_tier, status)')
        .eq('site_code', siteCode)
        .maybeSingle();

      if (error) throw error;
      if (!site || !site.organizations) {
        return res.status(404).json({ success: false, error: 'Tapak tidak ditemui / Site poster not found' });
      }
      if (site.status !== 'active' || site.organizations.status !== 'active') {
        return res.status(403).json({ success: false, error: 'Tapak tidak aktif / This site is not currently active' });
      }
      if (site.organizations.plan_tier !== 'workforce_safety_pro') {
        return res.status(403).json({ success: false, error: 'Modul laporan tapak tidak diaktifkan untuk organisasi ini / Site reporting is not enabled for this organization' });
      }

      return res.json({
        success: true,
        site: {
          siteCode: site.site_code,
          siteName: site.name,
          address: site.address,
          organizationName: site.organizations.name,
        },
      });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to load site poster details' });
    }
  });

  api.post('/public/site-report/:siteCode', async (req: Request, res) => {
    const ip = clientAddress(req);
    const siteCode = String(req.params.siteCode || '').trim().toUpperCase();
    if (!checkSiteReportSubmitRateLimit(`site_submit:${ip}:${siteCode}`)) {
      return res.status(429).json({
        success: false,
        error: 'Terlalu banyak percubaan. Sila tunggu sebentar / Too many submissions. Please wait a moment.',
      });
    }

    const accessCode = String(req.body?.accessCode || '').trim();
    const category = String(req.body?.category || '').trim() as SafetyReportCategory;
    const reportedSeverity = String(req.body?.reportedSeverity || 'medium').trim() as SafetyReportSeverity;
    const description = String(req.body?.description || '').trim();
    const reporterName = String(req.body?.reporterName || '').trim();
    const reporterPhone = String(req.body?.reporterPhone || '').trim() || null;
    const immediateAction = String(req.body?.immediateAction || '').trim() || null;
    const equipmentRef = String(req.body?.equipmentRef || '').trim() || null;
    const occurredAt = req.body?.occurredAt ? new Date(req.body.occurredAt).toISOString() : new Date().toISOString();
    const attachmentsMeta = Array.isArray(req.body?.attachmentsMeta) ? req.body.attachmentsMeta.slice(0, 3) : [];

    if (!accessCode) {
      return res.status(400).json({ success: false, error: 'Kod akses tapak adalah wajib / Site access code is required' });
    }
    if (!reporterName) {
      return res.status(400).json({ success: false, error: 'Nama pelapor adalah wajib / Reporter name is required' });
    }
    if (!SAFETY_REPORT_CATEGORIES.includes(category) || !SAFETY_REPORT_SEVERITIES.includes(reportedSeverity)) {
      return res.status(400).json({ success: false, error: 'Kategori atau tahap keterukan tidak sah / Invalid category or severity' });
    }
    if (description.length < 5) {
      return res.status(400).json({ success: false, error: 'Sila nyatakan penerangan sekurang-kurangnya 5 aksara / Please provide a description (min 5 characters)' });
    }

    const supabase = getSupabaseServer();
    if (!supabase) return res.status(503).json({ success: false, error: 'Service unavailable' });

    try {
      const { data: site, error } = await supabase
        .from('organization_sites')
        .select('id, site_code, name, status, report_access_code, organization_id, organizations:organization_id (id, name, plan_tier, status)')
        .eq('site_code', siteCode)
        .maybeSingle();

      if (error) throw error;
      if (!site || !site.organizations || site.status !== 'active' || site.organizations.status !== 'active') {
        return res.status(404).json({ success: false, error: 'Tapak aktif tidak ditemui / Active site not found' });
      }
      if (site.organizations.plan_tier !== 'workforce_safety_pro') {
        return res.status(403).json({ success: false, error: 'Site safety reporting not enabled' });
      }
      if (!timingSafeCodeMatch(accessCode, site.report_access_code)) {
        return res.status(403).json({
          success: false,
          error: 'Kod akses tapak tidak tepat. Semak poster keselamatan tapak / Incorrect site access code. Check the site safety poster.',
        });
      }

      const { data: report, error: insertErr } = await supabase
        .from('safety_reports')
        .insert([{
          organization_id: site.organization_id,
          site_id: site.id,
          category,
          occurred_at: occurredAt,
          description,
          reported_severity: reportedSeverity,
          immediate_action: immediateAction,
          equipment_ref: equipmentRef,
          submitted_by_user_id: null,
          submitted_by_name: reporterName,
          submitted_by_phone: reporterPhone,
          submitted_by_role: 'worker_qr',
          status: 'submitted',
        }])
        .select('*')
        .single();

      if (insertErr || !report) throw insertErr;

      await supabase.from('safety_report_events').insert([{
        organization_id: site.organization_id,
        report_id: report.id,
        actor_user_id: null,
        actor_name: reporterName,
        actor_role: 'worker_qr',
        from_status: null,
        to_status: 'submitted',
        comment: 'Submitted via Site Safety QR Poster (unverified until officer review)',
      }]);

      const uploadTargets: Array<{ uploadUrl: string; token: string; storagePath: string; fileName: string }> = [];
      for (const meta of attachmentsMeta) {
        const mimeType = String(meta?.mimeType || '').trim().toLowerCase();
        const fileSizeBytes = Number(meta?.fileSizeBytes || 0);
        if (!ALLOWED_EVIDENCE_MIME_TYPES.includes(mimeType as any)) continue;
        if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0 || fileSizeBytes > MAX_EVIDENCE_FILE_BYTES) continue;

        const cleanFileName = sanitizeFileName(meta?.fileName || 'site_evidence');
        const storagePath = `${site.organization_id}/${site.id}/reports/${report.id}/${crypto.randomUUID()}.${extFromMime(mimeType)}`;
        const { data: signed } = await supabase.storage
          .from('b2b-safety-evidence')
          .createSignedUploadUrl(storagePath);

        if (signed) {
          await supabase.from('safety_report_attachments').insert([{
            organization_id: site.organization_id,
            report_id: report.id,
            storage_bucket: 'b2b-safety-evidence',
            storage_path: storagePath,
            file_name: cleanFileName,
            mime_type: mimeType,
            file_size_bytes: Math.round(fileSizeBytes),
            uploaded_by: null,
          }]);
          uploadTargets.push({
            uploadUrl: signed.signedUrl,
            token: signed.token,
            storagePath,
            fileName: cleanFileName,
          });
        }
      }

      return res.status(201).json({
        success: true,
        referenceCode: report.reference_code,
        reportId: report.id,
        status: report.status,
        uploadTargets,
      });
    } catch {
      return res.status(500).json({ success: false, error: 'Failed to submit site report' });
    }
  });
}
