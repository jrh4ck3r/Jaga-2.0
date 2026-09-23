export interface User {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  is_admin?: boolean;
  pdpa_consent_at?: string;
  pdpa_consent_version?: string;
  pdpa_consent_lang?: 'bm' | 'en';
  emergency_contact_consent_at?: string;
  created_at: string;
}

export interface UserConsentRecord {
  id: string;
  user_id: string;
  consent_type: 'medical_profile_disclosure' | 'emergency_contacts_permission';
  consent_version: string;
  language: 'bm' | 'en';
  consented_at: string;
}

export interface VisibleFieldsConfig {
  blood_type: boolean;
  allergies: boolean;
  conditions: boolean;
  medications: boolean;
  organ_donor: boolean;
  contacts: boolean;
  medical_insurance?: boolean;
  vehicle_insurance?: boolean;
}

export interface Profile {
  id: string;
  user_id: string;
  profile_label?: string;
  blood_type: 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | 'Unknown';
  allergies: string;
  conditions: string;
  medications: string;
  language_preference: 'bm' | 'en';
  organ_donor: boolean;
  doctor_contact?: string;
  medical_insurance_provider?: string | null;
  medical_insurance_policy_number?: string | null;
  medical_insurance_hotline?: string | null;
  vehicle_insurance_provider?: string | null;
  vehicle_insurance_policy_number?: string | null;
  vehicle_insurance_hotline?: string | null;
  is_active?: boolean;
  is_hidden?: boolean;
  visible_fields?: VisibleFieldsConfig;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface EmergencyContact {
  id: string;
  profile_id: string;
  name: string;
  phone: string;
  relationship: string;
  priority_order: number; // 1, 2, 3
}

export interface Scan {
  id: string;
  profile_id: string;
  scanned_at: string;
  ip_address: string;
  user_agent: string;
  latitude?: number;
  longitude?: number;
  location_shared?: boolean;
  email_sent?: boolean;
  sms_sent: boolean;
}

export interface Sticker {
  id: string;
  pin?: string;
  status: 'unclaimed' | 'activated' | 'disabled';
  profile_id?: string;
  order_id?: string;
  activated_at?: string;
  created_at?: string;
}

export interface Order {
  id: string;
  user_id: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  status: 'pending' | 'paid' | 'shipped' | 'delivered' | 'cancelled';
  shipping_address: string;
  channel: string;
  created_at: string;
  updated_at: string;
  users?: { full_name: string; email: string; phone: string };
}

export interface Subscription {
  id: string;
  user_id: string;
  status: 'active' | 'past_due' | 'cancelled';
  current_period_end: string;
  phone_verified?: boolean;
  past_due_since?: string | null;
  profile_count?: number;
  monthly_amount?: number;
  created_at: string;
  updated_at: string;
  users?: { full_name: string; email: string; phone: string };
}

export interface AdminOverviewStats {
  totalUsers: number;
  totalProfiles: number;
  stickers: { total: number; unclaimed: number; activated: number; disabled: number };
  orders: { total: number; pending: number; paid: number; shipped: number; delivered: number; cancelled: number };
  subscriptions: { total: number; active: number; past_due: number; cancelled: number };
  scansLast7Days: number;
}

export interface LocalStorageState {
  users: Record<string, User>;
  profiles: Record<string, Profile>;
  contacts: Record<string, EmergencyContact[]>;
  scans: Scan[];
  consents?: Record<string, UserConsentRecord[]>;
  currentUser: User | null;
}
