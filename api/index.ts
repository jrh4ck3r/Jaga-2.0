import express from 'express';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

// Load environment variables
dotenv.config();

const app = express();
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

const supabaseServerKey = isValidApiKey(rawSecretKey) ? rawSecretKey : rawPublishableKey;
const isSupabaseConfigured = !!(supabaseUrl && supabaseServerKey && !supabaseUrl.includes('placeholder'));

if (rawSecretKey && !isValidApiKey(rawSecretKey)) {
  console.warn('[Supabase Warning] Secret Key in .env is malformed. Safely falling back to Publishable/Anon Key.');
}

const resendApiKey = process.env.RESEND_API_KEY || '';
const isResendConfigured = resendApiKey && !resendApiKey.includes('placeholder') && !resendApiKey.includes('your_resend_key');

// Initialize lazy server-side Supabase with resilient key resolution
const getSupabaseServer = () => {
  if (!isSupabaseConfigured) return null;
  return createClient(supabaseUrl, supabaseServerKey, {
    auth: { persistSession: false }
  });
};

// In-memory demo store for subscriptions to maintain state in demo/mock fallback mode
const demoSubscriptionsMap = new Map<string, { user_id: string; status: string; current_period_end: string; past_due_since?: string | null; updated_at?: string }>();

// Helper: Generate Random 6-8 Character Alphanumeric PIN for Physical Stickers
function generateStickerPin(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let pin = 'JGA-';
  for (let i = 0; i < 4; i++) {
    pin += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pin;
}

// Router for all API routes (allows matching both /api/path and /path on Vercel)
const api = express.Router();

// API Route: Configuration & Connection Status Check
api.get('/config', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.json({
    supabaseConfigured: !!isSupabaseConfigured,
    resendConfigured: !!isResendConfigured,
    environment: process.env.NODE_ENV || 'development'
  });
});

// API Route: Secure Server-Side Public Emergency Profile & Contacts Fetch
api.get('/profile/:id', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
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
        return res.status(404).json({ error: 'Emergency profile not found' });
      }

      // Feature 2 & 3: Master Privacy Toggle (is_hidden) and Soft Delete (deleted_at)
      if (profile.deleted_at || profile.is_hidden) {
        return res.json({
          success: true,
          is_private: true,
          is_hidden: true,
          message: 'This profile is currently private',
          message_bm: 'Profil ini pada masa ini dirahsiakan oleh pemilik.',
          profile: {
            id: profile.id,
            user_id: profile.user_id,
            profile_label: profile.profile_label || 'Me',
            is_hidden: true,
            is_private: true,
            language_preference: profile.language_preference || 'bm',
            updated_at: profile.updated_at
          },
          user: null,
          contacts: [],
          stickers: []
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
          error: 'Emergency profile not found or not activated yet',
          error_bm: 'Profil kecemasan tidak dijumpai atau belum diaktifkan lagi.'
        });
      }

      // 2. Fetch Owner Info
      let user = null;
      if (profile.user_id) {
        const { data: userData } = await supabase
          .from('users')
          .select('id, full_name, phone, email, created_at')
          .eq('id', profile.user_id)
          .maybeSingle();
        user = userData || null;
      }
      if (!user && profile.full_name) {
        user = {
          id: profile.id,
          full_name: profile.full_name,
          phone: '',
          email: '',
          created_at: profile.created_at
        };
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

      // Construct server-side filtered profile object
      const filteredProfile: any = {
        id: profile.id,
        user_id: profile.user_id,
        full_name: profile.full_name || user?.full_name || profile.profile_label || 'Me',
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
        user: user || null,
        contacts: contacts,
        stickers: (stickers || []).map((s: any) => ({
          id: s.id,
          status: s.status,
          activated_at: s.activated_at
        }))
      });
    } catch (err: any) {
      console.error('Error fetching public emergency profile server-side:', err);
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
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  return res.json({ success: true, valid: true, pin: cleanedPin, stickerId: 'demo-sticker-id' });
});

// PIECE 1 - Server-Side PIN Activation Route for Physical Stickers
api.post('/activate-sticker', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const { pin, userId, profileId } = req.body;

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
      // 1. Check if user is logged in
      if (!userId) {
        return res.json({
          success: false,
          requireAuth: true,
          pin: cleanedPin,
          error: 'Sila log masuk atau daftar akaun Jaga untuk mengaktifkan pelekat ini.'
        });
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
          error: 'An active subscription (RM 3.99/month) is required to activate this sticker.',
          error_bm: 'Langganan aktif (RM 3.99/bulan) diperlukan untuk mengaktifkan pelekat ini.'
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
      console.error('Error activating sticker:', err);
      return res.status(500).json({ success: false, error: err.message || 'Server error' });
    }
  }

  // Demo fallback check
  const demoSub = demoSubscriptionsMap.get(userId);
  if (!demoSub || demoSub.status !== 'active') {
    return res.status(402).json({
      success: false,
      requirePayment: true,
      error: 'An active subscription (RM 3.99/month) is required to activate this sticker.',
      error_bm: 'Langganan aktif (RM 3.99/bulan) diperlukan untuk mengaktifkan pelekat ini.'
    });
  }

  return res.json({
    success: true,
    stickerId: 'demo-sticker-id',
    profileId: 'demo-profile-789',
    message: '[Demo Mode] Pelekat QR diaktifkan!'
  });
});

// Dedicated First-Time Activation Endpoint with Payment Processing
api.post('/activate-with-payment', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const { pin, userId, profileId, paymentMethod = 'fpx', simulateFailure = false } = req.body;

  if (!pin || typeof pin !== 'string') {
    return res.status(400).json({ success: false, error: 'Sila masukkan PIN pelekat yang sah / Valid PIN required' });
  }

  if (!userId) {
    return res.status(401).json({ success: false, error: 'User registration/login required' });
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
        console.error('Failed to create subscription during activation:', subErr);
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
        console.error('Failed to update sticker status during activation:', updateStickerErr);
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
      console.error('Error activating sticker with payment:', err);
      return res.status(500).json({ success: false, error: err.message || 'Server error' });
    }
  }

  // Demo fallback
  const demoSub = {
    user_id: userId,
    status: 'active',
    current_period_end: nextPeriodEnd,
    past_due_since: null
  };
  demoSubscriptionsMap.set(userId, demoSub);

  return res.json({
    success: true,
    stickerId: 'demo-sticker-id',
    profileId: 'demo-profile-789',
    subscription: demoSub,
    message: '[Demo Mode] Pembayaran RM 3.99 berjaya! Pelekat diaktifkan.'
  });
});

