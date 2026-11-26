// scripts/test_chip_sticker_shop.cjs
// Complete test suite for JAGA 2.0 Physical Sticker Shop CHIP Collect Integration

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');
const express = require('express');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { buildSync } = require('esbuild');
const vm = require('node:vm');

function load(file) {
  const code = buildSync({
    entryPoints: [path.join(__dirname, '..', file)],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    packages: 'external',
    write: false
  }).outputFiles[0].text;
  const context = { module: { exports: {} }, require, Buffer, URL, AbortSignal, console, fetch, setTimeout, clearTimeout, process };
  vm.runInNewContext(code, context);
  return context.module.exports;
}

const { ChipService, chipConfig, STICKER_UNIT_SEN, MONTHLY_SEN, PaymentError } = load('api/chipService.ts');
const { registerChipPayments } = load('api/chipPayments.ts');

let passed = 0;
let failed = 0;

function check(condition, message) {
  if (condition) {
    passed++;
    console.log(`PASS ${message}`);
  } else {
    failed++;
    console.error(`FAIL ${message}`);
  }
}

// Generate test keypair for signing
const keypair = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
});

function sign(payload, key) {
  return crypto.sign('RSA-SHA256', Buffer.from(payload), {
    key, padding: crypto.constants.RSA_PKCS1_PADDING
  }).toString('base64');
}

