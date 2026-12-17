export type OrgPlanTier = 'workforce_qr' | 'workforce_safety_pro';

export type OrgMemberRole =
  | 'company_owner'
  | 'safety_manager'
  | 'site_safety_officer'
  | 'site_supervisor'
  | 'worker';

export type OrgMemberStatus = 'invited' | 'active' | 'suspended';

export type SiteStatus = 'active' | 'suspended' | 'completed';

export type WorkerEmploymentStatus = 'active' | 'suspended' | 'deactivated';

export type SafetyReportCategory =
  | 'accident_injury'
  | 'near_miss'
  | 'unsafe_condition'
  | 'equipment_hazard'
  | 'fire_electrical'
  | 'environmental'
  | 'procedure_violation'
  | 'other';

export type SafetyReportSeverity = 'low' | 'medium' | 'high' | 'critical';

export type SafetyReportStatus =
  | 'submitted'
  | 'under_review'
  | 'more_info_required'
  | 'verified'
  | 'rejected'
  | 'investigating'
  | 'action_required'
  | 'closed';

export type RootCauseCategory =
  | 'equipment_fault'
  | 'unsafe_condition'
  | 'missing_ppe'
  | 'procedure_violation'
  | 'training_gap'
  | 'housekeeping'
  | 'environmental'
  | 'other';

export type CorrectiveActionPriority = 'low' | 'medium' | 'high' | 'critical';

export type CorrectiveActionStatus =
  | 'open'
  | 'assigned'
  | 'in_progress'
  | 'submitted_for_verification'
  | 'verified_complete';

export const ROOT_CAUSE_CATEGORIES: RootCauseCategory[] = [
  'equipment_fault',
  'unsafe_condition',
  'missing_ppe',
  'procedure_violation',
  'training_gap',
  'housekeeping',
  'environmental',
  'other',
];

export const CORRECTIVE_ACTION_PRIORITIES: CorrectiveActionPriority[] = [
  'low',
  'medium',
  'high',
  'critical',
];

export const CORRECTIVE_ACTION_STATUSES: CorrectiveActionStatus[] = [
  'open',
  'assigned',
  'in_progress',
  'submitted_for_verification',
  'verified_complete',
];

export const ORG_PLAN_TIERS: OrgPlanTier[] = ['workforce_qr', 'workforce_safety_pro'];

export const ORG_MEMBER_ROLES: OrgMemberRole[] = [
  'company_owner',
  'safety_manager',
  'site_safety_officer',
  'site_supervisor',
  'worker',
];

export const SAFETY_REPORT_CATEGORIES: SafetyReportCategory[] = [
  'accident_injury',
  'near_miss',
  'unsafe_condition',
  'equipment_hazard',
  'fire_electrical',
  'environmental',
  'procedure_violation',
  'other',
];

export const SAFETY_REPORT_SEVERITIES: SafetyReportSeverity[] = [
  'low',
  'medium',
  'high',
  'critical',
];

export const VERIFIED_REPORT_STATUSES: readonly SafetyReportStatus[] = [
  'verified',
  'investigating',
  'action_required',
  'closed',
];

export const PENDING_REVIEW_REPORT_STATUSES: readonly SafetyReportStatus[] = [
  'submitted',
  'under_review',
  'more_info_required',
];

export const ALLOWED_EVIDENCE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const MAX_EVIDENCE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export function hasAllSiteAccess(role: OrgMemberRole): boolean {
  return role === 'company_owner';
}

export function canManageOrgMembers(role: OrgMemberRole): boolean {
  return role === 'company_owner' || role === 'safety_manager';
}

export function canManageSites(role: OrgMemberRole): boolean {
  return role === 'company_owner' || role === 'safety_manager';
}

export function canManageWorkforce(role: OrgMemberRole): boolean {
  return (
    role === 'company_owner' ||
    role === 'safety_manager' ||
    role === 'site_safety_officer' ||
    role === 'site_supervisor'
  );
}

export function canSubmitSafetyReports(role: OrgMemberRole): boolean {
  return (
    role === 'company_owner' ||
    role === 'safety_manager' ||
    role === 'site_safety_officer' ||
    role === 'site_supervisor' ||
    role === 'worker'
  );
}

export function canReviewSafetyReports(role: OrgMemberRole): boolean {
  return (
    role === 'company_owner' ||
    role === 'safety_manager' ||
    role === 'site_safety_officer'
  );
}

export function isVerifiedReportStatus(status: string | null | undefined): boolean {
  return !!status && VERIFIED_REPORT_STATUSES.includes(status as SafetyReportStatus);
}

export function isPendingReportStatus(status: string | null | undefined): boolean {
  return !!status && PENDING_REVIEW_REPORT_STATUSES.includes(status as SafetyReportStatus);
}

export function canCreateOrVerifyActions(role: OrgMemberRole): boolean {
  return (
    role === 'company_owner' ||
    role === 'safety_manager' ||
    role === 'site_safety_officer'
  );
}

export function canExecuteCorrectiveActions(role: OrgMemberRole): boolean {
  return (
    role === 'company_owner' ||
    role === 'safety_manager' ||
    role === 'site_safety_officer' ||
    role === 'site_supervisor'
  );
}

