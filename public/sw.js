/* ============================================================
   Darkgram — Service Worker (PWA)
   Оболочка приложения кэшируется только как офлайн-запасной вариант.
   Пока сеть доступна — всегда отдаём свежие стили и скрипты.
   ============================================================ */
'use strict';

const CACHE = 'darkgram-v9';
const SHELL = [
  '/',
  '/index.html',
  '/style.css',
  '/glass.css',
  '/app.js',
  '/manifest.json',
  '/icon.svg',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // Не кэшируем сокеты, API и загрузки
  if (url.pathname.startsWith('/socket.io') ||
      url.pathname.startsWith('/uploads') ||
      url.pathname.startsWith('/upload') ||
      url.pathname.startsWith('/api')) return;

  // Сначала сеть, при неудаче — кэш (для оболочки)
  e.respondWith(
    fetch(req).then((res) => {
      if (res && res.ok && req.destination !== 'document' &&
          /\.(css|js|svg|png|json)$/.test(url.pathname)) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      }
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || caches.match('/')))
  );
});
