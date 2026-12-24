const CACHE_NAME = 'kcompsci-pwa-20261224130737';
const SHELL_URLS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'static/css/styles.css',
  'static/css/plumi.css',
  'static/js/plumi_widgets.js',
  'static/img/plumi_alpine_scene.png',
  'static/icons/kcompsci-icon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_URLS).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k.startsWith('kcompsci-pwa-') && k !== CACHE_NAME).map((k) => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/api/')) return;
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(() => caches.match('index.html')));
    return;
  }
  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((resp) => {
      if (resp.ok && (url.pathname.includes('/static/') || url.pathname.includes('/data/'))) {
        const clone = resp.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
      }
      return resp;
    }))
  );
});
