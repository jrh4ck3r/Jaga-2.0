import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

// Load environment variables
dotenv.config();

const app = express();
app.use(express.json());

const PORT = 3000;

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

// API Route: Configuration & Connection Status Check
app.get('/api/config', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.json({
    supabaseConfigured: !!isSupabaseConfigured,
    resendConfigured: !!isResendConfigured,
    environment: process.env.NODE_ENV || 'development'
  });
});

// API Route: Stable Physical Sticker QR Code Resolver (/s/:identifier)
app.get('/s/:identifier', async (req, res) => {
  const identifier = req.params.identifier.trim();
  const supabase = getSupabaseServer();

  if (supabase) {
    try {
      // Check by ID or PIN
      const uppercaseId = identifier.toUpperCase();
      const { data: sticker } = await supabase
        .from('stickers')
        .select('*')
        .or(`id.eq.${identifier},pin.eq.${uppercaseId}`)
        .single();

      if (sticker) {
        if (sticker.status === 'unclaimed') {
          return res.redirect(`/activate?pin=${encodeURIComponent(sticker.pin)}`);
        } else if (sticker.status === 'activated' && sticker.profile_id) {
          return res.redirect(`/p/${sticker.profile_id}`);
        }
      }
    } catch (err) {
      console.error('Error resolving sticker URL:', err);
    }
  }

  // Default fallback if not found or unclaimed
  return res.redirect(`/activate?pin=${encodeURIComponent(identifier.toUpperCase())}`);
});

