const CACHE = 'numeriq-ai-v2-5-2-engine-1';
const ASSETS = [
  './',
  './index.html',
  './nav.js?v=2.4.9',
  './radar-melate.js?v=1.0.0',
  './styles.css?v=2.4.9',
  './app.js?v=2.4.9',
  './prediction-engine.js?v=2.5.2-engine.1',
  './radar.js?v=1.0.0',
  './lab.js?v=2.4.9',
  './manual-entry.js?v=1.0.0',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.pathname.includes('/.netlify/functions/')) {
    event.respondWith(fetch(event.request, { cache: 'no-store' }));
    return;
  }
  event.respondWith(
    caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
      if (response.ok && url.origin === self.location.origin) {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(event.request, copy));
      }
      return response;
    }).catch(() => cached))
  );
});

