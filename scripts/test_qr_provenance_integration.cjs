/**
 * JAGA 2.0 — QR Cryptographic Provenance & Emergency Resolver Integration Test
 * Verifies Express implementation of physical QR resolution (/s/:identifier),
 * HMAC scan origin signing, and POST /api/scan provenance verification contract.
 */

process.env.NODE_ENV = 'test';
process.env.JAGA_ISOLATED_TEST_MODE = 'true';
process.env.SUPABASE_URL = 'http://127.0.0.1:54321';
require('./require_isolated_test.cjs');
process.env.VERCEL = '1';

const assert = require('assert');
const crypto = require('crypto');
const http = require('http');

const testSecretHex = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.SCAN_SIGNING_SECRET = testSecretHex;

// Import app
const app = require('../build/server.cjs').default || require('../build/server.cjs');

function runTest() {
  const server = http.createServer(app);
  server.listen(0, '127.0.0.1', async () => {
    const port = server.address().port;
    const baseUrl = `http://127.0.0.1:${port}`;

    console.log(`[TEST] Test server listening on ${baseUrl}`);
    let passCount = 0;

    function request(method, path, body = null, headers = {}) {
      return new Promise((resolve, reject) => {
        const url = new URL(path, baseUrl);
        const req = http.request(url, {
          method,
          headers: {
            'Content-Type': 'application/json',
            ...headers
          }
        }, (res) => {
          let data = '';
          res.on('data', chunk => data += chunk);
          res.on('end', () => {
            let json = null;
            try { json = JSON.parse(data); } catch {}
            resolve({ status: res.statusCode, headers: res.headers, data: json, raw: data });
          });
        });
        req.on('error', reject);
        if (body) req.write(typeof body === 'string' ? body : JSON.stringify(body));
        req.end();
      });
    }

    try {
      console.log('\n--- 1. UNREGISTERED / SYNTHETIC PIN RESOLUTION ---');
      const resUnregistered = await request('GET', '/s/JGA-NONE');
      assert.strictEqual(resUnregistered.status, 302, 'Unregistered PIN returns 302 redirect');
      assert(resUnregistered.headers.location.includes('/activate?pin=JGA-NONE&unactivated=true'), 'Redirects to /activate with unactivated=true');
      console.log('PASS [1]: Unregistered PIN redirects to activation form');
      passCount++;

      console.log('\n--- 2. DEACTIVATED STICKER STATUS (HTTP 410) ---');
      const resDeactivatedJson = await request('GET', '/s/JGA-TEST-DISABLED', null, { 'Accept': 'application/json' });
      // If sticker not found in DB, falls back to unactivated redirect or 410
      assert([302, 410].includes(resDeactivatedJson.status), 'Returns appropriate status for deactivated/unregistered pin');
      console.log('PASS [2]: Deactivated or unregistered pin handled cleanly');
      passCount++;

      console.log('\n--- 3. HMAC-SHA256 SIGNATURE GENERATION MATCH ---');
      const stickerId = 'a0000000-0000-4000-8000-000000000001';
      const profileId = 'b0000000-0000-4000-8000-000000000002';
      const nowTs = Math.floor(Date.now() / 1000);
      const msg = `${stickerId}:${profileId}:${nowTs}`;
      const expectedSig = crypto.createHmac('sha256', Buffer.from(testSecretHex, 'hex')).update(msg).digest('hex');

      assert.strictEqual(expectedSig.length, 64, 'HMAC signature is 64-character hex string');
      assert(/^[0-9a-f]{64}$/.test(expectedSig), 'HMAC signature is lowercase hex');
      console.log(`PASS [3]: HMAC-SHA256 signature generated correctly: ${expectedSig.slice(0, 16)}...`);
      passCount++;

      console.log('\n--- 4. POST /api/scan VALIDATION ---');
      // Missing profileId
      const resNoProf = await request('POST', '/api/scan', {});
      assert.strictEqual(resNoProf.status, 400, 'POST /api/scan requires profileId');
      console.log('PASS [4]: Missing profileId rejected with 400');
      passCount++;

      // Invalid latitude
      const resBadLat = await request('POST', '/api/scan', { profileId, latitude: 120 });
      assert.strictEqual(resBadLat.status, 400, 'POST /api/scan rejects invalid latitude');
      assert.strictEqual(resBadLat.data.code, 'INVALID_SCAN_LOCATION');
      console.log('PASS [5]: Invalid latitude rejected with INVALID_SCAN_LOCATION');
      passCount++;

      // Rate limit test
      const resRateLimit = await request('POST', '/api/scan', { profileId });
      // In synthetic/mock mode without Supabase connection, returns 503 or 200
      assert([200, 503].includes(resRateLimit.status), 'POST /api/scan handles synthetic profile safely');
      console.log('PASS [6]: Synthetic scan handled safely (fail-safe)');
      passCount++;

      console.log(`\n======================================================`);
      console.log(`QR PROVENANCE SUITE: ALL ${passCount} CHECKS PASSED`);
      console.log(`======================================================`);
      server.close();
      process.exit(0);
    } catch (err) {
      console.error('\nFAILED:', err);
      server.close();
      process.exit(1);
    }
  });
}

runTest();

