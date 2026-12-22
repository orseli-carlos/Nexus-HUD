/**
 * NEXUS HUD v5.1 — Service Worker (Modo 100% Offline + Suporte WebAPK)
 * Mantém a interface, o manifesto, os ícones PNG e as fontes em cache local
 * para abrir instantaneamente mesmo sem internet.
 * Requisições de sincronização ao Google Apps Script nunca são cacheadas.
 */
const CACHE_NAME = 'nexus-hud-pwa-v5-1';

// Arquivos essenciais da estrutura principal do aplicativo
const APP_SHELL_FILES = [
  './',
  './index.html',
  './manifest.webmanifest'
];

// Ícones PNG exigidos pelo Android/iOS para compilação do app na gaveta de apps
const ICON_SHELL_FILES = [
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

/**
 * Evento de Instalação:
 * Armazena os arquivos principais no cache e pré-carrega os ícones PNG
 * de forma resiliente (não trava o Service Worker caso algum PNG demore a subir).
 */
self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async function (cache) {
      await cache.addAll(APP_SHELL_FILES);
      await Promise.all(
        ICON_SHELL_FILES.map(function (iconPath) {
          return cache.add(iconPath).catch(function () {
            return null;
          });
        })
      );
    })
  );
  self.skipWaiting();
});

/**
 * Evento de Ativação:
 * Remove caches de versões anteriores para garantir que o celular carregue a versão nova.
 */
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

/**
 * Interceptação de Requisições (Fetch):
 * - Ignora chamadas de sincronização com o Google Drive / Apps Script.
 * - Serve o index.html imediatamente do cache em navegações offline.
 * - Aplica Stale-While-Revalidate para ícones, manifesto e fontes.
 */
self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (err) {
    return;
  }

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

  // Demais ativos (manifesto, fontes Google Fonts, ícones PNG): Stale-While-Revalidate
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