export function canViewSafetyIntelligence(role: OrgMemberRole): boolean {
  return (
    role === 'company_owner' ||
    role === 'safety_manager' ||
    role === 'site_safety_officer'
  );
}

export function canGenerateMonthlyReport(role: OrgMemberRole, scopeType: 'company' | 'site'): boolean {
  if (scopeType === 'company') {
    return role === 'company_owner' || role === 'safety_manager';
  }
  return (
    role === 'company_owner' ||
    role === 'safety_manager' ||
    role === 'site_safety_officer'
  );
}

export function canDeleteMonthlyReport(role: OrgMemberRole): boolean {
  return role === 'company_owner' || role === 'safety_manager';
}

export function isActionOpen(status: string | null | undefined): boolean {
  return !!status && status !== 'verified_complete';
}

export function isActionOverdue(
  action: { status?: string | null; due_date?: string | null },
  todayIsoDate: string = new Date().toISOString().slice(0, 10)
): boolean {
  if (!isActionOpen(action?.status)) return false;
  const due = String(action?.due_date || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) return false;
  return due < todayIsoDate;
}

export function canCloseSafetyReport(
  reportStatus: string | null | undefined,
  actions: Array<{ status?: string | null }>
): { allowed: boolean; openCount: number; reason?: string } {
  if (!reportStatus || !isVerifiedReportStatus(reportStatus)) {
    return {
      allowed: false,
      openCount: 0,
      reason: 'Only verified safety reports can be closed / Hanya laporan yang telah disahkan boleh ditutup',
    };
  }
  if (reportStatus === 'closed') {
    return {
      allowed: false,
      openCount: 0,
      reason: 'Report is already closed / Laporan telah ditutup',
    };
  }
  const openCount = (actions || []).filter((a) => isActionOpen(a.status)).length;
  if (openCount > 0) {
    return {
      allowed: false,
      openCount,
      reason: `Cannot close report while ${openCount} corrective action(s) remain unverified / Tidak boleh menutup laporan selagi ${openCount} tindakan pembetulan belum disahkan selesai`,
    };
  }
  return { allowed: true, openCount: 0 };
}

export interface PdpaSafeWorkerSummary {
  id: string;
  organization_id: string;
  full_name: string;
  employee_code: string | null;
  job_title: string | null;
  worker_phone: string | null;
  current_site_id: string | null;
  site_location: string | null;
  equipment_operated: string | null;
  vehicle_type: string | null;
  vehicle_plate: string | null;
  employment_status: WorkerEmploymentStatus;
  created_at: string;
  sticker: {
    id: string;
    pin: string;
    status: string;
    activated_at?: string | null;
  } | null;
  readiness: {
    hasQr: boolean;
    hasBloodType: boolean;
    hasEmergencyContact: boolean;
    hasPdpaConsent: boolean;
    isReady: boolean;
  };
}

/**
 * PDPA-compliant B2B company portal projection.
 * Deliberately excludes raw allergies, medical conditions, medications, doctor contacts,
 * and insurance policy numbers so managers see emergency readiness without accessing
 * sensitive health disclosures reserved for emergency QR scans (/s/:pin).
 */
export function buildPdpaSafeWorkerSummary(
  profile: {
    id: string;
    organization_id?: string | null;
    full_name?: string | null;
    profile_label?: string | null;
    employee_code?: string | null;
    job_title?: string | null;
    worker_phone?: string | null;
    current_site_id?: string | null;
    site_location?: string | null;
    equipment_operated?: string | null;
    vehicle_type?: string | null;
    vehicle_plate?: string | null;
    employment_status?: string | null;
    blood_type?: string | null;
    consent_recorded_at?: string | null;
    created_at?: string;
  },
  hasEmergencyContact: boolean,
  sticker: {
    id: string;
    pin: string;
    status: string;
    activated_at?: string | null;
  } | null
): PdpaSafeWorkerSummary {
  const hasQr = !!sticker && sticker.status === 'activated';
  const bloodType = (profile.blood_type || '').trim();
  const hasBloodType = bloodType.length > 0 && bloodType.toLowerCase() !== 'unknown';
  const hasPdpaConsent = !!profile.consent_recorded_at;
  const isReady = hasQr && hasEmergencyContact && hasPdpaConsent;

  const empStatus: WorkerEmploymentStatus =
    profile.employment_status === 'suspended' || profile.employment_status === 'deactivated'
      ? profile.employment_status
      : 'active';

  return {
    id: profile.id,
    organization_id: String(profile.organization_id || ''),
    full_name: (profile.full_name || profile.profile_label || 'Unnamed Worker').trim(),
    employee_code: profile.employee_code || null,
    job_title: profile.job_title || null,
    worker_phone: profile.worker_phone || null,
    current_site_id: profile.current_site_id || null,
    site_location: profile.site_location || null,
    equipment_operated: profile.equipment_operated || null,
    vehicle_type: profile.vehicle_type || null,
    vehicle_plate: profile.vehicle_plate || null,
    employment_status: empStatus,
    created_at: profile.created_at || '',
    sticker: sticker
      ? {
          id: sticker.id,
          pin: sticker.pin,
          status: sticker.status,
          activated_at: sticker.activated_at || null,
        }
      : null,
    readiness: {
      hasQr,
      hasBloodType,
      hasEmergencyContact,
      hasPdpaConsent,
      isReady,
    },
  };
}
