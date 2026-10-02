const cp = require('child_process');
const http = require('http');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SECRET_KEY;
const PORT = 3001;
const API_BASE = `http://127.0.0.1:${PORT}/api`;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_KEY) {
  console.error('Missing Supabase environment variables');
  process.exit(1);
}

const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

function waitForServer(port = PORT, timeoutMs = 20000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    function check() {
      const req = http.get(`http://127.0.0.1:${port}/api/config`, (res) => {
        if (res.statusCode === 200) {
          resolve();
        } else {
          setTimeout(check, 300);
        }
      });
      req.on('error', () => {
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Server did not start within ${timeoutMs}ms`));
        } else {
          setTimeout(check, 300);
        }
      });
      req.end();
    }
    check();
  });
}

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

let passed = 0;
let total = 0;

function assert(condition, message) {
  total++;
  if (condition) {
    passed++;
    console.log(`  [PASS] ${message}`);
  } else {
    console.error(`  [FAIL] ${message}`);
  }
}

async function runTests() {
  console.log('[Runner] Spawning server on port ' + PORT + '...');
  const server = cp.spawn('node', ['dist/server.cjs'], {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'inherit', 'inherit']
  });

  try {
    await waitForServer(PORT, 20000);
    console.log('[Runner] Server online on port ' + PORT + '.\n');

    console.log('Acquiring Admin token (tharshannrao@gmail.com)...');
    const adminToken = await getAccessTokenForEmail('tharshannrao@gmail.com');

    // Get admin user record
    const { data: adminRecord, error: adminErr } = await adminClient
      .from('users')
      .select('id, email, is_admin')
      .eq('email', 'tharshannrao@gmail.com')
      .single();
    if (adminErr || !adminRecord) throw new Error('Could not find admin user record');

    console.log(`Admin user ID: ${adminRecord.id}`);

    // TEST 1: Guard against admin self-deletion
    console.log('\n--- TEST 1: Admin self-deletion guard ---');
    const selfDelRes = await fetch(`${API_BASE}/admin/users/${adminRecord.id}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ permanent: false })
    });
    const selfDelData = await selfDelRes.json();
    assert(selfDelRes.status === 400, 'Self-deletion returns HTTP 400 Bad Request');
    assert(selfDelData.error.includes('Admins cannot delete their own account'), 'Self-deletion error message prevents action');

    // SETUP: Create a temporary test user with profile, sticker, and subscription
    console.log('\n--- SETUP: Creating test dummy user ---');
    const crypto = require('crypto');
    const testUserId = crypto.randomUUID();
    const testProfileId = crypto.randomUUID();
    const testEmail = `test_delete_${Date.now()}@example.com`;
    const { data: createdUser, error: userErr } = await adminClient
      .from('users')
      .insert([{
        id: testUserId,
        email: testEmail,
        full_name: 'Test Deletion User',
        phone: '+601199998888',
        is_admin: false
      }])
      .select()
      .single();
    if (userErr || !createdUser) throw new Error(`Failed to create test user: ${userErr?.message}`);

    const { data: createdProfile, error: profErr } = await adminClient
      .from('profiles')
      .insert([{
        id: testProfileId,
        user_id: createdUser.id,
        blood_type: 'O+',
        full_name: 'Test Deletion User'
      }])
      .select()
      .single();
    if (profErr || !createdProfile) throw new Error(`Failed to create test profile: ${profErr?.message}`);

    const testPin = `JGA-${Math.floor(1000 + Math.random() * 9000)}`;
    const { data: createdSticker, error: stErr } = await adminClient
      .from('stickers')
      .insert([{
        pin: testPin,
        profile_id: createdProfile.id,
        status: 'activated'
      }])
      .select()
      .single();
    if (stErr || !createdSticker) throw new Error(`Failed to create test sticker: ${stErr?.message}`);

    const { data: createdSub, error: subErr } = await adminClient
      .from('subscriptions')
      .insert([{
        user_id: createdUser.id,
        status: 'active'
      }])
      .select()
      .single();
    if (subErr || !createdSub) throw new Error(`Failed to create test subscription: ${subErr?.message}`);

    console.log(`Created test user ${createdUser.id} with sticker ${testPin}`);

    // TEST 2: Admin Soft-Deletes User
    console.log('\n--- TEST 2: Admin Soft-Deletes User ---');
    const softDelRes = await fetch(`${API_BASE}/admin/users/${createdUser.id}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ permanent: false, reason: 'Testing soft-delete capability' })
    });
    const softDelData = await softDelRes.json();
    assert(softDelRes.ok, 'Soft-delete API returned 200 OK');
    assert(softDelData.success === true, 'Soft-delete response indicates success');
    assert(softDelData.permanent === false, 'Soft-delete indicates permanent: false');

    // Verify DB state after soft-delete
    const { data: checkProf1 } = await adminClient.from('profiles').select('deleted_at').eq('id', createdProfile.id).single();
    assert(checkProf1 && checkProf1.deleted_at !== null, 'Profile deleted_at timestamp was set');

    const { data: checkSticker1 } = await adminClient.from('stickers').select('status').eq('id', createdSticker.id).single();
    assert(checkSticker1 && checkSticker1.status === 'disabled', 'Sticker status was changed to disabled');

    const { data: checkSub1 } = await adminClient.from('subscriptions').select('status').eq('user_id', createdUser.id).single();
    assert(checkSub1 && checkSub1.status === 'cancelled', 'Subscription status was changed to cancelled');

    const { data: audit1 } = await adminClient
      .from('admin_audit_log')
      .select('*')
      .eq('target_user_id', createdUser.id)
      .eq('action', 'admin_delete_user_soft')
      .order('created_at', { ascending: false })
      .limit(1);
    assert(audit1 && audit1.length > 0, 'Audit log recorded admin_delete_user_soft action');

    // TEST 3: Admin Deletes Account Deletion (Restore Account)
    console.log('\n--- TEST 3: Admin "Deletes Account Deletion" (Restore Account) ---');
    const restoreRes = await fetch(`${API_BASE}/admin/users/${createdUser.id}/restore`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ reason: 'Reverting account deletion test' })
    });
    const restoreData = await restoreRes.json();
    assert(restoreRes.ok, 'Restore API returned 200 OK');
    assert(restoreData.success === true, 'Restore response indicates success');

    // Verify DB state after restore
    const { data: checkProf2 } = await adminClient.from('profiles').select('deleted_at').eq('id', createdProfile.id).single();
    assert(checkProf2 && checkProf2.deleted_at === null, 'Profile deleted_at timestamp was cleared back to null');

    const { data: checkSticker2 } = await adminClient.from('stickers').select('status').eq('id', createdSticker.id).single();
    assert(checkSticker2 && checkSticker2.status === 'activated', 'Sticker status was reactivated');

    const { data: checkSub2 } = await adminClient.from('subscriptions').select('status').eq('user_id', createdUser.id).single();
    assert(checkSub2 && checkSub2.status === 'active', 'Subscription status was set back to active');

    const { data: audit2 } = await adminClient
      .from('admin_audit_log')
      .select('*')
      .eq('target_user_id', createdUser.id)
      .eq('action', 'admin_restore_user_deletion')
      .order('created_at', { ascending: false })
      .limit(1);
    assert(audit2 && audit2.length > 0, 'Audit log recorded admin_restore_user_deletion action');

    // TEST 4: Admin Permanent Purge
    console.log('\n--- TEST 4: Admin Permanently Purges User Account ---');
    const permDelRes = await fetch(`${API_BASE}/admin/users/${createdUser.id}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ permanent: true, reason: 'Testing permanent purge' })
    });
    const permDelData = await permDelRes.json();
    assert(permDelRes.ok, 'Permanent purge API returned 200 OK');
    assert(permDelData.success === true, 'Permanent purge response indicates success');
    assert(permDelData.permanent === true, 'Permanent purge indicates permanent: true');

    // Verify user is gone from public.users
    const { data: checkUser3 } = await adminClient.from('users').select('id').eq('id', createdUser.id).maybeSingle();
    assert(!checkUser3, 'User record deleted from public.users');

    // Verify profiles were cascade deleted
    const { data: checkProf3 } = await adminClient.from('profiles').select('id').eq('id', createdProfile.id).maybeSingle();
    assert(!checkProf3, 'User profile cascade deleted from public.profiles');

    const { data: audit3 } = await adminClient
      .from('admin_audit_log')
      .select('*')
      .eq('target_user_id', createdUser.id)
      .eq('action', 'admin_delete_user_permanent')
      .order('created_at', { ascending: false })
      .limit(1);
    assert(audit3 && audit3.length > 0, 'Audit log recorded admin_delete_user_permanent action');

    console.log(`\n================================================================`);
    console.log(`RESULT: ${passed}/${total} TESTS PASSED`);
    console.log(`================================================================`);

    if (passed !== total) {
      process.exit(1);
    }
  } finally {
    server.kill();
  }
}

runTests().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
