// =====================================================================
// لوغو لومي بيتغيّر لحاله حسب الموسم (زي تيمو)
// بعد البناء: بنحط أيقونة الموسم بـ dist/manifest.webmanifest و dist/index.html
// التلفون بيلاحظ التغيير لما يفتح التطبيق، وبيحدّث الأيقونة على الشاشة الرئيسية
// =====================================================================
import fs from 'node:fs/promises';
import path from 'node:path';

const dist = process.argv[2] || 'dist';
import { seasonOf } from '../src/shared/season.js';
const today = new Date();
const season = () => seasonOf(today);

const s = process.env.FORCE_SEASON || season();
const v = `${s || 'base'}-${today.getFullYear()}`;
const manifestPath = path.join(dist, 'manifest.webmanifest');
const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
manifest.icons = s
  ? [
      { src: `icons/season/${s}-192.png?v=${v}`, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: `icons/season/${s}-512.png?v=${v}`, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: `icons/season/${s}-maskable-512.png?v=${v}`, sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ]
  : manifest.icons.map((i) => ({ ...i, src: `${i.src.split('?')[0]}?v=${v}` }));
await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2));

const htmlPath = path.join(dist, 'index.html');
let html = await fs.readFile(htmlPath, 'utf8');
if (s) {
  html = html
    .replace(/href="\.\/icons\/icon-192\.png"/, `href="./icons/season/${s}-192.png?v=${v}"`)
    .replace(/href="\.\/icons\/apple-touch-icon\.png"/, `href="./icons/season/${s}-apple.png?v=${v}"`);
}
await fs.writeFile(htmlPath, html);
console.log(`::notice title=app-icon::season=${s || 'normal'}`);
