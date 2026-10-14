require('./require_isolated_test.cjs');
const path = require('path');
const source = require('esbuild').buildSync({ entryPoints: [path.resolve(__dirname, '../api/index.ts')],
  bundle: true, platform: 'node', format: 'cjs', packages: 'external', write: false }).outputFiles[0].text;
const apiModule = new (require('module'))(path.resolve(__dirname, '../isolated-test-api.cjs'));
apiModule.filename = path.resolve(__dirname, '../isolated-test-api.cjs');
apiModule.paths = module.paths;
apiModule._compile(source, apiModule.filename);
module.exports = apiModule.exports.default;
