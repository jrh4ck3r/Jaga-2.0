// Validate actual Vercel build output; never deploy, read .env, or contact a provider/database.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const http = require('node:http');
const { fork, spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');

function inventory(app) {
  const result = [];
  function walk(stack, prefix = '') {
    for (const layer of stack) {
      if (layer.route) {
        for (const route of [].concat(layer.route.path)) {
          for (const method of Object.keys(layer.route.methods)) result.push(`${method.toUpperCase()} ${prefix}${route}`);
        }
      } else if (layer.handle?.stack) {
        const mount = layer.regexp.source.replace(/\\\//g, '/').split('/?')[0].replace(/^\^/, '');
        assert.match(mount, /^\/[a-zA-Z0-9/_-]+$/, 'inventory supports only explicit literal router mounts');
        walk(layer.handle.stack, prefix + mount);
      }
    }
  }
  walk(app._router.stack);
  return result.sort();
}
function safeEnv() {
  const env = { NODE_ENV: 'production', VERCEL: '1', VERCEL_ENV: 'preview' };
  for (const key of ['PATH', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP']) if (process.env[key]) env[key] = process.env[key];
  return env;
}
function filesIn(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(item => {
    const file = path.join(directory, item.name);
    return item.isDirectory() ? filesIn(file) : [file];
  });
}
function functionDirs(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(item => {
    if (!item.isDirectory()) return [];
    const file = path.join(directory, item.name);
    return item.name.endsWith('.func') ? [file] : functionDirs(file);
  });
}
function readInventory(directory) {
  const result = spawnSync(process.execPath, [__filename, '--inventory', directory], {
    env: safeEnv(), cwd: directory, encoding: 'utf8', timeout: 20000,
  });
  assert.equal(result.status, 0, result.stderr);
  const line = result.stdout.split(/\r?\n/).find(line => line.startsWith('INVENTORY:'));
  assert.ok(line, 'packaged application inventory emitted');
  return JSON.parse(line.slice('INVENTORY:'.length));
}
function request(port, method, url, body = '', headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port, method, path: url, agent: false,
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), ...headers } }, res => {
      let text = ''; res.setEncoding('utf8'); res.on('data', chunk => { text += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text }));
    });
    req.setTimeout(10000, () => req.destroy(new Error('Loopback smoke test timed out')));
    req.on('error', reject); req.end(body);
  });
}
async function run() {
  const output = path.resolve(process.argv[2] || path.join(root, 'tmp/vercel-fixed-output'));
  const baseline = path.resolve(process.argv[3] || path.join(root, 'tmp/vercel-baseline-output'));
  const bridge = path.resolve(process.argv[4] || path.join(root, 'tmp/vercel-tools/node_modules/@vercel/node/dist/dev-server.mjs'));
  const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  assert.deepEqual(config.builds.filter(build => build.use === '@vercel/node').map(build => build.src), ['api/index.ts']);
  const functions = functionDirs(path.join(output, 'functions'));
  assert.equal(functions.length, 1, 'exactly ONE packaged function, not just one source glob');
  const folder = functions[0];
  const manifest = JSON.parse(fs.readFileSync(path.join(folder, '.vc-config.json'), 'utf8'));
  assert.equal(manifest.runtime, 'nodejs24.x');
  assert.equal(manifest.handler, 'api/index.js');
  const outputManifest = JSON.parse(fs.readFileSync(path.join(output, 'config.json'), 'utf8'));
  assert.equal(outputManifest.version, 3);
  const functionUrl = '/' + path.relative(path.join(output, 'functions'), folder).replace(/\\/g, '/').replace(/\.func$/, '');
  for (const route of outputManifest.routes.filter(route => route.dest?.startsWith('/api'))) {
    assert.equal(route.dest.split('?')[0], functionUrl, 'generated rewrites must target the actual function artifact, including its legacy source extension');
  }
  for (const url of ['/api', '/api/config', '/api/admin/documents', '/api/payments/chip/webhook', '/s/JGA-SYNTHETIC', '/.env', '/server.cjs']) {
    const route = outputManifest.routes.find(route => route.dest && new RegExp(route.src).test(url));
    assert.equal(route?.dest.split('?')[0], functionUrl, `manifest dispatches ${url} to the consolidated function`);
  }
  const bytes = filesIn(folder).reduce((sum, file) => sum + fs.statSync(file).size, 0);
  assert.ok(bytes < 250 * 1024 * 1024, 'function within uncompressed Node function size limit');
  for (const file of ['index.html', 'company-profile/index.html', 'founder/index.html', 'logo.png']) {
    assert.ok(fs.existsSync(path.join(output, 'static', file)), `static output preserved: ${file}`);
  }
  assert.ok(!filesIn(path.join(output, 'static')).some(file => /(?:^|[/\\])(?:\.env[^/\\]*|server\.cjs(?:\.map)?)$/.test(file)), 'no backend bundles or environment files in static output');
  const previous = path.join(baseline, 'functions/api/index.func');
  const oldRoutes = readInventory(previous), newRoutes = readInventory(folder);
  assert.deepEqual(newRoutes.routes, oldRoutes.routes, 'every registered method/path preserved');
  for (const directory of ['api', 'shared', 'src']) {
    for (const file of filesIn(path.join(previous, directory)).filter(file => file.endsWith('.js'))) {
      const relative = path.relative(previous, file);
      assert.deepEqual(fs.readFileSync(path.join(folder, relative)), fs.readFileSync(file), `compiled module unchanged: ${relative}`);
    }
  }
  console.log(`PASS ${functionDirs(path.join(baseline, 'functions')).length} -> ${functions.length} actual functions; ${newRoutes.routes.length} method/path registrations unchanged; ${bytes} bytes; ${manifest.runtime}`);
  console.log(`PASS credential-free local cold module imports: baseline ${oldRoutes.importMs.toFixed(1)} ms; consolidated ${newRoutes.importMs.toFixed(1)} ms (not Vercel cold-start SLA)`);
  const qa = path.join(root, 'tmp/vercel-function-verification'); fs.mkdirSync(qa, { recursive: true });
  fs.writeFileSync(path.join(qa, 'endpoints.json'), JSON.stringify(newRoutes.routes, null, 2));
  const keys = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const env = { ...safeEnv(), CHIP_MODE: 'test', CHIP_API_KEY: 'synthetic-no-provider-requests',
    CHIP_BRAND_ID: crypto.randomUUID(), CHIP_WEBHOOK_VERIFY_SIGNATURE: 'true',
    CHIP_WEBHOOK_PUBLIC_KEY: keys.publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    VERCEL_DEV_ENTRYPOINT: manifest.handler, VERCEL_DEV_CONFIG: JSON.stringify({ helpers: true }) };
  const child = fork(bridge, [], { cwd: folder, env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  let logs = ''; child.stdout.on('data', chunk => { logs += chunk; }); child.stderr.on('data', chunk => { logs += chunk; });
  try {
    const address = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Vercel bridge startup timed out')), 20000);
      child.once('message', message => { clearTimeout(timer); resolve(message); });
      child.once('exit', code => { clearTimeout(timer); reject(new Error(`Vercel bridge exited ${code}: ${logs}`)); });
    });
    assert.ok(address.port);
    const checks = [['GET', '/api/config', 200], ['GET', '/api/health', 200],
      ['HEAD', '/api/health', 200], ['GET', '/api/profile/SYNTHETIC-NONEXISTENT', 200],
      ['GET', '/s/JGA-SYNTHETIC', 302],
      ['GET', '/api/admin/check-access', 404], ['GET', '/api/admin/overview', 404],
      ['GET', '/api/admin/organizations', 404], ['GET', '/api/admin/document-settings', 404],
      ['GET', '/api/admin/documents', 404], ['GET', '/api/admin/legal/templates', 404],
      ['POST', '/api/payments/chip/checkout', 401], ['GET', '/api/security', 404],
      ['GET', '/api/masterAdminControls', 404], ['GET', '/.env', 404],
      ['GET', '/api/index.ts', 404],
      ['POST', '/api/admin/documents', 404],
      ['DELETE', '/api/admin/master/organizations/11111111-1111-4111-8111-111111111111', 404],
      ['OPTIONS', '/api/payments/chip/checkout', 200]];
    const master = newRoutes.routes.find(route => route.startsWith('GET /api/') && /master/.test(route));
    assert.ok(master, 'master route registered'); checks.push(['GET', master.slice(4), 404]);
    for (const [method, url, status] of checks) {
      const response = await request(address.port, method, url);
      assert.equal(response.status, status, `${method} ${url}: ${response.text}`);
      if (method === 'OPTIONS') assert.match(response.headers.allow, /POST/);
      if (method === 'HEAD') assert.equal(response.text, '');
      console.log(`PASS Vercel Node bridge ${method} ${url} -> ${status}`);
    }
    const raw = '{  "id" : "not-a-uuid", "event_type": "paid", "note": "Melayu 王" }\n';
    const signature = crypto.sign('RSA-SHA256', Buffer.from(raw), keys.privateKey).toString('base64');
    const signed = await request(address.port, 'POST', '/api/payments/chip/webhook', raw, { 'X-Signature': signature });
    assert.equal(signed.status, 400, signed.text);
    assert.equal(JSON.parse(signed.text).code, 'INVALID_WEBHOOK', 'signature passes over exact raw whitespace/UTF-8, then payload validation denies before database access');
    for (const [body, header] of [[raw + ' ', signature], [raw, 'Zm9yZ2Vk']]) {
      const denied = await request(address.port, 'POST', '/api/payments/chip/webhook', body, { 'X-Signature': header });
      assert.equal(denied.status, 401); assert.equal(JSON.parse(denied.text).code, 'INVALID_SIGNATURE');
    }
    assert.ok(!/ERR_MODULE_NOT_FOUND|Cannot find module/.test(logs));
    console.log('PASS raw UTF-8 webhook body/signature preserved through real Vercel Node bridge; forged/modified callbacks rejected; no database/provider configured');
    fs.writeFileSync(path.join(qa, 'summary.json'), JSON.stringify({ functions: functions.length, bytes, runtime: manifest.runtime, endpoints: newRoutes.routes.length, baselineImportMs: oldRoutes.importMs, importMs: newRoutes.importMs, smokeChecks: checks.length + 3 }, null, 2));
  } finally {
    child.kill();
  }
}
if (process.argv[2] === '--inventory') {
  (async () => {
    // Also safe when this diagnostic mode is called directly from the repository root.
    process.chdir(process.argv[3]);
    assert.ok(!fs.existsSync('.env'), 'packaging tests must never load an environment file');
    const clean = safeEnv();
    for (const key of Object.keys(process.env)) delete process.env[key];
    Object.assign(process.env, clean);
    globalThis.fetch = async () => { throw new Error('External requests forbidden'); };
    const start = performance.now();
    let app = await import(pathToFileURL(path.join(process.argv[3], 'api/index.js')).href);
    const importMs = performance.now() - start;
    for (let n = 0; n < 5 && app.default; n++) app = app.default;
    console.log('INVENTORY:' + JSON.stringify({ routes: inventory(app), importMs }));
  })().catch(error => { console.error(error); process.exitCode = 1; });
} else run().catch(error => { console.error(error); process.exitCode = 1; });
