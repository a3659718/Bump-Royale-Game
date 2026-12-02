/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

/**
 * Content Security Policy injected into the production HTML only (the dev server
 * needs inline scripts for hot reload). Phaser needs data:/blob: images for its
 * generated textures; no remote origins are allowed at all.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

/** Files from public/ the game needs offline (paths relative to the site root). */
const PUBLIC_PRECACHE = [
  './index.html',
  './favicon.svg',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

/**
 * Cache strategy:
 * - page navigations: network first (players always get the newest version when
 *   online), cached page when offline;
 * - hashed build files under assets/: cache first (they never change);
 * - everything else same-origin: network first with a cached fallback.
 */
function serviceWorkerSource(cacheName: string, files: string[]): string {
  return `/* Bump Royale service worker — generated at build time. */
const CACHE = ${JSON.stringify(cacheName)};
const PRECACHE = ${JSON.stringify(files)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('bump-royale-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request, fallbackUrl) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(fallbackUrl || request, response.clone());
    return response;
  } catch (e) {
    const hit = (await cache.match(fallbackUrl || request)) || (await cache.match(request));
    if (hit) return hit;
    throw e;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/version.json')) return; // always live
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, new URL('./', self.registration.scope).href));
  } else if (url.pathname.includes('/assets/')) {
    event.respondWith(cacheFirst(request));
  } else {
    event.respondWith(networkFirst(request));
  }
});
`;
}

function cspPlugin(): Plugin {
  return {
    name: 'bump-royale-csp',
    apply: 'build',
    generateBundle(_options, bundle) {
      // Deployed version info (served with no-cache; useful for support and smoke checks).
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify(
          { name: 'bump-royale', version: pkg.version, builtAt: new Date().toISOString() },
          null,
          2,
        ),
      });
      // Service worker with the exact list of hashed build files, so the game (Phaser
      // included) works offline after the first visit and each build gets a fresh cache.
      const built = Object.keys(bundle).filter((f) => f.startsWith('assets/'));
      const files = ['./', ...PUBLIC_PRECACHE, ...built.map((f) => `./${f}`)];
      const cacheId = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 10);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: serviceWorkerSource(`bump-royale-${pkg.version}-${cacheId}`, files),
      });
    },
    transformIndexHtml(html) {
      return html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`,
      );
    },
  };
}

export default defineConfig({
  // Relative base works on Cloudflare Pages, Vercel and GitHub Pages sub-paths alike.
  base: process.env.BASE_PATH ?? './',
  plugins: [react(), cspPlugin()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 1600,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'phaser', test: /node_modules[\\/]phaser/ }],
        },
      },
    },
  },
  server: { port: 5173 },
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30000,
  },
});
