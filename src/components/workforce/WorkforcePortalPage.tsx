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
import { CountUp } from '../reactbits';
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
      <div className="min-h-screen w-full swiss-paper-canvas swiss-ambient-wash text-[#52525B] flex items-center justify-center px-4 py-16 text-sm font-mono uppercase tracking-wider">
        {lang === 'bm' ? 'Memuatkan Portal Keselamatan Pekerja...' : 'Loading JAGA Workforce Safety Portal...'}
      </div>
    );
  }

  if (orgs.length === 0) {
    return (
      <div className="min-h-screen w-full swiss-paper-canvas swiss-ambient-wash flex items-center justify-center px-4 py-16">
        <div className="max-w-xl w-full swiss-acrylic-glass-strong rounded-3xl p-8 text-center space-y-4">
          <Building2 size={36} className="mx-auto text-[#B45309]" />
          <h2 className="text-2xl font-display font-black text-[#111113]">
            {lang === 'bm' ? 'Tiada Akses Organisasi B2B' : 'No B2B Organization Access Yet'}
          </h2>
          <p className="text-xs text-[#52525B] leading-relaxed">
            {lang === 'bm'
              ? 'Akaun anda belum dipautkan kepada mana-mana syarikat di JAGA Workforce. Minta Pemilik Syarikat atau Pentadbir JAGA menjemput emel anda.'
              : 'Your account has not been assigned to any organization in JAGA Workforce yet. Ask your Company Owner or JAGA Admin to add your email.'}
          </p>
          <button
            type="button"
            onClick={onBackHome}
            className="bg-[#111113] hover:bg-[#27272A] text-[#F5F3EE] font-bold text-xs px-6 py-2.5 rounded-full cursor-pointer transition"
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
    <div className="min-h-screen w-full swiss-paper-canvas swiss-ambient-wash text-[#111113] flex flex-col">
      {/* Tier 1: Sticky Frosted Daylight Architectural Masthead */}
      <header className="sticky top-0 z-30 swiss-nav-glass text-[#111113]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <img
              src="/logo.png"
              alt="jagamy Logo"
              className="h-8 w-auto object-contain shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-display font-black tracking-tight text-[#111113] whitespace-nowrap">
                  JAGA <span className="text-[#DC1E28]">WORKFORCE</span>
                </span>
                <span className="text-[9px] font-mono uppercase font-black px-2 py-0.5 rounded-full bg-[#111113] text-[#F5F3EE] whitespace-nowrap">
                  {ROLE_LABELS[role]?.[lang] || role}
                </span>
                <span
                  className={`text-[9px] font-mono uppercase font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${planTier === 'workforce_safety_pro'
                    ? 'bg-emerald-600/12 text-[#047857] border border-emerald-700/20'
                    : 'bg-white/80 text-[#52525B] border border-[#111113]/12'
                    }`}
                >
                  {planTier === 'workforce_safety_pro' ? 'PRO' : 'ESSENTIAL'}
                </span>
              </div>
              <p className="text-[10px] font-mono text-[#52525B] truncate hidden sm:block mt-0.5">
                {activeNavItem.label} / {activeOrg?.name || 'Portal'}
              </p>
            </div>

            {orgs.length > 1 ? (
              <select
                value={selectedOrgId}
                onChange={(e) => {
                  setSelectedOrgId(e.target.value);
                  window.history.pushState({}, '', `/workforce/${e.target.value}`);
                }}
                className="rounded-full swiss-input-light px-3.5 py-1.5 text-xs font-bold cursor-pointer max-w-[200px]"
              >
                {orgs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="hidden md:inline-block rounded-full bg-white/80 border border-[#111113]/12 px-3 py-1 text-xs font-bold text-[#111113] truncate max-w-[200px]">
                {activeOrg?.name || 'Organization Portal'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadOrgData(selectedOrgId)}
              className="swiss-acrylic-glass hover:bg-white text-[#111113] font-bold text-xs px-3.5 py-1.5 rounded-full flex items-center gap-1.5 cursor-pointer transition"
            >
              <RefreshCw size={13} className={isLoadingDashboard ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">{lang === 'bm' ? 'Muat Semula' : 'Refresh'}</span>
            </button>

            <button
              type="button"
              onClick={onBackHome}
              className="bg-[#111113] hover:bg-[#27272A] text-[#F5F3EE] font-bold text-xs px-4 py-1.5 rounded-full transition cursor-pointer whitespace-nowrap"
            >
              ← {lang === 'bm' ? 'Dashboard' : 'Dashboard'}
            </button>
          </div>
        </div>

        {/* Tier 2: Full-Width Architectural Numbered Index Strip */}
        <div className="bg-[#EFECE4]/90 border-t border-[#111113]/10">
          <nav className="max-w-[1440px] mx-auto px-4 sm:px-8 flex items-center gap-1 overflow-x-auto">
            {navTabs.map((tab, idx) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`relative px-3.5 py-3 text-xs flex items-center gap-2 transition shrink-0 whitespace-nowrap border-b-2 cursor-pointer ${isActive
                    ? 'border-[#DC1E28] text-[#111113] font-black'
                    : 'border-transparent text-[#52525B] hover:text-[#111113] font-semibold'
                    }`}
                >
                  <span className={`font-mono text-[10px] shrink-0 ${isActive ? 'text-[#DC1E28]' : 'text-[#71717A]'}`}>
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <Icon size={14} className={isActive ? 'text-[#DC1E28]' : 'text-[#52525B]'} />
                  <span>{tab.label}</span>
                  {typeof (tab as any).badge === 'number' && (tab as any).badge > 0 && (
                    <span className="text-[10px] font-mono font-black px-1.5 py-0.5 rounded-full bg-[#DC1E28] text-white leading-none">
                      {(tab as any).badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Tier 3: Daylight Main Workspace Surface */}
      <div className="swiss-workspace-surface flex-1 w-full">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">

          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* 6-Cell Swiss Architectural Telemetry Rail */}
              <div className="swiss-acrylic-glass-strong rounded-[24px] overflow-hidden grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[#111113]/10">
                <div className="p-4 sm:p-5">
                  <div className="flex items-center justify-between text-[#52525B] mb-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider">01 {lang === 'bm' ? 'Pekerja' : 'Workforce'}</span>
                    <Users size={14} className="text-[#71717A]" />
                  </div>
                  <p className="text-3xl font-display font-extrabold text-white tabular-nums"><CountUp to={kpis.totalWorkforce} duration={0.9} /></p>
                </div>
                <div className="p-4 sm:p-5">
                  <div className="flex items-center justify-between text-[#52525B] mb-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider">02 {lang === 'bm' ? 'Tapak Aktif' : 'Active Sites'}</span>
                    <MapPin size={14} className="text-[#71717A]" />
                  </div>
                  <p className="text-3xl font-display font-extrabold text-white tabular-nums"><CountUp to={kpis.activeSites} duration={0.9} /></p>
                </div>
                <div className="p-4 sm:p-5 bg-emerald-600/[0.04]">
                  <div className="flex items-center justify-between text-[#047857] mb-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider">03 {lang === 'bm' ? 'Kesediaan' : 'Readiness'}</span>
                    <ShieldCheck size={14} className="text-[#047857]" />
                  </div>
                  <p className="text-3xl font-display font-extrabold text-emerald-400 tabular-nums"><CountUp to={kpis.readinessPct} suffix="%" duration={0.9} /></p>
                </div>
                <div className="p-4 sm:p-5 bg-amber-500/[0.05]">
                  <div className="flex items-center justify-between text-[#B45309] mb-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider">04 {lang === 'bm' ? 'Belum Disemak' : 'Pending'}</span>
                    <AlertTriangle size={14} className="text-[#B45309]" />
                  </div>
                  <p className="text-3xl font-display font-extrabold text-amber-300 tabular-nums"><CountUp to={kpis.pendingReportsCount} duration={0.9} /></p>
                </div>
                <div className="p-4 sm:p-5">
                  <div className="flex items-center justify-between text-[#52525B] mb-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider">05 {lang === 'bm' ? 'Tindakan' : 'Actions'}</span>
                    <Clock size={14} className="text-[#71717A]" />
                  </div>
                  <p className="text-3xl font-display font-extrabold text-white tabular-nums"><CountUp to={kpis.openActionsCount ?? 0} duration={0.9} /></p>
                </div>
                <div className={`p-4 sm:p-5 ${(kpis.overdueActionsCount ?? 0) > 0 ? 'bg-[#DC1E28]/[0.06]' : ''}`}>
                  <div className="flex items-center justify-between text-[#DC1E28] mb-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider">06 {lang === 'bm' ? 'Lewat Tempoh' : 'Overdue'}</span>
                    <Activity size={14} className="text-[#DC1E28]" />
                  </div>
                  <p className="text-3xl font-display font-extrabold text-red-400 tabular-nums"><CountUp to={kpis.overdueActionsCount ?? 0} duration={0.9} /></p>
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
                    href="mailto:jagamybiz@gmail.com?subject=JAGA%20Workforce%20Professional%20Upgrade%20Enquiry"
                    className="px-5 py-2.5 rounded-full bg-white/5 border border-white/15 text-white/80 hover:text-white text-xs font-mono transition"
                  >
                    jagamybiz@gmail.com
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
                    href="mailto:jagamybiz@gmail.com?subject=JAGA%20Workforce%20Professional%20Upgrade%20Enquiry"
                    className="px-5 py-2.5 rounded-full bg-white/5 border border-white/15 text-white/80 hover:text-white text-xs font-mono transition"
                  >
                    jagamybiz@gmail.com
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
                    href="mailto:jagamybiz@gmail.com?subject=JAGA%20Workforce%20Professional%20Upgrade%20Enquiry"
                    className="px-5 py-2.5 rounded-full bg-white/5 border border-white/15 text-white/80 hover:text-white text-xs font-mono transition"
                  >
                    jagamybiz@gmail.com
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
