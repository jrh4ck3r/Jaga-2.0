import crypto from 'node:crypto';
import type { Router, RequestHandler, Request, Response } from 'express';
import { ChipService, chipConfig, chipHealth, MONTHLY_SEN, PaymentError, UUID, safeCheckoutUrl, validatePurchase, verifySignature, type Purchase } from './chipService.js';

interface Dependencies {
  getDatabase: () => any;
  privileged: () => boolean;
  env: () => Record<string, string | undefined>;
  allowAttempt: (key: string) => boolean;
  service?: (config: ReturnType<typeof chipConfig>) => ChipService;
}
const paymentColumns = 'id,environment,user_id,purpose,idempotency_key,chip_purchase_id,chip_checkout_url,currency,amount_cents,status,profile_id,chip_response,processed_at';
function databaseResult(result: any) {
  if (result.error) throw new PaymentError('PAYMENT_DATABASE_UNAVAILABLE', 'Payment storage is unavailable. Please retry verification.');
  return result.data;
}
function publicPayment(row: any) {
  return { id: row.id, status: row.status, fulfilled: row.status === 'paid' && !!row.processed_at && row.environment === 'live',
    test: row.environment === 'test', verificationPending: row.status === 'paid' && !row.processed_at,
    checkoutUrl: ['pending', 'failed'].includes(row.status) && safeCheckoutUrl(row.chip_checkout_url) ? row.chip_checkout_url : null };
}
function report(res: Response, error: unknown) {
  const e = error instanceof PaymentError ? error : new PaymentError('PAYMENT_UNAVAILABLE', 'Payment processing is unavailable. Please retry verification.');
  console.warn('[CHIP]', e.code);
  return res.status(e.http).json({ success: false, code: e.code, error: e.message });
}
export function registerChipPayments(router: Router, authenticate: RequestHandler, deps: Dependencies) {
  const database = () => {
    const db = deps.getDatabase();
    if (!db || !deps.privileged()) throw new PaymentError('PAYMENT_NOT_CONFIGURED', 'Server payment storage is not configured.');
    return db;
  };
  const service = () => {
    const config = chipConfig(deps.env());
    return deps.service ? deps.service(config) : new ChipService(config);
  };
  async function readiness(db: any) {
    // Read-only capability probe, not a speculative fulfilment call.
    const result = await db.rpc('jaga_chip_payment_capabilities');
    if (result.error || result.data?.version !== 1 || result.data?.atomic_fulfilment !== true) {
      throw new PaymentError('PAYMENT_DATABASE_NOT_READY', 'Payments are awaiting secure database setup. No payment has been taken.');
    }
  }
  async function findPayment(db: any, id: string) {
    return databaseResult(await db.from('chip_payments').select(paymentColumns).eq('id', id).maybeSingle());
  }
  async function reconcile(db: any, row: any, purchase: Purchase, provider: ChipService) {
    validatePurchase(purchase, { id: row.chip_purchase_id || undefined, reference: row.id, amount: Number(row.amount_cents) }, provider.config);
    if (row.environment !== provider.config.mode || row.currency !== 'MYR' || Number(row.amount_cents) !== MONTHLY_SEN) {
      throw new PaymentError('PAYMENT_MISMATCH', 'Payment verification failed.', 409);
    }
    // Entire state machine/entitlement update runs under a DB transaction and row locks.
    // A missing RPC never falls back to separate entitlement writes.
    const result = await db.rpc('jaga_chip_reconcile_payment', {
      p_payment_id: row.id, p_environment: provider.config.mode, p_purchase_id: purchase.id,
      p_status: purchase.status, p_amount_cents: purchase.purchase.total, p_currency: purchase.purchase.currency,
      p_brand_id: purchase.brand_id, p_is_test: purchase.is_test
    });
    databaseResult(result);
    if (result.data?.success !== true) throw new PaymentError('PAYMENT_FULFILMENT_PENDING', 'Payment verification is awaiting completion. Please refresh; do not pay again.');
    return findPayment(db, row.id);
  }
  router.get('/payments/chip/health', authenticate, async (_req, res) => {
    try {
      if (!chipHealth(deps.env()).ready) throw new PaymentError('PAYMENT_NOT_CONFIGURED', 'CHIP payments are not configured yet.');
      await readiness(database());
      res.json({ success: true, ready: true, test: deps.env().CHIP_MODE === 'test' });
    } catch (error) { report(res, error); }
  });
  router.post('/payments/chip/checkout', authenticate, async (req, res) => {
    try {
      const actor = (req as any).user, auth = (req as any).authUser;
      if (!deps.allowAttempt(`chip:${auth.id}`)) throw new PaymentError('RATE_LIMITED', 'Too many payment attempts. Please try again later.', 429);
      const { purpose, profileId, pin } = req.body || {};
      if (!['activation', 'renewal', 'subscription'].includes(purpose) ||
          Object.keys(req.body || {}).some(k => !['purpose', 'profileId', 'pin'].includes(k))) {
        throw new PaymentError('INVALID_CHECKOUT', 'Invalid payment request.', 400);
      }
      if (!actor.pdpa_consent_at) throw new PaymentError('PDPA_CONSENT_REQUIRED', 'Explicit PDPA consent is required before payment.', 400);
      const provider = service(), db = database();
      await readiness(db);
      let profile: any;
      if (profileId !== undefined && (typeof profileId !== 'string' || !UUID.test(profileId))) throw new PaymentError('INVALID_PROFILE', 'Invalid profile.', 400);
      let query = db.from('profiles').select('id,user_id,organization_id').eq('user_id', actor.id).is('deleted_at', null).is('organization_id', null);
      if (profileId) query = query.eq('id', profileId);
      profile = databaseResult(await query.order('created_at').limit(1).maybeSingle());
      if (!profile) throw new PaymentError('PROFILE_REQUIRED', 'An owned personal profile is required.', 403);
      const subscription = databaseResult(await db.from('subscriptions').select('status,current_period_end').eq('user_id', actor.id).maybeSingle());
      if (purpose === 'renewal' && !subscription) throw new PaymentError('SUBSCRIPTION_REQUIRED', 'No subscription to renew.', 409);
      if (purpose !== 'renewal' && subscription?.status === 'active' && Date.parse(subscription.current_period_end) > Date.now()) {
        throw new PaymentError('ALREADY_SUBSCRIBED', 'Your subscription is active. Link the sticker without another subscription payment.', 409);
      }
      let stickerId: string | null = null;
      if (purpose === 'activation') {
        const normalized = typeof pin === 'string' ? pin.trim().toUpperCase() : '';
        const cleanPin = normalized.length === 4 ? `JGA-${normalized}` : normalized;
        if (!/^JGA-[A-Z0-9]{4,12}$/.test(cleanPin)) throw new PaymentError('INVALID_PIN', 'Valid sticker PIN required.', 400);
        const sticker = databaseResult(await db.from('stickers').select('id,status,organization_id').eq('pin', cleanPin).maybeSingle());
        if (!sticker || sticker.status !== 'unclaimed' || sticker.organization_id) throw new PaymentError('INVALID_STICKER', 'Sticker is unavailable for personal activation.', 409);
        stickerId = sticker.id;
      } else if (pin !== undefined) throw new PaymentError('INVALID_CHECKOUT', 'PIN is only accepted for activation.', 400);
      // Preserve existing public-profile eligibility: no new digital-only onboarding policy.
      if (purpose === 'subscription') {
        const linked = databaseResult(await db.from('stickers').select('id').eq('profile_id', profile.id)
          .is('organization_id', null).in('status', ['activated', 'disabled']).limit(1).maybeSingle());
        if (!linked) throw new PaymentError('ACTIVATION_REQUIRED', 'Use sticker activation to start your first subscription.', 409);
      }
      if (!auth.email) throw new PaymentError('EMAIL_REQUIRED', 'An authenticated email address is required.', 400);
      const key = crypto.createHash('sha256').update(`monthly:${auth.id}:${subscription?.current_period_end || 'first'}`).digest('hex');
      let row = databaseResult(await db.from('chip_payments').select(paymentColumns)
        .eq('environment', provider.config.mode).eq('idempotency_key', key).maybeSingle());
      if (!row) {
        const id = crypto.randomUUID();
        const inserted = await db.from('chip_payments').insert({
          id, environment: provider.config.mode, user_id: auth.id, purpose, idempotency_key: key,
          amount_cents: MONTHLY_SEN, currency: 'MYR', status: 'pending', profile_id: profile.id,
          chip_response: { version: 1, customer_id: actor.id, sticker_id: stickerId, creation: 'started' }
        }).select(paymentColumns).single();
        if (inserted.error?.code === '23505') {
          row = databaseResult(await db.from('chip_payments').select(paymentColumns)
            .eq('environment', provider.config.mode).eq('idempotency_key', key).single());
        } else {
          row = databaseResult(inserted);
          // Only the insert winner can call POST /purchases/. No automatic POST retry:
          try {
            const baseUrl = (deps.env().APP_URL || 'https://www.jagamy.com').replace(/\/$/, '');
            const purchase = await provider.create({ paymentId: id, email: auth.email,
              returnUrl: `${baseUrl}/?payment=${id}` });
            validatePurchase(purchase, { reference: id, amount: MONTHLY_SEN }, provider.config);
            if (!safeCheckoutUrl(purchase.checkout_url)) throw new PaymentError('INVALID_CHECKOUT_URL', 'Provider returned an invalid checkout address.');
            row = databaseResult(await db.from('chip_payments').update({
              chip_purchase_id: purchase.id, chip_checkout_url: purchase.checkout_url, chip_status: purchase.status
            }).eq('id', id).is('chip_purchase_id', null).select(paymentColumns).maybeSingle()) || await findPayment(db, id);
          } catch (error) {
            // Retain reservation. A signed webhook with reference=id can recover a lost create response.
            throw new PaymentError('CHECKOUT_CREATION_UNCERTAIN', 'Checkout could not be confirmed. Do not pay again; retry status or contact support.');
          }
        }
      }
      if (row.user_id !== auth.id || row.purpose !== purpose || row.profile_id !== profile.id ||
          (purpose === 'activation' && row.chip_response?.sticker_id !== stickerId)) {
        throw new PaymentError('EXISTING_PAYMENT', 'A payment for this subscription period already exists. Complete or resolve it before starting another.', 409);
      }
      res.json({ success: true, payment: publicPayment(row), checkoutUrl: publicPayment(row).checkoutUrl });
    } catch (error) { report(res, error); }
  });
  router.get('/payments/chip/:id', authenticate, async (req, res) => {
    try {
      if (!UUID.test(req.params.id)) throw new PaymentError('INVALID_PAYMENT', 'Invalid payment ID.', 400);
      const row = await findPayment(database(), req.params.id);
      if (!row || row.user_id !== (req as any).authUser.id) throw new PaymentError('PAYMENT_NOT_FOUND', 'Payment not found.', 404);
      res.json({ success: true, payment: publicPayment(row) });
    } catch (error) { report(res, error); }
  });
  router.post('/payments/chip/:id/refresh', authenticate, async (req, res) => {
    try {
      if (!deps.allowAttempt(`chip-refresh:${(req as any).authUser.id}`)) throw new PaymentError('RATE_LIMITED', 'Too many verification attempts. Please try again later.', 429);
      if (!UUID.test(req.params.id)) throw new PaymentError('INVALID_PAYMENT', 'Invalid payment ID.', 400);
      const db = database(), row = await findPayment(db, req.params.id);
      if (!row || row.user_id !== (req as any).authUser.id) throw new PaymentError('PAYMENT_NOT_FOUND', 'Payment not found.', 404);
      if (!row.chip_purchase_id) throw new PaymentError('CHECKOUT_CREATION_UNCERTAIN', 'Checkout creation awaits reconciliation. Contact support; do not start another payment.', 409);
      const provider = service();
      const updated = await reconcile(db, row, await provider.get(row.chip_purchase_id), provider);
      res.json({ success: true, payment: publicPayment(updated) });
    } catch (error) { report(res, error); }
  });
  router.post('/payments/chip/webhook', async (req: Request, res: Response) => {
    let db: any, fingerprint: string | undefined, environment: string | undefined;
    try {
      const provider = service();
      environment = provider.config.mode;
      if (!Buffer.isBuffer(req.body) || !verifySignature(req.body, req.get('X-Signature') || '', provider.config.publicKey)) {
        throw new PaymentError('INVALID_SIGNATURE', 'Invalid payment signature.', 401);
      }
      let payload: Purchase & { event_type?: string };
      try { payload = JSON.parse(req.body.toString('utf8')); } catch { throw new PaymentError('INVALID_WEBHOOK', 'Invalid callback.', 400); }
      if (!UUID.test(payload.id || '') || typeof payload.event_type !== 'string' || payload.event_type.length > 100) {
        throw new PaymentError('INVALID_WEBHOOK', 'Invalid callback.', 400);
      }
      db = database();
      fingerprint = crypto.createHash('sha256').update(req.body).digest('hex');
      const event = await db.from('chip_webhook_events').insert({
        environment, chip_purchase_id: payload.id, event_type: payload.event_type,
        event_fingerprint: fingerprint, signature_verified: true, processing_status: 'received'
      });
      if (event.error && event.error.code !== '23505') databaseResult(event);
      // Replayed events may be retries of failed fulfilment; never skip just because insert collided.
      if (!UUID.test(payload.reference || '')) throw new PaymentError('UNKNOWN_PAYMENT', 'Payment reference not recognized.', 409);
      const row = await findPayment(db, payload.reference);
      if (!row) throw new PaymentError('UNKNOWN_PAYMENT', 'Payment not yet available for reconciliation.', 409);
      validatePurchase(payload, { id: row.chip_purchase_id || undefined, reference: row.id, amount: Number(row.amount_cents) }, provider.config);
      // Retrieve current authoritative state so a delayed failure cannot regress a newer paid state.
      const current = await provider.get(payload.id);
      validatePurchase(current, { id: payload.id, reference: row.id, amount: Number(row.amount_cents) }, provider.config);
      await reconcile(db, row, current, provider);
      databaseResult(await db.from('chip_webhook_events').update({ processing_status: 'processed',
        failure_reason: null, processed_at: new Date().toISOString() })
        .eq('environment', environment).eq('event_fingerprint', fingerprint));
      res.json({ success: true });
    } catch (error) {
      if (db && fingerprint) {
        try {
          await db.from('chip_webhook_events').update({ processing_status: 'failed',
            failure_reason: error instanceof PaymentError ? error.code : 'PAYMENT_UNAVAILABLE' })
            .eq('environment', environment).eq('event_fingerprint', fingerprint);
        } catch { /* Provider gets non-2xx and retries; no private data in logs. */ }
      }
      report(res, error);
    }
  });
}
