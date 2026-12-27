/* global __VERSION__, __FILES__ */
// Keeps the whole app on the phone. A new version is fetched in the background when the phone is at
// home. It takes over only once the app has been closed, because an open screen may still need files
// from the old version. Expenses are not handled here.
const CACHE = `app-${__VERSION__}`;
const FILES = __FILES__;

self.addEventListener('install', (event) => {
  const requests = FILES.map((url) => new Request(url, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(requests)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  // Every screen is the same page; the app picks the screen from the address.
  const key = request.mode === 'navigate' ? '/' : request;
  event.respondWith(caches.match(key, { ignoreVary: true }).then((hit) => hit ?? fetch(request)));
});
