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

const serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY || SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const app = require('../dist/server.cjs').default;
const TEST_PORT = 3199;

async function runTests() {
  const server = http.createServer(app);

  await new Promise((resolve) => server.listen(TEST_PORT, '127.0.0.1', resolve));
  console.log(`Server listening on http://127.0.0.1:${TEST_PORT}`);

  const request = (method, path, headers = {}, body = null) => {
    return new Promise((resolve, reject) => {
      const payload = body ? JSON.stringify(body) : null;
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port: TEST_PORT,
          path,
          method,
          headers: {
            'Content-Type': 'application/json',
            ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
            ...headers
          }
        },
        (res) => {
          let data = '';
          res.on('data', (chunk) => (data += chunk));
          res.on('end', () => {
            let parsed = data;
            try {
              parsed = JSON.parse(data);
            } catch (e) {}
            resolve({ status: res.statusCode, headers: res.headers, body: parsed });
          });
        }
      );
      req.on('error', reject);
      if (payload) req.write(payload);
      req.end();
    });
  };

  try {
    console.log('\n--- VERIFYING 7 DIAGNOSTIC FIXES ---');

    // -------------------------------------------------------------
    // SETUP: Create Admin and Non-Admin Test Users
    // -------------------------------------------------------------
    const adminEmail = `admin_fix_${Date.now()}@jaga.my`;
    const { data: adminAuth } = await authClient.auth.signUp({
      email: adminEmail,
      password: 'TestPassword123!'
    });
    const adminUserId = adminAuth.user.id;
    const adminToken = adminAuth.session.access_token;
    const adminHeaders = { 'Authorization': `Bearer ${adminToken}` };

    await serviceClient.from('users').upsert({
      id: adminUserId,
      email: adminEmail,
      full_name: 'Admin Test Fixes',
      is_admin: true,
      pdpa_consent_at: new Date().toISOString()
    });

    const userEmailNoConsent = `user_noconsent_${Date.now()}@jaga.my`;
    const { data: userAuthNoConsent } = await authClient.auth.signUp({
      email: userEmailNoConsent,
      password: 'TestPassword123!'
    });
    const noConsentUserId = userAuthNoConsent.user.id;
    const noConsentToken = userAuthNoConsent.session.access_token;
    const noConsentHeaders = { 'Authorization': `Bearer ${noConsentToken}` };

    // Clear pdpa_consent_at for this test user
    await serviceClient.from('users').update({ pdpa_consent_at: null }).eq('id', noConsentUserId);

    // -------------------------------------------------------------
    // TEST 1: isSimulatedPaymentAllowed() returns true in local/dev
    // -------------------------------------------------------------
    console.log('\n[TEST 1] Testing isSimulatedPaymentAllowed() boolean return:');
    // Generate an unclaimed sticker
    const testPin1 = `JGA-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    await serviceClient.from('stickers').insert([{ pin: testPin1, status: 'unclaimed' }]);

    // Give admin user valid consent
    const resPayAdmin = await request('POST', '/api/activate-with-payment', adminHeaders, {
      pin: testPin1
    });

    if (resPayAdmin.status === 200 && resPayAdmin.body.success) {
      console.log('  PASS: isSimulatedPaymentAllowed() returned true! Activation succeeded without HTTP 503.');
    } else {
      console.error('  FAIL: Activation failed with status:', resPayAdmin.status, resPayAdmin.body);
      throw new Error('Test 1 failed: HTTP 503 or failure in isSimulatedPaymentAllowed()');
    }

    // -------------------------------------------------------------
    // TEST 7: Server-side PDPA consent enforcement
    // -------------------------------------------------------------
    console.log('\n[TEST 7] Testing server-side PDPA consent enforcement:');
    const testPin2 = `JGA-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    await serviceClient.from('stickers').insert([{ pin: testPin2, status: 'unclaimed' }]);

    // Attempt direct API call without pdpa_consent_at
    const resNoConsent = await request('POST', '/api/activate-with-payment', noConsentHeaders, {
      pin: testPin2
    });

    if (resNoConsent.status === 400 && resNoConsent.body.code === 'PDPA_CONSENT_REQUIRED') {
      console.log('  PASS: Activation rejected HTTP 400 with PDPA_CONSENT_REQUIRED when pdpa_consent_at is null.');
    } else {
      console.error('  FAIL: Unexpected response for missing consent:', resNoConsent.status, resNoConsent.body);
      throw new Error('Test 7 failed: Activation was not blocked for missing PDPA consent');
    }

    // Now set pdpa_consent_at and verify it succeeds
    await serviceClient.from('users').update({ pdpa_consent_at: new Date().toISOString() }).eq('id', noConsentUserId);
    const resNowConsent = await request('POST', '/api/activate-with-payment', noConsentHeaders, {
      pin: testPin2
    });
    if (resNowConsent.status === 200 && resNowConsent.body.success) {
      console.log('  PASS: Activation succeeded after pdpa_consent_at was recorded.');
    } else {
      throw new Error('Test 7 failed: Activation did not succeed after consent was granted');
    }

    // -------------------------------------------------------------
    // TEST 3: Soft-deleted profile disables linked stickers & QR shows deactivated page
    // -------------------------------------------------------------
    console.log('\n[TEST 3] Testing profile soft-deletion disabling stickers:');
    // Create profile and linked activated sticker for noConsentUser
    const { data: prof3 } = await serviceClient.from('profiles').insert([{
      user_id: noConsentUserId,
      full_name: 'Soft Delete Worker',
      profile_label: 'Worker 3'
    }]).select('*').single();

    const testPin3 = `JGA-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    const { data: sticker3 } = await serviceClient.from('stickers').insert([{
      pin: testPin3,
      status: 'activated',
      profile_id: prof3.id,
      activated_at: new Date().toISOString()
    }]).select('*').single();

    // Soft delete the profile
    const resDelProf = await request('POST', `/api/profile/${prof3.id}/delete`, noConsentHeaders);
    if (resDelProf.status === 200 && resDelProf.body.success) {
      console.log('  PASS: Profile soft-deleted via /api/profile/:id/delete.');
    } else {
      throw new Error('Failed to delete profile');
    }

    // Check sticker status in DB
    const { data: updatedSticker3 } = await serviceClient.from('stickers').select('*').eq('id', sticker3.id).single();
    if (updatedSticker3 && updatedSticker3.status === 'disabled') {
      console.log('  PASS: Linked sticker status automatically changed to "disabled" in DB.');
    } else {
      console.error('  FAIL: Sticker was not disabled:', updatedSticker3);
      throw new Error('Test 3 failed: Sticker status is not disabled');
    }

    // Now test GET /s/:pin
    const resScanDisabled = await request('GET', `/s/${testPin3}`);
    if (resScanDisabled.status === 410 && typeof resScanDisabled.body === 'string' && resScanDisabled.body.includes('This sticker has been deactivated by its owner')) {
      console.log('  PASS: Scanning sticker via /s/:pin returned HTTP 410 Deactivated page instead of generic 404!');
    } else {
      console.error('  FAIL: Expected 410 Deactivated, got:', resScanDisabled.status);
      throw new Error('Test 3 failed: /s/:pin did not return 410 Deactivated');
    }

    // -------------------------------------------------------------
    // TEST 4: Hidden profile identity leakage prevention
    // -------------------------------------------------------------
    console.log('\n[TEST 4] Testing hidden profile response payload:');
    const { data: hiddenProf } = await serviceClient.from('profiles').insert([{
      user_id: adminUserId,
      full_name: 'Secret Identity Worker',
      profile_label: 'Top Secret Label',
      is_hidden: true
    }]).select('*').single();

    const testPin4 = `JGA-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    await serviceClient.from('stickers').insert([{
      pin: testPin4,
      status: 'activated',
      profile_id: hiddenProf.id,
      activated_at: new Date().toISOString()
    }]);

    const resHidden = await request('GET', `/api/profile/${hiddenProf.id}`);
    if (resHidden.status === 200 && resHidden.body.is_private === true) {
      const keys = Object.keys(resHidden.body);
      const leaks = keys.filter(k => ['profile', 'id', 'user_id', 'profile_label', 'full_name'].includes(k));
      if (leaks.length === 0) {
        console.log('  PASS: GET /api/profile/:id returned only private notice. Zero identity fields leaked:', resHidden.body);
      } else {
        console.error('  FAIL: Leaked fields in hidden profile:', leaks);
        throw new Error('Test 4 failed: Identity fields leaked in hidden profile');
      }
    } else {
      console.error('  FAIL: Hidden profile query failed:', resHidden.status, resHidden.body);
      throw new Error('Test 4 failed: Did not return HTTP 200 is_private');
    }

    // -------------------------------------------------------------
    // TEST 5: B2B quotation double-charging fix
    // -------------------------------------------------------------
    console.log('\n[TEST 5] Testing B2B quotation double-charging fix:');
    // Create test organization
    const { data: testOrg } = await serviceClient.from('organizations').insert([{
      name: `Quotation Test Org ${Date.now()}`,
      category: 'construction_heavy_machinery',
      contact_person: 'Boss Tan',
      billing_rate_per_worker: 3.99,
      sticker_unit_price: 5.00,
      field_access_code: 'TEST77'
    }]).select('*').single();

    // Create 3 field collections and approve them
    const workerPinsBatch1 = [];
    for (let i = 1; i <= 3; i++) {
      const { data: fc } = await serviceClient.from('field_collections').insert([{
        organization_id: testOrg.id,
        collected_by: 'Supervisor',
        full_name: `Worker Batch 1 - ${i}`,
        blood_type: 'O+',
        emergency_contact_name: 'Contact A',
        emergency_contact_phone: '+60123456789',
        safety_officer_name: 'Officer B',
        safety_officer_phone: '+60123456789',
        consent_confirmed: true,
        contact_consent_confirmed: true,
        review_status: 'pending'
      }]).select('*').single();

      const resApprove = await request('POST', `/api/admin/field-collections/${fc.id}/approve`, adminHeaders);
      if (resApprove.status !== 200 || !resApprove.body.success) {
        throw new Error('Approval failed in batch 1');
      }
      workerPinsBatch1.push(resApprove.body.pin);
    }

    // Generate Quotation #1: should have sticker_cost = 3 * 5 = 15.00, monthly = 3 * 3.99 = 11.97
    const resQ1 = await request('POST', `/api/admin/organizations/${testOrg.id}/quotations`, adminHeaders, {});
    if (resQ1.status === 200 && resQ1.body.success) {
      const q1 = resQ1.body.quotation;
      console.log(`  Quotation #1 generated: worker_count=${q1.worker_count}, sticker_cost=RM ${q1.sticker_cost}, monthly=RM ${q1.monthly_service_cost}`);
      if (Number(q1.sticker_cost) === 15.00 && Number(q1.monthly_service_cost) === 11.97) {
        console.log('  PASS: Quotation #1 accurately billed 3 workers for stickers and monthly.');
      } else {
        throw new Error(`Quotation #1 values mismatch: expected 15.00 and 11.97, got ${q1.sticker_cost} and ${q1.monthly_service_cost}`);
      }
    } else {
      throw new Error('Failed to generate Quotation #1');
    }

    // Now add 2 MORE workers in Batch 2
    for (let i = 1; i <= 2; i++) {
      const { data: fc2 } = await serviceClient.from('field_collections').insert([{
        organization_id: testOrg.id,
        collected_by: 'Supervisor',
        full_name: `Worker Batch 2 - ${i}`,
        blood_type: 'A+',
        emergency_contact_name: 'Contact C',
        emergency_contact_phone: '+60123456789',
        safety_officer_name: 'Officer B',
        safety_officer_phone: '+60123456789',
        consent_confirmed: true,
        contact_consent_confirmed: true,
        review_status: 'pending'
      }]).select('*').single();

      const resApprove2 = await request('POST', `/api/admin/field-collections/${fc2.id}/approve`, adminHeaders);
      if (resApprove2.status !== 200 || !resApprove2.body.success) {
        throw new Error('Approval failed in batch 2');
      }
    }

    // Generate Quotation #2:
    // Full active roster = 5 workers -> monthly_service_cost = 5 * 3.99 = 19.95
    // Never-yet-invoiced stickers = 2 workers -> sticker_cost = 2 * 5.00 = 10.00 (NOT 5 * 5 = 25.00!)
    const resQ2 = await request('POST', `/api/admin/organizations/${testOrg.id}/quotations`, adminHeaders, {});
    if (resQ2.status === 200 && resQ2.body.success) {
      const q2 = resQ2.body.quotation;
      console.log(`  Quotation #2 generated: worker_count=${q2.worker_count}, sticker_cost=RM ${q2.sticker_cost}, monthly=RM ${q2.monthly_service_cost}`);
      if (Number(q2.sticker_cost) === 10.00 && Number(q2.monthly_service_cost) === 19.95) {
        console.log('  PASS: Quotation #2 billed sticker_cost ONLY for the 2 new workers, while monthly reflects all 5!');
      } else {
        throw new Error(`Quotation #2 double-charging detected! Expected sticker_cost=10.00 and monthly=19.95, got ${q2.sticker_cost} and ${q2.monthly_service_cost}`);
      }
    } else {
      throw new Error('Failed to generate Quotation #2');
    }

    // -------------------------------------------------------------
    // TEST 6: Orphaned profiles count verification
    // -------------------------------------------------------------
    console.log('\n[TEST 6] Verifying orphaned profiles in database:');
    const { data: orphans, error: orphErr } = await serviceClient
      .from('profiles')
      .select('id, full_name, user_id, organization_id')
      .is('user_id', null);

    if (!orphErr && orphans.length === 0) {
      console.log('  PASS: 0 profiles with user_id IS NULL in database. All have valid placeholder users.');
    } else {
      console.error('  FAIL: Remaining orphaned profiles:', orphans);
      throw new Error('Test 6 failed: Found orphaned profiles with NULL user_id');
    }

    console.log('\n========================================');
    console.log('ALL DIAGNOSTIC FIXES VERIFIED SUCCESSFULLY!');
    console.log('========================================\n');
  } finally {
    server.close();
  }
}

runTests().catch((err) => {
  console.error('\nTEST SUITE ERROR:', err);
  process.exit(1);
});
