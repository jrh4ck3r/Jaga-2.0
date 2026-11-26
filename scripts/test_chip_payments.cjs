// Mocked provider + transactional DB contract. No dotenv, Supabase or external traffic.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const vm = require('node:vm');
const path = require('node:path');
const express = require('express');
const { buildSync } = require('esbuild');
function load(file) {
  const code = buildSync({entryPoints:[path.join(__dirname,'..',file)],bundle:true,platform:'node',format:'cjs',packages:'external',write:false}).outputFiles[0].text;
  const context = {module:{exports:{}},require,Buffer,URL,AbortSignal,console,fetch,setTimeout,clearTimeout};
  vm.runInNewContext(code,context); return context.module.exports;
}
const lib = load('api/chipService.ts');
const {registerChipPayments} = load('api/chipPayments.ts');
const keys = crypto.generateKeyPairSync('rsa',{modulusLength:2048});
const ids = {user:crypto.randomUUID(),profile:crypto.randomUUID(),sticker:crypto.randomUUID(),brand:crypto.randomUUID(),other:crypto.randomUUID()};
const configured = {CHIP_MODE:'live',CHIP_API_KEY:'synthetic-only',CHIP_BRAND_ID:ids.brand,
  CHIP_WEBHOOK_VERIFY_SIGNATURE:'true',CHIP_WEBHOOK_PUBLIC_KEY:keys.publicKey.export({format:'pem',type:'spki'}).toString()};
