// Exercise native Node ESM output, without a bundler, .env files or live services.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const cache = path.join(root, 'node_modules', '.cache');
fs.mkdirSync(cache, { recursive: true });
const output = fs.mkdtempSync(path.join(cache, 'jaga-serverless-esm-'));
try {
  const program = ts.createProgram([path.join(root, 'api/index.ts')], {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    esModuleInterop: true,
    skipLibCheck: true,
    rootDir: root,
    outDir: output,
    noEmitOnError: true,
  });
  const diagnostics = ts.getPreEmitDiagnostics(program);
  assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, {
    getCanonicalFileName: name => name,
    getCurrentDirectory: () => root,
    getNewLine: () => '\n',
  }));
  assert.equal(program.emit().emitSkipped, false);
  assert.ok(fs.existsSync(path.join(output, 'api/security.js')), 'security module must be emitted');
  const visited = new Set();
  function trace(file) {
    if (visited.has(file)) return;
    assert.ok(file.startsWith(output + path.sep), 'local imports must stay in the emitted release');
    assert.ok(fs.existsSync(file), 'missing emitted module: ' + file);
    visited.add(file);
    const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    function visit(node) {
      const specifier = (ts.isImportDeclaration(node) || ts.isExportDeclaration(node))
        ? node.moduleSpecifier
        : ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword
          ? node.arguments[0] : undefined;
      if (specifier && ts.isStringLiteral(specifier) && specifier.text.startsWith('.')) {
        assert.ok(specifier.text.endsWith('.js'), 'native ESM import needs .js: ' + specifier.text);
        trace(path.resolve(path.dirname(file), specifier.text));
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  trace(path.join(output, 'api/index.js'));
  console.log('PASS complete emitted runtime graph (' + visited.size + ' modules):');
  for (const file of [...visited].sort()) console.log('  ' + path.relative(output, file));
  fs.writeFileSync(path.join(output, 'package.json'), '{"type":"module"}\n');
  fs.writeFileSync(path.join(output, 'smoke.mjs'), `
import assert from 'node:assert/strict';
import http from 'node:http';
// Fail if any route tries to contact Supabase, email or another external service.
globalThis.fetch = async () => { throw new Error('External fetch forbidden in startup test'); };
const { default: app } = await import('./api/index.js');
const server = app.listen(0, '127.0.0.1');
await new Promise(resolve => server.once('listening', resolve));
const paths = ['/api/config', '/api/admin/check-access', '/api/admin/overview',
  '/api/admin/organizations', '/api/admin/document-settings', '/api/admin/legal/templates',
  '/api/profile/SYNTHETIC-NONEXISTENT'];
try {
  for (const route of paths) {
    const response = await new Promise((resolve, reject) => {
      http.get({ hostname: '127.0.0.1', port: server.address().port, path: route }, res => {
        let body = ''; res.on('data', chunk => { body += chunk; });
        res.on('end', () => resolve({ status: res.statusCode, body }));
      }).on('error', reject);
    });
    if (route === '/api/config') assert.equal(response.status, 200);
    else if (route.startsWith('/api/profile/')) {
      assert.equal(response.status, 200);
      assert.equal(JSON.parse(response.body).success, false);
      assert.match(JSON.parse(response.body).message, /Supabase not configured/);
    }
    else assert.ok([401, 403, 404].includes(response.status), route + ' must deny anonymous access');
    assert.doesNotThrow(() => JSON.parse(response.body), route + ' must return JSON');
    console.log('PASS GET ' + route + ' -> ' + response.status);
  }
} finally { await new Promise(resolve => server.close(resolve)); }
console.log('PASS native ESM startup ' + process.version + ' (production env; no credentials)');
`);
  // Deliberate allowlist: do not inherit Supabase, delivery credentials or NODE_OPTIONS.
  const env = { NODE_ENV: 'production', VERCEL: '1', VERCEL_ENV: 'production' };
  for (const name of ['SystemRoot', 'WINDIR', 'PATH', 'TEMP', 'TMP']) {
    if (process.env[name]) env[name] = process.env[name];
  }
  const result = spawnSync(process.env.JAGA_TEST_NODE || process.execPath, ['smoke.mjs'], {
    cwd: output, env, encoding: 'utf8', timeout: 30000,
  });
  process.stdout.write(result.stdout || '');
  process.stderr.write(result.stderr || '');
  if (result.error) throw result.error;
  assert.equal(result.status, 0, 'native serverless ESM startup must succeed');
} finally {
  assert.equal(path.dirname(output), cache);
  assert.ok(path.basename(output).startsWith('jaga-serverless-esm-'));
  fs.rmSync(output, { recursive: true, force: true });
}
