// خدمة العمل بدون إنترنت: التطبيق بيفتح بسرعة وبيشتغل حتى لو النت ضعيف
const VERSION = 'mm-3a088b84e5'; // بيتبدّل بكل بناء (postbuild) عشان النسخة الجديدة تتجهّز لحالها
const FRESH_MS = 6 * 3600 * 1000; // ملفات المنتجات: إذا النسخة المخزّنة أحدث من 6 ساعات بنفتحها فوراً
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png'];
// 📦 كل ملفات التطبيق (JS/CSS) — بتتجهّز مسبقاً عشان التطبيق يفتح من ملفاته بلا نت. القائمة بيحطّها البناء:
const PRECACHE = ["./assets/DesignMaker-BJ2dPrMY.js", "./assets/Office3D-CuF8-VRc.js", "./assets/ReturnSheet-CxSQD6CM.js", "./assets/i18n-world-DuFrQjQc.js", "./assets/office-BVyL8Wxr.js", "./assets/rolldown-runtime-Dl_DZoUm.js", "./assets/season-Dr-j9WTw.js", "./assets/season-DyXMkUjx.css", "./assets/store-BlAHAdD6.js", "./index.html"];

self.addEventListener('install', (event) => {
  // precache كل الملفات؛ الملفات اللي ما تغيّرت بتيجي من كاش المتصفّح (تحديث صغير بس للي تغيّر)
  event.waitUntil(caches.open(VERSION).then((c) => Promise.allSettled([...SHELL, ...PRECACHE].map((u) => c.add(u)))).then(() => self.skipWaiting()));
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
  // فحص "في نسخة جديدة؟" لازم يروح للنت دايماً
  if (url.searchParams.has('nocache')) return;

  // ملفات المنتجات: النسخة المخزّنة بتفتح فوراً (لو جديدة)، وبنفس الوقت بنجيب الأحدث للمرة الجاية
  if (/\/data\/(shop-\d+|p\d+|rates|similar)\.json$/.test(url.pathname)) {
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
  // ⚡ سرعة الفتح: إذا النت بطيء (أكثر من 0.7 ثانية للصفحة / 1.2 للبيانات) بنفتح النسخة المحفوظة فوراً،
  // والجديدة بتكمّل تنزل بالخلفية وبتنحفظ للمرة الجاية (والتطبيق بيحدّث حاله لما يلاقي نسخة جديدة)
  if (req.mode === 'navigate' || url.pathname.includes('/data/')) {
    const nav = req.mode === 'navigate';
    const net = fetch(nav ? new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : new Request(req, { cache: 'no-cache' }))
      .then((res) => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); } return res; });
    event.respondWith((async () => {
      const cached = await caches.match(req, nav ? { ignoreSearch: true } : undefined) || (nav ? await caches.match('./index.html') : null);
      if (!cached) return net.catch(() => Response.error());
      event.waitUntil(net.catch(() => {}));
      // ⚡ الصفحة: النسخة المحفوظة فوراً بلا انتظار النت (زي تيمو)، والجديدة بتنزل بالخلفية للمرة الجاية
      // (التطبيق عنده كاشف تحديث بيعمل reload لحاله لما يلاقي نسخة جديدة). البيانات بتستنى النت 600 مللي.
      if (nav) return cached;
      const slow = new Promise((ok) => setTimeout(() => ok(null), 600));
      const res = await Promise.race([net.catch(() => null), slow]);
      return res && res.ok ? res : cached;
    })());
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

// إشعار من لومي (نزول سعر، كوبون بينتهي، سلة بتستنى): الإشعار فاضي، بنجيب النص من السيرفر
const API = new URL(self.location.href).searchParams.get('api') || '';
self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let msg = null;
    try {
      const sub = await self.registration.pushManager.getSubscription();
      if (API && sub) {
        const r = await fetch(`${API}/push/inbox`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        msg = (await r.json()).msg;
      }
    } catch { msg = null; }
    const title = String(msg?.title || 'Lumi · لومي').slice(0, 80);
    const url = /^\.\/(\?[\w=&%.-]*)?$/.test(msg?.url || '') ? msg.url : './';
    // صورة المنتج وزر "שוף/צפייה" (زي تيمو) — الصورة بس من مواقع الموردين المعروفة
    const image = /^https:\/\/[\w.-]+\.(alicdn\.com|aliexpress-media\.com|cjdropshipping\.com)\//.test(msg?.image || '') ? msg.image : undefined;
    const view = String(msg?.view || '').slice(0, 20);
    await self.registration.showNotification(title, { body: String(msg?.body || '').slice(0, 180), icon: './icons/icon-192.png', badge: './icons/icon-192.png', data: { url }, tag: 'lumi', ...(image ? { image } : {}), ...(view ? { actions: [{ action: 'view', title: view }] } : {}) });
  })());
});

// كبسة على إشعار: بتفتح الصفحة المطلوبة (أو بترجع للنافذة المفتوحة)
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || './';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => 'focus' in c);
      if (open && url === './') return open.focus();
      return self.clients.openWindow(url);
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
