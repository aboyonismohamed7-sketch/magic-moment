// خدمة العمل بدون إنترنت: التطبيق بيفتح بسرعة وبيشتغل حتى لو النت ضعيف
const VERSION = 'mmo-v1';
const SHELL = ['./', './index.html', './office.webmanifest', '../icons/office-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // بس طلبات GET من نفس الموقع؛ البحث المباشر والصور الخارجية والفيديو ما بنخزنهم
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.endsWith('.mp4')) return;

  // الصفحة وملفات البيانات: من النت أولاً (عشان تكون محدّثة)، وإذا ما في نت من المخزن
  if (req.mode === 'navigate' || url.pathname.includes('/data/')) {
    event.respondWith(
      fetch(req)
        .then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); return res; })
        .catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
    );
    return;
  }

  // ملفات التطبيق الثابتة: من المخزن أولاً
  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    }))
  );
});
