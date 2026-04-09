/**
 * Service Worker — cache estático para uso offline básico da landing.
 * Versão do cache: incremente CACHE_NAME ao alterar assets críticos.
 */
const CACHE_NAME = 'oficina-cache-v3';
const URLs_TO_CACHE = [
  './',
  './index.html',
  './style.css',
  './script.js',
  './manifest.json'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(URLs_TO_CACHE))
  );
});

self.addEventListener('fetch', event => {
  event.respondWith(
    caches.match(event.request).then(cached => cached || fetch(event.request))
  );
});
