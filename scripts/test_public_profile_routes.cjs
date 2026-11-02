// Local frontend-only dev/preview servers. Never loads the API or creates a Supabase client.
const assert = require('node:assert/strict');
const http = require('node:http');
function readHtml(url) {
  return new Promise((resolve, reject) => {
    const request = http.get(url, { agent: false }, response => {
      let html = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { html += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, html }));
      response.on('error', reject);
    });
    request.setTimeout(15000, () => request.destroy(new Error(`HTML request timed out: ${url}`)));
    request.on('error', reject);
  });
}
(async () => {
  const { createServer, preview, loadConfigFromFile } = await import('vite');
  const loaded = await loadConfigFromFile({ command: 'serve', mode: 'development' });
  const profilePlugin = loaded.config.plugins.flat().find(plugin => plugin.name === 'public-business-profile-metadata');
  assert.ok(profilePlugin, 'use the real routing/metadata plugin from the application configuration');
  const frontendHtmlConfig = { configFile: false, plugins: [profilePlugin], logLevel: 'error' };
  for (const mode of ['development', 'preview']) {
    const instance = mode === 'development'
      // This is an HTML routing test. Do not scan/prebundle unrelated admin/3D dependencies.
      // The production browser suite separately loads and exercises the actual built JS.
      ? await createServer({ ...frontendHtmlConfig, server: { host: '127.0.0.1', port: 0, preTransformRequests: false },
          optimizeDeps: { noDiscovery: true, include: [] } })
      : await preview({ ...frontendHtmlConfig, preview: { host: '127.0.0.1', port: 0 } });
    const server = instance.httpServer;
    try {
      if (mode === 'development') await instance.listen();
      const base = `http://127.0.0.1:${server.address().port}`;
      for (const route of ['/company-profile', '/founder']) {
        for (const suffix of ['', '/', '?shared=whatsapp']) {
          const response = await readHtml(base + route + suffix);
          const { html } = response;
          assert.equal(response.status, 200);
          assert.match(html, /name="robots" content="noindex, follow"/);
          assert.ok(html.includes(`https://jagamy.com${route}`));
          if (mode === 'development') assert.ok(html.includes('/src/publicProfiles/main.tsx'));
          console.log(`PASS ${mode} ${route}${suffix}`);
        }
      }
      const main = await readHtml(base + '/');
      assert.match(main.html, /Emergency Medical ID for Motorcyclists/);
      console.log(`PASS ${mode} root application unchanged`);
    } finally {
      server.closeAllConnections();
      if (mode === 'development') await instance.close();
      else await new Promise(resolve => server.close(resolve));
    }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
