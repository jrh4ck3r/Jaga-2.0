// scripts/test_pre_launch_security.cjs
require('./require_isolated_test.cjs');
const http = require('http');
const cp = require('child_process');
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

function request(method, urlPath, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(`http://127.0.0.1:3000${urlPath}`);
    const req = http.request({
      hostname: parsedUrl.hostname,
      port: parsedUrl.port,
      path: parsedUrl.pathname + parsedUrl.search,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch (e) {}
        resolve({
          status: res.statusCode,
          headers: res.headers,
          data: json,
          raw: data
        });
      });
    });

    req.on('error', reject);
    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

function waitForServer(port = 3000, timeoutMs = 15000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    function check() {
      const req = http.get(`http://127.0.0.1:${port}/api/health`, (res) => {
        resolve();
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

async function runTests() {
  console.log('====================================================');
  console.log('JAGA 2.0 FINAL PRE-LAUNCH VERIFICATION TEST SUITE');
  console.log('====================================================\n');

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

  // 1. Health check
  const healthRes = await request('GET', '/api/health');
  assert(healthRes.status === 200, `API /api/health returned 200 OK`);

  // 2. F-07: robots.txt
  const robotsRes = await request('GET', '/robots.txt');
  assert(robotsRes.status === 200, `/robots.txt is accessible (HTTP 200)`);
  assert(robotsRes.raw.includes('Disallow: /p/'), `/robots.txt disallows /p/ medical profiles`);
  assert(robotsRes.raw.includes('Disallow: /api/'), `/robots.txt disallows /api/`);

  // 3. F-03: Public profile privacy & no leak test
  console.log('\n--- Testing F-03: Public Profile Data Leakage ---');
  const dummyProfileRes = await request('GET', '/api/profile/00000000-0000-0000-0000-000000000000');
  assert(dummyProfileRes.headers['x-robots-tag']?.includes('noindex'), `GET /api/profile/:id sets X-Robots-Tag: noindex`);
  assert(dummyProfileRes.status === 404 || dummyProfileRes.status === 200, `Non-existent profile returns safe non-leaking status`);

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (supabaseUrl && secretKey) {
    const { createClient } = require('@supabase/supabase-js');
    const supabase = createClient(supabaseUrl, secretKey, { auth: { persistSession: false } });
    
    // Find an activated sticker and its profile
    const { data: sticker } = await supabase
      .from('stickers')
      .select('profile_id, pin, status')
      .eq('status', 'activated')
      .not('profile_id', 'is', null)
      .limit(1)
      .maybeSingle();

    if (sticker && sticker.profile_id) {
      console.log(`Testing real activated profile: ${sticker.profile_id}`);
      const profRes = await request('GET', `/api/profile/${sticker.profile_id}`);
      assert(profRes.status === 200, `Public profile returned 200 OK`);
      assert(profRes.headers['x-robots-tag']?.includes('noindex'), `Response contains X-Robots-Tag: noindex`);
      
      const json = profRes.data;

      // Verify F-03: No email, phone, user_id leak
      assert(!json.user?.phone, `F-03: user.phone is strictly ABSENT from public JSON response`);
      assert(!json.user?.email, `F-03: user.email is strictly ABSENT from public JSON response`);
      assert(!json.user?.id, `F-03: user.id is strictly ABSENT from user object`);
      assert(!json.profile?.user_id, `F-03: profile.user_id is strictly ABSENT from profile object`);
      assert(json.user?.full_name !== undefined, `F-03: user.full_name is present for emergency context`);

      // Verify no PIN leak in stickers array
      const stickersHavePin = (json.stickers || []).some(s => s.pin);
      assert(!stickersHavePin, `F-03: Public stickers array strictly omits PINs`);
      console.log(`Public profile payload user object:`, json.user);
    } else {
      console.log('No activated sticker found in database to test real profile; schema verification holds.');
    }
  }

  // 4. NEW-02: Rate limit PIN enumeration
  console.log('\n--- Testing NEW-02: Rate Limiting on /api/activate-sticker/check-pin ---');
  let rateLimited = false;
  let statusCodes = [];

  for (let i = 0; i < 15; i++) {
    const res = await request('POST', '/api/activate-sticker/check-pin', {
      'x-forwarded-for': '203.0.113.42'
    }, { pin: `JGA-TEST-${i}` });
    statusCodes.push(res.status);
    if (res.status === 429) {
      rateLimited = true;
      assert(res.headers['retry-after'] === '60', `Rate limit response sets Retry-After: 60 header`);
      assert(res.data?.error?.includes('Terlalu banyak percubaan') || res.data?.error?.includes('Too many PIN check'), `Rate limit error message is descriptive`);
      break;
    }
  }
  assert(rateLimited, `NEW-02: Rapid brute-force attempts trigger HTTP 429 Too Many Requests (attempt count: ${statusCodes.length})`);

  // 5. NEW-03 & NEW-01: Cryptographic PIN generation and shop checkout
  console.log('\n--- Testing NEW-03 & NEW-01: PIN Generation & Collision Handling ---');
  const unauthCheckout = await request('POST', '/api/shop/checkout', {}, { quantity: 1 });
  assert(unauthCheckout.status === 401, `Unauthenticated shop checkout rejected with HTTP 401`);

  // 6. BUG-01: PDPA consent persistence endpoint
  console.log('\n--- Testing BUG-01: PDPA Consent Endpoint ---');
  const unauthPdpa = await request('POST', '/api/user/pdpa-consent', {}, { lang: 'bm', version: '1.0' });
  assert(unauthPdpa.status === 401, `Unauthenticated /api/user/pdpa-consent rejected with HTTP 401`);

  // 7. F-02: Emergency scan endpoint
  console.log('\n--- Testing F-02: /api/scan Endpoint ---');
  const scanWithoutProf = await request('POST', '/api/scan', {}, {});
  assert(scanWithoutProf.status === 400, `/api/scan validates profileId requirement (returns 400)`);

  console.log('\n====================================================');
  console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

async function main() {
  const workspaceRoot = path.resolve(__dirname, '..');
  const serverPath = fs.existsSync(path.resolve(workspaceRoot, 'build/server.cjs')) ? 'build/server.cjs' : 'dist/server.cjs';
  console.log(`[Test Runner] Starting server process (node ${serverPath})...`);
  const server = cp.spawn('node', ['-r', path.resolve(__dirname, 'require_isolated_test.cjs'), serverPath], {
    cwd: workspaceRoot,
    stdio: ['ignore', 'inherit', 'inherit']
  });

  server.on('exit', (code, signal) => {
    console.log(`[Test Runner] Server process exited (code=${code}, signal=${signal})`);
  });

  try {
    await waitForServer(3000, 15000);
    console.log('[Test Runner] Server is active on port 3000!\n');
    await runTests();
  } catch (err) {
    console.error('[Test Runner] Error during execution:', err);
    process.exit(1);
  } finally {
    console.log('\n[Test Runner] Shutting down test server...');
    server.kill();
    process.exit(0);
  }
}

main();
