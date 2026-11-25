// ==============================================================================
// JAGA TECHNOLOGIES — JAGA 2.0
// PHASE 4.1 SQL SECURITY REPAIRS — DEDICATED NEGATIVE TEST SUITE
// ==============================================================================
// Strictly tests fail-closed behavior, negative access control boundaries,
// and tamper-resistance of migrations/20261110_security_first_baseline.sql.
// ==============================================================================

const { execSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const pgBin = 'C:\\Program Files\\PostgreSQL\\18\\bin';
const testDir = path.resolve('tmp/isolated_pg_phase4_1_negative');
const testPort = 54336;
const dbName = 'jaga_negative_test';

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
  console.log('JAGA 2.0 PHASE 4.1 — DEDICATED NEGATIVE SECURITY TEST SUITE');
  console.log('Target Migration: migrations/20261110_security_first_baseline.sql');
  console.log('PostgreSQL: isolated cluster (v18.4) port ' + testPort);
  console.log('========================================================================\n');

  clean();

  try {
    console.log('[Setup 1/3] Initializing isolated database cluster...');
    execSync(`"${path.join(pgBin, 'initdb.exe')}" -D "${testDir}" -U postgres -A trust --locale=C`, { stdio: 'ignore' });

    console.log(`[Setup 2/3] Starting PostgreSQL on port ${testPort}...`);
    execSync(`"${path.join(pgBin, 'pg_ctl.exe')}" start -D "${testDir}" -l "${path.join(testDir, 'pg.log')}" -o "-p ${testPort} -h 127.0.0.1" -w`, { stdio: 'ignore' });

    console.log(`[Setup 3/3] Creating test database ${dbName}...`);
    query(`CREATE DATABASE ${dbName};`, 'postgres');

    // Apply Supabase mock auth fixture
    const authFixturePath = path.resolve('scripts/fixtures/pg_test_auth_mock.sql');
    const authRes = spawnSync(path.join(pgBin, 'psql.exe'), [
      '-U', 'postgres',
      '-h', '127.0.0.1',
      '-p', testPort.toString(),
      '-d', dbName,
      '-v', 'ON_ERROR_STOP=1',
      '-f', authFixturePath
    ], { encoding: 'utf8' });
    assert(authRes.status === 0, 'Supabase Auth mock fixture applied successfully');

    // Execute Baseline Migration
    const migrationPath = path.resolve('migrations/20261110_security_first_baseline.sql');
    const runRes = spawnSync(path.join(pgBin, 'psql.exe'), [
      '-U', 'postgres',
      '-h', '127.0.0.1',
      '-p', testPort.toString(),
      '-d', dbName,
      '-v', 'ON_ERROR_STOP=1',
      '-f', migrationPath
    ], { encoding: 'utf8' });
    assert(runRes.status === 0, 'Baseline migration applied successfully');

    // --- SEED TEST IDENTITIES AND BASELINE DATA ---
    console.log('\n--- SEEDING TEST IDENTITIES ---');
    const user1Id = 'a0000000-0000-0000-0000-000000000001';
    const user2Id = 'a0000000-0000-0000-0000-000000000002';
    query(`
      INSERT INTO auth.users (id, email, raw_user_meta_data)
      VALUES 
        ('${user1Id}', 'user1@example.com', '{"full_name":"User One"}'),
        ('${user2Id}', 'user2@example.com', '{"full_name":"User Two"}');
    `);

    // Give User 1 PDPA consent
    query(`SELECT jaga_record_user_consent('${user1Id}', 'en', '1.0');`);

    // Create User 1 profile
    const profile1Id = queryFirst(`
      INSERT INTO public.profiles (user_id, profile_label, full_name, blood_type, allergies, conditions, medications)
      VALUES ('${user1Id}', 'Personal', 'User One', 'A+', 'Dust', 'None', 'None')
      RETURNING id;
    `);

    // Create User 2 profile
    const profile2Id = queryFirst(`
      INSERT INTO public.profiles (user_id, profile_label, full_name, blood_type, allergies, conditions, medications)
      VALUES ('${user2Id}', 'Personal', 'User Two', 'B+', 'None', 'None', 'None')
      RETURNING id;
    `);

    // Create emergency contacts
    query(`
      INSERT INTO public.emergency_contacts (profile_id, name, phone, relationship)
      VALUES 
        ('${profile1Id}', 'Spouse One', '+60121111111', 'Spouse'),
        ('${profile2Id}', 'Spouse Two', '+60122222222', 'Spouse');
    `);

    // Create test stickers
    const pin1 = 'TESTPIN1';
    const sticker1Id = queryFirst(`
      INSERT INTO public.stickers (pin, status)
      VALUES ('${pin1}', 'unclaimed')
      RETURNING id;
    `);

    // Create test organization and field collection
    const orgId = queryFirst(`
      INSERT INTO public.organizations (name, category, contact_email, status)
      VALUES ('Construction Corp', 'construction_heavy_machinery', 'safety@construction.com', 'active')
      RETURNING id;
    `);
    const collectionId = queryFirst(`
      INSERT INTO public.field_collections (
        organization_id, collected_by, full_name, worker_phone, blood_type, review_status, consent_confirmed
      ) VALUES (
        '${orgId}', 'Supervisor', 'Site Worker', '+60123334444', 'O+', 'pending', true
      ) RETURNING id;
    `);

    // =========================================================================
    // NEGATIVE CHECK 1: ANONYMOUS STICKER ACTIVATION REJECTED
    // =========================================================================
    console.log('\n--- NEGATIVE CHECK 1: ANONYMOUS STICKER ACTIVATION REJECTED ---');
    const anonActRes = queryAsRole('anon', `SELECT activate_sticker('${pin1}', '${user1Id}', '${profile1Id}');`);
    assert(anonActRes.status !== 0, 'Anonymous sticker activation rejected at SQL execution level');
    assert(anonActRes.stderr.includes('permission denied for function activate_sticker'), 'PostgreSQL raises permission denied (42501) for anon on activate_sticker');

    // =========================================================================
    // NEGATIVE CHECK 2: ANONYMOUS STICKER DEACTIVATION REJECTED
    // =========================================================================
    console.log('\n--- NEGATIVE CHECK 2: ANONYMOUS STICKER DEACTIVATION REJECTED ---');
    const anonDeactRes = queryAsRole('anon', `SELECT deactivate_sticker('${pin1}', '${profile1Id}');`);
    assert(anonDeactRes.status !== 0, 'Anonymous sticker deactivation rejected at SQL execution level');
    assert(anonDeactRes.stderr.includes('permission denied for function deactivate_sticker'), 'PostgreSQL raises permission denied (42501) for anon on deactivate_sticker');

    // =========================================================================
    // NEGATIVE CHECK 3: UNAUTHORIZED WORKER APPROVAL REJECTED (42501)
    // =========================================================================
    console.log('\n--- NEGATIVE CHECK 3: UNAUTHORIZED WORKER APPROVAL REJECTED (42501) ---');
    const approveArgs = `'${collectionId}', 'Ahmad', '+60123334444', 'O+', 'None', 'None', 'None', 'Contact', '+60125556666', 'Spouse', 'Officer', '+60127778888', 'Site', 'Crane', 'Lorry', 'ABC 1234'`;
    
    // A. Anonymous caller
    const anonApproveRes = queryAsRole('anon', `SELECT approve_field_collection(${approveArgs});`);
    assert(anonApproveRes.status !== 0, 'Anonymous worker approval rejected at SQL execution level');
    assert(anonApproveRes.stderr.includes('permission denied for function approve_field_collection'), 'PostgreSQL raises permission denied (42501) for anon on approve_field_collection');

    // B. Non-admin authenticated caller
    const authApproveRes = queryAsRole('authenticated', `SELECT approve_field_collection(${approveArgs});`, user1Id);
    assert(authApproveRes.status !== 0, 'Non-admin authenticated worker approval rejected at SQL execution level');
    assert(authApproveRes.stderr.includes('permission denied for function approve_field_collection'), 'PostgreSQL raises permission denied (42501) for non-admin authenticated on approve_field_collection');

    // =========================================================================
    // NEGATIVE CHECK 4: CROSS-USER STICKER CLAIMING REJECTED
    // =========================================================================
    console.log('\n--- NEGATIVE CHECK 4: CROSS-USER STICKER CLAIMING REJECTED ---');
    // Authenticated User 1 attempts to activate sticker specifying User 2's ID
    const crossClaimRes = queryAsRole('authenticated', `SELECT activate_sticker('${pin1}', '${user2Id}', '${profile2Id}');`, user1Id);
    assert(crossClaimRes.status === 0, 'activate_sticker returns structured JSON response to client');
    const crossClaimJson = JSON.parse(crossClaimRes.firstRow);
    assert(crossClaimJson.success === false, 'Cross-user sticker claim rejected when auth.uid() <> p_user_id');
    assert(crossClaimJson.code === 'FORBIDDEN', 'activate_sticker returns FORBIDDEN code for cross-user claim');

    // Now legitimately activate sticker for User 1
    const validClaimRes = queryAsRole('authenticated', `SELECT activate_sticker('${pin1}', '${user1Id}', '${profile1Id}');`, user1Id);
    const validClaimJson = JSON.parse(validClaimRes.firstRow);
    assert(validClaimJson.success === true, 'Legitimate sticker activation by profile owner succeeds');

    // User 2 attempts to deactivate User 1's already activated sticker
    const crossDeactRes = queryAsRole('authenticated', `SELECT deactivate_sticker('${pin1}', '${profile1Id}');`, user2Id);
    assert(crossDeactRes.status === 0, 'deactivate_sticker returns structured JSON response to client');
    const crossDeactJson = JSON.parse(crossDeactRes.firstRow);
    assert(crossDeactJson.success === false, 'Cross-user sticker deactivation rejected');
    assert(crossDeactJson.code === 'FORBIDDEN', 'deactivate_sticker returns FORBIDDEN code for non-owner');

    // =========================================================================
    // NEGATIVE CHECK 5: DIRECT MEDICAL-COLUMN DISCLOSURE DENIED
    // =========================================================================
    console.log('\n--- NEGATIVE CHECK 5: DIRECT MEDICAL-COLUMN DISCLOSURE DENIED ---');
    // Direct table SELECT on public.profiles by anon
    const anonProfileSelect = queryAsRole('anon', 'SELECT count(*) FROM public.profiles;');
    assert(anonProfileSelect.status !== 0, 'Anon is strictly denied table SELECT on public.profiles');
    assert(anonProfileSelect.stderr.includes('permission denied for table profiles'), 'PostgreSQL raises permission denied (42501) on public.profiles');

    // Direct table SELECT on public.emergency_contacts by anon
    const anonContactSelect = queryAsRole('anon', 'SELECT count(*) FROM public.emergency_contacts;');
    assert(anonContactSelect.status !== 0, 'Anon is strictly denied table SELECT on public.emergency_contacts');
    assert(anonContactSelect.stderr.includes('permission denied for table emergency_contacts'), 'PostgreSQL raises permission denied (42501) on public.emergency_contacts');

    // Compatibility view qr_stickers executes with security_invoker
    const anonViewSelect = queryAsRole('anon', 'SELECT count(*) FROM public.qr_stickers;');
    assert(anonViewSelect.status !== 0, 'Anon is strictly denied SELECT on public.qr_stickers view');
    assert(anonViewSelect.stderr.includes('permission denied for view qr_stickers'), 'PostgreSQL raises permission denied (42501) on public.qr_stickers view');

    // =========================================================================
    // NEGATIVE CHECK 6: DIRECT USER CONSENT FORGERY BLOCKED BY TRIGGER (42501)
    // =========================================================================
    console.log('\n--- NEGATIVE CHECK 6: DIRECT USER CONSENT FORGERY BLOCKED (42501) ---');
    const consentForgeRes = queryAsRole('authenticated', `UPDATE public.users SET pdpa_consent_at = NOW() WHERE id = '${user1Id}';`, user1Id);
    assert(consentForgeRes.status !== 0, 'Direct UPDATE of pdpa_consent_at rejected');
    assert(consentForgeRes.stderr.includes('UNAUTHORIZED_CONSENT_MUTATION'), 'protect_user_security_columns trigger raises UNAUTHORIZED_CONSENT_MUTATION (42501)');

    const consentVerForgeRes = queryAsRole('authenticated', `UPDATE public.users SET pdpa_consent_version = '2.0' WHERE id = '${user1Id}';`, user1Id);
    assert(consentVerForgeRes.status !== 0, 'Direct UPDATE of pdpa_consent_version rejected');
    assert(consentVerForgeRes.stderr.includes('UNAUTHORIZED_CONSENT_MUTATION'), 'protect_user_security_columns trigger raises UNAUTHORIZED_CONSENT_MUTATION on version tampering');

    // =========================================================================
    // NEGATIVE CHECK 7: USER STATUS TAMPERING / SELF-UNSUSPENSION BLOCKED (42501)
    // =========================================================================
    console.log('\n--- NEGATIVE CHECK 7: USER STATUS TAMPERING BLOCKED (42501) ---');
    const statusForgeRes = queryAsRole('authenticated', `UPDATE public.users SET status = 'suspended' WHERE id = '${user1Id}';`, user1Id);
    assert(statusForgeRes.status !== 0, 'Direct UPDATE of account status rejected for non-admin');
    assert(statusForgeRes.stderr.includes('UNAUTHORIZED_STATUS_MUTATION'), 'protect_user_security_columns trigger raises UNAUTHORIZED_STATUS_MUTATION (42501)');

    // =========================================================================
    // NEGATIVE CHECK 8: AUTH IDENTITY REASSIGNMENT BLOCKED BY TRIGGER (42501)
    // =========================================================================
    console.log('\n--- NEGATIVE CHECK 8: AUTH IDENTITY REASSIGNMENT BLOCKED (42501) ---');
    const authIdForgeRes = queryAsRole('authenticated', `UPDATE public.users SET auth_user_id = gen_random_uuid() WHERE id = '${user1Id}';`, user1Id);
    assert(authIdForgeRes.status !== 0, 'Direct UPDATE of auth_user_id rejected');
    assert(authIdForgeRes.stderr.includes('UNAUTHORIZED_IDENTITY_MUTATION'), 'protect_user_security_columns trigger raises UNAUTHORIZED_IDENTITY_MUTATION (42501)');

    const idForgeRes = queryAsRole('authenticated', `UPDATE public.users SET id = gen_random_uuid() WHERE id = '${user1Id}';`, user1Id);
    assert(idForgeRes.status !== 0, 'Direct UPDATE of user primary key id rejected');
    assert(idForgeRes.stderr.includes('UNAUTHORIZED_IDENTITY_MUTATION'), 'protect_user_security_columns trigger raises UNAUTHORIZED_IDENTITY_MUTATION on primary key tampering');

    // =========================================================================
    // NEGATIVE CHECK 9: FORGED PAYMENT CONFIRMATION REJECTED
    // =========================================================================
    console.log('\n--- NEGATIVE CHECK 9: FORGED PAYMENT CONFIRMATION REJECTED ---');
    const paymentId = queryFirst(`
      INSERT INTO public.chip_payments (user_id, purpose, idempotency_key, amount_cents, currency, status, environment)
      VALUES ('${user1Id}', 'subscription', 'IDEMP-NEG-1', 399, 'MYR', 'pending', 'test')
      RETURNING id;
    `);

    // A. Amount mismatch
    let amountErr = '';
    try {
      query(`SELECT jaga_chip_reconcile_payment('${paymentId}', 'test', 'PUR-NEG-1', 'paid', 9999, 'MYR', 'brand-1', true);`);
    } catch (e) {
      amountErr = e.message;
    }
    assert(amountErr.includes('AMOUNT_MISMATCH'), 'Payment reconciliation strictly rejects amount mismatch');

    // B. Currency mismatch
    let currErr = '';
    try {
      query(`SELECT jaga_chip_reconcile_payment('${paymentId}', 'test', 'PUR-NEG-1', 'paid', 399, 'USD', 'brand-1', true);`);
    } catch (e) {
      currErr = e.message;
    }
    assert(currErr.includes('CURRENCY_MISMATCH'), 'Payment reconciliation strictly rejects currency mismatch');

    // C. Live environment test flag rejection
    const livePaymentId = queryFirst(`
      INSERT INTO public.chip_payments (user_id, purpose, idempotency_key, amount_cents, currency, status, environment)
      VALUES ('${user1Id}', 'subscription', 'IDEMP-NEG-2', 399, 'MYR', 'pending', 'live')
      RETURNING id;
    `);
    let liveTestErr = '';
    try {
      query(`SELECT jaga_chip_reconcile_payment('${livePaymentId}', 'live', 'PUR-NEG-2', 'paid', 399, 'MYR', 'brand-1', true);`);
    } catch (e) {
      liveTestErr = e.message;
    }
    assert(liveTestErr.includes('INVALID_TEST_FLAG'), 'Payment reconciliation strictly rejects test payment payload on live environment');

    // =========================================================================
    // NEGATIVE CHECK 10: INCOMPLETE DOCUMENT OPERATIONS REJECT WITH FEATURE_NOT_IMPLEMENTED
    // =========================================================================
    console.log('\n--- NEGATIVE CHECK 10: INCOMPLETE DOCUMENT OPERATIONS REJECT WITH FEATURE_NOT_IMPLEMENTED ---');
    const docCmdRes = queryJson(`SELECT jaga_document_command('${user1Id}', gen_random_uuid(), 'sign', gen_random_uuid(), 1, '{}'::jsonb);`);
    assert(docCmdRes[0].jaga_document_command.success === false, 'jaga_document_command returns success = false');
    assert(docCmdRes[0].jaga_document_command.code === 'FEATURE_NOT_IMPLEMENTED', 'jaga_document_command returns code = FEATURE_NOT_IMPLEMENTED');

    const docReconRes = queryJson(`SELECT jaga_document_reconciliation('${user1Id}', 1);`);
    assert(docReconRes[0].jaga_document_reconciliation.success === false, 'jaga_document_reconciliation returns success = false');
    assert(docReconRes[0].jaga_document_reconciliation.code === 'FEATURE_NOT_IMPLEMENTED', 'jaga_document_reconciliation returns code = FEATURE_NOT_IMPLEMENTED');

    // =========================================================================
    // NEGATIVE CHECK 11: UNAUTHORIZED ORGANIZATION DELETION REJECTED WITH PERMANENT_DELETION_DISABLED
    // =========================================================================
    console.log('\n--- NEGATIVE CHECK 11: UNAUTHORIZED ORG DELETION & PERMANENT_DELETION_DISABLED ---');
    // A. Unbound caller fails closed with Verified founder service context required
    let unboundErr = '';
    try {
      query(`SELECT jaga_master_delete_organization('${user1Id}', '${user1Id}', '${orgId}', 'Construction Corp', 'Test Deletion', gen_random_uuid(), 'preview-token');`);
    } catch (e) {
      unboundErr = e.message;
    }
    assert(unboundErr.includes('Verified founder service context required'), 'Unauthorized caller without bound founder identity is rejected (42501)');

    // B. Even with verified founder bound, deletion execution is disabled fail-closed
    const founderAuthId = 'f0000000-0000-0000-0000-000000000001';
    query(`INSERT INTO auth.users (id, email) VALUES ('${founderAuthId}', 'founder-neg@example.com');`);
    query(`UPDATE public.users SET is_admin = true WHERE id = '${founderAuthId}';`);
    query(`INSERT INTO jaga_master_private.founder_identity (singleton, public_user_id, auth_user_id) VALUES (true, '${founderAuthId}', '${founderAuthId}');`);

    const delDisabledRes = queryJson(`SELECT jaga_master_delete_organization('${founderAuthId}', '${founderAuthId}', '${orgId}', 'Construction Corp', 'Test Deletion', gen_random_uuid(), 'preview-token');`);
    assert(delDisabledRes[0].jaga_master_delete_organization.success === false, 'jaga_master_delete_organization returns success = false');
    assert(delDisabledRes[0].jaga_master_delete_organization.code === 'PERMANENT_DELETION_DISABLED', 'jaga_master_delete_organization returns code = PERMANENT_DELETION_DISABLED');

    console.log('\n========================================================================');
    console.log(`ALL NEGATIVE SECURITY CHECKS PASSED: ${passedChecks}/${totalChecks} CHECKS VERIFIED!`);
    console.log('========================================================================\n');

    console.log('[Teardown] Stopping test cluster...');
    execSync(`"${path.join(pgBin, 'pg_ctl.exe')}" stop -D "${testDir}" -m fast`, { stdio: 'ignore' });
  } catch (err) {
    console.error('\nNEGATIVE TEST SUITE FAILED:', err.message);
    process.exit(1);
  } finally {
    clean();
  }
}

runSuite();
