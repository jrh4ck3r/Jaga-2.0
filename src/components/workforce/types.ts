import type {
  CorrectiveActionPriority,
  CorrectiveActionStatus,
  OrgMemberRole,
  OrgPlanTier,
  RootCauseCategory,
  SafetyReportCategory,
  SafetyReportSeverity,
  SafetyReportStatus,
  SiteStatus,
} from '../../../shared/workforceSafety';

export type {
  CorrectiveActionPriority,
  CorrectiveActionStatus,
  OrgMemberRole,
  OrgPlanTier,
  RootCauseCategory,
  SafetyReportCategory,
  SafetyReportSeverity,
  SafetyReportStatus,
  SiteStatus,
};

export interface PortalOrganization {
  id: string;
  name: string;
  registration_number?: string | null;
  category: string;
  plan_tier: OrgPlanTier;
  status: string;
  member_role: OrgMemberRole;
  access_mode: 'org_member' | 'platform_admin';
}

export interface OrganizationSite {
  id: string;
  organization_id: string;
  site_code: string;
  name: string;
  address?: string | null;
  description?: string | null;
  project_manager_name?: string | null;
  project_manager_phone?: string | null;
  status: SiteStatus;
  start_date?: string | null;
  expected_end_date?: string | null;
  report_access_code: string;
  worker_count?: number;
  qr_activated_count?: number;
  readiness_pct?: number;
  pending_reports_count?: number;
  verified_reports_month_count?: number;
  open_actions_count?: number;
  overdue_actions_count?: number;
  created_at: string;
}

export interface OrganizationMember {
  id: string;
  organization_id: string;
  user_id: string;
  role: OrgMemberRole;
  status: 'invited' | 'active' | 'suspended';
  site_ids: string[];
  users?: {
    id: string;
    full_name: string;
    email: string;
    phone: string;
  };
}

export const ROLE_LABELS: Record<OrgMemberRole, { en: string; bm: string }> = {
  company_owner: { en: 'Company Owner', bm: 'Pemilik Syarikat' },
  safety_manager: { en: 'Safety Manager', bm: 'Pengurus Keselamatan' },
  site_safety_officer: { en: 'Site Safety Officer', bm: 'Pegawai Keselamatan Tapak' },
  site_supervisor: { en: 'Site Supervisor', bm: 'Penyelia Tapak' },
  worker: { en: 'Worker', bm: 'Pekerja' },
};

export const CATEGORY_LABELS: Record<SafetyReportCategory, { en: string; bm: string }> = {
  accident_injury: { en: 'Accident / Injury', bm: 'Kemalangan / Kecederaan' },
  near_miss: { en: 'Near Miss', bm: 'Hampir Kemalangan' },
  unsafe_condition: { en: 'Unsafe Working Condition', bm: 'Keadaan Kerja Tidak Selamat' },
  equipment_hazard: { en: 'Equipment Hazard', bm: 'Bahaya Peralatan / Jentera' },
  fire_electrical: { en: 'Fire / Electrical Hazard', bm: 'Bahaya Kebakaran / Elektrik' },
  environmental: { en: 'Environmental Hazard', bm: 'Bahaya Alam Sekitar' },
  procedure_violation: { en: 'Safety Procedure Violation', bm: 'Pelanggaran Prosedur Keselamatan' },
  other: { en: 'Other Safety Concern', bm: 'Isu Keselamatan Lain' },
};

export const SEVERITY_LABELS: Record<SafetyReportSeverity, { en: string; bm: string }> = {
  low: { en: 'Low', bm: 'Rendah' },
  medium: { en: 'Medium', bm: 'Sederhana' },
  high: { en: 'High', bm: 'Tinggi' },
  critical: { en: 'Critical', bm: 'Kritikal' },
};

export const REPORT_STATUS_LABELS: Record<SafetyReportStatus, { en: string; bm: string }> = {
  submitted: { en: 'Submitted (Unverified)', bm: 'Dihantar (Belum Disahkan)' },
  under_review: { en: 'Under Officer Review', bm: 'Dalam Semakan Pegawai' },
  more_info_required: { en: 'More Info Required', bm: 'Maklumat Lanjut Diperlukan' },
  verified: { en: 'Verified', bm: 'Disahkan' },
  rejected: { en: 'Rejected', bm: 'Ditolak' },
  investigating: { en: 'Investigating', bm: 'Dalam Siasatan' },
  action_required: { en: 'Action Required', bm: 'Tindakan Diperlukan' },
  closed: { en: 'Closed', bm: 'Ditutup' },
};

export const ROOT_CAUSE_LABELS: Record<RootCauseCategory, { en: string; bm: string }> = {
  equipment_fault: { en: 'Equipment / Machinery Fault', bm: 'Kerosakan Peralatan / Jentera' },
  unsafe_condition: { en: 'Unsafe Site Condition', bm: 'Keadaan Tapak Tidak Selamat' },
  missing_ppe: { en: 'Missing / Improper PPE', bm: 'PPE Tidak Lengkap / Tidak Dipakai' },
  procedure_violation: { en: 'Procedure / SOP Violation', bm: 'Pelanggaran Prosedur / SOP' },
  training_gap: { en: 'Training / Competency Gap', bm: 'Kekurangan Latihan / Kompetensi' },
  housekeeping: { en: 'Housekeeping Issue', bm: 'Isu Kekemasan Tapak' },
  environmental: { en: 'Weather / Environmental', bm: 'Faktor Cuaca / Persekitaran' },
  other: { en: 'Other Root Cause', bm: 'Punca Lain' },
};

export const ACTION_PRIORITY_LABELS: Record<CorrectiveActionPriority, { en: string; bm: string }> = {
  low: { en: 'Low', bm: 'Rendah' },
  medium: { en: 'Medium', bm: 'Sederhana' },
  high: { en: 'High', bm: 'Tinggi' },
  critical: { en: 'Critical', bm: 'Kritikal' },
};

export const ACTION_STATUS_LABELS: Record<CorrectiveActionStatus, { en: string; bm: string }> = {
  open: { en: 'Open', bm: 'Terbuka' },
  assigned: { en: 'Assigned', bm: 'Ditugaskan' },
  in_progress: { en: 'In Progress', bm: 'Sedang Dijalankan' },
  submitted_for_verification: { en: 'Awaiting Officer Verification', bm: 'Menunggu Pengesahan Pegawai' },
  verified_complete: { en: 'Verified Complete', bm: 'Disahkan Selesai' },
};
