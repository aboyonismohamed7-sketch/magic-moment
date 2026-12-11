import { chromium } from 'playwright';
import fs from 'fs';
const lang = process.env.L;
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
p.on('console', m => { if (m.type() === 'error' && !/TUNNEL|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 150)); });
await p.route(/alicdn|aliexpress-media/, r => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>' }));
await p.addInitScript((l) => { localStorage.setItem('mm.welcomed', '1'); localStorage.setItem('mm.lang', JSON.stringify(l)); localStorage.setItem('mm.prizeShown', JSON.stringify({ day: new Date().toISOString().slice(0, 10), n: 9 })); }, lang);
const step = async (name, fn) => { try { await fn(); console.log(`${lang} ✓ ${name}`); } catch (e) { console.log(`${lang} ✗ ${name}: ${e.message.split('\n')[0].slice(0, 160)}`); await p.screenshot({ path: `/tmp/lt/fail-${lang}-${name.replace(/\W+/g, '_')}.png` }); } };
p.setDefaultTimeout(5000);
await step('home loads', async () => { await p.goto('http://localhost:8088/'); await p.waitForTimeout(2500); if (await p.locator('h3').count() < 4) throw new Error('few products'); });
await step('scroll feed', async () => { const a = await p.locator('h3').count(); for (let i = 0; i < 20; i++) { await p.mouse.wheel(0, 3000); await p.waitForTimeout(100); } await p.waitForTimeout(1000); const c = await p.locator('h3').count(); if (c <= a) throw new Error(`no growth ${a}->${c}`); });
await step('search + sort + filter', async () => {
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.fill('input[type=search]', 'tools'); await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
  if (await p.locator('h3').count() < 4) throw new Error('no results');
  await p.locator('button', { hasText: /הכי זול|الأرخص|Lowest price/ }).first().click(); await p.waitForTimeout(1200);
  await p.locator('input[inputmode=decimal]').first().fill('5'); await p.waitForTimeout(400);
  if (await p.locator('h3').count() < 1) throw new Error('filter emptied');
});
await step('photo search', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await p.locator('input[type=file][accept="image/*"]').first().setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png });
  await p.waitForTimeout(1500);
  const v = await p.inputValue('input[type=search]'); if (v !== 'red backpack') throw new Error('query=' + v);
});
await step('product page + options + cart', async () => {
  await p.locator('h3').first().click(); await p.waitForTimeout(1500);
  await p.locator('#pd-options button', { hasText: 'Red' }).click();
  await p.locator('#pd-options button', { hasText: /^L$/ }).click();
  const txt = await p.evaluate(() => document.body.innerText); if (!/Material/.test(txt)) throw new Error('specs missing');
});
await step('checkout', async () => {
  await p.locator('button', { hasText: /לקנות עכשיו|اشتر|Buy now/ }).first().click(); await p.waitForTimeout(1200);
  await p.fill('input[autocomplete="name"]', 'Test Buyer'); await p.fill('input[autocomplete="email"]', 'test@example.com'); await p.fill('input[autocomplete="tel"]', '0500000000');
  await p.fill('input[autocomplete="street-address"]', 'Herzl 12'); await p.fill('input[autocomplete="address-level2"]', 'Haifa'); await p.fill('input[autocomplete="postal-code"]', '3100000');
  await p.locator('#co-agree input').check();
  await p.locator('label[data-pay="card"] input').check(); await p.locator('button[data-pay-submit]').click(); await p.waitForTimeout(2000);
  const log = fs.readFileSync('/tmp/lt/api.log', 'utf8'); if (!/checkout .*"sku":"113"/.test(log)) throw new Error('checkout not sent with sku');
  if (!/checkout .*"method":"card"/.test(log)) throw new Error('card payment not requested');
});
await step('notifications page', async () => {
  await p.goto('http://localhost:8088/'); await p.waitForTimeout(2000);
  await p.locator('button', { hasText: /החשבון שלי|حسابي|Account/ }).last().click(); await p.waitForTimeout(800);
  await p.locator('[aria-label="' + ({ he: 'התראות', ar: 'الإشعارات', en: 'Notifications' })[lang] + '"]').click(); await p.waitForTimeout(500);
});
await step('gift helper AI', async () => {
  await p.goto('http://localhost:8088/'); await p.waitForTimeout(1500);
  await p.locator('button', { hasText: /עוזר המתנות|مساعد الهدايا|Gift helper/ }).last().click(); await p.waitForTimeout(600);
  await p.fill('textarea', 'son 7 loves dinosaurs');
  await p.locator('button', { hasText: /תציעו|اقترح|Suggest gifts/ }).click(); await p.waitForTimeout(2500);
  for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, 3000); await p.waitForTimeout(200); }
  const n = await p.locator('h3').count(); if (n < 10) throw new Error('few gifts ' + n);
});
console.log(`${lang} errors: ${errs.length ? errs.slice(0, 4).join(' | ') : 'none'}`);
await b.close();
