import crypto from 'node:crypto';

export const MONTHLY_SEN = 399; // Legacy constant retained for backward-compatible test/ledger references
export const PLAN_6_MONTH_SEN = 8000; // RM 80.00 (RM 10/mo x 6 + RM 20 registration fee)
export const PLAN_1_YEAR_FIRST_SEN = 10000; // RM 100.00 (RM 10/mo x 12 - RM 20 first-year discount, RM 0 reg fee)
export const PLAN_1_YEAR_RENEWAL_SEN = 12000; // RM 120.00 (RM 10/mo x 12 renewal)
export const VALID_PLAN_AMOUNTS_SEN = [PLAN_6_MONTH_SEN, PLAN_1_YEAR_FIRST_SEN, PLAN_1_YEAR_RENEWAL_SEN, MONTHLY_SEN] as const;
export const STICKER_UNIT_SEN = 500;

export type B2CPlanId = '6_month' | '1_year';

export function resolveB2CPlan(planId: B2CPlanId = '1_year', isRenewal = false) {
  if (planId === '6_month') {
    return {
      planId: '6_month' as const,
      amountSen: PLAN_6_MONTH_SEN,
      durationDays: 180,
      productName: 'Jaga Personal — 6-Month Plan (incl. RM 20 reg & 1 Free Sticker)',
    };
  }
  const amountSen = isRenewal ? PLAN_1_YEAR_RENEWAL_SEN : PLAN_1_YEAR_FIRST_SEN;
  return {
    planId: '1_year' as const,
    amountSen,
    durationDays: 365,
    productName: isRenewal
      ? 'Jaga Personal — 1-Year Renewal Plan'
      : 'Jaga Personal — 1-Year Plan (RM 20 Off, Free Reg & 1 Free Sticker)',
  };
}
export const CHIP_BASE = 'https://gate.chip-in.asia/api/v1/';
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export class PaymentError extends Error {
  constructor(public code: string, message: string, public http = 503) { super(message); }
}
export interface ChipConfig {
  mode: 'test' | 'live'; baseUrl: string; apiKey: string; brandId: string; publicKey: string;
}
export interface Purchase {
  id: string; status: string; is_test: boolean; brand_id: string; reference: string;
  checkout_url?: string; purchase: { total: number; currency: string };
}
type Environment = Record<string, string | undefined>;
export function parseAndNormalizeRsaPublicKey(input?: string): { key: crypto.KeyObject; pem: string } {
  if (!input || typeof input !== 'string') throw new Error('Key must be a non-empty string');
  let cleaned = input.trim();
  cleaned = cleaned.replace(/^["']+|["']+$/g, '');
  cleaned = cleaned.replace(/\\\\r\\\\n/g, '\n').replace(/\\\\n/g, '\n').replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n');

  let keyObj: crypto.KeyObject;
  try {
    keyObj = crypto.createPublicKey(cleaned);
  } catch {
    const base64Body = cleaned
      .replace(/-----BEGIN[^-]+-----/g, '')
      .replace(/-----END[^-]+-----/g, '')
      .replace(/\s+/g, '');

    const chunks = base64Body.match(/.{1,64}/g) || [];
    const reconstructedPem = `-----BEGIN PUBLIC KEY-----\n${chunks.join('\n')}\n-----END PUBLIC KEY-----\n`;
    try {
      keyObj = crypto.createPublicKey(reconstructedPem);
    } catch {
      const der = Buffer.from(base64Body, 'base64');
      keyObj = crypto.createPublicKey({ key: der, format: 'der', type: 'spki' });
    }
  }

  if (keyObj.asymmetricKeyType !== 'rsa' || (keyObj.asymmetricKeyDetails?.modulusLength || 0) < 2048) {
    throw new Error('Key must be RSA with at least 2048-bit modulus');
  }

  const exportPem = keyObj.export({ type: 'spki', format: 'pem' }).toString();
  return { key: keyObj, pem: exportPem };
}

export function chipHealth(env: Environment) {
  const errors: string[] = [];
  if (!['test', 'live'].includes(env.CHIP_MODE || '')) errors.push('CHIP_MODE');
  if ((env.CHIP_API_BASE_URL || CHIP_BASE).replace(/\/?$/, '/') !== CHIP_BASE) errors.push('CHIP_API_BASE_URL');
  if (!env.CHIP_API_KEY?.trim()) errors.push('CHIP_API_KEY');
  if (!UUID.test(env.CHIP_BRAND_ID || '')) errors.push('CHIP_BRAND_ID');
  if (env.CHIP_WEBHOOK_VERIFY_SIGNATURE !== 'true') errors.push('CHIP_WEBHOOK_VERIFY_SIGNATURE');
  try {
    parseAndNormalizeRsaPublicKey(env.CHIP_WEBHOOK_PUBLIC_KEY);
  } catch { errors.push('CHIP_WEBHOOK_PUBLIC_KEY'); }
  return { ready: errors.length === 0, errors };
}
export function chipConfig(env: Environment): ChipConfig {
  if (!chipHealth(env).ready) throw new PaymentError('PAYMENT_NOT_CONFIGURED', 'CHIP payments are not configured yet. Please try again later.');
  const { pem } = parseAndNormalizeRsaPublicKey(env.CHIP_WEBHOOK_PUBLIC_KEY);
  return { mode: env.CHIP_MODE as 'test' | 'live', baseUrl: CHIP_BASE,
    apiKey: env.CHIP_API_KEY!.trim(), brandId: env.CHIP_BRAND_ID!,
    publicKey: pem };
}
export function verifySignature(raw: Buffer, signature: string, publicKey: string): boolean {
  if (!signature || !/^[A-Za-z0-9+/]+={0,2}$/.test(signature)) return false;
  try {
    return crypto.verify('RSA-SHA256', raw, { key: publicKey, padding: crypto.constants.RSA_PKCS1_PADDING },
      Buffer.from(signature, 'base64'));
  } catch { return false; }
}
export function safeCheckoutUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(String(value));
    return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      ['gate.chip-in.asia', 'payments.chip-in.asia'].includes(url.hostname);
  } catch { return false; }
}
export function validatePurchase(p: Purchase, expected: { id?: string; reference: string; amount: number }, config: ChipConfig) {
  if (!p || !UUID.test(p.id || '') || (expected.id && p.id !== expected.id) ||
      p.reference !== expected.reference || p.brand_id !== config.brandId ||
      p.is_test !== (config.mode === 'test') || p.purchase?.currency !== 'MYR' ||
      !Number.isSafeInteger(p.purchase?.total) || p.purchase.total !== expected.amount ||
      typeof p.status !== 'string') {
    throw new PaymentError('PAYMENT_MISMATCH', 'Payment verification failed.', 409);
  }
}
export class ChipService {
  constructor(readonly config: ChipConfig, private transport: typeof fetch = fetch) {}
  private async request(path: string, body?: unknown): Promise<Purchase> {
    try {
      const response = await this.transport(this.config.baseUrl + path, {
        method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(12_000),
        headers: { Authorization: `Bearer ${this.config.apiKey}`, 'Content-Type': 'application/json' },
        ...(body ? { body: JSON.stringify(body) } : {})
      });
      if (!response.ok) throw new PaymentError(response.status === 401 || response.status === 403
        ? 'PROVIDER_AUTH_FAILED' : 'PROVIDER_REQUEST_FAILED', 'Payment provider is unavailable. Please try again later.');
      return await response.json() as Purchase;
    } catch (error) {
      if (error instanceof PaymentError) throw error;
      // Do not log provider bodies, auth headers, payer details or raw errors.
      throw new PaymentError('PROVIDER_UNAVAILABLE', 'Payment provider could not be reached. Verification can be retried.');
    }
  }
  create(input: {
    paymentId: string;
    email: string;
    returnUrl: string;
    products?: Array<{ name: string; price: number; quantity?: string | number }>;
  }): Promise<Purchase> {
    const products = input.products && input.products.length > 0
      ? input.products
      : [{ name: 'Jaga Personal — 1-Year Plan', price: PLAN_1_YEAR_FIRST_SEN, quantity: '1' }];

    return this.request('purchases/', {
      brand_id: this.config.brandId, reference: input.paymentId,
      client: { email: input.email },
      purchase: { currency: 'MYR', products },
      success_redirect: input.returnUrl, failure_redirect: input.returnUrl, cancel_redirect: input.returnUrl
      // Registered webhook uses its own public key. Do not also send success_callback (company key).
      // is_test is read-only; CHIP derives it from the API key.
    });
  }
  get(id: string): Promise<Purchase> {
    if (!UUID.test(id)) throw new PaymentError('INVALID_PURCHASE', 'Invalid purchase ID.', 400);
    return this.request(`purchases/${id}/`);
  }
}