async function runTests() {
  console.log('====================================================');
  console.log('JAGA 2.0 — Physical Sticker Shop CHIP Integration Suite');
  console.log('====================================================\n');

  const configured = {
    CHIP_MODE: 'test',
    CHIP_API_BASE_URL: 'https://gate.chip-in.asia/api/v1/',
    CHIP_API_KEY: 'test-key-xyz',
    CHIP_BRAND_ID: '98d70a16-84b1-4140-a9ef-3c4d50e9105b',
    CHIP_WEBHOOK_VERIFY_SIGNATURE: 'true',
    CHIP_WEBHOOK_PUBLIC_KEY: keypair.publicKey
  };

  const ids = {
    user: '11111111-1111-4111-8111-111111111111',
    other: '22222222-2222-4222-8222-222222222222',
    profile: '33333333-3333-4333-8333-333333333333'
  };

  // Mock database fixture
  function createFixture() {
    const state = {
      orders: [],
      chip_payments: [],
      chip_webhook_events: [],
      users: [{ id: ids.user, auth_user_id: ids.user, pdpa_consent_at: '2026-10-15T00:00:00Z' }],
      profiles: [{ id: ids.profile, user_id: ids.user, organization_id: null, deleted_at: null }],
      subscriptions: [],
      stickers: []
    };
    const control = {
      ready: true,
      allowed: true,
      creates: 0,
      failCreate: false,
      failWrite: false,
      reconciles: 0,
      orderReconciles: 0,
      lastReconcileArgs: null
    };

    const db = {
      rpc(name, args) {
        if (name === 'jaga_chip_payment_capabilities') {
          if (!control.ready) return Promise.resolve({ error: new Error('not ready') });
          return Promise.resolve({ data: { version: 1, atomic_fulfilment: true, order_atomic_fulfilment: true } });
        }
        if (name === 'jaga_chip_reconcile_payment') {
          control.reconciles++;
          control.lastReconcileArgs = args;
          return Promise.resolve({ data: { success: true } });
        }
        if (name === 'jaga_chip_reconcile_order_payment') {
          control.orderReconciles++;
          control.lastReconcileArgs = args;
          const p = state.chip_payments.find(x => x.id === args.p_payment_id);
          if (p) {
            p.status = args.p_status;
            p.processed_at = new Date().toISOString();
          }
          const o = state.orders.find(x => x.id === p?.order_id);
          if (o) {
            o.status = args.p_status === 'paid' ? 'paid' : args.p_status === 'failed' ? 'cancelled' : o.status;
          }
          return Promise.resolve({ data: { success: true, status: args.p_status, order_id: o?.id } });
        }
        return Promise.resolve({ data: null });
      },
      from(table) {
        let op = 'select', payload, filters = [], single = false, limit = Infinity;
        const q = {
          select(cols) { return q; },
          eq(k, v) { filters.push(r => r[k] === v); return q; },
          is(k, v) { filters.push(r => (r[k] ?? null) === v); return q; },
          in(k, v) { filters.push(r => (v || []).includes(r[k])); return q; },
          order() { return q; },
          limit(n) { limit = n; return q; },
          maybeSingle() { single = true; return q; },
          single() { single = true; return q; },
          insert(p) { op = 'insert'; payload = p; return q; },
          update(p) { op = 'update'; payload = p; return q; },
          delete() { op = 'delete'; return q; },
          then(resolve, reject) {
            return Promise.resolve().then(() => {
              state[table] = state[table] || [];
              let rows = state[table].filter(r => filters.every(f => f(r))).slice(0, limit);
              if (op !== 'select' && control.failWrite) return { data: null, error: { code: 'db_failure' } };
              if (op === 'insert') {
                const unique = table === 'chip_payments' ? 'idempotency_key' : 'id';
                if (payload[unique] && state[table].some(r => r.environment === payload.environment && r[unique] === payload[unique])) {
                  return { data: null, error: { code: '23505' } };
                }
                const row = { id: crypto.randomUUID(), created_at: new Date().toISOString(), processed_at: null, chip_purchase_id: null, ...structuredClone(payload) };
                state[table].push(row);
                rows = [row];
              }
              if (op === 'update') rows.forEach(r => Object.assign(r, structuredClone(payload)));
              if (op === 'delete') {
                state[table] = state[table].filter(r => !rows.includes(r));
              }
              return { data: structuredClone(single ? rows[0] || null : rows), error: null };
            }).then(resolve, reject);
          }
        };
        return q;
      }
    };

    return { state, control, db, env: { ...configured } };
  }

  // Helper to simulate router requests
  function createRouter(f) {
    const routes = {};
    const router = {
      post(path, ...handlers) {
        routes[`POST ${path}`] = handlers;
      },
      get(path, ...handlers) {
        routes[`GET ${path}`] = handlers;
      }
    };

    const chipHandlers = registerChipPayments(router, (req, res, next) => {
      const auth = req.headers['authorization'];
      if (!auth) return res.status(401).json({ success: false, code: 'UNAUTHORIZED' });
      const user = f.state.users.find(u => u.id === auth);
      if (!user) return res.status(401).json({ success: false, code: 'UNAUTHORIZED' });
      req.user = user;
      req.authUser = { id: user.id, email: `${user.id}@jaga.my` };
      next();
    }, {
      getDatabase: () => f.db,
      privileged: () => true,
      env: () => f.env,
      allowAttempt: () => f.control.allowed,
      service: (cfg) => ({
        config: cfg,
        create(input) {
          f.control.creates++;
          if (f.control.failCreate) throw new PaymentError('PROVIDER_UNAVAILABLE', 'Failed');
          const total = (input.products && input.products.length)
            ? input.products.reduce((acc, p) => acc + (p.price * (parseInt(p.quantity, 10) || 1)), 0)
            : MONTHLY_SEN;
          return Promise.resolve({
            id: crypto.randomUUID(),
            brand_id: cfg.brandId,
            reference: input.paymentId,
            status: 'created',
            is_test: cfg.mode === 'test',
            purchase: { total, currency: 'MYR' },
            checkout_url: `https://gate.chip-in.asia/test-checkout?ref=${input.paymentId}`
          });
        },
        get(id) {
          const p = f.state.chip_payments.find(x => x.chip_purchase_id === id);
          return Promise.resolve({
            id,
            brand_id: cfg.brandId,
            reference: p ? p.id : 'unknown',
            status: 'paid',
            is_test: cfg.mode === 'test',
            purchase: { total: p ? Number(p.amount_cents) : 500, currency: 'MYR' }
          });
        }
      })
    });

    async function request(method, path, body = {}, authUser = ids.user, headers = {}) {
      let handlers = routes[`${method} ${path}`];
      const req = {
        method,
        path,
        headers: { ...(authUser ? { authorization: authUser } : {}), ...headers },
        body,
        params: {},
        get(name) { return this.headers[name.toLowerCase()] || ''; }
      };

      if (!handlers && path.startsWith('/payments/chip/')) {
        const parts = path.split('/');
        if (parts.length === 5 && parts[4] === 'refresh') {
          handlers = routes[`${method} /payments/chip/:id/refresh`];
          req.params.id = parts[3];
        } else if (parts.length === 4) {
          handlers = routes[`${method} /payments/chip/:id`];
          req.params.id = parts[3];
        }
      }

      if (!handlers) return { status: 404, body: { error: 'Not found' } };

      let resStatus = 200;
      let resBody = null;
      const res = {
        status(code) { resStatus = code; return this; },
        sendStatus(code) { resStatus = code; return this; },
        json(data) { resBody = data; return this; },
        setHeader() { return this; }
      };

      for (const h of handlers) {
        let calledNext = false;
        await h(req, res, () => { calledNext = true; });
        if (!calledNext) break;
      }

      return { status: resStatus, body: resBody };
    }

    return { request, routes, chipHandlers };
  }

  // 1. One sticker purchase (RM5.00 / 500 sen)
  {
    const f = createFixture();
    const { request } = createRouter(f);
    const res = await request('POST', '/payments/chip/sticker-checkout', {
      quantity: 1, shippingAddress: '123 Jalan Ampang, Kuala Lumpur'
    });
    check(res.status === 200, 'One sticker purchase creates pending checkout (HTTP 200)');
    check(res.body.checkoutUrl && res.body.checkoutUrl.includes('gate.chip-in.asia'), 'Valid CHIP hosted checkout URL returned');
    check(res.body.payment.amountCents === 500, 'Server calculated exact 500 sen for 1 sticker');
    check(res.body.payment.purpose === 'sticker', 'Payment purpose is correctly recorded as sticker');
    check(f.state.orders[0].quantity === 1 && f.state.orders[0].total_price === 5.00, 'Order quantity 1 and total RM5.00 stored');
  }

  // 2. Two stickers purchase (RM10.00 / 1000 sen)
  {
    const f = createFixture();
    const { request } = createRouter(f);
    const res = await request('POST', '/payments/chip/sticker-checkout', {
      quantity: 2, shippingAddress: '456 Jalan Sultan Ismail, Kuala Lumpur'
    });
    check(res.status === 200, 'Two stickers purchase creates pending checkout (HTTP 200)');
    check(res.body.payment.amountCents === 1000, 'Server calculated exact 1000 sen for 2 stickers');
    check(f.state.orders[0].quantity === 2 && f.state.orders[0].total_price === 10.00, 'Order quantity 2 and total RM10.00 stored');
  }

  // 3. Invalid quantities rejected (0, -1, 21, NaN, floats)
  {
    const f = createFixture();
    const { request } = createRouter(f);
    for (const q of [0, -1, 21, 100, 1.5, 'abc', null]) {
      const res = await request('POST', '/payments/chip/sticker-checkout', {
        quantity: q, shippingAddress: '123 Jalan Ampang'
      });
      check(res.status === 400 && res.body.code === 'INVALID_QUANTITY', `Invalid quantity ${q} rejected with HTTP 400`);
    }
  }

  // 4. Manipulated frontend price injection rejected
  {
    const f = createFixture();
    const { request } = createRouter(f);
    const res = await request('POST', '/payments/chip/sticker-checkout', {
      quantity: 1, amount: 100, price: 1, totalPrice: 1, shippingAddress: '123 Jalan Ampang'
    });
    check(res.status === 400 && res.body.code === 'INVALID_CHECKOUT', 'Frontend price injection attempt rejected with HTTP 400');
  }

  // 5. Invalid customer conditions
  {
    const f = createFixture();
    const { request } = createRouter(f);
    // Unauthenticated
    const unauth = await request('POST', '/payments/chip/sticker-checkout', { quantity: 1, shippingAddress: '123 Jalan Ampang' }, null);
    check(unauth.status === 401, 'Unauthenticated sticker checkout rejected with HTTP 401');

    // Missing PDPA consent
    f.state.users[0].pdpa_consent_at = null;
    const noConsent = await request('POST', '/payments/chip/sticker-checkout', { quantity: 1, shippingAddress: '123 Jalan Ampang' });
    check(noConsent.status === 400 && noConsent.body.code === 'PDPA_CONSENT_REQUIRED', 'Missing PDPA consent rejected with HTTP 400');
    f.state.users[0].pdpa_consent_at = '2026-10-15T00:00:00Z';

    // Missing shipping address
    const noAddress = await request('POST', '/payments/chip/sticker-checkout', { quantity: 1, shippingAddress: '   ' });
    check(noAddress.status === 400 && noAddress.body.code === 'SHIPPING_ADDRESS_REQUIRED', 'Blank shipping address rejected with HTTP 400');
  }

  // 6. Rate limiting on sticker checkout
  {
    const f = createFixture();
    const { request } = createRouter(f);
    f.control.allowed = false;
    const res = await request('POST', '/payments/chip/sticker-checkout', { quantity: 1, shippingAddress: '123 Jalan Ampang' });
    check(res.status === 429 && res.body.code === 'RATE_LIMITED', 'Rate-limited customer rejected with HTTP 429');
    f.control.allowed = true;
  }

  // 7. Sticker Payment Reconciliation (Refresh / Webhook)
  {
    const f = createFixture();
    const { request } = createRouter(f);
    const checkRes = await request('POST', '/payments/chip/sticker-checkout', {
      quantity: 1, shippingAddress: '123 Jalan Ampang'
    });
    const paymentId = checkRes.body.paymentId;

    // Refresh payment
    const refreshRes = await request('POST', `/payments/chip/${paymentId}/refresh`);
    check(refreshRes.status === 200, 'Authenticated refresh reconciles sticker payment (HTTP 200)');
    check(f.control.orderReconciles === 1, 'jaga_chip_reconcile_order_payment called for sticker purpose');
    check(f.control.reconciles === 0, 'jaga_chip_reconcile_payment NOT called for sticker purpose');
    check(f.control.lastReconcileArgs.p_amount_cents === 500, 'Reconciled exact 500 sen with database');
    check(f.state.orders[0].status === 'paid', 'Order transitioned to paid');
  }

  // 8. Subscription vs Sticker Separation (Enforcing 399 sen vs 500/1000 sen)
  {
    const f = createFixture();
    f.state.subscriptions.push({
      id: crypto.randomUUID(),
      user_id: ids.user,
      status: 'active',
      current_period_end: new Date(Date.now() + 86400000).toISOString()
    });
    const { request } = createRouter(f);

    // Create subscription checkout
    const subRes = await request('POST', '/payments/chip/checkout', {
      purpose: 'renewal', profileId: ids.profile
    });
    check(subRes.status === 200, 'Subscription renewal checkout created with 12000 sen');
    const subPaymentId = subRes.body.payment.id;

    // Refresh subscription
    await request('POST', `/payments/chip/${subPaymentId}/refresh`);
    check(f.control.reconciles === 1, 'Subscription calls jaga_chip_reconcile_payment');
    check(f.control.lastReconcileArgs.p_amount_cents === 12000, 'Subscription renewal enforces 12000 sen');

    // Create 2 stickers checkout
    const stickRes = await request('POST', '/payments/chip/sticker-checkout', {
      quantity: 2, shippingAddress: '123 Jalan Ampang'
    });
    const stickPaymentId = stickRes.body.paymentId;
    await request('POST', `/payments/chip/${stickPaymentId}/refresh`);
    check(f.control.orderReconciles === 1, 'Sticker checkout calls jaga_chip_reconcile_order_payment');
    check(f.control.lastReconcileArgs.p_amount_cents === 1000, 'Sticker order enforces 1000 sen');
  }

  // 9. Webhook with signature verification for sticker payment
  {
    const f = createFixture();
    const { request } = createRouter(f);
    const checkRes = await request('POST', '/payments/chip/sticker-checkout', {
      quantity: 1, shippingAddress: '123 Jalan Ampang'
    });
    const paymentId = checkRes.body.paymentId;
    const purchaseId = f.state.chip_payments[0].chip_purchase_id;

    const payload = JSON.stringify({
      id: purchaseId,
      reference: paymentId,
      brand_id: configured.CHIP_BRAND_ID,
      status: 'paid',
      is_test: true,
      event_type: 'purchase.paid',
      purchase: { total: 500, currency: 'MYR' }
    });
    const sig = sign(payload, keypair.privateKey);

    const hookRes = await request('POST', '/payments/chip/webhook', Buffer.from(payload), null, {
      'x-signature': sig,
      'content-type': 'application/json'
    });
    check(hookRes.status === 200, 'Valid signed webhook reconciles sticker order');

    // Duplicate webhook replay
    const replayRes = await request('POST', '/payments/chip/webhook', Buffer.from(payload), null, {
      'x-signature': sig,
      'content-type': 'application/json'
    });
    check(replayRes.status === 200, 'Replayed webhook handled idempotently');
  }

  // 10. Live database RPC verification (Direct Supabase test)
  console.log('\n--- Live Supabase Atomic Order Reconciliation Verification ---');
  const { createClient } = require('@supabase/supabase-js');
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (supabaseUrl && secretKey) {
    const supabase = createClient(supabaseUrl, secretKey);

    // Test capability probe
    const cap = await supabase.rpc('jaga_chip_payment_capabilities');
    check(cap.data?.version === 1 && cap.data?.atomic_fulfilment === true && cap.data?.order_atomic_fulfilment === true,
      'Database reports readiness with atomic_fulfilment and order_atomic_fulfilment');

    // Retrieve an existing user with PDPA consent to satisfy FK and consent checks
    const { data: existingUser } = await supabase.from('users').select('id').not('pdpa_consent_at', 'is', null).limit(1).single();
    const testUserId = existingUser ? existingUser.id : ids.user;
    const testOrderId = crypto.randomUUID();
    const testPaymentId = crypto.randomUUID();
    const testPurchaseId = crypto.randomUUID();

    try {
      // Create order
      await supabase.from('orders').insert({
        id: testOrderId,
        user_id: testUserId,
        quantity: 2,
        unit_price: 5.00,
        total_price: 10.00,
        status: 'pending',
        shipping_address: 'Sandbox Isolation Test Address, Kuala Lumpur',
        channel: 'website'
      });

      // Create payment
      await supabase.from('chip_payments').insert({
        id: testPaymentId,
        environment: 'test',
        user_id: testUserId,
        purpose: 'sticker',
        order_id: testOrderId,
        idempotency_key: `test_order_iso:${testOrderId}`,
        amount_cents: 1000,
        currency: 'MYR',
        status: 'pending',
        chip_response: { customer_id: testUserId, order_id: testOrderId }
      });

      // Call reconcile RPC in test mode (p_is_test = true)
      const rpcResult = await supabase.rpc('jaga_chip_reconcile_order_payment', {
        p_payment_id: testPaymentId,
        p_environment: 'test',
        p_purchase_id: testPurchaseId,
        p_status: 'paid',
        p_amount_cents: 1000,
        p_currency: 'MYR',
        p_brand_id: process.env.CHIP_BRAND_ID || '98d70a16-84b1-4140-a9ef-3c4d50e9105b',
        p_is_test: true
      });

      check(rpcResult.data?.success === true && rpcResult.data?.test === true, 'Test mode order reconciled successfully');

      // Assert order status is paid
      const { data: updatedOrder } = await supabase.from('orders').select('status').eq('id', testOrderId).single();
      check(updatedOrder?.status === 'paid', 'Order status marked as paid');

      // Assert TEST MODE STOCK ISOLATION: NO stickers were generated into public.stickers!
      const { data: stockCheck } = await supabase.from('stickers').select('id').eq('order_id', testOrderId);
      check((stockCheck || []).length === 0, 'TEST MODE STOCK ISOLATION: Zero stickers created/released into inventory for test order');

      // Assert idempotency on repeat call
      const repeatResult = await supabase.rpc('jaga_chip_reconcile_order_payment', {
        p_payment_id: testPaymentId,
        p_environment: 'test',
        p_purchase_id: testPurchaseId,
        p_status: 'paid',
        p_amount_cents: 1000,
        p_currency: 'MYR',
        p_brand_id: process.env.CHIP_BRAND_ID || '98d70a16-84b1-4140-a9ef-3c4d50e9105b',
        p_is_test: true
      });
      check(repeatResult.data?.idempotent === true, 'Subsequent webhook calls are idempotent');

      // Test amount mismatch rejection
      let mismatchError = null;
      try {
        const { error } = await supabase.rpc('jaga_chip_reconcile_order_payment', {
          p_payment_id: testPaymentId,
          p_environment: 'test',
          p_purchase_id: testPurchaseId,
          p_status: 'paid',
          p_amount_cents: 500, // Mismatched: payment requires 1000
          p_currency: 'MYR',
          p_brand_id: process.env.CHIP_BRAND_ID || '98d70a16-84b1-4140-a9ef-3c4d50e9105b',
          p_is_test: true
        });
        if (error) mismatchError = error;
      } catch (e) { mismatchError = e; }
      check(mismatchError !== null, 'Amount mismatch strictly rejected by database RPC');

    } finally {
      // Clean up test records
      await supabase.from('chip_payments').delete().eq('id', testPaymentId);
      await supabase.from('orders').delete().eq('id', testOrderId);
    }
  }

  // 11. Real CHIP Sandbox API Verification
  console.log('\n--- Real CHIP Sandbox API Verification ---');
  if (process.env.CHIP_API_KEY && process.env.CHIP_BRAND_ID) {
    try {
      const realConfig = chipConfig(process.env);
      const realService = new ChipService(realConfig);
      const testPaymentId = crypto.randomUUID();

      // Create a 1-sticker purchase (500 sen) on CHIP Sandbox
      const live1 = await realService.create({
        paymentId: testPaymentId,
        email: 'sandbox-customer@jaga.my',
        returnUrl: `https://www.jagamy.com/?payment=${testPaymentId}`,
        products: [{ name: 'Jaga Emergency QR Sticker (x1)', price: 500, quantity: '1' }]
      });

      check(live1 && live1.id && typeof live1.id === 'string', `CHIP Sandbox returned purchase ID: ${live1.id}`);
      check(live1.purchase.total === 500, 'CHIP Sandbox confirmed 500 sen total for 1 sticker');
      check(live1.is_test === true, 'CHIP Sandbox confirms is_test=true');
      check(live1.checkout_url && live1.checkout_url.startsWith('https://'), `Valid hosted checkout URL: ${live1.checkout_url}`);

      // Create a 2-stickers purchase (1000 sen) on CHIP Sandbox
      const testPaymentId2 = crypto.randomUUID();
      const live2 = await realService.create({
        paymentId: testPaymentId2,
        email: 'sandbox-customer@jaga.my',
        returnUrl: `https://www.jagamy.com/?payment=${testPaymentId2}`,
        products: [{ name: 'Jaga Emergency QR Sticker (x2)', price: 500, quantity: '2' }]
      });

      check(live2 && live2.purchase.total === 1000, 'CHIP Sandbox confirmed 1000 sen total for 2 stickers');
      check(live2.checkout_url && live2.checkout_url.startsWith('https://'), `Valid 2-sticker checkout URL: ${live2.checkout_url}`);

    } catch (err) {
      console.error('CHIP Sandbox error:', err);
      check(false, `CHIP Sandbox communication: ${err.message}`);
    }
  }

  console.log('\n====================================================');
  console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================');

  if (failed > 0) process.exit(1);
}

runTests().catch(err => {
  console.error('Test run failed:', err);
  process.exit(1);
});
