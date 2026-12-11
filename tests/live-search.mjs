// فحص حي: بيفتح التطبيق المنشور وبيدوّر وبيقيس الوقت لأول نتيجة (بيشتغل بـ GitHub Actions)
import { chromium } from 'playwright';
const Q = process.env.Q || 'שעון';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 }, locale: 'he-IL' });
const logs = []; const net = [];
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`${m.type()}: ${m.text().slice(0, 200)}`); });
p.on('pageerror', (e) => logs.push(`PAGEERR ${e.message}`));
p.on('requestfinished', async (r) => { if (/workers\.dev/.test(r.url())) { const t = r.timing(); const res = await r.response(); net.push(`${res?.status()} ${Math.round(t.responseEnd)}ms ${decodeURIComponent(r.url().split('?')[1] || '').slice(0, 120)}`); } });
p.on('requestfailed', (r) => { if (/workers\.dev/.test(r.url())) net.push(`FAILED ${r.failure()?.errorText} ${decodeURIComponent(r.url().split('?')[1] || '').slice(0, 120)}`); });
await p.addInitScript(() => { localStorage.setItem('mm.lang', '"he"'); localStorage.setItem('mm.welcomed', '1'); localStorage.setItem('mm.prizeShown', JSON.stringify({ day: new Date().toISOString().slice(0, 10), n: 9 })); });
const t0 = Date.now();
await p.goto('https://aboyonismohamed7-sketch.github.io/magic-moment/', { waitUntil: 'domcontentloaded' });
await p.waitForSelector('main img', { timeout: 30000 }); console.log('home first image', Date.now() - t0, 'ms');
await p.waitForTimeout(3000);
const inp = p.locator('header input[type=search]');
await inp.click(); await inp.fill(Q); const t1 = Date.now(); await inp.press('Enter');
let n = 0;
for (let i = 0; i < 60; i++) { await p.waitForTimeout(500); n = await p.locator('main img').count(); if (n > 0) break; }
console.log('search', Q, '→ images', n, 'after', Date.now() - t1, 'ms');
await p.waitForTimeout(6000);
console.log('after 6s more → images', await p.locator('main img').count(), 'spinner', await p.getByText('טוען עוד').count());
await p.screenshot({ path: 'live-search.png' });
console.log('NET\n' + net.join('\n')); console.log('LOGS\n' + [...new Set(logs)].slice(0, 20).join('\n'));
await b.close();
