import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * D-35: "/" is the landing page (index.html) and every other route is the SPA (app.html).
 * Production does this in deploy/web-nginx.conf; this plugin does the same on the dev server and in preview.
 */
function landingAndSpa(): Plugin {
  const rewrite = (url: string | undefined): string | undefined => {
    if (url === undefined) return url;
    const path = url.split('?')[0] ?? '';
    if (path === '/' || path === '/index.html') return url;
    // Files (a dot in the last segment), the API, and Vite's own paths are served as they are.
    if (
      path.startsWith('/api/') ||
      path.startsWith('/@') ||
      path.startsWith('/src/') ||
      path.startsWith('/node_modules/')
    )
      return url;
    if (/\.[a-z0-9]+$/i.test(path)) return url;
    return '/app.html';
  };
  return {
    name: 'bbh-landing-and-spa',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        req.url = rewrite(req.url);
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        req.url = rewrite(req.url);
        next();
      });
    },
  };
}

const entry = (file: string): string => resolve(import.meta.dirname, file);

export default defineConfig({
  plugins: [react(), landingAndSpa()],
  appType: 'mpa',
  build: {
    // Hashed bundles go to /app-assets/; /assets/ holds the landing page's kit and photographs (public/assets).
    assetsDir: 'app-assets',
    rolldownOptions: { input: { index: entry('index.html'), app: entry('app.html') } },
  },
  server: {
    // Local development: forward API calls to the Express API (production uses NGINX, PA3 §3.5).
    proxy: { '/api': 'http://127.0.0.1:3000' },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
