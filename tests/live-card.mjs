// فحص حي: فورم البطاقة جوا التطبيق بيطلع؟ (آيفون + أندرويد)
import { webkit, chromium, devices } from 'playwright';
const API = 'https://magic-moment-api.lumi-shop.workers.dev';
const H = { Origin: 'https://aboyonismohamed7-sketch.github.io' };
const prod = (await (await fetch(`${API}/products?q=watch&to=IL`, { headers: H })).json()).products[0];
for (const [name, type, dev] of [['iphone', webkit, devices['iPhone 14']], ['android', chromium, devices['Pixel 7']]]) {
  const b = await type.launch(); const ctx = await b.newContext({ ...dev, locale: 'he-IL' }); const p = await ctx.newPage();
  const logs = []; p.on('console', (m) => { if (m.type() === 'error') logs.push(m.text().slice(0, 160)); });
  await p.addInitScript((pr) => { localStorage.setItem('mm.lang', '"he"'); localStorage.setItem('mm.welcomed', '1'); localStorage.setItem('mm.prizeShown', JSON.stringify({ day: new Date().toISOString().slice(0, 10), n: 9 })); localStorage.setItem('mm.box', JSON.stringify([pr])); localStorage.setItem('mm.address', JSON.stringify({ name: 'Test Buyer', email: 'test@example.com', phone: '0500000000', country: 'IL', city: 'Haifa', address: 'Test Street 1', zip: '3100000' })); }, prod);
  await p.goto('https://aboyonismohamed7-sketch.github.io/magic-moment/', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2500);
  await p.locator('nav button', { hasText: 'סל' }).first().click(); await p.waitForTimeout(1500);
  const go = p.locator('button', { hasText: /לתשלום|לקופה|המשך/ }).first(); if (await go.count()) { await go.click(); await p.waitForTimeout(2500); }
  await p.waitForTimeout(6000);
  const frames = await p.locator('[data-inline-card] iframe').count();
  console.log(name, 'inline card iframes:', frames, '| fallback button:', await p.locator('button[data-pay-submit]').count(), '| errors:', JSON.stringify(logs.slice(0, 5)));
  await b.close();
}
