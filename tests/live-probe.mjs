// فحص حي: بيفتح التطبيق المنشور كزبون (تلفون)، بيدوّر، وبيقيس السرعة وبيطبع شو صار
import { chromium } from 'playwright';
const SITE = 'https://aboyonismohamed7-sketch.github.io/magic-moment/';
const q = process.env.Q || 'phone case';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36', locale: 'he-IL' });
const p = await ctx.newPage();
const logs = []; const reqs = [];
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`${m.type()}: ${m.text().slice(0, 200)}`); });
p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
p.on('requestfinished', async (r) => { if (/\/products|\/data\//.test(r.url())) { const t = r.timing(); const res = await r.response(); reqs.push(`${res?.status()} ${Math.round(t.responseEnd)}ms ${r.url().replace(/^https:\/\/[^/]+/, '').slice(0, 120)}`); } });
p.on('requestfailed', (r) => { if (/\/products/.test(r.url())) reqs.push(`FAILED ${r.failure()?.errorText} ${r.url().slice(0, 120)}`); });
await p.addInitScript(() => { localStorage.setItem('mm.lang', '"he"'); localStorage.setItem('mm.welcomed', 'true'); localStorage.setItem('mm.prizeShown', JSON.stringify({ day: new Date().toISOString().slice(0, 10), n: 9 })); });
const t0 = Date.now();
await p.goto(SITE, { waitUntil: 'domcontentloaded' });
await p.waitForSelector('main img', { timeout: 30000 }).catch(() => {});
console.log('home first image ms', Date.now() - t0);
const inp = p.locator('header input[type=search]');
await inp.click(); await inp.fill(q); await inp.press('Enter');
const t1 = Date.now(); let first = -1;
for (let i = 0; i < 60; i++) { await p.waitForTimeout(500); const n = await p.locator('main img').count(); if (n > 0 && first < 0) { first = Date.now() - t1; break; } }
await p.waitForTimeout(4000);
console.log('search', JSON.stringify(q), 'first result ms', first, 'cards', await p.locator('main img').count(), 'header', (await p.locator('main h2, main h3').first().innerText().catch(() => '')).slice(0, 60));
console.log('requests:\n ' + reqs.join('\n '));
console.log('logs:', logs.slice(0, 15));
await p.screenshot({ path: 'probe.png' });
await b.close();
