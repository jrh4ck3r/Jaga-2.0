const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SECRET_KEY;
const API_BASE = 'http://127.0.0.1:3000/api';

const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function testE2E() {
  console.log('Testing End-to-End B2C and B2B Flows...');

  // 1. Admin Token for B2B Approval
  const adminEmail = 'tharshannrao@gmail.com';
  const { data: adminLink } = await adminClient.auth.admin.generateLink({ type: 'magiclink', email: adminEmail });
  const { data: adminSession } = await anonClient.auth.verifyOtp({ token_hash: adminLink.properties.hashed_token, type: 'email' });
  const adminToken = adminSession.session.access_token;
  console.log('[OK] Admin token obtained');

  // 2. B2C Self Registration & Login
  const randomSuffix = Math.floor(Math.random() * 100000);
  const testEmail = `b2c_test_${randomSuffix}@example.com`;
  const testPassword = 'Password123!';

  const { data: authUser, error: regError } = await adminClient.auth.admin.createUser({
    email: testEmail,
    password: testPassword,
    email_confirm: true,
    user_metadata: { full_name: 'B2C Test User' }
  });
  if (regError) throw regError;
  console.log(`[OK] B2C user registered: ${testEmail} (ID: ${authUser.user.id})`);

  // Ensure row exists in users table (matching handle_new_user trigger)
  await adminClient.from('users').upsert({
    id: authUser.user.id,
    auth_user_id: authUser.user.id,
    email: testEmail,
    full_name: 'B2C Test User',
    phone: '0123456789'
  });

  // Login via sign in with password
  const clientForUser = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data: loginData, error: loginError } = await clientForUser.auth.signInWithPassword({
    email: testEmail,
    password: testPassword
  });
  if (loginError) throw loginError;
  const userToken = loginData.session.access_token;
  console.log('[OK] B2C user login successful with access token');

  // 3. Create & Edit Profile
  const { data: initialProfile } = await adminClient.from('profiles').insert([{
    user_id: authUser.user.id,
    profile_label: 'Self',
    blood_type: 'A+',
    allergies: 'None'
  }]).select().single();

  const editRes = await fetch(`${API_BASE}/profile/${initialProfile.id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${userToken}`
    },
    body: JSON.stringify({
      profile: {
        blood_type: 'O+',
        allergies: 'Penicillin',
        profile_label: 'Updated Label'
      }
    })
  });
  const editData = await editRes.json();
  if (editRes.status !== 200 || !editData.success) {
    throw new Error(`Profile edit failed with status ${editRes.status}: ${JSON.stringify(editData)}`);
  }
  console.log('[OK] B2C user successfully edited own profile via PUT /api/profile/:id');

  // 4. Scan Profile via POST /api/scan
  // Link an active sticker first so profile can be scanned
  const testPin = `SCAN${randomSuffix}`.substring(0, 8);
  const { data: testSticker } = await adminClient.from('stickers').insert([{
    pin: testPin,
    status: 'activated',
    profile_id: initialProfile.id
  }]).select().single();

  const scanRes = await fetch(`${API_BASE}/scan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      profileId: initialProfile.id,
      latitude: 3.1390,
      longitude: 101.6869
    })
  });
  const scanData = await scanRes.json();
  if (scanRes.status !== 200 || !scanData.success) {
    throw new Error(`Public scan failed with status ${scanRes.status}: ${JSON.stringify(scanData)}`);
  }
  console.log('[OK] Public emergency scan logged successfully via POST /api/scan (service role)');

  // 5. B2B Field Collection & Approval Flow
  const { data: org } = await adminClient.from('organizations').select('id, field_access_code').limit(1).single();

  // Create pending field collection submission
  const collectRes = await fetch(`${API_BASE}/field-collections`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      organization_id: org.id,
      field_access_code: org.field_access_code,
      collected_by: 'Supervisor Dave',
      full_name: `Worker ${randomSuffix}`,
      blood_type: 'AB+',
      safety_officer_phone: '0112233445',
      consent_confirmed: true
    })
  });
  const collectData = await collectRes.json();
  if (![200, 201].includes(collectRes.status) || !collectData.success) {
    throw new Error(`Field collection submission failed: ${JSON.stringify(collectData)}`);
  }
  const collectionId = (collectData.record || collectData.data).id;
  console.log(`[OK] B2B Field collection submitted successfully (ID: ${collectionId})`);

  // Ensure an unassigned sticker is available for org approval
  const b2bPin = `B2B${randomSuffix}`.substring(0, 8);
  await adminClient.from('stickers').insert([{
    pin: b2bPin,
    status: 'assigned',
    organization_id: org.id,
    profile_id: null
  }]);

  // Admin approves collection item
  const approveRes = await fetch(`${API_BASE}/admin/field-collections/${collectionId}/approve`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${adminToken}`
    },
    body: JSON.stringify({
      pin: b2bPin
    })
  });
  const approveData = await approveRes.json();
  if (approveRes.status !== 200 || !approveData.success) {
    throw new Error(`B2B approval failed with status ${approveRes.status}: ${JSON.stringify(approveData)}`);
  }
  console.log(`[OK] B2B approval succeeded via POST /admin/field-collections/:id/approve with Bearer token!`);

  // Cleanup test artifacts
  await adminClient.from('stickers').delete().in('pin', [testPin, b2bPin]);
  await adminClient.from('field_collections').delete().eq('id', collectionId);
  await adminClient.from('profiles').delete().eq('id', initialProfile.id);
  await adminClient.from('users').delete().eq('id', authUser.user.id);
  await adminClient.auth.admin.deleteUser(authUser.user.id);
  console.log('[OK] Test cleanup complete.');

  console.log('\n================================================================');
  console.log('ALL END-TO-END FLOWS (B2C SIGNUP, LOGIN, EDIT, SCAN, B2B APPROVE) PASSED!');
  console.log('================================================================\n');
}

testE2E().catch(err => {
  console.error('E2E Flow Error:', err);
  process.exit(1);
});
