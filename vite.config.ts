import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { business, profileMetadata } from './src/publicProfiles/content';

// Vite's SPA fallback otherwise serves the main application for extensionless URLs.
function rewritePublicProfilePath(req: { url?: string }, _res: unknown, next: () => void) {
  const [pathname, query] = (req.url || '').split('?');
  const route = pathname.replace(/\/$/, '');
  if (Object.hasOwn(profileMetadata, route)) {
    req.url = `${route}/index.html${query === undefined ? '' : `?${query}`}`;
  }
  next();
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), {
      name: 'public-business-profile-metadata',
      configureServer(server) { server.middlewares.use(rewritePublicProfilePath); },
      configurePreviewServer(server) { server.middlewares.use(rewritePublicProfilePath); },
      transformIndexHtml: {
        order: 'pre',
        handler(html, context) {
          const route = (Object.keys(profileMetadata) as Array<keyof typeof profileMetadata>)
            .find(route => context.filename.replace(/\\/g, '/').endsWith(`${route}/index.html`));
          if (!route) return html;
          const meta = profileMetadata[route];
          return { html, tags: [
            { tag: 'title', children: meta.title },
            { tag: 'meta', attrs: { name: 'description', content: meta.description } },
            { tag: 'meta', attrs: { name: 'robots', content: 'noindex, follow' } },
            { tag: 'link', attrs: { rel: 'canonical', href: `${business.website}${route}` } },
            ...Object.entries({ 'og:type': 'website', 'og:locale': 'en_MY', 'og:site_name': business.name,
              'og:title': meta.title, 'og:description': meta.description, 'og:url': `${business.website}${route}`,
              'og:image': `${business.website}/business-profile-share.png`, 'og:image:width': '1200',
              'og:image:height': '630', 'og:image:alt': 'JAGA Technologies — Emergency QR identification and workforce safety',
            }).map(([property, content]) => ({ tag: 'meta', attrs: { property, content } })),
            { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' } },
          ].map(tag => ({ ...tag, injectTo: 'head' as const })) };
        },
      },
    }],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      chunkSizeWarningLimit: 600,
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          companyProfile: path.resolve(__dirname, 'company-profile/index.html'),
          founder: path.resolve(__dirname, 'founder/index.html'),
        },
        output: {
          // Do not pull shared dependencies into a lazy manual chunk. In
          // particular, shared helpers must not eagerly import the PDF engine.
          onlyExplicitManualChunks: true,
          manualChunks(id) {
            if (id.includes('node_modules/three') || id.includes('three/build') || id.includes('three/examples')) {
              return 'three-vendor';
            }
            if (id.includes('node_modules/jspdf') || id.includes('node_modules/html2canvas') || id.includes('node_modules/dompurify') || id.includes('node_modules/canvg')) {
              return 'pdf-vendor';
            }
            if (id.includes('node_modules/@supabase')) {
              return 'supabase-vendor';
            }
            if (id.includes('node_modules/lucide-react')) {
              return 'lucide-vendor';
            }
            if (id.includes('node_modules/qrcode')) {
              return 'qrcode-vendor';
            }
          }
        }
      }
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
