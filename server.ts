import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import twilio from 'twilio';

// Load environment variables
dotenv.config();

const app = express();
app.use(express.json());

const PORT = 3000;

// Supabase server-side client config (Uses SUPABASE_SERVICE_ROLE_KEY to bypass RLS when fetching emergency contacts for scan alerts)
const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const isSupabaseConfigured = supabaseUrl && supabaseServiceKey && !supabaseUrl.includes('placeholder') && !supabaseUrl.includes('MY_');

// Twilio config
const twilioSid = process.env.TWILIO_ACCOUNT_SID || '';
const twilioAuthToken = process.env.TWILIO_AUTH_TOKEN || '';
const twilioPhone = process.env.TWILIO_PHONE_NUMBER || '';
const isTwilioConfigured = twilioSid && twilioAuthToken && twilioPhone && !twilioSid.includes('placeholder') && !twilioSid.includes('MY_');

// Initialize lazy server-side Supabase if configured (bypasses RLS safely on server-side)
const getSupabaseServer = () => {
  if (!isSupabaseConfigured) return null;
  return createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false }
  });
};

// Initialize lazy Twilio client
const getTwilioClient = () => {
  if (!isTwilioConfigured) return null;
  try {
    return twilio(twilioSid, twilioAuthToken);
  } catch (error) {
    console.error('Twilio init error:', error);
    return null;
  }
};

