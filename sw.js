/**
 * NEXUS HUD v4.2 — Service Worker (Modo 100% Offline)
 * Mantém a interface e fontes em cache local para abrir sem internet.
 * Requisições ao Google Apps Script nunca são cacheadas.
 */
const CACHE_NAME = 'nexus-hud-pwa-v4-2';
const APP_SHELL_FILES = [
  './',
  './index.html',
  './manifest.webmanifest'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(APP_SHELL_FILES);
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (key) {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Nunca interceptar chamadas de sincronização com o Google Apps Script / Drive
  if (
    url.hostname.indexOf('script.google.com') >= 0 ||
    url.hostname.indexOf('script.googleusercontent.com') >= 0
  ) {
    return;
  }

  // Navegação principal: responde instantaneamente do cache e atualiza em segundo plano
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then(function (cached) {
        const networkFetch = fetch(req).then(function (networkRes) {
          if (networkRes && networkRes.ok) {
            const copy = networkRes.clone();
            caches.open(CACHE_NAME).then(function (cache) {
              cache.put('./index.html', copy);
            });
          }
          return networkRes;
        }).catch(function () {
          return cached;
        });

        return cached || networkFetch;
      })
    );
    return;
  }

  // Demais ativos (manifesto, fontes Google Fonts, ícones): Stale-While-Revalidate
  event.respondWith(
    caches.match(req).then(function (cached) {
      const networkFetch = fetch(req).then(function (networkRes) {
        if (networkRes && (networkRes.ok || networkRes.type === 'opaque')) {
          const copy = networkRes.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(req, copy);
          });
        }
        return networkRes;
      }).catch(function () {
        return cached;
      });

      return cached || networkFetch;
    })
  );
});