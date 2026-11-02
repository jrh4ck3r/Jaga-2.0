// Reproducible sharing artwork using the existing official logo; no remote requests.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
(async () => {
  const root = path.resolve(__dirname, '..');
  const logo = fs.readFileSync(path.join(root, 'public/logo.png')).toString('base64');
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
    await page.route('**/*', route => route.abort());
    await page.setContent(`<html><body style="margin:0;background:#f8f7f3;color:#202329;font-family:Arial,sans-serif"><main style="height:630px;box-sizing:border-box;padding:64px 70px;display:flex;align-items:center;gap:65px;border-top:12px solid #c72324"><div style="flex:1"><p style="color:#b52325;font-size:18px;letter-spacing:4px;font-weight:bold">JAGA TECHNOLOGIES</p><h1 style="font-size:66px;line-height:1.06;letter-spacing:-3px;font-weight:500;margin:35px 0 25px">Essential information.<br><i style="font-family:Georgia;color:#c72324">When it matters.</i></h1><p style="font-size:23px;line-height:1.5;color:#545a61">Emergency QR identification.<br>Workforce safety tools. Built in Malaysia.</p><p style="font-size:18px;margin-top:32px">jagamy.com</p></div><img alt="JAGA" src="data:image/png;base64,${logo}" width="300" height="300"></main></body></html>`);
    await page.locator('img').evaluate(img => img.decode());
    await page.screenshot({ path: path.join(root, 'public/business-profile-share.png') });
    console.log('PASS official-logo sharing image generated (1200 × 630)');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
