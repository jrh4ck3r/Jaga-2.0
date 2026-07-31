export interface User {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  created_at: string;
}

export interface Profile {
  id: string;
  user_id: string;
  blood_type: 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | 'Unknown';
  allergies: string;
  conditions: string;
  medications: string;
  language_preference: 'bm' | 'en';
  organ_donor: boolean;
  doctor_contact?: string;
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
  sms_sent: boolean;
}

export interface LocalStorageState {
  users: Record<string, User>;
  profiles: Record<string, Profile>;
  contacts: Record<string, EmergencyContact[]>;
  scans: Scan[];
  currentUser: User | null;
}
