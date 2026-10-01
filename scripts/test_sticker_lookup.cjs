// scripts/test_sticker_lookup.cjs
const http = require('http');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const BASE_URL = 'http://localhost:3000';
const ADMIN_USER_ID = '5a0674fb-e556-43b5-b752-e1f982577515'; // tharshannrao@gmail.com (is_admin = true)
const NON_ADMIN_USER_ID = '00000000-0000-0000-0000-000000000001';

const supabase = createClient(
  process.env.VITE_SUPABASE_URL || 'https://zcaanqfmmhdfulcbnbel.supabase.co',
  process.env.SUPABASE_SECRET_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY
);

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

async function runTests() {
  console.log('=== STARTING STICKER LOOKUP TEST SUITE ===\n');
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
    // 1. Non-admin request must return 404 (not redirect)
    console.log('Test 1: Non-admin protection');
    const nonAdminRes = await request('POST', '/api/admin/sticker-lookup', { pin: 'JGA-TEST' }, {
      'x-user-id': NON_ADMIN_USER_ID
    });
    assert(nonAdminRes.status === 404, `Non-admin receives 404 (got ${nonAdminRes.status})`);
    assert(nonAdminRes.data && nonAdminRes.data.success === false, `Error response indicates failure`);

    // Missing user header should also return 404
    const unauthRes = await request('POST', '/api/admin/sticker-lookup', { pin: 'JGA-TEST' });
    assert(unauthRes.status === 404, `Unauthenticated request receives 404 (got ${unauthRes.status})`);

    // 2. Lookup with non-existent PIN should return 404 with specific error message
    console.log('\nTest 2: Non-existent PIN lookup');
    const notFoundRes = await request('POST', '/api/admin/sticker-lookup', { pin: 'JGA-ZZZZ' }, {
      'x-user-id': ADMIN_USER_ID
    });
    assert(notFoundRes.status === 404, `Non-existent PIN returns 404 (got ${notFoundRes.status})`);
    assert(notFoundRes.data && notFoundRes.data.error === 'No sticker found for this PIN', `Error message is 'No sticker found for this PIN'`);

    // 3. Find an existing sticker in DB to test valid lookup
    console.log('\nTest 3: Query an existing sticker via admin stickers endpoint');
    const stickersListRes = await request('GET', '/api/admin/stickers', null, {
      'x-user-id': ADMIN_USER_ID
    });
    assert(stickersListRes.status === 200, `Admin stickers list returned 200`);
    
    if (stickersListRes.data && stickersListRes.data.stickers && stickersListRes.data.stickers.length > 0) {
      const sampleSticker = stickersListRes.data.stickers[0];
      const samplePin = sampleSticker.pin;
      console.log(`Found sample sticker PIN: ${samplePin}`);

      // Test 3a: Standard PIN lookup
      const foundRes = await request('POST', '/api/admin/sticker-lookup', { pin: samplePin }, {
        'x-user-id': ADMIN_USER_ID
      });
      assert(foundRes.status === 200, `Found sticker returns 200`);
      assert(foundRes.data.sticker && foundRes.data.sticker.pin === samplePin, `Returned sticker matches PIN`);
      assert(!!foundRes.data.qrScanUrl, `Response includes qrScanUrl: ${foundRes.data.qrScanUrl}`);
      assert(foundRes.data.sticker.status !== undefined, `Sticker status is present: ${foundRes.data.sticker.status}`);

      // Test 3b: Case-insensitivity and trim whitespace
      const lowercaseTrimmed = `  ${samplePin.toLowerCase()}  `;
      const caseRes = await request('POST', '/api/admin/sticker-lookup', { pin: lowercaseTrimmed }, {
        'x-user-id': ADMIN_USER_ID
      });
      assert(caseRes.status === 200, `Lookup with lowercase & whitespace returns 200`);
      assert(caseRes.data.sticker && caseRes.data.sticker.pin === samplePin, `Normalized PIN correctly matched`);

      // Test 3c: Without dash (e.g. "4K9W" or "JGA4K9W")
      const withoutDash = samplePin.replace('JGA-', '');
      const noDashRes = await request('POST', '/api/admin/sticker-lookup', { pin: withoutDash }, {
        'x-user-id': ADMIN_USER_ID
      });
      assert(noDashRes.status === 200, `Lookup without 'JGA-' prefix returns 200`);
      assert(noDashRes.data.sticker && noDashRes.data.sticker.pin === samplePin, `Normalized 4-char PIN correctly matched`);

      const jgaNoDash = samplePin.replace('-', '');
      const jgaNoDashRes = await request('POST', '/api/admin/sticker-lookup', { pin: jgaNoDash }, {
        'x-user-id': ADMIN_USER_ID
      });
      assert(jgaNoDashRes.status === 200, `Lookup with 'JGA' but without dash returns 200`);
      assert(jgaNoDashRes.data.sticker && jgaNoDashRes.data.sticker.pin === samplePin, `Normalized JGAXXXX PIN correctly matched`);
    } else {
      console.log('Skipping sample sticker lookups: no stickers in database');
    }

    // 4. Test organization workers endpoint for worker QR support
    console.log('\nTest 4: Organization workers endpoint');
    const orgsRes = await request('GET', '/api/admin/organizations', null, {
      'x-user-id': ADMIN_USER_ID
    });
    if (orgsRes.status === 200 && orgsRes.data.organizations && orgsRes.data.organizations.length > 0) {
      const orgId = orgsRes.data.organizations[0].id;
      const workersRes = await request('GET', `/api/admin/organizations/${orgId}/workers`, null, {
        'x-user-id': ADMIN_USER_ID
      });
      assert(workersRes.status === 200, `GET /api/admin/organizations/${orgId}/workers returns 200`);
      assert(Array.isArray(workersRes.data.workers), `Returned workers list is an array`);
      console.log(`Org ${orgId} has ${workersRes.data.workers.length} workers`);
    }

    // 5. Test Audit Trail Log in DB
    console.log('\nTest 5: Audit log verification in sticker_lookup_audit table');
    const { data: auditRows, error: auditErr } = await supabase
      .from('sticker_lookup_audit')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(5);

    if (auditErr) {
      console.error('Audit query error:', auditErr);
      failed++;
    } else {
      assert(auditRows && auditRows.length > 0, `Found ${auditRows ? auditRows.length : 0} rows in sticker_lookup_audit`);
      const latest = auditRows[0];
      console.log(`Latest audit entry: Admin ${latest.admin_user_id} searched PIN '${latest.searched_pin}', found: ${latest.found}, at: ${latest.created_at}`);
      assert(latest.searched_pin !== undefined, `Audit row records searched_pin: ${latest.searched_pin}`);
      assert(latest.found !== undefined, `Audit row records found boolean: ${latest.found}`);
    }

    // 6. Test Rate Limiting
    console.log('\nTest 6: Rate limiting (30 lookups per minute limit)');
    let rateLimited = false;
    for (let i = 0; i < 35; i++) {
      const res = await request('POST', '/api/admin/sticker-lookup', { pin: `JGA-TEST-${i}` }, {
        'x-user-id': ADMIN_USER_ID
      });
      if (res.status === 429) {
        rateLimited = true;
        assert(res.data.error.includes('Kadar carian melebihi had') || res.data.error.includes('Rate limit exceeded'), `Rate limit response is 429: ${res.data.error}`);
        break;
      }
    }
    assert(rateLimited, `Rate limit triggered after exceeding 30 requests in a minute`);

  } catch (err) {
    console.error('Unexpected test error:', err);
    failed++;
  }

  console.log(`\n=== TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===`);
  process.exit(failed > 0 ? 1 : 0);
}

runTests();
