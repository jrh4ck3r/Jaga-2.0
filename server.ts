import app from './api/index';
import express from 'express';
import path from 'path';
import fs from 'fs';

const PORT = Number(process.env.PORT) || 3000;

process.on('uncaughtException', (err) => {
  console.error('[Server] Uncaught exception:', err);
});

process.on('unhandledRejection', (reason) => {
  console.error('[Server] Unhandled rejection:', reason);
});

process.on('beforeExit', (code) => {
  console.warn(`[Server] beforeExit event with code: ${code}`);
});

process.on('exit', (code) => {
  console.warn(`[Server] exit event with code: ${code}`);
});

// Vite Middleware for Development & Production Static Fallback
async function startServer() {
  // Explicit local file workspace uses its own app: no database/API routes are reachable.
  if (process.argv.includes('--local-documents')) {
    if (process.env.NODE_ENV === 'production' || process.env.VERCEL || process.env.VERCEL_ENV) throw new Error('Local document mode is unavailable on hosted/production environments');
    const localApp = express();
    const { registerLocalDocuments } = await import('./scripts/localDocuments');
    const moduleFlag = process.argv.indexOf('--playwright-module');
    const playwrightModule = moduleFlag >= 0 ? process.argv[moduleFlag + 1] : 'playwright';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ server: { middlewareMode: true,
      watch: { ignored: ['**/documents/**', '**/output/**', '**/tmp/**'] },
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/documents/**',
        '**/tmp/**', '**/backups/**', '**/local-backups/**', '**/output/**', '**/shared/spsOnboarding.ts'] } }, appType: 'spa' });
    registerLocalDocuments(localApp, process.cwd(), playwrightModule, html => vite.transformIndexHtml('/local-documents', html));
    localApp.get('/', (_req, res) => res.redirect('/local-documents'));
    localApp.use('/api', (_req, res) => res.status(404).json({ error: 'Only local document operations are available in this workspace' }));
    localApp.use(vite.middlewares);
    const portFlag = process.argv.indexOf('--port');
    const localPort = portFlag >= 0 ? Number(process.argv[portFlag + 1]) : 3105;
    localApp.listen(localPort, '127.0.0.1', () => console.log(`Local document workspace: http://127.0.0.1:${localPort}/local-documents`));
    return;
  }
  const distPath = path.join(process.cwd(), 'dist');
  const hasDist = fs.existsSync(path.join(distPath, 'index.html'));

  if (process.env.NODE_ENV === 'production' || hasDist) {
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch (viteErr) {
      console.error('[Server] Vite dev server error:', viteErr);
    }
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Jaga Full-Stack Server running on port ${PORT}`);
  });

  server.on('error', (err: any) => {
    console.error('[Server] HTTP server encountered an error:', err);
  });

  // Keep event loop active indefinitely
  setInterval(() => {}, 60000);
}

// Export Express app
export default app;

// Only start standalone HTTP server in non-serverless environments (local dev, Docker)
if (process.env.VERCEL !== '1' && !process.env.VERCEL_ENV) {
  startServer();
}
