// بيمرّ على كل صفحات التطبيق وبيدوّر على: أخطاء، أشياء طالعة برّا الشاشة، نصوص مفاتيح ناقصة
import { chromium } from 'playwright';
const lang = process.env.L || 'he';
const shots = process.env.SHOTS === '1';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const p = await b.newPage({ viewport: { width: 360, height: 780 } });
const errs = []; p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error' && !/TUNNEL|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 160)); });
await p.route(/alicdn|aliexpress-media/, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>' }));
await p.addInitScript((l) => {
  localStorage.setItem('mm.welcomed', '1'); localStorage.setItem('mm.lang', JSON.stringify(l));
  localStorage.setItem('mm.prizeShown', JSON.stringify({ day: new Date().toISOString().slice(0, 10), n: 9 }));
  localStorage.setItem('mm.orders', JSON.stringify([{ number: 'LM-TEST-1', email: 'a@b.co', total: 50, status: 'shipped', tracking: 'LP123', createdAt: new Date().toISOString() }]));
}, lang);
const issues = [];
const check = async (name) => {
  await p.waitForTimeout(700);
  const r = await p.evaluate(() => {
    const W = window.innerWidth;
    const wide = document.documentElement.scrollWidth > W + 2;
    const out = [...document.querySelectorAll('body *')].filter((el) => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return b.width > 0 && (b.right > W + 4 || b.left < -4) && cs.position !== 'fixed' && !el.closest('.overflow-x-auto,.no-scrollbar,[class*="overflow-x"]'); }).slice(0, 3).map((el) => el.tagName + '.' + String(el.className).slice(0, 40) + ' "' + (el.innerText || '').slice(0, 30) + '"');
    const keys = (document.body.innerText.match(/\b[a-z]+\.[a-zA-Z]+(\.[a-zA-Z]+)?\b/g) || []).filter((k) => /^(home|pd|shop|sort|note|advisor|rw|pol|help|faq|cny|acct|prize|nav|search|product|promo|orders|set|wheel|deals|box|common)\./.test(k));
    return { wide, out, keys: [...new Set(keys)].slice(0, 5), text: document.body.innerText.length };
  });
  if (r.wide || r.out.length) issues.push(`${name}: overflow ${r.out.join(' | ')}`);
  if (r.keys.length) issues.push(`${name}: missing text keys ${r.keys.join(', ')}`);
  if (r.text < 50) issues.push(`${name}: page almost empty`);
  if (shots) await p.screenshot({ path: `/tmp/lt/crawl-${lang}-${name}.png` });
};
await p.goto('http://localhost:8088/'); await p.waitForTimeout(2500); await check('home');
const nav = p.locator('nav button');
const n = await nav.count();
for (let i = 0; i < n; i++) { await nav.nth(i).click(); await check('nav' + i); }
// حسابي: كل الأزرار
await nav.nth(n - 1).click(); await p.waitForTimeout(500);
const rows = await p.locator('main button').evaluateAll((els) => els.map((e, i) => [i, (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 20)]));
for (const [i, label] of rows.slice(0, 14)) {
  await nav.nth(n - 1).click(); await p.waitForTimeout(300);
  const btn = p.locator('main button').nth(i);
  if (!(await btn.isVisible().catch(() => false))) continue;
  await btn.click().catch(() => {}); await check('acct-' + i + '-' + label.replace(/\W+/g, '').slice(0, 10));
  await p.keyboard.press('Escape').catch(() => {});
}
console.log(`${lang}: ${issues.length ? issues.join('\n  ') : 'no layout/text issues'}`);
console.log(`${lang} errors: ${errs.length ? [...new Set(errs)].slice(0, 5).join(' | ') : 'none'}`);
await b.close();