// API Route: Toggle Profile QR Active Status (Deactivate / Reactivate)
api.post('/profile/toggle-status', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const { profileId, newStatus } = req.body;

  if (!profileId) {
    return res.status(400).json({ success: false, error: 'Profile ID is required' });
  }

  const supabase = getSupabaseServer();
  if (supabase) {
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ is_active: !!newStatus, updated_at: new Date().toISOString() })
        .eq('id', profileId);

      if (error) throw error;
      return res.json({ success: true, is_active: !!newStatus });
    } catch (err: any) {
      console.error('Error toggling profile active status:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  return res.json({ success: true, is_active: !!newStatus });
});

// API Route: Update Profile & Emergency Contacts with Subscription Check (Gate 2)
api.put('/profile/:id', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const profileId = req.params.id;
  const userId = (req.headers['x-user-id'] || req.body?.userId || req.body?.profile?.user_id) as string;
  const { profile, contacts } = req.body;

  if (!userId) {
    return res.status(401).json({ success: false, error: 'User authentication required' });
  }

  const supabase = getSupabaseServer();
  let subStatus = 'active';
  let pastDueSince: string | null = null;

  if (supabase) {
    try {
      const { data: sub } = await supabase
        .from('subscriptions')
        .select('status, past_due_since')
        .eq('user_id', userId)
        .maybeSingle();

      if (sub) {
        subStatus = sub.status || 'active';
        pastDueSince = sub.past_due_since;
      }
    } catch (subErr) {
      console.error('Error fetching subscription for profile edit check:', subErr);
    }
  } else {
    const demoSub = demoSubscriptionsMap.get(userId);
    if (demoSub) {
      subStatus = demoSub.status;
      pastDueSince = demoSub.past_due_since || null;
    }
  }

  // Grace period transition for past_due (14 days)
  if (subStatus === 'past_due' && pastDueSince) {
    const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
    if (Date.now() - new Date(pastDueSince).getTime() >= fourteenDaysMs) {
      subStatus = 'cancelled';
      if (supabase) {
        await supabase
          .from('subscriptions')
          .update({ status: 'cancelled', updated_at: new Date().toISOString() })
          .eq('user_id', userId);
      }
    }
  }

  // Gate 2: Block profile editing if subscription is cancelled
  if (subStatus === 'cancelled') {
    return res.status(403).json({
      success: false,
      error: "Your subscription has lapsed. Update your payment to edit your profile - your emergency page will keep working with your last saved information in the meantime.",
      error_bm: "Langganan anda telah tamat. Kemas kini pembayaran anda untuk menyunting profil anda - halaman kecemasan anda akan terus berfungsi dengan maklumat terakhir yang disimpan dalam masa ini."
    });
  }

  // If status is active or past_due, allow profile edits
  if (supabase && profile) {
    try {
      const updatePayload: any = {
        blood_type: profile.blood_type,
        allergies: profile.allergies,
        conditions: profile.conditions,
        medications: profile.medications,
        organ_donor: profile.organ_donor,
        doctor_contact: profile.doctor_contact || '',
        language_preference: profile.language_preference,
        is_active: profile.is_active !== false,
        updated_at: new Date().toISOString()
      };

      if (profile.is_hidden !== undefined) updatePayload.is_hidden = !!profile.is_hidden;
      if (profile.visible_fields !== undefined) updatePayload.visible_fields = profile.visible_fields;
      if (profile.profile_label !== undefined) updatePayload.profile_label = profile.profile_label;
      if (profile.medical_insurance_provider !== undefined) updatePayload.medical_insurance_provider = profile.medical_insurance_provider;
      if (profile.medical_insurance_policy_number !== undefined) updatePayload.medical_insurance_policy_number = profile.medical_insurance_policy_number;
      if (profile.medical_insurance_hotline !== undefined) updatePayload.medical_insurance_hotline = profile.medical_insurance_hotline;
      if (profile.vehicle_insurance_provider !== undefined) updatePayload.vehicle_insurance_provider = profile.vehicle_insurance_provider;
      if (profile.vehicle_insurance_policy_number !== undefined) updatePayload.vehicle_insurance_policy_number = profile.vehicle_insurance_policy_number;
      if (profile.vehicle_insurance_hotline !== undefined) updatePayload.vehicle_insurance_hotline = profile.vehicle_insurance_hotline;

      const { error: profileError } = await supabase
        .from('profiles')
        .update(updatePayload)
        .eq('id', profileId);

      if (profileError) throw profileError;

      await supabase.from('emergency_contacts').delete().eq('profile_id', profileId);

      if (contacts && contacts.length > 0) {
        const isUUID = (str: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
        const insertPayload = contacts.map(({ id, ...c }: any) => {
          if (id && isUUID(id.trim())) {
            return { id: id.trim(), ...c, profile_id: profileId };
          }
          return { ...c, profile_id: profileId };
        });
        const { error: contactsError } = await supabase.from('emergency_contacts').insert(insertPayload);
        if (contactsError) throw contactsError;
      }

      return res.json({ success: true, message: 'Profile updated successfully' });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  return res.json({ success: true, message: 'Profile updated (Demo Mode)' });
});

// FEATURE 1: Self-Service Sticker Deactivate (by sticker ID, verified owner)
api.post('/stickers/:stickerId/deactivate', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const stickerId = req.params.stickerId;
  const userId = (req.headers['x-user-id'] || req.body?.userId) as string;

  if (!stickerId || !userId) {
    return res.status(400).json({ success: false, error: 'Sticker ID and User ID are required' });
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
      console.error('Error deactivating sticker:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  return res.json({ success: true, stickerId, status: 'disabled', message: 'Sticker deactivated (Demo Mode)' });
});

// FEATURE 4: Add Family Member Profile & Update Subscription Billing Total
api.post('/profiles/add-family', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const { userId, profile_label, blood_type, allergies, conditions, medications, organ_donor, doctor_contact, contacts } = req.body;

  if (!userId || !profile_label) {
    return res.status(400).json({ success: false, error: 'User ID and Profile Label are required' });
  }

  const supabase = getSupabaseServer();
  if (supabase) {
    try {
      // 1. Insert new family profile
      const { data: newProfile, error: profErr } = await supabase
        .from('profiles')
        .insert([{
          user_id: userId,
          profile_label: profile_label.trim(),
          blood_type: blood_type || 'Unknown',
          allergies: allergies || '',
          conditions: conditions || '',
          medications: medications || '',
          organ_donor: !!organ_donor,
          doctor_contact: doctor_contact || '',
          is_hidden: false,
          visible_fields: {
            blood_type: true,
            allergies: true,
            conditions: true,
            medications: true,
            organ_donor: true,
            contacts: true,
            medical_insurance: false,
            vehicle_insurance: false
          }
        }])
        .select('*')
        .single();

      if (profErr || !newProfile) throw profErr;

      // 2. Insert emergency contacts if provided
      if (contacts && Array.isArray(contacts) && contacts.length > 0) {
        const contactRows = contacts
          .filter(c => c.name && c.phone)
          .map((c, idx) => ({
            profile_id: newProfile.id,
            name: c.name.trim(),
            phone: c.phone.trim(),
            relationship: c.relationship || '',
            priority_order: idx + 1
          }));

        if (contactRows.length > 0) {
          await supabase.from('emergency_contacts').insert(contactRows);
        }
      }

      // 3. Recalculate active non-deleted profile count for user
      const { count: profileCount } = await supabase
        .from('profiles')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId)
        .is('deleted_at', null);

      const activeCount = profileCount || 1;
      const monthlyAmount = activeCount * 3.99;

      // 4. Update subscriptions table with new profile_count and monthly_amount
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
        profile: newProfile,
        profile_count: activeCount,
        monthly_amount: monthlyAmount,
        subscription: {
          profile_count: activeCount,
          monthly_amount: monthlyAmount
        },
        message: 'Family profile created successfully.'
      });
    } catch (err: any) {
      console.error('Error adding family profile:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  return res.json({
    success: true,
    profile: { id: 'demo-family-' + Date.now(), user_id: userId, profile_label },
    profile_count: 2,
    monthly_amount: 7.98
  });
});

