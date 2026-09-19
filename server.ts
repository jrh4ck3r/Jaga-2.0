import app from './api/index';
import express from 'express';
import path from 'path';

const PORT = 3000;

// Vite Middleware for Development & Production Static Fallback
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Jaga Full-Stack Server running on port ${PORT}`);
  });
}

// Export Express app
export default app;

// Only start standalone HTTP server in non-serverless environments (local dev, Docker)
if (process.env.VERCEL !== '1' && !process.env.VERCEL_ENV) {
  startServer();
}
