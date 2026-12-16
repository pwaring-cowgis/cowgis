const CACHE = 'wichita-transit-explore-v3';
const SHELL = ['./','./index.html','./style.css','./app.js','./map.js','./CoW_Transit.jpg','./manifest.webmanifest','./icon-192.png','./icon-512.png','./wichita-favicon.ico'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('wichita-transit-explore-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener('fetch', event => {
    if (event.request.method !== 'GET' || !SHELL.some(path => new URL(path,self.registration.scope).href === event.request.url)) return;
    event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
});
