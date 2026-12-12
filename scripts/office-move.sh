#!/usr/bin/env bash
# المكتب بينتقل لعنوان لحاله، والمتجر ما بيضل فيه ولا سطر من كود المكتب
# $1 = office URL. بيشتغل بس بعد ما النشر على العنوان الجديد زبط
set -e
URL="$1"
rm -rf dist/office
mkdir -p dist/office
cat > dist/office/index.html <<HTML
<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url=${URL}"><title>Lumi Office</title><p style="font-family:sans-serif;text-align:center;margin-top:40vh">المكتب انتقل لعنوان جديد وآمن أكثر — <a href="${URL}">${URL}</a></p>
HTML
# service worker قديم بالتلفونات: بيشيل حاله وبينقل للعنوان الجديد
cat > dist/office/office-sw.js <<JS
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); await self.registration.unregister(); for (const c of await self.clients.matchAll()) c.navigate('${URL}'); })()));
JS
rm -f dist/data/office.enc
