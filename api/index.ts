import express from 'express';
import dotenv from 'dotenv';
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { isPublicProfileWithdrawn, simulatedPaymentsAllowed } from './security.js';
import { registerCorporateDocumentRoutes } from './corporateDocuments.js';
import { registerChipPayments } from './chipPayments.js';
import { securityAttempt, enforceSecurityAttempt } from './abuseControl.js';
import { clientAddress, boundedWindowLimiter, internalArtifactPath } from './requestSafety.js';
import { validateProfileSave } from './profilePersistence.js';
import { createRequestAuthorization, extractBearerToken } from './requestAuthorization.js';
import { smsAvailability, escapeEmailHtml, type NotificationState } from './notificationPolicy.js';
import { subscriptionEffectiveStatus } from '../shared/subscriptionPolicy.js';
import { isMasterAdminIdentity, isDesignatedFounderRecord, registerMasterAdminRoutes } from './masterAdmin.js';
import { registerWorkforcePortalRoutes } from './orgPortal.js';
import { calculateB2BQuotation, rmToCents, centsToRm } from '../shared/financialCalculations.js';

// Load environment variables
dotenv.config();

const app = express();
app.use((req,res,next)=> {
  if (internalArtifactPath(req.path)) return res.status(404).json({success:false,error:'Not found'});
  next();
});

// Security Headers Middleware
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
  next();
});

app.use('/api/payments/chip/webhook', express.raw({ type: 'application/json', limit: '256kb' }));

app.use(['/api/admin/document-settings', '/admin/document-settings', '/api/admin/documents', '/admin/documents', '/api/admin/signature-asset', '/admin/signature-asset'], express.json({ limit: '600kb' }));
app.use(['/api/admin/legal', '/admin/legal'], express.json({ limit: '200kb' }));
app.use(express.json());

// Supabase server-side client config
// Supports both Modern API Keys (Publishable Key / Secret Key) and Legacy Keys (Anon / Service Role)
const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';

// Secret Key (Server-side privileged access)
const rawSecretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';

// Publishable Key (Public client access fallback)
const rawPublishableKey = 
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY || 
  process.env.SUPABASE_PUBLISHABLE_KEY || 
  process.env.VITE_SUPABASE_ANON_KEY || 
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 
  '';

// Helper: Check if token is a valid modern API key or well-formed legacy JWT
function isValidApiKey(token: string): boolean {
  if (!token || typeof token !== 'string') return false;
  const trimmed = token.trim();
  // Modern Supabase Publishable / Secret key formats
  if (
    trimmed.startsWith('sb_publishable_') || 
    trimmed.startsWith('sb_secret_') || 
    trimmed.startsWith('sbp_') || 
    trimmed.startsWith('sbs_') || 
    trimmed.startsWith('pk_') || 
    trimmed.startsWith('sk_')
  ) {
    return trimmed.length > 15;
  }
  // Legacy JWT token format (header.payload.signature)
  const parts = trimmed.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf-8'));
      return typeof payload?.iat === 'number';
    } catch {
      return false;
    }
  }
  return false;
}

const supabaseServerKey = isValidApiKey(rawSecretKey) ? rawSecretKey : '';
const isSupabaseConfigured = !!(supabaseUrl && supabaseServerKey && !supabaseUrl.includes('placeholder'));

if (rawSecretKey && !isValidApiKey(rawSecretKey)) {
  console.warn('[Supabase Warning] Server secret key is malformed. Server database access disabled (fail-closed).');
}


// ============================================================================
// PAID SMS GATEWAY INTEGRATION (B2B & B2C EMERGENCY ALERTS)
// NOTE: Requires a production SMS Gateway account (e.g. Twilio, Infobip, or a Malaysian
// SMS gateway provider like iSMS, SMS123, Macro Kiosk, or Mocean API). Configure SMS_API_ENDPOINT
// and SMS_API_KEY in environment variables.
// ============================================================================
export interface SmsDispatchResult {
  success: boolean;
  state: NotificationState;
  error?: string;
}

/**
 * Dispatches an emergency SMS alert to an emergency contact or safety officer.
 * Safe Seam: SMS dispatch remains operationally disabled until a live Malaysian
 * provider is procured, configured, and reviewed. Under no circumstances is SMS delivery
 * simulated as successful.
 */
export async function sendSmsAlert(toPhone: string, _message: string): Promise<SmsDispatchResult> {
  const state = smsAvailability(process.env);
  const normalizedPhone = normalizePhoneE164(toPhone);

  if (!normalizedPhone) {
    return { success: false, state: 'skipped', error: 'Invalid recipient phone number / Nombor telefon penerima tidak sah' };
  }

  if (state === 'unconfigured') {
    return { success: false, state: 'unconfigured', error: 'SMS Gateway credentials unconfigured' };
  }

  if (state === 'disabled') {
    // Provider credentials present, but live outbound SMS dispatch is locked pending production procurement
    return { success: false, state: 'disabled', error: 'SMS gateway is operationally disabled pending live provider procurement' };
  }

  // Future provider integration hook (e.g. iSMS, Mocean, Twilio):
  // Outbound HTTPS POST request with provider-specific auth and payload.
  // Never simulate delivery in any environment.
  return { success: false, state, error: 'SMS provider integration pending' };
}

// Initialize lazy server-side Supabase with resilient key resolution
const getSupabaseServer = () => {
  if (!isSupabaseConfigured) return null;
  return createClient(supabaseUrl, supabaseServerKey, {
    auth: { persistSession: false }
  });
};

// Bounded local guard supplements the database's cross-instance scan reservation.
const checkScanRateLimit = boundedWindowLimiter(30, 60_000);

// Helper: Generate Cryptographically Secure 4-Character Alphanumeric PIN (JGA-XXXX)
function generateStickerPin(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let pin = 'JGA-';
  for (let i = 0; i < 4; i++) {
    pin += chars.charAt(crypto.randomInt(0, chars.length));
  }
  return pin;
}

// Router for all API routes (allows matching both /api/path and /path on Vercel)
const api = express.Router();

const { verifyUserServer, verifyAdminServer, verifyMasterAdminServer } = createRequestAuthorization(
  getSupabaseServer, isMasterAdminIdentity
);

// Register modular administration routes
registerCorporateDocumentRoutes(api, verifyAdminServer, getSupabaseServer);
registerMasterAdminRoutes(api, verifyMasterAdminServer, getSupabaseServer);
registerWorkforcePortalRoutes(api, verifyUserServer, verifyAdminServer, getSupabaseServer);
const chipPaymentHandlers = registerChipPayments(api, verifyUserServer, {
  getDatabase: getSupabaseServer,
  allowAttempt: async key => {
    const result=await securityAttempt(getSupabaseServer(),key,'payment');
    if (!result.available) throw new Error('Abuse-control storage unavailable');
    return result.allowed;
  },
  privileged: () => {
    if (/^sb_secret_/.test(rawSecretKey)) return true;
    try { return JSON.parse(Buffer.from(rawSecretKey.split('.')[1], 'base64url').toString()).role === 'service_role'; }
    catch { return false; }
  },
  env: () => process.env
});

function isSimulatedPaymentAllowed(): boolean {
  return simulatedPaymentsAllowed(process.env);
}

// System Health Check
api.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});
app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Shared Phone Normalization Helper to E.164 (+60...)
export function normalizePhoneE164(rawPhone: string | null | undefined): string | null {
  if (!rawPhone || typeof rawPhone !== 'string') return null;
  const trimmed = rawPhone.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;

  // Malaysian phone number formats:
  // Starts with '60' and 9-11 following digits: e.g. 60123456789
  if (digits.startsWith('60') && digits.length >= 10 && digits.length <= 13) {
    return `+${digits}`;
  }
  // Starts with '0' followed by 8-10 digits: e.g. 0123456789 -> +60123456789
  if (digits.startsWith('0') && digits.length >= 9 && digits.length <= 12) {
    return `+60${digits.slice(1)}`;
  }
  // International format already (+...)
  if (trimmed.startsWith('+') && digits.length >= 10 && digits.length <= 15) {
    return `+${digits}`;
  }

  return null;
}


// Step 5: Helper to generate 6-character uppercase alphanumeric field access code
function generateFieldAccessCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}


// API Route: Configuration & Connection Status Check
api.get('/config', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.json({
    supabaseConfigured: !!isSupabaseConfigured,
    smsConfigured: !!(process.env.SMS_API_KEY && process.env.SMS_API_ENDPOINT),
    smsEnabled: false,
    environment: process.env.NODE_ENV || 'development'
  });
});

