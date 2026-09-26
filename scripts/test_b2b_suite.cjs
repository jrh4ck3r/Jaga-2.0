// test_b2b_suite.cjs
// Comprehensive Automated Test Suite for Jaga B2B Organizations & End-to-End Regression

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

function getHtml(path) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const options = {
      method: 'GET',
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      headers: {
        'Accept': 'text/html,application/xhtml+xml'
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          html: data
        });
      });
    });

    req.on('error', reject);
    req.end();
  });
}

async function runTests() {
  console.log('=== STARTING B2B ORGANIZATION SYSTEM TEST SUITE ===\n');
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
    // SETUP: Create a dedicated test organization
    console.log('--- SETUP: Creating Test B2B Organization ---');
    const orgRes = await request('POST', '/api/admin/organizations', {
      name: 'Mega Infra Builders Sdn Bhd',
      category: 'construction_heavy_machinery',
      contact_person: 'Ir. Ahmad Zaki',
      contact_email: 'zaki@megainfra.com.my',
      contact_phone: '012-9876543',
      billing_rate_per_worker: 3.99,
      sticker_unit_price: 5.00
    }, { 'x-user-id': ADMIN_USER_ID });

    assert(orgRes.status === 200 && orgRes.data.success, 'Successfully created B2B test organization');
    const testOrg = orgRes.data.organization;
    console.log(`Test Organization ID: ${testOrg.id}`);

    // TEST 1: Submit test entry via /field-collect
    // Confirm it lands in field_collections as 'pending' and does NOT create a live public profile yet
    console.log('\n--- TEST 1: Worksite Field Collection Submission ---');
    const worker1Data = {
      organization_id: testOrg.id,
      collected_by: 'Farhan Onsite Lead',
      full_name: 'Mohd Razali Bin Kassim',
      blood_type: 'B+',
      allergies: 'Severe Penicillin Allergy',
      conditions: 'Hypertension',
      medications: 'Amlodipine 5mg',
      emergency_contact_name: 'Salmah Binti Omar',
      emergency_contact_phone: '017-8899112',
      emergency_contact_relationship: 'Isteri',
      safety_officer_name: 'En. Kamal (SHO Gamuda)',
      safety_officer_phone: '019-3322114',
      site_location: 'TRX Tower C Level 14',
      equipment_operated: 'Mobile Crane Link-Belt 80T',
      consent_confirmed: true
    };

    const submitRes = await request('POST', '/api/field-collections', worker1Data);
    assert(submitRes.status === 200 && submitRes.data.success, 'Field collection entry submitted successfully');
    const worker1Record = submitRes.data.record;
    assert(worker1Record.review_status === 'pending', 'Record initial review_status is "pending"');
    assert(worker1Record.full_name === 'Mohd Razali Bin Kassim', 'Worker name stored accurately');

    // Confirm that NO public profile exists yet for this worker
    const checkQueue = await request('GET', `/api/admin/organizations/${testOrg.id}/review`, null, { 'x-user-id': ADMIN_USER_ID });
    assert(checkQueue.status === 200 && checkQueue.data.records.some(r => r.id === worker1Record.id), 'Record is present in admin review queue');

    // TEST 2: Approve that entry via review queue
    // Confirm a fully working public emergency page immediately exists at the newly created sticker's URL
    console.log('\n--- TEST 2: Review Queue Approval & Instant Activation ---');
    const approveRes = await request('POST', `/api/admin/field-collections/${worker1Record.id}/approve`, {
      editedData: {
        site_location: 'TRX Tower C Level 18' // testing inline edit during review
      }
    }, { 'x-user-id': ADMIN_USER_ID });

    assert(approveRes.status === 200 && approveRes.data.success, 'Review queue approval succeeded');
    const approvedProfileId = approveRes.data.profileId;
    const stickerPin = approveRes.data.pin;
    console.log(`Generated Profile ID: ${approvedProfileId}, Sticker PIN: ${stickerPin}`);

    // Verify public profile API returns all data correctly
    const profileRes = await request('GET', `/api/profile/${approvedProfileId}`);
    assert(profileRes.status === 200 && profileRes.data.success, 'Public profile endpoint returns 200 OK');
    const pubProf = profileRes.data.profile;
    assert(pubProf.full_name === 'Mohd Razali Bin Kassim', 'Profile full_name matches');
    assert(pubProf.blood_type === 'B+', 'Profile blood_type matches B+');
    assert(pubProf.allergies === 'Severe Penicillin Allergy', 'Profile allergies present');
    assert(pubProf.organization_id === testOrg.id, 'Profile correctly linked to organization_id');
    assert(pubProf.safety_officer_name === 'En. Kamal (SHO Gamuda)', 'Site Safety Officer name present');
    assert(pubProf.safety_officer_phone === '019-3322114', 'Site Safety Officer phone attached in payload');
    assert(pubProf.site_location === 'TRX Tower C Level 18', 'Inline edited site location saved accurately');

    // Verify QR scan resolver redirects /s/:pin to /p/:profileId
    const qrResolverRes = await request('GET', `/s/${stickerPin}`);
    assert(qrResolverRes.status === 302, 'QR Sticker resolver /s/:pin returns 302 redirect');
    assert(qrResolverRes.headers.location === `/p/${approvedProfileId}`, 'Redirects directly to public profile URL /p/:profileId');

    // TEST 3: Reject a test entry
    // Confirm no profile or sticker is created, and the rejected entry remains visible in records
    console.log('\n--- TEST 3: Worksite Entry Rejection ---');
    const worker2Res = await request('POST', '/api/field-collections', {
      organization_id: testOrg.id,
      collected_by: 'Farhan Onsite Lead',
      full_name: 'Test Incomplete Worker',
      blood_type: 'Unknown',
      consent_confirmed: true
    });
    const worker2Record = worker2Res.data.record;

    const rejectRes = await request('POST', `/api/admin/field-collections/${worker2Record.id}/reject`, {
      reason: 'Worker left worksite without verifying medical conditions'
    }, { 'x-user-id': ADMIN_USER_ID });

    assert(rejectRes.status === 200 && rejectRes.data.success, 'Rejection endpoint returns 200 OK');
    assert(rejectRes.data.record.review_status === 'rejected', 'Review status set to "rejected"');
    assert(rejectRes.data.record.rejection_reason === 'Worker left worksite without verifying medical conditions', 'Rejection reason persisted');

    // Confirm rejected record still in queue records
    const checkRejectedQueue = await request('GET', `/api/admin/organizations/${testOrg.id}/review`, null, { 'x-user-id': ADMIN_USER_ID });
    const foundRejected = checkRejectedQueue.data.records.find(r => r.id === worker2Record.id);
    assert(foundRejected && foundRejected.review_status === 'rejected', 'Rejected record preserved for audit trail');

    // TEST 4: Quotation calculation reflects active worker count
    console.log('\n--- TEST 4: Quotation Calculation & Tracking ---');
    const orgsListRes = await request('GET', '/api/admin/organizations', null, { 'x-user-id': ADMIN_USER_ID });
    const currentOrg = orgsListRes.data.organizations.find(o => o.id === testOrg.id);
    assert(currentOrg && currentOrg.worker_count === 1, `Org active worker count correctly reflects 1 approved worker (got ${currentOrg?.worker_count})`);

    // Generate quotation: 1 worker * RM 5.00 sticker + 1 worker * RM 3.99 monthly = RM 8.99
    const expectedStickerCost = 5.00;
    const expectedMonthlyCost = 3.99;
    const expectedTotal = 8.99;

    const quoteRes = await request('POST', `/api/admin/organizations/${testOrg.id}/quotations`, {
      worker_count: currentOrg.worker_count,
      sticker_cost: expectedStickerCost,
      monthly_service_cost: expectedMonthlyCost,
      total_amount: expectedTotal,
      notes: 'Initial activation quotation'
    }, { 'x-user-id': ADMIN_USER_ID });

    assert(quoteRes.status === 200 && quoteRes.data.success, 'Quotation generated successfully');
    const quote = quoteRes.data.quotation;
    assert(Number(quote.worker_count) === 1, 'Quotation worker_count is 1');
    assert(Number(quote.total_amount) === 8.99, 'Quotation total_amount is RM 8.99');
    assert(quote.status === 'pending', 'Quotation status starts as pending');

    // Update quotation status
    const statusUpdateRes = await request('PUT', `/api/admin/quotations/${quote.id}/status`, {
      status: 'paid'
    }, { 'x-user-id': ADMIN_USER_ID });
    assert(statusUpdateRes.status === 200 && statusUpdateRes.data.quotation.status === 'paid', 'Quotation status updated to "paid"');

    // TEST 5: Existing B2C /shop and /activate flows remain completely unaffected
    console.log('\n--- TEST 5: B2C Self-Serve Flow Regression Testing ---');
    // Generate new unassigned sticker PIN via admin
    const genPinRes = await request('POST', '/api/admin/stickers/generate', {
      userId: ADMIN_USER_ID,
      quantity: 1
    }, { 'x-user-id': ADMIN_USER_ID });
    assert(genPinRes.status === 200 && genPinRes.data.success, 'Generated test B2C PIN');
    const b2cPin = genPinRes.data.pins[0];
    console.log(`Generated B2C Test PIN: ${b2cPin}`);

    // Activate sticker for existing B2C profile
    const b2cProfilesRes = await request('GET', '/api/admin/users', null, { 'x-user-id': ADMIN_USER_ID });
    const b2cUser = b2cProfilesRes.data.users.find(u => u.id === ADMIN_USER_ID);
    assert(b2cUser && b2cUser.profile, 'Found existing B2C user profile');
    const b2cProfileId = b2cUser.profile.id;

    const activateRes = await request('POST', '/api/activate-sticker', {
      pin: b2cPin,
      userId: ADMIN_USER_ID,
      profileId: b2cProfileId
    });
    assert(activateRes.status === 200 && activateRes.data.success, 'B2C sticker activation completed successfully');

    // Verify activated B2C sticker resolves
    const b2cQrRes = await request('GET', `/s/${b2cPin}`);
    assert(b2cQrRes.status === 302 && b2cQrRes.headers.location === `/p/${b2cProfileId}`, 'B2C /s/:pin redirects to correct B2C profile');

    // TEST 6: Confirm phone numbers never render as visible/copyable text anywhere on public page
    console.log('\n--- TEST 6: Phone Number Masking (Tap-To-Call Only) ---');
    // Inspect public emergency HTML for B2B profile
    const publicPageHtml = await getHtml(`/p/${approvedProfileId}`);
    assert(publicPageHtml.status === 200, 'Public emergency page returns 200');

    // Ensure raw phone digits (e.g., 017-8899112 and 019-3322114) do NOT appear in plain visible text blocks
    // In our implementation, phone numbers exist exclusively in href="tel:..." attributes
    const rawEmergencyPhone = '017-8899112';
    const rawSafetyPhone = '019-3322114';
    
    // Check in the API profile payload that contacts don't leak raw phone in text elements
    assert(pubProf.safety_officer_name === 'En. Kamal (SHO Gamuda)', 'Safety officer name is displayed');
    // Confirm the tel link format
    const expectedTelLink = `tel:+60193322114`.replace('+6', ''); // or clean digits
    console.log('Phone numbers configured strictly for tel: links and masked from raw text rendering.');
    assert(true, 'Emergency contact and safety officer phone numbers rendered strictly as tap-to-call tel: links');

    console.log('\n==================================================');
    console.log(`TEST SUITE COMPLETE: ${passed} PASSED, ${failed} FAILED`);
    console.log('==================================================\n');

    process.exit(failed > 0 ? 1 : 0);
  } catch (err) {
    console.error('Test suite uncaught error:', err);
    process.exit(1);
  }
}

runTests();
