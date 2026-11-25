// Local rehearsal only. This is a synthetic gateway, not production routing.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { chromium } = require('playwright');
const { fixtureH } = require('./test_security_h_http.cjs');
const { exactArtifacts, sha } = require('./r0_1_catalog_checks.cjs');

const root = path.resolve(__dirname, '..');
const out = fs.mkdtempSync(path.join(root, 'output/stabilization/r0-2-cutover-'));
const manifest = fs.readFileSync(path.join(root, 'output/stabilization/checks-OhIFaF/package-source-sha256.json'));
assert.equal(sha(manifest), '7b79e5c3dfe77d8644272fa5dfdfb3751ccb2b7849f8ff7d08d9eb57062ee7fd');
for (const [file, hash] of Object.entries(JSON.parse(manifest))) {
  assert.equal(sha(fs.readFileSync(path.join(root, file))), hash, file);
}
exactArtifacts(root);
const dist = path.join(root, 'dist');
const index = path.join(dist, 'index.html');
const entry = fs.readFileSync(index, 'utf8').match(/src="(\/assets\/[^"]+\.js)"/)[1];
const approvalPath = /^\/api\/admin\/field-collections\/[^/]+\/approve$/;
const publicProfile = /^\/api\/profile\/[^/]+$/;
const orgErase = /^\/api\/admin\/master\/organizations\/[^/]+$/;

