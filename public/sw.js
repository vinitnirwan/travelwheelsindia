self.addEventListener('install', e => {
  e.waitUntil(caches.open('tw-india-fs-v1').then(c => c.addAll(['./', './index.html', './manifest.json', './assets/app-icon.png'])));
});
self.addEventListener('fetch', e => {
  if (e.request.url.includes('/api/')) return;
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});
