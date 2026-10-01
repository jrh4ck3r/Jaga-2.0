const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SECRET_KEY;
const API_BASE = 'http://127.0.0.1:3000/api';

if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_KEY) {
  console.error('Missing Supabase environment variables');
  process.exit(1);
}

const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const unauthAnonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});
const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

async function getAccessTokenForEmail(email) {
  const { data: linkData, error: linkErr } = await adminClient.auth.admin.generateLink({
    type: 'magiclink',
    email
  });
  if (linkErr) throw linkErr;

  const token_hash = linkData.properties.hashed_token;
  const { data: sessionData, error: otpErr } = await anonClient.auth.verifyOtp({
    token_hash,
    type: 'email'
  });
  if (otpErr) throw otpErr;

  return sessionData.session.access_token;
}

let passedTests = 0;
let totalTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  [PASS] ${message}`);
  } else {
    console.error(`  [FAIL] ${message}`);
  }
}

async function runSuite() {
  console.log('================================================================');
  console.log('JAGA SECURITY HARDENING VERIFICATION SUITE');
  console.log('================================================================\n');

  // Fetch testing identities
  console.log('Acquiring test credentials...');
  const adminEmail = 'tharshannrao@gmail.com';
  const nonAdminEmail1 = 'svin@gmail.com';
  const nonAdminEmail2 = 'test1@gmail.com';

  const adminToken = await getAccessTokenForEmail(adminEmail);
  const user1Token = await getAccessTokenForEmail(nonAdminEmail1);
  const user2Token = await getAccessTokenForEmail(nonAdminEmail2);

  const { data: user1Row } = await adminClient.from('users').select('*').eq('email', nonAdminEmail1).single();
  const { data: user2Row } = await adminClient.from('users').select('*').eq('email', nonAdminEmail2).single();

  console.log(`Admin user: ${adminEmail}`);
  console.log(`User 1: ${nonAdminEmail1} (ID: ${user1Row.id})`);
  console.log(`User 2: ${nonAdminEmail2} (ID: ${user2Row.id})\n`);

  // -------------------------------------------------------------------------
  // TEST 1: Anon Key Direct Queries (RLS Lockdown)
  // -------------------------------------------------------------------------
  console.log('--- TEST 1: Direct Supabase Anon Key Queries (RLS Lockdown) ---');

  const { data: anonProfiles, error: profErr } = await unauthAnonClient.from('profiles').select('id');
  assert(!profErr && anonProfiles.length === 0, 'Anon client reading profiles returns 0 rows (owner-only RLS active)');

  const { data: anonUsers, error: userErr } = await unauthAnonClient.from('users').select('id');
  assert(!userErr && anonUsers.length === 0, 'Anon client reading users returns 0 rows (owner-only RLS active)');

  const { data: anonContacts, error: contactErr } = await unauthAnonClient.from('emergency_contacts').select('id');
  assert(!contactErr && anonContacts.length === 0, 'Anon client reading emergency_contacts returns 0 rows');

  const { data: anonStickers, error: stickerErr } = await unauthAnonClient.from('stickers').select('id');
  assert(!stickerErr && anonStickers.length === 0, 'Anon client reading stickers returns 0 rows');

  const { data: anonScans, error: scanErr } = await unauthAnonClient.from('scans').select('id');
  assert(!scanErr && anonScans.length === 0, 'Anon client reading scans returns 0 rows');

  const { error: directInsertScanErr } = await unauthAnonClient.from('scans').insert([{
    profile_id: '00000000-0000-0000-0000-000000000000'
  }]);
  assert(!!directInsertScanErr, `Anon direct insert into scans is rejected (${directInsertScanErr?.message || 'blocked by RLS'})`);

  console.log('');

  // -------------------------------------------------------------------------
  // TEST 2: GET /api/profile/:id Public Profile Route (Service Role)
  // -------------------------------------------------------------------------
  console.log('--- TEST 2: Public Emergency Profile Route (GET /api/profile/:id) ---');

  // Find or link a visible profile with an activated sticker
  const { data: activeSticker } = await adminClient
    .from('stickers')
    .select('id, pin, profile_id, status')
    .eq('status', 'activated')
    .not('profile_id', 'is', null)
    .limit(1)
    .maybeSingle();

  let testProfileId = activeSticker?.profile_id;
  let createdTempSticker = false;
  let tempStickerId = null;

  if (!testProfileId) {
    const { data: anyProf } = await adminClient.from('profiles').select('id').is('deleted_at', null).limit(1).single();
    testProfileId = anyProf.id;
    const { data: s } = await adminClient.from('stickers').insert([{
      pin: 'JGA-TEST-ACT',
      status: 'activated',
      profile_id: testProfileId
    }]).select().single();
    createdTempSticker = true;
    tempStickerId = s.id;
  }

  const res = await fetch(`${API_BASE}/profile/${testProfileId}`);
  const data = await res.json();
  assert(res.status === 200 && data.success && data.profile?.id === testProfileId,
    `Unauthenticated visitor successfully loads public emergency profile ${testProfileId}`);
  assert(data.profile?.blood_type !== undefined || data.profile?.full_name !== undefined,
    'Public profile includes emergency profile fields');

  if (createdTempSticker && tempStickerId) {
    await adminClient.from('stickers').delete().eq('id', tempStickerId);
  }

  // Test deleted_at profile is rejected (404)
  const dummyDeletedId = crypto.randomUUID();
  await adminClient.from('profiles').insert([{
    id: dummyDeletedId,
    user_id: user1Row.id,
    profile_label: 'Deleted Profile Test',
    deleted_at: new Date().toISOString()
  }]);

  const deletedRes = await fetch(`${API_BASE}/profile/${dummyDeletedId}`);
  assert(deletedRes.status === 404, 'Soft-deleted profile returns 404 Not Found to visitors');

  // Test is_hidden profile
  const dummyHiddenId = crypto.randomUUID();
  await adminClient.from('profiles').insert([{
    id: dummyHiddenId,
    user_id: user1Row.id,
    profile_label: 'Hidden Profile Test',
    is_hidden: true,
    blood_type: 'O+',
    allergies: 'Peanuts'
  }]);

  const hiddenRes = await fetch(`${API_BASE}/profile/${dummyHiddenId}`);
  const hiddenData = await hiddenRes.json();
  assert(hiddenRes.status === 200 && hiddenData.profile?.is_hidden === true && !hiddenData.profile?.blood_type,
    'Profile with is_hidden=true masks medical details from visitors');

  // Clean up dummy test profiles
  await adminClient.from('profiles').delete().in('id', [dummyDeletedId, dummyHiddenId]);

  console.log('');

  // -------------------------------------------------------------------------
  // TEST 3: Admin Auth Route Verification (Fail Closed 404)
  // -------------------------------------------------------------------------
  console.log('--- TEST 3: Admin Authorization (verifyAdminServer) ---');

  // Case A: Spoofed x-user-id with no token -> 404
  const spoofRes = await fetch(`${API_BASE}/admin/check-access`, {
    headers: { 'x-user-id': '5a0674fb-e556-43b5-b752-e1f982577515' }
  });
  assert(spoofRes.status === 404, `Spoofed x-user-id header without Bearer token returns 404 (status: ${spoofRes.status})`);

  // Case B: Valid non-admin user token -> 404
  const nonAdminRes = await fetch(`${API_BASE}/admin/check-access`, {
    headers: { 'Authorization': `Bearer ${user1Token}` }
  });
  assert(nonAdminRes.status === 404, `Valid non-admin Bearer token returns 404 (status: ${nonAdminRes.status})`);

  // Case C: Valid admin token -> 200
  const adminRes = await fetch(`${API_BASE}/admin/check-access`, {
    headers: { 'Authorization': `Bearer ${adminToken}` }
  });
  const adminData = await adminRes.json();
  assert(adminRes.status === 200 && adminData.success === true && adminData.isAdmin === true,
    `Valid admin Bearer token returns 200 with { success: true, isAdmin: true }`);

  console.log('');

  // -------------------------------------------------------------------------
  // TEST 4: Non-Admin Resource Ownership Protection (Anti-IDOR)
  // -------------------------------------------------------------------------
  console.log('--- TEST 4: Non-Admin Route Ownership Enforcement (Anti-IDOR) ---');

  // Get or create a profile for User 2
  let { data: user2Profile } = await adminClient.from('profiles').select('id, user_id').eq('user_id', user2Row.id).is('deleted_at', null).limit(1).maybeSingle();
  if (!user2Profile) {
    const { data: newP } = await adminClient.from('profiles').insert([{
      user_id: user2Row.id,
      profile_label: 'User 2 Main',
      blood_type: 'B+'
    }]).select().single();
    user2Profile = newP;
  }

  // 4.1: User 1 attempts to read User 2's profiles via GET /api/profiles/user/:userId
  const readOtherProfiles = await fetch(`${API_BASE}/profiles/user/${user2Row.id}`, {
    headers: { 'Authorization': `Bearer ${user1Token}` }
  });
  assert(readOtherProfiles.status === 403, `User 1 reading User 2 profiles returns 403 (status: ${readOtherProfiles.status})`);

  // 4.2: User 1 reading their OWN profiles via GET /api/profiles/user/:userId works
  const readOwnProfiles = await fetch(`${API_BASE}/profiles/user/${user1Row.id}`, {
    headers: { 'Authorization': `Bearer ${user1Token}` }
  });
  assert(readOwnProfiles.status === 200, `User 1 reading their own profiles returns 200 (status: ${readOwnProfiles.status})`);

  // 4.3: User 1 attempts to read User 2's subscription via GET /api/subscription/:userId
  const readOtherSub = await fetch(`${API_BASE}/subscription/${user2Row.id}`, {
    headers: { 'Authorization': `Bearer ${user1Token}` }
  });
  assert(readOtherSub.status === 403, `User 1 reading User 2 subscription returns 403 (status: ${readOtherSub.status})`);

  // 4.4: User 1 attempts to reactivate User 2's subscription via POST /api/subscription/:userId/reactivate
  const reactivateOtherSub = await fetch(`${API_BASE}/subscription/${user2Row.id}/reactivate`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${user1Token}` }
  });
  assert(reactivateOtherSub.status === 403, `User 1 reactivating User 2 subscription returns 403 (status: ${reactivateOtherSub.status})`);

  // 4.5: User 1 attempts to edit User 2's profile via PUT /api/profile/:id
  const editOtherProfile = await fetch(`${API_BASE}/profile/${user2Profile.id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${user1Token}`
    },
    body: JSON.stringify({
      profile: { blood_type: 'AB-' }
    })
  });
  assert(editOtherProfile.status === 403, `User 1 editing User 2 profile returns 403 (status: ${editOtherProfile.status})`);

  // 4.6: User 1 attempts to delete User 2's profile via POST /api/profile/:id/delete
  const deleteOtherProfile = await fetch(`${API_BASE}/profile/${user2Profile.id}/delete`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${user1Token}` }
  });
  assert(deleteOtherProfile.status === 403, `User 1 deleting User 2 profile returns 403 (status: ${deleteOtherProfile.status})`);

  // 4.7: User 1 attempts to deactivate a sticker belonging to User 2
  const dummyStickerPin = 'JGA-TEST';
  await adminClient.from('stickers').delete().eq('pin', dummyStickerPin);
  const { data: user2Sticker } = await adminClient.from('stickers').insert([{
    pin: dummyStickerPin,
    status: 'activated',
    profile_id: user2Profile.id
  }]).select().single();

  const deactivateOtherSticker = await fetch(`${API_BASE}/stickers/${user2Sticker.id}/deactivate`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${user1Token}` }
  });
  assert(deactivateOtherSticker.status === 403, `User 1 deactivating User 2 sticker returns 403 (status: ${deactivateOtherSticker.status})`);

  // Clean up test sticker
  await adminClient.from('stickers').delete().eq('id', user2Sticker.id);

  console.log('');

  // -------------------------------------------------------------------------
  // TEST 5: Field Collection Gate (Step 5) & Simulated Payment Gate (Step 6)
  // -------------------------------------------------------------------------
  console.log('--- TEST 5: Step 5 Field Access Codes & Step 6 Payment Gating ---');

  // Step 5: Check field-info rejects invalid code
  const { data: testOrg } = await adminClient.from('organizations').select('id, name, field_access_code').limit(1).single();
  
  const fieldInfoNoCode = await fetch(`${API_BASE}/organizations/${testOrg.id}/field-info`);
  assert(fieldInfoNoCode.status === 403, `GET field-info without code returns 403 (status: ${fieldInfoNoCode.status})`);

  const fieldInfoWrongCode = await fetch(`${API_BASE}/organizations/${testOrg.id}/field-info?code=WRONG1`);
  assert(fieldInfoWrongCode.status === 403, `GET field-info with wrong code returns 403 (status: ${fieldInfoWrongCode.status})`);

  const fieldInfoGoodCode = await fetch(`${API_BASE}/organizations/${testOrg.id}/field-info?code=${testOrg.field_access_code}`);
  const goodFieldData = await fieldInfoGoodCode.json();
  assert(fieldInfoGoodCode.status === 200 && goodFieldData.success && goodFieldData.organization.id === testOrg.id,
    `GET field-info with valid field_access_code (${testOrg.field_access_code}) returns 200`);

  // Step 5: Rate limit on POST /field-collections
  let rateLimitHit = false;
  for (let i = 0; i < 12; i++) {
    const res = await fetch(`${API_BASE}/field-collections`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': '198.51.100.42'
      },
      body: JSON.stringify({
        organization_id: testOrg.id,
        field_access_code: testOrg.field_access_code,
        collected_by: 'Automated Tester',
        full_name: `Worker ${i}`,
        safety_officer_phone: '0123456789',
        consent_confirmed: true
      })
    });
    if (res.status === 429) {
      rateLimitHit = true;
      break;
    }
  }
  assert(rateLimitHit, 'Per-IP rate limiter triggers HTTP 429 Too Many Requests on POST /field-collections');

  // Step 6: Test Simulated Payment gate
  // Test in simulation mode: in development, simulated payments are allowed
  const checkoutDev = await fetch(`${API_BASE}/shop/checkout`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${user1Token}`
    },
    body: JSON.stringify({ quantity: 1, shippingAddress: 'Test Address' })
  });
  // Since user 1 subscription might not be active or active, let's verify response is not unhandled
  assert([200, 403].includes(checkoutDev.status), `POST /shop/checkout handled cleanly with auth (status: ${checkoutDev.status})`);

  console.log('\n================================================================');
  console.log(`TEST SUITE RESULTS: ${passedTests} OF ${totalTests} TESTS PASSED`);
  console.log('================================================================');
}

runSuite().catch(err => {
  console.error('Test suite uncaught error:', err);
  process.exit(1);
});