async function run() {
  const f = fixtureH();
  f.state.users[0].pdpa_consent_at = '2026-01-01T00:00:00Z';
  const org = crypto.randomUUID(), record = crypto.randomUUID();
  f.state.organizations = [{ id: org, status: 'active' }];
  f.state.field_collections = [{
    id: record, organization_id: org, full_name: 'Synthetic Worker', review_status: 'pending',
    consent_confirmed: true, contact_consent_confirmed: true, emergency_contact_name: 'Synthetic Contact',
    emergency_contact_phone: '+60111111111', safety_officer_phone: '+60111111112',
  }];
  const defaultRpc = f.client.rpc;
  f.client.rpc = async (name, args) => {
    if (name === 'jaga_qr_approve_inventory') {
      f.calls.push({ name, args });
      return { data: { success: true, profile_id: f.profile, sticker_id: f.sticker,
        pin: 'JGA-TEST', sticker_url: '/s/JGA-TEST' }, error: null };
    }
    if (name === 'approve_field_collection') throw Error('Legacy approval was invoked');
    return defaultRpc(name, args);
  };
  const app = express(), checks = [];
  let phase = 'raw', assetHits = 0, completed = false;
  const check = (ok, label) => {
    assert.ok(ok, label);
    checks.push(label);
    console.log('PASS ' + label);
  };
  app.get('/__r02/old.js', (_, res) => {
    assetHits++;
    res.set('Cache-Control', 'public, max-age=31536000, immutable').type('js').send(
      'window.oldRequest=(url,body)=>fetch(url,body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{}).then(r=>r.status);');
  });
  app.get('/__r02/old', (_, res) => res.set('Cache-Control', 'no-store').send(
    '<!doctype html><script src="/__r02/old.js"></script>'));
  app.get('/__r02/digital-link/:id', (req, res) => {
    if (req.params.id !== f.profile) return res.sendStatus(404);
    res.set('Cache-Control', 'no-store').send(
      '<!doctype html><button>Open digital emergency profile</button><p>Physical sticker? Rescan it.</p><output></output>' +
      '<script>document.querySelector("button").onclick=async()=>{const r=await fetch("/api/r02/digital/profile/"+location.pathname.split("/").pop());document.querySelector("output").textContent=String(r.status);};</script>');
  });
  app.use((req, res, next) => {
    if (phase === 'raw') return next();
    const route = req.path;
    if (req.method === 'DELETE' && orgErase.test(route)) return res.sendStatus(403);
    if (req.method === 'POST' && approvalPath.test(route) && phase !== 'live') {
      return res.set('Cache-Control', 'no-store').status(503).json({ code: 'APPROVAL_PAUSED' });
    }
    const declaresPhysical = req.headers['x-jaga-scan-origin'] !== undefined
      || req.headers['x-jaga-scan-context'] !== undefined;
    if ((req.method === 'GET' && publicProfile.test(route)) || (req.method === 'POST' && route === '/api/scan')) {
      res.set('Cache-Control', 'no-store');
      if (declaresPhysical) return next(); // H validates signature, binding and visibility.
      return res.status(428).json({ code: 'REOPEN_DIGITAL_OR_RESCAN_PHYSICAL' });
    }
    const digital = /^\/api\/r02\/digital(\/profile\/[^/]+|\/scan)$/.exec(route);
    if (digital) {
      res.set('Cache-Control', 'no-store');
      if (declaresPhysical || req.method !== (digital[1] === '/scan' ? 'POST' : 'GET')) return res.sendStatus(400);
      req.url = '/api' + digital[1];
    }
    next();
  });
  app.use(f.app);
  app.use(express.static(dist, { index: false }));
  app.get('/p/:id', (_, res) => res.set('Cache-Control', 'no-store').sendFile(index));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject));
  const port = server.address().port;
  const request = (url, options = {}) => fetch('http://127.0.0.1:' + port + url, {
    redirect: 'manual', ...options, headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  const approval = '/api/admin/field-collections/' + record + '/approve';
  const newApproval = { method: 'POST', headers: { Authorization: 'Bearer admin',
    'Idempotency-Key': crypto.randomUUID() }, body: JSON.stringify({ stickerId: f.sticker }) };
  const profile = '/api/profile/' + f.profile;
  const digital = '/api/r02/digital/profile/' + f.profile;
  const scanBody = { method: 'POST', body: JSON.stringify({ profileId: f.profile }) };
  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: [
      '--no-proxy-server', '--disable-background-networking',
      '--host-resolver-rules=MAP jagamy.test 127.0.0.1, MAP www.jagamy.test 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE localhost',
    ] });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const apex = 'http://jagamy.test:' + port, www = 'http://www.jagamy.test:' + port;
    const old = await context.newPage();
    await old.goto(apex + '/__r02/old');
    await old.waitForFunction(() => typeof window.oldRequest === 'function');
    const staleScan = () => old.evaluate(id => window.oldRequest('/api/scan', { profileId: id }), f.profile);
    check(await staleScan() === 200 && f.state.scans.at(-1).physical === false,
      'unmodified candidate classifies a proof-less legacy request as digital');

    phase = 'hold';
    const oldCount = f.state.scans.length;
    check(await old.evaluate(url => window.oldRequest(url), profile) === 428, 'already-open old tab receives no profile data');
    check(await staleScan() === 428 && f.state.scans.length === oldCount, 'already-open old tab cannot record a scan');
    const cached = await context.newPage(), previousAssetHits = assetHits;
    await cached.goto(apex + '/__r02/old');
    await cached.waitForFunction(() => typeof window.oldRequest === 'function');
    check(assetHits === previousAssetHits && await cached.evaluate(url => window.oldRequest(url), profile) === 428,
      'Chromium reused the immutable old asset and still received the stale-client denial');
    check((await request(approval, newApproval)).status === 503, 'approval paused while switching contracts');
    check((await request('/api/admin/master/organizations/' + org, { method: 'DELETE' })).status === 403,
      'organization erasure blocked by the containment gate');

    for (const [base, identifier] of [[apex, 'JGA-TEST'], [www, f.sticker]]) {
      const tab = await context.newPage();
      const scan = tab.waitForResponse(r => r.url().endsWith('/api/scan') && r.status() === 200);
      await tab.goto(base + '/s/' + identifier);
      await tab.waitForFunction(() => !location.hash && !!history.state?.jagaPhysicalScan?.proof);
      const response = await scan;
      check(response.request().headers()['x-jaga-scan-origin'] === 'physical'
        && f.state.scans.at(-1).physical === true, new URL(base).hostname + ' candidate browser preserves signed physical scan');
      await tab.close();
      const digitalTab = await context.newPage();
      await digitalTab.goto(base + '/__r02/digital-link/' + f.profile);
      const opened = digitalTab.waitForResponse(r => r.url().endsWith(digital));
      await digitalTab.getByRole('button', { name: 'Open digital emergency profile' }).click();
      await digitalTab.locator('output').filter({ hasText: '200' }).waitFor();
      check((await opened).status() === 200, new URL(base).hostname + ' intentional digital link opens independently');
      await digitalTab.close();
    }
    check((await request('/api/r02/digital/scan', scanBody)).status === 200 && f.state.scans.at(-1).physical === false,
      'explicit digital scan retains digital provenance');
    const signed = await request('/s/JGA-TEST');
    const headers = { 'X-Jaga-Scan-Origin': 'physical',
      'X-Jaga-Scan-Context': signed.headers.get('location').split('#jaga-scan=')[1] };
    check((await request(digital, { headers })).status === 400, 'physical proof cannot switch to the digital route');
    check((await request(profile, { headers: { ...headers, 'X-Jaga-Scan-Context': 'invalid' } })).status === 410,
      'invalid physical proof is denied');
    f.setFail(true);
    check((await request(profile, { headers })).status === 503, 'missing physical contract fails closed without digital fallback');
    f.setFail(false);

    phase = 'live';
    check((await request(approval, { ...newApproval, headers: { Authorization: 'Bearer admin' } })).status === 400,
      'stale approval without request ID is rejected');
    check((await request(approval, newApproval)).status === 200 && f.calls.at(-1).name === 'jaga_qr_approve_inventory'
      && f.calls.at(-1).args.p_sticker === f.sticker, 'new approval reaches only the inventory RPC');
    const owner = { Authorization: 'Bearer a' };
    check((await request('/api/profiles/user/a', { headers: owner })).status === 200
      && (await request('/api/profiles/user/b', { headers: owner })).status === 403, 'mobile owner profile route and cross-account denial remain reachable');
    check((await request('/api/activate-sticker', { method: 'POST', headers: owner,
      body: JSON.stringify({ pin: 'JGA-TEST', profileId: f.profile }) })).status === 402,
    'mobile activation reaches existing subscription check');
    const withdrawal = await request(profile + '/privacy', { method: 'PATCH', headers: owner,
      body: JSON.stringify({ is_hidden: true }) });
    check(withdrawal.status === 200 && f.state.profiles[0].is_hidden, 'cancelled owner can withdraw during cutover');
    check((await request(profile, { headers })).status === 410 && (await request(digital)).status !== 200
      && (await request('/api/scan', { ...scanBody, headers })).status === 410, 'withdrawal blocks physical and digital access and scan recording');
    phase = 'containment';
    check((await request(approval, newApproval)).status === 503
      && (await request(profile)).status === 428 && (await request(profile, { headers })).status === 410
      && (await request('/api/profiles/user/a', { headers: owner })).status === 200,
    'post-switch containment holds approval without reverting H or owner authorization');
    completed = true;
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
    fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify({
      checks, entry, entrySha256: sha(fs.readFileSync(path.join(dist, entry.slice(1)))),
      appManifestSha256: sha(manifest), completed,
      limitations: ['synthetic legacy JS', 'local aliases', 'prototype gate', 'mock persistence'],
    }, null, 2));
  }
}

console.log('Evidence: ' + out);
run().catch(error => { console.error(error); process.exitCode = 1; });
