import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { User, Profile, EmergencyContact, Scan, Sticker, UserConsentRecord, LocalStorageState } from '../types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabasePublishableKey = 
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 
  import.meta.env.VITE_SUPABASE_ANON_KEY || 
  '';

// Check if keys are actually supplied and not just placeholders
export const isSupabaseConfigured = 
  supabaseUrl && 
  supabasePublishableKey && 
  !supabaseUrl.includes('placeholder') && 
  !supabaseUrl.includes('MY_SUPABASE_URL') &&
  supabaseUrl !== '';

let supabaseInstance: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!supabaseInstance) {
    supabaseInstance = createClient(supabaseUrl, supabasePublishableKey);
  }
  return supabaseInstance;
}

// Pre-populated local demo data
const DEFAULT_DEMO_USER_ID = 'demo-user-123';
const DEFAULT_DEMO_PROFILE_ID = 'demo-profile-789';

const defaultDemoUser: User = {
  id: DEFAULT_DEMO_USER_ID,
  full_name: 'Ahmad Ridzuan bin Kassim',
  phone: '+60123456789',
  email: 'ridzuan.kassim@example.com',
  created_at: new Date().toISOString()
};

const defaultDemoProfile: Profile = {
  id: DEFAULT_DEMO_PROFILE_ID,
  user_id: DEFAULT_DEMO_USER_ID,
  blood_type: 'O+',
  allergies: 'Penicillin, Ibuprofen (NSAIDs) - causes severe facial swelling and rash.',
  conditions: 'Asthma (uses inhaler daily), Mild Hypertension.',
  medications: 'Ventolin Inhaler (100mcg as needed), Amlodipine (5mg daily).',
  language_preference: 'bm',
  organ_donor: true,
  doctor_contact: 'Dr. Hazim (Klinik Kesihatan Kampung Baru) - +603-26914444',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString()
};

const defaultDemoContacts: EmergencyContact[] = [
  {
    id: 'contact-1',
    profile_id: DEFAULT_DEMO_PROFILE_ID,
    name: 'Siti Aminah (Isteri)',
    phone: '+60172345678',
    relationship: 'Wife',
    priority_order: 1
  },
  {
    id: 'contact-2',
    profile_id: DEFAULT_DEMO_PROFILE_ID,
    name: 'Kassim bin Ali (Bapa)',
    phone: '+60198765432',
    relationship: 'Father',
    priority_order: 2
  },
  {
    id: 'contact-3',
    profile_id: DEFAULT_DEMO_PROFILE_ID,
    name: 'Rahmat Kassim (Abang)',
    phone: '+60134445555',
    relationship: 'Brother',
    priority_order: 3
  }
];

// Initialize local storage if not existing
function getLocalStorageData(): LocalStorageState {
  const users = localStorage.getItem('jaga_users');
  const profiles = localStorage.getItem('jaga_profiles');
  const contacts = localStorage.getItem('jaga_contacts');
  const scans = localStorage.getItem('jaga_scans');
  const consents = localStorage.getItem('jaga_consents');
  const currentUser = localStorage.getItem('jaga_current_user');

  if (!users || !profiles || !contacts) {
    // Populate default demo data
    const initialUsers = { [DEFAULT_DEMO_USER_ID]: defaultDemoUser };
    const initialProfiles = { [DEFAULT_DEMO_PROFILE_ID]: defaultDemoProfile };
    const initialContacts = { [DEFAULT_DEMO_PROFILE_ID]: defaultDemoContacts };
    const initialScans: Scan[] = [];
    const initialConsents: Record<string, UserConsentRecord[]> = {};

    localStorage.setItem('jaga_users', JSON.stringify(initialUsers));
    localStorage.setItem('jaga_profiles', JSON.stringify(initialProfiles));
    localStorage.setItem('jaga_contacts', JSON.stringify(initialContacts));
    localStorage.setItem('jaga_scans', JSON.stringify(initialScans));
    localStorage.setItem('jaga_consents', JSON.stringify(initialConsents));
    localStorage.setItem('jaga_current_user', JSON.stringify(defaultDemoUser));

    return {
      users: initialUsers,
      profiles: initialProfiles,
      contacts: initialContacts,
      scans: initialScans,
      consents: initialConsents,
      currentUser: defaultDemoUser
    };
  }

  return {
    users: JSON.parse(users),
    profiles: JSON.parse(profiles),
    contacts: JSON.parse(contacts),
    scans: JSON.parse(scans || '[]'),
    consents: consents ? JSON.parse(consents) : {},
    currentUser: currentUser ? JSON.parse(currentUser) : null
  };
}

