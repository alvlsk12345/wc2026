// Service worker: офлайн-оболочка приложения.
// Статику кэшируем (cache-first). Запросы к API ESPN не перехватываем — всегда сеть.
const CACHE = 'wc2026-v1';
const SHELL = [
  './', 'index.html', 'styles.css', 'data.js', 'renderer.js',
  'manifest.webmanifest', 'data.json', 'events-seed.json',
  'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Только свой origin кэшируем; API ESPN и внешние картинки — напрямую в сеть.
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      if (res && res.ok && e.request.method === 'GET') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match('index.html')))
  );
});
