// =====================================================================
// البيع المباشر: الطلبيات والدفع عن طريق PayPal
// - السعر بيتحسب هون على السيرفر من كتالوج المتجر (مش من التلفون)
// - بيانات الزبون بتنحفظ بـ Cloudflare KV (ORDERS) وما بتنزل أبداً على GitHub
// - صفحة الطلبيات بالمكتب بتحتاج ORDERS_ADMIN_TOKEN
// المفاتيح المطلوبة: PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_ENV (sandbox|live), ORDERS_ADMIN_TOKEN
// =====================================================================
import { PRICING, sellPriceOf } from '../src/shared/pricing.js';

const STATUSES = ['pending', 'paid', 'ordered', 'shipped', 'delivered', 'cancelled', 'refunded'];
const clean = (v, max = 120) => String(v ?? '').replace(/[\u0000-\u001F\u007F<>`]/g, ' ').trim().slice(0, max);

function paypalBase(env) {
  return env.PAYPAL_ENV === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
}

async function paypalToken(env) {
  const res = await fetch(`${paypalBase(env)}/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${btoa(`${env.PAYPAL_CLIENT_ID}:${env.PAYPAL_CLIENT_SECRET}`)}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials'
  });
  if (!res.ok) throw new Error('paypal auth');
  return (await res.json()).access_token;
}

// كتالوج المتجر (المنشور) مع كاش 10 دقايق
let catalogCache = { at: 0, map: new Map() };
async function catalog(env) {
  if (Date.now() - catalogCache.at < 600_000 && catalogCache.map.size) return catalogCache.map;
  const res = await fetch(`${env.SITE_URL.replace(/\/?$/, '/')}data/products.json`, { cf: { cacheTtl: 300 } });
  const data = res.ok ? await res.json() : { products: [] };
  const map = new Map((data.products || []).filter((p) => !p.demo && p.price > 0).map((p) => [String(p.id), p]));
  catalogCache = { at: Date.now(), map };
  return map;
}

function validCustomer(c) {
  const out = {
    name: clean(c?.name, 80), email: clean(c?.email, 120), phone: clean(c?.phone, 30),
    country: clean(c?.country, 2).toUpperCase(), city: clean(c?.city, 60), address: clean(c?.address, 160),
    zip: clean(c?.zip, 12), notes: clean(c?.notes, 300)
  };
  const ok = out.name.length >= 2 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email) && /^[+\d][\d\s-]{6,}$/.test(out.phone)
    && /^[A-Z]{2}$/.test(out.country) && out.city.length >= 2 && out.address.length >= 4;
  return ok ? out : null;
}

const orderNumber = () => `LM-${Date.now().toString(36).toUpperCase()}-${crypto.getRandomValues(new Uint32Array(1))[0].toString(36).slice(0, 4).toUpperCase()}`;

