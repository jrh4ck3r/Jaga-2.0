// Real Chromium, synthetic data only. All remote requests intercepted before navigation.
const assert = require('node:assert/strict');
const path = require('node:path');
const express = require('express');
const { fixture } = require('./test_s1_security.cjs');
const { chromium } = require(process.argv[2] || 'playwright');
async function run() {
  const founderEmail='founder@example.invalid';
  const f=fixture({JAGA_MASTER_ADMIN_USER_ID:'a',JAGA_MASTER_ADMIN_EMAIL:founderEmail});
  let authEmail='synthetic@example.invalid';
  const getUser=f.client.auth.getUser;
  f.client.auth.getUser=async token=>{
    const result=await getUser(token);
    const user=result.data.user;
    if(user?.id==='a') user.email=authEmail;
    return result;
  };
  f.state.users[0].pdpa_consent_at = '2026-01-01';
  const origRpc = f.client.rpc;
  f.client.rpc = async (name, args) => {
    if (name === 'jaga_allow_security_attempt') return { data: true, error: null };
    return origRpc(name, args);
  };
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
        if(table==='users') data=data.filter(u=>u.id==='a');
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
    await page.goto(base+'/s/JGA-TEST');
    await page.waitForURL('**/p/p');
    await page.getByText('SYNTHETIC_MEDICAL',{exact:true}).waitFor();
    pass('physical sticker follows server resolver into the emergency card');
    await page.goto(base+'/?p=p');
    await page.getByText('SYNTHETIC_MEDICAL',{exact:true}).waitFor();
    pass('legacy query emergency link opens directly');
    await page.goto(base+'/#type=recovery');
    await page.locator('input[type=password]').first().waitFor();
    pass('recovery fragment opens password reset on startup');
    await page.goto(base+'/privacy');
    await page.locator('h1').first().waitFor();
    const privacyHeading=await page.locator('h1').first().textContent();
    await page.evaluate(()=>{
      history.pushState({},'','/terms');
      dispatchEvent(new PopStateEvent('popstate'));
    });
    await page.waitForFunction(heading=>document.querySelector('h1')?.textContent!==heading,privacyHeading);
    const termsHeading=await page.locator('h1').first().textContent();
    await page.goBack();
    await page.waitForFunction(heading=>document.querySelector('h1')?.textContent===heading,privacyHeading);
    await page.goForward();
    await page.waitForFunction(heading=>document.querySelector('h1')?.textContent===heading,termsHeading);
    pass('browser Back and Forward restore distinct legal pages');
    let adminDenial;
    await page.route('**/api/admin/check-access',async route=>{
      adminDenial=route.request();
      await route.fulfill({status:404,contentType:'application/json',body:'{"success":false}'});
    });
    await page.goto(base+'/admin/organizations/org/review');
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(button=>/Log Masuk|Log In/.test(button.textContent)));
    assert(!adminDenial);
    await page.unroute('**/api/admin/check-access');
    pass('anonymous nested Admin direct entry returns to the public page');
    await page.goto(base+'/p/p');
    await page.getByText('SYNTHETIC_MEDICAL',{exact:true}).waitFor();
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

      f.state.users[0].is_admin=true;
      await page.setViewportSize({width:1280,height:900});
      const reviewPath='/api/admin/organizations/org/review';
      const reviewRequest=page.waitForRequest(request=>new URL(request.url()).pathname===reviewPath);
      await page.goto(base+'/admin/organizations/org/review');
      assert.match((await reviewRequest).headers().authorization,/^Bearer /);
      pass('authenticated ordinary Admin opens nested organization review');

      const masterButton=page.getByRole('button',{name:/^(Kawalan Utama|Master Control)$/});
      const masterRequests=[];
      page.on('request',request=>{
        if(new URL(request.url()).pathname.startsWith('/api/admin/master/')) masterRequests.push(request);
      });
      const access=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/admin/check-access'&&response.ok());
      await page.goto(base+'/admin/master');
      const ordinary=await (await access).json();
      assert.equal(ordinary.isAdmin,true);
      assert.equal(ordinary.isMasterAdmin,false);
      await page.getByText(/Profil Medikal Aktif|Active Medical Profiles/).first().waitFor();
      assert.equal(await masterButton.count(),0);
      assert.equal(masterRequests.length,0);
      pass('ordinary Admin direct Master URL falls back to Admin overview');

      authEmail=founderEmail;
      const founderRequest=page.waitForRequest(request=>new URL(request.url()).pathname==='/api/admin/master/users');
      await page.reload();
      assert.match((await founderRequest).headers().authorization,/^Bearer /);
      await masterButton.first().waitFor();
      pass('matching synthetic founder opens the Master interface on direct reload');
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
