// البيع المباشر: قسم الطلبيات (20) + فريق التسعير (90) + خدمة الزبائن (90)
// - التسعير بيشتغل دايماً على كتالوج المنتجات (نفس معادلة التطبيق والسيرفر)
// - الطلبيات بتنقرا من السيرفر كأرقام بس (بدون أي بيانات زبائن) إذا البيع المباشر مفعّل
import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT, makeEmployee, readJson } from './office-store.js';
import { PRICING, sellPriceOf, netProfitOf } from '../src/shared/pricing.js';
import { PRICING_SQUAD, SUPPORT_SQUAD, pricingId, supportId } from '../src/office/crew3.js';

const DIST = path.join(ROOT, 'dist');
const hash = (id, mod) => { let h = 0; for (const ch of String(id)) h = (h * 33 + ch.charCodeAt(0)) >>> 0; return h % mod; };

async function summary() {
  const api = (process.env.API_URL || '').replace(/\/$/, '');
  const token = process.env.ORDERS_ADMIN_TOKEN || '';
  if (!api || token.length < 24) return null;
  try {
    const res = await fetch(`${api}/admin/summary`, { headers: { Authorization: `Bearer ${token}`, Origin: 'https://aboyonismohamed7-sketch.github.io' }, signal: AbortSignal.timeout(20000) });
    return res.ok ? await res.json() : null;
  } catch { return null; }
}

async function one(id, work) {
  const me = makeEmployee(id);
  const r = (await work(me)) || {};
  await me.done(r.count ?? 1, r.status || 'done');
}

async function main() {
  const catalog = (await readJson(path.join(DIST, 'data', 'products.json'), null)) || (await readJson(path.join(ROOT, 'public', 'data', 'products.json'), { products: [] }));
  const products = (catalog.products || []).filter((p) => p.price > 0);
  const real = products.filter((p) => !p.demo);
  const list = real.length ? real : products;
  const s = await summary();
  const c = s?.counts || {};
  const off = (me) => { me.log('shop.off'); return { status: 'idle', count: 0 }; };
  const privacy = await fs.readFile(path.join(ROOT, 'public', 'privacy.html'), 'utf8').catch(() => '');

  // ---------- قسم الطلبيات ----------
  await one('ordersLead', (me) => (s ? (me.log('shop.summary', { total: s.total, paid: c.paid || 0 }), { count: s.total }) : off(me)));
  await one('paymentChecker', (me) => (s ? (me.log('shop.pending', { count: c.pending || 0 }), {}) : off(me)));
  await one('supplierBuyer', (me) => (s ? (me.log('shop.toOrder', { count: c.paid || 0 }), { count: c.paid || 0 }) : off(me)));
  await one('lateWatcher', (me) => (s ? (s.late ? (me.log('shop.late', { count: s.late }), { status: 'warning' }) : (me.log('shop.notLate'), {})) : off(me)));
  await one('trackingKeeper', (me) => (s ? (s.noTracking ? (me.log('shop.noTracking', { count: s.noTracking }), { status: 'warning' }) : (me.log('shop.trackingOk'), {})) : off(me)));
  await one('deliveryWatcher', (me) => (s ? (me.log('shop.shipped', { count: c.shipped || 0 }), {}) : off(me)));
  await one('deliveredCounter', (me) => (s ? (me.log('shop.delivered', { count: c.delivered || 0 }), {}) : off(me)));
  await one('cancelHandler', (me) => (s ? (me.log('shop.cancelled', { count: c.cancelled || 0 }), {}) : off(me)));
  await one('refundHandler', (me) => (s ? (me.log('shop.refunded', { count: c.refunded || 0 }), {}) : off(me)));
  await one('revenueAccountant', (me) => (s ? (me.log('shop.revenue', { amount: s.revenue }), {}) : off(me)));
  await one('profitTracker', (me) => (s ? (me.log('shop.profit', { amount: s.profit }), {}) : off(me)));
  await one('marginGuard', (me) => {
    const ok = list.filter((p) => netProfitOf(p.price, sellPriceOf(p.price)) >= PRICING.minProfit - 0.01).length;
    me.log('shop.margin', { count: ok, min: PRICING.minProfit });
    return { count: ok, status: ok === list.length ? 'done' : 'warning' };
  });
  await one('priceSetter', (me) => { const n = list.filter((p) => sellPriceOf(p.price) > 0).length; me.log('shop.priced', { count: n, pct: PRICING.marginPct }); return { count: n }; });
  await one('checkoutGuard', (me) => (s ? (me.log('shop.checkoutOk'), {}) : off(me)));
  await one('privacyGuard', (me) => {
    const ok = privacy.includes('id="orders"');
    me.log(ok ? 'shop.privacyOk' : 'shop.privacyMissing');
    return { status: ok ? 'done' : 'warning' };
  });
  await one('fraudGuard', (me) => (s ? (s.highValue ? (me.log('shop.highValue', { count: s.highValue }), { status: 'warning' }) : (me.log('shop.fraudOk'), {})) : off(me)));
  await one('vatHelper', (me) => (s ? (me.log('shop.month', { amount: s.monthRevenue, count: s.monthOrders }), {}) : off(me)));
  await one('invoiceClerk', (me) => (s ? (me.log('shop.invoices', { count: s.monthOrders }), {}) : off(me)));
  await one('returnsDesk', (me) => (s ? (me.log('shop.returns', { pct: s.total ? Math.round((((c.cancelled || 0) + (c.refunded || 0)) / s.total) * 100) : 0 }), {}) : off(me)));
  await one('customerCare', (me) => (s ? (me.log('shop.total', { count: s.total }), { count: s.total }) : off(me)));

  // ---------- فريق التسعير ----------
  const shares = Array.from({ length: PRICING_SQUAD }, () => []);
  for (const p of list) shares[hash(p.id, PRICING_SQUAD)].push(p);
  for (let i = 0; i < PRICING_SQUAD; i++) {
    await one(pricingId(i + 1), (me) => {
      const mine = shares[i];
      if (!mine.length) { me.log('price.idle'); return { status: 'idle', count: 0 }; }
      const high = mine.filter((p) => p.originalPrice > 0 && sellPriceOf(p.price) > p.originalPrice).length;
      me.log(high ? 'price.high' : 'price.ok', { count: mine.length, high });
      return { count: mine.length, status: high ? 'warning' : 'done' };
    });
  }

  // ---------- خدمة الزبائن ----------
  const groups = Array.from({ length: SUPPORT_SQUAD }, () => 0);
  for (const id of s?.ids || []) groups[hash(id, SUPPORT_SQUAD)]++;
  for (let i = 0; i < SUPPORT_SQUAD; i++) {
    await one(supportId(i + 1), (me) => {
      if (!groups[i]) { me.log('support.idle'); return { status: 'idle', count: 0 }; }
      me.log('support.ok', { count: groups[i] });
      return { count: groups[i] };
    });
  }
}

main().catch((err) => console.error(err));
