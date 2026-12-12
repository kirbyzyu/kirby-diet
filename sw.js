// =========================================================
// Kirby Diet Assistant — GitHub Pages & iOS PWA Service Worker
// =========================================================

const CACHE_NAME = 'kirby-diet-pwa-v4';
const BASE_URL = new URL('./', self.location.href);
const BASE_PATH = BASE_URL.pathname;
const ASSETS_PREFIX = `${BASE_PATH}assets/`;

const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/theme.css',
  './css/components.css',
  './css/animations.css',
  './js/app.js',
  './js/config.js',
  './js/api.js',
  './js/state.js',
  './js/audio.js',
  './js/particles.js',
  './js/views/kirbyRoom.js',
  './js/views/mealPicker.js',
  './js/views/trackerCore.js',
  './js/views/progressAi.js',
  './games/kirby-adventure/engine.js',
  './games/kirby-adventure/levels.js',
  './games/kirby-adventure/overlay.js',
  './games/kirby-adventure/tiledAdapter.js',
  './data/restaurants_ready.json',
  './assets/kirby/manifest.json',
  './assets/icons/apple-touch-icon-180.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((path) => cache.add(new Request(path, { cache: 'reload' })))
        )
      )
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
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isNetworkFirstRequest(request, url) {
  if (request.mode === 'navigate' || request.destination === 'document') {
    return true;
  }
  const pathname = url.pathname.toLowerCase();
  return (
    pathname === BASE_PATH.toLowerCase() ||
    pathname.endsWith('/') ||
    pathname.endsWith('.html') ||
    pathname.endsWith('.js') ||
    pathname.endsWith('.mjs') ||
    pathname.endsWith('.css') ||
    pathname.endsWith('.json') ||
    pathname.endsWith('.webmanifest')
  );
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response && response.status === 200 && response.type === 'basic') {
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch (err) {
    const cached = await cache.match(request);
    if (cached) return cached;
    if (request.mode === 'navigate' || request.destination === 'document') {
      const shell = (await cache.match('./index.html')) || (await cache.match('./'));
      if (shell) return shell;
    }
    throw err;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.status === 200 && response.type === 'basic') {
    cache.put(request, response.clone()).catch(() => {});
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (!request || request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Strictly intercept only same-origin GET requests; never intercept script.google.com or any cross-origin host.
  if (url.origin !== self.location.origin) return;
  if (url.hostname === 'script.google.com' || url.hostname.endsWith('.googleusercontent.com')) return;
  if (!url.pathname.startsWith(BASE_PATH)) return;

  if (isNetworkFirstRequest(request, url)) {
    event.respondWith(networkFirst(request));
    return;
  }

  if (url.pathname.startsWith(ASSETS_PREFIX)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  event.respondWith(networkFirst(request));
});
