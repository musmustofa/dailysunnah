// ============================================
// Sunnah Daily — Service Worker
// Offline-first with smart caching strategies
// ============================================

const CACHE_NAME = 'sunnah-daily-v1';
const STATIC_CACHE = 'sunnah-static-v1';
const API_CACHE = 'sunnah-api-v1';

// Static assets to pre-cache on install
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon-512.png',
  '/logo-512.png',
];

// ---- INSTALL: Pre-cache critical assets ----
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

// ---- ACTIVATE: Clean old caches ----
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== STATIC_CACHE && key !== API_CACHE && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

// ---- FETCH: Smart routing strategies ----
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET and chrome-extension requests
  if (request.method !== 'GET') return;
  if (url.protocol === 'chrome-extension:') return;

  // Strategy 1: API calls → Network First, fallback to cache
  if (
    url.hostname === 'equran.id' ||
    url.hostname === 'cdn.jsdelivr.net' ||
    url.hostname === 'api.quran.com' ||
    url.hostname === 'api.aladhan.com' ||
    url.hostname === 'cdn.equran.id' ||
    url.hostname.includes('fawazahmed0')
  ) {
    event.respondWith(networkFirst(request, API_CACHE));
    return;
  }

  // Strategy 2: Static assets (JS, CSS, images, fonts) → Cache First
  if (
    url.pathname.match(/\.(js|css|png|jpg|jpeg|svg|woff2?|ttf|ico|webp)$/) ||
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com'
  ) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }

  // Strategy 3: Navigation / HTML → Network First with offline fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Cache the latest version
          const clone = response.clone();
          caches.open(STATIC_CACHE).then((cache) => cache.put(request, clone));
          return response;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  // Default: Network then cache
  event.respondWith(networkFirst(request, CACHE_NAME));
});

// ---- Cache Strategies ----

async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    return new Response('Offline', { status: 503, statusText: 'Offline' });
  }
}

async function networkFirst(request, cacheName) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    if (cached) return cached;
    return new Response(
      JSON.stringify({ error: 'Anda sedang offline. Data ini belum tersimpan di cache.' }),
      { status: 503, headers: { 'Content-Type': 'application/json' } }
    );
  }
}

// ---- Background Sync (future use for notifications) ----
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
