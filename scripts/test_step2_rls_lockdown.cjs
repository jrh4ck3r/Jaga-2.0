// scripts/test_step2_rls_lockdown.cjs
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://zcaanqfmmhdfulcbnbel.supabase.co';
const ANON_KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

if (!ANON_KEY) {
  console.error('Missing VITE_SUPABASE_PUBLISHABLE_KEY / VITE_SUPABASE_ANON_KEY');
  process.exit(1);
}

// Client created strictly with anon/publishable key and no session
const anonClient = createClient(SUPABASE_URL, ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

async function runRlsTests() {
  console.log('=== STEP 2: TESTING ANON KEY RLS LOCKDOWN ===\n');
  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`[PASS] ${message}`);
      passed++;
    } else {
      console.error(`[FAIL] ${message}`);
      failed++;
    }
  }

  // 1. SELECT from profiles
  const { data: profiles, error: profErr } = await anonClient.from('profiles').select('*');
  console.log('Profiles query result:', { count: profiles?.length, error: profErr?.message });
  assert(!profErr && profiles && profiles.length === 0, 'Anon select profiles returns 0 rows (locked down)');

  // 2. SELECT from users
  const { data: users, error: userErr } = await anonClient.from('users').select('*');
  console.log('Users query result:', { count: users?.length, error: userErr?.message });
  assert(!userErr && users && users.length === 0, 'Anon select users returns 0 rows (locked down)');

  // 3. SELECT from emergency_contacts
  const { data: contacts, error: contactErr } = await anonClient.from('emergency_contacts').select('*');
  console.log('Contacts query result:', { count: contacts?.length, error: contactErr?.message });
  assert(!contactErr && contacts && contacts.length === 0, 'Anon select emergency_contacts returns 0 rows (locked down)');

  // 4. SELECT from stickers
  const { data: stickers, error: stickerErr } = await anonClient.from('stickers').select('*');
  console.log('Stickers query result:', { count: stickers?.length, error: stickerErr?.message });
  assert(!stickerErr && stickers && stickers.length === 0, 'Anon select stickers returns 0 rows (locked down)');

  // 5. SELECT from scans
  const { data: scans, error: scanErr } = await anonClient.from('scans').select('*');
  console.log('Scans query result:', { count: scans?.length, error: scanErr?.message });
  assert(!scanErr && scans && scans.length === 0, 'Anon select scans returns 0 rows (locked down)');

  // 6. Direct INSERT into scans using anon key must be REJECTED by RLS
  const { data: insertData, error: insertErr } = await anonClient.from('scans').insert([{
    profile_id: '00000000-0000-0000-0000-000000000001',
    ip_address: '127.0.0.1',
    user_agent: 'AnonTestAgent'
  }]);
  console.log('Scan insert attempt result:', { error: insertErr?.message });
  assert(!!insertErr, `Anon direct insert into scans is rejected by RLS: ${insertErr?.message}`);

  console.log(`\n=== STEP 2 RLS TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===`);
  process.exit(failed > 0 ? 1 : 0);
}

runRlsTests();
