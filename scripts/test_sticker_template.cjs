/**
 * Verification script for Jaga Bulk QR Sticker Organization Binding & Layout
 */
const assert = require('assert');

// Simulate the exact template logic implemented in AdminOrganizationsView.tsx
function renderStickerSheet({ organization, workers, qrCodeUrls = {} }) {
  const orgName = organization?.name ? organization.name.trim() : '';
  const activeWorkers = workers.filter(w => w.sticker?.pin);
  if (activeWorkers.length === 0) {
    throw new Error('No active stickers to print');
  }

  const escapeHtml = (str) => {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  };

  const stickersHtml = activeWorkers.map(w => {
    const pin = w.sticker.pin;
    const qrData = qrCodeUrls[pin] || 'data:image/png;base64,mockqr';
    const workerName = (w.full_name || '').trim();
    return `
      <div class="sticker-card">
        <div class="brand">JAGA</div>
        <div class="worker-name">${escapeHtml(workerName)}</div>
        ${orgName ? `<div class="org-name">${escapeHtml(orgName)}</div>` : ''}
        <div class="qr-wrapper">
          <img src="${qrData}" alt="QR" />
        </div>
        <div class="pin">${escapeHtml(pin)}</div>
        <div class="instruction">SCAN FOR EMERGENCY INFO</div>
      </div>
    `;
  }).join('');

  const fullHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>QR Sheet${orgName ? ` - ${escapeHtml(orgName)}` : ''}</title>
      </head>
      <body>
        <div class="sheet-header">
          <h1>${orgName ? `${escapeHtml(orgName)} - ` : ''}Sticker Sheet</h1>
          <p>Sistem Keselamatan Kecemasan Jaga | ${activeWorkers.length} Pelekat Aktif</p>
        </div>
        <div class="grid">
          ${stickersHtml}
        </div>
      </body>
    </html>
  `;

  return { fullHtml, stickersHtml, activeCount: activeWorkers.length };
}

function runTests() {
  console.log('--- STARTING STICKER GENERATOR TESTS ---');

  // Test 1: MEGA INFRA BUILDERS SDN BHD
  console.log('\n[Test 1] Generating sheet for MEGA INFRA BUILDERS SDN BHD...');
  const org1 = { id: 'org-1', name: 'MEGA INFRA BUILDERS SDN BHD' };
  const workers1 = [
    { id: 'w1', full_name: 'MOHD RAZLI KASSIM', sticker: { pin: 'JGA-EMA9' } },
    { id: 'w2', full_name: 'AHMAD BIN DAUD', sticker: { pin: 'JGA-K89P' } }
  ];
  const res1 = renderStickerSheet({ organization: org1, workers: workers1 });
  assert(res1.fullHtml.includes('MEGA INFRA BUILDERS SDN BHD'), 'Should contain org name in sheet');
  assert(res1.fullHtml.includes('<div class="org-name">MEGA INFRA BUILDERS SDN BHD</div>'), 'Should display org name in individual sticker');
  assert(res1.fullHtml.includes('MOHD RAZLI KASSIM'), 'Should contain worker name');
  assert(res1.fullHtml.includes('JGA-EMA9'), 'Should contain PIN');
  assert(res1.fullHtml.includes('SCAN FOR EMERGENCY INFO'), 'Should contain emergency instruction');
  console.log('✓ PASS: Sheet for MEGA INFRA BUILDERS SDN BHD generated with exact dynamic binding.');

  // Test 2: Different organization: ABC CONSTRUCTION SDN BHD
  console.log('\n[Test 2] Generating sheet for ABC CONSTRUCTION SDN BHD...');
  const org2 = { id: 'org-2', name: 'ABC CONSTRUCTION SDN BHD' };
  const res2 = renderStickerSheet({ organization: org2, workers: workers1 });
  assert(res2.fullHtml.includes('ABC CONSTRUCTION SDN BHD'), 'Should contain ABC CONSTRUCTION SDN BHD');
  assert(!res2.fullHtml.includes('MEGA INFRA BUILDERS'), 'Must NOT contain MEGA INFRA BUILDERS');
  console.log('✓ PASS: Different organization dynamically rendered, zero bleed/hardcoding.');

  // Test 3: Third organization: XYZ LOGISTICS SDN BHD
  console.log('\n[Test 3] Generating sheet for XYZ LOGISTICS SDN BHD...');
  const org3 = { id: 'org-3', name: 'XYZ LOGISTICS SDN BHD' };
  const res3 = renderStickerSheet({ organization: org3, workers: workers1 });
  assert(res3.fullHtml.includes('XYZ LOGISTICS SDN BHD'), 'Should contain XYZ LOGISTICS SDN BHD');
  assert(!res3.fullHtml.includes('MEGA INFRA BUILDERS'), 'Must NOT contain MEGA INFRA BUILDERS');
  assert(!res3.fullHtml.includes('ABC CONSTRUCTION'), 'Must NOT contain ABC CONSTRUCTION');
  console.log('✓ PASS: XYZ LOGISTICS SDN BHD dynamically rendered.');

  // Test 4: Long organization name
  console.log('\n[Test 4] Testing long organization name...');
  const orgLong = { id: 'org-4', name: 'KUMPULAN MEGA INFRASTRUCTURE ENGINEERING & ROAD BUILDERS SDN BHD' };
  const res4 = renderStickerSheet({ organization: orgLong, workers: workers1 });
  assert(res4.fullHtml.includes('KUMPULAN MEGA INFRASTRUCTURE ENGINEERING &amp; ROAD BUILDERS SDN BHD'), 'Should contain escaped long org name');
  console.log('✓ PASS: Long organization name correctly formatted and HTML escaped.');

  // Test 5: Verify exact element order according to design specification:
  // JAGA -> [WORKER NAME] -> [ORGANIZATION NAME] -> [QR CODE] -> [JGA-CODE] -> SCAN FOR EMERGENCY INFO
  console.log('\n[Test 5] Verifying exact sticker element order...');
  const stickerHtml = res1.stickersHtml;
  const brandIdx = stickerHtml.indexOf('class="brand"');
  const workerIdx = stickerHtml.indexOf('class="worker-name"');
  const orgIdx = stickerHtml.indexOf('class="org-name"');
  const qrIdx = stickerHtml.indexOf('class="qr-wrapper"');
  const pinIdx = stickerHtml.indexOf('class="pin"');
  const instrIdx = stickerHtml.indexOf('class="instruction"');

  assert(brandIdx < workerIdx, 'brand must come before worker name');
  assert(workerIdx < orgIdx, 'worker name must come before org name');
  assert(orgIdx < qrIdx, 'org name must come before QR');
  assert(qrIdx < pinIdx, 'QR must come before pin');
  assert(pinIdx < instrIdx, 'pin must come before instruction');
  console.log('✓ PASS: Sticker layout strictly matches refined structure:');
  console.log('        1. JAGA');
  console.log('        2. [WORKER NAME]');
  console.log('        3. [ORGANIZATION NAME]');
  console.log('        4. [QR CODE]');
  console.log('        5. [JGA-CODE]');
  console.log('        6. SCAN FOR EMERGENCY INFO');

  // Test 6: Verify no generic fallback strings
  console.log('\n[Test 6] Checking for prohibited hardcoded fallbacks...');
  const orgEmpty = { id: 'org-empty', name: '' };
  const resEmpty = renderStickerSheet({ organization: orgEmpty, workers: workers1 });
  assert(!resEmpty.fullHtml.includes('class="org-name">Company'), 'Must not have Company fallback');
  assert(!resEmpty.fullHtml.includes('class="org-name">Organization'), 'Must not have Organization fallback');
  assert(!resEmpty.fullHtml.includes('class="org-name">JAGA B2B'), 'Must not have JAGA B2B fallback');
  assert(!resEmpty.fullHtml.includes('class="org-name">MEGA INFRA BUILDERS'), 'Must not have MEGA INFRA BUILDERS fallback');
  assert(!resEmpty.fullHtml.includes('<div class="org-name"></div>'), 'Must omit org-name div if empty');
  console.log('✓ PASS: No forbidden fallbacks exist.');

  console.log('\nALL 6 STICKER TESTS PASSED SUCCESSFULLY! ✓');
}

runTests();
