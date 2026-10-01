// test_bug_chain.cjs
// Verification test script for B2B bug fixes:
// 1. Placeholder user -> profile -> sticker approval sequence
// 2. Organization page reload / review queue route (no Not Found)
// 3. Paid SMS Gateway routing to safety_officer_phone for B2B scans
// 4. B2C email alert behavior unchanged
// 5. 30-minute cooldown preservation

const http = require('http');

const BASE_URL = 'http://localhost:3000';
const ADMIN_USER_ID = '5a0674fb-e556-43b5-b752-e1f982577515'; // tharshannrao@gmail.com

function request(method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const options = {
      method,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      headers: {
        'Accept': 'application/json',
        ...headers
      }
    };

    let postData = null;
    if (body) {
      postData = JSON.stringify(body);
      options.headers['Content-Type'] = 'application/json';
      options.headers['Content-Length'] = Buffer.byteLength(postData);
    }

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(data);
        } catch (e) {
          json = data;
        }
        resolve({
          status: res.statusCode,
          headers: res.headers,
          data: json
        });
      });
    });

    req.on('error', reject);
    if (postData) req.write(postData);
    req.end();
  });
}

async function run() {
  console.log('=== B2B BUG CHAIN REGRESSION AND INTEGRATION TESTS ===\n');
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

  try {
    // 0. Setup: Ensure an organization exists
    console.log('--- Step 0: Ensure Test Organization Exists ---');
    const orgRes = await request('POST', '/api/admin/organizations', {
      name: 'Petronas Engineering Site Alpha',
      category: 'construction_heavy_machinery',
      contact_person: 'Encik Rosli',
      contact_email: 'rosli@petronas.com.my',
      contact_phone: '019-9988776',
      billing_rate_per_worker: 3.99,
      sticker_unit_price: 5.00
    }, { 'x-user-id': ADMIN_USER_ID });

    assert(orgRes.status === 200 && orgRes.data.success, 'Test organization registered');
    const org = orgRes.data.organization;
    console.log(`Organization ID: ${org.id}`);

    // 1. Validation Test: Confirm safety_officer_phone is strictly required
    console.log('\n--- Step 1: Validation - safety_officer_phone strictly required ---');
    const invalidSubmission = await request('POST', '/api/field-collections', {
      organization_id: org.id,
      collected_by: 'Field Staff Aiman',
      full_name: 'Pekerja Tanpa Safety Phone',
      consent_confirmed: true
      // missing safety_officer_phone
    });
    assert(invalidSubmission.status === 400 && !invalidSubmission.data.success, 'Rejected submission when safety_officer_phone is missing');

    // 2. Submit fresh field collection entry with worker_phone & safety_officer_phone
    console.log('\n--- Step 2: Submit Valid Field Collection Entry with Worker Phone ---');
    const testWorkerPhone = '012-7766554';
    const testSafetyPhone = '019-8877665';
    const validSubmission = await request('POST', '/api/field-collections', {
      organization_id: org.id,
      collected_by: 'Field Staff Aiman',
      full_name: 'Zulkifli Bin Mahmud',
      worker_phone: testWorkerPhone,
      blood_type: 'O+',
      allergies: 'Aspirin allergy',
      conditions: 'Asthma',
      medications: 'Ventolin inhaler',
      emergency_contact_name: 'Noraini Binti Ali',
      emergency_contact_phone: '013-1122334',
      emergency_contact_relationship: 'Isteri',
      safety_officer_name: 'Tuan Syahril (SHO)',
      safety_officer_phone: testSafetyPhone,
      site_location: 'Kerteh Gas Terminal Sector 4',
      equipment_operated: 'Hydraulic Excavator CAT 320',
      consent_confirmed: true
    });

    assert(validSubmission.status === 200 && validSubmission.data.success, 'Valid field collection entry submitted');
    const record = validSubmission.data.record;
    assert(record.review_status === 'pending', 'Record review_status is "pending"');
    assert(record.worker_phone === testWorkerPhone, 'Worker phone saved to field_collections record');
    assert(record.safety_officer_phone === testSafetyPhone, 'Safety officer phone saved to field_collections record');

    // 3. Approve entry - test root cause fix (placeholder user -> profile -> sticker)
    console.log('\n--- Step 3: Approve Entry (Root Cause Fix & Rollback Chain) ---');
    const approveRes = await request('POST', `/api/admin/field-collections/${record.id}/approve`, {
      editedData: {
        worker_phone: testWorkerPhone
      }
    }, { 'x-user-id': ADMIN_USER_ID });

    assert(approveRes.status === 200 && approveRes.data.success, 'Approval succeeded without foreign key / null user_id constraint error');
    const { profileId, stickerId, pin, stickerUrl } = approveRes.data;
    console.log(`Created Profile ID: ${profileId}, Sticker ID: ${stickerId}, PIN: ${pin}`);

    // Confirm resulting public emergency page URL works immediately
    const profileRes = await request('GET', `/api/profile/${profileId}`);
    assert(profileRes.status === 200 && profileRes.data.success, 'Public profile endpoint works immediately');
    const pubProf = profileRes.data.profile;
    assert(pubProf.full_name === 'Zulkifli Bin Mahmud', 'Profile full name matches');
    assert(pubProf.worker_phone === testWorkerPhone, 'Worker phone attached to public profile');
    assert(pubProf.safety_officer_phone === testSafetyPhone, 'Safety officer phone attached to public profile');
    assert(pubProf.user_id !== null, `Profile user_id is populated with placeholder user ID (${pubProf.user_id})`);

    // Confirm QR resolver /s/:pin redirects directly to /p/:profileId
    const qrRes = await request('GET', `/s/${pin}`);
    assert(qrRes.status === 302, 'QR sticker /s/:pin returns 302 redirect');
    assert(qrRes.headers.location === `/p/${profileId}`, 'Redirect location is /p/:profileId');

    // 4. Diagnose / Verify Organization page reload
    console.log('\n--- Step 4: Verify Organization Page Reload (No Not Found Error) ---');
    // Test admin route /api/admin/organizations/:id/review
    const reloadAdminRes = await request('GET', `/api/admin/organizations/${org.id}/review`, null, { 'x-user-id': ADMIN_USER_ID });
    assert(reloadAdminRes.status === 200 && reloadAdminRes.data.success, 'GET /api/admin/organizations/:id/review returns 200 OK');
    assert(reloadAdminRes.data.organization && reloadAdminRes.data.organization.id === org.id, 'Organization details returned in reload response');

    // Test alias route /api/organizations/:id/review
    const reloadAliasRes = await request('GET', `/api/organizations/${org.id}/review`, null, { 'x-user-id': ADMIN_USER_ID });
    assert(reloadAliasRes.status === 200 && reloadAliasRes.data.success, 'GET /api/organizations/:id/review alias returns 200 OK');

    // 5. Scan QR for B2B Profile: Confirm SMS routed to safety_officer_phone
    console.log('\n--- Step 5: B2B Scan Alert - SMS Gateway to Safety Officer Phone ---');
    const b2bScanRes = await request('POST', '/api/scan', {
      profileId: profileId,
      latitude: 4.5432,
      longitude: 103.4567,
      locationShared: true
    });

    assert(b2bScanRes.status === 200 && b2bScanRes.data.success, '/api/scan endpoint returns 200 OK');
    assert(b2bScanRes.data.alertSent === true, 'Alert was dispatched');
    assert(b2bScanRes.data.smsSent === true, 'Alert was sent via SMS (smsSent = true)');
    assert(b2bScanRes.data.emailSent === false, 'Alert was NOT sent via email for B2B (emailSent = false)');
    assert(b2bScanRes.data.channel === 'sms', 'Alert channel is "sms"');
    assert(b2bScanRes.data.recipient === testSafetyPhone, `SMS was routed to safety_officer_phone (${testSafetyPhone})`);

    // 6. Test 30-Minute Cooldown & Suppression
    console.log('\n--- Step 6: 30-Minute Cooldown & Rate Limiting Test ---');
    const cooldownScanRes = await request('POST', '/api/scan', {
      profileId: profileId,
      latitude: 4.5432,
      longitude: 103.4567,
      locationShared: true
    });

    assert(cooldownScanRes.status === 200 && cooldownScanRes.data.success, 'Immediate repeated scan returns 200 OK');
    assert(cooldownScanRes.data.cooldownActive === true, 'cooldownActive is true on repeated scan');
    assert(cooldownScanRes.data.alertSent === false, 'Outbound SMS suppressed by 30-minute cooldown');
    assert(cooldownScanRes.data.smsSent === false, 'smsSent is false during cooldown');

    // 7. Test B2C Alert Behavior: Email-based and completely unchanged
    console.log('\n--- Step 7: B2C Alert Behavior Regression Check ---');
    const usersRes = await request('GET', '/api/admin/users', null, { 'x-user-id': ADMIN_USER_ID });
    const b2cUser = usersRes.data.users.find(u => u.id === ADMIN_USER_ID);
    assert(b2cUser && b2cUser.profile, 'Found B2C admin user profile');
    const b2cProfileId = b2cUser.profile.id;

    const b2cScanRes = await request('POST', '/api/scan', {
      profileId: b2cProfileId
    });

    assert(b2cScanRes.status === 200 && b2cScanRes.data.success, 'B2C scan logged successfully');
    assert(b2cScanRes.data.smsSent === false, 'B2C scan does NOT send SMS (smsSent = false)');
    assert(b2cScanRes.data.channel === 'email' || b2cScanRes.data.channel === 'none', 'B2C scan channel remains email/none');

    console.log('\n==================================================');
    console.log(`BUG CHAIN VERIFICATION: ${passed} PASSED, ${failed} FAILED`);
    console.log('==================================================\n');

    process.exit(failed > 0 ? 1 : 0);
  } catch (err) {
    console.error('Fatal test error:', err);
    process.exit(1);
  }
}

run();