// API Route: Secure Server-Side Public Emergency Profile & Contacts Fetch
app.get('/api/profile/:id', async (req, res) => {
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

      // 4. Fetch linked activated stickers
      const { data: stickers } = await supabase
        .from('stickers')
        .select('id, pin, status, activated_at')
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
          created_at: profile.created_at,
          updated_at: profile.updated_at
        },
        user: user || null,
        contacts: contacts || [],
        stickers: stickers || []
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
app.post('/api/activate-sticker', async (req, res) => {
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

      // 2. Check if user is logged in
      if (!userId) {
        return res.json({
          success: false,
          requireAuth: true,
          pin: cleanedPin,
          error: 'Sila log masuk atau daftar akaun Jaga untuk mengaktifkan pelekat ini.'
        });
      }

      // 3. Retrieve or ensure profile exists for the user
      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', userId)
        .single();

      let targetProfileId = profile?.id;

      if (!targetProfileId) {
        // Create blank profile if missing
        const newProfId = crypto.randomUUID();
        await supabase.from('profiles').insert([{
          id: newProfId,
          user_id: userId,
          blood_type: 'Unknown',
          language_preference: 'bm'
        }]);
        targetProfileId = newProfId;
      }

      // 4. Activate sticker and link to profile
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

  // Local simulation fallback
  return res.json({
    success: true,
    stickerId: 'demo-sticker-id',
    profileId: 'demo-profile-789',
    message: '[Demo Mode] Pelekat QR diaktifkan!'
  });
});

// PIECE 2 - Shop Purchase / Order Creation & PIN Generation
app.post('/api/shop/checkout', async (req, res) => {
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
      // 1. Insert Order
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
        return res.status(500).json({ success: false, error: orderErr?.message || 'Gagal mencipta pesanan.' });
      }

      // 2. Generate stickers with unique PINs
      const newStickersPayload = [];
      const generatedStickers = [];

      for (let i = 0; i < qty; i++) {
        const pin = generateStickerPin();
        newStickersPayload.push({
          pin: pin,
          status: 'unclaimed',
          order_id: order.id
        });
        generatedStickers.push({ pin });
      }

      const { data: insertedStickers } = await supabase
        .from('stickers')
        .insert(newStickersPayload)
        .select('*');

      return res.json({
        success: true,
        orderId: order.id,
        totalPrice: totalPrice,
        stickers: insertedStickers || generatedStickers,
        message: 'Pesanan berjaya dibuat! Pelekat QR anda bersedia untuk diaktifkan.'
      });
    } catch (err: any) {
      console.error('Error during shop checkout:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  // Local demo fallback
  const demoStickers = Array.from({ length: qty }, () => ({ pin: generateStickerPin() }));
  return res.json({
    success: true,
    orderId: 'demo-order-123',
    totalPrice: totalPrice,
    stickers: demoStickers,
    message: '[Demo Mode] Pesanan pelekat berjaya!'
  });
});

// PIECE 5 - Subscription State & Phone Verification Route
app.get('/api/subscription/:userId', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const userId = req.params.userId;
  const supabase = getSupabaseServer();

  if (supabase && userId) {
    try {
      const { data: sub } = await supabase
        .from('subscriptions')
        .select('*')
        .eq('user_id', userId)
        .single();

      if (sub) {
        return res.json({ success: true, subscription: sub });
      }

      // Auto-create subscription row if missing
      const newSub = {
        user_id: userId,
        status: 'active',
        current_period_end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        phone_verified: false
      };
      await supabase.from('subscriptions').insert([newSub]);
      return res.json({ success: true, subscription: newSub });
    } catch (err) {
      console.error('Subscription error:', err);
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

// PIECE 3 - Scan Logger & Resend Email Alert Route
app.post('/api/scan', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const { profileId, ip, userAgent, latitude, longitude, locationShared } = req.body;

  if (!profileId) {
    return res.status(400).json({ error: 'Profile ID is required' });
  }

  const clientIp = ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
  const clientUA = userAgent || req.headers['user-agent'] || 'Unknown';

  console.log(`Scan request received for profile: ${profileId} from IP: ${clientIp}`);

  let profileData: any = null;
  let userOwner: any = null;
  let cooldownActive = false;
  let emailSent = false;
  let statusMessage = '';

  const supabase = getSupabaseServer();

  if (supabase) {
    try {
      // Fetch profile
      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', profileId)
        .single();

      if (profile) {
        profileData = profile;

        // Fetch owner user details
        const { data: user } = await supabase
          .from('users')
          .select('*')
          .eq('id', profile.user_id)
          .single();
        userOwner = user;

        // Check 30-minute cooldown window from DB scans
        const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000).toISOString();
        const { data: recentScans } = await supabase
          .from('scans')
          .select('*')
          .eq('profile_id', profileId)
          .gte('scanned_at', thirtyMinutesAgo)
          .order('scanned_at', { ascending: false });

        if (recentScans && recentScans.length > 0) {
          cooldownActive = true;
        }
      }
    } catch (dbError: any) {
      console.error('Supabase fetch error inside /api/scan:', dbError);
    }
  }

  const ownerName = userOwner?.full_name || 'A Jaga User';
  const ownerEmail = userOwner?.email;
  const timestamp = new Date().toLocaleTimeString('ms-MY', { hour: '2-digit', minute: '2-digit' }) + ' ' + new Date().toLocaleDateString('ms-MY');

  if (cooldownActive) {
    emailSent = false;
    statusMessage = 'Scan logged in 30-minute cooldown state (email notification skipped).';
  } else if (!ownerEmail) {
    statusMessage = 'No owner email address on file. Scan logged.';
  } else if (isResendConfigured) {
    // Send email alert via Resend API
    try {
      const mapsUrl = (locationShared && latitude && longitude) 
        ? `https://www.google.com/maps?q=${latitude},${longitude}` 
        : null;

      const emailHtml = `
        <div style="font-family: Arial, sans-serif; background-color: #0A0F1A; color: #ffffff; padding: 30px; border-radius: 16px;">
          <div style="text-align: center; margin-bottom: 20px;">
            <h1 style="color: #E8231A; margin: 0; font-size: 24px;">🚨 AMARAN KECEMASAN JAGA</h1>
            <p style="color: #a0aec0; font-size: 14px;">Profil perubatan anda baru sahaja diimbas</p>
          </div>
          <div style="background: rgba(255,255,255,0.08); padding: 20px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.15);">
            <p style="font-size: 16px; margin-top: 0;">Salam <strong>${ownerName}</strong>,</p>
            <p>Profil perubatan kecemasan Jaga anda telah diimbas pada <strong>${timestamp}</strong>.</p>
            ${mapsUrl ? `
              <div style="background: #1a202c; padding: 15px; border-radius: 8px; margin: 15px 0;">
                <p style="margin: 0; color: #48bb78; font-weight: bold;">📍 Lokasi GPS Dikongsi:</p>
                <p style="margin: 5px 0 10px 0; font-size: 13px; color: #cbd5e0;">Lat: ${latitude}, Long: ${longitude}</p>
                <a href="${mapsUrl}" target="_blank" style="display: inline-block; background: #E8231A; color: white; padding: 8px 16px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 13px;">Buka di Google Maps</a>
              </div>
            ` : '<p style="color: #a0aec0; font-size: 13px;">Imbasan dibuat tanpa perkongsian lokasi GPS.</p>'}
            <p style="font-size: 13px; color: #e2e8f0; margin-bottom: 0;">Jika ini bukan imbasan percubaan anda sendiri, sila pastikan keselamatan diri anda atau hubungi waris terdekat.</p>
          </div>
        </div>
      `;

      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: 'Jaga Emergency <onboarding@resend.dev>',
          to: [ownerEmail],
          subject: `🚨 AMARAN JAGA: Profil Kecemasan ${ownerName} Telah Diimbas!`,
          html: emailHtml
        })
      });

      if (resendRes.ok) {
        emailSent = true;
        statusMessage = `Email amaran kecemasan berjaya dihantar ke ${ownerEmail}!`;
        console.log(`Resend email alert sent to ${ownerEmail}`);
      } else {
        const errTxt = await resendRes.text();
        console.error('Resend API error:', errTxt);
        statusMessage = 'Imbasan dirakam. Ralat penghantaran email.';
      }
    } catch (emailErr: any) {
      console.error('Email alert sending exception:', emailErr);
      statusMessage = `Ralat email: ${emailErr.message}`;
    }
  } else {
    // Local demo simulation mode
    emailSent = true;
    statusMessage = `[Local Demo Mode] Email amaran diuji ke ${ownerEmail || 'email pengawas'}`;
  }

  // Always log scan to Supabase scans table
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

