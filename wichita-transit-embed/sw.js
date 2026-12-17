// Cache local shell only; never cache Google requests or map data.
const CACHE = 'wichita-transit-embed-v1';
const SHELL = ['./', './index.html', './style.css', './app.js', './config.js', './CoW_Transit.jpg', './icon-192.png', './icon-512.png', './manifest.webmanifest', './wichita-favicon.ico'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
    if (event.request.method !== 'GET' || !SHELL.some(path => new URL(path, self.registration.scope).href === event.request.url)) return;
    event.respondWith(fetch(event.request).then(response => {
        if (response.ok) { const copy = response.clone(); caches.open(CACHE).then(cache => cache.put(event.request, copy)); }
        return response;
    }).catch(() => caches.match(event.request, { cacheName: CACHE })));
});