// API Route: Secure Server-Side Public Emergency Profile & Contacts Fetch
api.get('/profile/:id', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  const profileId = req.params.id;

  if (!profileId) {
    return res.status(400).json({ error: 'Profile ID is required' });
  }

  const supabase = getSupabaseServer();

  if (supabase) {
    try {
      // 1. Fetch Profile
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', profileId)
        .single();

      if (profileError || !profile) {
        return res.status(404).json({
          success: false,
          error: 'Emergency profile not found',
          error_bm: 'Profil kecemasan tidak dijumpai.'
        });
      }

      // Feature 2 & 3: Master Privacy Toggle (is_hidden) and Soft Delete (deleted_at)
      if (profile.deleted_at) {
        return res.status(404).json({
          success: false,
          error: 'Emergency profile not found',
          error_bm: 'Profil kecemasan tidak dijumpai.'
        });
      }

      if (isPublicProfileWithdrawn(profile)) {
        return res.json({
          success: true,
          is_private: true,
          message: 'This profile is currently private',
          message_bm: 'Profil ini pada masa ini dirahsiakan oleh pemilik.'
        });
      }

      // Precondition for going live: Profile must have at least one activated (or previously activated) sticker
      // 4. Fetch linked stickers (strictly omit PIN for public security)
      const { data: stickers } = await supabase
        .from('stickers')
        .select('id, status, activated_at')
        .eq('profile_id', profileId)
        .in('status', ['activated', 'disabled']);

      if (!stickers || stickers.length === 0) {
        return res.status(404).json({
          success: false,
          error: 'Emergency profile not found or not activated yet',
          error_bm: 'Profil kecemasan tidak dijumpai atau belum diaktifkan lagi.'
        });
      }

      // 2. Fetch Owner Info (Select strictly ONLY full_name to prevent data leakage)
      let publicUser: { full_name: string } | null = null;
      if (profile.user_id) {
        const { data: userData } = await supabase
          .from('users')
          .select('full_name')
          .eq('id', profile.user_id)
          .maybeSingle();
        if (userData?.full_name) {
          publicUser = { full_name: userData.full_name };
        }
      }
      if (!publicUser && profile.full_name) {
        publicUser = { full_name: profile.full_name };
      }

      // Feature 2: Granular Field-Level Visibility (server-side exclusion)
      const visibleFields = profile.visible_fields || {
        blood_type: true,
        allergies: true,
        conditions: true,
        medications: true,
        organ_donor: true,
        contacts: true,
        medical_insurance: false,
        vehicle_insurance: false
      };

      // 3. Fetch Emergency Contacts (only if contacts visibility is enabled)
      let contacts: any[] = [];
      if (visibleFields.contacts !== false) {
        const { data: contactRows } = await supabase
          .from('emergency_contacts')
          .select('*')
          .eq('profile_id', profileId)
          .order('priority_order', { ascending: true });
        contacts = contactRows || [];
      }

      // Construct server-side filtered profile object (strictly omit user_id and sensitive account metadata)
      const filteredProfile: any = {
        id: profile.id,
        full_name: profile.full_name || publicUser?.full_name || profile.profile_label || 'Me',
        profile_label: profile.profile_label || 'Me',
        language_preference: profile.language_preference || 'bm',
        doctor_contact: profile.doctor_contact || '',
        is_active: profile.is_active !== false,
        is_hidden: false,
        visible_fields: visibleFields,
        created_at: profile.created_at,
        updated_at: profile.updated_at
      };

      if (visibleFields.blood_type !== false) {
        filteredProfile.blood_type = profile.blood_type;
      }
      if (visibleFields.allergies !== false) {
        filteredProfile.allergies = profile.allergies;
      }
      if (visibleFields.conditions !== false) {
        filteredProfile.conditions = profile.conditions;
      }
      if (visibleFields.medications !== false) {
        filteredProfile.medications = profile.medications;
      }
      if (visibleFields.organ_donor !== false) {
        filteredProfile.organ_donor = profile.organ_donor;
      }

      // Feature 6: Server-side exclusion for optional insurance fields
      if (visibleFields.medical_insurance === true) {
        filteredProfile.medical_insurance_provider = profile.medical_insurance_provider || null;
        filteredProfile.medical_insurance_policy_number = profile.medical_insurance_policy_number || null;
        filteredProfile.medical_insurance_hotline = profile.medical_insurance_hotline || null;
      }
      if (visibleFields.vehicle_insurance === true) {
        filteredProfile.vehicle_insurance_provider = profile.vehicle_insurance_provider || null;
        filteredProfile.vehicle_insurance_policy_number = profile.vehicle_insurance_policy_number || null;
        filteredProfile.vehicle_insurance_hotline = profile.vehicle_insurance_hotline || null;
      }

      // Feature 4 (B2B): Site Safety Officer and Organization Details
      if (profile.organization_id) {
        filteredProfile.organization_id = profile.organization_id;
        filteredProfile.worker_phone = profile.worker_phone || null;
        filteredProfile.site_location = profile.site_location || null;
        filteredProfile.equipment_operated = profile.equipment_operated || null;
        filteredProfile.vehicle_type = profile.vehicle_type || null;
        filteredProfile.vehicle_plate = profile.vehicle_plate || null;
        filteredProfile.safety_officer_name = profile.safety_officer_name || null;
        filteredProfile.safety_officer_phone = profile.safety_officer_phone || null;

        const { data: orgData } = await supabase
          .from('organizations')
          .select('name, category')
          .eq('id', profile.organization_id)
          .maybeSingle();
        if (orgData) {
          filteredProfile.organization_name = orgData.name;
          filteredProfile.organization_category = orgData.category;
        }
      }

      return res.json({
        success: true,
        is_private: false,
        profile: filteredProfile,
        user: publicUser || null,
        contacts: contacts,
        stickers: (stickers || []).map((s: any) => ({
          id: s.id,
          status: s.status,
          activated_at: s.activated_at
        }))
      });
    } catch (err: any) {
      console.error('Error fetching public emergency profile server-side:');
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  return res.json({
    success: false,
    message: 'Supabase not configured server-side.'
  });
});

// API Route: Check Sticker PIN Validity & Status
api.post('/activate-sticker/check-pin', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const clientIp = clientAddress(req);

  if (!await enforceSecurityAttempt(getSupabaseServer(),clientIp,'pin',res)) return;

  const { pin } = req.body;

  if (!pin || typeof pin !== 'string') {
    return res.status(400).json({ success: false, error: 'Sila masukkan PIN pelekat yang sah / Please enter a valid PIN.' });
  }

  let cleanedPin = pin.trim().toUpperCase();
  if (cleanedPin.length === 4 && !cleanedPin.startsWith('JGA-')) {
    cleanedPin = `JGA-${cleanedPin}`;
  }
  const supabase = getSupabaseServer();

  if (supabase) {
    try {
      const { data: sticker, error } = await supabase
        .from('stickers')
        .select('id, pin, status')
        .eq('pin', cleanedPin)
        .single();

      if (error || !sticker) {
        const { data: retired } = await supabase
          .from('retired_sticker_identifiers')
          .select('pin')
          .eq('pin', cleanedPin)
          .maybeSingle();

        if (retired) {
          return res.status(400).json({
            success: false,
            error: 'Pelekat ini telah dibatalkan atau ditamatkan. / This sticker identifier has been permanently retired.'
          });
        }

        return res.status(404).json({
          success: false,
          error: 'PIN tidak dijumpai. Sila semak semula PIN pada pelekat anda. / PIN not found.'
        });
      }

      if (sticker.status !== 'unclaimed') {
        return res.status(400).json({
          success: false,
          error: 'Pelekat ini telah pun diaktifkan. / This sticker is already activated.'
        });
      }

      return res.json({ success: true, valid: true, pin: cleanedPin, stickerId: sticker.id });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  }

  return res.status(503).json({ success: false, error: 'Database service unavailable' });
});

// Recovery provisioning verifies Auth directly because a public user may not exist yet.
api.post('/user/complete-registration', async (req,res)=> {
  const token=extractBearerToken(req), database=getSupabaseServer();
  if (!token || !database) return res.status(401).json({success:false,error:'Please log in / Sila log masuk'});
  const {fullName,phone,language}=req.body || {};
  if (typeof fullName!=='string' || fullName.length>200 || typeof phone!=='string' || phone.length>64 || !['en','bm'].includes(language))
    return res.status(400).json({success:false,code:'INVALID_REGISTRATION',error:'Invalid account details / Butiran akaun tidak sah'});
  try {
    const {data:auth,error:authError}=await database.auth.getUser(token);
    if (authError || !auth?.user) return res.status(401).json({success:false,error:'Please log in / Sila log masuk'});
    const {data,error}=await database.rpc('jaga_complete_registration', {p_auth_user:auth.user.id,p_email:auth.user.email || '',p_full_name:fullName.trim(),p_phone:phone,p_language:language});
    if (error || !data?.success) return res.status(503).json({success:false,code:'REGISTRATION_SETUP_INCOMPLETE',error:'Account setup incomplete. Please retry / Persediaan akaun belum lengkap. Sila cuba semula.'});
    return res.json(data);
  } catch {return res.status(503).json({success:false,code:'REGISTRATION_SETUP_INCOMPLETE',error:'Account setup incomplete. Please retry / Persediaan akaun belum lengkap. Sila cuba semula.'});}
});

// PIECE 0 - Server-Side Explicit PDPA Consent Persistence
api.post('/user/pdpa-consent', verifyUserServer, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const actingUser = (req as any).user;
  const userId = actingUser.id;
  const now = new Date().toISOString();
  const { lang = 'bm', version = '1.0' } = req.body || {};

  const supabase = getSupabaseServer();
  if (supabase) {
    try {
      if (!['en','bm'].includes(lang) || version !== '1.0') return res.status(400).json({success:false,code:'INVALID_CONSENT_VERSION',error:'Invalid consent version / Versi persetujuan tidak sah'});
      const {data,error} = await supabase.rpc('jaga_record_user_consent',{p_user:userId,p_language:lang,p_version:version});
      if (error || !data?.success) return res.status(503).json({success:false,code:'CONSENT_SAVE_FAILED',error:'Consent was not saved. Please retry / Persetujuan tidak disimpan. Sila cuba semula.'});
      return res.json(data);

    } catch (err: any) {
      console.error('Unexpected error in /user/pdpa-consent:');
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  }

  return res.status(503).json({ success: false, error: 'Database service unavailable' });
});

// PIECE 1 - Server-Side PIN Activation Route for Physical Stickers
api.post('/activate-sticker', verifyUserServer, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const actingUser = (req as any).user;
  const userId = actingUser.id;
  const { pin, profileId } = req.body;

  if (!pin || typeof pin !== 'string') {
    return res.status(400).json({ success: false, error: 'Sila masukkan PIN pelekat yang sah / Please enter a valid PIN.' });
  }

  // Task 7: Server-side PDPA consent enforcement
  if (!actingUser.pdpa_consent_at) {
    return res.status(400).json({
      success: false,
      error: 'Persetujuan PDPA diperlukan sebelum mengaktifkan pelekat. / PDPA consent is required before activating stickers.',
      code: 'PDPA_CONSENT_REQUIRED'
    });
  }

  let cleanedPin = pin.trim().toUpperCase();
  if (cleanedPin.length === 4 && !cleanedPin.startsWith('JGA-')) {
    cleanedPin = `JGA-${cleanedPin}`;
  }
  const supabase = getSupabaseServer();

  if (supabase) {
    try {
      // 1. Verify profile ownership if profileId is passed
      if (profileId) {
        const { data: chosenProf } = await supabase
          .from('profiles')
          .select('id, user_id')
          .eq('id', profileId)
          .is('deleted_at', null)
          .maybeSingle();

        if (!chosenProf || chosenProf.user_id !== actingUser.id) {
          return res.status(403).json({ success: false, error: 'Forbidden: Profile not owned by user' });
        }
      }

      // 2. Check user subscription status (Must be active to activate sticker)
      const { data: sub } = await supabase
        .from('subscriptions')
        .select('status')
        .eq('user_id', userId)
        .maybeSingle();

      if (!sub || sub.status !== 'active') {
        return res.status(402).json({
          success: false,
          requirePayment: true,
          error: 'An active Jaga plan (6-Month RM 80 or 1-Year RM 100) is required to activate this sticker.',
          error_bm: 'Pelan Jaga aktif (6 Bulan RM 80 atau 1 Tahun RM 100) diperlukan untuk mengaktifkan pelekat ini.'
        });
      }

      // 3. Try atomic secure RPC function first (supports family profile_id)
      const { data: rpcResult, error: rpcErr } = await supabase.rpc('activate_sticker', {
        p_pin: cleanedPin,
        p_user_id: userId,
        p_profile_id: profileId || null
      });

      if (!rpcErr && rpcResult) {
        if (rpcResult.success) {
          return res.json(rpcResult);
        } else {
          return res.status(400).json(rpcResult);
        }
      }

      // 4. Fallback manual check & activate
      const { data: sticker, error: stickerErr } = await supabase
        .from('stickers')
        .select('*')
        .eq('pin', cleanedPin)
        .single();

      if (stickerErr || !sticker) {
        const { data: retired } = await supabase
          .from('retired_sticker_identifiers')
          .select('pin')
          .eq('pin', cleanedPin)
          .maybeSingle();

        if (retired) {
          return res.status(400).json({ 
            success: false, 
            error: 'Pelekat ini telah dibatalkan atau ditamatkan. / This sticker identifier has been permanently retired.' 
          });
        }

        return res.status(404).json({ 
          success: false, 
          error: 'PIN tidak dijumpai. Sila semak semula PIN pada pelekat anda. / PIN not found.' 
        });
      }

      if (sticker.status !== 'unclaimed') {
        return res.status(400).json({ 
          success: false, 
          error: 'Pelekat ini telah pun diaktifkan. / This sticker is already activated.' 
        });
      }

      // 5. Resolve target profile: validate provided profileId belongs to user and is not deleted
      let targetProfileId = profileId;
      if (targetProfileId) {
        const { data: chosenProf } = await supabase
          .from('profiles')
          .select('id')
          .eq('id', targetProfileId)
          .eq('user_id', userId)
          .is('deleted_at', null)
          .maybeSingle();
        targetProfileId = chosenProf?.id;
      }

      if (!targetProfileId) {
        const { data: defaultProf } = await supabase
          .from('profiles')
          .select('id')
          .eq('user_id', userId)
          .is('deleted_at', null)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle();

        targetProfileId = defaultProf?.id;
      }

      if (!targetProfileId) {
        const newProfId = crypto.randomUUID();
        await supabase.from('profiles').insert([{
          id: newProfId,
          user_id: userId,
          profile_label: 'Me',
          blood_type: 'Unknown',
          language_preference: 'bm'
        }]);
        targetProfileId = newProfId;
      }

      // 6. Activate sticker and link to profile
      const { error: updateErr } = await supabase
        .from('stickers')
        .update({
          status: 'activated',
          profile_id: targetProfileId,
          activated_at: new Date().toISOString()
        })
        .eq('id', sticker.id);

      if (updateErr) {
        return res.status(500).json({ success: false, error: 'Gagal mengemas kini pelekat.' });
      }

      return res.json({
        success: true,
        stickerId: sticker.id,
        profileId: targetProfileId,
        message: 'Pelekat QR berjaya diaktifkan dan dihubungkan ke profil anda!'
      });
    } catch (err: any) {
      console.error('Error activating sticker:');
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  }

  return res.status(503).json({ success: false, error: 'Database service unavailable' });
});

// Dedicated First-Time Activation Endpoint with Payment Processing (RETIRED)
api.post('/activate-with-payment', verifyUserServer, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');

  // Step 6: Gate simulated payments in production - legacy endpoint retired
  if (!isSimulatedPaymentAllowed()) {
    return res.status(503).json({
      success: false,
      code: 'LEGACY_ENDPOINT_RETIRED',
      error: 'Legacy simulated payment endpoint is retired. Please use real-time CHIP payment checkout at /api/payments/chip/checkout.',
      error_bm: 'Titik akhir pembayaran simulasi legasi telah ditamatkan. Sila gunakan daftar keluar pembayaran CHIP sebenar di /api/payments/chip/checkout.'
    });
  }

  const actingUser = (req as any).user;
  const userId = actingUser.id;

  // Task 7: Server-side PDPA consent enforcement
  if (!actingUser.pdpa_consent_at) {
    return res.status(400).json({
      success: false,
      error: 'Persetujuan PDPA diperlukan sebelum mengaktifkan pelekat. / PDPA consent is required before activating stickers.',
      code: 'PDPA_CONSENT_REQUIRED'
    });
  }

  const { pin, profileId, paymentMethod = 'fpx', simulateFailure = false } = req.body;

  if (!pin || typeof pin !== 'string') {
    return res.status(400).json({ success: false, error: 'Sila masukkan PIN pelekat yang sah / Valid PIN required' });
  }

  let cleanedPin = pin.trim().toUpperCase();
  if (cleanedPin.length === 4 && !cleanedPin.startsWith('JGA-')) {
    cleanedPin = `JGA-${cleanedPin}`;
  }

  // If user requested simulated failure or test rejection
  if (simulateFailure) {
    return res.status(402).json({
      success: false,
      error: 'Payment processing was cancelled or failed.',
      error_bm: 'Pemprosesan pembayaran telah dibatalkan atau gagal.'
    });
  }

  const supabase = getSupabaseServer();
  const nextPeriodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

  if (supabase) {
    try {
      // 1. Verify sticker exists and is unclaimed
      const { data: sticker, error: stickerErr } = await supabase
        .from('stickers')
        .select('*')
        .eq('pin', cleanedPin)
        .single();

      if (stickerErr || !sticker) {
        return res.status(404).json({
          success: false,
          error: 'PIN tidak dijumpai. Sila semak semula PIN pada pelekat anda. / PIN not found.'
        });
      }

      if (sticker.status !== 'unclaimed') {
        return res.status(400).json({
          success: false,
          error: 'Pelekat ini telah pun diaktifkan. / This sticker is already activated.'
        });
      }

      // 2. Resolve target profile (use profileId if provided and valid, otherwise fallback)
      let targetProfileId = profileId;
      if (targetProfileId) {
        const { data: chosenProf } = await supabase
          .from('profiles')
          .select('id, user_id')
          .eq('id', targetProfileId)
          .is('deleted_at', null)
          .maybeSingle();

        if (!chosenProf || chosenProf.user_id !== actingUser.id) {
          return res.status(403).json({ success: false, error: 'Forbidden: Profile not owned by user' });
        }
        targetProfileId = chosenProf.id;
      }

      if (!targetProfileId) {
        const { data: defaultProf } = await supabase
          .from('profiles')
          .select('*')
          .eq('user_id', userId)
          .is('deleted_at', null)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle();

        targetProfileId = defaultProf?.id;
      }

      if (!targetProfileId) {
        const newProfId = crypto.randomUUID();
        await supabase.from('profiles').insert([{
          id: newProfId,
          user_id: userId,
          profile_label: 'Me',
          blood_type: 'Unknown',
          language_preference: 'bm'
        }]);
        targetProfileId = newProfId;
      }

      // 3. Upsert subscription row with active status and 30-day period
      const { data: subData, error: subErr } = await supabase
        .from('subscriptions')
        .upsert({
          user_id: userId,
          status: 'active',
          current_period_end: nextPeriodEnd,
          past_due_since: null,
          updated_at: new Date().toISOString()
        }, { onConflict: 'user_id' })
        .select('*')
        .single();

      if (subErr) {
        console.error('Failed to create subscription during activation:');
        return res.status(500).json({ success: false, error: 'Gagal memproses langganan perlindungan.' });
      }

      // 4. Activate sticker and link to profile
      const { error: updateStickerErr } = await supabase
        .from('stickers')
        .update({
          status: 'activated',
          profile_id: targetProfileId,
          activated_at: new Date().toISOString()
        })
        .eq('id', sticker.id);

      if (updateStickerErr) {
        console.error('Failed to update sticker status during activation:');
        return res.status(500).json({ success: false, error: 'Gagal mengaktifkan pelekat fizikal.' });
      }

      return res.json({
        success: true,
        stickerId: sticker.id,
        profileId: targetProfileId,
        subscription: subData,
        message: 'Pembayaran RM 3.99 berjaya! Pelekat fizikal anda kini rasmi diaktifkan.'
      });
    } catch (err: any) {
      console.error('Error activating sticker with payment:');
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  }

  return res.status(503).json({ success: false, error: 'Database service unavailable' });
});

// API Route: Toggle Profile QR Active Status (Deactivate / Reactivate)
api.post('/profile/toggle-status', verifyUserServer, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const actingUser = (req as any).user;
  const { profileId, newStatus } = req.body;

  if (!profileId || typeof newStatus !== 'boolean') {
    return res.status(400).json({ success: false, error: 'Profile ID is required' });
  }

  const supabase = getSupabaseServer();
  if (supabase) {
    try {
      const { data: prof, error: profErr } = await supabase
        .from('profiles')
        .select('id, user_id')
        .eq('id', profileId)
        .maybeSingle();

      if (profErr || !prof) return res.status(404).json({ success: false, error: 'Profile not found' });
      if (prof.user_id !== actingUser.id) return res.status(403).json({ success: false, error: 'Forbidden: You do not own this profile.' });

      const { data: saved, error } = await supabase
        .from('profiles')
        .update({ is_active: !!newStatus, updated_at: new Date().toISOString() })
        .eq('id', profileId).eq('user_id', actingUser.id)
        .select('id').maybeSingle();

      if (error || !saved) throw error || new Error('Profile status was not saved');
      return res.json({ success: true, is_active: !!newStatus });
    } catch (err: any) {
      console.error('Error toggling profile active status:');
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  }

  return res.status(503).json({ success: false, error: 'Database service unavailable' });
});

// Withdrawal is an owner right, independent of paid profile editing.
api.patch('/profile/:id/privacy', verifyUserServer, async (req, res) => {
  try {
  const body = req.body || {};
  if (body.is_hidden !== true || Object.keys(body).some(key => key !== 'is_hidden')) {
    return res.status(400).json({ success: false, error: 'Only explicit privacy withdrawal is accepted' });
  }
  const supabase = getSupabaseServer();
  if (!supabase) return res.status(503).json({ success: false, error: 'Database service unavailable' });
  const { data: profile, error } = await supabase.from('profiles')
    .select('id, user_id, deleted_at').eq('id', req.params.id).maybeSingle();
  if (error) return res.status(503).json({ success: false, error: 'Unable to verify profile ownership' });
  if (!profile || profile.deleted_at) return res.status(404).json({ success: false, error: 'Profile not found' });
  if (profile.user_id !== (req as any).user.id) return res.status(403).json({ success: false, error: 'Forbidden' });
  const { data: saved, error: saveError } = await supabase.from('profiles')
    .update({ is_hidden: true, updated_at: new Date().toISOString() })
    .eq('id', profile.id).eq('user_id', (req as any).user.id).is('deleted_at', null)
    .select('id').maybeSingle();
  if (saveError || !saved) return res.status(503).json({ success: false, error: 'Privacy withdrawal was not saved. Please retry.' });
  return res.json({ success: true, is_hidden: true });
  } catch {
    return res.status(503).json({ success: false, error: 'Privacy withdrawal was not saved. Please retry.' });
  }
});

// API Route: Update Profile & Emergency Contacts with Subscription Check (Gate 2)
api.put('/profile/:id', verifyUserServer, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const profileId = req.params.id;
  const actingUser = (req as any).user;
  const userId = actingUser.id;
  const validated = validateProfileSave(req.body, profileId);
  if (!validated) return res.status(400).json({ success:false, code:"INVALID_PROFILE_PAYLOAD", error:"Invalid profile or emergency contacts / Profil atau hubungan kecemasan tidak sah" });
  const { profile, contacts } = validated;

  const supabase = getSupabaseServer();
  let subStatus = 'active';
  let pastDueSince: string | null = null;

  if (supabase) {
    try {
      // Verify profile ownership
      const { data: existingProfile, error: fetchErr } = await supabase
        .from('profiles')
        .select('id, user_id')
        .eq('id', profileId)
        .maybeSingle();

      if (fetchErr || !existingProfile) {
        return res.status(404).json({ success: false, error: 'Profile not found' });
      }
      if (existingProfile.user_id !== actingUser.id) {
        return res.status(403).json({ success: false, error: 'Forbidden: You do not own this profile.' });
      }

      const { data: sub } = await supabase
        .from('subscriptions')
        .select('status, past_due_since, current_period_end, monthly_amount')
        .eq('user_id', userId)
        .maybeSingle();

      if (sub) {
        subStatus = subscriptionEffectiveStatus(sub);
        pastDueSince = sub.past_due_since;
      }
    } catch (subErr) {
      console.error('Error fetching subscription for profile edit check:');
    }
  } else {
    return res.status(503).json({ success: false, error: 'Database service unavailable' });
  }

  // Gate 2: Block profile editing if subscription is cancelled
  if (['cancelled', 'suspended', 'revoked'].includes(subStatus)) {
    return res.status(403).json({
      success: false,
      error: "Your subscription has lapsed. Update your payment to edit your profile - your emergency page will keep working with your last saved information in the meantime.",
      error_bm: "Langganan anda telah tamat. Kemas kini pembayaran anda untuk menyunting profil anda - halaman kecemasan anda akan terus berfungsi dengan maklumat terakhir yang disimpan dalam masa ini."
    });
  }

  // If status is active or past_due, allow profile edits
  if (supabase && profile) {
    try {
      const { data, error } = await supabase.rpc('jaga_save_profile_contacts', {
        p_user: userId, p_profile: profileId, p_patch: profile, p_contacts: contacts
      });
      if (error || data?.success !== true) return res.status(503).json({ success:false,
        code: ['PGRST202','42883'].includes(error?.code) ? 'PROFILE_DATABASE_UPGRADE_REQUIRED' : 'PROFILE_SAVE_FAILED',
        error: 'Profile was not saved. Please retry / Profil tidak disimpan. Sila cuba semula.' });

      return res.json({ success: true, message: 'Profile updated successfully' });
    } catch (err: any) {
      return res.status(503).json({ success: false, code:'PROFILE_SAVE_FAILED', error:'Profile was not saved. Please retry / Profil tidak disimpan. Sila cuba semula.' });
    }
  }

  return res.status(503).json({ success:false, error:'Profile storage unavailable / Storan profil tidak tersedia' });
});

// FEATURE 1: Self-Service Sticker Deactivate (by sticker ID, verified owner)
api.post('/stickers/:stickerId/deactivate', verifyUserServer, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const stickerId = req.params.stickerId;
  const actingUser = (req as any).user;
  const userId = actingUser.id;

  if (!stickerId) {
    return res.status(400).json({ success: false, error: 'Sticker ID is required' });
  }

  const supabase = getSupabaseServer();
  if (supabase) {
    try {
      // 1. Fetch sticker and join with profiles to confirm ownership
      const { data: sticker, error: fetchErr } = await supabase
        .from('stickers')
        .select('id, status, profile_id, profiles(user_id)')
        .eq('id', stickerId)
        .single();

      if (fetchErr || !sticker) {
        return res.status(404).json({ success: false, error: 'Sticker not found' });
      }

      const stickerOwnerId = (sticker.profiles as any)?.user_id;
      if (stickerOwnerId !== userId) {
        return res.status(403).json({ success: false, error: 'Unauthorized: You do not own this sticker.' });
      }

      // 2. Set status = 'disabled', keep row and profile_id intact
      const { error: updateErr } = await supabase
        .from('stickers')
        .update({ status: 'disabled' })
        .eq('id', stickerId);

      if (updateErr) throw updateErr;

      return res.json({
        success: true,
        stickerId,
        status: 'disabled',
        message: 'Sticker has been successfully deactivated.'
      });
    } catch (err: any) {
      console.error('Error deactivating sticker:');
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  }

  return res.json({ success: true, stickerId, status: 'disabled', message: 'Sticker deactivated (Demo Mode)' });
});