function saveLocalStorageData(data: LocalStorageState) {
  localStorage.setItem('jaga_users', JSON.stringify(data.users));
  localStorage.setItem('jaga_profiles', JSON.stringify(data.profiles));
  localStorage.setItem('jaga_contacts', JSON.stringify(data.contacts));
  localStorage.setItem('jaga_scans', JSON.stringify(data.scans));
  if (data.consents) {
    localStorage.setItem('jaga_consents', JSON.stringify(data.consents));
  }
  if (data.currentUser) {
    localStorage.setItem('jaga_current_user', JSON.stringify(data.currentUser));
  } else {
    localStorage.removeItem('jaga_current_user');
  }
}

// Unified Database and Auth actions
export const db = {
  // Authentication
  async getSessionUser(): Promise<User | null> {
    const supabase = getSupabase();
    if (supabase) {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        // Fetch custom user profile info
        const { data } = await supabase
          .from('users')
          .select('*')
          .eq('id', user.id)
          .single();
        if (data) return data as User;
        return {
          id: user.id,
          full_name: user.user_metadata.full_name || '',
          phone: user.phone || '',
          email: user.email || '',
          created_at: user.created_at
        };
      }
      return null;
    } else {
      const local = getLocalStorageData();
      return local.currentUser;
    }
  },

  async getAccessToken(): Promise<string | null> {
    const supabase = getSupabase();
    if (supabase) {
      const { data: { session } } = await supabase.auth.getSession();
      return session?.access_token || null;
    }
    return null;
  },

  async getAuthHeaders(): Promise<Record<string, string>> {
    const token = await this.getAccessToken();
    if (token) {
      return { 'Authorization': `Bearer ${token}` };
    }
    return {};
  },

  async signUp(
    email: string, 
    password: string, 
    fullName: string, 
    phone: string, 
    consentLang: 'bm' | 'en' = 'bm'
  ): Promise<{ user: User | null; error: string | null }> {
    const supabase = getSupabase();
    const now = new Date().toISOString();

    if (supabase) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
          }
        }
      });
      if (error) return { user: null, error: error.message };
      if (data.user) {
        const newUser: User = {
          id: data.user.id,
          auth_user_id: data.user.id,
          full_name: fullName,
          phone,
          email,
          pdpa_consent_at: now,
          pdpa_consent_version: '1.0',
          pdpa_consent_lang: consentLang,
          emergency_contact_consent_at: now,
          created_at: now
        };
        // Save to users table (upsert to handle trigger race conditions cleanly)
        const { error: insertError } = await supabase
          .from('users')
          .upsert(newUser, { onConflict: 'id' });
        if (insertError) console.error('Error upserting user to DB:', insertError);

        // Record explicit timestamped consents in user_consents table
        try {
          await supabase.from('user_consents').insert([
            {
              user_id: data.user.id,
              consent_type: 'medical_profile_disclosure',
              consent_version: '1.0',
              language: consentLang,
              consented_at: now
            },
            {
              user_id: data.user.id,
              consent_type: 'emergency_contacts_permission',
              consent_version: '1.0',
              language: consentLang,
              consented_at: now
            }
          ]);
        } catch (consentErr) {
          console.error('Error logging user consent record:', consentErr);
        }

        // Ensure profile exists (trigger handles creation, fallback check prevents duplicates)
        const { data: existingProfiles } = await supabase
          .from('profiles')
          .select('*')
          .eq('user_id', data.user.id);

        if (!existingProfiles || existingProfiles.length === 0) {
          const newProfileId = crypto.randomUUID();
          const newProfile: Profile = {
            id: newProfileId,
            user_id: data.user.id,
            blood_type: 'Unknown',
            allergies: '',
            conditions: '',
            medications: '',
            language_preference: consentLang,
            organ_donor: false,
            created_at: now,
            updated_at: now
          };
          await supabase.from('profiles').insert([newProfile]);
        }

        return { user: newUser, error: null };
      }
      return { user: null, error: 'Registration failed.' };
    } else {
      const local = getLocalStorageData();
      // Check if user already exists
      const exists = Object.values(local.users).some((u: any) => u.email === email);
      if (exists) return { user: null, error: 'Email sudah berdaftar / Email already registered.' };

      const newUserId = 'user-' + Math.random().toString(36).substr(2, 9);
      const newUser: User = {
        id: newUserId,
        full_name: fullName,
        phone,
        email,
        pdpa_consent_at: now,
        pdpa_consent_version: '1.0',
        pdpa_consent_lang: consentLang,
        emergency_contact_consent_at: now,
        created_at: now
      };

      const newProfileId = 'profile-' + Math.random().toString(36).substr(2, 9);
      const newProfile: Profile = {
        id: newProfileId,
        user_id: newUserId,
        blood_type: 'Unknown',
        allergies: '',
        conditions: '',
        medications: '',
        language_preference: consentLang,
        organ_donor: false,
        created_at: now,
        updated_at: now
      };

      local.users[newUserId] = newUser;
      local.profiles[newProfileId] = newProfile;
      local.contacts[newProfileId] = [];
      local.consents = local.consents || {};
      local.consents[newUserId] = [
        {
          id: 'consent-' + Math.random().toString(36).substr(2, 9),
          user_id: newUserId,
          consent_type: 'medical_profile_disclosure',
          consent_version: '1.0',
          language: consentLang,
          consented_at: now
        },
        {
          id: 'consent-' + Math.random().toString(36).substr(2, 9),
          user_id: newUserId,
          consent_type: 'emergency_contacts_permission',
          consent_version: '1.0',
          language: consentLang,
          consented_at: now
        }
      ];
      local.currentUser = newUser;
      saveLocalStorageData(local);

      return { user: newUser, error: null };
    }
  },

  async login(email: string, password: string): Promise<{ user: User | null; error: string | null }> {
    const supabase = getSupabase();
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
      });
      if (error) return { user: null, error: error.message };
      if (data.user) {
        const { data: dbUser } = await supabase
          .from('users')
          .select('*')
          .eq('id', data.user.id)
          .single();
        if (dbUser) return { user: dbUser as User, error: null };
        return {
          user: {
            id: data.user.id,
            full_name: data.user.user_metadata.full_name || '',
            phone: data.user.phone || '',
            email: data.user.email || '',
            created_at: data.user.created_at
          },
          error: null
        };
      }
      return { user: null, error: 'Login failed.' };
    } else {
      const local = getLocalStorageData();
      const user = Object.values(local.users).find((u: any) => u.email === email);
      if (user) {
        // Accept any password for local dev ease, but require matches in UI
        local.currentUser = user as User;
        saveLocalStorageData(local);
        return { user: user as User, error: null };
      }
      return { user: null, error: 'Email tidak ditemui. Gunakan email sebarang atau daftar akaun baru.' };
    }
  },

  async logout(): Promise<void> {
    const supabase = getSupabase();
    if (supabase) {
      await supabase.auth.signOut();
    } else {
      const local = getLocalStorageData();
      local.currentUser = null;
      saveLocalStorageData(local);
    }
  },

  async resetPassword(email: string): Promise<{ success: boolean; error: string | null }> {
    const supabase = getSupabase();
    if (supabase) {
      const redirectUrl = `${window.location.origin}/reset-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: redirectUrl
      });
      if (error) {
        return { success: false, error: error.message };
      }
      return { success: true, error: null };
    } else {
      // Local dev simulation
      return { success: true, error: null };
    }
  },

  async updatePassword(password: string): Promise<{ success: boolean; error: string | null }> {
    const supabase = getSupabase();
    if (supabase) {
      const { error } = await supabase.auth.updateUser({
        password
      });
      if (error) {
        return { success: false, error: error.message };
      }
      return { success: true, error: null };
    } else {
      // Local dev simulation
      return { success: true, error: null };
    }
  },

  // Profiles & Contacts
  async getProfileByUserId(userId: string): Promise<Profile | null> {
    const profiles = await this.getProfilesByUserId(userId);
    return profiles.length > 0 ? profiles[0] : null;
  },

  async getProfilesByUserId(userId: string): Promise<Profile[]> {
    const supabase = getSupabase();
    if (supabase) {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('created_at', { ascending: true });

      if (data && data.length > 0) return data as Profile[];

      // Auto-heal: Create initial profile for user if missing
      const newProfileId = crypto.randomUUID();
      const newProfile: Profile = {
        id: newProfileId,
        user_id: userId,
        profile_label: 'Me',
        blood_type: 'Unknown',
        allergies: '',
        conditions: '',
        medications: '',
        language_preference: 'bm',
        organ_donor: false,
        is_hidden: false,
        visible_fields: {
          blood_type: true,
          allergies: true,
          conditions: true,
          medications: true,
          organ_donor: true,
          contacts: true
        },
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      await supabase.from('profiles').insert([newProfile]);
      return [newProfile];
    } else {
      const local = getLocalStorageData();
      let activeProfiles = Object.values(local.profiles).filter(
        (p: any) => p.user_id === userId && !p.deleted_at
      ) as Profile[];

      if (activeProfiles.length === 0) {
        const newProfileId = 'profile-' + Math.random().toString(36).substr(2, 9);
        const profile: Profile = {
          id: newProfileId,
          user_id: userId,
          profile_label: 'Me',
          blood_type: 'Unknown',
          allergies: '',
          conditions: '',
          medications: '',
          language_preference: 'bm',
          organ_donor: false,
          is_hidden: false,
          visible_fields: {
            blood_type: true,
            allergies: true,
            conditions: true,
            medications: true,
            organ_donor: true,
            contacts: true
          },
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        };
        local.profiles[newProfileId] = profile;
        saveLocalStorageData(local);
        activeProfiles = [profile];
      }
      return activeProfiles;
    }
  },

  async getProfileById(profileId: string): Promise<Profile | null> {
    const supabase = getSupabase();
    if (supabase) {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', profileId)
        .single();
      return data as Profile;
    } else {
      const local = getLocalStorageData();
      const profile = local.profiles[profileId];
      return profile ? (profile as Profile) : null;
    }
  },

  async getContactsByProfileId(profileId: string): Promise<EmergencyContact[]> {
    const supabase = getSupabase();
    if (supabase) {
      const { data } = await supabase
        .from('emergency_contacts')
        .select('*')
        .eq('profile_id', profileId)
        .order('priority_order', { ascending: true });
      return (data || []) as EmergencyContact[];
    } else {
      const local = getLocalStorageData();
      return local.contacts[profileId] || [];
    }
  },

  async updateProfileAndContacts(
    profile: Profile,
    contacts: EmergencyContact[]
  ): Promise<{ success: boolean; error: string | null }> {
    try {
      const authHeaders = await this.getAuthHeaders();
      const res = await fetch(`/api/profile/${profile.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({ profile, contacts })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || 'Failed to update profile' };
      }

      // Also update local storage cache for offline responsiveness
      const local = getLocalStorageData();
      local.profiles[profile.id] = {
        ...profile,
        updated_at: new Date().toISOString()
      };
      local.contacts[profile.id] = contacts.map((c, i) => ({
        ...c,
        id: c.id || `contact-${profile.id}-${i}`,
        profile_id: profile.id,
        priority_order: i + 1
      }));
      saveLocalStorageData(local);

      return { success: true, error: null };
    } catch (fetchErr: any) {
      const supabase = getSupabase();
      if (supabase) {
        // Direct Supabase fallback
        const { error: profileError } = await supabase
          .from('profiles')
          .update(profile)
          .eq('id', profile.id);
        if (profileError) return { success: false, error: profileError.message };

        const { error: deleteError } = await supabase
          .from('emergency_contacts')
          .delete()
          .eq('profile_id', profile.id);
        if (deleteError) return { success: false, error: deleteError.message };

        if (contacts.length > 0) {
          const isUUID = (str: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
          const insertPayload = contacts.map(({ id, ...c }) => {
            if (id && isUUID(id.trim())) {
              return { id: id.trim(), ...c, profile_id: profile.id };
            }
            return { ...c, profile_id: profile.id };
          });
          const { error: insertError } = await supabase
            .from('emergency_contacts')
            .insert(insertPayload);
          if (insertError) return { success: false, error: insertError.message };
        }

        return { success: true, error: null };
      } else {
      const local = getLocalStorageData();
      local.profiles[profile.id] = {
        ...profile,
        updated_at: new Date().toISOString()
      };
      local.contacts[profile.id] = contacts.map((c, i) => ({
        ...c,
        id: c.id || `contact-${profile.id}-${i}`,
        profile_id: profile.id,
        priority_order: i + 1
      }));
        saveLocalStorageData(local);
        return { success: true, error: null };
      }
    }
  },

  // Family Profiles & Lifecycle Management
  async addFamilyProfile(payload: {
    userId?: string;
    profile_label: string;
    blood_type?: string;
    allergies?: string;
    conditions?: string;
    medications?: string;
    organ_donor?: boolean;
    doctor_contact?: string;
    contacts?: Array<{ name: string; phone: string; relationship: string }>;
  }): Promise<{ success: boolean; profile?: Profile; error?: string }> {
    try {
      const authHeaders = await this.getAuthHeaders();
      const res = await fetch('/api/profiles/add-family', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      return data;
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  },

  async deleteProfile(profileId: string, userId?: string): Promise<{ success: boolean; error?: string }> {
    try {
      const authHeaders = await this.getAuthHeaders();
      const res = await fetch(`/api/profile/${profileId}/delete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({ userId })
      });
      const data = await res.json();
      return data;
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  },

  async deleteAccount(userId?: string): Promise<{ success: boolean; error?: string }> {
    try {
      const authHeaders = await this.getAuthHeaders();
      const res = await fetch('/api/account/delete', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({ confirmation: 'DELETE' })
      });
      const data = await res.json();
      return data;
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  },

  async deactivateSticker(stickerId: string, userId?: string): Promise<{ success: boolean; error?: string }> {
    try {
      const authHeaders = await this.getAuthHeaders();
      const res = await fetch(`/api/stickers/${stickerId}/deactivate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({ userId })
      });
      const data = await res.json();
      return data;
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  },

  // Scan Logs
  async getScansByProfileId(profileId: string): Promise<Scan[]> {
    const supabase = getSupabase();
    if (supabase) {
      const { data } = await supabase
        .from('scans')
        .select('*')
        .eq('profile_id', profileId)
        .order('scanned_at', { ascending: false });
      return (data || []) as Scan[];
    } else {
      const local = getLocalStorageData();
      return local.scans.filter(s => s.profile_id === profileId);
    }
  },

  async logScan(profileId: string, ip: string, userAgent: string, smsSent: boolean): Promise<{ scan: Scan; cooldownActive: boolean }> {
    const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    let cooldownActive = false;

    const supabase = getSupabase();
    if (supabase) {
      const { data: recent } = await supabase
        .from('scans')
        .select('*')
        .eq('profile_id', profileId)
        .gte('scanned_at', thirtyMinutesAgo)
        .limit(1);

      if (recent && recent.length > 0) {
        cooldownActive = true;
      }

      const newScan: Scan = {
        id: crypto.randomUUID(),
        profile_id: profileId,
        scanned_at: new Date().toISOString(),
        ip_address: ip || '127.0.0.1',
        user_agent: userAgent || 'Mozilla/5.0',
        sms_sent: cooldownActive ? false : smsSent
      };

      await supabase.from('scans').insert([newScan]);
      return { scan: newScan, cooldownActive };
    } else {
      const local = getLocalStorageData();
      const existingScans = local.scans.filter(s => s.profile_id === profileId);
      if (existingScans.length > 0) {
        const lastScanTime = new Date(existingScans[0].scanned_at).getTime();
        if (Date.now() - lastScanTime < 30 * 60 * 1000) {
          cooldownActive = true;
        }
      }

      const newScan: Scan = {
        id: crypto.randomUUID(),
        profile_id: profileId,
        scanned_at: new Date().toISOString(),
        ip_address: ip || '127.0.0.1',
        user_agent: userAgent || 'Mozilla/5.0',
        sms_sent: cooldownActive ? false : smsSent
      };

      local.scans.unshift(newScan);
      saveLocalStorageData(local);
      return { scan: newScan, cooldownActive };
    }
  },

  // Utility to find the name of the user belonging to a profile
  async getUserForProfile(profileId: string): Promise<User | null> {
    const profile = await this.getProfileById(profileId);
    if (!profile) return null;
    const supabase = getSupabase();
    if (supabase) {
      const { data } = await supabase
        .from('users')
        .select('*')
        .eq('id', profile.user_id)
        .single();
      return data as User;
    } else {
      const local = getLocalStorageData();
      return local.users[profile.user_id] || null;
    }
  },

  // Fetch physical stickers linked to a profile (both activated and disabled)
  async getStickersByProfileId(profileId: string): Promise<Sticker[]> {
    const supabase = getSupabase();
    if (supabase) {
      const { data, error } = await supabase
        .from('stickers')
        .select('*')
        .eq('profile_id', profileId)
        .in('status', ['activated', 'disabled'])
        .order('created_at', { ascending: false });
      if (!error && data) {
        return data as Sticker[];
      }
    }
    return [];
  },

  // Toggle QR Profile Active status (Deactivate / Reactivate QR)
  async toggleProfileStatus(profileId: string, newStatus: boolean): Promise<{ success: boolean; message?: string }> {
    try {
      const authHeaders = await this.getAuthHeaders();
      const res = await fetch('/api/profile/toggle-status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({ profileId, newStatus })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        return { success: true };
      }
      return { success: false, message: data.error || 'Failed to toggle status' };
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  },

  // Deactivate physical sticker by PIN
  async deactivateStickerByPin(pin: string, profileId: string): Promise<{ success: boolean; message?: string }> {
    const supabase = getSupabase();
    if (supabase) {
      try {
        const { data, error } = await supabase.rpc('deactivate_sticker', {
          sticker_pin: pin.trim().toUpperCase(),
          target_profile_id: profileId
        });
        if (!error && data) {
          return data;
        }
        // Direct fallback
        const { error: directErr } = await supabase
          .from('stickers')
          .update({ status: 'disabled' })
          .eq('pin', pin.trim().toUpperCase())
          .eq('profile_id', profileId);
        if (!directErr) {
          return { success: true };
        }
        return { success: false, message: directErr.message };
      } catch (err: any) {
        return { success: false, message: err.message };
      }
    }
    return { success: true };
  },

  // Reactivate physical sticker
  async reactivateSticker(pin: string, profileId: string): Promise<{ success: boolean; message?: string }> {
    try {
      const authHeaders = await this.getAuthHeaders();
      const res = await fetch('/api/sticker/reactivate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({ pin, profileId })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        return { success: true };
      }
      return { success: false, message: data.error || 'Failed to reactivate sticker' };
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  },

  // Direct client fallback to activate sticker via Supabase RPC
  async activateStickerViaRpc(pin: string, userId: string): Promise<{ success: boolean; message?: string; error?: string }> {
    const supabase = getSupabase();
    if (supabase) {
      try {
        const { data, error } = await supabase.rpc('activate_sticker', {
          p_pin: pin.trim().toUpperCase(),
          p_user_id: userId
        });
        if (!error && data) {
          return data;
        }
        if (error) {
          return { success: false, error: error.message };
        }
      } catch (err: any) {
        return { success: false, error: err.message || 'RPC Error' };
      }
    }
    return { success: false, error: 'Database not connected' };
  }
};
