import React, { useState, useEffect } from 'react';
import {
  Building2,
  MapPin,
  Users,
  AlertTriangle,
  UserCog,
  ShieldCheck,
  CheckCircle2,
  Circle,
  Lock,
  Plus,
  RefreshCw,
  CheckSquare,
  Clock,
  Activity,
  BarChart3,
} from 'lucide-react';
import type { Language } from '../../lib/translations';
import { db } from '../../lib/db';
import {
  ORG_MEMBER_ROLES,
  canManageOrgMembers,
  canViewSafetyIntelligence,
  type OrgMemberRole,
  type PdpaSafeWorkerSummary,
} from '../../../shared/workforceSafety';
import {
  ROLE_LABELS,
  type OrganizationMember,
  type OrganizationSite,
  type PortalOrganization,
} from './types';
import { SitesSection } from './SitesSection';
import { WorkforceRosterSection } from './WorkforceRosterSection';
import { SafetyReportsSection } from './SafetyReportsSection';
import { CorrectiveActionsSection } from './CorrectiveActionsSection';
import { SafetyIntelligenceSection } from './SafetyIntelligenceSection';

interface WorkforcePortalPageProps {
  lang: Language;
  initialOrgId?: string | null;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onBackHome: () => void;
}

export function WorkforcePortalPage({
  lang,
  initialOrgId,
  showToast,
  onBackHome,
}: WorkforcePortalPageProps) {
  const [orgs, setOrgs] = useState<PortalOrganization[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string>(initialOrgId || '');
  const [activeTab, setActiveTab] = useState<'overview' | 'sites' | 'workers' | 'reports' | 'actions' | 'intelligence' | 'team'>('overview');
  const [siteFilter, setSiteFilter] = useState('');

  const [isLoadingOrgs, setIsLoadingOrgs] = useState(true);
  const [isLoadingDashboard, setIsLoadingDashboard] = useState(false);

  const [dashboard, setDashboard] = useState<any | null>(null);
  const [workers, setWorkers] = useState<PdpaSafeWorkerSummary[]>([]);
  const [members, setMembers] = useState<OrganizationMember[]>([]);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<OrgMemberRole>('site_safety_officer');
  const [inviteSiteIds, setInviteSiteIds] = useState<string[]>([]);
  const [isInviting, setIsInviting] = useState(false);

  const loadOrganizations = async () => {
    setIsLoadingOrgs(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch('/api/org/my-organizations', {
        headers: { ...authHeaders },
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const list = (data.organizations || []) as PortalOrganization[];
        setOrgs(list);
        if (list.length > 0) {
          const validInitial = initialOrgId && list.some((o) => o.id === initialOrgId) ? initialOrgId : list[0].id;
          setSelectedOrgId((prev) => (prev && list.some((o) => o.id === prev) ? prev : validInitial));
        }
      }
    } catch {
      showToast('Failed to load organizations', 'error');
    } finally {
      setIsLoadingOrgs(false);
    }
  };

  const loadOrgData = async (orgId: string) => {
    if (!orgId) return;
    setIsLoadingDashboard(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const [dashRes, workersRes] = await Promise.all([
        fetch(`/api/org/${orgId}/dashboard`, { headers: { ...authHeaders }, cache: 'no-store' }),
        fetch(`/api/org/${orgId}/workers`, { headers: { ...authHeaders }, cache: 'no-store' }),
      ]);
      const [dashData, workersData] = await Promise.all([dashRes.json(), workersRes.json()]);
      if (dashRes.ok && dashData.success) {
        setDashboard(dashData);
        if (canManageOrgMembers(dashData.role)) {
          const memRes = await fetch(`/api/org/${orgId}/members`, { headers: { ...authHeaders }, cache: 'no-store' });
          const memData = await memRes.json();
          if (memRes.ok && memData.success) setMembers(memData.members || []);
        } else {
          setMembers([]);
        }
      } else {
        showToast(dashData.error || 'Failed to load company dashboard', 'error');
      }
      if (workersRes.ok && workersData.success) {
        setWorkers(workersData.workers || []);
      }
    } catch {
      showToast('Network error loading workforce portal', 'error');
    } finally {
      setIsLoadingDashboard(false);
    }
  };

  useEffect(() => {
    loadOrganizations();
  }, []);

  useEffect(() => {
    if (selectedOrgId) {
      setSiteFilter('');
      loadOrgData(selectedOrgId);
    }
  }, [selectedOrgId]);

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrgId || !inviteEmail.trim() || isInviting) return;
    setIsInviting(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/org/${selectedOrgId}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          email: inviteEmail.trim(),
          role: inviteRole,
          siteIds: inviteRole === 'company_owner' ? [] : inviteSiteIds,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to add team member', 'error');
        return;
      }
      showToast(lang === 'bm' ? 'Ahli pasukan ditambah' : 'Team member granted access', 'success');
      setInviteEmail('');
      setInviteSiteIds([]);
      await loadOrgData(selectedOrgId);
    } catch {
      showToast('Network error inviting team member', 'error');
    } finally {
      setIsInviting(false);
    }
  };

  if (isLoadingOrgs) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-16 text-center text-white/50 text-sm">
        {lang === 'bm' ? 'Memuatkan Portal Keselamatan Pekerja...' : 'Loading JAGA Workforce Safety Portal...'}
      </div>
    );
  }

  if (orgs.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16">
        <div className="liquid-glass rounded-3xl border border-white/15 p-8 text-center space-y-4">
          <Building2 size={36} className="mx-auto text-amber-400" />
          <h2 className="text-2xl font-display font-black text-white">
            {lang === 'bm' ? 'Tiada Akses Organisasi B2B' : 'No B2B Organization Access Yet'}
          </h2>
          <p className="text-xs text-white/65 leading-relaxed">
            {lang === 'bm'
              ? 'Akaun anda belum dipautkan kepada mana-mana syarikat di JAGA Workforce. Minta Pemilik Syarikat atau Pentadbir JAGA menjemput emel anda.'
              : 'Your account has not been assigned to any organization in JAGA Workforce yet. Ask your Company Owner or JAGA Admin to add your email.'}
          </p>
          <button
            type="button"
            onClick={onBackHome}
            className="bg-red-600 hover:bg-red-500 text-white font-bold text-xs px-5 py-2.5 rounded-2xl cursor-pointer"
          >
            {lang === 'bm' ? 'Kembali' : 'Back to Dashboard'}
          </button>
        </div>
      </div>
    );
  }

  const activeOrg = dashboard?.organization || orgs.find((o) => o.id === selectedOrgId);
  const role: OrgMemberRole = dashboard?.role || activeOrg?.member_role || 'worker';
  const planTier = activeOrg?.plan_tier || 'workforce_qr';
  const sites: OrganizationSite[] = dashboard?.sites || [];
  const kpis = dashboard?.kpis || {
    totalWorkforce: 0,
    activeSites: 0,
    qrActivatedCount: 0,
    readinessPct: 0,
    pendingReportsCount: 0,
    verifiedReportsThisMonth: 0,
    openActionsCount: 0,
    overdueActionsCount: 0,
  };
  const onboarding = dashboard?.onboarding || {
    hasOrgDetails: true,
    hasSites: false,
    hasSafetyTeam: false,
    hasWorkers: false,
    hasActivatedQr: false,
  };

  const navTabs = [
    { id: 'overview', label: lang === 'bm' ? 'Ringkasan Syarikat' : 'Company Overview', icon: Building2 },
    { id: 'sites', label: lang === 'bm' ? 'Tapak Projek' : 'Sites', icon: MapPin },
    { id: 'workers', label: lang === 'bm' ? 'Pekerja & Kesediaan' : 'Workforce Roster', icon: Users },
    { id: 'reports', label: lang === 'bm' ? 'Laporan Keselamatan' : 'Safety Reports', icon: AlertTriangle, badge: kpis.pendingReportsCount || 0 },
    { id: 'actions', label: lang === 'bm' ? 'Tindakan Pembetulan' : 'Corrective Actions', icon: CheckSquare, badge: kpis.overdueActionsCount || 0 },
    ...(canViewSafetyIntelligence(role)
      ? [{ id: 'intelligence', label: lang === 'bm' ? 'Analitik & Laporan Bulanan' : 'Intelligence & Reports', icon: BarChart3 }]
      : []),
    ...(canManageOrgMembers(role)
      ? [{ id: 'team', label: lang === 'bm' ? 'Pasukan & Peranan' : 'Team & Roles', icon: UserCog }]
      : []),
  ];

  const activeNavItem = navTabs.find((item) => item.id === activeTab) || navTabs[0];

  return (
    <div className="min-h-screen w-full lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
      {/* FLUSH ATTACHED LEFT WORKFORCE SIDEBAR */}
      <aside className="bg-[#060911]/95 backdrop-blur-xl border-b lg:border-b-0 lg:border-r border-white/[0.08] lg:sticky lg:top-0 lg:h-screen flex flex-col justify-between">
        <div className="p-4 border-b border-white/[0.08] flex items-center gap-2.5">
          <img
            src="/logo.png"
            alt="jagamy Logo"
            className="h-8 w-auto object-contain drop-shadow-[0_0_10px_rgba(255,42,42,0.45)] shrink-0"
          />
          <div className="min-w-0">
            <div className="text-xs font-display font-black tracking-tight text-white truncate">
              JAGA <span className="text-[#FF2A2A]">WORKFORCE</span>
            </div>
            <div className="text-[10px] font-mono uppercase text-white/45 truncate">
              Safety Management
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
          {/* Organization Selector */}
          <div className="space-y-1.5">
            <label className="block text-[10px] font-mono uppercase tracking-wider text-white/45 px-1">
              {lang === 'bm' ? 'Organisasi Aktif' : 'Organization'}
            </label>
            {orgs.length > 1 ? (
              <select
                value={selectedOrgId}
                onChange={(e) => {
                  setSelectedOrgId(e.target.value);
                  window.history.pushState({}, '', `/workforce/${e.target.value}`);
                }}
                className="w-full rounded-xl bg-slate-950/80 border border-white/15 px-3 py-2 text-xs text-white font-bold cursor-pointer"
              >
                {orgs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            ) : (
              <div className="rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 text-xs font-bold text-white truncate">
                {activeOrg?.name || 'Organization Portal'}
              </div>
            )}
          </div>

          {/* Vertical Nav Rail */}
          <nav className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0">
            {navTabs.map((tab, idx) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`px-3 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 transition shrink-0 cursor-pointer border ${isActive
                      ? 'bg-gradient-to-r from-red-600/22 to-white/[0.06] text-white border-red-500/40 border-l-2 border-l-[#FF2A2A] shadow-lg'
                      : 'text-white/65 hover:text-white hover:bg-white/[0.05] border-transparent'
                    }`}
                >
                  <span className="flex items-center gap-2">
                    <span className={`font-mono text-[10px] shrink-0 ${isActive ? 'text-[#FF4D4D]' : 'text-white/35'}`}>
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <Icon size={15} className={isActive ? 'text-[#FF2A2A]' : 'text-white/50'} />
                    <span className="whitespace-nowrap">{tab.label}</span>
                  </span>
                  {typeof (tab as any).badge === 'number' && (tab as any).badge > 0 && (
                    <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded-full bg-red-600/25 text-red-300 border border-red-500/35">
                      {(tab as any).badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Role & Tier Summary + Back Footer */}
        <div className="p-3.5 border-t border-white/[0.08] space-y-2.5 shrink-0">
          <div className="hidden lg:block space-y-1.5 px-1">
            <div className="flex items-center justify-between text-[10px] font-mono">
              <span className="text-white/45">ROLE</span>
              <span className="text-amber-300 font-bold uppercase">{ROLE_LABELS[role]?.[lang] || role}</span>
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono">
              <span className="text-white/45">PLAN</span>
              <span className={planTier === 'workforce_safety_pro' ? 'text-emerald-300 font-bold' : 'text-white/75 font-bold'}>
                {planTier === 'workforce_safety_pro' ? 'PROFESSIONAL' : 'ESSENTIAL'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onBackHome}
            className="w-full px-3 py-2 rounded-xl text-xs font-semibold text-white/75 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 transition text-center cursor-pointer"
          >
            ← {lang === 'bm' ? 'Kembali ke Dashboard' : 'Back to Dashboard'}
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT COLUMN */}
      <div className="min-w-0 flex flex-col min-h-screen">
        {/* FLUSH STICKY WORKSPACE HEADER */}
        <div className="sticky top-0 z-30 bg-[#04060B]/80 backdrop-blur-xl border-b border-white/[0.08] px-5 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-mono uppercase font-black px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                {ROLE_LABELS[role]?.[lang] || role}
              </span>
              <span
                className={`text-[10px] font-mono uppercase font-bold px-2.5 py-0.5 rounded-full ${planTier === 'workforce_safety_pro'
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'bg-white/10 text-white/70 border border-white/15'
                  }`}
              >
                {planTier === 'workforce_safety_pro' ? 'Professional' : 'Essential'}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-display font-extrabold text-white truncate">
              {activeNavItem.label} / <span className="text-white/65 font-semibold">{activeOrg?.name || 'Portal'}</span>
            </h1>
          </div>

          <button
            type="button"
            onClick={() => loadOrgData(selectedOrgId)}
            className="liquid-glass-pill hover:bg-white/10 text-white/85 font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer transition"
          >
            <RefreshCw size={13} className={isLoadingDashboard ? 'animate-spin' : ''} />
            <span>{lang === 'bm' ? 'Muat Semula' : 'Refresh'}</span>
          </button>
        </div>

        <div className="flex-1 w-full max-w-[1440px] mx-auto p-5 sm:p-8 space-y-6">

          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Sentinel 6-Cell Hairline Telemetry Bar */}
              <div className="sentinel-card rounded-3xl overflow-hidden grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08]">
                <div className="p-4 sm:p-5">
                  <div className="flex items-center justify-between text-white/45 mb-2">
                    <span className="text-[10px] font-mono uppercase">01 {lang === 'bm' ? 'Pekerja' : 'Workforce'}</span>
                    <Users size={14} className="text-white/45" />
                  </div>
                  <p className="text-3xl font-display font-extrabold text-white tabular-nums">{kpis.totalWorkforce}</p>
                </div>
                <div className="p-4 sm:p-5">
                  <div className="flex items-center justify-between text-white/45 mb-2">
                    <span className="text-[10px] font-mono uppercase">02 {lang === 'bm' ? 'Tapak Aktif' : 'Active Sites'}</span>
                    <MapPin size={14} className="text-white/45" />
                  </div>
                  <p className="text-3xl font-display font-extrabold text-white tabular-nums">{kpis.activeSites}</p>
                </div>
                <div className="p-4 sm:p-5 bg-emerald-500/[0.03]">
                  <div className="flex items-center justify-between text-emerald-300/70 mb-2">
                    <span className="text-[10px] font-mono uppercase">03 {lang === 'bm' ? 'Kesediaan' : 'Readiness'}</span>
                    <ShieldCheck size={14} className="text-emerald-400" />
                  </div>
                  <p className="text-3xl font-display font-extrabold text-emerald-400 tabular-nums">{kpis.readinessPct}%</p>
                </div>
                <div className="p-4 sm:p-5 bg-amber-500/[0.03]">
                  <div className="flex items-center justify-between text-amber-300/75 mb-2">
                    <span className="text-[10px] font-mono uppercase">04 {lang === 'bm' ? 'Belum Disemak' : 'Pending'}</span>
                    <AlertTriangle size={14} className="text-amber-300" />
                  </div>
                  <p className="text-3xl font-display font-extrabold text-amber-300 tabular-nums">{kpis.pendingReportsCount}</p>
                </div>
                <div className="p-4 sm:p-5">
                  <div className="flex items-center justify-between text-white/45 mb-2">
                    <span className="text-[10px] font-mono uppercase">05 {lang === 'bm' ? 'Tindakan' : 'Actions'}</span>
                    <Clock size={14} className="text-white/55" />
                  </div>
                  <p className="text-3xl font-display font-extrabold text-white tabular-nums">{kpis.openActionsCount ?? 0}</p>
                </div>
                <div className={`p-4 sm:p-5 ${(kpis.overdueActionsCount ?? 0) > 0 ? 'bg-red-950/35' : ''}`}>
                  <div className="flex items-center justify-between text-red-300/80 mb-2">
                    <span className="text-[10px] font-mono uppercase">06 {lang === 'bm' ? 'Lewat Tempoh' : 'Overdue'}</span>
                    <Activity size={14} className="text-red-400" />
                  </div>
                  <p className="text-3xl font-display font-extrabold text-red-400 tabular-nums">{kpis.overdueActionsCount ?? 0}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="liquid-glass rounded-3xl border border-white/15 p-5 space-y-3">
                  <h3 className="text-sm font-black text-white flex items-center gap-2">
                    <ShieldCheck size={16} className="text-emerald-400" />
                    <span>{lang === 'bm' ? 'Kemajuan Persediaan Syarikat' : 'Onboarding Readiness'}</span>
                  </h3>
                  <div className="space-y-2 text-xs">
                    {[
                      { done: onboarding.hasOrgDetails, label: lang === 'bm' ? 'Profil organisasi disahkan' : 'Organization profile verified' },
                      { done: onboarding.hasSites, label: lang === 'bm' ? 'Tapak projek pertama dicipta' : 'First project site created' },
                      { done: onboarding.hasSafetyTeam, label: lang === 'bm' ? 'Pegawai keselamatan / penyelia dijemput' : 'Safety officers / supervisors invited' },
                      { done: onboarding.hasWorkers, label: lang === 'bm' ? 'Pekerja didaftarkan ke tapak' : 'Workers registered to site' },
                      { done: onboarding.hasActivatedQr, label: lang === 'bm' ? 'Pelekat QR kecemasan diaktifkan' : 'Emergency QR stickers activated' },
                    ].map((step, i) => (
                      <div key={i} className="flex items-center gap-2.5 text-white/80">
                        {step.done ? (
                          <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />
                        ) : (
                          <Circle size={15} className="text-white/25 shrink-0" />
                        )}
                        <span className={step.done ? 'text-white' : 'text-white/50'}>{step.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-2 liquid-glass rounded-3xl border border-white/15 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-white">
                      {lang === 'bm' ? 'Status Tapak Semasa' : 'Site Health Overview'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('sites')}
                      className="text-xs font-bold text-amber-300 hover:underline cursor-pointer"
                    >
                      {lang === 'bm' ? 'Urus Tapak →' : 'Manage Sites →'}
                    </button>
                  </div>
                  {sites.length === 0 ? (
                    <p className="text-xs text-white/50 py-6 text-center">
                      {lang === 'bm' ? 'Tiada tapak dicipta lagi.' : 'No sites created yet.'}
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {sites.slice(0, 6).map((site) => (
                        <div
                          key={site.id}
                          onClick={() => setActiveTab('sites')}
                          className="rounded-2xl bg-white/5 border border-white/10 hover:border-white/25 p-3.5 cursor-pointer transition space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-white text-xs truncate">{site.name}</span>
                            <span className="text-[10px] font-mono text-white/50">{site.site_code}</span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] font-mono text-white/65">
                            <span>{site.worker_count ?? 0} workers</span>
                            <span className="text-emerald-400">{site.readiness_pct ?? 0}% ready</span>
                            <span className="text-amber-300">{site.pending_reports_count ?? 0} pending</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SITES TAB */}
          {activeTab === 'sites' && (
            <SitesSection
              orgId={selectedOrgId}
              orgName={activeOrg?.name || ''}
              planTier={planTier}
              role={role}
              sites={sites}
              lang={lang}
              showToast={showToast}
              onRefresh={() => loadOrgData(selectedOrgId)}
              onSelectSiteWorkers={(sid) => {
                setSiteFilter(sid);
                setActiveTab('workers');
              }}
              onSelectSiteReports={(sid) => {
                setSiteFilter(sid);
                setActiveTab('reports');
              }}
            />
          )}

          {/* WORKFORCE TAB */}
          {activeTab === 'workers' && (
            <WorkforceRosterSection
              orgId={selectedOrgId}
              role={role}
              workers={workers}
              sites={sites}
              siteFilter={siteFilter}
              onSiteFilterChange={setSiteFilter}
              lang={lang}
              showToast={showToast}
              onRefresh={() => loadOrgData(selectedOrgId)}
            />
          )}

          {/* SAFETY REPORTS TAB */}
          {activeTab === 'reports' && (
            planTier !== 'workforce_safety_pro' ? (
              <div className="liquid-glass rounded-3xl border border-amber-500/30 p-8 text-center space-y-4 max-w-xl mx-auto">
                <Lock size={30} className="mx-auto text-amber-400" />
                <h3 className="text-xl font-black text-white">
                  {lang === 'bm' ? 'Naik Taraf ke JAGA Workforce Professional' : 'Upgrade to JAGA Workforce Professional'}
                </h3>
                <p className="text-xs text-white/70 leading-relaxed">
                  {lang === 'bm'
                    ? 'Organisasi ini kini berada pada pelan Essential (identiti QR & registri tapak). Pelan Professional (RM3,000 / tahun pada Pelan 12 Bulan, persediaan RM0, 50 pelekat QR percuma; atau RM2,050 pada Pelan 6 Bulan) membuka Daftar Insiden & Nyaris Kemalangan, bukti foto, dan pengesahan pegawai keselamatan.'
                    : 'This organization is currently on Essential (QR identity & site registry). Professional (RM3,000 / year on 12-Month Plan with RM0 setup and 50 free QR stickers; or RM2,050 on 6-Month Plan) unlocks the Incident & Near-Miss Register, photo evidence, and Safety Officer verification workflows.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <a
                    href="https://wa.me/601171113184?text=Hello%20JAGA%20Technologies%2C%20we%20would%20like%20to%20upgrade%20to%20JAGA%20Workforce%20Professional."
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-5 py-2.5 rounded-full bg-white text-slate-950 font-bold text-xs hover:bg-white/90 transition"
                  >
                    {lang === 'bm' ? 'Mohon Sebut Harga Naik Taraf' : 'Request Upgrade Quotation'}
                  </a>
                  <a
                    href="mailto:business@jagamy.com?subject=JAGA%20Workforce%20Professional%20Upgrade%20Enquiry"
                    className="px-5 py-2.5 rounded-full bg-white/5 border border-white/15 text-white/80 hover:text-white text-xs font-mono transition"
                  >
                    business@jagamy.com
                  </a>
                </div>
              </div>
            ) : (
              <SafetyReportsSection
                orgId={selectedOrgId}
                role={role}
                sites={sites}
                workers={workers.map((w) => ({ id: w.id, full_name: w.full_name, current_site_id: w.current_site_id }))}
                members={members}
                siteFilter={siteFilter}
                onSiteFilterChange={setSiteFilter}
                lang={lang}
                showToast={showToast}
                onReportUpdated={() => loadOrgData(selectedOrgId)}
                onNavigateToActions={() => setActiveTab('actions')}
              />
            )
          )}

          {/* CORRECTIVE ACTIONS (CAPA) TAB */}
          {activeTab === 'actions' && (
            planTier !== 'workforce_safety_pro' ? (
              <div className="liquid-glass rounded-3xl border border-amber-500/30 p-8 text-center space-y-4 max-w-xl mx-auto">
                <Lock size={30} className="mx-auto text-amber-400" />
                <h3 className="text-xl font-black text-white">
                  {lang === 'bm' ? 'Naik Taraf ke JAGA Workforce Professional' : 'Upgrade to JAGA Workforce Professional'}
                </h3>
                <p className="text-xs text-white/70 leading-relaxed">
                  {lang === 'bm'
                    ? 'Modul Tugasan Keselamatan & Tindakan Pembetulan tersedia dalam pelan Professional (RM3,000 / tahun pada Pelan 12 Bulan, atau RM2,050 pada Pelan 6 Bulan) untuk menjejak tugasan pembaikan, bukti gambar dan tarikh akhir.'
                    : 'Safety Tasks & Corrective Actions require JAGA Workforce Professional (RM3,000 / year on 12-Month Plan, or RM2,050 on 6-Month Plan) to assign fixes, collect completion evidence, and verify closure.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <a
                    href="https://wa.me/601171113184?text=Hello%20JAGA%20Technologies%2C%20we%20would%20like%20to%20upgrade%20to%20JAGA%20Workforce%20Professional."
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-5 py-2.5 rounded-full bg-white text-slate-950 font-bold text-xs hover:bg-white/90 transition"
                  >
                    {lang === 'bm' ? 'Mohon Sebut Harga Naik Taraf' : 'Request Upgrade Quotation'}
                  </a>
                  <a
                    href="mailto:business@jagamy.com?subject=JAGA%20Workforce%20Professional%20Upgrade%20Enquiry"
                    className="px-5 py-2.5 rounded-full bg-white/5 border border-white/15 text-white/80 hover:text-white text-xs font-mono transition"
                  >
                    business@jagamy.com
                  </a>
                </div>
              </div>
            ) : (
              <CorrectiveActionsSection
                orgId={selectedOrgId}
                role={role}
                sites={sites}
                siteFilter={siteFilter}
                onSiteFilterChange={setSiteFilter}
                lang={lang}
                showToast={showToast}
                onActionUpdated={() => loadOrgData(selectedOrgId)}
              />
            )
          )}

          {/* INTELLIGENCE & MONTHLY REPORTS TAB */}
          {activeTab === 'intelligence' && canViewSafetyIntelligence(role) && (
            planTier !== 'workforce_safety_pro' ? (
              <div className="liquid-glass rounded-3xl border border-amber-500/30 p-8 text-center space-y-4 max-w-xl mx-auto">
                <Lock size={30} className="mx-auto text-amber-400" />
                <h3 className="text-xl font-black text-white">
                  {lang === 'bm' ? 'Naik Taraf ke JAGA Workforce Professional' : 'Upgrade to JAGA Workforce Professional'}
                </h3>
                <p className="text-xs text-white/70 leading-relaxed">
                  {lang === 'bm'
                    ? 'Modul Analitik Keselamatan Tapak & Laporan Keselamatan PDF Bulanan tersedia dalam pelan Professional (RM3,000 / tahun pada Pelan 12 Bulan, atau RM2,050 pada Pelan 6 Bulan).'
                    : 'Site Safety Intelligence and Monthly Safety PDF Reports require JAGA Workforce Professional (RM3,000 / year on 12-Month Plan, or RM2,050 on 6-Month Plan).'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <a
                    href="https://wa.me/601171113184?text=Hello%20JAGA%20Technologies%2C%20we%20would%20like%20to%20upgrade%20to%20JAGA%20Workforce%20Professional."
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-5 py-2.5 rounded-full bg-white text-slate-950 font-bold text-xs hover:bg-white/90 transition"
                  >
                    {lang === 'bm' ? 'Mohon Sebut Harga Naik Taraf' : 'Request Upgrade Quotation'}
                  </a>
                  <a
                    href="mailto:business@jagamy.com?subject=JAGA%20Workforce%20Professional%20Upgrade%20Enquiry"
                    className="px-5 py-2.5 rounded-full bg-white/5 border border-white/15 text-white/80 hover:text-white text-xs font-mono transition"
                  >
                    business@jagamy.com
                  </a>
                </div>
              </div>
            ) : (
              <SafetyIntelligenceSection
                orgId={selectedOrgId}
                role={role}
                sites={sites}
                siteFilter={siteFilter}
                onSiteFilterChange={setSiteFilter}
                lang={lang}
                showToast={showToast}
              />
            )
          )}

          {/* TEAM & ROLES TAB */}
          {activeTab === 'team' && canManageOrgMembers(role) && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <form onSubmit={handleInviteMember} className="liquid-glass rounded-3xl border border-white/15 p-5 space-y-4 h-fit">
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <Plus size={16} className="text-red-400" />
                  <span>{lang === 'bm' ? 'Tambah Ahli Pasukan' : 'Grant Team Access'}</span>
                </h3>
                <div>
                  <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                    {lang === 'bm' ? 'Emel Akaun JAGA *' : 'JAGA Account Email *'}
                  </label>
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="safety@company.com"
                    className="w-full rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase text-white/60 mb-1">
                    {lang === 'bm' ? 'Peranan *' : 'Role *'}
                  </label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as OrgMemberRole)}
                    className="w-full rounded-xl bg-slate-950 border border-white/15 px-3 py-2 text-xs text-white"
                  >
                    {ORG_MEMBER_ROLES.filter((r) => role === 'company_owner' || r !== 'company_owner').map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r][lang]}
                      </option>
                    ))}
                  </select>
                </div>
                {inviteRole !== 'company_owner' && sites.length > 0 && (
                  <div>
                    <label className="block text-[11px] font-mono uppercase text-white/60 mb-1.5">
                      {lang === 'bm' ? 'Skop Tapak Dibenarkan' : 'Allowed Sites'}
                    </label>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {sites.map((s) => (
                        <label key={s.id} className="flex items-center gap-2 text-xs text-white/80 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={inviteSiteIds.includes(s.id)}
                            onChange={(e) =>
                              setInviteSiteIds((prev) =>
                                e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id)
                              )
                            }
                          />
                          <span>{s.name} ({s.site_code})</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
                <button
                  type="submit"
                  disabled={isInviting}
                  className="w-full bg-red-600 hover:bg-red-500 text-white font-bold text-xs py-2.5 rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {isInviting ? (lang === 'bm' ? 'Menyimpan...' : 'Saving...') : (lang === 'bm' ? 'Simpan Akses Ahli' : 'Assign Member Role')}
                </button>
              </form>

              <div className="lg:col-span-2 liquid-glass rounded-3xl border border-white/15 p-5 space-y-3">
                <h3 className="text-base font-black text-white">
                  {lang === 'bm' ? 'Senarai Pengurusan & Pegawai Tapak' : 'Authorized Company Team'}
                </h3>
                {members.length === 0 ? (
                  <p className="text-xs text-white/50 py-6 text-center">No members assigned yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {members.map((m) => (
                      <div key={m.id} className="rounded-2xl bg-white/5 border border-white/10 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="font-bold text-white">{m.users?.full_name || m.users?.email}</p>
                          <p className="text-[11px] font-mono text-white/50">{m.users?.email}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 font-bold text-[11px]">
                            {ROLE_LABELS[m.role]?.[lang] || m.role}
                          </span>
                          <span className="text-[11px] font-mono text-white/55">
                            {m.role === 'company_owner'
                              ? (lang === 'bm' ? 'Semua tapak' : 'All sites')
                              : `${m.site_ids.length} site(s)`}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
