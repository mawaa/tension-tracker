const prefix = 'tension-tracker-' + self.registration.scope + '-';
const cacheName = prefix + 'v2';
const home = new URL('./', self.registration.scope).href;
const files = ['./', './index.html', './css/style.css', './js/app.js', './js/state.js',
  './js/storage.js', './js/settings.js', './manifest.webmanifest', './icons/icon.svg',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple.png']
  .map(path => new URL(path, home).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files)));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(home)) return;
  if (request.mode === 'navigate') {
    const url = new URL(request.url);
    url.search = '';
    if (url.href !== home && url.href !== new URL('./index.html', home).href) return;
    event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(home)) || fetch(request)));
  } else if (files.includes(request.url)) {
    event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(request)) || fetch(request)));
  }
});
