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

      // 2. Fetch Owner Info
      const { data: user } = await supabase
        .from('users')
        .select('id, full_name, phone, email, created_at')
        .eq('id', profile.user_id)
        .single();

      // 3. Fetch Emergency Contacts (Service Role Key bypasses RLS securely server-side)
      const { data: contacts } = await supabase
        .from('emergency_contacts')
        .select('*')
        .eq('profile_id', profileId)
        .order('priority_order', { ascending: true });

      // 4. Fetch linked activated stickers (strictly omit PIN for public security)
      const { data: stickers } = await supabase
        .from('stickers')
        .select('id, status, activated_at')
        .eq('profile_id', profileId)
        .eq('status', 'activated');

      return res.json({
        success: true,
        profile: {
          id: profile.id,
          user_id: profile.user_id,
          blood_type: profile.blood_type,
          allergies: profile.allergies,
          conditions: profile.conditions,
          medications: profile.medications,
          language_preference: profile.language_preference,
          organ_donor: profile.organ_donor,
          doctor_contact: profile.doctor_contact,
          is_active: profile.is_active !== false,
          created_at: profile.created_at,
          updated_at: profile.updated_at
        },
        user: user || null,
        contacts: contacts || [],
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

// PIECE 1 - Server-Side PIN Activation Route for Physical Stickers
api.post('/activate-sticker', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const { pin, userId } = req.body;

  if (!pin || typeof pin !== 'string') {
    return res.status(400).json({ success: false, error: 'Sila masukkan PIN pelekat yang sah / Please enter a valid PIN.' });
  }

  const cleanedPin = pin.trim().toUpperCase();
  const supabase = getSupabaseServer();

  if (supabase) {
    try {
      // 1. If user provided, try atomic secure RPC function first
      if (userId) {
        const { data: rpcResult, error: rpcErr } = await supabase.rpc('activate_sticker', {
          p_pin: cleanedPin,
          p_user_id: userId
        });

        if (!rpcErr && rpcResult) {
          if (rpcResult.success) {
            return res.json(rpcResult);
          } else {
            return res.status(400).json(rpcResult);
          }
        }
      }

      // 2. Fallback: Manual check & activate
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

      // 3. Check if user is logged in
      if (!userId) {
        return res.json({
          success: false,
          requireAuth: true,
          pin: cleanedPin,
          error: 'Sila log masuk atau daftar akaun Jaga untuk mengaktifkan pelekat ini.'
        });
      }

      // 4. Retrieve or ensure profile exists for the user
      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', userId)
        .single();

      let targetProfileId = profile?.id;

      if (!targetProfileId) {
        const newProfId = crypto.randomUUID();
        await supabase.from('profiles').insert([{
          id: newProfId,
          user_id: userId,
          blood_type: 'Unknown',
          language_preference: 'bm'
        }]);
        targetProfileId = newProfId;
      }

      // 5. Activate sticker and link to profile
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

  return res.json({
    success: true,
    stickerId: 'demo-sticker-id',
    profileId: 'demo-profile-789',
    message: '[Demo Mode] Pelekat QR diaktifkan!'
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

// API Route: Deactivate Physical Sticker
api.post('/sticker/deactivate', async (req, res) => {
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
        .update({ status: 'disabled' })
        .eq('pin', pin.trim().toUpperCase())
        .eq('profile_id', profileId);

      if (error) throw error;
      return res.json({ success: true, message: 'Sticker deactivated' });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  return res.json({ success: true });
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

  const qty = Math.max(1, Math.min(20, parseInt(quantity, 10) || 1));
  const unitPrice = 5.00;
  const totalPrice = qty * unitPrice;
  const supabase = getSupabaseServer();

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

// PIECE 5 - User Subscription Status Route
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
        return res.json({ success: true, subscription: sub });
      }

      if (error && error.code === 'PGRST116') {
        const newSub = {
          user_id: userId,
          status: 'active',
          current_period_end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
        };
        const { data: createdSub } = await supabase
          .from('subscriptions')
          .insert([newSub])
          .select('*')
          .single();

        return res.json({ success: true, subscription: createdSub || newSub });
      }
    } catch (err: any) {
      console.error('Error fetching subscription:', err);
    }
  }

  return res.json({
    success: true,
    subscription: {
      user_id: userId,
      status: 'active',
      current_period_end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
    }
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

  let emailSent = false;
  let statusMessage = cooldownActive ? 'Cooldown active (alert email suppressed)' : 'No alert needed';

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
    } catch (emailErr) {
      console.error('Failed to send emergency alert email via Resend:', emailErr);
      statusMessage = 'Resend email dispatch error';
    }
  }

  if (supabase && profileData) {
    try {
      const isEmailSent = cooldownActive ? false : emailSent;
      await supabase
        .from('scans')
        .insert([{
          id: crypto.randomUUID(),
          profile_id: profileId,
          scanned_at: new Date().toISOString(),
          ip_address: clientIp,
          user_agent: clientUA,
          latitude: latitude || null,
          longitude: longitude || null,
          location_shared: !!locationShared,
          email_sent: isEmailSent,
          sms_sent: isEmailSent
        }]);
    } catch (logException) {
      console.error('Exception writing scan to DB:', logException);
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

  return res.json({ success: true, subscriptions: [] });
});

api.put('/admin/subscriptions/:userId/status', verifyAdminServer, async (req, res) => {
  const targetUserId = req.params.userId;
  const { status } = req.body;
  const supabase = getSupabaseServer();

  if (!['active', 'past_due', 'cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Invalid subscription status' });
  }

  if (supabase) {
    try {
      const { data: updated, error } = await supabase
        .from('subscriptions')
        .update({ status: status, updated_at: new Date().toISOString() })
        .eq('user_id', targetUserId)
        .select('*')
        .single();

      if (error) throw error;
      return res.json({ success: true, subscription: updated });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }

  return res.json({ success: true, message: 'Subscription status updated (Demo Mode)' });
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

// QR Code Resolver (/s/:identifier)
async function handleQrResolver(req: express.Request, res: express.Response) {
  const identifier = req.params.identifier.trim();
  const supabase = getSupabaseServer();

  if (supabase) {
    try {
      const uppercaseId = identifier.toUpperCase();
      const { data: sticker } = await supabase
        .from('stickers')
        .select('*')
        .or(`id.eq.${identifier},pin.eq.${uppercaseId}`)
        .single();

      if (sticker) {
        if (sticker.status === 'activated' && sticker.profile_id) {
          return res.redirect(`/p/${sticker.profile_id}`);
        } else if (sticker.status === 'disabled' && sticker.profile_id) {
          return res.redirect(`/p/${sticker.profile_id}`);
        } else if (sticker.status === 'unclaimed') {
          return res.redirect(`/activate?pin=${encodeURIComponent(sticker.pin)}`);
        }
      }
    } catch (err) {
      console.error('Error resolving sticker URL:', err);
    }
  }

  return res.redirect(`/activate?pin=${encodeURIComponent(identifier.toUpperCase())}`);
}

app.get('/s/:identifier', handleQrResolver);
api.get('/s/:identifier', handleQrResolver);

// Mount API router to handle both /api/* and /* (essential for Vercel serverless rewrites)
app.use('/api', api);
app.use(api);

export default app;
