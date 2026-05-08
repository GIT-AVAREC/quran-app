const CACHE_NAME = 'quran-v2';
const ASSETS = [
  '.',
  'index.html',
  'style.css',
  'script.js',
  'manifest.json'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS))
  );
});

self.addEventListener('fetch', event => {
  // Для API alquran.cloud кешируем успешные GET-запросы
  if (event.request.url.includes('api.alquran.cloud')) {
    event.respondWith(
      caches.match(event.request).then(cached => {
        if (cached) return cached;
        return fetch(event.request).then(response => {
          // Кешируем только успешные ответы
          if (response.ok) {
            const cloned = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, cloned));
          }
          return response;
        }).catch(() => {
          // Офлайн-заглушка, если запрос не в кеше
          return new Response('{"error":"offline"}', { headers: { 'Content-Type': 'application/json' } });
        });
      })
    );
  } else {
    // Статические файлы и остальное
    event.respondWith(
      caches.match(event.request).then(cached => cached || fetch(event.request))
    );
  }
});