// Individual-only B2C accounts: family multi-profile creation is retired
api.post('/profiles/add-family', verifyUserServer, async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  return res.status(410).json({
    success: false,
    code: 'FAMILY_FEATURE_RETIRED',
    error: 'Family profiles are no longer supported. Each Jaga Personal account manages one individual emergency profile.',
    error_bm: 'Profil keluarga tidak lagi disokong. Setiap akaun Jaga Personal menguruskan satu profil kecemasan individu sahaja.'
  });
});

// FEATURE 3: Self-Service Profile Soft-Deletion
const handleProfileDelete = async (req: express.Request, res: express.Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const profileId = req.params.profileId;
  const actingUser = (req as any).user;
  const userId = actingUser.id;

  if (!profileId) {
    return res.status(400).json({ success: false, error: 'Profile ID is required' });
  }

  const supabase = getSupabaseServer();
  if (supabase) {
    try {
      // 1. Verify user owns profile
      const { data: prof } = await supabase
        .from('profiles')
        .select('id, user_id')
        .eq('id', profileId)
        .maybeSingle();

      if (!prof) {
        return res.status(404).json({ success: false, error: 'Profile not found' });
      }

      if (prof.user_id !== userId) {
        return res.status(403).json({ success: false, error: 'Unauthorized to delete this profile' });
      }

      // 2. Soft delete: set deleted_at = NOW()
      const { error: delErr } = await supabase
        .from('profiles')
        .update({ deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq('id', profileId);

      if (delErr) throw delErr;

      // Disable all stickers linked to this soft-deleted profile
      await supabase
        .from('stickers')
        .update({ status: 'disabled' })
        .eq('profile_id', profileId);

      // 3. Recalculate remaining active profile count
      const { count: remainingCount } = await supabase
        .from('profiles')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId)
        .is('deleted_at', null);

      const activeCount = remainingCount || 0;
      const monthlyAmount = Math.max(1, activeCount) * 3.99;

      // 4. Update subscription
      await supabase
        .from('subscriptions')
        .update({
          profile_count: activeCount,
          monthly_amount: monthlyAmount,
          updated_at: new Date().toISOString()
        })
        .eq('user_id', userId);

      return res.json({
        success: true,
        profileId,
        profile_count: activeCount,
        monthly_amount: monthlyAmount,
        message: 'Profile has been soft-deleted and is immediately hidden from public view.'
      });
    } catch (err: any) {
      console.error('Error deleting profile:');
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  }

  return res.json({ success: true, profileId, message: 'Profile soft-deleted (Demo Mode)' });
};

api.post('/profile/:profileId/delete', verifyUserServer, handleProfileDelete);
api.delete('/profile/:profileId', verifyUserServer, handleProfileDelete);

// FEATURE 3: Self-Service Complete Account Soft-Deletion
api.post('/account/delete', verifyUserServer, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const actingUser = (req as any).user;
  const userId = actingUser.id;
  const { confirmation } = req.body;

  if (confirmation !== 'DELETE') {
    return res.status(400).json({ success: false, error: 'Confirmation string "DELETE" is required.' });
  }

  const supabase = getSupabaseServer();
  if (supabase) {
    try {
      const nowIso = new Date().toISOString();

      // 1. Soft-delete all profiles under user
      const { error: withdrawalError } = await supabase
        .from('profiles')
        .update({ deleted_at: nowIso, updated_at: nowIso })
        .eq('user_id', userId);
      if (withdrawalError) throw withdrawalError;

      // 2. Fetch all profile IDs for user to disable their stickers
      const { data: userProfiles, error: profileLookupError } = await supabase
        .from('profiles')
        .select('id')
        .eq('user_id', userId);
      if (profileLookupError) throw profileLookupError;

      if (userProfiles && userProfiles.length > 0) {
        const profileIds = userProfiles.map(p => p.id);
        const { error: disableError } = await supabase
          .from('stickers')
          .update({ status: 'disabled' })
          .in('profile_id', profileIds);
        if (disableError) throw disableError;
      }

      // 3. Cancel subscription
      const { error: cancelError } = await supabase
        .from('subscriptions')
        .update({ status: 'cancelled', updated_at: nowIso })
        .eq('user_id', userId);
      if (cancelError) throw cancelError;

      return res.json({
        success: true,
        message: 'Account and all associated profiles have been soft-deleted and immediately hidden.'
      });
    } catch (err: any) {
      console.error('Error soft-deleting account:');
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  }

  return res.status(503).json({ success: false, error: 'Database service unavailable' });
});

// FEATURE 4: Fetch All Non-Deleted Profiles for User (Multi-Profile)
api.get('/profiles/user/:userId', verifyUserServer, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const actingUser = (req as any).user;
  const requestedUserId = req.params.userId;

  if (requestedUserId && requestedUserId !== actingUser.id) {
    return res.status(403).json({ success: false, error: 'Forbidden: Cannot access other users profiles' });
  }

  const userId = actingUser.id;
  const supabase = getSupabaseServer();

  if (supabase) {
    try {
      const { data: profiles, error } = await supabase
        .from('profiles')
        .select('*, emergency_contacts(*), stickers(id, status, pin, activated_at)')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('created_at', { ascending: true });

      if (error) throw error;
      return res.json({ success: true, profiles: profiles || [] });
    } catch (err: any) {
      console.error('Error fetching user profiles:');
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  }

  return res.json({ success: true, profiles: [] });
});

// API Route: Reactivate Physical Sticker
api.post('/sticker/reactivate', verifyUserServer, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const actingUser = (req as any).user;
  const { pin, profileId } = req.body;

  if (!pin || !profileId) {
    return res.status(400).json({ success: false, error: 'PIN and Profile ID are required' });
  }

  const supabase = getSupabaseServer();
  if (supabase) {
    try {
      // Verify profile belongs to acting user
      const { data: prof, error: profErr } = await supabase
        .from('profiles')
        .select('id, user_id')
        .eq('id', profileId)
        .maybeSingle();

      if (profErr || !prof) {
        return res.status(404).json({ success: false, error: 'Profile not found' });
      }
      if (prof.user_id !== actingUser.id) {
        return res.status(403).json({ success: false, error: 'Forbidden: You do not own this profile.' });
      }

      const { error } = await supabase
        .from('stickers')
        .update({ status: 'activated', activated_at: new Date().toISOString() })
        .eq('pin', pin.trim().toUpperCase())
        .eq('profile_id', profileId);

      if (error) throw error;
      return res.json({ success: true, message: 'Sticker reactivated' });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  }

  return res.json({ success: true });
});

// PIECE 2 - Shop Purchase / Order Creation & PIN Generation
api.post('/shop/checkout', verifyUserServer, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');

  // Hand off to CHIP payment gateway when simulated payments are disabled
  if (!isSimulatedPaymentAllowed()) {
    return chipPaymentHandlers.handleStickerCheckout(req, res);
  }

  const actingUser = (req as any).user;
  const userId = actingUser.id;
  const { quantity = 1, shippingAddress = '', channel = 'website' } = req.body;

  const supabase = getSupabaseServer();

  const qty = Math.max(1, Math.min(20, parseInt(quantity, 10) || 1));
  const unitPrice = 5.00;
  const totalPrice = qty * unitPrice;

  if (supabase) {
    try {
      const { data: order, error: orderErr } = await supabase
        .from('orders')
        .insert([{
          user_id: userId,
          quantity: qty,
          unit_price: unitPrice,
          total_price: totalPrice,
          status: 'paid',
          shipping_address: shippingAddress,
          channel: channel
        }])
        .select('*')
        .single();

      if (orderErr || !order) {
        throw new Error(orderErr?.message || 'Failed to create order in database.');
      }

      const insertedStickers: any[] = [];
      const maxRetriesPerSticker = 5;

      for (let i = 0; i < qty; i++) {
        let inserted = false;
        for (let attempt = 0; attempt < maxRetriesPerSticker; attempt++) {
          const candidatePin = generateStickerPin();

          const { data: retired } = await supabase
            .from('retired_sticker_identifiers')
            .select('pin')
            .eq('pin', candidatePin)
            .maybeSingle();

          if (retired) {
            console.warn('[Shop Checkout] Retired identifier rejected');
            continue;
          }

          const { data: newSticker, error: insertErr } = await supabase
            .from('stickers')
            .insert([{
              pin: candidatePin,
              status: 'unclaimed',
              order_id: order.id
            }])
            .select('*')
            .single();

          if (!insertErr && newSticker) {
            insertedStickers.push(newSticker);
            inserted = true;
            break;
          }
          console.warn('[Shop Checkout] Identifier collision; retrying');
        }

        if (!inserted) {
          console.error(`[Shop Checkout] Failed to generate unique sticker after ${maxRetriesPerSticker} attempts for item ${i + 1}`);
          return res.status(500).json({
            success: false,
            error: 'Gagal menjana pelekat unik. Sila cuba lagi. / Failed to generate unique sticker. Please try again.'
          });
        }
      }

      if (insertedStickers.length !== qty) {
        return res.status(500).json({
          success: false,
          error: 'Ralat: Kuantiti pelekat dijana tidak sepadan dengan pesanan. / Error: Created sticker quantity mismatch.'
        });
      }

      return res.json({
        success: true,
        orderId: order.id,
        stickers: insertedStickers,
        pins: insertedStickers.map(s => s.pin),
        message: 'Pesanan berjaya diproses! Pelekat anda sedia diaktifkan.'
      });
    } catch (err: any) {
      console.error('Error during checkout processing:');
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  }

  const demoStickers = [];
  for (let i = 0; i < qty; i++) {
    demoStickers.push({ pin: generateStickerPin() });
  }
  return res.json({
    success: true,
    orderId: 'demo-order-' + Date.now(),
    stickers: demoStickers,
    pins: demoStickers.map(s => s.pin),
    message: '[Demo Mode] Pesanan simulasi berjaya.'
  });
});

// PIECE 5 - User Subscription Status Route with 14-Day Grace Period Transition
api.get('/subscription/:userId', verifyUserServer, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const actingUser = (req as any).user;
  const requestedUserId = req.params.userId;

  if (requestedUserId && requestedUserId !== actingUser.id) {
    return res.status(403).json({ success: false, error: 'Forbidden: Cannot access other users subscription' });
  }

  const userId = actingUser.id;
  const supabase = getSupabaseServer();

  if (supabase) {
    try {
      const { data: sub, error } = await supabase
        .from('subscriptions')
        .select('*')
        .eq('user_id', userId)
        .single();

      if (!error && sub) {
        const effectiveStatus = subscriptionEffectiveStatus(sub);
        if (effectiveStatus !== sub.status) {
          // Compare-and-set prevents a stale status read from cancelling a grant
          // or payment that committed while this request was in flight.
          const { data: updated, error: transitionError } = await supabase.from('subscriptions')
            .update({ status: effectiveStatus, past_due_since: sub.past_due_since || sub.current_period_end, updated_at: new Date().toISOString() })
            .eq('id', sub.id).eq('updated_at', sub.updated_at).select('*').maybeSingle();
          if (transitionError) throw transitionError;
          if (updated) return res.json({ success: true, subscription: updated });
          const latest = await supabase.from('subscriptions').select('*').eq('user_id', userId).single();
          if (latest.error) throw latest.error;
          return res.json({ success: true, subscription: latest.data });
        }
        return res.json({ success: true, subscription: sub });
      }

      if (error && error.code === 'PGRST116') {
        return res.json({ success: true, subscription: null });
      }
    } catch (err: any) {
      console.error('Error fetching subscription:');
    }
  }

  // Check demo store first before falling back
  return res.status(503).json({ success: false, error: 'Database service unavailable' });
});

// Reactivate Subscription Route
api.post('/subscription/:userId/reactivate', verifyUserServer, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const actingUser = (req as any).user;
  const requestedUserId = req.params.userId;

  if (requestedUserId && requestedUserId !== actingUser.id) {
    return res.status(403).json({ success: false, error: 'Forbidden: Cannot reactivate other users subscription' });
  }

  return res.status(503).json({
    success: false,
    code: 'PAYMENT_VERIFICATION_UNAVAILABLE',
    error: 'Verified payment is required before renewal. Payment processing is currently unavailable.',
    error_bm: 'Pembayaran yang disahkan diperlukan sebelum pembaharuan. Pemprosesan pembayaran belum tersedia.'
  });
});

// Emergency Scan Route: Public emergency QR scan logging and SMS alert dispatch workflow.
// Safe Seam: SMS dispatch remains operationally disabled until a Malaysian SMS provider is procured and approved.
// Medical card and emergency profile viewing are NEVER blocked by SMS availability or dispatch errors.
api.post('/scan', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const { profileId, latitude, longitude, locationShared, stickerId, timestamp, signature } = req.body;
  if ((latitude != null && (typeof latitude !== 'number' || !Number.isFinite(latitude) || Math.abs(latitude) > 90)) ||
      (longitude != null && (typeof longitude !== 'number' || !Number.isFinite(longitude) || Math.abs(longitude) > 180)) ||
      (locationShared !== undefined && typeof locationShared !== 'boolean')) {
    return res.status(400).json({ success: false, code: 'INVALID_SCAN_LOCATION', error: 'Invalid scan location / Lokasi imbasan tidak sah' });
  }

  if (!profileId) {
    return res.status(400).json({ error: 'Profile ID is required' });
  }

  const supabase = getSupabaseServer();
  const clientIp = clientAddress(req);
  const clientUA = req.headers['user-agent'] || 'Unknown Browser';

  let profileData: any = null;

  if (supabase) {
    try {
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', profileId)
        .single();

      if (profileError || isPublicProfileWithdrawn(profile)) {
        return res.json({ success: true, recorded: false, alertSent: false, emailSent: false, smsSent: false });
      }
      if (profile) {
        profileData = profile;
      }
    } catch (dbErr) {
      console.error('Error querying Supabase during scan:');
      return res.status(503).json({ success: false, error: 'Scan service unavailable' });
    }
  }

  if (!profileData) return res.status(503).json({ success: false, error: 'Scan service unavailable' });

  // Cryptographic Scan Origin Provenance (Task H / jaga_verify_scan_provenance):
  // When a scan originates from physical QR resolution (/s/:identifier), provenance is verified.
  // Rescuers directly viewing /p/:profileId are NEVER blocked if provenance is absent or unverified.
  let provenanceVerified = false;
  if (stickerId && timestamp && signature && supabase) {
    try {
      const tsNum = typeof timestamp === 'number' ? timestamp : parseInt(String(timestamp), 10);
      if (Number.isFinite(tsNum) && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(stickerId)) && /^[0-9a-f]{64}$/i.test(String(signature))) {
        const { data: provData, error: provErr } = await supabase.rpc('jaga_verify_scan_provenance', {
          p_sticker_id: String(stickerId),
          p_profile_id: String(profileId),
          p_timestamp: tsNum,
          p_signature: String(signature).toLowerCase()
        });
        if (!provErr && provData === true) {
          provenanceVerified = true;
        }
      }
    } catch {
      // Non-blocking: Provenance verification failure must never block emergency response
    }
  }

  if (!checkScanRateLimit(clientIp)) return res.status(429).json({ success: false, recorded: false, alertSent: false, code: 'SCAN_RATE_LIMITED', error: 'Please try later / Sila cuba kemudian' });
  const scanRecordId = crypto.randomUUID();
  let cooldownActive = false;
  let alertSuppressed24h = false;
  try {
    const { data: reservation, error } = await supabase!.rpc('jaga_record_emergency_scan', {
      p_profile: profileId,
      p_scan: scanRecordId,
      p_ip: clientIp,
      p_ua: String(clientUA).slice(0, 512),
      p_lat: null,
      p_lng: null,
      p_shared: false
    });
    if (error || !reservation?.success) return res.status(reservation?.code === 'SCAN_RATE_LIMITED' ? 429 : 503).json({
      success: false, recorded: false, alertSent: false, code: reservation?.code === 'SCAN_RATE_LIMITED' ? 'SCAN_RATE_LIMITED' : 'SCAN_RECORD_FAILED', error: 'Scan could not be recorded / Imbasan tidak dapat direkodkan'
    });
    if (reservation.withdrawn) return res.json({ success: true, recorded: false, alertSent: false, emailSent: false, smsSent: false });
    cooldownActive = reservation.cooldownActive === true;
    alertSuppressed24h = reservation.alertSuppressed === true || reservation.alertSuppressed24h === true;
  } catch {
    return res.status(503).json({ success: false, recorded: false, alertSent: false, code: 'SCAN_RECORD_FAILED', error: 'Scan could not be recorded / Imbasan tidak dapat direkodkan' });
  }

  const isB2BProfile = !!profileData.organization_id;

  // B2C Subscription Eligibility Gate:
  // If B2C profile and user subscription is cancelled, suppress outbound SMS alerts while keeping profile accessible.
  let victimSubStatus = 'active';
  let victimPastDueSince: string | null = null;
  if (!isB2BProfile && profileData.user_id) {
    if (supabase) {
      try {
        const { data: sub } = await supabase
          .from('subscriptions')
          .select('status, past_due_since')
          .eq('user_id', profileData.user_id)
          .maybeSingle();
        if (sub) {
          victimSubStatus = sub.status || 'active';
          victimPastDueSince = sub.past_due_since;
        }
      } catch (subErr) {
        console.error('Error querying subscription for scan alert:', subErr);
      }
    }

    if (victimSubStatus === 'past_due' && victimPastDueSince) {
      const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
      if (Date.now() - new Date(victimPastDueSince).getTime() >= fourteenDaysMs) {
        victimSubStatus = 'cancelled';
        if (supabase) {
          await supabase
            .from('subscriptions')
            .update({ status: 'cancelled', updated_at: new Date().toISOString() })
            .eq('user_id', profileData.user_id);
        }
      }
    }

    if (victimSubStatus === 'cancelled') {
      return res.json({
        success: true,
        recorded: true,
        alertSent: false,
        emailSent: false,
        smsSent: false,
        channel: 'none',
        cooldownActive: false,
        alertSuppressed: alertSuppressed24h,
        subscriptionStatus: 'cancelled',
        notification: { sms: smsAvailability(process.env), email: 'disabled', delivered: false },
        message: 'Scan recorded. Outbound emergency SMS alert suppressed because user subscription is cancelled.'
      });
    }
  }

  // Recipient phone resolution & alert message construction
  let recipientPhone: string | null = null;
  let smsMessage = '';
  let alertChannel = 'none';

  if (isB2BProfile) {
    // B2B FLOW: Primary recipient is safety_officer_phone, fallback to worker_phone
    const safetyPhone = profileData.safety_officer_phone ? String(profileData.safety_officer_phone).trim() : '';
    const workerPhone = profileData.worker_phone ? String(profileData.worker_phone).trim() : '';
    recipientPhone = safetyPhone || workerPhone || null;

    if (recipientPhone) {
      alertChannel = 'sms';
      const workerName = profileData.full_name || 'Pekerja';
      smsMessage = `[KECEMASAN JAGA] Profil kecemasan pekerja tapak ${workerName} baru sahaja diimbas. Sila semak / hubungi segera.`;
    }
  } else {
    // B2C FLOW: Primary emergency contact phone, fallback to registered user phone
    let primaryContactPhone: string | null = null;
    if (supabase && profileData.id) {
      try {
        const { data: contacts } = await supabase
          .from('emergency_contacts')
          .select('phone')
          .eq('profile_id', profileData.id)
          .order('priority_order', { ascending: true })
          .limit(1);
        if (contacts && contacts.length > 0 && contacts[0].phone) {
          primaryContactPhone = contacts[0].phone;
        }
      } catch (contactErr) {
        console.error('Error fetching emergency contact phone for SMS:', contactErr);
      }
    }

    if (!primaryContactPhone && supabase && profileData.user_id) {
      try {
        const { data: userData } = await supabase
          .from('users')
          .select('phone')
          .eq('id', profileData.user_id)
          .single();
        if (userData?.phone) {
          primaryContactPhone = userData.phone;
        }
      } catch (userErr) {
        console.error('Error fetching user phone for SMS:', userErr);
      }
    }

    recipientPhone = primaryContactPhone;
    if (recipientPhone) {
      alertChannel = 'sms';
      const victimName = profileData.full_name || 'Pengguna Jaga';
      smsMessage = `[KECEMASAN JAGA] Profil kecemasan ${victimName} baru sahaja diimbas. Sila hubungi / semak segera.`;
    }
  }

  // Dispatch gating: check cooldown and 24h ungrounded limits
  let smsSent = false;
  let statusMessage = 'Scan recorded.';

  if (cooldownActive) {
    statusMessage = 'Cooldown active (alert suppressed)';
  } else if (alertSuppressed24h) {
    statusMessage = '24-hour ungrounded scan limit exceeded (alert suppressed)';
  } else if (recipientPhone) {
    // Safe Seam: sendSmsAlert enforces operational disablement and never simulates delivery
    const smsResult = await sendSmsAlert(recipientPhone, smsMessage);
    if (smsResult.success) {
      smsSent = true;
      statusMessage = 'Emergency alert SMS sent to emergency contact / safety officer.';
      if (supabase) {
        await supabase
          .from('scans')
          .update({ sms_sent: true, email_sent: false })
          .eq('id', scanRecordId);
      }
    } else {
      statusMessage = smsResult.error || 'SMS gateway unavailable';
    }
  } else {
    statusMessage = 'No emergency contact phone configured';
  }

  return res.json({
    success: true,
    recorded: true,
    provenanceVerified,
    alertSent: smsSent,
    emailSent: false,
    smsSent: smsSent,
    channel: alertChannel,
    cooldownActive,
    alertSuppressed: alertSuppressed24h,
    notification: {
      sms: smsAvailability(process.env),
      email: 'disabled',
      delivered: smsSent
    },
    message: statusMessage
  });
});

