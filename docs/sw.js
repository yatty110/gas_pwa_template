/**
 * Service Worker for GitHub Pages PWA + GAS API Template
 *
 * Design notes:
 * - Bump CACHE_VERSION whenever precached static assets change so old caches are pruned.
 * - Use relative URLs ("./...") so the app works when hosted under a GitHub Pages
 *   project subpath (https://<user>.github.io/<repo>/).
 * - Never cache cross-origin GAS API responses (script.google.com / script.googleusercontent.com)
 *   or non-GET requests; keep API calls strictly network-only so data never goes stale.
 */

const CACHE_VERSION = 'gas-pwa-v3';
const APP_SHELL_CACHE = 'app-shell-' + CACHE_VERSION;

const PRECACHE_URLS = [
  './',
  './index.html',
  './settings.html',
  './offline.html',
  './manifest.webmanifest',
  './styles/app.css',
  './scripts/config.js',
  './scripts/api-client.js',
  './scripts/pwa.js',
  './scripts/app.js',
  './scripts/settings.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_SHELL_CACHE).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== APP_SHELL_CACHE)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;

  // Never intercept POST/PUT/DELETE or non-HTTP(S) requests (e.g. chrome-extension://).
  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    // Let cross-origin requests (including GAS API endpoints) go straight to the network.
    return;
  }

  // Navigation requests: network-first so updates arrive promptly, with offline fallback.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(APP_SHELL_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cachedPage = await caches.match(request);
          return cachedPage || caches.match('./offline.html');
        })
    );
    return;
  }

  // Static same-origin assets: stale-while-revalidate for fast startup + background refresh.
  event.respondWith(
    caches.open(APP_SHELL_CACHE).then(async (cache) => {
      const cached = await cache.match(request);
      const networkFetch = fetch(request)
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            cache.put(request, response.clone());
          }
          return response;
        })
        .catch(() => null);

      return cached || (await networkFetch) || Response.error();
    })
  );
});
