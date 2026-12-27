/* Lucid offline service worker.
   The whole app is static: HTML, CSS, JS, icons and the built-in engine.
   On install we cache the shell and every hashed asset referenced by index.html. */

const CACHE = 'lucid-shell-v2';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const urls = new Set(CORE.map((u) => new URL(u, self.registration.scope).href));
      try {
        const response = await fetch('./index.html', { cache: 'reload' });
        if (response && response.ok) {
          await cache.put(new URL('./index.html', self.registration.scope).href, response.clone());
          const html = await response.text();
          const re = /(?:src|href)="([^"]+)"/g;
          let match;
          while ((match = re.exec(html))) {
            const raw = match[1];
            if (/^(?:data:|mailto:|#)/.test(raw)) continue;
            try {
              const asset = new URL(raw, self.registration.scope);
              if (asset.origin === self.location.origin) urls.add(asset.href);
            } catch {
              /* ignore malformed URLs */
            }
          }
        }
      } catch {
        /* fall through to CORE only */
      }
      await cache.addAll(Array.from(urls));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request);
          if (fresh && fresh.ok) {
            const cache = await caches.open(CACHE);
            cache.put(new URL('./index.html', self.registration.scope).href, fresh.clone());
          }
          return fresh;
        } catch {
          const cache = await caches.open(CACHE);
          return (
            (await cache.match(new URL('./index.html', self.registration.scope).href, { ignoreVary: true })) ||
            (await cache.match('./index.html', { ignoreVary: true })) ||
            Response.error()
          );
        }
      })(),
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      // ignoreVary makes cached copies work even when a host adds Vary headers
      // that differ between the install-time fetch and page requests.
      const cached = await cache.match(request, { ignoreVary: true });
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response && response.ok && response.type === 'basic') {
          cache.put(request, response.clone());
        }
        return response;
      } catch {
        return (await cache.match(request, { ignoreSearch: true, ignoreVary: true })) || Response.error();
      }
    })(),
  );
});
