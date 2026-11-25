const { execSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const pgBin = 'C:\\Program Files\\PostgreSQL\\18\\bin';
const testDir = path.resolve('tmp/isolated_pg_baseline_suite');
const testPort = 54332;
const dbName = 'jaga_test';

let passedChecks = 0;
let totalChecks = 0;

function assert(condition, message) {
  totalChecks++;
  if (!condition) {
    console.error(`  FAIL [${totalChecks}]: ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
  passedChecks++;
  console.log(`  PASS [${totalChecks}]: ${message}`);
}

function clean() {
  if (fs.existsSync(testDir)) {
    try {
      execSync(`"${path.join(pgBin, 'pg_ctl.exe')}" stop -D "${testDir}" -m immediate`, { stdio: 'ignore' });
    } catch {}
    try {
      fs.rmSync(testDir, { recursive: true, force: true });
    } catch {}
  }
}

function query(sql, customDb = dbName) {
  const res = spawnSync(path.join(pgBin, 'psql.exe'), [
    '-U', 'postgres',
    '-h', '127.0.0.1',
    '-p', testPort.toString(),
    '-d', customDb,
    '-v', 'ON_ERROR_STOP=1',
    '-t', '-A',
    '-c', sql
  ], { encoding: 'utf8' });
  if (res.status !== 0) {
    throw new Error(`psql query error: ${res.stderr || res.stdout}`);
  }
  return res.stdout.trim();
}

function queryFirst(sql, customDb = dbName) {
  const raw = query(sql, customDb);
  return raw.split(/\r?\n/)[0].trim();
}

function queryJson(sql, customDb = dbName) {
  const cleanSql = sql.trim().replace(/;+$/, '');
  const wrapped = `SELECT json_agg(t) FROM (${cleanSql}) t;`;
  const res = query(wrapped, customDb);
  if (!res || res === '') return [];
  return JSON.parse(res);
}

function queryAsRole(role, sql, uid = null) {
  let setup = `SET ROLE ${role}; SET request.jwt.claim.role = '${role}';`;
  if (uid) {
    setup += ` SET request.jwt.claim.sub = '${uid}'; SET "request.jwt.claims" = '{"sub":"${uid}","role":"${role}"}';`;
  } else {
    setup += ` RESET request.jwt.claim.sub;`;
  }
  const fullSql = `${setup} ${sql} RESET ROLE; RESET request.jwt.claim.role; RESET request.jwt.claim.sub;`;
  const res = spawnSync(path.join(pgBin, 'psql.exe'), [
    '-U', 'postgres',
    '-h', '127.0.0.1',
    '-p', testPort.toString(),
    '-d', dbName,
    '-v', 'ON_ERROR_STOP=1',
    '-t', '-A',
    '-c', fullSql
  ], { encoding: 'utf8' });
  const lines = (res.stdout || '').split(/\r?\n/).map(s => s.trim()).filter(s => s && s !== 'SET' && s !== 'RESET');
  return {
    status: res.status,
    stdout: lines.join('\n'),
    firstRow: lines[0] || '',
    stderr: (res.stderr || '').trim()
  };
}

async function runSuite() {
  console.log('===============================================================');
  console.log('JAGA 2.0 PHASE 3 — SECURITY-FIRST DATABASE COMPREHENSIVE SUITE');
  console.log('Target: migrations/20261110_security_first_baseline.sql');
  console.log('PostgreSQL: isolated cluster (v18.4) port ' + testPort);
  console.log('===============================================================\n');

  clean();

  try {
    console.log('[Setup 1/3] Initializing isolated database cluster...');
    execSync(`"${path.join(pgBin, 'initdb.exe')}" -D "${testDir}" -U postgres -A trust --locale=C`, { stdio: 'ignore' });

    console.log(`[Setup 2/3] Starting PostgreSQL on port ${testPort}...`);
    execSync(`"${path.join(pgBin, 'pg_ctl.exe')}" start -D "${testDir}" -l "${path.join(testDir, 'pg.log')}" -o "-p ${testPort} -h 127.0.0.1" -w`, { stdio: 'ignore' });

    console.log(`[Setup 3/3] Creating test database ${dbName}...`);
    query(`CREATE DATABASE ${dbName};`, 'postgres');

    console.log('\n--- 1. SUPABASE MANAGED PREREQUISITES FAIL-SAFE TEST ---');
    const migrationPath = path.resolve('migrations/20261110_security_first_baseline.sql');
    const authFixturePath = path.resolve('scripts/fixtures/pg_test_auth_mock.sql');

    // Negative check: Baseline migration must FAIL if Supabase platform objects are not present
    const prereqFailRes = spawnSync(path.join(pgBin, 'psql.exe'), [
      '-U', 'postgres',
      '-h', '127.0.0.1',
      '-p', testPort.toString(),
      '-d', dbName,
      '-v', 'ON_ERROR_STOP=1',
      '-f', migrationPath
    ], { encoding: 'utf8' });

    assert(prereqFailRes.status !== 0, 'Baseline migration fails when applied without Supabase platform prerequisites');
    assert((prereqFailRes.stderr || '').includes('PREREQUISITE_FAILED'), 'Baseline migration raises PREREQUISITE_FAILED (0A000)');

    // Apply mock Supabase auth fixture
    console.log('[Setup Fixture] Applying mock Supabase Auth schema & platform roles...');
    const fixtureRes = spawnSync(path.join(pgBin, 'psql.exe'), [
      '-U', 'postgres',
      '-h', '127.0.0.1',
      '-p', testPort.toString(),
      '-d', dbName,
      '-v', 'ON_ERROR_STOP=1',
      '-f', authFixturePath
    ], { encoding: 'utf8' });
    assert(fixtureRes.status === 0, 'Supabase Auth mock fixture applied successfully');

    console.log('\n--- 2. EXECUTING BASELINE MIGRATION ---');
    const startMs = Date.now();
    const runRes = spawnSync(path.join(pgBin, 'psql.exe'), [
      '-U', 'postgres',
      '-h', '127.0.0.1',
      '-p', testPort.toString(),
      '-d', dbName,
      '-v', 'ON_ERROR_STOP=1',
      '-f', migrationPath
    ], { encoding: 'utf8' });

    if (runRes.status !== 0) {
      console.error('Migration failed:\n', runRes.stderr || runRes.stdout);
    }
    assert(runRes.status === 0, `Baseline migration applied without errors in ${Date.now() - startMs}ms`);

    console.log('\n--- 2. SCHEMA INVENTORY VERIFICATION ---');
    // Verify public tables
    const expectedPublicTables = [
      'users',
      'user_consents',
      'organizations',
      'profiles',
      'emergency_contacts',
      'orders',
      'stickers',
      'retired_sticker_identifiers',
      'scans',
      'subscriptions',
      'field_collections',
      'quotations',
      'sticker_lookup_audit',
      'admin_audit_log',
      'chip_payments',
      'chip_webhook_events',
      'corporate_document_settings',
      'corporate_document_snapshots',
      'corporate_documents',
      'corporate_document_events',
      'corporate_document_versions',
      'corporate_document_payments',
      'corporate_document_receipts',
      'corporate_document_receipt_replacements',
      'corporate_document_signatories',
      'corporate_document_signature_assets'
    ];

    const actualPublicTables = query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      ORDER BY table_name;
    `).split(/\r?\n/).map(s => s.trim()).filter(Boolean);

    for (const tbl of expectedPublicTables) {
      assert(actualPublicTables.includes(tbl), `Public table '${tbl}' exists`);
    }

    // Verify private schema tables
    const privateTables = query(`
      SELECT table_schema || '.' || table_name 
      FROM information_schema.tables 
      WHERE table_schema IN ('jaga_master_private', 'jaga_backend_private')
      ORDER BY table_schema, table_name;
    `).split(/\r?\n/).map(s => s.trim()).filter(Boolean);

    assert(privateTables.includes('jaga_master_private.founder_identity'), 'Private table jaga_master_private.founder_identity exists');
    assert(privateTables.includes('jaga_master_private.security_windows'), 'Private table jaga_master_private.security_windows exists');
    assert(privateTables.includes('jaga_backend_private.scan_signing_keys'), 'Private table jaga_backend_private.scan_signing_keys exists');

    // Verify compatibility view
    const viewExists = query(`
      SELECT table_name 
      FROM information_schema.views 
      WHERE table_schema = 'public' AND table_name = 'qr_stickers';
    `).trim();
    assert(viewExists === 'qr_stickers', "Compatibility view 'public.qr_stickers' exists");

    const viewOptions = queryFirst(`
      SELECT c.reloptions::text
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = 'qr_stickers';
    `);
    assert(viewOptions.includes('security_invoker=true'), "Compatibility view 'public.qr_stickers' has security_invoker = true");

    console.log('\n--- 3. ROW LEVEL SECURITY (RLS) INVENTORY ---');
    const rlsCheck = queryJson(`
      SELECT 
        c.relname AS table_name,
        c.relrowsecurity AS rls_enabled
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r'
      ORDER BY c.relname;
    `);

    for (const row of rlsCheck) {
      assert(row.rls_enabled === true, `RLS enabled on table '${row.table_name}'`);
    }

    console.log('\n--- 4. PERMISSIONS & SCHEMA PRIVILEGES ---');
    // Ensure anon and authenticated have NO privileges on private schemas
    const privPerms = query(`
      SELECT count(*) 
      FROM information_schema.role_usage_grants 
      WHERE grantee IN ('anon', 'authenticated') 
        AND object_schema IN ('jaga_master_private', 'jaga_backend_private');
    `);
    assert(parseInt(privPerms, 10) === 0, 'No USAGE on private schemas for anon or authenticated');

    // Ensure retired_sticker_identifiers has NO INSERT/UPDATE/DELETE grants for anon/authenticated
    const retiredPerms = query(`
      SELECT count(*) 
      FROM information_schema.table_privileges 
      WHERE table_name = 'retired_sticker_identifiers' 
        AND grantee IN ('anon', 'authenticated')
        AND privilege_type IN ('INSERT', 'UPDATE', 'DELETE');
    `);
    assert(parseInt(retiredPerms, 10) === 0, 'No INSERT/UPDATE/DELETE on retired_sticker_identifiers for anon/authenticated');

    console.log('\n--- 5. APPLICATION RPC FUNCTIONS INVENTORY ---');
    const expectedRpcs = [
      'is_admin',
      'activate_sticker',
      'deactivate_sticker',
      'jaga_complete_registration',
      'jaga_record_user_consent',
      'jaga_save_profile_contacts',
      'jaga_record_emergency_scan',
      'jaga_allow_security_attempt',
      'approve_field_collection',
      'jaga_admin_set_status',
      'jaga_master_assert_actor',
      'jaga_master_security_capabilities',
      'jaga_master_subscription_directory',
      'jaga_chip_payment_capabilities',
      'jaga_chip_reconcile_payment',
      'jaga_chip_reconcile_order_payment',
      'jaga_verify_scan_provenance',
      'jaga_repair_delete_sticker',
      'jaga_master_organization_dependencies',
      'jaga_master_delete_organization',
      'jaga_master_organization_lifecycle',
      'jaga_master_organization_deletion_plan',
      'jaga_master_adjust_subscription',
      'jaga_document_list',
      'jaga_get_emergency_profile'
    ];

    const actualRpcs = query(`
      SELECT routine_name 
      FROM information_schema.routines 
      WHERE routine_schema = 'public'
      ORDER BY routine_name;
    `).split(/\r?\n/).map(s => s.trim()).filter(Boolean);

    for (const rpc of expectedRpcs) {
      assert(actualRpcs.includes(rpc), `RPC '${rpc}' exists in public schema`);
    }

    console.log('\n--- 6. FUNCTIONAL TEST: AUTH REGISTRATION TRIGGER ---');
    const testUserId = 'a0000000-0000-0000-0000-000000000001';
    const testEmail = 'user1@example.com';
    query(`
      INSERT INTO auth.users (id, email, raw_user_meta_data)
      VALUES ('${testUserId}', '${testEmail}', '{"full_name":"Test User 1","phone":"+60123456789"}');
    `);

    const userRecord = queryJson(`SELECT * FROM public.users WHERE id = '${testUserId}';`);
    assert(userRecord.length === 1, 'Trigger handle_new_user created public.users record');
    assert(userRecord[0].email === testEmail, 'Public user email matches auth.users email');
    assert(userRecord[0].full_name === 'Test User 1', 'Public user full_name matches auth metadata');
    assert(userRecord[0].is_admin === false, 'Default is_admin is false');

    console.log('\n--- 7. FUNCTIONAL TEST: ADMIN ESCALATION PROTECTION ---');
    // Direct attempt by authenticated user to elevate is_admin should fail via protect_user_admin_flag trigger
    const adminEscalateRes = queryAsRole('authenticated', `UPDATE public.users SET is_admin = true WHERE id = '${testUserId}';`, testUserId);
    console.log('adminEscalateRes status:', adminEscalateRes.status);
    console.log('adminEscalateRes stdout:', adminEscalateRes.stdout);
    console.log('adminEscalateRes stderr:', adminEscalateRes.stderr);
    const hasEscalateError = adminEscalateRes.status !== 0 && (
      adminEscalateRes.stderr.includes('UNAUTHORIZED_PRIVILEGE_ESCALATION') || 
      adminEscalateRes.stderr.includes('Only an administrator can update admin roles')
    );
    assert(hasEscalateError, 'Direct is_admin elevation blocked by protect_user_admin_flag trigger');

    console.log('\n--- 8. FUNCTIONAL TEST: USER CONSENT RECORDING ---');
    const consentRes = queryJson(`SELECT jaga_record_user_consent('${testUserId}', 'en', '1.0');`);
    assert(consentRes.length === 1 && consentRes[0].jaga_record_user_consent.success === true, 'jaga_record_user_consent returned success');

    const consentRows = queryJson(`SELECT * FROM public.user_consents WHERE user_id = '${testUserId}';`);
    assert(consentRows.length === 2, '2 explicit consent records created in user_consents ledger');
    assert(consentRows[0].consent_version === '1.0', 'Consent version recorded accurately as 1.0');

    const updatedUser = queryJson(`SELECT pdpa_consent_at, pdpa_consent_version FROM public.users WHERE id = '${testUserId}';`);
    assert(updatedUser[0].pdpa_consent_at !== null && updatedUser[0].pdpa_consent_version === '1.0', 'User record updated with PDPA consent timestamp and version');

    console.log('\n--- 9. FUNCTIONAL TEST: PROFILE & CONTACTS RECORDING ---');
    const profileId = queryFirst(`
      INSERT INTO public.profiles (user_id, profile_label, full_name, blood_type, allergies, conditions, medications)
      VALUES ('${testUserId}', 'Personal', 'Test User 1', 'O+', 'None', 'None', 'None')
      RETURNING id;
    `);

    const saveRes = queryJson(`
      SELECT jaga_save_profile_contacts(
        '${testUserId}',
        '${profileId}',
        '{"blood_type":"O+","allergies":"Penicillin","medications":"None"}',
        '[{"name":"Jane Doe","relationship":"Spouse","phone":"+60198765432"}]'
      );
    `);
    assert(saveRes.length === 1 && saveRes[0].jaga_save_profile_contacts.success === true, 'jaga_save_profile_contacts returned success');

    const profileRow = queryJson(`SELECT * FROM public.profiles WHERE id = '${profileId}';`);
    assert(profileRow[0].allergies === 'Penicillin', 'Profile allergies updated atomically');

    const contactRows = queryJson(`SELECT * FROM public.emergency_contacts WHERE profile_id = '${profileId}';`);
    assert(contactRows.length === 1, 'Emergency contact saved');
    assert(contactRows[0].phone === '+60198765432', 'Emergency contact phone verified');
    assert(contactRows[0].name === 'Jane Doe', 'Emergency contact name verified');

    console.log('\n--- 10. FUNCTIONAL TEST: STICKER ACTIVATION & PIN SECURITY ---');
    const testPin = 'TESTPIN1';
    const stickerId = queryFirst(`
      INSERT INTO public.stickers (pin, status)
      VALUES ('${testPin}', 'unclaimed')
      RETURNING id;
    `);

    // Attempt activation with wrong PIN
    const wrongPinRes = queryJson(`SELECT activate_sticker('WRONGPIN', '${testUserId}', '${profileId}');`);
    assert(wrongPinRes[0].activate_sticker.success === false, 'Activation with wrong PIN is rejected');

    // Successful activation with correct PIN
    const actSuccess = queryJson(`SELECT activate_sticker('${testPin}', '${testUserId}', '${profileId}');`);
    assert(actSuccess[0].activate_sticker.success === true, 'Activation with correct PIN succeeds');

    const activatedSticker = queryJson(`SELECT * FROM public.stickers WHERE id = '${stickerId}';`);
    assert(activatedSticker[0].status === 'activated', 'Sticker status updated to activated');
    assert(activatedSticker[0].user_id === testUserId, 'Sticker assigned to user');
    assert(activatedSticker[0].profile_id === profileId, 'Sticker assigned to target profile');

    // Attempt re-activation of already active sticker
    const reActRes = queryJson(`SELECT activate_sticker('${testPin}', '${testUserId}', '${profileId}');`);
    assert(reActRes[0].activate_sticker.success === false, 'Re-activation of already active sticker is rejected');

    console.log('\n--- 11. FUNCTIONAL TEST: RETIRED STICKER IDENTIFIER PROTECTION ---');
    const retiredPin = 'RETIRED1';
    query(`
      INSERT INTO public.stickers (pin, status)
      VALUES ('${retiredPin}', 'unclaimed');
    `);

    // Add identifier to retired_sticker_identifiers
    query(`
      INSERT INTO public.retired_sticker_identifiers (pin, reason)
      VALUES ('${retiredPin}', 'Recycled test identifier');
    `);

    const retiredClaim = queryJson(`SELECT activate_sticker('${retiredPin}', '${testUserId}', '${profileId}');`);
    assert(retiredClaim[0].activate_sticker.success === false, 'Activation of retired sticker PIN is blocked');
    assert(retiredClaim[0].activate_sticker.error.includes('dibatalkan atau ditamatkan'), 'Retired sticker returns permanent cancellation message');

    console.log('\n--- 12. FUNCTIONAL TEST: EMERGENCY SCAN RECORDING & PROVENANCE ---');
    const scanId = 'b0000000-0000-0000-0000-000000000001';
    const scanRes = queryJson(`
      SELECT jaga_record_emergency_scan(
        '${profileId}',
        '${scanId}',
        '127.0.0.1',
        'Mozilla/5.0 Scanner',
        3.1390,
        101.6869,
        true
      );
    `);
    assert(scanRes.length === 1 && scanRes[0].jaga_record_emergency_scan.success === true, 'Emergency scan recorded successfully');

    const scanCount = query(`SELECT count(*) FROM public.scans WHERE id = '${scanId}';`);
    assert(parseInt(scanCount, 10) === 1, 'Scans table contains recorded scan');

    // Test scan provenance verification RPC
    const secretKey = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    query(`
      INSERT INTO jaga_backend_private.scan_signing_keys (secret_bytes, active)
      VALUES (decode('${secretKey}', 'hex'), true);
    `);
    const testTimestamp = Math.floor(Date.now() / 1000);
    // Compute valid signature: encode(hmac(message, secret, 'sha256'), 'hex')
    const validSig = queryFirst(`
      SELECT encode(hmac(('${stickerId}' || ':' || '${profileId}' || ':' || '${testTimestamp}')::bytea, decode('${secretKey}', 'hex'), 'sha256'), 'hex');
    `);

    const provRes = queryFirst(`
      SELECT jaga_verify_scan_provenance('${stickerId}', '${profileId}', ${testTimestamp}, '${validSig}');
    `);
    assert(provRes === 't' || provRes === 'true', 'jaga_verify_scan_provenance validates cryptographic HMAC signature');

    const provBadRes = queryFirst(`
      SELECT jaga_verify_scan_provenance('${stickerId}', '${profileId}', ${testTimestamp}, 'invalid_sig');
    `);
    assert(provBadRes === 'f' || provBadRes === 'false', 'jaga_verify_scan_provenance rejects invalid signature');

    console.log('\n--- 13. FUNCTIONAL TEST: WORKFORCE FIELD COLLECTION APPROVAL ---');
    const orgId = queryFirst(`
      INSERT INTO public.organizations (name, category, contact_email, status)
      VALUES ('Tenaga Safety Corp', 'construction_heavy_machinery', 'admin@tenaga.com', 'active')
      RETURNING id;
    `);

    const collectionId = queryFirst(`
      INSERT INTO public.field_collections (
        organization_id, collected_by, full_name, worker_phone, blood_type, review_status, consent_confirmed
      ) VALUES (
        '${orgId}', 'Site Supervisor', 'Ahmad Worker', '+601122334455', 'B+', 'pending', true
      ) RETURNING id;
    `);

    const approvalRes = queryJson(`
      SELECT approve_field_collection(
        '${collectionId}',
        'Ahmad Worker',
        '+601122334455',
        'B+',
        'None',
        'None',
        'None',
        'Siti Worker',
        '+601199887766',
        'Spouse',
        'Safety Officer Ali',
        '+601188776655',
        'Subang Site',
        'Excavator',
        'Lorry',
        'WXY 1234'
      );
    `);
    assert(approvalRes.length === 1 && approvalRes[0].approve_field_collection.success === true, 'approve_field_collection completed successfully');

    const updatedCollection = queryJson(`SELECT review_status, approved_profile_id FROM public.field_collections WHERE id = '${collectionId}';`);
    assert(updatedCollection[0].review_status === 'approved', 'Field collection review_status updated to approved');
    assert(updatedCollection[0].approved_profile_id !== null, 'Field collection approved_profile_id populated');

    console.log('\n--- 14. FUNCTIONAL TEST: CORPORATE DOCUMENT SNAPSHOT IMMUTABILITY ---');
    const snapshotId = 'c0000000-0000-0000-0000-000000000001';
    query(`
      INSERT INTO public.corporate_document_snapshots (id, reference, kind, snapshot, created_by)
      VALUES ('${snapshotId}', 'REF-INV-001', 'invoice', '{"schemaVersion":"1","amount":500}', '${testUserId}');
    `);

    let snapshotUpdateErr = '';
    try {
      query(`UPDATE public.corporate_document_snapshots SET reference = 'TAMPERED' WHERE id = '${snapshotId}';`);
    } catch (err) {
      snapshotUpdateErr = err.message;
    }
    assert(snapshotUpdateErr.includes('Corporate document snapshots are immutable'), 'Corporate document snapshot mutation rejected by trigger');

    console.log('\n--- 15. FUNCTIONAL TEST: FOUNDER SECURITY & FAIL-CLOSED DELETION ---');
    // Ensure founder capabilities query fails-closed when no founder is configured
    const founderCaps = queryJson(`SELECT jaga_master_security_capabilities();`);
    assert(founderCaps.length === 1, 'jaga_master_security_capabilities executes');
    const caps = founderCaps[0].jaga_master_security_capabilities;
    assert(caps.founderBound === false, 'Founder bound is false initially (fail-closed)');

    // Attempting jaga_master_delete_organization should fail closed without founder
    let delOrgErr = '';
    try {
      query(`SELECT jaga_master_delete_organization('${testUserId}', '${testUserId}', '${orgId}', 'Tenaga Safety Corp', 'Testing', gen_random_uuid(), 'preview123');`);
    } catch (err) {
      delOrgErr = err.message;
    }
    assert(delOrgErr.includes('Verified founder service context required'), 'jaga_master_delete_organization fail-closed protection intact without founder');

    // Bind founder identity and test that deletion is explicitly PERMANENT_DELETION_DISABLED
    const founderAuthId = 'f0000000-0000-0000-0000-000000000001';
    query(`INSERT INTO auth.users (id, email) VALUES ('${founderAuthId}', 'founder@example.com');`);
    query(`UPDATE public.users SET is_admin = true WHERE id = '${founderAuthId}';`);
    query(`INSERT INTO jaga_master_private.founder_identity (singleton, public_user_id, auth_user_id) VALUES (true, '${founderAuthId}', '${founderAuthId}');`);

    const delDisabledRes = queryJson(`SELECT jaga_master_delete_organization('${founderAuthId}', '${founderAuthId}', '${orgId}', 'Tenaga Safety Corp', 'Testing', gen_random_uuid(), 'preview123');`);
    assert(delDisabledRes[0].jaga_master_delete_organization.code === 'PERMANENT_DELETION_DISABLED', 'jaga_master_delete_organization safely returns PERMANENT_DELETION_DISABLED when founder is bound');

    console.log('\n--- 16. FUNCTIONAL TEST: ROW LEVEL SECURITY BOUNDARIES ---');
    // Test that anon cannot view users table
    const anonUsers = queryAsRole('anon', 'SELECT count(*) FROM public.users;');
    assert(anonUsers.status !== 0 && anonUsers.stderr.includes('permission denied for table users'), 'Anon is strictly denied SELECT access to public.users');

    // Test that authenticated user 1 can see their own profile but not other users'
    const user2Id = 'a0000000-0000-0000-0000-000000000002';
    query(`
      INSERT INTO auth.users (id, email) VALUES ('${user2Id}', 'user2@example.com');
    `);
    const u1ViewUsers = queryAsRole('authenticated', 'SELECT id FROM public.users;', testUserId);
    assert(u1ViewUsers.stdout === testUserId, 'Authenticated user can only select their own public.users record');

    // Test that user cannot view another user's emergency contacts
    const u2ProfileId = queryFirst(`
      INSERT INTO public.profiles (user_id, profile_label, full_name, is_active, is_hidden)
      VALUES ('${user2Id}', 'Personal', 'User 2', true, true)
      RETURNING id;
    `);
    query(`
      INSERT INTO public.emergency_contacts (profile_id, name, phone, relationship)
      VALUES ('${u2ProfileId}', 'Contact 2', '+60188888888', 'Parent');
    `);

    const u1ViewContacts = queryAsRole('authenticated', `SELECT count(*) FROM public.emergency_contacts WHERE profile_id = '${u2ProfileId}';`, testUserId);
    assert(u1ViewContacts.stdout === '0', "Authenticated user cannot see hidden other user's emergency contacts");

    console.log('\n--- 17. FUNCTIONAL TEST: EMERGENCY PROFILE ACCESS & PRIVACY ---');
    // Anonymous direct SELECT on public.profiles is strictly denied (table dumping blocked)
    const anonProfiles = queryAsRole('anon', 'SELECT count(*) FROM public.profiles;');
    assert(anonProfiles.status !== 0 && anonProfiles.stderr.includes('permission denied for table profiles'), 'Direct SELECT on public.profiles by anon is denied (permission denied)');

    // Anonymous direct SELECT on public.emergency_contacts is strictly denied
    const anonContacts = queryAsRole('anon', 'SELECT count(*) FROM public.emergency_contacts;');
    assert(anonContacts.status !== 0 && anonContacts.stderr.includes('permission denied for table emergency_contacts'), 'Direct SELECT on public.emergency_contacts by anon is denied (permission denied)');

    // Anonymous execution of jaga_get_emergency_profile receives sanitized emergency data
    const emgCall = queryAsRole('anon', `SELECT jaga_get_emergency_profile('${profileId}');`);
    assert(emgCall.status === 0, 'Anon can invoke jaga_get_emergency_profile');
    const emgData = JSON.parse(emgCall.firstRow);
    assert(emgData.success === true, 'jaga_get_emergency_profile returned success');
    assert(emgData.profile.full_name === 'Test User 1', 'Sanitized emergency profile contains full_name');
    assert(emgData.profile.blood_type === 'O+', 'Sanitized emergency profile contains blood_type');
    assert(emgData.profile.allergies === 'Penicillin', 'Sanitized emergency profile contains allergies');
    assert(emgData.profile.user_id === undefined, 'Sanitized profile strips user_id');
    assert(emgData.contacts.length === 1 && emgData.contacts[0].name === 'Jane Doe', 'Emergency contact returned');
    assert(emgData.contacts[0].user_id === undefined, 'Emergency contact strips user_id');

    // When profile is deactivated, jaga_get_emergency_profile returns is_private: true
    query(`UPDATE public.profiles SET is_active = false WHERE id = '${profileId}';`);
    const hiddenEmg = queryAsRole('anon', `SELECT jaga_get_emergency_profile('${profileId}');`);
    const hiddenData = JSON.parse(hiddenEmg.firstRow);
    assert(hiddenData.is_private === true, 'Deactivated profile returns is_private: true');
    query(`UPDATE public.profiles SET is_active = true WHERE id = '${profileId}';`);

    console.log('\n--- 18. FUNCTIONAL TEST: SENSITIVE USER COLUMN PROTECTION ---');
    const pdpaForge = queryAsRole('authenticated', `UPDATE public.users SET pdpa_consent_at = NOW() WHERE id = '${testUserId}';`, testUserId);
    assert(pdpaForge.status !== 0 && pdpaForge.stderr.includes('UNAUTHORIZED_CONSENT_MUTATION'), 'User consent timestamp cannot be forged via direct UPDATE');

    const statusForge = queryAsRole('authenticated', `UPDATE public.users SET status = 'deactivated' WHERE id = '${testUserId}';`, testUserId);
    assert(statusForge.status !== 0 && statusForge.stderr.includes('UNAUTHORIZED_STATUS_MUTATION'), 'User status cannot be modified via direct UPDATE');

    const authForge = queryAsRole('authenticated', `UPDATE public.users SET auth_user_id = gen_random_uuid() WHERE id = '${testUserId}';`, testUserId);
    assert(authForge.status !== 0 && authForge.stderr.includes('UNAUTHORIZED_IDENTITY_MUTATION'), 'User auth_user_id cannot be altered via direct UPDATE');

    console.log('\n--- 19. FUNCTIONAL TEST: PAYMENT DEFAULTS & RECONCILIATION INTEGRITY ---');
    const orderId = queryFirst(`INSERT INTO public.orders (user_id, quantity, unit_price, total_price) VALUES ('${testUserId}', 2, 5.00, 10.00) RETURNING id;`);
    const orderStatus = queryFirst(`SELECT status FROM public.orders WHERE id = '${orderId}';`);
    assert(orderStatus === 'pending', "New order defaults to 'pending' status");

    const subId = queryFirst(`INSERT INTO public.subscriptions (user_id) VALUES ('${testUserId}') RETURNING id;`);
    const subStatus = queryJson(`SELECT status, payment_status FROM public.subscriptions WHERE id = '${subId}';`);
    assert(subStatus[0].status === 'past_due', "New subscription defaults to 'past_due' status");
    assert(subStatus[0].payment_status === 'pending', "New subscription defaults to 'pending' payment_status");

    // Reconciliation amount mismatch rejection
    const chipPayId = queryFirst(`
      INSERT INTO public.chip_payments (user_id, purpose, idempotency_key, amount_cents, status, environment)
      VALUES ('${testUserId}', 'subscription', 'IDEMP-RECON-1', 399, 'pending', 'test')
      RETURNING id;
    `);
    let badReconErr = '';
    try {
      query(`SELECT jaga_chip_reconcile_payment('${chipPayId}', 'test', 'PUR-RECON-1', 'paid', 9999, 'MYR', 'brand-1', true);`);
    } catch (e) {
      badReconErr = e.message;
    }
    assert(badReconErr.includes('AMOUNT_MISMATCH'), 'Payment reconciliation rejects amount mismatch');

    console.log('\n--- 20. FUNCTIONAL TEST: INCOMPLETE CORPORATE DOCUMENT FUNCTIONS ---');
    const docCmd = queryJson(`SELECT jaga_document_command('${testUserId}', gen_random_uuid(), 'sign', gen_random_uuid(), 1, '{}'::jsonb);`);
    assert(docCmd[0].jaga_document_command.code === 'FEATURE_NOT_IMPLEMENTED', 'jaga_document_command safely returns FEATURE_NOT_IMPLEMENTED');

    const docReconcile = queryJson(`SELECT jaga_document_reconciliation('${testUserId}', 1);`);
    assert(docReconcile[0].jaga_document_reconciliation.code === 'FEATURE_NOT_IMPLEMENTED', 'jaga_document_reconciliation safely returns FEATURE_NOT_IMPLEMENTED');

    console.log('\n--- 21. FUNCTIONAL TEST: ALIGNED API RPC CONTRACTS ---');
    const docList = queryJson(`SELECT jaga_document_list('${testUserId}', NULL, NULL, NULL, 'INV', 1);`);
    assert(docList[0].jaga_document_list.success === true && Array.isArray(docList[0].jaga_document_list.documents), 'jaga_document_list supports p_search and p_page contract');

    const delPlan = queryJson(`SELECT jaga_master_organization_deletion_plan('${orgId}');`);
    assert(delPlan[0].jaga_master_organization_deletion_plan.planVersion === 2 && Array.isArray(delPlan[0].jaga_master_organization_deletion_plan.steps), 'jaga_master_organization_deletion_plan returns planVersion 2 structure');

    const orgLifecycle = queryJson(`SELECT jaga_master_organization_lifecycle('${founderAuthId}', '${founderAuthId}', '${orgId}', 'suspend', 'Tenaga Safety Corp', 'Audit suspend', gen_random_uuid());`);
    assert(orgLifecycle[0].jaga_master_organization_lifecycle.success === true && orgLifecycle[0].jaga_master_organization_lifecycle.status === 'suspended', 'jaga_master_organization_lifecycle suspends organization cleanly');

    const subAdjust = queryJson(`SELECT jaga_master_adjust_subscription('${founderAuthId}', '${founderAuthId}', '${testUserId}', 'grant_monthly', NULL, NULL, 'Audit grant', gen_random_uuid(), NULL);`);
    assert(subAdjust[0].jaga_master_adjust_subscription.success === true && subAdjust[0].jaga_master_adjust_subscription.status === 'active', 'jaga_master_adjust_subscription updates subscription cleanly');

    console.log('\n===============================================================');
    console.log(`ALL CHECKS PASSED: ${passedChecks}/${totalChecks} checks verified!`);
    console.log('===============================================================\n');

    console.log('[Teardown] Stopping test cluster...');
    execSync(`"${path.join(pgBin, 'pg_ctl.exe')}" stop -D "${testDir}" -m fast`, { stdio: 'ignore' });
  } catch (err) {
    console.error('\nTEST SUITE FAILED:', err.message);
    process.exit(1);
  } finally {
    clean();
  }
}

runSuite();