// FEATURE 3: Self-Service Profile Soft-Deletion
const handleProfileDelete = async (req: express.Request, res: express.Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const profileId = req.params.profileId;
  const userId = (req.headers['x-user-id'] || req.body?.userId) as string;

  if (!profileId || !userId) {
    return res.status(400).json({ success: false, error: 'Profile ID and User ID are required' });
  }

  const supabase = getSupabaseServer();
  if (supabase) {
    try {
      // 1. Verify user owns profile
      const { data: prof } = await supabase
        .from('profiles')
        .select('id, user_id')
        .eq('id', profileId)
        .single();

      if (!prof || prof.user_id !== userId) {
        return res.status(403).json({ success: false, error: 'Unauthorized to delete this profile' });
      }

      // 2. Soft delete: set deleted_at = NOW()
      const { error: delErr } = await supabase
        .from('profiles')
        .update({ deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq('id', profileId);

      if (delErr) throw delErr;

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
      console.error('Error deleting profile:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  return res.json({ success: true, profileId, message: 'Profile soft-deleted (Demo Mode)' });
};

api.post('/profile/:profileId/delete', handleProfileDelete);
api.delete('/profile/:profileId', handleProfileDelete);

// FEATURE 3: Self-Service Complete Account Soft-Deletion
api.post('/account/delete', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const { userId, confirmation } = req.body;

  if (!userId || confirmation !== 'DELETE') {
    return res.status(400).json({ success: false, error: 'Confirmation string "DELETE" is required.' });
  }

  const supabase = getSupabaseServer();
  if (supabase) {
    try {
      const nowIso = new Date().toISOString();

      // 1. Soft-delete all profiles under user
      await supabase
        .from('profiles')
        .update({ deleted_at: nowIso, updated_at: nowIso })
        .eq('user_id', userId);

      // 2. Fetch all profile IDs for user to disable their stickers
      const { data: userProfiles } = await supabase
        .from('profiles')
        .select('id')
        .eq('user_id', userId);

      if (userProfiles && userProfiles.length > 0) {
        const profileIds = userProfiles.map(p => p.id);
        await supabase
          .from('stickers')
          .update({ status: 'disabled' })
          .in('profile_id', profileIds);
      }

      // 3. Cancel subscription
      await supabase
        .from('subscriptions')
        .update({ status: 'cancelled', updated_at: nowIso })
        .eq('user_id', userId);

      return res.json({
        success: true,
        message: 'Account and all associated profiles have been soft-deleted and immediately hidden.'
      });
    } catch (err: any) {
      console.error('Error soft-deleting account:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  return res.json({ success: true, message: 'Account deleted (Demo Mode)' });
});

// FEATURE 4: Fetch All Non-Deleted Profiles for User (Multi-Profile)
api.get('/profiles/user/:userId', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const userId = req.params.userId;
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
      console.error('Error fetching user profiles:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  return res.json({ success: true, profiles: [] });
});

// API Route: Reactivate Physical Sticker
api.post('/sticker/reactivate', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const { pin, profileId } = req.body;

  if (!pin || !profileId) {
    return res.status(400).json({ success: false, error: 'PIN and Profile ID are required' });
  }

  const supabase = getSupabaseServer();
  if (supabase) {
    try {
      const { error } = await supabase
        .from('stickers')
        .update({ status: 'activated', activated_at: new Date().toISOString() })
        .eq('pin', pin.trim().toUpperCase())
        .eq('profile_id', profileId);

      if (error) throw error;
      return res.json({ success: true, message: 'Sticker reactivated' });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  return res.json({ success: true });
});

// PIECE 2 - Shop Purchase / Order Creation & PIN Generation
api.post('/shop/checkout', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const { userId, quantity = 1, shippingAddress = '', channel = 'website' } = req.body;

  if (!userId) {
    return res.status(401).json({ success: false, error: 'User registration/login required for purchase.' });
  }

  const supabase = getSupabaseServer();

  // Gate 3: Buying additional stickers requires active subscription (neither past_due nor cancelled allowed)
  let subStatus = 'active';
  let pastDueSince: string | null = null;
  if (supabase) {
    try {
      const { data: sub } = await supabase
        .from('subscriptions')
        .select('status, past_due_since')
        .eq('user_id', userId)
        .maybeSingle();
      if (sub) {
        subStatus = sub.status || 'active';
        pastDueSince = sub.past_due_since;
      }
    } catch (subErr) {
      console.error('Error checking subscription during checkout:', subErr);
    }
  } else {
    const demoSub = demoSubscriptionsMap.get(userId);
    if (demoSub) {
      subStatus = demoSub.status;
      pastDueSince = demoSub.past_due_since || null;
    }
  }

  if (subStatus !== 'active') {
    return res.status(403).json({
      success: false,
      error: "An active subscription is required to purchase additional stickers. Please update your subscription first.",
      error_bm: "Langganan aktif diperlukan untuk membeli pelekat tambahan. Sila kemas kini langganan anda terlebih dahulu."
    });
  }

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

      const generatedStickers = [];
      const stickerPayloads = [];

      for (let i = 0; i < qty; i++) {
        const pin = generateStickerPin();
        stickerPayloads.push({
          pin: pin,
          status: 'unclaimed',
          order_id: order.id
        });
        generatedStickers.push({ pin });
      }

      const { data: insertedStickers, error: stickerInsertErr } = await supabase
        .from('stickers')
        .insert(stickerPayloads)
        .select('*');

      if (stickerInsertErr) {
        console.error('Failed to create stickers for order:', stickerInsertErr);
      }

      return res.json({
        success: true,
        orderId: order.id,
        stickers: insertedStickers || generatedStickers,
        pins: (insertedStickers || generatedStickers).map(s => s.pin),
        message: 'Pesanan berjaya diproses! Pelekat anda sedia diaktifkan.'
      });
    } catch (err: any) {
      console.error('Error during checkout processing:', err);
      return res.status(500).json({ success: false, error: err.message || 'Failed to complete order.' });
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
api.get('/subscription/:userId', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const userId = req.params.userId;
  const supabase = getSupabaseServer();

  if (supabase) {
    try {
      const { data: sub, error } = await supabase
        .from('subscriptions')
        .select('*')
        .eq('user_id', userId)
        .single();

      if (!error && sub) {
        // Evaluate 14-day grace period for past_due
        if (sub.status === 'past_due') {
          const pastDueSince = sub.past_due_since ? new Date(sub.past_due_since).getTime() : null;
          const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
          if (pastDueSince && (Date.now() - pastDueSince >= fourteenDaysMs)) {
            // 14 days elapsed: automatically transition status to cancelled
            const { data: cancelledSub } = await supabase
              .from('subscriptions')
              .update({
                status: 'cancelled',
                updated_at: new Date().toISOString()
              })
              .eq('user_id', userId)
              .select('*')
              .single();
            return res.json({ success: true, subscription: cancelledSub || { ...sub, status: 'cancelled' } });
          } else if (!pastDueSince) {
            // Initialize past_due_since timestamp if missing
            const nowIso = new Date().toISOString();
            await supabase
              .from('subscriptions')
              .update({
                past_due_since: nowIso,
                updated_at: nowIso
              })
              .eq('user_id', userId);
            sub.past_due_since = nowIso;
          }
        }
        return res.json({ success: true, subscription: sub });
      }

      if (error && error.code === 'PGRST116') {
        return res.json({ success: true, subscription: null });
      }
    } catch (err: any) {
      console.error('Error fetching subscription:', err);
    }
  }

  // Check demo store first before falling back
  const cachedDemo = demoSubscriptionsMap.get(userId);
  if (cachedDemo) {
    if (cachedDemo.status === 'past_due') {
      const pastDueSince = cachedDemo.past_due_since ? new Date(cachedDemo.past_due_since).getTime() : null;
      const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
      if (pastDueSince && (Date.now() - pastDueSince >= fourteenDaysMs)) {
        cachedDemo.status = 'cancelled';
        cachedDemo.updated_at = new Date().toISOString();
        demoSubscriptionsMap.set(userId, cachedDemo);
      } else if (!pastDueSince) {
        cachedDemo.past_due_since = new Date().toISOString();
        demoSubscriptionsMap.set(userId, cachedDemo);
      }
    }
    return res.json({ success: true, subscription: cachedDemo });
  }

  return res.json({
    success: true,
    subscription: null
  });
});

// Reactivate Subscription Route
api.post('/subscription/:userId/reactivate', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const userId = req.params.userId;
  const supabase = getSupabaseServer();
  const nextPeriod = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

  const reactivatedSub = {
    user_id: userId,
    status: 'active',
    current_period_end: nextPeriod,
    past_due_since: null,
    updated_at: new Date().toISOString()
  };
  demoSubscriptionsMap.set(userId, reactivatedSub);

  if (supabase) {
    try {
      const { data: updated, error } = await supabase
        .from('subscriptions')
        .upsert({
          user_id: userId,
          status: 'active',
          current_period_end: nextPeriod,
          past_due_since: null,
          updated_at: new Date().toISOString()
        }, { onConflict: 'user_id' })
        .select('*')
        .single();

      if (error) throw error;
      return res.json({ success: true, subscription: updated });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }

  return res.json({
    success: true,
    subscription: reactivatedSub,
    message: 'Subscription reactivated successfully'
  });
});

// PIECE 3 & 4 - Emergency Scan Route with Resend Email Alert & 30-Minute Cooldown
api.post('/scan', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const { profileId, latitude, longitude, locationShared } = req.body;

  if (!profileId) {
    return res.status(400).json({ error: 'Profile ID is required' });
  }

  const supabase = getSupabaseServer();
  const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.socket.remoteAddress || '127.0.0.1';
  const clientUA = req.headers['user-agent'] || 'Unknown Browser';

  let profileData: any = null;
  let userData: any = null;
  let contactsData: any[] = [];
  let cooldownActive = false;

  if (supabase) {
    try {
      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', profileId)
        .single();

      if (profile) {
        profileData = profile;
        const [{ data: user }, { data: contacts }, { data: recentScans }] = await Promise.all([
          supabase.from('users').select('*').eq('id', profile.user_id).single(),
          supabase.from('emergency_contacts').select('*').eq('profile_id', profileId).order('priority_order', { ascending: true }),
          supabase.from('scans').select('scanned_at').eq('profile_id', profileId).order('scanned_at', { ascending: false }).limit(1)
        ]);

        userData = user;
        contactsData = contacts || [];

        if (recentScans && recentScans.length > 0) {
          const lastScanTime = new Date(recentScans[0].scanned_at).getTime();
          const thirtyMinutesMs = 30 * 60 * 1000;
          if (Date.now() - lastScanTime < thirtyMinutesMs) {
            cooldownActive = true;
          }
        }
      }
    } catch (dbErr) {
      console.error('Error querying Supabase during scan alert:', dbErr);
    }
  }

  // MANDATORY: Log scan record to DB FIRST regardless of subscription status
  const scanRecordId = crypto.randomUUID();
  if (supabase && profileData) {
    try {
      await supabase
        .from('scans')
        .insert([{
          id: scanRecordId,
          profile_id: profileId,
          scanned_at: new Date().toISOString(),
          ip_address: clientIp,
          user_agent: clientUA,
          latitude: latitude || null,
          longitude: longitude || null,
          location_shared: !!locationShared,
          email_sent: false,
          sms_sent: false
        }]);
    } catch (logException) {
      console.error('Exception writing scan to DB:', logException);
    }
  }

  // Gate 1 Check: Owner alert email gated by subscription status
  let victimSubStatus = 'active';
  let victimPastDueSince: string | null = null;
  if (supabase && profileData) {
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
      console.error('Error querying victim subscription for scan alert:', subErr);
    }
  } else if (profileData) {
    const demoSub = demoSubscriptionsMap.get(profileData.user_id);
    if (demoSub) {
      victimSubStatus = demoSub.status;
      victimPastDueSince = demoSub.past_due_since || null;
    }
  }

  // Grace period transition for past_due (14 days)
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

  // Gate 1: If subscription is cancelled, suppress outbound alert email completely
  if (victimSubStatus === 'cancelled') {
    return res.json({
      success: true,
      alertSent: false,
      emailSent: false,
      cooldownActive: false,
      subscriptionStatus: 'cancelled',
      message: 'Scan logged in database. Outbound alert email suppressed because user subscription is cancelled.'
    });
  }

  let emailSent = false;
  let statusMessage = cooldownActive ? 'Cooldown active (alert email suppressed)' : 'No alert needed';

  // For active or past_due (within 14-day grace period): Send email if not on cooldown
  if (!cooldownActive && isResendConfigured && userData?.email) {
    try {
      const { Resend } = await import('resend');
      const resend = new Resend(resendApiKey);

      const victimName = userData?.full_name || 'Penunggang Jaga';
      const bloodType = profileData?.blood_type || 'Unknown';
      const scanTime = new Date().toLocaleString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur' });

      let locationSection = '<p style="color: #64748b; font-size: 13px;">Lokasi GPS tidak dikongsi oleh pengimbas.</p>';
      if (latitude && longitude) {
        const mapsUrl = `https://www.google.com/maps?q=${latitude},${longitude}`;
        locationSection = `
          <div style="background-color: #fef2f2; border: 1px solid #fee2e2; border-radius: 12px; padding: 16px; margin: 16px 0;">
            <p style="margin: 0 0 8px 0; font-weight: bold; color: #991b1b;">Lokasi Kemalangan / Imbasan GPS Disahkan:</p>
            <p style="margin: 0 0 12px 0; color: #4b5563; font-size: 13px;">Koordinat: ${latitude}, ${longitude}</p>
            <a href="${mapsUrl}" target="_blank" style="background-color: #dc2626; color: #ffffff; padding: 10px 20px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block; font-size: 14px;">
              Buka di Google Maps
            </a>
          </div>
        `;
      }

      await resend.emails.send({
        from: 'Jaga.my Alerts <alerts@jaga.my>',
        to: userData.email,
        subject: `[KECEMASAN] Profil Jaga anda telah diimbas - ${victimName}`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #070A12; color: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #1f2937;">
            <div style="background-color: #dc2626; padding: 24px; text-align: center;">
              <h1 style="margin: 0; font-size: 24px; font-weight: 900; letter-spacing: 2px;">AMARAN IMBASAN KECEMASAN</h1>
              <p style="margin: 4px 0 0 0; font-size: 13px; opacity: 0.9;">JAGA.MY EMERGENCY RESPONSE NETWORK</p>
            </div>
            <div style="padding: 24px;">
              <p style="font-size: 16px; margin-top: 0;">Pelekat QR kecemasan milik <strong>${victimName}</strong> baru sahaja diimbas di tempat kejadian.</p>
              <table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 14px;">
                <tr><td style="padding: 8px 0; color: #9ca3af;">Waktu Imbasan:</td><td style="padding: 8px 0; font-weight: bold; text-align: right;">${scanTime} (MYT)</td></tr>
                <tr><td style="padding: 8px 0; color: #9ca3af;">Jenis Darah:</td><td style="padding: 8px 0; font-weight: bold; color: #ef4444; text-align: right;">${bloodType}</td></tr>
                <tr><td style="padding: 8px 0; color: #9ca3af;">Alahan:</td><td style="padding: 8px 0; font-weight: bold; text-align: right;">${profileData?.allergies || 'Tiada'}</td></tr>
              </table>
              ${locationSection}
              <p style="font-size: 12px; color: #9ca3af; margin-top: 24px; border-top: 1px solid #1f2937; padding-top: 16px; text-align: center;">
                E-mel ini dijana secara automatik oleh platform Jaga.my. Sekiranya ini bukan kecemasan, sila semak papan pemuka anda.
              </p>
            </div>
          </div>
        `
      });

      emailSent = true;
      statusMessage = 'Emergency alert email dispatched via Resend';

      // Update scan row with email_sent: true
      if (supabase) {
        await supabase
          .from('scans')
          .update({ email_sent: true, sms_sent: true })
          .eq('id', scanRecordId);
      }
    } catch (emailErr) {
      console.error('Failed to send emergency alert email via Resend:', emailErr);
      statusMessage = 'Resend email dispatch error';
    }
  }

  const alertSent = cooldownActive ? false : emailSent;

  return res.json({
    success: true,
    alertSent: alertSent,
    emailSent: alertSent,
    cooldownActive: cooldownActive,
    message: statusMessage
  });
});

// ============================================================================
// INTERNAL ADMIN PANEL API ROUTES (PROTECTED SERVER-SIDE)
// ============================================================================

async function verifyAdminServer(req: express.Request, res: express.Response, next: express.NextFunction) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const userId = (req.headers['x-user-id'] || req.query.userId || req.body?.userId) as string;

  if (!userId || typeof userId !== 'string') {
    return res.status(404).json({ success: false, error: 'Not Found' });
  }

  const supabase = getSupabaseServer();
  if (supabase) {
    try {
      const { data: user, error } = await supabase
        .from('users')
        .select('is_admin')
        .eq('id', userId)
        .single();

      if (!error && user && user.is_admin === true) {
        return next();
      }

      console.warn(`Admin access denied for user: ${userId}. Reason:`, error?.message || 'is_admin is not true in DB');
      return res.status(404).json({ success: false, error: 'Akaun anda belum mempunyai akses admin. Sila jalankan SQL migration V3.' });
    } catch (err: any) {
      return res.status(404).json({ success: false, error: 'Not Found' });
    }
  }

  return next();
}

api.get('/admin/check-access', verifyAdminServer, (req, res) => {
  res.json({ success: true, isAdmin: true });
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
      console.error('Error fetching admin stats:', err);
      return res.status(500).json({ error: err.message });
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
  const search = ((req.query.search as string) || '').trim().toLowerCase();

  if (supabase) {
    try {
      let query = supabase
        .from('users')
        .select('*')
        .order('created_at', { ascending: false });

      if (search) {
        query = query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%,phone.ilike.%${search}%`);
      }

      const { data: users, error } = await query;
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
        return {
          ...user,
          profile: prof || null,
          subscription: sub || null,
          stickers: userStickers
        };
      });

      return res.json({ success: true, users: enrichedUsers });
    } catch (err: any) {
      console.error('Error fetching admin users:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  return res.json({ success: true, users: [] });
});

api.get('/admin/stickers', verifyAdminServer, async (req, res) => {
  const supabase = getSupabaseServer();

  if (supabase) {
    try {
      const { data: stickers, error } = await supabase
        .from('stickers')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return res.json({ success: true, stickers: stickers || [] });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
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

  for (let i = 0; i < qty; i++) {
    const pin = generateStickerPin();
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
      console.error('Error generating stickers in database:', err);
      return res.status(500).json({ error: err.message });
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
      return res.status(500).json({ error: err.message });
    }
  }

  return res.json({ success: true, message: 'Sticker status updated (Demo Mode)' });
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
      return res.status(500).json({ error: err.message });
    }
  }

  return res.json({ success: true, orders: [] });
});

api.put('/admin/orders/:id/status', verifyAdminServer, async (req, res) => {
  const orderId = req.params.id;
  const { status } = req.body;
  const supabase = getSupabaseServer();

  if (!['pending', 'paid', 'shipped', 'delivered', 'cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Invalid order status' });
  }

  if (supabase) {
    try {
      const { data: updated, error } = await supabase
        .from('orders')
        .update({ status: status, updated_at: new Date().toISOString() })
        .eq('id', orderId)
        .select('*')
        .single();

      if (error) throw error;
      return res.json({ success: true, order: updated });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }

  return res.json({ success: true, message: 'Status updated (Demo Mode)' });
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
      return res.status(500).json({ error: err.message });
    }
  }

  // Demo mode fallback: return all demo subscriptions in memory
  const demoList = Array.from(demoSubscriptionsMap.values()).map(s => ({
    id: 'sub-' + s.user_id,
    user_id: s.user_id,
    status: s.status,
    current_period_end: s.current_period_end,
    phone_verified: true,
    created_at: new Date().toISOString(),
    users: { full_name: 'Demo Rider', email: 'rider@jaga.my', phone: '012-3456789' }
  }));

  return res.json({ success: true, subscriptions: demoList });
});

api.put('/admin/subscriptions/:userId/status', verifyAdminServer, async (req, res) => {
  const targetUserId = req.params.userId;
  const { status } = req.body;
  const supabase = getSupabaseServer();

  if (!['active', 'past_due', 'cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Invalid subscription status' });
  }

  const existingCached = demoSubscriptionsMap.get(targetUserId) || {
    user_id: targetUserId,
    current_period_end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    past_due_since: null
  };

  let newPastDueSince = existingCached.past_due_since || null;
  if (status === 'past_due' && !newPastDueSince) {
    newPastDueSince = new Date().toISOString();
  } else if (status === 'active') {
    newPastDueSince = null;
  }

  const updatedSub = {
    ...existingCached,
    status,
    past_due_since: newPastDueSince,
    updated_at: new Date().toISOString()
  };
  demoSubscriptionsMap.set(targetUserId, updatedSub);

  if (supabase) {
    try {
      const { data: existingDbSub } = await supabase
        .from('subscriptions')
        .select('current_period_end, past_due_since')
        .eq('user_id', targetUserId)
        .maybeSingle();

      const periodEnd = existingDbSub?.current_period_end || existingCached.current_period_end;
      let pastDueTimestamp = existingDbSub?.past_due_since || null;
      if (status === 'past_due' && !pastDueTimestamp) {
        pastDueTimestamp = new Date().toISOString();
      } else if (status === 'active') {
        pastDueTimestamp = null;
      }

      const { data: updated, error } = await supabase
        .from('subscriptions')
        .upsert({ 
          user_id: targetUserId, 
          status: status, 
          current_period_end: periodEnd,
          past_due_since: pastDueTimestamp,
          updated_at: new Date().toISOString() 
        }, { onConflict: 'user_id' })
        .select('*')
        .single();

      if (error) throw error;
      return res.json({ success: true, subscription: updated });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }

  return res.json({ 
    success: true, 
    subscription: updatedSub, 
    message: 'Subscription status updated (Demo Mode)' 
  });
});

api.put('/admin/users/:userId/admin-flag', verifyAdminServer, async (req, res) => {
  const targetUserId = req.params.userId;
  const { isAdmin } = req.body;
  const supabase = getSupabaseServer();

  if (supabase) {
    try {
      const { data: updated, error } = await supabase
        .from('users')
        .update({ is_admin: !!isAdmin })
        .eq('id', targetUserId)
        .select('*')
        .single();

      if (error) throw error;
      return res.json({ success: true, user: updated });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }

  return res.json({ success: true, message: 'Admin status updated (Demo Mode)' });
});

// ============================================================================
// B2B ORGANIZATIONS, FIELD COLLECTIONS, & QUOTATIONS (INTERNAL USE ONLY)
// ============================================================================

// 1. Get info for worksite field collection tool
api.get('/organizations/:id/field-info', async (req, res) => {
  const orgId = req.params.id;
  const supabase = getSupabaseServer();
  if (!supabase) return res.status(500).json({ error: 'Supabase unavailable' });

  const { data: org, error } = await supabase
    .from('organizations')
    .select('id, name, category, status')
    .eq('id', orgId)
    .maybeSingle();

  if (error || !org) {
    return res.status(404).json({ success: false, error: 'Organization not found' });
  }

  return res.json({ success: true, organization: org });
});

// 2. Submit worker from worksite field collection tool
api.post('/field-collections', async (req, res) => {
  const {
    organization_id,
    collected_by,
    full_name,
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

  if (!organization_id || !collected_by || !full_name) {
    return res.status(400).json({ success: false, error: 'Sila lengkapkan maklumat wajib / Required fields missing' });
  }

  if (!consent_confirmed) {
    return res.status(400).json({ success: false, error: 'Persetujuan lisan pekerja diperlukan / Verbal consent required' });
  }

  const supabase = getSupabaseServer();
  if (!supabase) return res.status(500).json({ error: 'Supabase unavailable' });

  const { data, error } = await supabase
    .from('field_collections')
    .insert([{
      organization_id,
      collected_by: collected_by.trim(),
      full_name: full_name.trim(),
      blood_type: blood_type || 'Unknown',
      allergies: allergies ? allergies.trim() : '',
      conditions: conditions ? conditions.trim() : '',
      medications: medications ? medications.trim() : '',
      emergency_contact_name: emergency_contact_name ? emergency_contact_name.trim() : '',
      emergency_contact_phone: emergency_contact_phone ? emergency_contact_phone.trim() : '',
      emergency_contact_relationship: emergency_contact_relationship ? emergency_contact_relationship.trim() : '',
      safety_officer_name: safety_officer_name ? safety_officer_name.trim() : null,
      safety_officer_phone: safety_officer_phone ? safety_officer_phone.trim() : null,
      site_location: site_location ? site_location.trim() : null,
      equipment_operated: equipment_operated ? equipment_operated.trim() : null,
      vehicle_type: vehicle_type ? vehicle_type.trim() : null,
      vehicle_plate: vehicle_plate ? vehicle_plate.trim() : null,
      consent_confirmed: true,
      review_status: 'pending'
    }])
    .select('*')
    .single();

  if (error) {
    console.error('Error inserting field collection:', error);
    return res.status(500).json({ success: false, error: error.message });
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
    return res.status(500).json({ success: false, error: error.message });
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
      status
    }])
    .select('*')
    .single();

  if (error) {
    return res.status(500).json({ success: false, error: error.message });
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

  let query = supabase
    .from('field_collections')
    .select('*')
    .eq('organization_id', orgId);

  if (statusFilter) {
    query = query.eq('review_status', statusFilter);
  }

  const { data, error } = await query.order('created_at', { ascending: false });

  if (error) {
    return res.status(500).json({ success: false, error: error.message });
  }

  return res.json({ success: true, records: data || [] });
});

// 7. Approve field collection entry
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

  // Merge any edits from reviewer
  const finalFullName = (editedData.full_name || record.full_name).trim();
  const finalBloodType = editedData.blood_type || record.blood_type || 'Unknown';
  const finalAllergies = editedData.allergies !== undefined ? editedData.allergies : (record.allergies || '');
  const finalConditions = editedData.conditions !== undefined ? editedData.conditions : (record.conditions || '');
  const finalMedications = editedData.medications !== undefined ? editedData.medications : (record.medications || '');
  const finalContactName = editedData.emergency_contact_name !== undefined ? editedData.emergency_contact_name : (record.emergency_contact_name || '');
  const finalContactPhone = editedData.emergency_contact_phone !== undefined ? editedData.emergency_contact_phone : (record.emergency_contact_phone || '');
  const finalContactRel = editedData.emergency_contact_relationship !== undefined ? editedData.emergency_contact_relationship : (record.emergency_contact_relationship || '');
  const finalSafetyName = editedData.safety_officer_name !== undefined ? editedData.safety_officer_name : record.safety_officer_name;
  const finalSafetyPhone = editedData.safety_officer_phone !== undefined ? editedData.safety_officer_phone : record.safety_officer_phone;
  const finalSiteLoc = editedData.site_location !== undefined ? editedData.site_location : record.site_location;
  const finalEquip = editedData.equipment_operated !== undefined ? editedData.equipment_operated : record.equipment_operated;
  const finalVehType = editedData.vehicle_type !== undefined ? editedData.vehicle_type : record.vehicle_type;
  const finalVehPlate = editedData.vehicle_plate !== undefined ? editedData.vehicle_plate : record.vehicle_plate;

  // 1. Create live profile
  const profileId = crypto.randomUUID();
  const { data: newProfile, error: profErr } = await supabase
    .from('profiles')
    .insert([{
      id: profileId,
      user_id: null,
      full_name: finalFullName,
      profile_label: finalFullName,
      organization_id: record.organization_id,
      blood_type: finalBloodType,
      allergies: finalAllergies,
      conditions: finalConditions,
      medications: finalMedications,
      site_location: finalSiteLoc,
      equipment_operated: finalEquip,
      vehicle_type: finalVehType,
      vehicle_plate: finalVehPlate,
      safety_officer_name: finalSafetyName,
      safety_officer_phone: finalSafetyPhone,
      consent_recorded_by: record.collected_by,
      consent_recorded_at: new Date().toISOString(),
      consent_method: 'verbal_witnessed',
      is_active: true,
      is_hidden: false,
      visible_fields: {
        blood_type: true,
        allergies: true,
        conditions: true,
        medications: true,
        organ_donor: false,
        contacts: true,
        medical_insurance: false,
        vehicle_insurance: false
      }
    }])
    .select('*')
    .single();

  if (profErr || !newProfile) {
    console.error('Failed to create worker profile:', profErr);
    return res.status(500).json({ success: false, error: profErr?.message || 'Failed to create profile' });
  }

  // 2. Insert emergency contact if provided
  if (finalContactName && finalContactPhone) {
    await supabase.from('emergency_contacts').insert([{
      profile_id: profileId,
      name: finalContactName,
      phone: finalContactPhone,
      relationship: finalContactRel || 'Contact',
      priority_order: 1
    }]);
  }

  // 3. Generate activated sticker PIN
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let pin = '';
  for (let attempt = 0; attempt < 10; attempt++) {
    let rand = '';
    for (let i = 0; i < 4; i++) {
      rand += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    const candidatePin = `JGA-${rand}`;
    const { data: existing } = await supabase
      .from('stickers')
      .select('id')
      .eq('pin', candidatePin)
      .maybeSingle();
    if (!existing) {
      pin = candidatePin;
      break;
    }
  }

  if (!pin) {
    pin = `JGA-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
  }

  const { data: newSticker, error: stickerErr } = await supabase
    .from('stickers')
    .insert([{
      pin,
      status: 'activated',
      profile_id: profileId,
      organization_id: record.organization_id,
      activated_at: new Date().toISOString()
    }])
    .select('*')
    .single();

  if (stickerErr) {
    console.error('Failed to create sticker for worker:', stickerErr);
    return res.status(500).json({ success: false, error: stickerErr.message });
  }

  // 4. Update field_collections record to approved
  await supabase
    .from('field_collections')
    .update({ review_status: 'approved' })
    .eq('id', recordId);

  return res.json({
    success: true,
    profileId,
    stickerId: newSticker.id,
    pin,
    stickerUrl: `/s/${pin}`
  });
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
    return res.status(500).json({ success: false, error: error.message });
  }

  return res.json({ success: true, message: 'Record rejected', record: updatedRecord });
});

// 9. Generate quotation for organization
api.post('/admin/organizations/:id/quotations', verifyAdminServer, async (req, res) => {
  const orgId = req.params.id;
  const { notes = '', customWorkerCount, worker_count, sticker_cost, monthly_service_cost, total_amount } = req.body;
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

  // Count active workers
  let countToUse = 0;
  if (worker_count !== undefined && worker_count !== null) {
    countToUse = Number(worker_count);
  } else if (customWorkerCount !== undefined && customWorkerCount !== null) {
    countToUse = Number(customWorkerCount);
  } else {
    const { count } = await supabase
      .from('profiles')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', orgId)
      .is('deleted_at', null);
    countToUse = count || 0;
  }

  const stickerUnitPrice = Number(org.sticker_unit_price || 5.00);
  const billingRatePerWorker = Number(org.billing_rate_per_worker || 3.99);

  const calculatedStickerCost = sticker_cost !== undefined ? Number(sticker_cost) : Number((countToUse * stickerUnitPrice).toFixed(2));
  const calculatedMonthlyCost = monthly_service_cost !== undefined ? Number(monthly_service_cost) : Number((countToUse * billingRatePerWorker).toFixed(2));
  const calculatedTotal = total_amount !== undefined ? Number(total_amount) : Number((calculatedStickerCost + calculatedMonthlyCost).toFixed(2));

  const { data: quotation, error: qErr } = await supabase
    .from('quotations')
    .insert([{
      organization_id: orgId,
      worker_count: countToUse,
      sticker_cost: calculatedStickerCost,
      monthly_service_cost: calculatedMonthlyCost,
      total_amount: calculatedTotal,
      status: 'pending',
      notes: notes ? notes.trim() : null
    }])
    .select('*')
    .single();

  if (qErr) {
    return res.status(500).json({ success: false, error: qErr.message });
  }

  return res.json({ success: true, quotation });
});

// 10. List quotations for an organization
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
    return res.status(500).json({ success: false, error: error.message });
  }

  return res.json({ success: true, quotations: data || [] });
});

// 11. Update quotation status
api.put('/admin/quotations/:id/status', verifyAdminServer, async (req, res) => {
  const quotationId = req.params.id;
  const { status } = req.body;

  if (!['pending', 'sent', 'paid', 'overdue', 'cancelled'].includes(status)) {
    return res.status(400).json({ success: false, error: 'Invalid quotation status' });
  }

  const supabase = getSupabaseServer();
  if (!supabase) return res.status(500).json({ error: 'Supabase unavailable' });

  const { data, error } = await supabase
    .from('quotations')
    .update({ status })
    .eq('id', quotationId)
    .select('*')
    .single();

  if (error) {
    return res.status(500).json({ success: false, error: error.message });
  }

  return res.json({ success: true, quotation: data });
});

// QR Code Resolver (/s/:identifier)
async function handleQrResolver(req: express.Request, res: express.Response) {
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
                <a href="/" class="btn">Return to JAGA.MY</a>
              </div>
            </body>
            </html>
          `);
        }

        if (sticker.status === 'activated' && sticker.profile_id) {
          return res.redirect(`/p/${sticker.profile_id}`);
        } else {
          return res.redirect(`/activate?pin=${encodeURIComponent(sticker.pin)}&unactivated=true`);
        }
      }
    } catch (err) {
      console.error('Error resolving sticker URL:', err);
    }
  }

  return res.redirect(`/activate?pin=${encodeURIComponent(identifier.toUpperCase())}&unactivated=true`);
}

app.get('/s/:identifier', handleQrResolver);
api.get('/s/:identifier', handleQrResolver);

// Mount API router to handle both /api/* and /* (essential for Vercel serverless rewrites)
app.use('/api', api);
app.use(api);

export default app;
