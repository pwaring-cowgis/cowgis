'use strict';
const CACHE = 'wichita-transit-shell-v2';
const SHELL = ['./', './index.html', './style.css', './app.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './wichita-favicon.ico', './CoW_Transit.jpg'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('wichita-transit-shell-') && key !== CACHE).map(key => caches.delete(key))))));
self.addEventListener('fetch', event => {
    if (event.request.method !== 'GET' || !SHELL.some(path => new URL(path, self.registration.scope).href === event.request.url)) return;
    event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
});