// API Route: Configuration & Connection Status Check
app.get('/api/config', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.json({
    supabaseConfigured: !!isSupabaseConfigured,
    twilioConfigured: !!isTwilioConfigured,
    environment: process.env.NODE_ENV || 'development'
  });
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
        contacts: contacts || []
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

// API Route: Scan Logger and Twilio SMS Alert Trigger
app.post('/api/scan', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const { profileId, ip, userAgent } = req.body;

  if (!profileId) {
    return res.status(400).json({ error: 'Profile ID is required' });
  }

  const clientIp = ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
  const clientUA = userAgent || req.headers['user-agent'] || 'Unknown';

  console.log(`Scan request received for profile: ${profileId} from IP: ${clientIp}`);

  let profileData: any = null;
  let userOwner: any = null;
  let contacts: any[] = [];
  let cooldownActive = false;
  let smsSent = false;
  let smsStatusMessage = '';

  // 1. Fetch info either from Supabase (if configured) or handle local simulation mode
  const supabase = getSupabaseServer();
  const { fallbackName, fallbackContacts, clientLastScanTime } = req.body;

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

        // Fetch contacts
        const { data: dbContacts } = await supabase
          .from('emergency_contacts')
          .select('*')
          .eq('profile_id', profileId);
        contacts = dbContacts || [];

        // Check 30-minute cooldown window from DB scans before inserting new log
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
  
  // If profile/user not found in Supabase or running in local mode, use fallback values passed from client
  if (!userOwner && fallbackName) {
    userOwner = { full_name: fallbackName };
  }
  if ((!contacts || contacts.length === 0) && fallbackContacts && fallbackContacts.length > 0) {
    contacts = fallbackContacts;
  }
  if (!supabase) {
    if (clientLastScanTime) {
      const minutesPassed = (Date.now() - clientLastScanTime) / 60000;
      if (minutesPassed < 30) {
        cooldownActive = true;
      }
    }
  }

  // 2. TextBee / Twilio SMS firing logic
  const twilioClient = getTwilioClient();
  const textbeeApiKey = process.env.TEXTBEE_API_KEY || '';
  const textbeeDeviceId = process.env.TEXTBEE_DEVICE_ID || '';
  const isTextbeeConfigured = textbeeApiKey && textbeeDeviceId && !textbeeApiKey.includes('placeholder') && !textbeeApiKey.includes('MY_');

  const ownerName = userOwner?.full_name || 'A Jaga User';
  const timestamp = new Date().toLocaleTimeString('ms-MY', { hour: '2-digit', minute: '2-digit' }) + ' ' + new Date().toLocaleDateString('ms-MY');
  
  // Format the alert message
  const alertText = `Jaga Alert: Someone scanned ${ownerName}'s emergency profile. Please check on them immediately. Time: ${timestamp}`;

  if (cooldownActive) {
    smsSent = false;
    smsStatusMessage = 'Recent scan logged. Alert system is on a 30-minute cooldown (no new SMS sent).';
    console.log(`Scan for ${profileId} is within 30-min window. Cooldown active. Skipping SMS.`);
  } else if (contacts.length === 0) {
    smsStatusMessage = 'No emergency contacts found for this profile. Scan logged without SMS.';
    console.log(`No contacts found for profile ${profileId}.`);
  } else if (isTextbeeConfigured) {
    // Send actual SMS via TextBee API Gateway
    try {
      let dispatchedCount = 0;
      for (const contact of contacts) {
        if (!contact.phone || typeof contact.phone !== 'string') {
          console.error(`Invalid phone number for contact ${contact.name}:`, contact.phone);
          continue;
        }

        // Format or clean phone number (e.g. convert 0123456789 to +60123456789 for Malaysia)
        let rawPhone = contact.phone.trim().replace(/[\s\-\(\)]/g, '');
        if (rawPhone.startsWith('0')) {
          rawPhone = '+60' + rawPhone.slice(1);
        } else if (!rawPhone.startsWith('+')) {
          rawPhone = '+' + rawPhone;
        }

        try {
          const tbRes = await fetch(`https://api.textbee.dev/api/v1/gateway/devices/${textbeeDeviceId}/send-sms`, {
            method: 'POST',
            headers: {
              'x-api-key': textbeeApiKey,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              recipients: [rawPhone],
              message: `Jaga Alert: Someone scanned ${ownerName}'s emergency profile. Please check on them immediately. Time: ${timestamp}`
            })
          });

          if (tbRes.ok) {
            dispatchedCount++;
          } else {
            const errText = await tbRes.text();
            console.error(`TextBee API error sending to ${rawPhone}:`, tbRes.status, errText);
          }
        } catch (individualError) {
          console.error(`Failed to send TextBee SMS to ${rawPhone}:`, individualError);
        }
      }

      if (dispatchedCount > 0) {
        smsSent = true;
        smsStatusMessage = `TextBee SMS alerts dispatched successfully to ${dispatchedCount} emergency contact(s)!`;
        console.log(`TextBee SMS dispatched to ${dispatchedCount} contacts for profile ${profileId}.`);
      } else {
        smsSent = false;
        smsStatusMessage = 'Failed to deliver TextBee SMS alerts to emergency contacts.';
      }
    } catch (textbeeErr: any) {
      console.error('TextBee SMS gateway error:', textbeeErr);
      smsSent = false;
      smsStatusMessage = `TextBee SMS gateway error: ${textbeeErr.message}`;
    }
  } else if (isTwilioConfigured && twilioClient) {
    // Twilio Fallback
    try {
      const promises = contacts.map(async (contact) => {
        if (!contact.phone) return null;
        return twilioClient.messages.create({
          body: alertText,
          from: twilioPhone,
          to: contact.phone
        });
      });

      await Promise.all(promises);
      smsSent = true;
      smsStatusMessage = `Real Twilio SMS alerts dispatched successfully to ${contacts.length} emergency contacts!`;
      console.log(`SMS dispatched to ${contacts.length} contacts for profile ${profileId}.`);
    } catch (twilioError: any) {
      console.error('Twilio SMS sending failed:', twilioError);
      smsSent = false;
      smsStatusMessage = `Failed to dispatch SMS: ${twilioError.message}.`;
    }
  } else {
    // Graceful fallback - simulated SMS
    smsSent = true; // Mark true for simulation visualizer purposes
    smsStatusMessage = `[Local Demo Mode] Simulated SMS alerts sent successfully to ${contacts.length} contact(s): ${contacts.map(c => `${c.name} (${c.phone})`).join(', ')}`;
    console.log(`SMS Gateway not configured. Simulated alert message: "${alertText}"`);
  }

  // 3. Always log scan to Supabase (even if cooldownActive is true)
  if (supabase && profileData) {
    try {
      const { error: logError } = await supabase
        .from('scans')
        .insert([{
          id: crypto.randomUUID(),
          profile_id: profileId,
          scanned_at: new Date().toISOString(),
          ip_address: clientIp,
          user_agent: clientUA,
          sms_sent: cooldownActive ? false : smsSent
        }]);
      if (logError) console.error('Failed to log scan inside server DB:', logError);
    } catch (logException) {
      console.error('Exception writing scan to DB:', logException);
    }
  }

  const isAlertSent = cooldownActive ? false : smsSent;

  res.json({
    success: true,
    alertSent: isAlertSent,
    smsSent: isAlertSent,
    cooldownActive,
    message: smsStatusMessage,
    loggedDetails: {
      ip: clientIp,
      userAgent: clientUA,
      alertSent: isAlertSent,
      timestamp: new Date().toISOString()
    }
  });
});

// Vite Middleware for Development
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Serve production static assets
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Jaga Full-Stack Server running on port ${PORT}`);
    console.log(`Supabase state: ${isSupabaseConfigured ? 'CONNECTED' : 'LOCAL FALLBACK DEMO'}`);
    console.log(`Twilio SMS state: ${isTwilioConfigured ? 'ACTIVE' : 'SIMULATION MOCK'}`);
  });
}

startServer();
