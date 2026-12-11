// فحص: صفحة البطاقة عند PayPal بتقبل كتابة تاريخ الانتهاء؟ (آيفون Safari = WebKit)
import { webkit, chromium, devices } from 'playwright';
import fs from 'node:fs';
const API = 'https://magic-moment-api.lumi-shop.workers.dev';
const H = { Origin: 'https://aboyonismohamed7-sketch.github.io', 'Content-Type': 'application/json' };
const prod = (await (await fetch(`${API}/products?q=watch&to=IL`, { headers: H })).json()).products[0];
const q = await (await fetch(`${API}/quote?id=${prod.id}&to=IL`, { headers: H })).json();
const sku = (q.skus || []).find((k) => k.stock > 0)?.id;
const body = { method: 'card', lang: 'he', items: [{ id: prod.id, sku, qty: 1 }], customer: { name: 'Test Buyer', email: 'test@example.com', phone: '0500000000', country: 'IL', city: 'Haifa', address: 'Test Street 1', zip: '3100000' } };
const co = await (await fetch(`${API}/checkout`, { method: 'POST', headers: H, body: JSON.stringify(body) })).json();
console.log('checkout', co.error || 'ok', (co.approveUrl || '').split('?')[0]);
fs.mkdirSync('shots', { recursive: true });
for (const [name, type, dev] of [['iphone', webkit, devices['iPhone 14']], ['android', chromium, devices['Pixel 7']]]) {
  const b = await type.launch();
  const ctx = await b.newContext({ ...dev, locale: 'he-IL' });
  const p = await ctx.newPage();
  await p.goto(co.approveUrl, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(8000);
  await p.screenshot({ path: `shots/${name}-1.png` });
  // ابحث عن خانات البطاقة (ممكن تكون جوا iframe)
  const frames = p.frames();
  let found = false;
  for (const f of frames) {
    const inputs = await f.locator('input').evaluateAll((els) => els.map((e) => ({ id: e.id, name: e.name, type: e.type, ph: e.placeholder, ac: e.autocomplete, im: e.inputMode, ml: e.maxLength }))).catch(() => []);
    if (inputs.length) console.log(name, 'frame', f.url().slice(0, 80), JSON.stringify(inputs).slice(0, 900));
    const exp = f.locator('input[autocomplete="cc-exp"], input[name*="exp" i], input[id*="exp" i]').first();
    if (await exp.count()) {
      found = true;
      await exp.click(); await p.keyboard.type('0828', { delay: 120 });
      console.log(name, 'expiry value after typing:', JSON.stringify(await exp.inputValue()));
      await p.screenshot({ path: `shots/${name}-2.png` });
    }
  }
  if (!found) console.log(name, 'no expiry field found; buttons:', (await p.locator('button, a').allInnerTexts()).slice(0, 15));
  await b.close();
}
