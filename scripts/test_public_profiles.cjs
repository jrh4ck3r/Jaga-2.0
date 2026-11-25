// Built-asset browser checks. Static loopback fixture only; no application API/DB is started.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { chromium } = require('playwright');
const { buildSync } = require('esbuild');
const root = path.resolve(__dirname, '..');
let passed = 0;
function check(value, label) { assert.ok(value, label); console.log(`PASS ${++passed}: ${label}`); }

async function run() {
  const { createFounderVCard, escapeVCardText, foldVCardLine } = require('node:module').createRequire(__filename)(
    (() => {
      const target = path.join(root, 'tmp/public-profiles-vcard.cjs');
      fs.mkdirSync(path.dirname(target), { recursive: true });
      buildSync({ entryPoints: [path.join(root, 'src/publicProfiles/vcard.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: target });
      return target;
    })());
  const card = createFounderVCard();
  check(card.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\n') && card.endsWith('END:VCARD\r\n'), 'vCard 3.0 CRLF framing');
  check(card.includes('N:Rao;Tharshann;;;\r\n') && card.includes('FN:Tharshann Rao\r\n') && card.includes('TITLE:Founder & Proprietor'), 'structured importable identity');
  check(card.includes('TEL;TYPE=WORK,VOICE:+601171113184') && card.includes('EMAIL;TYPE=INTERNET,WORK:business@jagamy.com'), 'approved business contacts only');
  check(!/ADR:|BDAY:|UID:|MyKad/i.test(card), 'no address or private personal identifiers in vCard');
  assert.equal(escapeVCardText('A\\B;C,D\r\nTEL:injected'), 'A\\\\B\\;C\\,D\\nTEL:injected');
  check(true, 'delimiter escaping and property-injection protection');
  const unicode = 'NOTE:' + 'தமிழ் Melayu 中文 😀;'.repeat(25);
  const folded = foldVCardLine(unicode);
  check(folded.split('\r\n').every(line => Buffer.byteLength(line, 'utf8') <= 75) && folded.replace(/\r\n /g, '') === unicode, 'UTF-8 folding preserves names without splitting code points');

  const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  check(config.rewrites.some(r => r.source === '/s/(.*)' && (r.destination === '/api/index.ts' || r.destination === '/api')), 'existing emergency sticker rewrite preserved');
  for (const route of ['/company-profile', '/founder']) {
    check(config.rewrites.some(r => r.source === route && r.destination === `${route}/index.html`), `${route} has an explicit static rewrite`);
  }
  check(!/company-profile|\/founder/.test(fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8')), 'main navigation and existing application untouched');
  const publicFiles = fs.readdirSync(path.join(root, 'public'));
  for (const file of publicFiles.filter(file => /sitemap.*\.xml$/i.test(file))) {
    check(!/company-profile|\/founder/.test(fs.readFileSync(path.join(root, 'public', file), 'utf8')), 'unlisted pages absent from sitemap');
  }
  const app = express();
  // Mirror explicit production rewrites without loading backend credentials or .env.
  for (const route of ['/company-profile', '/founder']) app.get(route, (_, res) => res.sendFile(path.join(root, 'dist', route, 'index.html')));
  app.use(express.static(path.join(root, 'dist')));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const output = path.join(root, 'output/public-profiles');
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] });
    await context.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
    const page = await context.newPage();
    const requests = [], errors = [];
    page.on('request', request => requests.push(request.url()));
    page.on('pageerror', error => errors.push(error.message));
    for (const route of ['/company-profile', '/founder']) {
      const response = await page.goto(base + route); await page.waitForLoadState('networkidle');
      check(response.status() === 200, `${route} direct navigation`);
      const html = await response.text();
      check(html.indexOf('charset="UTF-8"') >= 0 && html.indexOf('charset="UTF-8"') < 1024, `${route} UTF-8 declaration stays at the start of HTML`);
      check(/name="robots" content="noindex, follow"/.test(html) && html.includes('property="og:title"') && html.includes(`https://jagamy.com${route}`), `${route} metadata available without JavaScript`);
      check((await page.title()).includes(route === '/founder' ? 'Tharshann Rao' : 'Company Profile'), `${route} specific title`);
      check(await page.locator('h1').count() === 1, `${route} independent semantic page`);
      await page.reload(); await page.waitForLoadState('networkidle');
      check(await page.locator('h1').isVisible(), `${route} survives browser refresh`);
      check(await page.locator('a[href^="https://wa.me/601171113184?"]').count() > 0 && await page.locator('a[href^="mailto:business@jagamy.com"]').count() > 0, `${route} correct business WhatsApp/email links`);
      await page.screenshot({ path: path.join(output, `${route.slice(1)}-desktop.png`), fullPage: true });
      if (route === '/company-profile') await page.screenshot({ path: path.join(output, 'company-profile-desktop-preview.png') });
      for (const width of [320, 390, 768]) {
        await page.setViewportSize({ width, height: 844 });
        check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${route} no horizontal overflow at ${width}px`);
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: path.join(output, `${route.slice(1)}-mobile.png`), fullPage: true });
      await page.emulateMedia({ media: 'print' });
      await page.pdf({ path: path.join(output, `${route.slice(1)}-print.pdf`), format: 'A4', preferCSSPageSize: true, printBackground: true });
      await page.emulateMedia({ media: 'screen', reducedMotion: 'reduce' });
      if (route === '/founder') {
        await page.locator('.qr-box img').waitFor();
        // Real download bytes, not a mocked click handler.
        const downloadPromise = page.waitForEvent('download');
        await page.getByRole('button', { name: 'Save contact' }).click();
        const download = await downloadPromise;
        await download.saveAs(path.join(output, download.suggestedFilename()));
        check(fs.readFileSync(path.join(output, download.suggestedFilename()), 'utf8') === card, 'downloaded vCard is byte-for-byte correct');
        await page.getByRole('button', { name: 'Copy business email' }).click();
        check(await page.evaluate(() => navigator.clipboard.readText()) === 'business@jagamy.com', 'copy email action works');
        await page.getByRole('button', { name: 'Copy card link' }).click();
        check(await page.evaluate(() => navigator.clipboard.readText()) === 'https://jagamy.com/founder', 'copy full HTTPS card link works');
        await page.context().grantPermissions([], { origin: base });
        await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('denied'); } } }));
        await page.getByRole('button', { name: 'Copy business telephone' }).click();
        check((await page.getByRole('status').textContent()).includes('Copy unavailable'), 'clipboard denial gives useful feedback');
        // Chromium BarcodeDetector is optional; independent QR decoder check runs below via existing Python tools.
        fs.writeFileSync(path.join(output, 'founder-qr.png'), Buffer.from((await page.locator('.qr-box img').getAttribute('src')).split(',')[1], 'base64'));
      }
      await page.setViewportSize({ width: 1440, height: 1000 });
      for (const suffix of ['/', '/index.html']) {
        await page.goto(base + route + suffix); await page.waitForLoadState('networkidle');
        check((await page.locator('h1').textContent()).includes(route === '/founder' ? 'Tharshann' : 'Essential information'), `${route}${suffix} resolves the same page`);
      }
    }
    check(!requests.some(url => /supabase|\/api\/|three-vendor|pdf-vendor|supabase-vendor|App-/.test(url)), 'neither page loads application, API, Supabase, WebGL or PDF engine');
    check(errors.length === 0, `no browser exceptions: ${errors.join('; ')}`);
    console.log(`PASS ${passed} checks. Screenshots, vCard and print PDFs: output/public-profiles`);
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
