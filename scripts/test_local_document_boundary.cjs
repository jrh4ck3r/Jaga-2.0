// Pure boundary tests: no .env, database, HTTP server, PDF writes or external service calls.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { buildSync } = require('esbuild');
const code = file => buildSync({ entryPoints: [file], bundle: true, platform: 'node', format: 'cjs', packages: 'external', write: false }).outputFiles[0].text;
const adapter = code('scripts/localDocuments.ts'); let count = 0;
for (const [argv, env] of [[[], {}], [['--local-documents'], { NODE_ENV: 'production' }], [['--local-documents'], { VERCEL: '1' }], [['--local-documents'], { VERCEL_ENV: 'preview' }]]) {
  const scope = { module: { exports: {} }, require, process: { argv, env } }; vm.runInNewContext(adapter, scope);
  assert.throws(() => scope.module.exports.registerLocalDocuments({}, 'unused', 'unused', async x => x), /localhost/); count++;
}
const scope = { module: { exports: {} } }; vm.runInNewContext(code('shared/localDocumentFields.ts'), scope);
const valid = scope.module.exports.validLocalDocumentValues;
assert(valid({ support_terms: '', agreement_start_date: '' })); count++;
for (const input of [{ path: '../outside.json' }, { agreement_date: '2026-10-15' }, { organization_verified: 'yes' },
  { recurring_worker_rate: '0.01' }, { worker_name: 'Synthetic worker' }, { agreement_start_date: '2026-02-30' },
  { agreement_start_date: '2026-11-01', agreement_end_date: '2026-10-31' }, { support_terms: '{{injection}}' }]) {
  assert(!valid(input)); count++;
}
console.log(`Local document boundary checks: ${count} PASS; production/Preview/implicit mode and nonfactual writes denied.`);
// Reusable local entry must not pull customer presets, advanced DB screens or file routes into Vercel.
const fs = require('node:fs');
const entry = fs.readFileSync('src/localDocumentMain.tsx', 'utf8');
assert(!/spsOnboarding|AdminDocumentCentre/.test(entry));
const ui = buildSync({ entryPoints: ['src/localDocumentMain.tsx'], bundle: true, platform: 'browser',
  write: false, loader: { '.css': 'empty' }, metafile: true, logLevel: 'silent' });
assert(!Object.keys(ui.metafile.inputs).some(name => /spsOnboarding|AdminLegalLibrary|localOrganizationDrafts|lib\/db\./.test(name)));
const api = buildSync({ entryPoints: ['api/index.ts'], bundle: true, platform: 'node', format: 'cjs',
  packages: 'external', write: false, metafile: true });
assert(!Object.keys(api.metafile.inputs).some(name => /localDocuments|localDocumentFields/.test(name)));
console.log('PASS reusable UI excludes customer/DB modules; Vercel API excludes local filesystem adapter');
