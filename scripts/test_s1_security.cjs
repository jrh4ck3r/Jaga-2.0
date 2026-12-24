// Synthetic API tests. Never load .env, create real clients, or send notifications.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { buildSync } = require('esbuild');
const root = path.resolve(__dirname, '..');
const code = buildSync({
  entryPoints: [path.join(root, 'api/index.ts')], bundle: true,
  platform: 'node', format: 'cjs', packages: 'external', write: false
}).outputFiles[0].text;
let passed = 0;
function check(ok, message) { assert.ok(ok, message); passed++; console.log(`PASS ${message}`); }

function fixture(env = {}) {
  const state = {
    users: [{ id: 'a', auth_user_id: 'a', full_name: 'Synthetic A', is_admin: false },
    { id: 'b', auth_user_id: 'b', is_admin: false }, { id: 'admin', auth_user_id: 'admin', is_admin: true }],
    profiles: [{
      id: 'p', user_id: 'a', is_active: true, is_hidden: false, deleted_at: null,
      blood_type: 'SYNTHETIC_MEDICAL', allergies: 'SYNTHETIC_ALLERGY'
    }],
    stickers: [{ id: 's', pin: 'JGA-TEST', profile_id: 'p', status: 'activated' }],
    subscriptions: [{ user_id: 'a', status: 'cancelled', current_period_end: '2020-01-01' }],
    emergency_contacts: [{ profile_id: 'p', phone: 'SYNTHETIC_PHONE', name: 'Synthetic contact' }], scans: [],
    organizations: [{ id: 'org', field_access_code: null, name: 'Synthetic org', status: 'active' }]
  };
  const writes = []; const reads = []; let failWrite = false;
  const client = {
    rpc: async (name, args) => {
      assert.ok(['activate_sticker', 'jaga_document_command'].includes(name), `unexpected rpc ${name}`);
      if (name === 'jaga_document_command') {
        if (failWrite) return { data: null, error: { message: 'Injected failure' } };
        const { p_actor, p_action, p_id, p_expected, p_input } = args;
        if (p_action === 'create' || p_action === 'finalize') {
          const nextState = p_action === 'finalize' ? 'issued' : 'draft';
          const nextRev = (Number(p_expected) || 0) + 1;
          const snapId = p_input.snapshotId;
          (state.corporate_document_snapshots ||= []).push({
            id: snapId,
            reference: p_input.snapshot.document.reference,
            kind: p_input.snapshot.document.kind,
            snapshot: p_input.snapshot,
            created_by: p_actor,
            created_at: new Date().toISOString()
          });
          state.corporate_documents ||= [];
          const existing = state.corporate_documents.find(d => d.id === p_id);
          const headRow = {
            id: p_id,
            current_snapshot_id: snapId,
            revision: nextRev,
            state: nextState,
            total_sen: p_input.totalSen ?? 0,
            organization_id: p_input.organizationId ?? null
          };
          if (existing) Object.assign(existing, headRow);
          else state.corporate_documents.push(headRow);
          writes.push({ table: 'corporate_documents', operation: 'mock-rpc' });
          return { data: { id: p_id, snapshotId: snapId, state: nextState, revision: nextRev }, error: null };
        }
        return { data: null, error: { message: `Unsupported mock action ${p_action}` } };
      }
      const sticker = state.stickers.find(s => s.pin === args.p_pin);
      if (!sticker || sticker.status !== 'unclaimed') return { data: { success: false }, error: null };
      Object.assign(sticker, { status: 'activated', profile_id: args.p_profile_id }); writes.push({ table: 'stickers', operation: 'mock-rpc' });
      return { data: { success: true, profileId: args.p_profile_id }, error: null };
    }, auth: {
      getUser: async token => {
        const id = token.endsWith('.synthetic') ? 'a' : token;
        return { data: { user: state.users.some(u => u.id === id) ? { id } : null } };
      }
    },
    from(table) {
      let operation = 'select', payload, predicates = [], one = false;
      const q = {
        select() { return q; }, eq(k, v) { predicates.push(r => r[k] === v); return q; },
        is(k, v) { predicates.push(r => (r[k] ?? null) === v); return q; },
        not(k, op, v) { assert.equal(op, 'is'); predicates.push(r => (r[k] ?? null) !== v); return q; },
        in(k, v) { predicates.push(r => v.includes(r[k])); return q; },
        or(expression) {
          const ids = expression.split(',').map(s => s.split('.').slice(2).join('.'));
          predicates.push(r => ids.includes(r.id) || ids.includes(r.auth_user_id)); return q;
        },
        order() { return q; }, limit() { return q; }, range() { return q; }, gte() { return q; }, neq(k, v) { predicates.push(r => r[k] !== v); return q; },
        update(p) { operation = 'update'; payload = p; return q; },
        insert(p) { operation = 'insert'; payload = p; return q; },
        upsert(p) { operation = 'upsert'; payload = p; return q; },
        delete() { operation = 'delete'; return q; },
        maybeSingle() { one = true; return q; }, single() { one = true; return q; },
        then(resolve, reject) {
          try {
            const rows = (state[table] || []).filter(r => predicates.every(fn => fn(r)));
            if (operation === 'select') reads.push(table);
            else {
              if (failWrite) return Promise.resolve({ data: null, error: { message: 'Injected failure' } }).then(resolve, reject);
              writes.push({ table, operation });
              if (operation === 'update') rows.forEach(r => Object.assign(r, payload));
              if (operation === 'insert' || operation === 'upsert') (state[table] ||= []).push(...(Array.isArray(payload) ? payload : [payload]));
              if (operation === 'delete') state[table] = (state[table] || []).filter(r => !rows.includes(r));
            }
            return Promise.resolve({ data: one ? (rows[0] || null) : rows, error: null, count: rows.length }).then(resolve, reject);
          } catch (e) { return Promise.reject(e).then(resolve, reject); }
        }
      }; return q;
    }
  };
  const fakeProcess = {
    env: {
      NODE_ENV: 'production', SUPABASE_URL: 'http://127.0.0.1:54321',
      SUPABASE_SECRET_KEY: 'sb_secret_SYNTHETIC_ONLY_KEY', ...env
    }
  };
  const context = {
    module: { exports: {} }, exports: {}, process: fakeProcess, Buffer, URL, structuredClone,
    console, setTimeout, clearTimeout, fetch: async () => { throw Error('Outbound fetch forbidden'); },
    require(name) {
      if (name === 'dotenv') return { config: () => { } };
      if (name === '@supabase/supabase-js') return { createClient: () => client };
      if (name === 'resend') return { Resend: class { constructor() { this.emails = { send: async () => { throw Error('Email forbidden'); } }; } } };
      return require(name);
    }
  };
  vm.runInNewContext(code, context, { filename: 'synthetic-api.cjs' });
  return { app: context.module.exports.default, state, writes, reads, fail: () => { failWrite = true; }, client };
}
async function run() {
  const f = fixture(); const server = f.app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  async function request(method, url, body, token, scheme = 'Bearer') {
    const res = await fetch(base + url, {
      method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `${scheme} ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { status: res.status, body: await res.json(), cacheControl: res.headers.get('cache-control') };
  }
  try {
    check((await request('POST', '/api/subscription/a/reactivate')).status === 401, 'anonymous renewal denied');
    check((await request('POST', '/api/subscription/b/reactivate', {}, 'a')).status === 403, 'cross-owner renewal denied');
    const before = JSON.stringify(f.state.subscriptions);
    for (let i = 0; i < 3; i++) {
      const result = await request('POST', '/api/subscription/a/reactivate', { receipt: 'forged' }, 'a');
      check(result.status === 503 && result.body.code === 'PAYMENT_VERIFICATION_UNAVAILABLE', 'unverified/repeated renewal rejected');
    }
    check(before === JSON.stringify(f.state.subscriptions) && f.writes.length === 0, 'renewal does not write entitlement');
    for (const endpoint of ['/api/shop/checkout', '/api/activate-with-payment']) {
      check((await request('POST', endpoint, { pin: 'JGA-TEST' }, 'a')).status === 503, 'production simulated operation denied');
    }
    for (const flags of [{ is_hidden: true }, { is_active: false }, { deleted_at: '2026-01-01' }]) {
      Object.assign(f.state.profiles[0], { is_hidden: false, is_active: true, deleted_at: null }, flags);
      f.reads.length = 0;
      const publicResult = await request('GET', '/api/profile/p');
      check(!JSON.stringify(publicResult.body).includes('SYNTHETIC_') && !publicResult.body.contacts, 'withdrawn public JSON has no medical/contact payload');
      check(!f.reads.includes('emergency_contacts'), 'withdrawn GET does not read contacts');
      const count = f.writes.length;
      const scan = await request('POST', '/api/scan', { profileId: 'p' });
      check(scan.body.alertSent === false && !scan.body.recipient && f.writes.length === count, 'withdrawn scan suppressed without writes');
    }
    Object.assign(f.state.profiles[0], { is_hidden: false, is_active: true, deleted_at: null });
    check((await request('GET', '/api/profile/p')).body.profile.blood_type === 'SYNTHETIC_MEDICAL', 'authorized cancelled emergency information remains accessible');
    const scan = await request('POST', '/api/scan', { profileId: 'p' });
    check(scan.body.alertSent === false && !scan.body.recipient, 'cancelled authorized scan logs without recipient leakage');
    check((await request('PATCH', '/api/profile/p/privacy', { is_hidden: true })).status === 401, 'anonymous withdrawal denied');
    check((await request('PATCH', '/api/profile/p/privacy', { is_hidden: true }, 'b')).status === 403, 'cross-owner withdrawal denied');
    check((await request('PATCH', '/api/profile/p/privacy', { is_hidden: true, status: 'active' }, 'a')).status === 400, 'privacy mass assignment denied');
    check((await request('POST', '/api/profile/toggle-status', { profileId: 'p', newStatus: 'false' }, 'a')).status === 400, 'status requires boolean');
    check((await request('PATCH', '/api/profile/p/privacy', { is_hidden: true }, 'a')).body.success === true, 'cancelled owner can persist privacy withdrawal');
    check(f.state.profiles[0].is_hidden === true, 'privacy state persisted');
    check((await request('GET', '/api/organizations/org/field-info?code=anything')).status === 403, 'missing configured worker code denied');
    f.state.organizations[0].field_access_code = 'SYNTHETIC';
    check((await request('GET', '/api/organizations/org/field-info?code=wrong')).status === 403, 'wrong worker code denied');
    check((await request('GET', '/api/organizations/org/field-info?code=SYNTHETIC')).body.success === true, 'configured worker code accepted');
    const redirect = await fetch(base + '/s/JGA-TEST', { redirect: 'manual' });
    check(redirect.status === 302 && redirect.headers.get('location') === '/p/p', 'legacy sticker resolver preserved');
    f.state.users[0].pdpa_consent_at = '2026-01-01'; f.state.users[1].pdpa_consent_at = '2026-01-01'; f.state.subscriptions[0].status = 'active';
    f.state.stickers[0].status = 'unclaimed';
    check((await request('POST', '/api/activate-sticker', { pin: 'JGA-TEST', profileId: 'p' }, 'b')).status === 403, 'foreign profile activation denied');
    check((await request('POST', '/api/activate-sticker', { pin: 'JGA-TEST', profileId: 'p' }, 'a')).body.success === true, 'eligible physical activation API preserved with mock RPC');
    check((await request('POST', '/api/activate-sticker', { pin: 'JGA-TEST', profileId: 'p' }, 'a')).body.success === false, 'repeat activation denied with mock RPC');
    f.state.profiles[0].is_hidden = false; f.fail();
    check((await request('PATCH', '/api/profile/p/privacy', { is_hidden: true }, 'a')).status === 503 && !f.state.profiles[0].is_hidden, 'failed privacy write never reports success');
    check((await request('POST', '/api/account/delete', { confirmation: 'DELETE' }, 'a')).status === 500, 'account deletion write failure reported');
    check((await request('GET', '/api/admin/check-access', undefined, 'a')).status === 404, 'ordinary owner cannot use admin API');
    check((await request('GET', '/api/admin/check-access', undefined, 'admin')).body.isAdmin === true, 'verified admin API remains accessible');
    check((await request('GET', '/api/admin/check-access', undefined, 'admin', 'bEaReR')).status === 200, 'bearer scheme is case insensitive');
    check((await request('GET', '/api/admin/check-access', undefined, 'admin', 'Basic')).status === 404, 'alternative authorization scheme is denied');
    const founderPath = '/api/admin/master/organizations';
    const noFounder = await request('GET', founderPath, undefined, 'admin');
    check(noFounder.status === 404 && noFounder.cacheControl.includes('no-store'), 'ordinary Admin receives non-cacheable Master denial');
    f.client.auth.getUser = async () => { throw Error('synthetic auth outage'); };
    const unavailable = await request('GET', '/api/profiles/user/a', undefined, 'a');
    check(unavailable.status === 401 && unavailable.cacheControl.includes('no-store'), 'auth outage fails closed for user route');
  } finally { await new Promise(resolve => server.close(resolve)); }
  const founder = fixture({ JAGA_MASTER_ADMIN_USER_ID: 'admin', JAGA_MASTER_ADMIN_EMAIL: 'founder@example.invalid' });
  founder.client.auth.getUser = async token => ({ data: { user: { id: token, email: 'FOUNDER@example.invalid' } } });
  const founderServer = founder.app.listen(0, '127.0.0.1');
  await new Promise(resolve => founderServer.once('listening', resolve));
  try {
    const masterUrl = `http://127.0.0.1:${founderServer.address().port}/api/admin/master/organizations`;
    const masterRequest = token => fetch(masterUrl, { headers: { Authorization: `Bearer ${token}` } });
    check((await masterRequest('admin')).status === 200, 'matching founder identity can reach Master organization route');
    founder.state.users[1].is_admin = true;
    check((await masterRequest('b')).status === 404, 'founder email without matching Auth ID cannot use Master route');
    founder.state.users[2].is_admin = 'true';
    check((await masterRequest('admin')).status === 404, 'truthy string Admin flag does not authorize founder access');
  } finally { await new Promise(resolve => founderServer.close(resolve)); }
  const securityCode = buildSync({ entryPoints: [path.join(root, 'api/security.ts')], platform: 'node', format: 'cjs', write: false }).outputFiles[0].text;
  const scope = { module: { exports: {} }, URL }; vm.runInNewContext(securityCode, scope);
  const allowed = scope.module.exports.simulatedPaymentsAllowed;
  const isolated = { NODE_ENV: 'test', JAGA_ISOLATED_TEST_MODE: 'true', ALLOW_SIMULATED_PAYMENTS: 'true', SUPABASE_URL: 'http://127.0.0.1:54321' };
  check(allowed(isolated), 'explicit loopback isolation allowed');
  for (const config of [{ NODE_ENV: 'production' }, { VERCEL_ENV: 'production' }, { VERCEL_ENV: 'preview' }, { VERCEL: '1' },
  { NODE_ENV: undefined }, { JAGA_ISOLATED_TEST_MODE: undefined }, { SUPABASE_URL: 'https://production.supabase.co' },
  { RESEND_API_KEY: 'synthetic' }, { SMS_API_KEY: 'synthetic' }, { SMS_API_ENDPOINT: 'https://sms.invalid' }]) {
    check(!allowed({ ...isolated, ...config }), 'ambiguous/hosted/remote/delivery environment denied');
  }
  const frontend = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
  const publicLoader = frontend.slice(frontend.indexOf('const loadPublicProfile'), frontend.indexOf('// Dispatch scan log'));
  check(!/db\.get(Profile|User|Contacts|Stickers)/.test(publicLoader), 'public loader has no database fallback');
  console.log(`S1 synthetic checks: ${passed} PASS; no live clients or notifications used.`);
}
module.exports = { fixture };
if (require.main === module) run().catch(error => { console.error(error); process.exitCode = 1; });
