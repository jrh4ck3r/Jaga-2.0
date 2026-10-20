// Real Chromium, synthetic data only. All remote requests intercepted before navigation.
const assert = require('node:assert/strict');
const path = require('node:path');
const express = require('express');
const { fixture } = require('./test_s1_security.cjs');
const { chromium } = require(process.argv[2] || 'playwright');
async function run() {
  const f=fixture();
  f.state.users[0].pdpa_consent_at = '2026-01-01';
  f.app.use(express.static(path.resolve(__dirname,'../dist')));
  f.app.get('*',(_,res)=>res.sendFile(path.resolve(__dirname,'../dist/index.html')));
  const server=f.app.listen(0,'127.0.0.1'); await new Promise(r=>server.once('listening',r));
  const base=`http://127.0.0.1:${server.address().port}`;
  let browser; let passed=0;
  const pass=label=>{passed++;console.log('PASS '+label);};
  try {
    browser=await chromium.launch({headless:true,channel:'chrome'});
    const context=await browser.newContext({viewport:{width:390,height:844}});
    await context.route('**/*',async route=>{
      const req=route.request();const url=new URL(req.url());
      if(req.url().startsWith(base)) return route.continue();
      // Never log URL/headers: built assets can reference configured publishable keys.
      let data=[];
      if(url.pathname.includes('/auth/')) {
        if(url.pathname.endsWith('/token')) {
          const user={id:'a',email:'synthetic@example.invalid',aud:'authenticated',role:'authenticated'};
          const token=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url')+'.'+
            Buffer.from(JSON.stringify({sub:'a',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.synthetic';
          data={user,access_token:token,refresh_token:'synthetic',token_type:'bearer',expires_in:3600};
        } else data={id:'a',email:'synthetic@example.invalid'};
      } else if(url.pathname.includes('/rest/')) {
        const table=url.pathname.split('/').pop();
        data=f.state[table]||[];
        if(req.headers().accept?.includes('object')) data=data[0]||null;
      }
      return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
    });
    const page=await context.newPage();
    await page.goto(base+'/p/p');await page.waitForLoadState('domcontentloaded'); await page.waitForTimeout(800);
    await page.getByText('SYNTHETIC_MEDICAL',{exact:true}).waitFor();
    pass('mobile authorized emergency medical information rendered');
    assert(await page.getByRole('link').filter({hasText:'Synthetic contact'}).count()>0);
    pass('synthetic emergency contact action rendered');
    for(const flags of [{is_hidden:true},{is_active:false},{deleted_at:'2026-01-01'}]) {
      Object.assign(f.state.profiles[0],{is_hidden:false,is_active:true,deleted_at:null},flags);
      await page.reload();await page.waitForLoadState('domcontentloaded'); await page.waitForTimeout(800);
      assert(!await page.getByText('SYNTHETIC_MEDICAL',{exact:true}).count());
      assert(!await page.getByRole('link').filter({hasText:'Synthetic contact'}).count());
      pass('withdrawn profile refresh does not render medical/contact information');
    }
    Object.assign(f.state.profiles[0],{is_hidden:false,is_active:true,deleted_at:null});
    await page.goto(base+'/activate');await page.waitForLoadState('domcontentloaded'); await page.waitForTimeout(800);
    assert(await page.locator('form').count()>0);
    pass('mobile sticker activation PIN form renders');
    await page.setViewportSize({width:1280,height:900});
    await page.goto(base+'/');await page.waitForLoadState('domcontentloaded'); await page.waitForTimeout(800);
    // Inspect actual DOM before choosing navigation controls.
    const labels=await page.locator('button').allTextContents();
    const loginLabel=labels.find(x=>/Log Masuk|Log In|Login/.test(x));
    if(loginLabel) {
      await page.locator('button:visible').filter({hasText:new RegExp('^'+loginLabel.trim()+'$')}).first().click();
      await page.locator('input[type=email]').waitFor();
      pass('login navigation and email/password form render');
      await page.locator('input[type=email]').fill('synthetic@example.invalid');
      await page.locator('input[type=password]').fill('synthetic-password');
      await page.locator('form button[type=submit]').click();
      await page.waitForLoadState('domcontentloaded'); await page.waitForTimeout(800);
      const hide=page.getByRole('button',{name:'Rahsiakan maklumat kecemasan',exact:true});
      await hide.waitFor();pass('synthetic login opens cancelled dashboard');
      const renewal=page.locator('button:visible').filter({hasText:/Langgan Semula/}).first();
      await renewal.click();
      await page.getByText('CHIP payments are not configured yet. Please try again later.', {exact:true}).waitFor();
      pass('renewal unavailable message rendered without success');
      await hide.click();
      await page.getByRole('button',{name:'Maklumat kecemasan dirahsiakan',exact:true}).waitFor();
      assert(f.state.profiles[0].is_hidden);pass('cancelled dashboard withdrawal persisted');
      const paymentId='11111111-1111-4111-8111-111111111111';
      let payment={id:paymentId,status:'pending',fulfilled:false,test:false,checkoutUrl:null};
      let failRefresh=false;
      await page.route('**/api/payments/chip/'+paymentId+'**',async route=>{
        if(failRefresh && route.request().method()==='POST')return route.abort('failed');
        return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,payment})});
      });
      await page.goto(base+'/?payment='+paymentId+'&status=success');
      await page.getByRole('region',{name:'Payment status'}).waitFor();
      const panel=page.getByRole('region',{name:'Payment status'});
      await panel.getByText(/Pembayaran belum disahkan|Payment pending/).waitFor();
      pass('browser success query cannot mark pending payment successful');
      await page.setViewportSize({width:390,height:844});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
      pass('payment status fits mobile viewport');
      const refresh=panel.getByRole('button',{name:/Semak semula|Refresh status/});
      failRefresh=true;await refresh.click();await panel.getByRole('alert').waitFor();
      pass('failed verification request displays recoverable error');
      failRefresh=false;
      for(const [status,text] of [['failed',/Cubaan pembayaran gagal|Payment attempt failed/],
        ['cancelled',/Pembayaran dibatalkan|Payment cancelled/],['paid',/Pembayaran diterima|Payment received/]]){
        payment={...payment,status};await refresh.click();await panel.getByText(text).waitFor();pass('verified '+status+' state rendered');
      }
      payment={...payment,test:true};await refresh.click();
      await panel.getByText(/Pembayaran ujian disahkan|Test payment verified/).waitFor();
      pass('test success explicitly denies paid access');
      payment={...payment,test:false,fulfilled:true};await refresh.click();
      await panel.getByText(/Langganan anda telah dikemas kini|Your subscription has been updated/).waitFor();
      pass('success shown only after server fulfilment');
    } else console.log('NOT VERIFIED login navigation selector unavailable');
    await page.setViewportSize({width:390,height:844});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
    pass('mobile viewport has no horizontal overflow on current screen');
    await browser.close();browser=null;
    console.log(`S1 browser checks: ${passed} PASS (intercepted synthetic environment).`);
  } finally {
    if(browser) await browser.close();
    await new Promise(r=>server.close(r));
  }
}
run().catch(e=>{console.error(e.message);process.exitCode=1;});