// ============================================================================
// INTERNAL ADMIN PANEL API ROUTES (PROTECTED SERVER-SIDE)
// ============================================================================


api.get('/admin/check-access', verifyAdminServer, (req, res) => {
  const isMaster = isMasterAdminIdentity((req as any).authUser, (req as any).user);
  res.json({ success: true, isAdmin: true, isMasterAdmin: isMaster });
});

api.get('/admin/overview', verifyAdminServer, async (req, res) => {
  const supabase = getSupabaseServer();

  if (supabase) {
    try {
      const [
        { count: totalUsers },
        { count: totalProfiles },
        { data: stickers },
        { data: orders },
        { data: subscriptions },
        { data: recentScans }
      ] = await Promise.all([
        supabase.from('users').select('*', { count: 'exact', head: true }),
        supabase.from('profiles').select('*', { count: 'exact', head: true }),
        supabase.from('stickers').select('status'),
        supabase.from('orders').select('status'),
        supabase.from('subscriptions').select('status'),
        supabase.from('scans').select('scanned_at').gte('scanned_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString())
      ]);

      const stickerCounts = {
        total: stickers?.length || 0,
        unclaimed: stickers?.filter(s => s.status === 'unclaimed').length || 0,
        activated: stickers?.filter(s => s.status === 'activated').length || 0,
        disabled: stickers?.filter(s => s.status === 'disabled').length || 0
      };

      const orderCounts = {
        total: orders?.length || 0,
        pending: orders?.filter(o => o.status === 'pending').length || 0,
        paid: orders?.filter(o => o.status === 'paid').length || 0,
        shipped: orders?.filter(o => o.status === 'shipped').length || 0,
        delivered: orders?.filter(o => o.status === 'delivered').length || 0,
        cancelled: orders?.filter(o => o.status === 'cancelled').length || 0
      };

      const subCounts = {
        total: subscriptions?.length || 0,
        active: subscriptions?.filter(s => s.status === 'active').length || 0,
        past_due: subscriptions?.filter(s => s.status === 'past_due').length || 0,
        cancelled: subscriptions?.filter(s => s.status === 'cancelled').length || 0
      };

      return res.json({
        success: true,
        stats: {
          totalUsers: totalUsers || 0,
          totalProfiles: totalProfiles || 0,
          stickers: stickerCounts,
          orders: orderCounts,
          subscriptions: subCounts,
          scansLast7Days: recentScans?.length || 0
        }
      });
    } catch (err: any) {
      console.error('Error fetching admin stats:');
      return res.status(500).json({ error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  }

  return res.json({
    success: true,
    stats: {
      totalUsers: 42,
      totalProfiles: 42,
      stickers: { total: 100, unclaimed: 45, activated: 50, disabled: 5 },
      orders: { total: 25, pending: 3, paid: 10, shipped: 7, delivered: 4, cancelled: 1 },
      subscriptions: { total: 38, active: 32, past_due: 4, cancelled: 2 },
      scansLast7Days: 145
    }
  });
});

api.get('/admin/users', verifyAdminServer, async (req, res) => {
  const supabase = getSupabaseServer();
  const search = (typeof req.query.search==='string'?req.query.search:'').trim().toLowerCase().replace(/[^\p{L}\p{N}@+ ._-]/gu,'').slice(0,200);
  const limit=Math.min(100,Math.max(1,Number.parseInt(String(req.query.limit),10)||50));
  const offset=Math.max(0,Number.parseInt(String(req.query.offset),10)||0);

  if (supabase) {
    try {
      let query = supabase
        .from('users')
        .select('*',{count:'exact'})
        .order('created_at', { ascending: false }).order('id').range(offset,offset+limit-1);

      if (search) {
        query = query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%,phone.ilike.%${search}%`);
      }

      const { data: users, count, error } = await query;
      if (error) throw error;

      const userIds = users.map(u => u.id);
      const { data: profiles } = await supabase.from('profiles').select('*').in('user_id', userIds);
      const profileIds = profiles?.map(p => p.id) || [];

      const [{ data: subs }, { data: stickers }] = await Promise.all([
        supabase.from('subscriptions').select('*').in('user_id', userIds),
        supabase.from('stickers').select('*').in('profile_id', profileIds.length ? profileIds : ['00000000-0000-0000-0000-000000000000'])
      ]);

      const enrichedUsers = users.map(user => {
        const prof = profiles?.find(p => p.user_id === user.id);
        const sub = subs?.find(s => s.user_id === user.id);
        const userStickers = stickers?.filter(s => s.profile_id === prof?.id) || [];
        const isDeleted = prof ? prof.deleted_at !== null : false;
        return {
          ...user,
          profile: prof || null,
          subscription: sub || null,
          stickers: userStickers,
          is_deleted: isDeleted
        };
      });

      return res.json({ success: true, users: enrichedUsers,total:count || 0,limit,offset });
    } catch (err: any) {
      console.error('Error fetching admin users:');
      return res.status(500).json({ error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  }

  return res.json({ success: true, users: [] });
});

api.get('/admin/stickers', verifyAdminServer, async (req, res) => {
  const supabase = getSupabaseServer();
  const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  if (supabase) {
    try {
      let query = supabase
        .from('stickers')
        .select('*');

      if (rawQ) {
        let cleaned = rawQ.toUpperCase().replace(/\s+/g, '');
        if (cleaned.startsWith('JGA-')) {
          cleaned = cleaned.slice(4);
        } else if (cleaned.startsWith('JGA')) {
          cleaned = cleaned.slice(3);
        }
        query = query.ilike('pin', `%${cleaned}%`);
      }

      const { data: stickers, error } = await query.order('created_at', { ascending: false });

      if (error) throw error;
      return res.json({ success: true, stickers: stickers || [] });
    } catch (err: any) {
      return res.status(500).json({ error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  }

  return res.json({ success: true, stickers: [] });
});

api.post('/admin/stickers/generate', verifyAdminServer, async (req, res) => {
  const { quantity = 10 } = req.body;
  const qty = Math.max(1, Math.min(500, parseInt(quantity, 10) || 10));
  const supabase = getSupabaseServer();

  const generatedList: { pin: string }[] = [];
  const payload = [];

  let retiredSet = new Set<string>();
  if (supabase) {
    const { data: retiredList } = await supabase
      .from('retired_sticker_identifiers')
      .select('pin');
    if (retiredList) {
      retiredSet = new Set(retiredList.map((r: any) => r.pin));
    }
  }

  for (let i = 0; i < qty; i++) {
    let pin = generateStickerPin();
    while (retiredSet.has(pin)) {
      pin = generateStickerPin();
    }
    payload.push({
      pin: pin,
      status: 'unclaimed'
    });
    generatedList.push({ pin });
  }

  if (supabase) {
    try {
      const { data: inserted, error } = await supabase
        .from('stickers')
        .insert(payload)
        .select('*');

      if (error) throw error;
      return res.json({
        success: true,
        count: qty,
        stickers: inserted || generatedList,
        pins: (inserted || generatedList).map(s => s.pin)
      });
    } catch (err: any) {
      console.error('Error generating stickers in database:');
      return res.status(500).json({ error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  }

  return res.json({
    success: true,
    count: qty,
    stickers: generatedList,
    pins: generatedList.map(s => s.pin)
  });
});

api.put('/admin/stickers/:id/status', verifyAdminServer, async (req, res) => {
  const stickerId = req.params.id;
  const { status } = req.body;
  const supabase = getSupabaseServer();

  if (!['unclaimed', 'activated', 'disabled'].includes(status)) {
    return res.status(400).json({ error: 'Invalid sticker status' });
  }

  if (supabase) {
    try {
      const updateData: any = { status: status };
      if (status === 'activated') {
        updateData.activated_at = new Date().toISOString();
      }

      const { data: updated, error } = await supabase
        .from('stickers')
        .update(updateData)
        .eq('id', stickerId)
        .select('*')
        .single();

      if (error) throw error;
      return res.json({ success: true, sticker: updated });
    } catch (err: any) {
      return res.status(500).json({ error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  }

  return res.json({ success: true, message: 'Sticker status updated (Demo Mode)' });
});

// ============================================================================
// ADMIN STICKER LOOKUP & AUDIT TRAIL (/admin/sticker-lookup)
// ============================================================================

// In-memory rate limiter: maximum 30 lookups per minute per admin session

api.post('/admin/sticker-lookup', verifyAdminServer, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const activeUserId = (req as any).user?.id || '00000000-0000-0000-0000-000000000000';
  const clientIp = clientAddress(req);
  const clientUA = (req.headers['user-agent'] as string) || 'Unknown Browser';

  if (!await enforceSecurityAttempt(getSupabaseServer(),activeUserId,'admin_lookup',res)) return;

  const rawPin = req.body?.pin;
  if (!rawPin || typeof rawPin !== 'string') {
    return res.status(400).json({ success: false, error: 'Sila masukkan PIN pelekat / Please enter a sticker PIN.' });
  }

  // 2. Normalize PIN: case-insensitive, trim whitespace, accept with or without dash/spaces
  let cleanedPin = rawPin.trim().toUpperCase().replace(/\s+/g, '');
  if (cleanedPin.startsWith('JGA') && !cleanedPin.startsWith('JGA-')) {
    cleanedPin = `JGA-${cleanedPin.slice(3)}`;
  } else if (cleanedPin.length === 4 && !cleanedPin.startsWith('JGA-')) {
    cleanedPin = `JGA-${cleanedPin}`;
  }

  const supabase = getSupabaseServer();
  if (!supabase) {
    return res.status(500).json({ success: false, error: 'Supabase server unavailable' });
  }

  try {
    // 3. Exact query on stickers table (do not reveal near matches)
    const { data: sticker, error: stickerErr } = await supabase
      .from('stickers')
      .select('id, pin, status, activated_at, created_at, profile_id, organization_id, order_id')
      .eq('pin', cleanedPin)
      .maybeSingle();

    if (stickerErr) throw stickerErr;

    // 4. Log lookup attempt to admin_audit_log and sticker_lookup_audit tables
    try {
      await Promise.all([
        supabase.from('admin_audit_log').insert([{
          admin_user_id: activeUserId,
          searched_pin: cleanedPin,
          found: !!sticker,
          created_at: new Date().toISOString()
        }]),
        supabase.from('sticker_lookup_audit').insert([{
          admin_user_id: activeUserId,
          searched_pin: cleanedPin,
          found: !!sticker,
          sticker_id: sticker ? sticker.id : null,
          ip_address: clientIp,
          user_agent: clientUA
        }])
      ]);
    } catch (auditErr) {
      console.warn('[Audit Warning] Could not record sticker lookup audit row:');
    }

    if (!sticker) {
      return res.status(404).json({
        success: false,
        found: false,
        error: 'No sticker found for this PIN'
      });
    }

    // 5. Enrich with linked profile, organization, and order details
    let profileData: any = null;
    let organizationData: any = null;
    let orderData: any = null;

    if (sticker.profile_id) {
      const { data: prof } = await supabase
        .from('profiles')
        .select('id, full_name, profile_label, is_active, is_hidden, site_location, worker_phone')
        .eq('id', sticker.profile_id)
        .maybeSingle();
      profileData = prof;
    }

    if (sticker.organization_id) {
      const { data: org } = await supabase
        .from('organizations')
        .select('id, name, category, status')
        .eq('id', sticker.organization_id)
        .maybeSingle();
      organizationData = org;
    }

    if (sticker.order_id) {
      const { data: ord } = await supabase
        .from('orders')
        .select('id, quantity, status, created_at, total_price')
        .eq('id', sticker.order_id)
        .maybeSingle();
      orderData = ord;
    }

    const qrScanUrl = `${req.protocol}://${req.get('host')}/s/${sticker.pin}`;
    return res.json({
      success: true,
      found: true,
      qrScanUrl,
      sticker: {
        id: sticker.id,
        pin: sticker.pin,
        status: sticker.status,
        activated_at: sticker.activated_at,
        created_at: sticker.created_at,
        profile_id: sticker.profile_id,
        organization_id: sticker.organization_id,
        order_id: sticker.order_id,
        scan_url: `/s/${sticker.pin}`,
        profile: profileData,
        organization: organizationData,
        order: orderData
      }
    });
  } catch (err: any) {
    console.error('Sticker lookup server error:');
    return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
  }
});


// Authenticated customer's own sticker & free-plan orders with print/delivery status
api.get('/orders/my', verifyUserServer, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const actingUser = (req as any).user;
  const supabase = getSupabaseServer();
  if (!supabase) return res.status(503).json({ success: false, error: 'Database service unavailable' });

  try {
    const { data: orders, error } = await supabase
      .from('orders')
      .select('id, quantity, unit_price, total_price, status, shipping_address, channel, created_at, updated_at, stickers(id, pin, status, print_status, printed_at, batch_id)')
      .eq('user_id', actingUser.id)
      .order('created_at', { ascending: false })
      .limit(20);

    if (error) throw error;
    return res.json({ success: true, orders: orders || [] });
  } catch {
    return res.status(500).json({ success: false, error: 'Failed to load orders.' });
  }
});

api.get('/admin/orders', verifyAdminServer, async (req, res) => {
  const supabase = getSupabaseServer();

  if (supabase) {
    try {
      const { data: orders, error } = await supabase
        .from('orders')
        .select('*, users(full_name, email, phone)')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return res.json({ success: true, orders: orders || [] });
    } catch (err: any) {
      return res.status(500).json({ error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  }

  return res.json({ success: true, orders: [] });
});

api.put('/admin/orders/:id/status', verifyAdminServer, async (req, res) => {
  const orderId = req.params.id;
  const { status } = req.body;
  const supabase = getSupabaseServer();

  if (status === 'paid') return res.status(409).json({success:false,code:'VERIFIED_PAYMENT_REQUIRED',error:'Paid status requires verified payment / Status dibayar memerlukan pembayaran disahkan'});

  if (!['pending', 'paid', 'shipped', 'delivered', 'cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Invalid order status' });
  }

  if (!supabase) return res.status(503).json({success:false,error:'Administrative storage unavailable / Storan pentadbiran tidak tersedia'});
  try {
    const {data,error}=await supabase.rpc('jaga_admin_set_status',{p_actor:(req as any).user.id,p_actor_auth:(req as any).authUser.id,
      p_target:orderId,p_kind:'order',p_status:status,p_request:req.body.requestId || crypto.randomUUID()});
    if (error || !data?.success) return res.status(error?.code==='42501'?409:503).json({success:false,code:'ORDER_STATUS_NOT_SAVED',error:'Order status was not saved. Check its payment and fulfillment state / Status pesanan tidak disimpan. Semak keadaan pembayaran dan pemenuhannya'});
    return res.json(data);
  } catch {return res.status(503).json({success:false,error:'Status was not saved / Status tidak disimpan'});}
});


// ============================================================================
// B2C BULK PRINT QUEUE & BATCH STICKER GENERATOR
// ============================================================================

// 1. Fetch B2C Print Queue with operational metadata only (NO private medical data)
api.get('/admin/b2c-print-queue', verifyAdminServer, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const supabase = getSupabaseServer();
  if (!supabase) {
    return res.status(500).json({ success: false, error: 'Database service unavailable' });
  }

  try {
    const statusFilter = (req.query.status as string) || 'unprinted';
    const isToday = req.query.today === 'true';
    const orderId = req.query.order_id as string;
    const batchId = req.query.batch_id as string;
    const search = req.query.search as string;

    // Base query for B2C stickers (strictly where organization_id IS NULL)
    let query = supabase
      .from('stickers')
      .select(`
        id,
        pin,
        status,
        print_status,
        printed_at,
        batch_id,
        created_at,
        order_id,
        orders (
          id,
          quantity,
          status,
          created_at
        )
      `)
      .is('organization_id', null)
      .order('created_at', { ascending: false });

    if (statusFilter === 'unprinted') {
      query = query.eq('print_status', 'unprinted');
    } else if (statusFilter === 'printed') {
      query = query.eq('print_status', 'printed');
    }

    if (isToday) {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      query = query.gte('created_at', todayStart.toISOString());
    }

    if (orderId && orderId.trim()) {
      query = query.eq('order_id', orderId.trim());
    }

    if (batchId && batchId.trim()) {
      query = query.eq('batch_id', batchId.trim());
    }

    if (search && search.trim()) {
      const cleaned = search.trim().toUpperCase().replace(/\s+/g, '');
      query = query.ilike('pin', `%${cleaned}%`);
    }

    const { data: rows, error } = await query;
    if (error) throw error;

    // Fetch aggregate queue counts
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [unprintedCountRes, printedCountRes, todayCountRes] = await Promise.all([
      supabase.from('stickers').select('id', { count: 'exact', head: true }).is('organization_id', null).eq('print_status', 'unprinted'),
      supabase.from('stickers').select('id', { count: 'exact', head: true }).is('organization_id', null).eq('print_status', 'printed'),
      supabase.from('stickers').select('id', { count: 'exact', head: true }).is('organization_id', null).eq('print_status', 'unprinted').gte('created_at', todayStart.toISOString())
    ]);

    // Format results with operational metadata only (NO medical data or emergency contacts)
    const formatted = (rows || []).map(row => {
      const ord = row.orders as any;
      return {
        id: row.id,
        pin: row.pin,
        status: row.status,
        print_status: row.print_status || 'unprinted',
        printed_at: row.printed_at,
        batch_id: row.batch_id,
        created_at: row.created_at,
        order_id: row.order_id,
        order_quantity: ord?.quantity || 1,
        order_status: ord?.status || null,
        order_created_at: ord?.created_at || row.created_at,
        scan_url: `/s/${row.pin}`
      };
    });

    return res.json({
      success: true,
      stickers: formatted,
      counts: {
        unprinted: unprintedCountRes.count ?? 0,
        printed: printedCountRes.count ?? 0,
        today_unprinted: todayCountRes.count ?? 0,
        total: (unprintedCountRes.count ?? 0) + (printedCountRes.count ?? 0)
      }
    });
  } catch (err: any) {
    console.error('B2C Print Queue error:');
    return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
  }
});

// 2. Mark Batch as Printed (Manual confirmation only; PDF generation does NOT auto-mark)
api.post('/admin/b2c-print-queue/mark-printed', verifyAdminServer, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const { sticker_ids, batch_id } = req.body;

  if (!Array.isArray(sticker_ids) || sticker_ids.length === 0) {
    return res.status(400).json({ success: false, error: 'Sila pilih sekurang-kurangnya satu pelekat / Please select at least one sticker' });
  }

  if (!batch_id || typeof batch_id !== 'string' || !batch_id.trim()) {
    return res.status(400).json({ success: false, error: 'ID Kelompok diperlukan / Batch ID is required' });
  }

  const supabase = getSupabaseServer();
  if (!supabase) {
    return res.status(500).json({ success: false, error: 'Database service unavailable' });
  }

  try {
    const cleanBatchId = batch_id.trim();
    const nowIso = new Date().toISOString();

    const { data: updated, error } = await supabase
      .from('stickers')
      .update({
        print_status: 'printed',
        printed_at: nowIso,
        batch_id: cleanBatchId
      })
      .in('id', sticker_ids)
      .is('organization_id', null)
      .select('id, pin, print_status, printed_at, batch_id');

    if (error) throw error;

    return res.json({
      success: true,
      updated_count: updated?.length || 0,
      batch_id: cleanBatchId,
      stickers: updated || []
    });
  } catch (err: any) {
    console.error('Mark printed error:');
    return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
  }
});

// 3. Explicit Admin Reprint action (Resets sticker back to unprinted for intentional reprint)
api.post('/admin/b2c-print-queue/reprint', verifyAdminServer, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const { sticker_ids } = req.body;

  if (!Array.isArray(sticker_ids) || sticker_ids.length === 0) {
    return res.status(400).json({ success: false, error: 'Sila pilih sekurang-kurangnya satu pelekat / Please select at least one sticker' });
  }

  const supabase = getSupabaseServer();
  if (!supabase) {
    return res.status(500).json({ success: false, error: 'Database service unavailable' });
  }

  try {
    const { data: resetStickers, error } = await supabase
      .from('stickers')
      .update({
        print_status: 'unprinted',
        printed_at: null
      })
      .in('id', sticker_ids)
      .is('organization_id', null)
      .select('id, pin, print_status');

    if (error) throw error;

    return res.json({
      success: true,
      reset_count: resetStickers?.length || 0,
      stickers: resetStickers || []
    });
  } catch (err: any) {
    console.error('Reprint reset error:');
    return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
  }
});

api.get('/admin/subscriptions', verifyAdminServer, async (req, res) => {
  const supabase = getSupabaseServer();

  if (supabase) {
    try {
      const { data: subs, error } = await supabase
        .from('subscriptions')
        .select('*, users(full_name, email, phone)')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return res.json({ success: true, subscriptions: subs || [] });
    } catch (err: any) {
      return res.status(500).json({ error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  }

  return res.status(503).json({ success: false, error: 'Database service unavailable' });
});

api.put('/admin/subscriptions/:userId/status', verifyAdminServer, async (req, res) => {
  const targetUserId = req.params.userId;
  const { status } = req.body;
  const supabase = getSupabaseServer();

  if (!['active', 'past_due', 'cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Invalid subscription status' });
  }

  if (!supabase) return res.status(503).json({success:false,error:'Administrative storage unavailable / Storan pentadbiran tidak tersedia'});
  try {
    const {data,error}=await supabase.rpc('jaga_admin_set_status', {p_actor:(req as any).user.id,p_actor_auth:(req as any).authUser.id,
      p_target:targetUserId,p_kind:'subscription',p_status:status,p_request:req.body.requestId || crypto.randomUUID()});
    if (error || !data?.success) return res.status(503).json({success:false,code:'ADMIN_STATUS_NOT_SAVED',error:'Status was not saved / Status tidak disimpan'});
    return res.json(data);
  } catch {return res.status(503).json({success:false,code:'ADMIN_STATUS_NOT_SAVED',error:'Status was not saved / Status tidak disimpan'});}
});


api.put('/admin/users/:userId/admin-flag', verifyAdminServer, async (req, res) => {
  const targetUserId = req.params.userId;
  const { isAdmin } = req.body;
  if (typeof isAdmin !== 'boolean') return res.status(400).json({ success:false, error:'isAdmin must be boolean / isAdmin mesti boolean' });
  const masterUserId = (process.env.JAGA_MASTER_ADMIN_USER_ID || '').trim();

  // Safeguard: Cannot demote the Master Admin founder account
  if (targetUserId === masterUserId && !isAdmin) {
    return res.status(403).json({
      success: false,
      error: 'Cannot revoke administrator status from the Master Admin founder account.'
    });
  }
  const supabase = getSupabaseServer();

  if (supabase) {
    try {
      const { data: target, error: lookupError } = await supabase.from('users').select('id,auth_user_id').eq('id',targetUserId).maybeSingle();
      if (lookupError) return res.status(503).json({ success:false, error:'Account verification unavailable / Pengesahan akaun tidak tersedia' });
      if (!target) return res.status(404).json({ success:false, error:'User not found' });
      if (!isAdmin && isDesignatedFounderRecord(target))
        return res.status(403).json({ success:false, error:'Cannot revoke administrator status from the founder / Tidak boleh membatalkan status pentadbir pengasas.' });
      const { data: updated, error } = await supabase
        .from('users')
        .update({ is_admin: !!isAdmin })
        .eq('id', targetUserId)
        .select('*')
        .single();

      if (error) throw error;
      // Pair the DB security ledger with the human actor from verified server auth.
      console.info('[Admin role change]', {
        actorUserId: (req as any).user.id, targetUserId, isAdmin: !!isAdmin
      });
      return res.json({ success: true, user: updated });
    } catch (err: any) {
      return res.status(500).json({ error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  }

  return res.json({ success: true, message: 'Admin status updated (Demo Mode)' });
});

// Admin: Delete User Account (Soft-deletion or Permanent Purge)
api.delete('/admin/users/:userId', verifyAdminServer, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const targetUserId = req.params.userId;
  const actingAdmin = (req as any).user;
  const isPermanent = req.body?.permanent === true || req.query?.permanent === 'true';
  const reason = (req.body?.reason || req.query?.reason || (isPermanent ? 'Permanent account purge by admin' : 'Soft-deletion by admin')).toString();

  // Guard: Admin cannot delete their own account
  if (targetUserId === actingAdmin.id) {
    return res.status(400).json({
      success: false,
      error: 'Admins cannot delete their own account.'
    });
  }

  // Guard: Never delete the Master Admin founder account
  const masterUserId = (process.env.JAGA_MASTER_ADMIN_USER_ID || '').trim();
  if (targetUserId === masterUserId) {
    return res.status(403).json({
      success: false,
      error: 'CANNOT_DELETE_MASTER_ADMIN: The designated founder Master Admin identity cannot be deleted.'
    });
  }

  const supabase = getSupabaseServer();
  if (supabase) {
    try {
      const nowIso = new Date().toISOString();

      // Check if target user exists
      const { data: targetUser, error: targetErr } = await supabase
        .from('users')
        .select('*')
        .eq('id', targetUserId)
        .maybeSingle();

      if (targetErr || !targetUser) {
        return res.status(404).json({ success: false, error: 'User not found.' });
      }

      if (isDesignatedFounderRecord(targetUser)) return res.status(403).json({ success:false, error:'Cannot delete the founder / Tidak boleh memadam pengasas' });

      // Fetch user profiles to handle attached stickers
      const { data: userProfiles } = await supabase
        .from('profiles')
        .select('id')
        .eq('user_id', targetUserId);
      const profileIds = (userProfiles || []).map(p => p.id);

      if (isPermanent) {
        return res.status(503).json({
          success: false,
          code: 'PERMANENT_DELETION_DISABLED',
          error: 'Pemadaman kekal pengguna dikunci sehingga skema pangkalan data baharu sedia. Sila gunakan penggantungan atau pemadaman sementara (soft-delete). / Permanent user deletion is safely disabled pending the security-first database rebuild. Use account suspension or soft-deletion instead.'
        });
      }

      // SOFT-DELETION (Deactivation):
      // 1. Soft delete all profiles under user
        await supabase
          .from('profiles')
          .update({ deleted_at: nowIso, updated_at: nowIso })
          .eq('user_id', targetUserId);

        // 2. Disable user stickers
        if (profileIds.length > 0) {
          await supabase
            .from('stickers')
            .update({ status: 'disabled' })
            .in('profile_id', profileIds);
        }

        // 3. Cancel user subscription
        await supabase
          .from('subscriptions')
          .update({ status: 'cancelled', updated_at: nowIso })
          .eq('user_id', targetUserId);

        // 4. Record in admin_audit_log
        await supabase.from('admin_audit_log').insert([{
          admin_user_id: actingAdmin.id,
          action: 'admin_delete_user_soft',
          target_user_id: targetUserId,
          details: {
            user_email: targetUser.email,
            user_phone: targetUser.phone,
            permanent: false,
            reason
          },
          created_at: nowIso
        }]);

        return res.json({
          success: true,
          permanent: false,
          message: 'User account has been soft-deleted and disabled.'
        });
    } catch (err: any) {
      console.error('Error deleting user by admin:');
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  }

  if (isPermanent) {
    return res.status(503).json({
      success: false,
      code: 'PERMANENT_DELETION_DISABLED',
      error: 'Permanent user deletion is safely disabled pending the security-first database rebuild.'
    });
  }

  return res.json({
    success: true,
    permanent: false,
    message: 'User soft-deleted (Demo Mode)'
  });
});

// Admin: Delete Account Deletion (Restore/Reactivate User Account)
api.post('/admin/users/:userId/restore', verifyAdminServer, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const targetUserId = req.params.userId;
  const actingAdmin = (req as any).user;
  const reason = (req.body?.reason || 'Account deletion restored by admin').toString();

  const supabase = getSupabaseServer();
  if (supabase) {
    try {
      const nowIso = new Date().toISOString();

      // Check if target user exists
      const { data: targetUser, error: targetErr } = await supabase
        .from('users')
        .select('*')
        .eq('id', targetUserId)
        .maybeSingle();

      if (targetErr || !targetUser) {
        return res.status(404).json({ success: false, error: 'User not found.' });
      }

      // 1. Restore all profiles under user (clear deleted_at)
      await supabase
        .from('profiles')
        .update({ deleted_at: null, updated_at: nowIso })
        .eq('user_id', targetUserId);

      // 2. Fetch user's profiles to reactivate stickers
      const { data: userProfiles } = await supabase
        .from('profiles')
        .select('id')
        .eq('user_id', targetUserId);
      const profileIds = (userProfiles || []).map(p => p.id);

      if (profileIds.length > 0) {
        await supabase
          .from('stickers')
          .update({ status: 'activated' })
          .in('profile_id', profileIds);
      }

      // 3. Reactivate subscription
      await supabase
        .from('subscriptions')
        .update({ status: 'active', updated_at: nowIso })
        .eq('user_id', targetUserId);

      // 4. Record in admin_audit_log
      await supabase.from('admin_audit_log').insert([{
        admin_user_id: actingAdmin.id,
        action: 'admin_restore_user_deletion',
        target_user_id: targetUserId,
        details: {
          user_email: targetUser.email,
          user_phone: targetUser.phone,
          reason
        },
        created_at: nowIso
      }]);

      return res.json({
        success: true,
        message: 'Account deletion reversed. Profiles restored, stickers re-enabled, and subscription activated.'
      });
    } catch (err: any) {
      console.error('Error restoring user deletion by admin:');
      return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
    }
  }

  return res.json({
    success: true,
    message: 'Account deletion reversed (Demo Mode)'
  });
});

// ============================================================================
// B2B ORGANIZATIONS, FIELD COLLECTIONS, & QUOTATIONS (INTERNAL USE ONLY)
// ============================================================================

// 1. Get info for worksite field collection tool
api.get('/organizations/:id/field-info', async (req, res) => {
  const orgId = req.params.id;
  const accessCode = (req.query.code || req.query.field_access_code || req.headers['x-field-access-code']) as string;

  if (!accessCode || typeof accessCode !== 'string') {
    return res.status(403).json({ success: false, error: 'Akses tidak sah / Invalid access code' });
  }

  const supabase = getSupabaseServer();
  if (!supabase) return res.status(500).json({ error: 'Supabase unavailable' });

  const { data: org, error } = await supabase
    .from('organizations')
    .select('id, name, category, status, field_access_code')
    .eq('id', orgId)
    .maybeSingle();

  if (error || !org || !org.field_access_code || org.field_access_code.toUpperCase() !== accessCode.trim().toUpperCase()) {
    return res.status(403).json({ success: false, error: 'Akses tidak sah / Invalid access code' });
  }

  if (org.status === 'archived' || org.status === 'ended') {
    return res.status(403).json({
      success: false,
      error: 'Organisasi ini telah diarkibkan. Onboarding pekerja baharu tidak dibenarkan. / This organization has been archived. New worker onboarding is not allowed.'
    });
  }

  return res.json({ 
    success: true, 
    organization: {
      id: org.id,
      name: org.name,
      category: org.category,
      status: org.status
    }
  });
});

// 2. Submit worker from worksite field collection tool
api.post('/field-collections', async (req, res) => {
  const clientIp = clientAddress(req);
  if (!await enforceSecurityAttempt(getSupabaseServer(),clientIp,'field',res)) return;

  const {
    organization_id,
    field_access_code,
    access_code,
    collected_by,
    full_name,
    worker_phone,
    blood_type,
    allergies,
    conditions,
    medications,
    emergency_contact_name,
    emergency_contact_phone,
    emergency_contact_relationship,
    safety_officer_name,
    safety_officer_phone,
    site_location,
    equipment_operated,
    vehicle_type,
    vehicle_plate,
    consent_confirmed
  } = req.body;

  const codeProvided = (field_access_code || access_code || req.headers['x-field-access-code']) as string;
  if (!codeProvided || typeof codeProvided !== 'string') {
    return res.status(403).json({ success: false, error: 'Akses tidak sah / Invalid access code' });
  }

  const supabase = getSupabaseServer();
  if (!supabase) return res.status(500).json({ error: 'Supabase unavailable' });

  // Validate organization and field_access_code
  const { data: org, error: orgErr } = await supabase
    .from('organizations')
    .select('id, field_access_code, status')
    .eq('id', organization_id)
    .maybeSingle();

  if (orgErr || !org || !org.field_access_code || org.field_access_code.toUpperCase() !== codeProvided.trim().toUpperCase()) {
    return res.status(403).json({ success: false, error: 'Akses tidak sah / Invalid access code' });
  }

  if (org.status === 'archived' || org.status === 'ended' || org.status === 'suspended') {
    return res.status(403).json({
      success: false,
      error: 'Organisasi ini telah diarkibkan atau digantung. Onboarding pekerja baharu disekat. / This organization is archived or suspended. New worker onboarding is blocked.'
    });
  }

  const textInputs={organization_id,collected_by,full_name,worker_phone,blood_type,allergies,conditions,medications,
    emergency_contact_name,emergency_contact_phone,emergency_contact_relationship,safety_officer_name,safety_officer_phone,
    site_location,equipment_operated,vehicle_type,vehicle_plate};
  if (Object.values(textInputs).some(value=>value!=null && (typeof value!=='string' || value.length>10000)))
    return res.status(400).json({success:false,code:'INVALID_WORKER_PAYLOAD',error:'Invalid worker details / Butiran pekerja tidak sah'});

  if (!organization_id || !collected_by || !full_name) {
    return res.status(400).json({ success: false, error: 'Sila lengkapkan maklumat wajib / Required fields missing' });
  }

  // Emergency contact name AND phone are BOTH strictly required
  if (!emergency_contact_name || !emergency_contact_name.trim() || !emergency_contact_phone || !emergency_contact_phone.trim()) {
    return res.status(400).json({
      success: false,
      error: 'Nama dan nombor telefon hubungan kecemasan adalah wajib / Emergency contact name and phone are both required.'
    });
  }

  const normContactPhone = normalizePhoneE164(emergency_contact_phone);
  if (!normContactPhone) {
    return res.status(400).json({
      success: false,
      error: 'Nombor telefon hubungan kecemasan mestilah nombor sah (+60...) / Emergency contact phone must be a valid Malaysian phone number (+60...).'
    });
  }

  // Safety Officer phone is strictly required for worksite alert routing
  if (!safety_officer_phone || !safety_officer_phone.trim()) {
    return res.status(400).json({ 
      success: false, 
      error: 'Nombor telefon pegawai keselamatan tapak (Safety Officer) wajib diisi / Safety officer phone number is required.' 
    });
  }

  const normSafetyPhone = normalizePhoneE164(safety_officer_phone);
  if (!normSafetyPhone) {
    return res.status(400).json({
      success: false,
      error: 'Nombor telefon pegawai keselamatan mestilah nombor sah (+60...) / Safety officer phone must be a valid Malaysian phone number (+60...).'
    });
  }

  // Worker phone (if provided) must be normalized
  let normWorkerPhone: string | null = null;
  if (worker_phone && worker_phone.trim()) {
    normWorkerPhone = normalizePhoneE164(worker_phone);
    if (!normWorkerPhone) {
      return res.status(400).json({
        success: false,
        error: 'Nombor telefon pekerja tidak sah (+60...) / Worker phone number must be valid (+60...).'
      });
    }
  }

  if (consent_confirmed !== true) {
    return res.status(400).json({ success: false, error: 'Persetujuan lisan pekerja diperlukan / Verbal consent required' });
  }

  const { contact_consent_confirmed } = req.body;
  if (contact_consent_confirmed !== true) {
    return res.status(400).json({
      success: false,
      error: 'Persetujuan perkongsian maklumat hubungan kecemasan dan pegawai keselamatan adalah wajib / Confirmation of permission to share emergency contact and safety officer details is required.'
    });
  }

  const { data, error } = await supabase
    .from('field_collections')
    .insert([{
      organization_id,
      collected_by: collected_by.trim(),
      full_name: full_name.trim(),
      worker_phone: normWorkerPhone,
      blood_type: blood_type || 'Unknown',
      allergies: allergies ? allergies.trim() : '',
      conditions: conditions ? conditions.trim() : '',
      medications: medications ? medications.trim() : '',
      emergency_contact_name: emergency_contact_name.trim(),
      emergency_contact_phone: normContactPhone,
      emergency_contact_relationship: emergency_contact_relationship ? emergency_contact_relationship.trim() : 'Contact',
      safety_officer_name: safety_officer_name ? safety_officer_name.trim() : null,
      safety_officer_phone: normSafetyPhone,
      site_location: site_location ? site_location.trim() : null,
      equipment_operated: equipment_operated ? equipment_operated.trim() : null,
      vehicle_type: vehicle_type ? vehicle_type.trim() : null,
      vehicle_plate: vehicle_plate ? vehicle_plate.trim() : null,
      consent_confirmed: true,
      contact_consent_confirmed: true,
      review_status: 'pending'
    }])
    .select('*')
    .single();

  if (error) {
    console.error('Error inserting field collection:');
    return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
  }

  return res.json({ success: true, record: data });
});

// 3. List all organizations with active worker count
api.get('/admin/organizations', verifyAdminServer, async (req, res) => {
  const supabase = getSupabaseServer();
  if (!supabase) return res.status(500).json({ error: 'Supabase unavailable' });

  const { data: orgs, error } = await supabase
    .from('organizations')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
  }

  // Count active profiles per organization
  const { data: profiles } = await supabase
    .from('profiles')
    .select('organization_id')
    .not('organization_id', 'is', null)
    .is('deleted_at', null);

  const counts: Record<string, number> = {};
  (profiles || []).forEach((p: any) => {
    if (p.organization_id) {
      counts[p.organization_id] = (counts[p.organization_id] || 0) + 1;
    }
  });

  const enriched = (orgs || []).map((o: any) => ({
    ...o,
    worker_count: counts[o.id] || 0
  }));

  return res.json({ success: true, organizations: enriched });
});

// 4. Create new organization
api.post('/admin/organizations', verifyAdminServer, async (req, res) => {
  const {
    name,
    category,
    contact_person,
    contact_email,
    contact_phone,
    billing_rate_per_worker = 3.99,
    sticker_unit_price = 5.00,
    status = 'active'
  } = req.body;

  if (!name || !category) {
    return res.status(400).json({ success: false, error: 'Name and category are required' });
  }

  const supabase = getSupabaseServer();
  if (!supabase) return res.status(500).json({ error: 'Supabase unavailable' });

  const { data, error } = await supabase
    .from('organizations')
    .insert([{
      name: name.trim(),
      category,
      contact_person: contact_person ? contact_person.trim() : null,
      contact_email: contact_email ? contact_email.trim() : null,
      contact_phone: contact_phone ? contact_phone.trim() : null,
      billing_rate_per_worker: Number(billing_rate_per_worker) || 3.99,
      sticker_unit_price: Number(sticker_unit_price) || 5.00,
      field_access_code: generateFieldAccessCode(),
      status
    }])
    .select('*')
    .single();


  if (error) {
    return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
  }

  return res.json({ success: true, organization: data });
});

// 5. Get organization details with worker count
api.get('/admin/organizations/:id', verifyAdminServer, async (req, res) => {
  const orgId = req.params.id;
  const supabase = getSupabaseServer();
  if (!supabase) return res.status(500).json({ error: 'Supabase unavailable' });

  const { data: org, error } = await supabase
    .from('organizations')
    .select('*')
    .eq('id', orgId)
    .single();

  if (error || !org) {
    return res.status(404).json({ success: false, error: 'Organization not found' });
  }

  const { count } = await supabase
    .from('profiles')
    .select('*', { count: 'exact', head: true })
    .eq('organization_id', orgId)
    .is('deleted_at', null);

  return res.json({
    success: true,
    organization: { ...org, worker_count: count || 0 }
  });
});

// 6. Review queue: fetch field collections for an org
api.get('/admin/organizations/:id/review', verifyAdminServer, async (req, res) => {
  const orgId = req.params.id;
  const statusFilter = req.query.status as string;
  const supabase = getSupabaseServer();
  if (!supabase) return res.status(500).json({ error: 'Supabase unavailable' });

  const { data: org } = await supabase
    .from('organizations')
    .select('*')
    .eq('id', orgId)
    .maybeSingle();

  let query = supabase
    .from('field_collections')
    .select('*')
    .eq('organization_id', orgId);

  if (statusFilter) {
    query = query.eq('review_status', statusFilter);
  }

  const { data, error } = await query.order('created_at', { ascending: false });

  if (error) {
    return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
  }

  // Fetch stickers for this org to enrich approved records with QR/Sticker details
  const { data: orgStickers } = await supabase
    .from('stickers')
    .select('id, pin, status, activated_at, profile_id')
    .eq('organization_id', orgId);

  const stickerMapByStickerId = new Map<string, any>();
  const stickerMapByProfileId = new Map<string, any>();
  (orgStickers || []).forEach((st: any) => {
    if (st.id) stickerMapByStickerId.set(st.id, st);
    if (st.profile_id) stickerMapByProfileId.set(st.profile_id, st);
  });

  const enrichedRecords = (data || []).map((rec: any) => {
    let linkedSticker = null;
    if (rec.sticker_id && stickerMapByStickerId.has(rec.sticker_id)) {
      linkedSticker = stickerMapByStickerId.get(rec.sticker_id);
    } else if (rec.profile_id && stickerMapByProfileId.has(rec.profile_id)) {
      linkedSticker = stickerMapByProfileId.get(rec.profile_id);
    }
    return {
      ...rec,
      sticker: linkedSticker ? {
        id: linkedSticker.id,
        pin: linkedSticker.pin,
        status: linkedSticker.status,
        activated_at: linkedSticker.activated_at,
        scan_url: `/s/${linkedSticker.pin}`
      } : null
    };
  });

  return res.json({ success: true, organization: org || null, records: enrichedRecords });
});

// 6b. Get active workers for an organization with sticker details
api.get('/admin/organizations/:id/workers', verifyAdminServer, async (req, res) => {
  const orgId = req.params.id;
  const supabase = getSupabaseServer();
  if (!supabase) return res.status(500).json({ error: 'Supabase unavailable' });

  try {
    // 1. Fetch non-deleted profiles for this organization
    const { data: profiles, error: profErr } = await supabase
      .from('profiles')
      .select('id, full_name, profile_label, worker_phone, blood_type, allergies, conditions, medications, site_location, safety_officer_name, safety_officer_phone, equipment_operated, vehicle_type, vehicle_plate, created_at')
      .eq('organization_id', orgId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false });

    if (profErr) {
      return res.status(500).json({ success: false, error: 'Worker update failed / Kemas kini pekerja gagal' });
    }

    const profileList = profiles || [];
    const profileIds = profileList.map(p => p.id);

    // 2. Fetch primary emergency contact per profile
    const contactDetailMap = new Map<string, { name: string; phone: string; relationship: string }>();
    if (profileIds.length > 0) {
      const { data: contacts } = await supabase
        .from('emergency_contacts')
        .select('profile_id, name, phone, relationship, priority_order')
        .in('profile_id', profileIds)
        .order('priority_order', { ascending: true });

      (contacts || []).forEach((c: any) => {
        if (c.profile_id && !contactDetailMap.has(c.profile_id)) {
          contactDetailMap.set(c.profile_id, {
            name: c.name || '',
            phone: c.phone || '',
            relationship: c.relationship || 'Contact'
          });
        }
      });
    }

    // 3. Fetch latest scan date for these profiles
    const lastScanMap = new Map<string, string>();
    if (profileIds.length > 0) {
      const { data: scans } = await supabase
        .from('scans')
        .select('profile_id, scanned_at')
        .in('profile_id', profileIds)
        .order('scanned_at', { ascending: false });

      (scans || []).forEach(s => {
        if (!lastScanMap.has(s.profile_id)) {
          lastScanMap.set(s.profile_id, s.scanned_at);
        }
      });
    }

    // 4. Fetch stickers linked directly to these profiles
    const stickerMap = new Map<string, any>();
    if (profileIds.length > 0) {
      const { data: stickers } = await supabase
        .from('stickers')
        .select('id, pin, status, activated_at, profile_id')
        .in('profile_id', profileIds);

      (stickers || []).forEach((st: any) => {
        if (st.profile_id && !stickerMap.has(st.profile_id)) {
          stickerMap.set(st.profile_id, st);
        }
      });
    }

    // 5. Construct response workers list
    const workers = profileList.map((p: any) => {
      const st = stickerMap.get(p.id);
      const sticker = st ? {
        id: st.id,
        pin: st.pin,
        status: st.status,
        activated_at: st.activated_at,
        scan_url: `/s/${st.pin}`
      } : null;
      const primaryContact = contactDetailMap.get(p.id) || null;

      return {
        id: p.id,
        full_name: p.full_name || p.profile_label || 'Pekerja',
        worker_phone: p.worker_phone || '',
        blood_type: p.blood_type || 'Unknown',
        allergies: p.allergies || '',
        conditions: p.conditions || '',
        medications: p.medications || '',
        site_location: p.site_location || '',
        has_emergency_contact: !!primaryContact,
        emergency_contact: primaryContact,
        safety_officer_name: p.safety_officer_name || '',
        safety_officer_phone: p.safety_officer_phone || '',
        equipment_operated: p.equipment_operated || '',
        vehicle_type: p.vehicle_type || '',
        vehicle_plate: p.vehicle_plate || '',
        last_scan_date: lastScanMap.get(p.id) || null,
        sticker
      };
    });

    return res.json({ success: true, workers });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
  }
});

// 6b-detail. Get single B2B worker profile with full editable details
api.get('/admin/organizations/:id/workers/:workerId', verifyAdminServer, async (req, res) => {
  const { id: orgId, workerId } = req.params;
  const supabase = getSupabaseServer();
  if (!supabase) return res.status(500).json({ success: false, error: 'Supabase unavailable' });

  try {
    const { data: profile, error: profErr } = await supabase
      .from('profiles')
      .select('id, organization_id, full_name, profile_label, worker_phone, blood_type, allergies, conditions, medications, site_location, safety_officer_name, safety_officer_phone, equipment_operated, vehicle_type, vehicle_plate, updated_at, created_at')
      .eq('id', workerId)
      .is('deleted_at', null)
      .maybeSingle();

    if (profErr) {
      return res.status(500).json({ success: false, error: 'Failed to load worker details / Gagal memuatkan butiran pekerja' });
    }
    if (!profile) {
      return res.status(404).json({ success: false, error: 'Worker profile not found / Profil pekerja tidak ditemui' });
    }
    if (profile.organization_id !== orgId) {
      return res.status(403).json({ success: false, error: 'Cross-organization access rejected / Akses rentas organisasi ditolak' });
    }

    const [{ data: contacts }, { data: stickerRow }] = await Promise.all([
      supabase
        .from('emergency_contacts')
        .select('id, name, phone, relationship, priority_order')
        .eq('profile_id', workerId)
        .order('priority_order', { ascending: true })
        .limit(1),
      supabase
        .from('stickers')
        .select('id, pin, status, activated_at')
        .eq('profile_id', workerId)
        .maybeSingle()
    ]);

    const primaryContact = contacts && contacts[0] ? {
      name: contacts[0].name || '',
      phone: contacts[0].phone || '',
      relationship: contacts[0].relationship || 'Contact'
    } : null;

    return res.json({
      success: true,
      worker: {
        id: profile.id,
        full_name: profile.full_name || profile.profile_label || '',
        worker_phone: profile.worker_phone || '',
        blood_type: profile.blood_type || 'Unknown',
        allergies: profile.allergies || '',
        conditions: profile.conditions || '',
        medications: profile.medications || '',
        site_location: profile.site_location || '',
        safety_officer_name: profile.safety_officer_name || '',
        safety_officer_phone: profile.safety_officer_phone || '',
        equipment_operated: profile.equipment_operated || '',
        vehicle_type: profile.vehicle_type || '',
        vehicle_plate: profile.vehicle_plate || '',
        emergency_contact: primaryContact,
        sticker: stickerRow ? {
          id: stickerRow.id,
          pin: stickerRow.pin,
          status: stickerRow.status,
          activated_at: stickerRow.activated_at,
          scan_url: `/s/${stickerRow.pin}`
        } : null
      }
    });
  } catch {
    return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
  }
});

// 6b-update. Atomically update a B2B worker profile, emergency contact, placeholder user, field collection & audit log
api.patch('/admin/organizations/:id/workers/:workerId', verifyAdminServer, async (req, res) => {
  const { id: orgId, workerId } = req.params;
  const supabase = getSupabaseServer();
  if (!supabase) return res.status(500).json({ success: false, error: 'Supabase unavailable' });

  const body = req.body || {};
  const textFields = [
    body.full_name,
    body.worker_phone,
    body.blood_type,
    body.allergies,
    body.conditions,
    body.medications,
    body.emergency_contact_name,
    body.emergency_contact_phone,
    body.emergency_contact_relationship,
    body.safety_officer_name,
    body.safety_officer_phone,
    body.site_location,
    body.equipment_operated,
    body.vehicle_type,
    body.vehicle_plate,
    body.reason
  ];

  if (textFields.some(v => v != null && (typeof v !== 'string' || v.length > 10000))) {
    return res.status(400).json({
      success: false,
      error: 'Format butiran pekerja tidak sah / Invalid worker field format or length'
    });
  }

  const cleanName = (body.full_name || '').trim();
  if (cleanName.length < 2 || cleanName.length > 100) {
    return res.status(400).json({
      success: false,
      error: 'Nama pekerja mestilah antara 2 hingga 100 aksara / Worker name must be between 2 and 100 characters.'
    });
  }

  const contactName = (body.emergency_contact_name || '').trim();
  const contactPhoneRaw = (body.emergency_contact_phone || '').trim();
  if (!contactName || !contactPhoneRaw) {
    return res.status(400).json({
      success: false,
      error: 'Nama dan nombor telefon hubungan kecemasan adalah wajib / Emergency contact name and phone are both required.'
    });
  }

  const normContactPhone = normalizePhoneE164(contactPhoneRaw);
  if (!normContactPhone) {
    return res.status(400).json({
      success: false,
      error: 'Nombor telefon hubungan kecemasan tidak sah (+60...) / Emergency contact phone number is invalid.'
    });
  }

  const safetyPhoneRaw = (body.safety_officer_phone || '').trim();
  if (!safetyPhoneRaw) {
    return res.status(400).json({
      success: false,
      error: 'Nombor telefon pegawai keselamatan adalah wajib / Safety officer phone number is required.'
    });
  }

  const normSafetyPhone = normalizePhoneE164(safetyPhoneRaw);
  if (!normSafetyPhone) {
    return res.status(400).json({
      success: false,
      error: 'Nombor telefon pegawai keselamatan tidak sah (+60...) / Safety officer phone number is invalid.'
    });
  }

  let normWorkerPhone: string | null = null;
  if (body.worker_phone && body.worker_phone.trim()) {
    normWorkerPhone = normalizePhoneE164(body.worker_phone.trim());
    if (!normWorkerPhone) {
      return res.status(400).json({
        success: false,
        error: 'Nombor telefon pekerja tidak sah (+60...) / Worker phone number is invalid.'
      });
    }
  }

  try {
    const { data: existing, error: fetchErr } = await supabase
      .from('profiles')
      .select('id, organization_id')
      .eq('id', workerId)
      .is('deleted_at', null)
      .maybeSingle();

    if (fetchErr) {
      return res.status(500).json({ success: false, error: 'Failed to verify worker record / Gagal mengesahkan rekod pekerja' });
    }
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Worker profile not found / Profil pekerja tidak ditemui' });
    }
    if (!existing.organization_id || existing.organization_id !== orgId) {
      return res.status(403).json({
        success: false,
        error: 'Cross-organization modification rejected / Pengubahsuaian rentas organisasi ditolak'
      });
    }

    const actingUser = (req as any).user || (req as any).authUser;
    const { data: rpcResult, error: rpcErr } = await supabase.rpc('admin_update_b2b_worker', {
      p_organization_id: orgId,
      p_profile_id: workerId,
      p_actor_user_id: actingUser?.id || null,
      p_actor_email: String(actingUser?.email || 'admin'),
      p_full_name: cleanName,
      p_worker_phone: normWorkerPhone,
      p_blood_type: (body.blood_type || 'Unknown').trim() || 'Unknown',
      p_allergies: (body.allergies || '').trim(),
      p_conditions: (body.conditions || '').trim(),
      p_medications: (body.medications || '').trim(),
      p_contact_name: contactName,
      p_contact_phone: normContactPhone,
      p_contact_relationship: (body.emergency_contact_relationship || '').trim() || 'Contact',
      p_safety_officer_name: (body.safety_officer_name || '').trim(),
      p_safety_officer_phone: normSafetyPhone,
      p_site_location: (body.site_location || '').trim(),
      p_equipment_operated: (body.equipment_operated || '').trim(),
      p_vehicle_type: (body.vehicle_type || '').trim(),
      p_vehicle_plate: (body.vehicle_plate || '').trim(),
      p_reason: body.reason ? String(body.reason).trim() : null
    });

    if (rpcErr || !rpcResult) {
      console.error('[B2B Worker Update RPC Failed]:', rpcErr?.message);
      return res.status(500).json({
        success: false,
        error: 'Gagal mengemaskini butiran pekerja / Failed to update worker details'
      });
    }

    return res.json({
      success: true,
      profileId: rpcResult.profile_id || workerId,
      updatedAt: rpcResult.updated_at || new Date().toISOString()
    });
  } catch {
    return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
  }
});

// 6b-delete. Soft-delete a B2B worker from an organization and safely unlink any assigned sticker
api.delete('/admin/organizations/:id/workers/:workerId', verifyAdminServer, async (req, res) => {
  const { id: orgId, workerId } = req.params;
  if (!orgId || !workerId) {
    return res.status(400).json({ success: false, error: 'Missing organization ID or worker ID' });
  }

  const supabase = getSupabaseServer();
  if (!supabase) return res.status(500).json({ success: false, error: 'Supabase unavailable' });

  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  try {
    // 1. Fetch active worker profile
    const { data: worker, error: fetchErr } = await supabase
      .from('profiles')
      .select('id, user_id, organization_id, full_name')
      .eq('id', workerId)
      .is('deleted_at', null)
      .maybeSingle();

    if (fetchErr) {
      return res.status(500).json({ success: false, error: 'Failed to verify worker record / Gagal mengesahkan rekod pekerja' });
    }
    if (!worker) {
      return res.status(404).json({ success: false, error: 'Worker profile not found / Profil pekerja tidak ditemui' });
    }

    // 2. Ownership & B2B/B2C separation verification
    if (!worker.organization_id || worker.organization_id !== orgId) {
      return res.status(403).json({
        success: false,
        error: 'Cross-organization deletion rejected / Pemadaman rentas organisasi ditolak'
      });
    }

    // 3. Find and safely unlink any assigned physical sticker(s) (never corrupt physical hardware)
    const { data: linkedStickers, error: stickerFetchErr } = await supabase
      .from('stickers')
      .select('id, pin, status, organization_id')
      .eq('profile_id', workerId);

    if (stickerFetchErr) throw stickerFetchErr;

    const stickerRows = linkedStickers || [];
    if (stickerRows.length > 0) {
      const stickerIds = stickerRows.map((s: any) => s.id);
      const { error: stickerUpdateErr } = await supabase
        .from('stickers')
        .update({
          profile_id: null,
          status: 'unclaimed'
        })
        .in('id', stickerIds);
      if (stickerUpdateErr) throw stickerUpdateErr;
    }

    // 4. Soft-delete worker profile (never touch consumer users)
    const nowIso = new Date().toISOString();
    const { error: profileDeleteErr } = await supabase
      .from('profiles')
      .update({
        deleted_at: nowIso,
        is_active: false
      })
      .eq('id', workerId)
      .eq('organization_id', orgId);

    if (profileDeleteErr) throw profileDeleteErr;

    // 5. Record audit log entry (best-effort)
    const actingUser = (req as any).user || (req as any).authUser;
    try {
      await supabase.from('admin_audit_log').insert([{
        admin_user_id: actingUser?.id || null,
        action: 'admin_delete_b2b_worker',
        target_user_id: null,
        details: {
          actor_email: String(actingUser?.email || 'admin'),
          actor_role: 'admin',
          target_entity: 'organization',
          target_id: workerId,
          organization_id: orgId,
          profile_id: workerId,
          full_name: worker.full_name,
          unassigned_sticker_pins: stickerRows.map((s: any) => s.pin),
          reason: reason || 'Admin removed worker from organization roster',
          request_id: crypto.randomUUID(),
          timestamp: nowIso
        },
        created_at: nowIso
      }]);
    } catch {
      console.warn('[AdminAudit] Failed to record admin_delete_b2b_worker audit log');
    }

    return res.json({
      success: true,
      profileId: workerId,
      unassignedStickerPins: stickerRows.map((s: any) => s.pin),
      message: 'Pekerja berjaya dikeluarkan daripada organisasi / Worker successfully removed from organization'
    });
  } catch {
    return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
  }
});

// 6c. Admin direct single or batch worker onboarding (with optional immediate QR activation)
api.post('/admin/organizations/:id/workers/batch', verifyAdminServer, async (req, res) => {
  const orgId = req.params.id;
  const supabase = getSupabaseServer();
  if (!supabase) return res.status(500).json({ success: false, error: 'Supabase unavailable' });

  const {
    workers,
    autoApprove = true,
    consentConfirmed,
    contactConsentConfirmed,
    defaults = {}
  } = req.body || {};

  if (!Array.isArray(workers) || workers.length === 0 || workers.length > 200) {
    return res.status(400).json({
      success: false,
      error: 'Sila masukkan antara 1 hingga 200 rekod pekerja / Please provide between 1 and 200 worker records.'
    });
  }

  if (consentConfirmed !== true || contactConsentConfirmed !== true) {
    return res.status(400).json({
      success: false,
      error: 'Persetujuan PDPA pekerja dan kebenaran perkongsian kontak kecemasan adalah wajib / Worker PDPA consent and emergency contact sharing consent are both required.'
    });
  }

  const { data: org, error: orgErr } = await supabase
    .from('organizations')
    .select('id, status, contact_person, contact_phone')
    .eq('id', orgId)
    .maybeSingle();

  if (orgErr) {
    return res.status(503).json({
      success: false,
      error: 'Pengesahan organisasi tidak tersedia / Organization verification unavailable.'
    });
  }
  if (!org) {
    return res.status(404).json({
      success: false,
      error: 'Organisasi tidak ditemui / Organization not found.'
    });
  }
  if (org.status !== 'active') {
    return res.status(409).json({
      success: false,
      error: 'Organisasi tidak aktif; penambahan pekerja disekat / Organization is not active; adding workers is blocked.'
    });
  }

  const shouldAutoApprove = autoApprove !== false;
  const collectedBy = String((req as any).user?.email || (req as any).authUser?.email || 'Admin').trim();
  const defaultSafetyName = typeof defaults?.safety_officer_name === 'string' ? defaults.safety_officer_name.trim() : '';
  const defaultSafetyPhone = typeof defaults?.safety_officer_phone === 'string' ? defaults.safety_officer_phone.trim() : '';
  const defaultSiteLoc = typeof defaults?.site_location === 'string' ? defaults.site_location.trim() : '';

  const results: Array<{
    rowIndex: number;
    full_name: string;
    status: 'approved' | 'pending' | 'error';
    error?: string;
    recordId?: string;
    profileId?: string;
    stickerId?: string;
    pin?: string;
    stickerUrl?: string;
  }> = [];

  for (let i = 0; i < workers.length; i++) {
    const item = workers[i] || {};
    const rawName = typeof item.full_name === 'string' ? item.full_name.trim() : '';

    const textValues = [
      item.full_name,
      item.worker_phone,
      item.blood_type,
      item.allergies,
      item.conditions,
      item.medications,
      item.emergency_contact_name,
      item.emergency_contact_phone,
      item.emergency_contact_relationship,
      item.safety_officer_name,
      item.safety_officer_phone,
      item.site_location,
      item.equipment_operated,
      item.vehicle_type,
      item.vehicle_plate
    ];

    if (textValues.some(v => v != null && (typeof v !== 'string' || v.length > 10000))) {
      results.push({
        rowIndex: i,
        full_name: rawName || `Row ${i + 1}`,
        status: 'error',
        error: 'Butiran pekerja tidak sah / Invalid worker field format or length'
      });
      continue;
    }

    if (!rawName) {
      results.push({
        rowIndex: i,
        full_name: `Row ${i + 1}`,
        status: 'error',
        error: 'Nama penuh pekerja wajib diisi / Worker full name is required'
      });
      continue;
    }

    const contactName = (item.emergency_contact_name || '').trim();
    const contactPhoneRaw = (item.emergency_contact_phone || '').trim();
    if (!contactName || !contactPhoneRaw) {
      results.push({
        rowIndex: i,
        full_name: rawName,
        status: 'error',
        error: 'Nama & telefon kontak kecemasan wajib / Emergency contact name and phone are required'
      });
      continue;
    }

    const normContactPhone = normalizePhoneE164(contactPhoneRaw);
    if (!normContactPhone) {
      results.push({
        rowIndex: i,
        full_name: rawName,
        status: 'error',
        error: `Nombor telefon kontak tidak sah (${contactPhoneRaw}) / Invalid emergency contact phone`
      });
      continue;
    }

    const safetyName = (item.safety_officer_name || defaultSafetyName || org.contact_person || '').trim();
    const safetyPhoneRaw = (item.safety_officer_phone || defaultSafetyPhone || org.contact_phone || '').trim();
    if (!safetyPhoneRaw) {
      results.push({
        rowIndex: i,
        full_name: rawName,
        status: 'error',
        error: 'Nombor telefon pegawai keselamatan wajib / Safety officer phone is required'
      });
      continue;
    }

    const normSafetyPhone = normalizePhoneE164(safetyPhoneRaw);
    if (!normSafetyPhone) {
      results.push({
        rowIndex: i,
        full_name: rawName,
        status: 'error',
        error: `Nombor telefon pegawai keselamatan tidak sah (${safetyPhoneRaw}) / Invalid safety officer phone`
      });
      continue;
    }

    let normWorkerPhone: string | null = null;
    if (item.worker_phone && item.worker_phone.trim()) {
      normWorkerPhone = normalizePhoneE164(item.worker_phone.trim());
      if (!normWorkerPhone) {
        results.push({
          rowIndex: i,
          full_name: rawName,
          status: 'error',
          error: `Nombor telefon pekerja tidak sah (${item.worker_phone}) / Invalid worker phone`
        });
        continue;
      }
    }

    const bloodType = (item.blood_type || 'Unknown').trim() || 'Unknown';
    const allergies = (item.allergies || '').trim();
    const conditions = (item.conditions || '').trim();
    const medications = (item.medications || '').trim();
    const contactRel = (item.emergency_contact_relationship || '').trim() || 'Contact';
    const siteLocation = (item.site_location || defaultSiteLoc || '').trim();
    const equipmentOperated = (item.equipment_operated || '').trim();
    const vehicleType = (item.vehicle_type || '').trim();
    const vehiclePlate = (item.vehicle_plate || '').trim();

    const { data: inserted, error: insertErr } = await supabase
      .from('field_collections')
      .insert([{
        organization_id: orgId,
        collected_by: collectedBy,
        full_name: rawName,
        worker_phone: normWorkerPhone,
        blood_type: bloodType,
        allergies,
        conditions,
        medications,
        emergency_contact_name: contactName,
        emergency_contact_phone: normContactPhone,
        emergency_contact_relationship: contactRel,
        safety_officer_name: safetyName || null,
        safety_officer_phone: normSafetyPhone,
        site_location: siteLocation || null,
        equipment_operated: equipmentOperated || null,
        vehicle_type: vehicleType || null,
        vehicle_plate: vehiclePlate || null,
        consent_confirmed: true,
        contact_consent_confirmed: true,
        review_status: 'pending'
      }])
      .select('id')
      .single();

    if (insertErr || !inserted) {
      results.push({
        rowIndex: i,
        full_name: rawName,
        status: 'error',
        error: 'Gagal menyimpan rekod pekerja / Failed to save worker record'
      });
      continue;
    }

    if (!shouldAutoApprove) {
      results.push({
        rowIndex: i,
        full_name: rawName,
        status: 'pending',
        recordId: inserted.id
      });
      continue;
    }

    try {
      const { data: rpcResult, error: rpcErr } = await supabase.rpc('approve_field_collection', {
        p_record_id: inserted.id,
        p_full_name: rawName,
        p_worker_phone: normWorkerPhone,
        p_blood_type: bloodType,
        p_allergies: allergies,
        p_conditions: conditions,
        p_medications: medications,
        p_contact_name: contactName,
        p_contact_phone: normContactPhone,
        p_contact_relationship: contactRel,
        p_safety_officer_name: safetyName || '',
        p_safety_officer_phone: normSafetyPhone,
        p_site_location: siteLocation || '',
        p_equipment_operated: equipmentOperated || '',
        p_vehicle_type: vehicleType || '',
        p_vehicle_plate: vehiclePlate || ''
      });

      if (rpcErr || !rpcResult) {
        results.push({
          rowIndex: i,
          full_name: rawName,
          status: 'error',
          error: 'Disimpan ke barisan semakan, tetapi pengaktifan QR gagal / Saved to review queue, but QR activation failed',
          recordId: inserted.id
        });
        continue;
      }

      results.push({
        rowIndex: i,
        full_name: rawName,
        status: 'approved',
        recordId: inserted.id,
        profileId: rpcResult.profile_id,
        stickerId: rpcResult.sticker_id,
        pin: rpcResult.pin,
        stickerUrl: rpcResult.sticker_url
      });
    } catch {
      results.push({
        rowIndex: i,
        full_name: rawName,
        status: 'error',
        error: 'Pengaktifan QR gagal / QR activation exception',
        recordId: inserted.id
      });
    }
  }

  const succeeded = results.filter(r => r.status === 'approved' || r.status === 'pending').length;
  const failed = results.length - succeeded;

  return res.json({
    success: true,
    total: results.length,
    succeeded,
    failed,
    results
  });
});

// 7. Approve field collection entry atomically via Postgres Function (SECURITY DEFINER)
api.post('/admin/field-collections/:id/approve', verifyAdminServer, async (req, res) => {
  const recordId = req.params.id;
  const editedData = req.body?.editedData || {};
  const supabase = getSupabaseServer();
  if (!supabase) return res.status(500).json({ error: 'Supabase unavailable' });

  // Fetch record
  const { data: record, error: fetchErr } = await supabase
    .from('field_collections')
    .select('*')
    .eq('id', recordId)
    .single();

  if (fetchErr || !record) {
    return res.status(404).json({ success: false, error: 'Record not found' });
  }

  if (record.review_status !== 'pending') {
    return res.status(400).json({ success: false, error: `Record already ${record.review_status}` });
  }

  const approvalOrg = await supabase.from('organizations').select('id,status').eq('id', record.organization_id).maybeSingle();
  if (approvalOrg.error) return res.status(503).json({ success: false, error: 'Organization verification unavailable / Pengesahan organisasi tidak tersedia' });
  if (!approvalOrg.data || approvalOrg.data.status !== 'active') return res.status(409).json({ success: false, error: 'Organization is not active; approval blocked / Organisasi tidak aktif; kelulusan disekat' });

  // Task 7: Server-side validation of worker and contact consent
  if (record.consent_confirmed !== true || record.contact_consent_confirmed !== true) {
    return res.status(400).json({
      success: false,
      error: 'Persetujuan pekerja dan kebenaran perkongsian hubungan kecemasan adalah wajib sebelum kelulusan. / Worker verbal consent and contact sharing consent are both required prior to approval.'
    });
  }

  // Merge any edits from reviewer
  const finalFullName = (editedData.full_name || record.full_name || '').trim();
  const finalWorkerPhone = editedData.worker_phone !== undefined ? editedData.worker_phone : (record.worker_phone || null);
  const finalBloodType = editedData.blood_type || record.blood_type || 'Unknown';
  const finalAllergies = editedData.allergies !== undefined ? editedData.allergies : (record.allergies || '');
  const finalConditions = editedData.conditions !== undefined ? editedData.conditions : (record.conditions || '');
  const finalMedications = editedData.medications !== undefined ? editedData.medications : (record.medications || '');
  const finalContactName = (editedData.emergency_contact_name !== undefined ? editedData.emergency_contact_name : (record.emergency_contact_name || '')).trim();
  const finalContactPhone = (editedData.emergency_contact_phone !== undefined ? editedData.emergency_contact_phone : (record.emergency_contact_phone || '')).trim();
  const finalContactRel = (editedData.emergency_contact_relationship !== undefined ? editedData.emergency_contact_relationship : (record.emergency_contact_relationship || '')).trim();
  const finalSafetyName = (editedData.safety_officer_name !== undefined ? editedData.safety_officer_name : (record.safety_officer_name || '')).trim();
  const finalSafetyPhone = (editedData.safety_officer_phone !== undefined ? editedData.safety_officer_phone : (record.safety_officer_phone || '')).trim();
  const finalSiteLoc = (editedData.site_location !== undefined ? editedData.site_location : (record.site_location || '')).trim();
  const finalEquip = (editedData.equipment_operated !== undefined ? editedData.equipment_operated : (record.equipment_operated || '')).trim();
  const finalVehType = (editedData.vehicle_type !== undefined ? editedData.vehicle_type : (record.vehicle_type || '')).trim();
  const finalVehPlate = (editedData.vehicle_plate !== undefined ? editedData.vehicle_plate : (record.vehicle_plate || '')).trim();

  // Validation: require BOTH emergency contact name and phone
  if (!finalContactName || !finalContactPhone) {
    return res.status(400).json({
      success: false,
      error: 'Nama dan nombor telefon hubungan kecemasan adalah wajib / Emergency contact name and phone are both required.'
    });
  }

  const normContactPhone = normalizePhoneE164(finalContactPhone);
  if (!normContactPhone) {
    return res.status(400).json({
      success: false,
      error: 'Nombor telefon hubungan kecemasan tidak sah (+60...) / Emergency contact phone number is invalid.'
    });
  }

  // Validation: require safety_officer_phone for org-linked profiles
  if (!finalSafetyPhone) {
    return res.status(400).json({
      success: false,
      error: 'Nombor telefon pegawai keselamatan adalah wajib / Safety officer phone number is required.'
    });
  }

  const normSafetyPhone = normalizePhoneE164(finalSafetyPhone);
  if (!normSafetyPhone) {
    return res.status(400).json({
      success: false,
      error: 'Nombor telefon pegawai keselamatan tidak sah (+60...) / Safety officer phone number is invalid.'
    });
  }

  // Validation: normalize worker phone if provided
  let normWorkerPhone: string | null = null;
  if (finalWorkerPhone && String(finalWorkerPhone).trim()) {
    normWorkerPhone = normalizePhoneE164(String(finalWorkerPhone));
    if (!normWorkerPhone) {
      return res.status(400).json({
        success: false,
        error: 'Nombor telefon pekerja tidak sah (+60...) / Worker phone number is invalid.'
      });
    }
  }

  // Execute atomic approval inside Postgres transaction
  try {
    const { data: rpcResult, error: rpcErr } = await supabase.rpc('approve_field_collection', {
      p_record_id: recordId,
      p_full_name: finalFullName,
      p_worker_phone: normWorkerPhone,
      p_blood_type: finalBloodType,
      p_allergies: finalAllergies,
      p_conditions: finalConditions,
      p_medications: finalMedications,
      p_contact_name: finalContactName,
      p_contact_phone: normContactPhone,
      p_contact_relationship: finalContactRel || 'Contact',
      p_safety_officer_name: finalSafetyName || '',
      p_safety_officer_phone: normSafetyPhone,
      p_site_location: finalSiteLoc || '',
      p_equipment_operated: finalEquip || '',
      p_vehicle_type: finalVehType || '',
      p_vehicle_plate: finalVehPlate || ''
    });

    if (rpcErr || !rpcResult) {
      console.error('[Atomic Approval RPC Failed]:');
      return res.status(500).json({
        success: false,
        code:'WORKER_APPROVAL_FAILED',error:'Worker approval was not saved / Kelulusan pekerja tidak disimpan'
      });
    }

    return res.json({
      success: true,
      profileId: rpcResult.profile_id,
      stickerId: rpcResult.sticker_id,
      pin: rpcResult.pin,
      stickerUrl: rpcResult.sticker_url
    });
  } catch (err: any) {
    console.error('[Atomic Approval Exception]:');
    return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
  }
});

// 8. Reject field collection entry
api.post('/admin/field-collections/:id/reject', verifyAdminServer, async (req, res) => {
  const recordId = req.params.id;
  const { reason = '' } = req.body;
  const supabase = getSupabaseServer();
  if (!supabase) return res.status(500).json({ error: 'Supabase unavailable' });

  const { data: updatedRecord, error } = await supabase
    .from('field_collections')
    .update({
      review_status: 'rejected',
      rejection_reason: reason.trim() || null
    })
    .eq('id', recordId)
    .select('*')
    .single();

  if (error) {
    return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
  }

  return res.json({ success: true, message: 'Record rejected', record: updatedRecord });
});

// 9. Get detailed authoritative organization billing overview and sticker inventory breakdown
api.get('/admin/organizations/:id/billing-overview', verifyAdminServer, async (req, res) => {
  const orgId = req.params.id;
  const supabase = getSupabaseServer();
  if (!supabase) return res.status(500).json({ error: 'Supabase unavailable' });

  const { data: org, error: orgErr } = await supabase
    .from('organizations')
    .select('*')
    .eq('id', orgId)
    .single();

  if (orgErr || !org) {
    return res.status(404).json({ success: false, error: 'Organization not found' });
  }

  // Active enrolled workers
  const { count: activeWorkerCount } = await supabase
    .from('profiles')
    .select('*', { count: 'exact', head: true })
    .eq('organization_id', orgId)
    .is('deleted_at', null);

  // Field collections status
  const { data: fieldCollections } = await supabase
    .from('field_collections')
    .select('id, review_status')
    .eq('organization_id', orgId);

  const pendingReviews = (fieldCollections || []).filter(fc => fc.review_status === 'pending').length;
  const approvedReviews = (fieldCollections || []).filter(fc => fc.review_status === 'approved').length;
  const rejectedReviews = (fieldCollections || []).filter(fc => fc.review_status === 'rejected').length;

  // Comprehensive sticker inventory breakdown
  const { data: allStickers } = await supabase
    .from('stickers')
    .select('id, pin, status, print_status, invoiced_in_quotation_id')
    .eq('organization_id', orgId);

  const stickerList = allStickers || [];
  const totalStickers = stickerList.length;
  const activatedStickers = stickerList.filter(s => s.status === 'activated').length;
  const unclaimedStickers = stickerList.filter(s => s.status === 'unclaimed').length;
  const disabledStickers = stickerList.filter(s => s.status === 'disabled').length;
  const printedStickers = stickerList.filter(s => s.print_status === 'printed').length;
  const unprintedStickers = stickerList.filter(s => s.print_status !== 'printed').length;
  const previouslyBilledStickers = stickerList.filter(s => !!s.invoiced_in_quotation_id).length;
  const billableUninvoicedStickers = stickerList.filter(s => s.status === 'activated' && !s.invoiced_in_quotation_id).length;

  // Recent quotations
  const { data: quotations } = await supabase
    .from('quotations')
    .select('*')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false })
    .limit(10);

  return res.json({
    success: true,
    organization: org,
    workers: {
      activeCount: activeWorkerCount || 0,
      pendingReviews,
      approvedReviews,
      rejectedReviews,
      totalFieldSubmissions: (fieldCollections || []).length
    },
    stickers: {
      total: totalStickers,
      activated: activatedStickers,
      unclaimed: unclaimedStickers,
      disabled: disabledStickers,
      printed: printedStickers,
      unprinted: unprintedStickers,
      previouslyBilled: previouslyBilledStickers,
      billableUninvoiced: billableUninvoicedStickers
    },
    rates: {
      workerMonthlyRate: Number(org.billing_rate_per_worker || 3.99),
      stickerUnitPrice: Number(org.sticker_unit_price || 5.00)
    },
    quotations: quotations || []
  });
});

// 10. Generate or revise quotation for organization with exact integer cents arithmetic
api.post('/admin/organizations/:id/quotations', verifyAdminServer, async (req, res) => {
  const orgId = req.params.id;
  const { notes = '', customWorkerCount, worker_count, sticker_cost, monthly_service_cost, total_amount, revising_quotation_id } = req.body;
  const supabase = getSupabaseServer();
  if (!supabase) return res.status(500).json({ error: 'Supabase unavailable' });

  const { data: org, error: orgErr } = await supabase
    .from('organizations')
    .select('*')
    .eq('id', orgId)
    .single();

  if (orgErr || !org) {
    return res.status(404).json({ success: false, error: 'Organization not found' });
  }

  // If revising an existing quotation, release any stickers previously reserved by it
  if (revising_quotation_id && typeof revising_quotation_id === 'string') {
    await supabase
      .from('stickers')
      .update({ invoiced_in_quotation_id: null })
      .eq('invoiced_in_quotation_id', revising_quotation_id);

    await supabase
      .from('quotations')
      .update({ status: 'cancelled', notes: 'Superseded by revision / Digantikan oleh sebut harga semakan' })
      .eq('id', revising_quotation_id);
  }

  // 1. Full active roster count (for monthly_service_cost)
  const { count: activeProfileCount } = await supabase
    .from('profiles')
    .select('*', { count: 'exact', head: true })
    .eq('organization_id', orgId)
    .is('deleted_at', null);

  const fullRosterCount = (worker_count !== undefined && worker_count !== null)
    ? Number(worker_count)
    : (customWorkerCount !== undefined && customWorkerCount !== null)
    ? Number(customWorkerCount)
    : (activeProfileCount || 0);

  // 2. Query never-yet-invoiced active stickers for this organization (for one-time sticker_cost)
  const { data: uninvoicedStickers } = await supabase
    .from('stickers')
    .select('id')
    .eq('organization_id', orgId)
    .eq('status', 'activated')
    .is('invoiced_in_quotation_id', null);

  const newStickersToInvoice = uninvoicedStickers || [];
  const newStickerCount = newStickersToInvoice.length;

  const stickerUnitPrice = Number(org.sticker_unit_price || 5.00);
  const billingRatePerWorker = Number(org.billing_rate_per_worker || 3.99);

  // Compute using integer cents engine
  const calculation = calculateB2BQuotation({
    workerCount: fullRosterCount,
    stickerCount: newStickerCount,
    workerRate: billingRatePerWorker,
    stickerUnitPrice: stickerUnitPrice
  });

  const calculatedStickerCost = sticker_cost !== undefined ? Number(sticker_cost) : calculation.stickerCost;
  const calculatedMonthlyCost = monthly_service_cost !== undefined ? Number(monthly_service_cost) : calculation.monthlyServiceCost;
  const calculatedTotal = total_amount !== undefined ? Number(total_amount) : centsToRm(rmToCents(calculatedStickerCost) + rmToCents(calculatedMonthlyCost));

  const { data: quotation, error: qErr } = await supabase
    .from('quotations')
    .insert([{
      organization_id: orgId,
      worker_count: fullRosterCount,
      sticker_cost: calculatedStickerCost,
      monthly_service_cost: calculatedMonthlyCost,
      total_amount: calculatedTotal,
      status: 'pending',
      notes: notes ? String(notes).trim() : null
    }])
    .select('*')
    .single();

  if (qErr) {
    return res.status(500).json({ success: false, error: 'Quotation was not saved / Sebut harga tidak disimpan' });
  }

  // Tag newly invoiced stickers with this quotation ID to prevent duplicate charges
  if (newStickersToInvoice.length > 0) {
    const stickerIdsToMark = newStickersToInvoice.map(s => s.id);
    await supabase
      .from('stickers')
      .update({ invoiced_in_quotation_id: quotation.id })
      .in('id', stickerIdsToMark);
  }

  return res.json({ success: true, quotation, eligibleStickersBilled: newStickerCount });
});

// 11. List quotations for an organization
api.get('/admin/organizations/:id/quotations', verifyAdminServer, async (req, res) => {
  const orgId = req.params.id;
  const supabase = getSupabaseServer();
  if (!supabase) return res.status(500).json({ error: 'Supabase unavailable' });

  const { data, error } = await supabase
    .from('quotations')
    .select('*, organizations(name, category)')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false });

  if (error) {
    return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
  }

  return res.json({ success: true, quotations: data || [] });
});

// 12. Update quotation status & release reserved stickers on cancellation or record payment evidence
api.put('/admin/quotations/:id/status', verifyAdminServer, async (req, res) => {
  const quotationId = req.params.id;
  const { status, payment_method, payment_reference, payment_notes } = req.body;

  if (!['pending', 'sent', 'paid', 'overdue', 'cancelled'].includes(status)) {
    return res.status(400).json({ success: false, error: 'Invalid quotation status' });
  }

  const supabase = getSupabaseServer();
  if (!supabase) return res.status(500).json({ error: 'Supabase unavailable' });

  // When a quotation is cancelled, immediately release any stickers reserved by it
  if (status === 'cancelled') {
    await supabase
      .from('stickers')
      .update({ invoiced_in_quotation_id: null })
      .eq('invoiced_in_quotation_id', quotationId);
  }

  const updatePayload: Record<string, any> = { status };
  if (status === 'paid') {
    updatePayload.updated_at = new Date().toISOString();
    if (payment_reference || payment_method) {
      updatePayload.notes = [
        payment_method ? `Method: ${payment_method}` : null,
        payment_reference ? `Ref: ${payment_reference}` : null,
        payment_notes ? `Notes: ${payment_notes}` : null
      ].filter(Boolean).join(' | ');
    }
  }

  const { data, error } = await supabase
    .from('quotations')
    .update(updatePayload)
    .eq('id', quotationId)
    .select('*')
    .single();

  if (error) {
    return res.status(500).json({ success: false, error: 'Operation failed. Please retry / Operasi gagal. Sila cuba semula.' });
  }

  return res.json({ success: true, quotation: data });
});

// QR Code Resolver (/s/:identifier)
async function handleQrResolver(req: express.Request, res: express.Response) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  const identifier = req.params.identifier.trim();
  const supabase = getSupabaseServer();

  if (supabase) {
    try {
      const uppercaseId = identifier.toUpperCase();
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(identifier);
      let query = supabase.from('stickers').select('*');
      if (isUuid) {
        query = query.or(`id.eq.${identifier},pin.eq.${uppercaseId}`);
      } else {
        query = query.eq('pin', uppercaseId);
      }
      const { data: sticker } = await query.maybeSingle();

      if (sticker) {
        // Feature 1: Clear owner-deactivated message for disabled stickers
        if (sticker.status === 'disabled') {
          if (req.accepts('json') && !req.accepts('html')) {
            return res.status(410).json({
              success: false,
              status: 'disabled',
              message: 'This sticker has been deactivated by its owner',
              message_bm: 'Pelekat ini telah dinyahaktifkan oleh pemiliknya.'
            });
          }
          return res.status(410).send(`
            <!DOCTYPE html>
            <html lang="en">
            <head>
              <meta charset="UTF-8">
              <meta name="viewport" content="width=device-width, initial-scale=1.0">
              <title>Sticker Deactivated | JAGA</title>
              <style>
                body { margin: 0; background: #060911; color: #fff; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 20px; box-sizing: border-box; }
                .card { background: rgba(255,255,255,0.04); border: 1px solid rgba(239,68,68,0.3); border-radius: 28px; padding: 40px 28px; max-width: 440px; text-align: center; box-shadow: 0 25px 50px rgba(0,0,0,0.6); backdrop-filter: blur(16px); }
                .icon { width: 64px; height: 64px; margin: 0 auto 24px; border-radius: 20px; background: rgba(239,68,68,0.15); border: 1px solid rgba(239,68,68,0.35); display: flex; align-items: center; justify-content: center; color: #ef4444; font-size: 28px; }
                h1 { font-size: 19px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.04em; color: #fff; margin: 0 0 12px; }
                p { font-size: 13px; color: rgba(255,255,255,0.75); line-height: 1.6; margin: 0 0 24px; }
                .btn { display: inline-block; background: #10b981; color: #022c22; font-weight: 800; font-size: 13px; text-decoration: none; padding: 12px 28px; border-radius: 9999px; transition: transform 0.15s; }
                .btn:hover { transform: scale(1.04); }
              </style>
            </head>
            <body>
              <div class="card">
                <div class="icon">&#9888;&#65039;</div>
                <h1>This sticker has been deactivated by its owner</h1>
                <p>Pelekat ini telah dinyahaktifkan oleh pemiliknya.<br><br>This physical QR sticker is no longer active and cannot be used for emergency profile access.</p>
                <a href="/" class="btn">Return to JAGAMY</a>
              </div>
            </body>
            </html>
          `);
        }

        if (sticker.status === 'activated' && sticker.profile_id) {
          // Verify sticker is not permanently retired in tombstone ledger
          const { data: retired } = await supabase
            .from('retired_sticker_identifiers')
            .select('pin')
            .or(`pin.eq.${sticker.pin},original_sticker_id.eq.${sticker.id}`)
            .limit(1)
            .maybeSingle();
          if (retired) {
            if (req.accepts('json') && !req.accepts('html')) {
              return res.status(410).json({
                success: false,
                status: 'retired',
                message: 'This sticker has been permanently retired',
                message_bm: 'Pelekat ini telah dibatalkan secara kekal.'
              });
            }
            return res.status(410).send('<!DOCTYPE html><html><body style="background:#060911;color:#fff;font-family:sans-serif;text-align:center;padding:60px"><h1>This sticker has been permanently retired</h1><p>Pelekat ini telah dibatalkan secara kekal.</p></body></html>');
          }

          const secret = process.env.SCAN_SIGNING_SECRET;
          if (secret) {
            const ts = Math.floor(Date.now() / 1000);
            const msg = `${sticker.id}:${sticker.profile_id}:${ts}`;
            const secretBuf = /^[0-9a-f]{64}$/i.test(secret) ? Buffer.from(secret, 'hex') : Buffer.from(secret, 'utf8');
            const sig = crypto.createHmac('sha256', secretBuf).update(msg).digest('hex');
            return res.redirect(`/p/${sticker.profile_id}?sid=${encodeURIComponent(sticker.id)}&ts=${ts}&sig=${sig}`);
          }
          return res.redirect(`/p/${sticker.profile_id}`);
        } else {
          return res.redirect(`/activate?pin=${encodeURIComponent(sticker.pin)}&unactivated=true`);
        }
      }
    } catch (err) {
      console.error('Error resolving sticker URL:');
    }
  }

  return res.redirect(`/activate?pin=${encodeURIComponent(identifier.toUpperCase())}&unactivated=true`);
}

app.get('/s/:identifier', handleQrResolver);
api.get('/s/:identifier', handleQrResolver);

// Mount API router strictly under /api (never at root, to prevent intercepting SPA routes)
app.use('/api', api);

// Express must not fall back to HTML stack traces for malformed requests.
app.use((error: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const status=error?.type==='entity.too.large'?413:error?.type==='entity.parse.failed' || error instanceof SyntaxError?400:500;
  return res.status(status).json({success:false,code:status===500?'INTERNAL_ERROR':'INVALID_REQUEST',
    error:status===500?'Operation unavailable. Please retry / Operasi tidak tersedia. Sila cuba semula.':'Invalid request / Permintaan tidak sah'});
});

export default app;
