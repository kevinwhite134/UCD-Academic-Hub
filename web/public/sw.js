// Lets the app open without a connection. Always prefers the network, so updates appear straight away.
const CACHE = 'hub-shell';
const FILES = [
  '/',
  '/app.css',
  '/app.webmanifest',
  '/icons/icon-180.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/logo.png',
  '/js/app.js',
  '/js/calc.js',
  '/js/calendar.js',
  '/js/dashboard.js',
  '/js/dates.js',
  '/js/gpa.js',
  '/js/grades.js',
  '/js/html.js',
  '/js/manage.js',
  '/js/model.js',
  '/js/properties.js',
  '/js/sheet.js',
  '/js/sync.js',
  '/js/ui.js',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request);
      if (response.ok) event.waitUntil(cache.put(request, response.clone()));
      return response;
    } catch (error) {
      const saved = await cache.match(request);
      if (saved) return saved;
      throw error;
    }
  })());
});