function fixture(options={}) {
  const env={...configured,...options.env};
  const state={chip_payments:[],chip_webhook_events:[],profiles:[{id:ids.profile,user_id:ids.user,organization_id:null,deleted_at:null}],
    stickers:[{id:ids.sticker,pin:'JGA-TEST',status:'unclaimed',organization_id:null}],subscriptions:[]};
  const control={ready:true,failWrite:false,failRpc:false,failCreate:false,allowed:true,creates:0,grants:0,provider:new Map(),...options};
  const db={
    from(table) {
      let op='select',payload,filters=[],single=false,limit=Infinity;
      const q={select(){return q;},eq(k,v){filters.push(r=>r[k]===v);return q;},
        is(k,v){filters.push(r=>(r[k]??null)===v);return q;},in(k,v){filters.push(r=>v.includes(r[k]));return q;},
        order(){return q;},limit(n){limit=n;return q;},maybeSingle(){single=true;return q;},single(){single=true;return q;},
        insert(p){op='insert';payload=p;return q;},update(p){op='update';payload=p;return q;},
        then(resolve,reject){return Promise.resolve().then(()=>{
          let rows=state[table].filter(r=>filters.every(f=>f(r))).slice(0,limit);
          if(op!=='select'&&control.failWrite) return {data:null,error:{code:'db_failure'}};
          if(op==='insert'){
            const unique=table==='chip_payments'?'idempotency_key':'event_fingerprint';
            if(state[table].some(r=>r.environment===payload.environment&&r[unique]===payload[unique])) return {data:null,error:{code:'23505'}};
            const row={processed_at:null,chip_purchase_id:null,...structuredClone(payload)};
            state[table].push(row);rows=[row];
          }
          if(op==='update') rows.forEach(r=>Object.assign(r,structuredClone(payload)));
          return {data:structuredClone(single?rows[0]||null:rows),error:null};
        }).then(resolve,reject);}
      };return q;
    },
    async rpc(name,args){
      if(name==='jaga_chip_payment_capabilities') return control.ready?{data:{version:1,atomic_fulfilment:true}}:{error:{code:'PGRST202'}};
      assert.equal(name,'jaga_chip_reconcile_payment');
      if(control.failRpc) return {error:{code:'mock_transaction_rollback'}};
      // This is a contract double, NOT proof of live SQL atomicity.
      const p=state.chip_payments.find(r=>r.id===args.p_payment_id);
      p.chip_purchase_id=args.p_purchase_id;p.chip_status=args.p_status;
      if(args.p_status==='paid'&&!p.processed_at&&p.status!=='refunded'){
        p.status='paid';
        if(!args.p_is_test){
          let sub=state.subscriptions.find(s=>s.user_id===ids.user);
          if(!sub){sub={user_id:ids.user};state.subscriptions.push(sub);}
          sub.current_period_end=new Date(Math.max(Date.now(),Date.parse(sub.current_period_end)||0)+30*86400000).toISOString();
          sub.status='active';control.grants++;
          if(p.purpose==='activation') Object.assign(state.stickers[0],{status:'activated',profile_id:p.profile_id});
        }
        p.processed_at=new Date().toISOString();
      } else if(!p.processed_at) p.status=({error:'failed',cancelled:'cancelled',expired:'failed',refunded:'refunded'})[args.p_status]||'pending';
      if(args.p_status==='refunded')p.status='refunded';
      return {data:{success:true}};
    }
  };
  const provider={
    config:lib.chipConfig(configured),
    async create(input){control.creates++;if(control.failCreate)throw Error('mock timeout');
      const total = Array.isArray(input.products) && input.products[0]?.price ? Number(input.products[0].price) : 10000;
      const p={id:crypto.randomUUID(),reference:input.paymentId,brand_id:ids.brand,is_test:env.CHIP_MODE==='test',
        status:'created',purchase:{total,currency:'MYR'},checkout_url:'https://gate.chip-in.asia/test-checkout'};
      control.provider.set(p.id,p);return structuredClone(p);
    },
    async get(id){return structuredClone(control.provider.get(id));}
  };
  const app=express();app.use('/api/payments/chip/webhook',express.raw({type:'application/json'}));app.use(express.json());
  const router=express.Router();
  registerChipPayments(router,(req,res,next)=>{
    const token=req.get('Authorization');
    if(!token)return res.status(401).json({});
    req.user={id:token==='other'?ids.other:ids.user,pdpa_consent_at:control.noConsent?null:'2026-01-01'};
    req.authUser={id:req.user.id,email:'synthetic@example.invalid'};next();
  },{getDatabase:()=>db,privileged:()=>true,env:()=>env,allowAttempt:()=>control.allowed,
    service:config=>{provider.config=config;return provider;}});
  app.use('/api',router);
  return {app,state,control,env};
}
async function run(){
  let count=0;const check=(ok,label)=>{assert.ok(ok,label);count++;console.log('PASS '+label);};
  check(!lib.chipHealth({}).ready,'missing credentials fail closed');
  check(!lib.chipHealth({...configured,CHIP_WEBHOOK_VERIFY_SIGNATURE:'false'}).ready,'signature verification cannot be disabled');
  check(!lib.chipHealth({...configured,CHIP_API_BASE_URL:'https://evil.invalid/'}).ready,'API host cannot leak keys');
  for(const url of ['http://gate.chip-in.asia','https://gate.chip-in.asia.evil.invalid','https://user@gate.chip-in.asia'])check(!lib.safeCheckoutUrl(url),'unsafe hosted URL rejected');
  for(const status of [401,403,500]){
    const service=new lib.ChipService(lib.chipConfig(configured),async()=>({ok:false,status}));
    await assert.rejects(()=>service.get(ids.user),e=>e.http===503);count++;
  }
  let submitted;
  const service=new lib.ChipService(lib.chipConfig(configured),async(url,init)=>{
    submitted={url,init};return{ok:true,json:async()=>({id:ids.user})};
  });
  await service.create({paymentId:ids.user,email:'synthetic@example.invalid',returnUrl:'https://jagamy.com/'});
  const body=JSON.parse(submitted.init.body);
  check(body.purchase.products[0].price===10000&&body.purchase.currency==='MYR','provider receives exactly 10000 sen MYR');
  check(!('is_test'in body)&&!('success_callback'in body),'read-only mode omitted; registered webhook key only');
  check(submitted.init.signal&&submitted.init.redirect==='error','HTTP timeout and redirect denial configured');
  const f=fixture();const server=f.app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  const base=`http://127.0.0.1:${server.address().port}/api/payments/chip`;
  const request=async(method,suffix,body,token='owner')=>{
    const response=await fetch(base+suffix,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:token}:{})},
      ...(body?{body:JSON.stringify(body)}:{})});return{status:response.status,body:await response.json()};
  };
  const webhook=async(payload,forged=false)=>{
    const raw=JSON.stringify(payload),signature=crypto.sign('RSA-SHA256',Buffer.from(raw),keys.privateKey).toString('base64');
    const response=await fetch(base+'/webhook',{method:'POST',headers:{'Content-Type':'application/json','X-Signature':forged?'Zm9yZ2Vk':signature},body:raw});
    return response.status;
  };
  const input={purpose:'activation',profileId:ids.profile,pin:'TEST'};
  try{
    check((await request('POST','/checkout',input,null)).status===401,'unauthorized checkout denied');
    check((await request('POST','/checkout',{...input,amount:1})).status===400,'frontend price injection denied');
    f.control.noConsent=true;check((await request('POST','/checkout',input)).status===400,'missing consent denied');f.control.noConsent=false;
    f.env.CHIP_API_KEY='';check((await request('POST','/checkout',input)).status===503&&f.control.creates===0,'missing key does not create payments');f.env.CHIP_API_KEY=configured.CHIP_API_KEY;
    f.control.ready=false;check((await request('POST','/checkout',input)).body.code==='PAYMENT_DATABASE_NOT_READY'&&f.state.chip_payments.length===0,'missing atomic SQL blocks before charge');f.control.ready=true;
    check((await request('POST','/checkout',input,'other')).status===403,'foreign profile denied');
    f.state.profiles[0].organization_id=ids.other;check((await request('POST','/checkout',input)).status===403,'B2B profile denied');f.state.profiles[0].organization_id=null;
    f.control.allowed=false;check((await request('POST','/checkout',input)).status===429,'payment PIN guessing rate limited');f.control.allowed=true;
    const attempts=await Promise.all([request('POST','/checkout',input),request('POST','/checkout',input)]);
    check(attempts.every(r=>r.status===200)&&f.control.creates===1,'concurrent checkout creates one provider purchase');
    const row=f.state.chip_payments[0],purchase=f.control.provider.get(row.chip_purchase_id);
    check(row.amount_cents===10000&&row.status==='pending'&&f.control.grants===0,'pending payment grants no access');
    check((await request('GET',`/${row.id}`,null,'other')).status===404,'foreign payment status denied');
    const paid={...purchase,status:'paid',event_type:'purchase.paid'};
    check(await webhook(paid,true)===401&&f.state.chip_webhook_events.length===0,'forged signature writes nothing');
    check(await webhook({...paid,purchase:{total:1,currency:'MYR'}})===409,'wrong amount rejected');
    check(await webhook({...paid,purchase:{total:10000,currency:'USD'}})===409,'wrong currency rejected');
    check(await webhook({...paid,id:ids.other})===409,'wrong purchase ID rejected');
    check(await webhook({...paid,is_test:true})===409,'wrong environment rejected');
    check(await webhook({...paid,brand_id:ids.other})===409,'wrong brand rejected');
    purchase.status='error';check(await webhook({...purchase,event_type:'purchase.payment_failure'})===200&&row.status==='failed'&&f.control.grants===0,'failed attempt grants no access');
    purchase.status='cancelled';check(await webhook({...purchase,event_type:'purchase.cancelled'})===200&&row.status==='cancelled','verified cancellation recorded');
    purchase.status='paid';f.control.failRpc=true;
    check(await webhook(paid)===503&&f.control.grants===0,'transaction failure is recoverable and grants nothing');
    check(f.state.chip_webhook_events.some(e=>e.processing_status==='failed'),'authentic failure retained for retry');
    f.control.failRpc=false;
    check(await webhook(paid)===200&&f.control.grants===1&&row.processed_at,'valid callback completes activation via atomic contract');
    const period=f.state.subscriptions[0].current_period_end;
    await Promise.all([webhook(paid),webhook(paid)]);
    check(f.control.grants===1&&f.state.subscriptions[0].current_period_end===period,'duplicate/concurrent callbacks do not add periods');
    check(await webhook({...purchase,status:'error',event_type:'purchase.payment_failure'})===200&&row.status==='paid','out-of-order failure uses current provider state');
    const renewed=await request('POST','/checkout',{purpose:'renewal',profileId:ids.profile});
    check(renewed.status===200&&f.control.creates===2,'monthly renewal checkout created');
    const renewal=f.state.chip_payments[1],renewPurchase=f.control.provider.get(renewal.chip_purchase_id);renewPurchase.status='paid';
    const refresh=await request('POST',`/${renewal.id}/refresh`);
    check(refresh.status===200&&refresh.body.payment.fulfilled&&Date.parse(f.state.subscriptions[0].current_period_end)===Date.parse(period)+30*86400000,'authenticated refresh verifies provider and extends exactly 30 days');
    f.control.failWrite=true;check((await request('POST','/checkout',{purpose:'renewal',profileId:ids.profile})).status===503&&f.control.creates===2,'failed ledger write prevents provider creation');f.control.failWrite=false;
    f.control.failCreate=true;check((await request('POST','/checkout',{purpose:'renewal',profileId:ids.profile})).body.code==='CHECKOUT_CREATION_UNCERTAIN','interrupted creation remains reserved');
    f.control.failCreate=false;await request('POST','/checkout',{purpose:'renewal',profileId:ids.profile});
    check(f.control.creates===3,'uncertain create is not automatically charged twice');
    f.env.CHIP_MODE='test';
    const testCheckout=await request('POST','/checkout',{purpose:'renewal',profileId:ids.profile});
    const testRow=f.state.chip_payments.find(r=>r.environment==='test');f.control.provider.get(testRow.chip_purchase_id).status='paid';
    const testStatus=await request('POST',`/${testRow.id}/refresh`);
    check(testCheckout.status===200&&testStatus.body.payment.test&&!testStatus.body.payment.fulfilled&&f.control.grants===2,'test payments never grant real entitlement');
  }finally{await new Promise(r=>server.close(r));}
  console.log(`CHIP: ${count} checks passed. Atomic RPC is mocked; live SQL is NOT verified.`);
}
module.exports={fixture,ids};
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
