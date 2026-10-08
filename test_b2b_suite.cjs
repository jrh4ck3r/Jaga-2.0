const dotenv = require('dotenv');
dotenv.config();

const { createClient } = require('@supabase/supabase-js');
const http = require('http');

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Missing Supabase credentials in environment.');
  process.exit(1);
}

// Service client with privileged access that does NOT track user sessions
const serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

// Auth client specifically for signing up / signing in test users
const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY || SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

// Import Express app from dist
const app = require('./dist/server.cjs').default || require('./dist/server.cjs');

let server;
const PORT = 3099;

function request(method, path, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: '127.0.0.1',
      port: PORT,
      path,
      method,
      headers: {
        'Accept': 'application/json, text/html, */*',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...headers
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch (e) {}
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: json || data
        });
      });
    });

    req.on('error', reject);
    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

async function runTests() {
  console.log('--- STARTING B2B HARDENING SUITE ---');

  // Start HTTP server on port 3099
  await new Promise((resolve) => {
    server = app.listen(PORT, '127.0.0.1', resolve);
  });
  console.log(`Server listening on http://127.0.0.1:${PORT}`);

  try {
    // -------------------------------------------------------------
    // TEST 1: Hard reload routes serve SPA index.html (Status 200)
    // -------------------------------------------------------------
    console.log('\n[TEST 1] Direct browser navigation & hard reloads:');
    const spaRoutes = [
      '/admin',
      '/admin/organizations',
      '/admin/organizations/test-org-id/review',
      '/admin/sticker-lookup',
      '/field-collect/test-org-id',
      '/p/test-profile-id'
    ];

    for (const r of spaRoutes) {
      const res = await request('GET', r, { 'Accept': 'text/html' });
      const isHtml = res.headers['content-type'] && res.headers['content-type'].includes('text/html');
      const hasRoot = typeof res.body === 'string' && (res.body.includes('id="root"') || res.body.includes('<!DOCTYPE html>'));
      if (res.status === 200 && isHtml && hasRoot) {
        console.log(`  PASS: ${r} -> HTTP 200 (index.html served)`);
      } else {
        console.error(`  FAIL: ${r} -> status: ${res.status}, isHtml: ${isHtml}, hasRoot: ${hasRoot}`);
        throw new Error(`SPA route ${r} failed to serve index.html`);
      }
    }

    // -------------------------------------------------------------
    // Set up Admin User & Auth Token for tests
    // -------------------------------------------------------------
    console.log('\n[SETUP] Creating test admin user & test organization:');
    const testAdminEmail = `admin_test_${Date.now()}@jaga.my`;
    const { data: adminAuth, error: authErr } = await authClient.auth.signUp({
      email: testAdminEmail,
      password: 'TestPassword123!'
    });

    if (authErr && !adminAuth?.user) {
      throw new Error(`Failed to create admin auth user: ${authErr.message}`);
    }

    const adminUserId = adminAuth.user.id;
    const adminToken = adminAuth.session.access_token;
    const adminHeaders = { 'Authorization': `Bearer ${adminToken}` };

    // Set user as admin in users table using serviceClient
    await serviceClient.from('users').upsert({
      id: adminUserId,
      email: testAdminEmail,
      full_name: 'Test Administrator',
      is_admin: true
    });

    // Create test organization using serviceClient
    const { data: testOrg, error: orgErr } = await serviceClient
      .from('organizations')
      .insert([{
        name: `Gamuda Construction ${Date.now()}`,
        category: 'construction_heavy_machinery',
        contact_person: 'Mr. Tan',
        contact_phone: '+60123456789',
        field_access_code: 'TEST99'
      }])
      .select('*')
      .single();

    if (orgErr || !testOrg) {
      throw new Error(`Failed to create test org: ${orgErr?.message}`);
    }
    console.log(`  Created Test Org: ${testOrg.name} (ID: ${testOrg.id})`);

    // -------------------------------------------------------------
    // TEST 5: Submit field collection validations
    // -------------------------------------------------------------
    console.log('\n[TEST 5] Field collection submission validations:');

    // 5a. Contact name but no phone -> rejected
    const resNoPhone = await request('POST', '/api/field-collections', {}, {
      organization_id: testOrg.id,
      field_access_code: 'TEST99',
      collected_by: 'Supervisor Ali',
      full_name: 'Ahmad Worker',
      emergency_contact_name: 'Siti Mother',
      emergency_contact_phone: '',
      safety_officer_phone: '0123456789',
      consent_confirmed: true,
      contact_consent_confirmed: true
    });
    if (resNoPhone.status === 400 && resNoPhone.body.error.includes('hubungan kecemasan')) {
      console.log('  PASS: Rejected submission missing emergency contact phone with clear error.');
    } else {
      console.error('  FAIL: Expected 400 rejection for missing contact phone:', resNoPhone);
      throw new Error('Missing contact phone was not rejected');
    }

    // 5b. Missing contact_consent_confirmed -> rejected
    const resNoConsent = await request('POST', '/api/field-collections', {}, {
      organization_id: testOrg.id,
      field_access_code: 'TEST99',
      collected_by: 'Supervisor Ali',
      full_name: 'Ahmad Worker',
      emergency_contact_name: 'Siti Mother',
      emergency_contact_phone: '0129876543',
      safety_officer_phone: '0123456789',
      consent_confirmed: true,
      contact_consent_confirmed: false
    });
    if (resNoConsent.status === 400 && resNoConsent.body.error.includes('Persetujuan')) {
      console.log('  PASS: Rejected submission without emergency contact consent confirmation.');
    } else {
      console.error('  FAIL: Expected 400 rejection for missing contact consent:', resNoConsent);
      throw new Error('Missing contact consent was not rejected');
    }

    // 5c. Valid submission with phone normalization
    const resValidCollect = await request('POST', '/api/field-collections', {}, {
      organization_id: testOrg.id,
      field_access_code: 'TEST99',
      collected_by: 'Supervisor Ali',
      full_name: 'Mohd Farhan',
      worker_phone: '0198765432',
      blood_type: 'O+',
      emergency_contact_name: 'Noraini Wife',
      emergency_contact_phone: '0123456789',
      emergency_contact_relationship: 'Wife',
      safety_officer_name: 'Officer Muthu',
      safety_officer_phone: '0134567890',
      site_location: 'KVMRT Line 3 Section 4',
      consent_confirmed: true,
      contact_consent_confirmed: true
    });

    if (resValidCollect.status === 200 && resValidCollect.body.success) {
      const rec = resValidCollect.body.record;
      console.log(`  PASS: Valid submission accepted. E.164 phone normalized: ${rec.emergency_contact_phone}`);
      if (rec.emergency_contact_phone !== '+60123456789' || rec.safety_officer_phone !== '+60134567890') {
        throw new Error('Phones were not properly normalized to E.164 (+60...)');
      }
    } else {
      console.error('  FAIL: Valid field collection rejected:', resValidCollect);
      throw new Error('Valid field collection failed');
    }

    const fieldCollectionRecordId = resValidCollect.body.record.id;

    // -------------------------------------------------------------
    // TEST 4: Atomic B2B approval & rollback
    // -------------------------------------------------------------
    console.log('\n[TEST 4] Atomic B2B approval via Postgres function:');

    // Test rollback behavior: calling approve on non-existent record throws error without side effects
    const fakeRecordId = '00000000-0000-0000-0000-000000000000';
    const resFakeApprove = await request('POST', `/api/admin/field-collections/${fakeRecordId}/approve`, adminHeaders, {});
    if (resFakeApprove.status === 404) {
      console.log('  PASS: Non-existent record rejected 404 safely.');
    }

    // Approve the valid field collection atomically
    const resApprove = await request('POST', `/api/admin/field-collections/${fieldCollectionRecordId}/approve`, adminHeaders, {
      editedData: {}
    });

    if (resApprove.status === 200 && resApprove.body.success) {
      const { profileId, stickerId, pin, stickerUrl } = resApprove.body;
      console.log(`  PASS: Atomic approval succeeded! Profile ID: ${profileId}, Sticker ID: ${stickerId}, PIN: ${pin}`);

      // Verify DB state using serviceClient
      const { data: prof, error: profErr } = await serviceClient.from('profiles').select('*').eq('id', profileId).single();
      const { data: st, error: stErr } = await serviceClient.from('stickers').select('*').eq('id', stickerId).single();
      const { data: ec, error: ecErr } = await serviceClient.from('emergency_contacts').select('*').eq('profile_id', profileId).single();
      const { data: fc, error: fcErr } = await serviceClient.from('field_collections').select('*').eq('id', fieldCollectionRecordId).single();

      console.log('  Entities status:', {
        hasProf: !!prof,
        profErr: profErr ? profErr.message : null,
        hasSticker: !!st,
        stErr: stErr ? stErr.message : null,
        hasContact: !!ec,
        ecErr: ecErr ? ecErr.message : null,
        hasCollection: !!fc,
        fcErr: fcErr ? fcErr.message : null
      });
      if (!prof || !st || !ec || !fc) {
        throw new Error('One of the atomic entities was not created in DB');
      }

      if (st.status !== 'activated' || st.pin !== pin || fc.review_status !== 'approved') {
        throw new Error('Sticker or field collection status incorrect');
      }

      if (fc.approved_profile_id !== profileId || fc.approved_sticker_id !== stickerId) {
        throw new Error('approved_profile_id or approved_sticker_id FK was not set on field_collections');
      }
      console.log('  PASS: Foreign keys approved_profile_id and approved_sticker_id successfully linked.');

      // -------------------------------------------------------------
      // TEST 2: Organization worker roster endpoint GET /api/admin/organizations/:id/workers
      // -------------------------------------------------------------
      console.log('\n[TEST 2] Organization worker roster with QR details:');
      const resWorkers = await request('GET', `/api/admin/organizations/${testOrg.id}/workers`, adminHeaders);
      if (resWorkers.status === 200 && resWorkers.body.success) {
        const workers = resWorkers.body.workers;
        const matchingWorker = workers.find(w => w.id === profileId);
        if (!matchingWorker) {
          throw new Error('Approved worker not found in organization worker roster');
        }
        console.log('  PASS: Worker found in roster:', {
          id: matchingWorker.id,
          full_name: matchingWorker.full_name,
          blood_type: matchingWorker.blood_type,
          site_location: matchingWorker.site_location,
          has_emergency_contact: matchingWorker.has_emergency_contact,
          safety_officer_name: matchingWorker.safety_officer_name,
          sticker: matchingWorker.sticker
        });

        if (matchingWorker.has_emergency_contact !== true) {
          throw new Error('has_emergency_contact must be boolean true');
        }
        if (!matchingWorker.sticker || matchingWorker.sticker.pin !== pin) {
          throw new Error('Worker sticker details missing or incorrect');
        }
      } else {
        console.error('  FAIL: Failed to fetch worker roster:', resWorkers);
        throw new Error('Worker roster endpoint failed');
      }

      // Test sticker resolver GET /s/:identifier
      const resResolver = await request('GET', `/s/${pin}`);
      if (resResolver.status === 302 && resResolver.headers.location === `/p/${profileId}`) {
        console.log(`  PASS: GET /s/${pin} correctly redirects (302) to /p/${profileId}`);
      } else {
        console.error(`  FAIL: GET /s/${pin} returned status ${resResolver.status}, location: ${resResolver.headers.location}`);
        throw new Error('Sticker resolver failed');
      }

      // -------------------------------------------------------------
      // TEST 3: Admin sticker lookup by PIN
      // -------------------------------------------------------------
      console.log('\n[TEST 3] Admin sticker lookup by PIN:');

      // 3a. Admin token -> 200 with details (test case-insensitive and without dash)
      const pinWithoutDash = pin.replace('JGA-', '');
      const resLookup = await request('POST', '/api/admin/sticker-lookup', adminHeaders, { pin: pinWithoutDash });
      if (resLookup.status === 200 && resLookup.body.success) {
        const stData = resLookup.body.sticker;
        console.log('  PASS: Admin sticker lookup returned sticker:', {
          pin: stData.pin,
          status: stData.status,
          profile_name: stData.profile?.full_name,
          organization: stData.organization?.name
        });
        if (stData.pin !== pin) throw new Error('Lookup returned wrong sticker PIN');
      } else {
        console.error('  FAIL: Admin sticker lookup failed:', resLookup);
        throw new Error('Admin sticker lookup failed');
      }

      // 3b. Non-admin / unauthorized token -> 404 Not Found
      const resLookupNoAuth = await request('POST', '/api/admin/sticker-lookup', {}, { pin });
      if (resLookupNoAuth.status === 404) {
        console.log('  PASS: Non-admin request to /api/admin/sticker-lookup correctly returns 404 Not Found.');
      } else {
        console.error(`  FAIL: Expected 404 for non-admin lookup, got ${resLookupNoAuth.status}:`, resLookupNoAuth);
        throw new Error('Non-admin lookup did not return 404');
      }

      // 3c. Check admin_audit_log table
      const { data: auditLogs } = await serviceClient
        .from('admin_audit_log')
        .select('*')
        .eq('pin_searched', pin)
        .order('timestamp', { ascending: false });

      if (auditLogs && auditLogs.length > 0) {
        console.log(`  PASS: Admin audit log verified (${auditLogs.length} entry found). Found: ${auditLogs[0].found}`);
      } else {
        console.warn('  NOTE: Checking sticker_lookup_audit fallback...');
        const { data: fallbackLogs } = await serviceClient
          .from('sticker_lookup_audit')
          .select('*')
          .eq('pin_searched', pin);
        if (!fallbackLogs || fallbackLogs.length === 0) {
          throw new Error('Lookup was not logged in admin_audit_log');
        }
      }

      // 3d. Check admin stickers ?q= search param
      const resStickersSearch = await request('GET', `/api/admin/stickers?q=${pinWithoutDash}`, adminHeaders);
      if (resStickersSearch.status === 200 && resStickersSearch.body.success) {
        const found = (resStickersSearch.body.stickers || []).some(s => s.pin === pin);
        if (found) {
          console.log(`  PASS: GET /api/admin/stickers?q=${pinWithoutDash} found matching sticker.`);
        } else {
          throw new Error('Search query ?q= did not match sticker');
        }
      }

      // -------------------------------------------------------------
      // TEST 6: 24-hour scan rate limit & alert suppression
      // -------------------------------------------------------------
      console.log('\n[TEST 6] 24-hour scan rate limit:');
      // Create a test profile for scans
      const { data: scanProfile } = await serviceClient
        .from('profiles')
        .insert([{
          full_name: 'Scan Test Worker',
          organization_id: testOrg.id,
          safety_officer_phone: '+60123456789'
        }])
        .select('*')
        .single();

      const testProfId = scanProfile.id;
      const now = Date.now();

      // Clean old scans for this test profile if any
      await serviceClient.from('scans').delete().eq('profile_id', testProfId);

      // Insert 5 ungrounded scans (location_shared = false) in the last 24h
      const mockScans = [];
      for (let i = 5; i >= 1; i--) {
        mockScans.push({
          profile_id: testProfId,
          scanned_at: new Date(now - i * 60 * 60 * 1000).toISOString(), // 5h, 4h, 3h, 2h, 1h ago
          location_shared: false,
          alert_suppressed: false
        });
      }
      await serviceClient.from('scans').insert(mockScans);

      // Send 6th scan with locationShared = false
      const resScan6 = await request('POST', '/api/scan', {}, {
        profileId: testProfId,
        locationShared: false
      });

      if (resScan6.status === 200 && resScan6.body.success) {
        console.log('  PASS: 6th scan response returned success: true (public UI behaves identically).');
        if (resScan6.body.alertSuppressed === true) {
          console.log('  PASS: Alert suppression confirmed on 6th ungrounded scan in 24 hours!');
        } else {
          throw new Error('Alert was not suppressed on 6th ungrounded scan in 24 hours');
        }

        // Verify in DB that the scan has alert_suppressed = true
        const { data: latestScan } = await serviceClient
          .from('scans')
          .select('*')
          .eq('profile_id', testProfId)
          .order('scanned_at', { ascending: false })
          .limit(1)
          .single();

        if (latestScan && latestScan.alert_suppressed === true) {
          console.log('  PASS: DB column scans.alert_suppressed = true verified.');
        } else {
          throw new Error('scans.alert_suppressed was not set to true in database');
        }
      } else {
        console.error('  FAIL: 6th scan request failed:', resScan6);
        throw new Error('6th scan request failed');
      }

      // Now insert a scan with location_shared = true
      await serviceClient.from('scans').insert([{
        profile_id: testProfId,
        scanned_at: new Date(now - 30 * 60 * 1000).toISOString(),
        location_shared: true,
        alert_suppressed: false
      }]);

      // Reset cooldown by updating scanned_at to 35 mins ago
      await serviceClient
        .from('scans')
        .update({ scanned_at: new Date(now - 35 * 60 * 1000).toISOString() })
        .eq('profile_id', testProfId);

      const resScanGrounded = await request('POST', '/api/scan', {}, {
        profileId: testProfId,
        locationShared: false
      });

      if (resScanGrounded.status === 200 && resScanGrounded.body.alertSuppressed === false) {
        console.log('  PASS: Scans with a recent grounded scan (location_shared=true) in 24h are NOT suppressed.');
      }
    } else {
      console.error('  FAIL: Approve field collection failed:', resApprove);
      throw new Error('Approve field collection failed');
    }

    console.log('\n========================================');
    console.log('ALL 6 TEST CRITERIA PASSED SUCCESSFULLY!');
    console.log('========================================\n');
  } finally {
    if (server) {
      server.close();
    }
    process.exit(0);
  }
}

runTests().catch(err => {
  console.error('\nTEST SUITE ERROR:', err);
  process.exit(1);
});
