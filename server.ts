import app from './api/index.js';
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