// Helper Middleware: Verify Admin Status via Supabase Service Role Key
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

  // Development / Local Fallback Demo Mode: Allow admin requests when Supabase URL is not configured
  return next();
}

// 1. Check Admin Access Status
app.get('/api/admin/check-access', verifyAdminServer, (req, res) => {
  res.json({ success: true, isAdmin: true });
});

// 2. Admin Dashboard Overview Counts
app.get('/api/admin/overview', verifyAdminServer, async (req, res) => {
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
      console.error('Error fetching admin overview:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  // Demo Fallback
  return res.json({
    success: true,
    stats: {
      totalUsers: 42,
      totalProfiles: 38,
      stickers: { total: 100, unclaimed: 60, activated: 38, disabled: 2 },
      orders: { total: 25, pending: 3, paid: 10, shipped: 7, delivered: 4, cancelled: 1 },
      subscriptions: { total: 38, active: 32, past_due: 4, cancelled: 2 },
      scansLast7Days: 145
    }
  });
});

// 3. Admin Users Table Endpoint
app.get('/api/admin/users', verifyAdminServer, async (req, res) => {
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

      // Attach profiles, subscriptions, and stickers for each user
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

// 4. Admin Stickers Table Endpoint
app.get('/api/admin/stickers', verifyAdminServer, async (req, res) => {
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

// 5. Admin Action: Batch Generate Manual Stickers (Offline Distribution)
app.post('/api/admin/stickers/generate', verifyAdminServer, async (req, res) => {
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

// 6. Admin Orders Endpoint & Status Update
app.get('/api/admin/orders', verifyAdminServer, async (req, res) => {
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

app.put('/api/admin/orders/:id/status', verifyAdminServer, async (req, res) => {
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

// 7. Admin Subscriptions Endpoint & Status Update
app.get('/api/admin/subscriptions', verifyAdminServer, async (req, res) => {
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

app.put('/api/admin/subscriptions/:userId/status', verifyAdminServer, async (req, res) => {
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

// 8. Admin Action: Toggle Admin Rights on User
app.put('/api/admin/users/:userId/admin-flag', verifyAdminServer, async (req, res) => {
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

// Vite Middleware for Development & Production Static Fallback
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Jaga Full-Stack Server running on port ${PORT}`);
    console.log(`Supabase state: ${isSupabaseConfigured ? 'CONNECTED' : 'LOCAL FALLBACK DEMO'}`);
    console.log(`Supabase Key mode: ${isValidApiKey(rawSecretKey) ? 'SECRET KEY (Admin Bypass RLS)' : 'PUBLISHABLE KEY (RLS Restricted)'}`);
    console.log(`Resend Email state: ${isResendConfigured ? 'ACTIVE' : 'SIMULATION DEMO'}`);
  });
}

// Export Express app for serverless platforms (Vercel)
export default app;

// Only start standalone HTTP server in non-serverless environments (local dev, Docker)
if (process.env.VERCEL !== '1' && !process.env.VERCEL_ENV) {
  startServer();
}
