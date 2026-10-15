import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { localDocumentFields, validLocalDocumentValues } from '../shared/localDocumentFields';

const execute = promisify(execFile);
const loopback = (host: string) => ['localhost', '127.0.0.1', '[::1]'].includes(host);

/** Explicit localhost operator mode only. Kept outside Vercel's API directory. */
export function registerLocalDocuments(app: express.Express, root: string, playwrightModule: string, transformHtml: (html: string) => Promise<string>) {
  if (!process.argv.includes('--local-documents') || process.env.NODE_ENV === 'production' || process.env.VERCEL || process.env.VERCEL_ENV) {
    throw new Error('Project document files are available only in explicitly started localhost mode');
  }
  const token = crypto.randomBytes(32).toString('hex');
  const packages = path.resolve(root, 'documents/b2b');
  const packageFlag = process.argv.indexOf('--document-package');
  const choices = fs.existsSync(packages) ? fs.readdirSync(packages).filter(name =>
    /^[a-zA-Z0-9_-]+$/.test(name) && fs.existsSync(path.join(packages, name, 'source/package_manifest.json'))
      && fs.existsSync(path.join(packages, name, 'source/generate_package.cjs'))) : [];
  const packageId = packageFlag >= 0 ? process.argv[packageFlag + 1] : choices.length === 1 ? choices[0] : '';
  if (!packageId || !choices.includes(packageId)) throw new Error('Select one existing private package with --document-package <folder-name>');
  const folder = path.resolve(packages, packageId);
  const source = path.join(folder, 'source');
  let busy = false;
  // Fail closed if any package directory is redirected through a symlink/junction.
  const canonical = fs.realpathSync(folder);
  if (canonical.toLowerCase() !== folder.toLowerCase() || fs.realpathSync(source) !== path.join(canonical, 'source')) throw new Error('Package must remain inside the project directory');
  const assertLocal = () => {
    if (fs.realpathSync(folder) !== canonical || fs.realpathSync(source) !== path.join(canonical, 'source')) throw new Error('Unexpected package location');
  };
  const sourceFile = (name: string) => {
    if (path.basename(name) !== name) throw new Error('Unexpected source filename');
    const file = path.join(source, name);
    if (!fs.lstatSync(file).isFile() || fs.realpathSync(file) !== file) throw new Error('Unexpected source file location');
    return file;
  };
  const read = (name: string) => JSON.parse(fs.readFileSync(sourceFile(name), 'utf8'));
  // Customer identity and its generator remain private package inputs, never app constants.
  const identities = fs.readdirSync(source).filter(name => name.endsWith('.json')).filter(name => {
    const value = read(name);
    return typeof value.business_name === 'string' && typeof value.registration_number === 'string';
  });
  if (identities.length !== 1) throw new Error('Package requires exactly one verified identity source JSON');
  const identityFile = identities[0];
  app.use(['/local-documents', '/api/local-documents'], (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    let host: URL;
    try { host = new URL(`http://${req.headers.host || 'invalid'}`); } catch { return res.status(403).json({ error: 'Invalid local host' }); }
    if (!loopback(host.hostname) || !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress || '')
      || req.headers.origin && req.headers.origin !== `http://${req.headers.host}`
      || req.headers['sec-fetch-site'] === 'cross-site') return res.status(403).json({ error: 'Local operator access required' });
    next();
  });
  app.get('/local-documents', async (_req, res) => {
    try {
      const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="jaga-local-document-token" content="${token}"><title>Jaga Document Maker</title></head><body><div id="root"></div><script type="module" src="/src/localDocumentMain.tsx"></script></body></html>`;
      res.type('html').send(await transformHtml(html));
    } catch { res.status(503).send('Local document UI could not be loaded.'); }
  });
  const router = express.Router();
  router.use((req, res, next) => {
    if (req.headers['x-jaga-local-document-token'] !== token) return res.status(403).json({ error: 'Start the authorized localhost document workspace' });
    try { assertLocal(); next(); } catch { res.status(503).json({ error: 'Package location is unavailable' }); }
  });
  router.use(express.json({ limit: '40kb' }));
  const packet = () => {
    const generated = read('generated_documents.json'); const identity = read(identityFile);
    const terms = read('commercial_terms.json');
    return { company: { id: packageId, name: identity.business_name, registration: identity.registration_number }, packagePath: `documents/b2b/${packageId}`,
      documents: generated.documents.map((item: any, index: number) => ({ id: String(index), file: item.file, title: item.document.title, reference: item.document.reference, document: item.document })),
      fields: localDocumentFields, values: fs.existsSync(path.join(source, 'maker_values.json')) ? read('maker_values.json') : {},
      terms: { workerRate: terms.recurring_rate.amount, stickerRate: terms.physical_sticker.unit_price,
        initialWorkers: terms.initial_order_only.worker_allocation, initialStickers: terms.initial_order_only.physical_stickers,
        initialTotal: (terms.initial_order_only.illustrative_first_invoice_before_tax_cents / 100).toFixed(2),
        initialTermMonths: terms.initial_term_months, noticeDays: terms.termination_notice_calendar_days,
        earlyTerminationFee: String(terms.early_termination_fee ?? 'Pending confirmation'), continuation: terms.continuation || 'Pending confirmation' } };
  };
  // The selected private package is fixed at startup. Legacy package-name URLs stay read-compatible.
  router.param('packageId', (req, res, next, value) => value === 'package' || value === packageId ? next() : res.status(404).end());
  router.get('/:packageId', (_req, res) => { try { res.json(packet()); } catch { res.status(503).json({ error: 'Generate the selected private package before opening the maker' }); } });
  router.post('/:packageId/generate', async (req, res) => {
    if (!validLocalDocumentValues(req.body)) return res.status(400).json({ error: 'Only the listed factual fields can be edited; prices and legal clauses are fixed' });
    if (busy) return res.status(409).json({ error: 'A package is already being generated. Please wait and retry.' });
    busy = true;
    const target = path.join(source, 'maker_values.json');
    try {
      const manifest = read('package_manifest.json');
      if (manifest.executed || manifest.legal_approved || manifest.issued || manifest.signed
        || ['issued', 'signed', 'executed'].includes(String(manifest.status || manifest.document_status).toLowerCase())) throw new Error('Retained execution/approval material must not be overwritten');
      for (const item of [...manifest.documents, ...(manifest.combined_review_pack ? [manifest.combined_review_pack] : [])]) {
        const candidate = path.resolve(folder, item.file);
        if (!candidate.startsWith(folder + path.sep) || fs.realpathSync(candidate) !== path.join(canonical, item.file)
          || crypto.createHash('sha256').update(fs.readFileSync(candidate)).digest('hex') !== item.sha256) throw new Error('Retained PDF changed; preserving possible execution material');
      }
      if (fs.existsSync(target) && fs.lstatSync(target).isSymbolicLink()) throw new Error('Unexpected source file location');
      // Selecting another existing document is not a reason to rewrite the package/PDF timestamps.
      const generator = sourceFile('generate_package.cjs');
      const inputs = [generator, ...[identityFile, 'commercial_terms.json', 'pending_fields.json'].map(sourceFile),
        ...fs.readdirSync(path.join(root, 'shared')).filter(name => name.endsWith('.ts')).map(name => path.join(root, 'shared', name)), path.join(root, 'src/lib/corporateLetterhead.ts')];
      const sourceChanged = inputs.some(file => fs.statSync(file).mtimeMs > Date.parse(manifest.prepared_at));
      if (!sourceChanged && fs.existsSync(target) && JSON.stringify(read('maker_values.json')) === JSON.stringify(req.body)) return res.json(packet());
      // Fixed filename and whitelisted JSON only; no browser-controlled paths or shell commands.
      fs.writeFileSync(target, JSON.stringify(req.body, null, 2) + '\n');
      await execute(process.execPath, [generator, playwrightModule, '--replace-unexecuted-review'],
        { cwd: root, timeout: 120000, windowsHide: true, maxBuffer: 1024 * 1024 });
      res.json(packet());
    } catch (error) {
      // Inputs remain on disk/in the form for retry; never claim a generated PDF on failure.
      res.status(503).json({ error: (error as Error).message.startsWith('Command failed') ? 'PDF generation failed. Source details are saved; no completion is confirmed. Retry after checking local renderer availability.' : (error as Error).message });
    } finally { busy = false; }
  });
  router.get('/:packageId/document/:id/:format', (req, res) => {
    if (busy) return res.status(409).json({ error: 'Generation in progress; wait for completion' });
    if (!/^\d{1,2}$/.test(req.params.id) || !['html', 'pdf'].includes(req.params.format)) return res.status(404).end();
    try {
      const item = read('package_manifest.json').documents[Number(req.params.id)];
      if (!item) return res.status(404).end();
      const file = req.params.format === 'pdf' ? path.resolve(folder, item.file) : path.join(source, 'rendered', path.basename(item.file).replace(/\.pdf$/, '.html'));
      if (!file.startsWith(folder + path.sep) || !fs.realpathSync(file).startsWith(canonical + path.sep)) throw new Error('Unexpected document location');
      // Authenticated fetch reads bytes; the UI supplies the safe, manifest-derived download name.
      // Do not turn the fetch response itself into a browser navigation/download.
      res.type(req.params.format === 'pdf' ? 'application/pdf' : 'text/html').send(fs.readFileSync(file));
    } catch { res.status(503).json({ error: 'Document is unavailable; regenerate the package safely' }); }
  });
  app.use('/api/local-documents', router);
}
