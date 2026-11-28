const CACHE_VERSION = 'sudoku-pwa-v1.1.0';
const PRECACHE_URLS = ['./', './index.html'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const acceptHeader = request.headers.get('Accept') || '';
  const isNavigation =
    request.mode === 'navigate' || acceptHeader.includes('text/html');

  if (isNavigation) {
    const cleanUrl = new URL(url.href);
    cleanUrl.searchParams.delete('_cb');
    const cleanRequest = new Request(cleanUrl.href, {
      headers: request.headers,
    });

    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            const indexCopy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => {
              cache.put(cleanRequest, copy);
              if (
                cleanUrl.pathname.endsWith('/') ||
                cleanUrl.pathname.endsWith('/index.html')
              ) {
                cache.put('./index.html', indexCopy);
              }
            });
          }
          return response;
        })
        .catch(async () => {
          const cachedClean = await caches.match(cleanRequest);
          if (cachedClean) return cachedClean;
          const cachedIndex = await caches.match('./index.html');
          if (cachedIndex) return cachedIndex;
          const cachedRoot = await caches.match('./');
          if (cachedRoot) return cachedRoot;
          return new Response('Offline — please reconnect to load Sudoku.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        })
    );
    return;
  }

  // Cache-first for static assets
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (data.type === 'GET_VERSION' && event.ports && event.ports[0]) {
    event.ports[0].postMessage({ version: CACHE_VERSION });
  }
});
