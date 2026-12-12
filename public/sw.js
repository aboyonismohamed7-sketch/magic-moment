// خدمة العمل بدون إنترنت: التطبيق بيفتح بسرعة وبيشتغل حتى لو النت ضعيف
const VERSION = 'mm-v5';
const FRESH_MS = 6 * 3600 * 1000; // ملفات المنتجات: إذا النسخة المخزّنة أحدث من 6 ساعات بنفتحها فوراً
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png'];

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

  // ملفات المنتجات: النسخة المخزّنة بتفتح فوراً (لو جديدة)، وبنفس الوقت بنجيب الأحدث للمرة الجاية
  if (/\/data\/(shop-\d+|rates|similar)\.json$/.test(url.pathname)) {
    event.respondWith(caches.open(VERSION).then(async (c) => {
      const cached = await c.match(req, { ignoreSearch: true });
      const fresh = fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); const h = new Headers(copy.headers); h.set('x-mm-saved', String(Date.now())); copy.blob().then((b) => c.put(req, new Response(b, { status: 200, headers: h }))); } return res; });
      const age = cached ? Date.now() - Number(cached.headers.get('x-mm-saved') || 0) : Infinity;
      if (cached && age < FRESH_MS) { event.waitUntil(fresh.catch(() => {})); return cached; }
      return fresh.catch(() => cached || Response.error());
    }));
    return;
  }

  // الصفحة وباقي البيانات: من النت أولاً (عشان تكون محدّثة)، وإذا ما في نت من المخزن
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

// كبسة على إشعار: بتفتح التطبيق (أو بترجع للنافذة المفتوحة)
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => 'focus' in c);
      return open ? open.focus() : self.clients.openWindow('./');
    })
  );
});

// تنظيف: ملفات نسخ التطبيق القديمة ما بتضل تتجمّع على التلفون
self.addEventListener('message', (event) => {
  if (event.data !== 'trim') return;
  caches.open(VERSION).then(async (c) => {
    const keys = await c.keys();
    const assets = keys.filter((r) => /\/assets\//.test(r.url));
    if (assets.length > 40) await Promise.all(assets.slice(0, assets.length - 40).map((r) => c.delete(r)));
  });
});
