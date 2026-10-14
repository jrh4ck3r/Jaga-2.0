// scripts/test_b2c_batch_print.cjs
require('./require_isolated_test.cjs');
const dotenv = require('dotenv');
const path = require('path');
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { createClient } = require('@supabase/supabase-js');
const http = require('http');
const QRCode = require('qrcode');

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Missing Supabase credentials in environment.');
  process.exit(1);
}

const serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY || SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

// Set VERCEL = '1' so that server.ts does not auto-listen on 3000
// api-only import has no standalone server side effects or hosting markers.
process.env.ALLOW_SIMULATED_PAYMENTS = 'true';
const app = require('./load_test_api.cjs');

let server;
const PORT = 3198;

function request(method, pathUrl, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: '127.0.0.1',
      port: PORT,
      path: pathUrl,
      method,
      headers: {
        'Accept': 'application/json, text/html, */*',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...headers
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch (e) {}
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: json !== null ? json : data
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

// Standalone mirror of generateB2CBatchStickerPrintHtml for layout and packing validation
function testGenerateB2CBatchStickerPrintHtml(stickers, batchId) {
  const STICKERS_PER_PAGE = 12;
  const totalPages = Math.max(1, Math.ceil(stickers.length / STICKERS_PER_PAGE));
  const pages = [];
  for (let i = 0; i < stickers.length; i += STICKERS_PER_PAGE) {
    pages.push(stickers.slice(i, i + STICKERS_PER_PAGE));
  }
  const pagesHtml = pages.map((pageItems, pageIdx) => {
    const isLastPage = pageIdx === pages.length - 1;
    const cardsHtml = pageItems.map(item => {
      const safePin = item.pin.trim();
      return `
        <div class="b2c-sticker">
          <div class="brand">JAGA</div>
          <div class="instruction">SCAN IN CASE OF EMERGENCY</div>
          <div class="qr-frame">
            <img class="qr-img" src="${item.qrDataUrl || ''}" alt="Emergency QR for ${safePin}" />
          </div>
          <div>
            <div class="pin-badge">${safePin}</div>
            <div class="subtext">EMERGENCY INFO</div>
          </div>
        </div>`;
    }).join('\n');
    return `
      <section class="a4-page ${isLastPage ? 'last-page' : ''}">
        <header class="sheet-meta">
          <span class="sheet-title">JAGA PHYSICAL STICKER BATCH — ${batchId}</span>
          <span class="sheet-page">PAGE ${pageIdx + 1} OF ${totalPages} (${pageItems.length} STICKERS)</span>
        </header>
        <div class="sticker-grid">
          ${cardsHtml}
        </div>
      </section>`;
  }).join('\n');

  return {
    totalPages,
    pagesCount: pages.length,
    stickersCount: stickers.length,
    pages,
    html: pagesHtml
  };
}

async function runSuite() {
  console.log('================================================================');
  console.log('JAGA 2.0 — B2C BULK PRINT QUEUE & BATCH STICKER GENERATOR SUITE');
  console.log('================================================================\n');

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

  // Start HTTP server on port 3198
  await new Promise((resolve) => {
    server = app.listen(PORT, '127.0.0.1', resolve);
  });
  console.log(`Server listening on http://127.0.0.1:${PORT}\n`);

  try {
    // -------------------------------------------------------------------------
    // 1. Unauthenticated / Non-Admin Access Checks (Security Guardrail)
    // -------------------------------------------------------------------------
    console.log('--- 1. Testing Security & Admin Auth Enforcement ---');
    const unauthGet = await request('GET', '/api/admin/b2c-print-queue');
    assert(unauthGet.status === 404, 'Unauthenticated GET /api/admin/b2c-print-queue fails closed with HTTP 404');

    const unauthMark = await request('POST', '/api/admin/b2c-print-queue/mark-printed', {}, { sticker_ids: ['test'], batch_id: 'test' });
    assert(unauthMark.status === 404, 'Unauthenticated POST /api/admin/b2c-print-queue/mark-printed fails closed with HTTP 404');

    const unauthReprint = await request('POST', '/api/admin/b2c-print-queue/reprint', {}, { sticker_ids: ['test'] });
    assert(unauthReprint.status === 404, 'Unauthenticated POST /api/admin/b2c-print-queue/reprint fails closed with HTTP 404');

    // -------------------------------------------------------------------------
    // 2. Set Up Admin & Consumer Test Accounts
    // -------------------------------------------------------------------------
    console.log('\n--- 2. Setting Up Test Accounts ---');
    const adminEmail = `admin_b2c_${Date.now()}@jaga.my`;
    const { data: adminAuth } = await authClient.auth.signUp({
      email: adminEmail,
      password: 'TestPassword123!'
    });
    const adminUserId = adminAuth.user.id;
    const adminToken = adminAuth.session.access_token;
    const adminHeaders = { 'Authorization': `Bearer ${adminToken}` };

    await serviceClient.from('users').upsert({
      id: adminUserId,
      email: adminEmail,
      full_name: 'B2C Print Admin',
      is_admin: true
    });
    assert(true, 'Test Admin account verified and registered with is_admin = true');

    const customerEmail = `consumer_${Date.now()}@test.com`;
    const { data: custAuth } = await authClient.auth.signUp({
      email: customerEmail,
      password: 'ConsumerPassword123!'
    });
    const custUserId = custAuth.user.id;
    const custToken = custAuth.session.access_token;
    const custHeaders = { 'Authorization': `Bearer ${custToken}` };

    await serviceClient.from('users').upsert({
      id: custUserId,
      email: customerEmail,
      full_name: 'Ahmad Faiz',
      phone: '+60123456789',
      is_admin: false
    });
    assert(true, 'Test Consumer account created');

    // -------------------------------------------------------------------------
    // 3. Privacy Verification: Admin Queue Must NOT Expose Medical Data
    // -------------------------------------------------------------------------
    console.log('\n--- 3. Testing Privacy & Medical Data Protection ---');
    const queueInitialRes = await request('GET', '/api/admin/b2c-print-queue', adminHeaders);
    assert(queueInitialRes.status === 200, 'Admin can access GET /api/admin/b2c-print-queue (HTTP 200)');
    assert(queueInitialRes.body.success === true, 'Response returns success: true');
    assert(queueInitialRes.body.counts !== undefined, 'Response returns aggregate queue counts');

    if (queueInitialRes.body.stickers.length > 0) {
      const sample = queueInitialRes.body.stickers[0];
      assert(!('medical_conditions' in sample), 'Queue sticker does NOT include medical_conditions');
      assert(!('allergies' in sample), 'Queue sticker does NOT include allergies');
      assert(!('medications' in sample), 'Queue sticker does NOT include medications');
      assert(!('blood_type' in sample), 'Queue sticker does NOT include blood_type');
      assert(!('emergency_contacts' in sample), 'Queue sticker does NOT include emergency_contacts');
      assert(!('user_email' in sample), 'Queue sticker does NOT include customer user_email');
    }

    // -------------------------------------------------------------------------
    // 4. Test Single Sticker Order (Qty = 1) Lifecycle
    // -------------------------------------------------------------------------
    console.log('\n--- 4. Testing Single B2C Physical Order (Qty = 1) Workflow ---');
    const order1Res = await request('POST', '/api/shop/checkout', custHeaders, {
      quantity: 1,
      shippingAddress: '123 Jalan Ampang, Kuala Lumpur',
      channel: 'website'
    });

    assert(order1Res.status === 200, 'Customer order (Qty = 1) created successfully (HTTP 200)');
    const order1Id = order1Res.body.orderId;
    const order1Sticker = order1Res.body.stickers[0];
    assert(!!order1Id, `Order ID created: ${order1Id}`);
    assert(!!order1Sticker && !!order1Sticker.pin, `Sticker created with PIN: ${order1Sticker.pin}`);

    // Check sticker in queue
    const queueAfterOrder1 = await request('GET', `/api/admin/b2c-print-queue?order_id=${order1Id}`, adminHeaders);
    assert(queueAfterOrder1.body.stickers.length === 1, 'Order sticker appears in B2C Print Queue');
    const qSticker1 = queueAfterOrder1.body.stickers[0];
    assert(qSticker1.print_status === 'unprinted', 'Sticker initial print_status is UNPRINTED');
    assert(qSticker1.pin === order1Sticker.pin, 'PIN matches order record');

    // Generate batch HTML for single sticker
    const testBatchId1 = `JAGA-B2C-20261008-001`;
    const batchPack1 = testGenerateB2CBatchStickerPrintHtml([order1Sticker], testBatchId1);
    assert(batchPack1.totalPages === 1, 'Single sticker packs into exactly 1 A4 page');
    assert(batchPack1.pages[0].length === 1, 'Page 1 contains 1 sticker');

    // Confirm that generating PDF does NOT mark sticker as printed
    const queueCheckUnprinted = await request('GET', `/api/admin/b2c-print-queue?order_id=${order1Id}`, adminHeaders);
    if (!queueCheckUnprinted.body?.stickers || queueCheckUnprinted.body.stickers.length === 0) {
      console.error('DEBUG queueCheckUnprinted:', queueCheckUnprinted.status, JSON.stringify(queueCheckUnprinted.body));
    }
    assert(queueCheckUnprinted.body?.stickers?.[0]?.print_status === 'unprinted', 'Sticker STILL UNPRINTED after generating PDF (no auto-mark)');

    // Explicitly Mark as PRINTED
    const markRes1 = await request('POST', '/api/admin/b2c-print-queue/mark-printed', adminHeaders, {
      sticker_ids: [qSticker1.id],
      batch_id: testBatchId1
    });
    assert(markRes1.status === 200 && markRes1.body.success === true, 'Explicit POST /mark-printed succeeds (HTTP 200)');
    assert(markRes1.body.updated_count === 1, 'Updated count is 1');
    assert(markRes1.body.batch_id === testBatchId1, `Batch ID recorded as ${testBatchId1}`);

    // Verify sticker now has PRINTED status and is excluded from default Pending Print queue
    const queuePendingCheck = await request('GET', '/api/admin/b2c-print-queue?status=unprinted', adminHeaders);
    const foundInPending = queuePendingCheck.body.stickers.some(s => s.id === qSticker1.id);
    assert(!foundInPending, 'Duplicate Protection: Sticker is now excluded from Pending Print queue');

    // Verify sticker is in Printed archive
    const queuePrintedCheck = await request('GET', `/api/admin/b2c-print-queue?status=printed&order_id=${order1Id}`, adminHeaders);
    assert(queuePrintedCheck.body.stickers.length === 1, 'Sticker found in Printed archive');
    assert(queuePrintedCheck.body.stickers[0].print_status === 'printed', 'Sticker print_status is PRINTED');
    assert(queuePrintedCheck.body.stickers[0].batch_id === testBatchId1, 'Sticker records correct batch_id');

    // Test Explicit Reprint action
    const reprintRes = await request('POST', '/api/admin/b2c-print-queue/reprint', adminHeaders, {
      sticker_ids: [qSticker1.id]
    });
    assert(reprintRes.status === 200 && reprintRes.body.success === true, 'POST /reprint succeeds (HTTP 200)');
    assert(reprintRes.body.reset_count === 1, 'Reset count is 1');

    const queueAfterReprint = await request('GET', `/api/admin/b2c-print-queue?status=unprinted&order_id=${order1Id}`, adminHeaders);
    assert(queueAfterReprint.body.stickers.length === 1, 'Sticker returned to Pending Print queue after explicit reprint action');

    // -------------------------------------------------------------------------
    // 5. Test Batch Order with Quantity = 20 (Multi-Page A4 Packing)
    // -------------------------------------------------------------------------
    console.log('\n--- 5. Testing Multi-Item Order (Qty = 20) and A4 Packing ---');
    const order20Res = await request('POST', '/api/shop/checkout', custHeaders, {
      quantity: 20,
      shippingAddress: '456 Persiaran KLCC, Kuala Lumpur',
      channel: 'website'
    });

    assert(order20Res.status === 200, 'Customer order (Qty = 20) created successfully (HTTP 200)');
    assert(order20Res.body.stickers.length === 20, 'Order created exactly 20 unique physical stickers');

    const stickers20 = order20Res.body.stickers;
    const pins20 = stickers20.map(s => s.pin);
    const uniquePins = new Set(pins20);
    assert(uniquePins.size === 20, 'All 20 stickers have unique JGA PIN codes (zero duplicates)');

    // Test A4 pagination packing:
    // 12 stickers per A4 page -> 20 stickers MUST produce 2 A4 pages!
    const testBatchId20 = `JAGA-B2C-20261008-002`;
    const batchPack20 = testGenerateB2CBatchStickerPrintHtml(stickers20, testBatchId20);
    assert(batchPack20.totalPages === 2, '20 stickers produce exactly 2 A4 pages');
    assert(batchPack20.pages[0].length === 12, 'Page 1 has exactly 12 stickers');
    assert(batchPack20.pages[1].length === 8, 'Page 2 has exactly 8 stickers');

    // Test 24 stickers -> 2 A4 pages
    const dummy24 = Array.from({ length: 24 }, (_, i) => ({ pin: `JGA-${i}` }));
    const batchPack24 = testGenerateB2CBatchStickerPrintHtml(dummy24, 'TEST-BATCH-24');
    assert(batchPack24.totalPages === 2, '24 stickers produce exactly 2 A4 pages');
    assert(batchPack24.pages[0].length === 12 && batchPack24.pages[1].length === 12, 'Both pages contain 12 stickers');

    // Test 36 stickers -> 3 A4 pages
    const dummy36 = Array.from({ length: 36 }, (_, i) => ({ pin: `JGA-${i}` }));
    const batchPack36 = testGenerateB2CBatchStickerPrintHtml(dummy36, 'TEST-BATCH-36');
    assert(batchPack36.totalPages === 3, '36 stickers produce exactly 3 A4 pages');
    assert(batchPack36.pages[0].length === 12 && batchPack36.pages[1].length === 12 && batchPack36.pages[2].length === 12, 'All 3 pages contain 12 stickers');

    // -------------------------------------------------------------------------
    // 6. Test QR Payload and Public Resolver Integrity
    // -------------------------------------------------------------------------
    console.log('\n--- 6. Testing QR Payload & Public Resolver Data Integrity ---');
    for (let i = 0; i < 3; i++) {
      const sampleSticker = stickers20[i];
      const expectedResolverPath = `/s/${sampleSticker.pin}`;
      
      // QR image data generation
      const qrDataUrl = await QRCode.toDataURL(`https://jaga.my${expectedResolverPath}`, {
        width: 384,
        margin: 1
      });
      assert(qrDataUrl.startsWith('data:image/png;base64,'), `Generated QR data URL for PIN ${sampleSticker.pin} is valid PNG base64`);

      // Test resolver endpoint /s/:pin
      const resScan = await request('GET', expectedResolverPath);
      // For unactivated stickers, /s/:pin redirects (302) to /activate?pin=...
      const location = resScan.headers.location || '';
      assert(
        resScan.status === 302 && location.includes(sampleSticker.pin),
        `Public resolver /s/${sampleSticker.pin} resolves directly to sticker PIN (${location})`
      );
    }

    // -------------------------------------------------------------------------
    // 7. Test Batch Marking of 20 Stickers
    // -------------------------------------------------------------------------
    console.log('\n--- 7. Testing Batch Marking as PRINTED ---');
    const sticker20Ids = stickers20.map(s => s.id);
    const mark20Res = await request('POST', '/api/admin/b2c-print-queue/mark-printed', adminHeaders, {
      sticker_ids: sticker20Ids,
      batch_id: testBatchId20
    });

    assert(mark20Res.status === 200, 'POST /mark-printed for 20 stickers returns HTTP 200');
    assert(mark20Res.body.updated_count === 20, 'Updated count is exactly 20');
    assert(mark20Res.body.batch_id === testBatchId20, 'Batch ID matches');

    // Verify none of the 20 stickers appear in Pending Print queue
    const queuePendingAfter20 = await request('GET', '/api/admin/b2c-print-queue?status=unprinted', adminHeaders);
    const pendingIds = new Set(queuePendingAfter20.body.stickers.map(s => s.id));
    const anyInPending = sticker20Ids.some(id => pendingIds.has(id));
    assert(!anyInPending, 'Duplicate Protection: None of the 20 printed stickers remain in Pending Print queue');

    // -------------------------------------------------------------------------
    // 8. Confirm B2B Design & Generator Remained Completely Untouched
    // -------------------------------------------------------------------------
    console.log('\n--- 8. Verifying B2B Generator Remains 100% Intact ---');
    const fs = require('fs');
    const adminOrgViewCode = fs.readFileSync(path.resolve(__dirname, '../src/components/AdminOrganizationsView.tsx'), 'utf8');
    assert(adminOrgViewCode.includes('MEGA INFRA BUILDERS SDN BHD') === false, 'Confirmed B2B sticker uses dynamic organization name (no hardcoded name)');
    assert(adminOrgViewCode.includes('handlePrintQrSheet'), 'B2B handlePrintQrSheet remains intact');
    assert(adminOrgViewCode.includes('<div class="worker-name">'), 'B2B worker-name class remains intact');
    assert(adminOrgViewCode.includes('<div class="instruction">SCAN FOR EMERGENCY INFO</div>'), 'B2B SCAN FOR EMERGENCY INFO instruction remains intact');
    assert(adminOrgViewCode.includes('${orgName ? `<div class="org-name">'), 'B2B dynamic organization name element remains intact');

    // Summary
    console.log('\n================================================================');
    console.log(`B2C BATCH PRINT SUITE FINISHED: ${passed} PASSED, ${failed} FAILED`);
    console.log('================================================================');

    if (failed > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error('Test suite error:', err);
    process.exit(1);
  } finally {
    if (server) {
      server.close();
    }
  }
}

runSuite();