export async function handleShop(request, env, path, reply) {
  if (!env.ORDERS || !env.PAYPAL_CLIENT_ID || !env.PAYPAL_CLIENT_SECRET) return reply({ error: 'shop disabled' }, 503);

  // ---------- الزبون: إنشاء طلبية ----------
  if (path === '/checkout' && request.method === 'POST') {
    const body = await request.json().catch(() => null);
    const customer = validCustomer(body?.customer);
    if (!customer) return reply({ error: 'customer' }, 400);
    const wanted = Array.isArray(body?.items) ? body.items.slice(0, PRICING.maxItems) : [];
    const map = await catalog(env);
    const items = [];
    for (const it of wanted) {
      const p = map.get(String(it?.id));
      const qty = Math.min(PRICING.maxQty, Math.max(1, parseInt(it?.qty, 10) || 1));
      const unit = p ? sellPriceOf(p.price) : 0;
      if (!p || !unit) continue;
      items.push({ id: String(p.id), name: clean(p.names?.en || p.names?.ar, 120), qty, unit, cost: p.price, supplierLink: p.link });
    }
    if (!items.length) return reply({ error: 'items' }, 400);
    const total = Number(items.reduce((s, i) => s + i.unit * i.qty, 0).toFixed(2));
    const number = orderNumber();
    const site = env.SITE_URL.replace(/\/?$/, '/');

    const token = await paypalToken(env);
    const res = await fetch(`${paypalBase(env)}/v2/checkout/orders`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'PayPal-Request-Id': number },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [{
          reference_id: number,
          invoice_id: number,
          amount: { currency_code: PRICING.currency, value: total.toFixed(2), breakdown: { item_total: { currency_code: PRICING.currency, value: total.toFixed(2) } } },
          items: items.map((i) => ({ name: i.name.slice(0, 127) || 'Lumi gift', quantity: String(i.qty), unit_amount: { currency_code: PRICING.currency, value: i.unit.toFixed(2) } }))
        }],
        payment_source: { paypal: { experience_context: { brand_name: 'Lumi', user_action: 'PAY_NOW', shipping_preference: 'NO_SHIPPING', return_url: `${site}?paid=1`, cancel_url: `${site}?cancelled=1` } } }
      })
    });
    if (!res.ok) return reply({ error: 'payment' }, 502);
    const pp = await res.json();
    const approve = (pp.links || []).find((l) => l.rel === 'payer-action' || l.rel === 'approve')?.href;
    if (!approve) return reply({ error: 'payment' }, 502);
    const order = { number, paypalId: pp.id, status: 'pending', createdAt: new Date().toISOString(), total, currency: PRICING.currency, items, customer, tracking: '', lang: clean(body?.lang, 5) };
    await env.ORDERS.put(`order:${number}`, JSON.stringify(order));
    await env.ORDERS.put(`paypal:${pp.id}`, number, { expirationTtl: 60 * 60 * 24 * 7 });
    return reply({ approveUrl: approve, number });
  }

  // ---------- الزبون: تأكيد الدفع بعد الرجوع من PayPal ----------
  if (path === '/capture' && request.method === 'POST') {
    const body = await request.json().catch(() => null);
    const paypalId = clean(body?.token, 40);
    const number = paypalId && await env.ORDERS.get(`paypal:${paypalId}`);
    if (!number) return reply({ error: 'order' }, 404);
    const order = JSON.parse(await env.ORDERS.get(`order:${number}`) || 'null');
    if (!order) return reply({ error: 'order' }, 404);
    if (order.status !== 'pending') return reply({ number, status: order.status });
    const token = await paypalToken(env);
    const res = await fetch(`${paypalBase(env)}/v2/checkout/orders/${encodeURIComponent(paypalId)}/capture`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'PayPal-Request-Id': `cap-${number}` }
    });
    const data = await res.json().catch(() => ({}));
    const captured = data.status === 'COMPLETED';
    // نتأكد إن المبلغ المدفوع هو نفس المبلغ المطلوب
    const paid = Number(data.purchase_units?.[0]?.payments?.captures?.[0]?.amount?.value || 0);
    if (!captured || Math.abs(paid - order.total) > 0.01) return reply({ error: 'not paid' }, 402);
    order.status = 'paid';
    order.paidAt = new Date().toISOString();
    await env.ORDERS.put(`order:${number}`, JSON.stringify(order));
    return reply({ number, status: 'paid', total: order.total });
  }

  // ---------- الزبون: حالة طلبيته (لازم رقم الطلبية + نفس الإيميل) ----------
  if (path === '/order-status' && request.method === 'GET') {
    const url = new URL(request.url);
    const number = clean(url.searchParams.get('number'), 40);
    const email = clean(url.searchParams.get('email'), 120).toLowerCase();
    const order = number && JSON.parse(await env.ORDERS.get(`order:${number}`) || 'null');
    if (!order || !email || order.customer?.email?.toLowerCase() !== email) {
      await new Promise((r) => setTimeout(r, 400));
      return reply({ error: 'not found' }, 404);
    }
    return reply({ number, status: order.status, tracking: order.tracking || '' });
  }

  // ---------- المكتب: الطلبيات (برمز سري) ----------
  if (path.startsWith('/admin/')) {
    const auth = request.headers.get('Authorization') || '';
    const expected = `Bearer ${env.ORDERS_ADMIN_TOKEN || ''}`;
    if (!env.ORDERS_ADMIN_TOKEN || env.ORDERS_ADMIN_TOKEN.length < 24 || auth.length !== expected.length || auth !== expected) {
      await new Promise((r) => setTimeout(r, 800));
      return reply({ error: 'unauthorized' }, 401);
    }
    if (path === '/admin/orders' && request.method === 'GET') {
      const list = await env.ORDERS.list({ prefix: 'order:', limit: 200 });
      const orders = (await Promise.all(list.keys.map((k) => env.ORDERS.get(k.name)))).filter(Boolean).map((s) => JSON.parse(s));
      orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return reply({ orders });
    }
    if (path === '/admin/summary' && request.method === 'GET') {
      const list = await env.ORDERS.list({ prefix: 'order:', limit: 1000 });
      const orders = (await Promise.all(list.keys.map((k) => env.ORDERS.get(k.name)))).filter(Boolean).map((s) => JSON.parse(s));
      const counts = Object.fromEntries(STATUSES.map((s) => [s, orders.filter((o) => o.status === s).length]));
      const late = orders.filter((o) => o.status === 'paid' && Date.now() - Date.parse(o.paidAt || o.createdAt) > 864e5).length;
      const noTracking = orders.filter((o) => o.status === 'shipped' && !o.tracking).length;
      const revenue = orders.filter((o) => ['paid', 'ordered', 'shipped', 'delivered'].includes(o.status)).reduce((s, o) => s + o.total, 0);
      const profit = orders.filter((o) => ['paid', 'ordered', 'shipped', 'delivered'].includes(o.status))
        .reduce((s, o) => s + o.items.reduce((x, i) => x + (i.unit - i.cost) * i.qty, 0), 0);
      const month = new Date().toISOString().slice(0, 7);
      const live = orders.filter((o) => ['paid', 'ordered', 'shipped', 'delivered'].includes(o.status));
      const thisMonth = live.filter((o) => (o.paidAt || o.createdAt).startsWith(month));
      const highValue = orders.filter((o) => o.status === 'paid' && o.total > 2000).length;
      // أرقام بس، بدون أي بيانات زبائن (هاي بتروح لتقارير الفريق)
      return reply({ counts, late, noTracking, highValue, total: orders.length, revenue: Number(revenue.toFixed(2)), profit: Number(profit.toFixed(2)),
        monthOrders: thisMonth.length, monthRevenue: Number(thisMonth.reduce((x, o) => x + o.total, 0).toFixed(2)), ids: orders.map((o) => o.number) });
    }
    if (path === '/admin/order' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      const number = clean(body?.number, 40);
      const order = JSON.parse(await env.ORDERS.get(`order:${number}`) || 'null');
      if (!order) return reply({ error: 'order' }, 404);
      if (body?.status && STATUSES.includes(body.status)) order.status = body.status;
      if (typeof body?.tracking === 'string') order.tracking = clean(body.tracking, 60);
      order.updatedAt = new Date().toISOString();
      await env.ORDERS.put(`order:${number}`, JSON.stringify(order));
      return reply({ ok: true, order });
    }
  }
  return reply({ error: 'not found' }, 404);
}
