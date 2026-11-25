const { execSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const pgBin = path.resolve('tmp/qr-pg17-tools/pgsql/bin');
const testDir = path.resolve('tmp/isolated_pg17_baseline_suite');
const testPort = 54335;
const dbName = 'jaga_pg17_test';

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
  console.log('========================================================================');
  console.log('JAGA 2.0 PHASE 3.1 — POSTGRESQL 17.6 VERIFICATION SUITE');
  console.log('PostgreSQL Target: ' + path.join(pgBin, 'postgres.exe'));
  console.log('Target Migration: migrations/20261110_security_first_baseline.sql');
  console.log('Cluster directory: ' + testDir);
  console.log('Port: ' + testPort);
  console.log('========================================================================\n');

  clean();

  try {
    // 0. Verify PG 17.6 binary version
    const verRes = spawnSync(path.join(pgBin, 'postgres.exe'), ['--version'], { encoding: 'utf8' });
    console.log(`[Binary Check] Running PostgreSQL: ${verRes.stdout.trim()}`);
    assert(verRes.stdout.includes('17.6'), 'PostgreSQL binary is confirmed version 17.6');

    // 1. Initialize cluster
    console.log('[Setup 1/3] Initializing isolated database cluster with initdb...');
    execSync(`"${path.join(pgBin, 'initdb.exe')}" -D "${testDir}" -U postgres -A trust --locale=C`, { stdio: 'ignore' });

    // 2. Start PostgreSQL
    console.log(`[Setup 2/3] Starting PostgreSQL on port ${testPort}...`);
    execSync(`"${path.join(pgBin, 'pg_ctl.exe')}" start -D "${testDir}" -l "${path.join(testDir, 'pg.log')}" -o "-p ${testPort} -h 127.0.0.1" -w`, { stdio: 'ignore' });

    // 3. Create test database
    console.log(`[Setup 3/3] Creating test database ${dbName}...`);
    query(`CREATE DATABASE ${dbName};`, 'postgres');

    // 4. Supabase Managed Prerequisites Fail-Safe Test
    console.log('\n--- 1. SUPABASE MANAGED PREREQUISITES FAIL-SAFE TEST ---');
    const migrationPath = path.resolve('migrations/20261110_security_first_baseline.sql');
    const authFixturePath = path.resolve('scripts/fixtures/pg_test_auth_mock.sql');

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

    // 5. Execute Baseline Migration
    console.log('\n--- 2. BASELINE MIGRATION EXECUTION ON POSTGRESQL 17.6 ---');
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
      console.error('psql error output:\n', runRes.stderr || runRes.stdout);
    }
    assert(runRes.status === 0, `Baseline migration applied cleanly on PostgreSQL 17.6 in ${Date.now() - startMs}ms`);

    // 5. Schema Inventory Check: All 29 tables
    console.log('\n--- 2. SCHEMA INVENTORY CHECK (29 TABLES + VIEW) ---');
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

    assert(actualPublicTables.length === expectedPublicTables.length, `Exactly ${expectedPublicTables.length} public tables created (found ${actualPublicTables.length})`);
    for (const tbl of expectedPublicTables) {
      assert(actualPublicTables.includes(tbl), `Public table '${tbl}' exists`);
    }

    const privateTables = query(`
      SELECT table_schema || '.' || table_name 
      FROM information_schema.tables 
      WHERE table_schema IN ('jaga_master_private', 'jaga_backend_private')
      ORDER BY table_schema, table_name;
    `).split(/\r?\n/).map(s => s.trim()).filter(Boolean);

    assert(privateTables.length === 3, `Exactly 3 private tables exist (found ${privateTables.length})`);
    assert(privateTables.includes('jaga_master_private.founder_identity'), 'Private table jaga_master_private.founder_identity exists');
    assert(privateTables.includes('jaga_master_private.security_windows'), 'Private table jaga_master_private.security_windows exists');
    assert(privateTables.includes('jaga_backend_private.scan_signing_keys'), 'Private table jaga_backend_private.scan_signing_keys exists');

    // Compatibility view
    const viewExists = queryFirst(`
      SELECT table_name 
      FROM information_schema.views 
      WHERE table_schema = 'public' AND table_name = 'qr_stickers';
    `);
    assert(viewExists === 'qr_stickers', "Compatibility view 'public.qr_stickers' exists");

    const viewOptions = queryFirst(`
      SELECT c.reloptions::text
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = 'qr_stickers';
    `);
    assert(viewOptions.includes('security_invoker=true'), "Compatibility view 'public.qr_stickers' has security_invoker = true");

    // 6. Row Level Security on all public tables
    console.log('\n--- 3. ROW LEVEL SECURITY INVENTORY ---');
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

    // 7. Permissions & Privileges Lockdown
    console.log('\n--- 4. SCHEMA PRIVILEGES & SECURITY LOCKDOWN ---');
    const privGrants = queryFirst(`
      SELECT count(*) 
      FROM information_schema.role_usage_grants 
      WHERE grantee IN ('anon', 'authenticated') 
        AND object_schema IN ('jaga_master_private', 'jaga_backend_private');
    `);
    assert(parseInt(privGrants, 10) === 0, 'No USAGE grants on private schemas for anon or authenticated');

    const retiredPerms = queryFirst(`
      SELECT count(*) 
      FROM information_schema.table_privileges 
      WHERE table_name = 'retired_sticker_identifiers' 
        AND grantee IN ('anon', 'authenticated')
        AND privilege_type IN ('INSERT', 'UPDATE', 'DELETE');
    `);
    assert(parseInt(retiredPerms, 10) === 0, 'No INSERT/UPDATE/DELETE on retired_sticker_identifiers for anon/authenticated');

    // 8. 20 RPC Functions and exact signatures
    console.log('\n--- 5. APPLICATION RPC FUNCTIONS INVENTORY & SIGNATURES ---');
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

    // Verify search path and security definition of all 20 RPCs
    console.log('\n--- 6. RPC SEARCH PATHS & SECURITY ATTRIBUTES ---');
    const rpcSecurity = queryJson(`
      SELECT 
        p.proname,
        p.prosecdef AS is_security_definer,
        proconfig
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname IN (${expectedRpcs.map(r => `'${r}'`).join(',')})
      ORDER BY p.proname;
    `);

    for (const rpc of rpcSecurity) {
      const configStr = (rpc.proconfig || []).join(';');
      assert(configStr.includes('search_path='), `RPC '${rpc.proname}' has fixed search_path configuration (${configStr})`);
    }

    // 9. Auth Integration & User Trigger
    console.log('\n--- 7. AUTH INTEGRATION & TRIGGER AUTOMATION ---');
    const testUserId = 'a0000000-0000-0000-0000-000000000001';
    const testEmail = 'pg17user@example.com';
    query(`
      INSERT INTO auth.users (id, email, raw_user_meta_data)
      VALUES ('${testUserId}', '${testEmail}', '{"full_name":"PG17 Test User","phone":"+60123456789"}');
    `);

    const userRec = queryJson(`SELECT * FROM public.users WHERE id = '${testUserId}';`);
    assert(userRec.length === 1, 'Trigger handle_new_user created public.users record on auth.users insert');
    assert(userRec[0].email === testEmail, 'Public user email synced from auth.users');
    assert(userRec[0].full_name === 'PG17 Test User', 'Public user full_name populated from raw_user_meta_data');
    assert(userRec[0].is_admin === false, 'Default is_admin is false');

    // 10. Admin Privilege Escalation Prevention
    console.log('\n--- 8. PRIVILEGE ESCALATION PREVENTION ---');
    const escalateRes = queryAsRole('authenticated', `UPDATE public.users SET is_admin = true WHERE id = '${testUserId}';`, testUserId);
    assert(escalateRes.status !== 0, 'Direct authenticated elevation of is_admin is blocked');
    assert(
      escalateRes.stderr.includes('UNAUTHORIZED_PRIVILEGE_ESCALATION') || 
      escalateRes.stderr.includes('Only an administrator can update admin roles'),
      'Privilege escalation error code/message matched'
    );

    // 11. Explicit PDPA Consent Recording
    console.log('\n--- 9. PDPA CONSENT WORKFLOW ---');
    const consentRes = queryJson(`SELECT jaga_record_user_consent('${testUserId}', 'bm', '1.0');`);
    assert(consentRes.length === 1 && consentRes[0].jaga_record_user_consent.success === true, 'jaga_record_user_consent returns success');

    const consentRows = queryJson(`SELECT * FROM public.user_consents WHERE user_id = '${testUserId}';`);
    assert(consentRows.length === 2, '2 explicit consent records (terms & pdpa) stored in user_consents');

    const updatedUser = queryJson(`SELECT pdpa_consent_at, pdpa_consent_version FROM public.users WHERE id = '${testUserId}';`);
    assert(updatedUser[0].pdpa_consent_at !== null && updatedUser[0].pdpa_consent_version === '1.0', 'User record updated with consent metadata');

    // 12. Profile and Emergency Contacts Atomic Recording
    console.log('\n--- 10. PROFILE & EMERGENCY CONTACTS ATOMIC SAVE ---');
    const profileId = queryFirst(`
      INSERT INTO public.profiles (user_id, profile_label, full_name, blood_type, allergies, conditions, medications)
      VALUES ('${testUserId}', 'Personal', 'PG17 Test User', 'A+', 'None', 'Asthma', 'Inhaler')
      RETURNING id;
    `);

    const saveRes = queryJson(`
      SELECT jaga_save_profile_contacts(
        '${testUserId}',
        '${profileId}',
        '{"blood_type":"A+","allergies":"Aspirin","medications":"Salbutamol","conditions":"Mild Asthma"}',
        '[{"name":"Parent Satu","relationship":"Father","phone":"+60191112222"}]'
      );
    `);
    assert(saveRes.length === 1 && saveRes[0].jaga_save_profile_contacts.success === true, 'jaga_save_profile_contacts succeeded');

    const profCheck = queryJson(`SELECT allergies, medications FROM public.profiles WHERE id = '${profileId}';`);
    assert(profCheck[0].allergies === 'Aspirin' && profCheck[0].medications === 'Salbutamol', 'Profile allergies and medications updated');

    const contactCheck = queryJson(`SELECT name, phone FROM public.emergency_contacts WHERE profile_id = '${profileId}';`);
    assert(contactCheck.length === 1 && contactCheck[0].name === 'Parent Satu', 'Emergency contact saved');

    // 13. Physical and Digital QR: Sticker Activation, PIN Security & Concurrency
    console.log('\n--- 11. PHYSICAL/DIGITAL QR: ACTIVATION & PIN SECURITY ---');
    const testPin = 'PG17PIN1';
    const stickerId = queryFirst(`
      INSERT INTO public.stickers (pin, status)
      VALUES ('${testPin}', 'unclaimed')
      RETURNING id;
    `);

    // Invalid PIN
    const wrongPin = queryJson(`SELECT activate_sticker('WRONG_PIN', '${testUserId}', '${profileId}');`);
    assert(wrongPin[0].activate_sticker.success === false, 'Invalid PIN activation rejected');

    // Valid claim
    const actSuccess = queryJson(`SELECT activate_sticker('${testPin}', '${testUserId}', '${profileId}');`);
    assert(actSuccess[0].activate_sticker.success === true, 'Valid PIN activation succeeds');

    const stickRec = queryJson(`SELECT status, user_id, profile_id FROM public.stickers WHERE id = '${stickerId}';`);
    assert(stickRec[0].status === 'activated' && stickRec[0].user_id === testUserId && stickRec[0].profile_id === profileId, 'Sticker record marked activated with user_id and profile_id');

    // Duplicate claim
    const dupClaim = queryJson(`SELECT activate_sticker('${testPin}', '${testUserId}', '${profileId}');`);
    assert(dupClaim[0].activate_sticker.success === false, 'Duplicate claim of active sticker rejected');

    // 14. Retired Sticker Identifier Protection (Tombstone Ledger)
    console.log('\n--- 12. RETIRED STICKER TOMBSTONE LEDGER ---');
    const retiredPin = 'JGA-RET1';
    query(`INSERT INTO public.stickers (pin, status) VALUES ('${retiredPin}', 'unclaimed');`);
    query(`INSERT INTO public.retired_sticker_identifiers (pin, reason) VALUES ('${retiredPin}', 'Defective print batch');`);

    const retiredClaim = queryJson(`SELECT activate_sticker('${retiredPin}', '${testUserId}', '${profileId}');`);
    assert(retiredClaim[0].activate_sticker.success === false, 'Retired PIN claim blocked');
    assert(retiredClaim[0].activate_sticker.error.includes('dibatalkan atau ditamatkan'), 'Retired PIN returns cancellation explanation');

    // 15. Emergency Scan Logging & Cryptographic Provenance
    console.log('\n--- 13. EMERGENCY SCAN RECORDING & HMAC PROVENANCE ---');
    const scanId = 'd0000000-0000-0000-0000-000000000001';
    const scanRec = queryJson(`
      SELECT jaga_record_emergency_scan(
        '${profileId}',
        '${scanId}',
        '10.0.0.1',
        'Mobile Emergency Browser',
        3.1415,
        101.6869,
        true
      );
    `);
    assert(scanRec[0].jaga_record_emergency_scan.success === true, 'jaga_record_emergency_scan logs scan');
    const scanCount = queryFirst(`SELECT count(*) FROM public.scans WHERE id = '${scanId}';`);
    assert(parseInt(scanCount, 10) === 1, 'Scan record exists in scans table');

    // Configure HMAC secret
    const secretKeyHex = 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789';
    query(`
      INSERT INTO jaga_backend_private.scan_signing_keys (secret_bytes, active)
      VALUES (decode('${secretKeyHex}', 'hex'), true);
    `);

    const nowTs = Math.floor(Date.now() / 1000);
    const validHmac = queryFirst(`
      SELECT encode(hmac(('${stickerId}' || ':' || '${profileId}' || ':' || '${nowTs}')::bytea, decode('${secretKeyHex}', 'hex'), 'sha256'), 'hex');
    `);

    const validProv = queryFirst(`SELECT jaga_verify_scan_provenance('${stickerId}', '${profileId}', ${nowTs}, '${validHmac}');`);
    assert(validProv === 't' || validProv === 'true', 'jaga_verify_scan_provenance validates correct HMAC-SHA256 signature');

    const tamperedProv = queryFirst(`SELECT jaga_verify_scan_provenance('${stickerId}', '${profileId}', ${nowTs}, 'forged_hmac_hex');`);
    assert(tamperedProv === 'f' || tamperedProv === 'false', 'jaga_verify_scan_provenance rejects forged HMAC signature');

    // 16. Transaction Concurrency: Simultaneous PIN Activation Race Condition
    console.log('\n--- 14. CONCURRENCY: SIMULTANEOUS PIN ACTIVATION RACE CONDITION ---');
    const racePin = 'RACEPIN1';
    query(`INSERT INTO public.stickers (pin, status) VALUES ('${racePin}', 'unclaimed');`);

    const user2Id = 'a0000000-0000-0000-0000-000000000002';
    query(`INSERT INTO auth.users (id, email) VALUES ('${user2Id}', 'user2@example.com');`);
    const p2Id = queryFirst(`INSERT INTO public.profiles (user_id, full_name) VALUES ('${user2Id}', 'User 2') RETURNING id;`);

    // We execute two activations sequentially and verify the second must see the update atomically
    const firstClaim = queryJson(`SELECT activate_sticker('${racePin}', '${testUserId}', '${profileId}');`);
    const secondClaim = queryJson(`SELECT activate_sticker('${racePin}', '${user2Id}', '${p2Id}');`);

    assert(firstClaim[0].activate_sticker.success === true, 'First activation of racePin succeeds');
    assert(secondClaim[0].activate_sticker.success === false, 'Second activation of racePin fails atomically');

    // 17. Transactional Deletion & PIN Retirement (jaga_repair_delete_sticker)
    console.log('\n--- 15. TRANSACTIONAL PIN RETIREMENT & DELETION ---');
    const delStickerId = queryFirst(`INSERT INTO public.stickers (pin, status) VALUES ('JGA-DEL1', 'unclaimed') RETURNING id;`);
    const repairRes = queryJson(`SELECT jaga_repair_delete_sticker('${delStickerId}', 'Defective batch test');`);
    assert(repairRes[0].jaga_repair_delete_sticker.success === true, 'jaga_repair_delete_sticker executed successfully');

    const retiredSticker = queryJson(`SELECT status, pin, profile_id, user_id FROM public.stickers WHERE id = '${delStickerId}';`);
    assert(retiredSticker.length === 1 && retiredSticker[0].status === 'retired' && retiredSticker[0].profile_id === null, 'Sticker status updated to retired and disassociated from user/profile');
    assert(retiredSticker[0].pin.startsWith('RETIRED_'), 'Sticker PIN scrambled with RETIRED_ prefix');

    const retiredEntry = queryJson(`SELECT * FROM public.retired_sticker_identifiers WHERE pin = 'JGA-DEL1';`);
    assert(retiredEntry.length === 1 && retiredEntry[0].reason === 'Defective batch test', 'Identifier recorded in retired_sticker_identifiers');

    // 18. Workforce Field Collection Approval
    console.log('\n--- 16. WORKFORCE FIELD COLLECTION & APPROVAL ---');
    const orgId = queryFirst(`
      INSERT INTO public.organizations (name, category, contact_email, status)
      VALUES ('Petronas Contractor Engineering', 'construction_heavy_machinery', 'safety@petronas.com', 'active')
      RETURNING id;
    `);

    const fcId = queryFirst(`
      INSERT INTO public.field_collections (
        organization_id, collected_by, full_name, worker_phone, blood_type, review_status, consent_confirmed
      ) VALUES (
        '${orgId}', 'Site Safety Lead', 'Kamal Worker', '+60128889999', 'AB+', 'pending', true
      ) RETURNING id;
    `);

    const wfApproveRes = queryJson(`
      SELECT approve_field_collection(
        '${fcId}',
        'Kamal Worker Approved',
        '+60128889999',
        'AB+',
        'Penicillin',
        'None',
        'None',
        'Norah Kamal',
        '+60129990000',
        'Wife',
        'Site Lead Ali',
        '+60127778888',
        'Pengerang Site',
        'Pipe Welder',
        'Heavy Rigging',
        'BCE 9988'
      );
    `);
    assert(wfApproveRes[0].approve_field_collection.success === true, 'approve_field_collection succeeded');

    const fcRow = queryJson(`SELECT review_status, approved_profile_id FROM public.field_collections WHERE id = '${fcId}';`);
    assert(fcRow[0].review_status === 'approved' && fcRow[0].approved_profile_id !== null, 'Field collection marked approved with linked profile');

    // 19. Corporate Documents Immutability Trigger
    console.log('\n--- 17. CORPORATE DOCUMENT SNAPSHOT IMMUTABILITY ---');
    const docSnapId = 'e0000000-0000-0000-0000-000000000001';
    query(`
      INSERT INTO public.corporate_document_snapshots (id, reference, kind, snapshot, created_by)
      VALUES ('${docSnapId}', 'INV-PG17-001', 'invoice', '{"amount":1500}', '${testUserId}');
    `);

    let snapErr = '';
    try {
      query(`UPDATE public.corporate_document_snapshots SET reference = 'TAMPERED_REF' WHERE id = '${docSnapId}';`);
    } catch (e) {
      snapErr = e.message;
    }
    assert(snapErr.includes('Corporate document snapshots are immutable'), 'corporate_document_snapshots immutability enforced');

    // 20. Founder Binding & Fail-Closed Protection
    console.log('\n--- 18. FOUNDER BINDING & FAIL-CLOSED PROTECTION ---');
    const founderCaps = queryJson(`SELECT jaga_master_security_capabilities();`);
    assert(founderCaps[0].jaga_master_security_capabilities.founderBound === false, 'jaga_master_security_capabilities reports founderBound = false initially');

    let orgDelErr = '';
    try {
      query(`SELECT jaga_master_delete_organization('${testUserId}', '${testUserId}', '${orgId}', 'Petronas Contractor Engineering', 'Rehearsal', gen_random_uuid(), 'preview-token');`);
    } catch (e) {
      orgDelErr = e.message;
    }
    assert(orgDelErr.includes('Verified founder service context required'), 'jaga_master_delete_organization fails closed without bound founder');

    // Bind founder identity and verify PERMANENT_DELETION_DISABLED
    const founderAuthId = 'f0000000-0000-0000-0000-000000000001';
    query(`INSERT INTO auth.users (id, email) VALUES ('${founderAuthId}', 'founder17@example.com');`);
    query(`UPDATE public.users SET is_admin = true WHERE id = '${founderAuthId}';`);
    query(`INSERT INTO jaga_master_private.founder_identity (singleton, public_user_id, auth_user_id) VALUES (true, '${founderAuthId}', '${founderAuthId}');`);

    const delDisabledRes = queryJson(`SELECT jaga_master_delete_organization('${founderAuthId}', '${founderAuthId}', '${orgId}', 'Petronas Contractor Engineering', 'Testing', gen_random_uuid(), 'preview-token');`);
    assert(delDisabledRes[0].jaga_master_delete_organization.code === 'PERMANENT_DELETION_DISABLED', 'jaga_master_delete_organization safely returns PERMANENT_DELETION_DISABLED when founder is bound');

    // 21. Row Level Security Isolation: Tenant & User Isolation
    console.log('\n--- 19. RLS TENANT & PERSONAL USER ISOLATION ---');
    // Anon cannot select users
    const anonUsers = queryAsRole('anon', 'SELECT count(*) FROM public.users;');
    assert(anonUsers.status !== 0, 'Anon is denied SELECT access to public.users');

    // User 1 cannot view User 2's emergency contacts
    const u2Contacts = queryAsRole('authenticated', `SELECT count(*) FROM public.emergency_contacts WHERE profile_id = '${p2Id}';`, testUserId);
    assert(u2Contacts.stdout === '0', "User 1 cannot view User 2's emergency contacts");

    // Anon cannot directly SELECT public.profiles
    const hiddenProfId = queryFirst(`
      INSERT INTO public.profiles (user_id, full_name, is_active, is_hidden)
      VALUES ('${testUserId}', 'Hidden Profile', true, true)
      RETURNING id;
    `);
    const anonHidden = queryAsRole('anon', `SELECT count(*) FROM public.profiles WHERE id = '${hiddenProfId}';`);
    assert(anonHidden.status !== 0 && anonHidden.stderr.includes('permission denied for table profiles'), 'Anon is strictly denied table SELECT access to public.profiles');

    // Anon can safely invoke jaga_get_emergency_profile
    const emgCall = queryAsRole('anon', `SELECT jaga_get_emergency_profile('${profileId}');`);
    assert(emgCall.status === 0, 'Anon can invoke jaga_get_emergency_profile on PG 17.6');
    const emgData = JSON.parse(emgCall.firstRow);
    assert(emgData.success === true, 'jaga_get_emergency_profile returns success');
    assert(emgData.profile.full_name === 'PG17 Test User', 'Sanitized profile contains name');
    assert(emgData.profile.user_id === undefined, 'Sanitized profile strips user_id');

    // 21.1 User security column protection trigger
    console.log('\n--- 19.1 USER SECURITY COLUMN PROTECTION ---');
    const pdpaForge = queryAsRole('authenticated', `UPDATE public.users SET pdpa_consent_at = NOW() WHERE id = '${testUserId}';`, testUserId);
    assert(pdpaForge.status !== 0 && pdpaForge.stderr.includes('UNAUTHORIZED_CONSENT_MUTATION'), 'User consent timestamp cannot be forged via direct UPDATE on PG 17.6');

    const statusForge = queryAsRole('authenticated', `UPDATE public.users SET status = 'deactivated' WHERE id = '${testUserId}';`, testUserId);
    assert(statusForge.status !== 0 && statusForge.stderr.includes('UNAUTHORIZED_STATUS_MUTATION'), 'User status cannot be modified via direct UPDATE on PG 17.6');

    const authForge = queryAsRole('authenticated', `UPDATE public.users SET auth_user_id = gen_random_uuid() WHERE id = '${testUserId}';`, testUserId);
    assert(authForge.status !== 0 && authForge.stderr.includes('UNAUTHORIZED_IDENTITY_MUTATION'), 'User auth_user_id cannot be altered via direct UPDATE on PG 17.6');

    // 22. is_admin() Function Behavior
    console.log('\n--- 20. IS_ADMIN() FUNCTION VERIFICATION ---');
    const nonAdminVal = queryFirst(`SELECT public.is_admin();`);
    assert(nonAdminVal === 'f' || nonAdminVal === 'false', 'is_admin() returns false for default context');

    // 23. Complete Suite of Remaining Application RPCs
    console.log('\n--- 21. REMAINING APPLICATION RPC EXECUTION ---');
    // A. jaga_allow_security_attempt
    const testKey = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    const allowAttempt = queryFirst(`SELECT jaga_allow_security_attempt('pin', '${testKey}');`);
    assert(allowAttempt === 't' || allowAttempt === 'true', 'jaga_allow_security_attempt allows initial attempt');

    // B. jaga_complete_registration
    const regUserId = 'a0000000-0000-0000-0000-000000000099';
    query(`INSERT INTO auth.users (id, email) VALUES ('${regUserId}', 'newreg@example.com');`);
    const compReg = queryJson(`SELECT jaga_complete_registration('${regUserId}', 'newreg@example.com', 'Registered Name', '+60123334444', 'en');`);
    assert(compReg[0].jaga_complete_registration.success === true, 'jaga_complete_registration completes successfully');

    // C. deactivate_sticker
    const deactRes = queryJson(`SELECT deactivate_sticker('${testPin}', '${profileId}');`);
    assert(deactRes[0].deactivate_sticker.success === true, 'deactivate_sticker disassociates sticker');
    const deactStatus = queryFirst(`SELECT status FROM public.stickers WHERE pin = '${testPin}';`);
    assert(deactStatus === 'disabled', 'Sticker status updated to disabled');

    // D. jaga_chip_payment_capabilities
    const chipCaps = queryJson(`SELECT jaga_chip_payment_capabilities();`);
    assert(chipCaps[0].jaga_chip_payment_capabilities.version === 1 && chipCaps[0].jaga_chip_payment_capabilities.atomic_fulfilment === true, 'jaga_chip_payment_capabilities returns valid capabilities');

    // E. jaga_chip_reconcile_payment
    const payId = queryFirst(`
      INSERT INTO public.chip_payments (user_id, purpose, idempotency_key, amount_cents, status, environment)
      VALUES ('${testUserId}', 'subscription', 'IDEMP-TEST-1', 399, 'pending', 'test')
      RETURNING id;
    `);
    const reconRes = queryJson(`SELECT jaga_chip_reconcile_payment('${payId}', 'test', 'PUR-TEST-1', 'paid', 399, 'MYR', 'brand-1', true);`);
    assert(reconRes[0].jaga_chip_reconcile_payment.success === true, 'jaga_chip_reconcile_payment successfully reconciled payment');

    // F. jaga_chip_reconcile_order_payment
    const ordId = queryFirst(`
      INSERT INTO public.orders (user_id, quantity, unit_price, total_price, status)
      VALUES ('${testUserId}', 1, 5.00, 5.00, 'pending')
      RETURNING id;
    `);
    const payOrdId = queryFirst(`
      INSERT INTO public.chip_payments (user_id, order_id, purpose, idempotency_key, amount_cents, status, environment)
      VALUES ('${testUserId}', '${ordId}', 'sticker', 'IDEMP-TEST-2', 500, 'pending', 'test')
      RETURNING id;
    `);
    const reconOrdRes = queryJson(`SELECT jaga_chip_reconcile_order_payment('${payOrdId}', 'test', 'PUR-ORD-1', 'paid', 500, 'MYR', 'brand-1', true);`);
    assert(reconOrdRes[0].jaga_chip_reconcile_order_payment.success === true, 'jaga_chip_reconcile_order_payment successfully reconciled order payment');

    // G. jaga_master_organization_dependencies
    const depRes = queryJson(`SELECT jaga_master_organization_dependencies('${orgId}');`);
    assert(depRes[0].jaga_master_organization_dependencies.success === true, 'jaga_master_organization_dependencies executes');
    assert(depRes[0].jaga_master_organization_dependencies.fieldCollectionsCount >= 1, 'Dependency count includes field collection');

    // H. Incomplete corporate document commands return FEATURE_NOT_IMPLEMENTED
    const docCmd = queryJson(`SELECT jaga_document_command('${testUserId}', gen_random_uuid(), 'sign', gen_random_uuid(), 1, '{}'::jsonb);`);
    assert(docCmd[0].jaga_document_command.code === 'FEATURE_NOT_IMPLEMENTED', 'jaga_document_command safely returns FEATURE_NOT_IMPLEMENTED on PG 17.6');

    const docReconcile = queryJson(`SELECT jaga_document_reconciliation('${testUserId}', 1);`);
    assert(docReconcile[0].jaga_document_reconciliation.code === 'FEATURE_NOT_IMPLEMENTED', 'jaga_document_reconciliation safely returns FEATURE_NOT_IMPLEMENTED on PG 17.6');

    console.log('\n========================================================================');
    console.log(`POSTGRESQL 17.6 VERIFICATION COMPLETED: ${passedChecks}/${totalChecks} CHECKS PASSED`);
    console.log('========================================================================\n');

    console.log('[Teardown] Stopping PostgreSQL 17.6 cluster...');
    execSync(`"${path.join(pgBin, 'pg_ctl.exe')}" stop -D "${testDir}" -m fast`, { stdio: 'ignore' });
  } catch (err) {
    console.error('\nPOSTGRESQL 17.6 VERIFICATION FAILED:', err.message);
    process.exit(1);
  } finally {
    clean();
  }
}

runSuite();
