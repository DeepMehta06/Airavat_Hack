// Service Worker disabled for dev mode to prevent caching conflicts.
self.addEventListener('install', (e) => {
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => caches.delete(name))
      );
    })
  );
  self.registration.unregister();
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  // Pass through all requests directly to the network
  e.respondWith(fetch(e.request));
});

