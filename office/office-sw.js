self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); await self.registration.unregister(); for (const c of await self.clients.matchAll()) c.navigate('https://lumi-office.lumi-shop.workers.dev/office/'); })()));
