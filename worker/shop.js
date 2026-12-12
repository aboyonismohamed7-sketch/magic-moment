// =====================================================================
// البيع المباشر: الطلبيات والدفع عن طريق PayPal
// - السعر بيتحسب هون على السيرفر من كتالوج المتجر (مش من التلفون)
// - بيانات الزبون بتنحفظ بـ Cloudflare KV (ORDERS) وما بتنزل أبداً على GitHub
// - صفحة الطلبيات بالمكتب بتحتاج ORDERS_ADMIN_TOKEN
// المفاتيح المطلوبة: PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_ENV (sandbox|live), ORDERS_ADMIN_TOKEN
// =====================================================================
import { PRICING, sellPriceOf, netProfitOf } from '../src/shared/pricing.js';
import { lookupProduct } from './supplier.js';
import { isCJ, cjProduct, cjBalance, hasCJ } from './cj.js';
import { placeNow, deskPaused, BIG_ORDER } from './orders-desk.js';
import { searchStats, cleanQuery } from './searchlog.js';
import { bundleOff } from '../src/shared/bundles.js';
import { understandQuery, officeBrain } from './smart.js';
import { bump, peek, remember, recall, hourKey, dayKey } from './guard.js';
import { POINTS, PRIZE_RULES, REWARD_RULES, prizeById, discountFor, drawPrize } from '../src/shared/prizes.js';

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
export async function catalog(env) {
  if (Date.now() - catalogCache.at < 600_000 && catalogCache.map.size) return catalogCache.map;
  const res = await fetch(`${env.SITE_URL.replace(/\/?$/, '/')}data/products.json`, { cf: { cacheTtl: 300 } });
  const data = res.ok ? await res.json() : { products: [] };
  const map = new Map((data.products || []).filter((p) => !p.demo && p.price > 0).map((p) => [String(p.id), p]));
  catalogCache = { at: Date.now(), map };
  return map;
}

// الباقات الجاهزة (موظف الباقات بيكتبها كل دوام بـ data/bundles.json)
let bundlesCache = { at: 0, list: [] };
async function bundlesList(env) {
  if (Date.now() - bundlesCache.at < 600_000) return bundlesCache.list;
  try {
    const res = await fetch(`${env.SITE_URL.replace(/\/?$/, '/')}data/bundles.json`, { cf: { cacheTtl: 300 } });
    const d = res.ok ? await res.json() : null;
    bundlesCache = { at: Date.now(), list: Array.isArray(d?.bundles) ? d.bundles : [] };
  } catch { bundlesCache = { at: Date.now(), list: bundlesCache.list }; }
  return bundlesCache.list;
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

// ---------- كوبونات عجلة الجوايز: موقّعة من السيرفر، فما حدا بيقدر يزوّرها ----------
const b64u = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const strongToken = (env) => typeof env.ORDERS_ADMIN_TOKEN === 'string' && env.ORDERS_ADMIN_TOKEN.length >= 24;
async function couponKey(env) {
  if (!strongToken(env)) throw new Error('coupon secret missing');
  return crypto.subtle.importKey('raw', new TextEncoder().encode(`${env.ORDERS_ADMIN_TOKEN}:coupon`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
async function makeCoupon(env, prize, extra = {}) {
  const hours = prize.hours || (prize.weight === 0 ? REWARD_RULES.validHours : PRIZE_RULES.validHours);
  const payload = { p: prize.id, exp: Date.now() + hours * 3_600_000, n: b64u(crypto.getRandomValues(new Uint8Array(9))), ...(extra.r ? { r: extra.r } : {}) };
  const body = b64u(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await couponKey(env), new TextEncoder().encode(body)));
  return { token: `${body}.${b64u(sig)}`, prize: prize.id, exp: payload.exp };
}
async function readCoupon(env, token) {
  if (!strongToken(env)) return null;
  try {
    const [body, sig] = String(token || '').slice(0, 400).split('.');
    if (!body || !sig) return null;
    const ok = await crypto.subtle.verify('HMAC', await couponKey(env), fromB64u(sig), new TextEncoder().encode(body));
    if (!ok) return null;
    const data = JSON.parse(new TextDecoder().decode(fromB64u(body)));
    const prize = prizeById(data.p);
    if (!prize || !(data.exp > Date.now()) || typeof data.n !== 'string') return null;
    if (await env.ORDERS.get(`used:${data.n}`)) return null;
    return { prize, nonce: data.n, r: typeof data.r === 'string' ? data.r.slice(0, 12) : '' };
  } catch { return null; }
}

// مقارنة الرمز بوقت ثابت (ما بتكشف كم حرف صح)
async function sameSecret(a, b) {
  const [x, y] = await Promise.all([a, b].map((v) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))));
  const u = new Uint8Array(x); const w = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < u.length; i++) diff |= u[i] ^ w[i];
  return diff === 0;
}

// توقيع قصير (للطوابع اليومية وأكواد الدعوة) — نفس سر الكوبونات
async function sign(env, text, len = 10) {
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await couponKey(env), new TextEncoder().encode(text)));
  return b64u(sig).slice(0, len);
}
const ipOf = (request) => clean(request.headers.get('CF-Connecting-IP') || 'unknown', 64);
const dayOf = (offset = 0) => new Date(Date.now() - offset * 864e5).toISOString().slice(0, 10);
// كود الدعوة: رقم سري على جهاز الداعي (id) → كود عام ما بيكشفه
async function refCodeOf(env, id) {
  const pub = await sign(env, `ref-pub:${id}`, 8);
  return `${pub}${await sign(env, `ref-sig:${pub}`, 6)}`;
}
async function refCodeOk(env, code) {
  const c = String(code || '');
  if (!/^[\w-]{14}$/.test(c)) return '';
  return (await sign(env, `ref-sig:${c.slice(0, 8)}`, 6)) === c.slice(8) ? c.slice(0, 8) : '';
}
const deviceId = (v) => (/^[\w-]{16,40}$/.test(String(v || '')) ? String(v) : '');

const orderNumber = () => `LM-${Date.now().toString(36).toUpperCase()}-${crypto.getRandomValues(new Uint32Array(1))[0].toString(36).slice(0, 4).toUpperCase()}`;

// ---------- إشعار على تلفون صاحب المتجر (تطبيق ntfy المجاني) ----------
// القناة سرية ومشتقة من مفتاح السيرفر (ما حدا بيعرفها غير المكتب) — بتصل رنّة لكل طلبية جديدة
const OFFICE_URL = 'https://lumi-office.lumi-shop.workers.dev/office/'; // المكتب على عنوان منفصل عن المتجر
async function ntfyTopic(env) { return strongToken(env) ? `lumi-${(await sign(env, 'ntfy-topic-v1', 18)).replace(/[^\w-]/g, '')}` : ''; }
async function notifyOwner(env, { title, message, priority = 5, tags = ['shopping_cart'] }) {
  const topic = await ntfyTopic(env);
  if (!topic) return false;
  try {
    const r = await fetch('https://ntfy.sh/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic, title: String(title).slice(0, 120), message: String(message).slice(0, 500), priority, tags, click: OFFICE_URL }) });
    return r.ok;
  } catch { return false; }
}

// لغة صفحة الدفع عند PayPal حسب لغة الزبون
// فورم البطاقة عند PayPal بالعبري/العربي (من اليمين لليسار) بيخرّب خانة التاريخ على الآيفون (بتكتب 10 وبترجع 1)
// فصفحة البطاقة دايماً بالإنجليزي (من اليسار لليمين)، وصفحة حساب PayPal بلغة الزبون
const ppLocale = (body) => (body?.method === 'card' ? 'en-US' : PP_LOCALE[String(body?.lang || '').slice(0, 5)] || 'en-US');
const PP_LOCALE = { he: 'he-IL', ar: 'ar-EG', en: 'en-US', fr: 'fr-FR', es: 'es-ES', de: 'de-DE', ru: 'ru-RU', pt: 'pt-PT', tr: 'tr-TR' };

export async function handleShop(request, env, path, reply) {
  if (!env.ORDERS || !env.PAYPAL_CLIENT_ID || !env.PAYPAL_CLIENT_SECRET) return reply({ error: 'shop disabled' }, 503);

  // ---------- الزبون: لفّة العجلة (وحدة باليوم لكل اتصال؛ نفس الجايزة إذا رجع يلف) ----------
  if (path === '/spin' && request.method === 'POST') {
    if (!strongToken(env)) return reply({ error: 'unavailable' }, 503);
    const ip = clean(request.headers.get('CF-Connecting-IP') || 'unknown', 64);
    // اللفّة بتنحفظ بالكاش (مش بالـ KV) — نفس الجايزة إذا رجع يلف بنفس اليوم
    const key = `spin:${ip}:${dayKey()}`;
    const earlier = await recall(key);
    if (earlier?.token) return reply(earlier);
    const rand = crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
    const coupon = await makeCoupon(env, drawPrize(rand));
    await remember(key, coupon, 26 * 3600);
    return reply(coupon);
  }

  // ---------- مكافآت: طابع التسجيل اليومي (واحد باليوم لكل اتصال) ----------
  if (path === '/checkin' && request.method === 'POST') {
    if (!strongToken(env)) return reply({ error: 'unavailable' }, 503);
    const key = `stamp:${ipOf(request)}:${dayKey()}`;
    const earlier = await recall(key);
    if (earlier?.s) return reply(earlier);
    const d = dayKey();
    const n = b64u(crypto.getRandomValues(new Uint8Array(6)));
    const stamp = { d, n, s: await sign(env, `stamp:${d}:${n}`, 16) };
    await remember(key, stamp, 26 * 3600);
    return reply(stamp);
  }

  // ---------- مكافآت: 7 أيام ورا بعض → كوبون ----------
  if (path === '/checkin/claim' && request.method === 'POST') {
    if (!strongToken(env)) return reply({ error: 'unavailable' }, 503);
    if (await bump(`claim:${ipOf(request)}:${dayKey()}`, 86400) > 5) return reply({ error: 'too many' }, 429);
    const body = await request.json().catch(() => null);
    const stamps = Array.isArray(body?.stamps) ? body.stamps.slice(-14) : [];
    const days = new Map();
    for (const x of stamps) {
      if (!x || typeof x.d !== 'string' || typeof x.n !== 'string' || typeof x.s !== 'string') continue;
      if (await sign(env, `stamp:${x.d}:${x.n}`, 16) === x.s) days.set(x.d, x.n);
    }
    // لازم آخر 7 أيام ورا بعض (لليوم أو لمبارح)
    const end = days.has(dayOf(0)) ? 0 : 1;
    const run = [];
    for (let i = end; i < end + REWARD_RULES.streakDays; i++) { if (!days.has(dayOf(i))) break; run.push(days.get(dayOf(i))); }
    if (run.length < REWARD_RULES.streakDays) return reply({ error: 'streak', have: run.length }, 400);
    const mark = `streak:${run[run.length - 1]}`; // أول طابع بالسلسلة — ما بينصرف مرتين
    if (await env.ORDERS.get(mark)) return reply({ error: 'claimed' }, 409);
    await env.ORDERS.put(mark, '1', { expirationTtl: 60 * 60 * 24 * 30 });
    return reply(await makeCoupon(env, prizeById('w7')));
  }

  // ---------- مكافآت: كود الدعوة تبع الزبون + كم صاحب اشترى ----------
  if (path === '/ref/me' && request.method === 'POST') {
    if (!strongToken(env)) return reply({ error: 'unavailable' }, 503);
    if (await bump(`refme:${ipOf(request)}:${hourKey()}`, 3600) > 30) return reply({ error: 'too many' }, 429);
    const body = await request.json().catch(() => null);
    const id = deviceId(body?.id);
    if (!id) return reply({ error: 'id' }, 400);
    const code = await refCodeOf(env, id);
    const pub = code.slice(0, 8);
    const earned = parseInt(await env.ORDERS.get(`refn:${pub}`) || '0', 10) || 0;
    const claimed = parseInt(await env.ORDERS.get(`refc:${pub}`) || '0', 10) || 0;
    const coupons = [];
    if (body?.claim && earned > claimed) {
      const give = Math.min(3, earned - claimed);
      await env.ORDERS.put(`refc:${pub}`, String(claimed + give));
      for (let i = 0; i < give; i++) coupons.push(await makeCoupon(env, prizeById('ref')));
    }
    return reply({ code, earned, ready: Math.max(0, earned - claimed - coupons.length), coupons });
  }

  // ---------- مكافآت: صاحب جديد فتح رابط دعوة → كوبون إله ----------
  if (path === '/ref/welcome' && request.method === 'POST') {
    if (!strongToken(env)) return reply({ error: 'unavailable' }, 503);
    const body = await request.json().catch(() => null);
    const pub = await refCodeOk(env, body?.code);
    if (!pub) return reply({ error: 'code' }, 400);
    const id = deviceId(body?.id);
    if (id && (await refCodeOf(env, id)).startsWith(pub)) return reply({ error: 'self' }, 400); // ما بتدعي حالك
    const key = `refw:${ipOf(request)}`;
    const earlier = await recall(key);
    if (earlier?.token) return reply(earlier);
    const coupon = await makeCoupon(env, prizeById('ref'), { r: pub });
    await remember(key, coupon, 30 * 86400);
    return reply(coupon);
  }

  // ---------- نقاط الولاء: الزبون بيبعت إيصالات النقاط الموقّعة → كوبون (كل إيصال بينصرف مرة وحدة) ----------
  if (path === '/points/redeem' && request.method === 'POST') {
    if (!strongToken(env)) return reply({ error: 'unavailable' }, 503);
    if (await bump(`pts:${ipOf(request)}:${dayKey()}`, 86400) > 10) return reply({ error: 'too many' }, 429);
    const body = await request.json().catch(() => null);
    const list = Array.isArray(body?.receipts) ? body.receipts.slice(0, 50) : [];
    const good = [];
    for (const r of list) {
      const n = clean(r?.n, 40); const p = parseInt(r?.p, 10);
      if (!n || !(p > 0 && p < 100000) || typeof r?.s !== 'string') continue;
      if (await sign(env, `pts:${n}:${p}`, 16) !== r.s) continue;
      if (await env.ORDERS.get(`ptsused:${n}`)) continue;
      good.push({ n, p });
    }
    const total = good.reduce((x, r) => x + r.p, 0);
    if (total < POINTS.redeemAt) return reply({ error: 'not enough', points: total }, 400);
    for (const r of good) await env.ORDERS.put(`ptsused:${r.n}`, '1', { expirationTtl: 60 * 60 * 24 * 400 });
    const coupons = [];
    for (let i = 0; i < Math.min(5, Math.floor(total / POINTS.redeemAt)); i++) coupons.push(await makeCoupon(env, prizeById(POINTS.prize)));
    // الباقي بيرجع كإيصال جديد (ما بيضيع)
    const restP = total - coupons.length * POINTS.redeemAt;
    const restN = `rest-${b64u(crypto.getRandomValues(new Uint8Array(6)))}`;
    const rest = restP > 0 ? { n: restN, p: restP, s: await sign(env, `pts:${restN}:${restP}`, 16) } : null;
    return reply({ coupons, rest });
  }

  // ---------- تقييم حقيقي مع صورة ← نقاط (بس لزبون اشترى فعلاً، تقييم واحد لكل منتج بالطلبية) ----------
  // التقييم بيستنّى موافقة صاحب المتجر بالمكتب قبل ما يبيّن بالتطبيق
  if (path === '/review' && request.method === 'POST') {
    if (!strongToken(env)) return reply({ error: 'unavailable' }, 503);
    if (await bump(`rev:${ipOf(request)}:${dayKey()}`, 86400) > 15) return reply({ error: 'too many' }, 429);
    if (Number(request.headers.get('Content-Length') || 0) > 450_000) return reply({ error: 'too big' }, 413);
    const b = await request.json().catch(() => null) || {};
    const number = clean(b.number, 40);
    const email = clean(b.email, 120).toLowerCase();
    const itemId = clean(b.itemId, 40);
    const order = number && JSON.parse(await env.ORDERS.get(`order:${number}`) || 'null');
    if (!order || !email || order.customer?.email?.toLowerCase() !== email) { await new Promise((r) => setTimeout(r, 400)); return reply({ error: 'not found' }, 404); }
    const item = (order.items || []).find((i) => !i.gift && i.id === itemId);
    if (!item) return reply({ error: 'item' }, 400);
    const paidDays = (Date.now() - Date.parse(order.paidAt || order.createdAt || 0)) / 86400_000;
    if (!['shipped', 'delivered'].includes(order.status) && !(order.status === 'ordered' && paidDays >= 7)) return reply({ error: 'too early' }, 400);
    const key = `review:${number}:${itemId}`;
    if (await env.ORDERS.get(key)) return reply({ error: 'done' }, 409);
    const stars = Math.min(5, Math.max(1, parseInt(b.stars, 10) || 5));
    const text = String(b.text || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 400);
    // صورة: JPEG صغيرة (التلفون بيصغّرها قبل الإرسال)
    let photo = '';
    if (typeof b.photo === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.photo) && b.photo.length < 400_000) photo = b.photo;
    if (!photo && text.length < 10) return reply({ error: 'empty' }, 400);
    const id = `${number}-${itemId}`.replace(/[^A-Za-z0-9-]/g, '').slice(0, 80);
    const name = clean(String(order.customer?.name || '').split(/\s+/)[0], 20);
    const rev = { id, number, itemId, product: clean(item.name, 120), stars, text, name: name ? `${name.slice(0, 1)}${'*'.repeat(Math.max(2, name.length - 1))}` : '', lang: clean(b.lang, 5), at: new Date().toISOString(), hasPhoto: Boolean(photo), status: 'pending' };
    await env.ORDERS.put(key, JSON.stringify(rev), { expirationTtl: 60 * 60 * 24 * 800 });
    if (photo) await env.ORDERS.put(`rphoto:${id}`, photo, { expirationTtl: 60 * 60 * 24 * 800 });
    await env.ORDERS.put(`rpending:${id}`, number, { expirationTtl: 60 * 60 * 24 * 60 });
    // المكافأة: تقييم مع صورة = 100 نقطة، تقييم بالكلام بس = 20 نقطة (200 نقطة = كوبون 10₪)
    const pts = photo ? 100 : 20;
    const rn = `rv-${id}`.slice(0, 40);
    await notifyOwner(env, { title: '⭐ تقييم جديد بيستنى موافقتك', message: `${'⭐'.repeat(stars)} ${rev.product.slice(0, 60)}${photo ? ' 📷' : ''}`, priority: 3, tags: ['star'] }).catch(() => {});
    return reply({ ok: true, points: { n: rn, p: pts, s: await sign(env, `pts:${rn}:${pts}`, 16) } });
  }
  // التقييمات المنشورة لمنتج (للتطبيق)
  if (path === '/reviews' && request.method === 'GET') {
    const pid = clean(new URL(request.url).searchParams.get('pid'), 40).replace(/[^A-Za-z0-9-]/g, '');
    if (!pid) return reply({ reviews: [] });
    const list = await env.ORDERS.list({ prefix: `rpub:${pid}:`, limit: 20 });
    const reviews = (await Promise.all(list.keys.map((k) => env.ORDERS.get(k.name, 'json')))).filter(Boolean);
    return reply({ reviews });
  }

  // ---------- الزبون: رسالة لصاحب المتجر (سؤال، إرجاع، حذف بيانات) ----------
  if (path === '/contact' && request.method === 'POST') {
    if (await bump(`contact:${ipOf(request)}:${dayKey()}`, 86400) > 5) return reply({ error: 'too many' }, 429);
    const body = await request.json().catch(() => null);
    const email = clean(body?.email, 120);
    const text = clean(body?.message, 1500);
    const kind = ['question', 'return', 'late', 'delete', 'other'].includes(body?.kind) ? body.kind : 'other';
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email) || text.length < 5) return reply({ error: 'fields' }, 400);
    const id = `${Date.now().toString(36)}-${b64u(crypto.getRandomValues(new Uint8Array(4)))}`;
    await env.ORDERS.put(`msg:${id}`, JSON.stringify({ at: new Date().toISOString(), kind, email, name: clean(body?.name, 80), order: clean(body?.order, 40), message: text, lang: clean(body?.lang, 5), done: false }), { expirationTtl: 60 * 60 * 24 * 180 });
    return reply({ ok: true });
  }

  // ---------- الزبون: إنشاء طلبية ----------
  if (path === '/checkout' && request.method === 'POST') {
    // حد: 12 طلبية بالساعة لكل اتصال (بيمنع حدا يغرّق النظام بطلبيات وهمية)
    const cip = clean(request.headers.get('CF-Connecting-IP') || 'unknown', 64);
    if (await bump(`co:${cip}:${hourKey()}`, 3600) > 12) return reply({ error: 'too many' }, 429);
    const body = await request.json().catch(() => null);
    const customer = validCustomer(body?.customer);
    if (!customer) return reply({ error: 'customer' }, 400);
    const wanted = Array.isArray(body?.items) ? body.items.slice(0, PRICING.maxItems) : [];
    const map = await catalog(env);
    // منتج واحد: السعر دايماً من المورد هلأ (مش من التلفون)
    const priceOne = async (it) => {
      // منتج من CJdropshipping
      // منتج CJ بينباع حتى لو المحفظة فاضية: الطلبية بتستنى لحد ما صاحب المتجر يشحن الرصيد
      if (isCJ(it?.id)) {
        const qtyCj = Math.min(PRICING.maxQty, Math.max(1, parseInt(it?.qty, 10) || 1));
        let p = null;
        try { p = await cjProduct(env, String(it.id), customer.country); } catch { p = null; }
        const skus = p?.skus || [];
        const want = String(it?.sku || '').replace(/[^A-Za-z0-9-]/g, '');
        const sku = skus.find((x) => x.id === want) || (skus.length === 1 ? skus[0] : null);
        if (!skus.length) return { err: reply({ error: 'unavailable', id: it.id }, 400) };
        if (!sku) return { err: reply({ error: 'choose option', id: it.id }, 400) };
        const unit = sellPriceOf(sku.price);
        if (!unit) return null;
        return ({
          id: String(it.id), source: 'cj', sku: sku.id, logistic: p.logistic || '', option: clean(sku.props.map((x) => x.value).join(', '), 120),
          name: clean(p.name, 120), qty: qtyCj, unit, cost: sku.price, supplierLink: `https://cjdropshipping.com/product/-p-${String(it.id).slice(3)}.html`
        });
      }
      const id = String(it?.id || '').replace(/\D/g, '').slice(0, 20);
      const qty = Math.min(PRICING.maxQty, Math.max(1, parseInt(it?.qty, 10) || 1));
      if (!id) return null;
      // السعر دايماً من علي إكسبريس هلأ (مش من التلفون) — أي منتج من البحث بينباع
      let live = null;
      try { live = await lookupProduct(env, id, customer.country); } catch { live = null; }
      const skus = (live?.skus || []).filter((s) => s.currency === 'ILS' && s.stock > 0);
      if (skus.length) {
        const wantSku = String(it?.sku || '').replace(/\D/g, '');
        const sku = skus.find((s) => s.id === wantSku) || (skus.length === 1 ? skus[0] : null);
        if (!sku) return { err: reply({ error: 'choose option', id }, 400) };
        const unit = sellPriceOf(sku.price);
        if (!unit) return null;
        return ({
          id, sku: sku.id, skuAttr: sku.attr, option: clean(sku.props.map((p) => `${p.name}: ${p.value}`).join(', '), 120),
          name: clean(live.name || map.get(id)?.names?.en, 120), qty, unit, cost: sku.price, supplierLink: `https://www.aliexpress.com/item/${id}.html`
        });
      }
      // احتياط: سعر الكتالوج المنشور
      const p = map.get(id);
      const unit = p ? sellPriceOf(p.price) : 0;
      if (!p || !unit) return null;
      return ({ id, name: clean(p.names?.en || p.names?.ar, 120), qty, unit, cost: p.price, supplierLink: p.link });
    };
    const items = [];
    for (const it of wanted) {
      const x = await priceOne(it);
      if (x?.err) return x.err;
      if (x) items.push(x);
    }
    // هدية أول طلبية: منتج رخيص بـ 0.90 — بس إذا الطلبية بتضل مربحة
    if (body?.gift?.id && items.length) {
      const x = await priceOne({ id: body.gift.id, sku: body.gift.sku, qty: 1 });
      if (x?.err) return x.err;
      const before = items.reduce((t, i) => t + i.unit * i.qty, 0);
      const marker = `gift:${ipOf(request)}`;
      if (!x || x.cost > REWARD_RULES.giftMaxCost || before < REWARD_RULES.giftMinOrder) return reply({ error: 'gift' }, 400);
      if (await env.ORDERS.get(marker)) return reply({ error: 'gift used' }, 409);
      items.push({ ...x, qty: 1, unit: REWARD_RULES.giftPrice, gift: true, name: clean(`GIFT ${x.name}`, 120) });
    }
    if (!items.length) return reply({ error: 'items' }, 400);
    const subtotal = Number(items.reduce((s, i) => s + i.unit * i.qty, 0).toFixed(2));
    // كوبون العجلة (إذا موجود وصالح والسلة فوق الحد الأدنى)
    const coupon = body?.coupon ? await readCoupon(env, body.coupon) : null;
    // ربحك الصافي من الطلبية (بعد عمولة PayPal) — الخصم ما بياكل أكثر من 40% منه
    const profit = items.reduce((x, i) => x + (i.unit * (1 - PRICING.paypalPct / 100) - i.cost) * i.qty, 0) - PRICING.paypalFixed;
    // خصم الباقة: كل قطع باقة بالسلة ← خصم (بحدود نص ربح قطعها)
    const bundle = bundleOff(await bundlesList(env), items, PRICING.paypalPct);
    const couponOff = coupon ? discountFor(coupon.prize, subtotal - bundle.off, profit - bundle.off) : 0;
    const discount = Number((couponOff + bundle.off).toFixed(2));
    const total = Number((subtotal - discount).toFixed(2));
    // حماية الربح: بعد الهدية والخصم لازم يضلّك ربح صافي (ما في طلبية بخسارة)
    if (items.some((i) => i.gift) && profit - discount < REWARD_RULES.minNet) return reply({ error: 'gift' }, 400);
    const number = orderNumber();
    const site = env.SITE_URL.replace(/\/?$/, '/');

    const token = await paypalToken(env);
    // extra=false: محاولة احتياط بدون لغة/صفحة بطاقة، إذا PayPal رفضهم لسبب ما
    const createPP = (extra) => fetch(`${paypalBase(env)}/v2/checkout/orders`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'PayPal-Request-Id': extra ? number : `${number}-b` },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [{
          reference_id: number,
          invoice_id: number,
          amount: {
            currency_code: PRICING.currency,
            value: total.toFixed(2),
            breakdown: {
              item_total: { currency_code: PRICING.currency, value: subtotal.toFixed(2) },
              ...(discount > 0 ? { discount: { currency_code: PRICING.currency, value: discount.toFixed(2) } } : {})
            }
          },
          items: items.map((i) => ({ name: i.name.slice(0, 127) || 'Lumi gift', quantity: String(i.qty), unit_amount: { currency_code: PRICING.currency, value: i.unit.toFixed(2) } }))
        }],
        // فورم البطاقة جوا التطبيق (PayPal JS): بدون payment_source — PayPal بيقرّر لحالو حسب الزر اللي انكبس
        ...(body?.inline ? { application_context: { brand_name: 'Lumi', shipping_preference: 'NO_SHIPPING', user_action: 'PAY_NOW' } } : {
        // "بطاقة": PayPal بيفتح فوراً فورم البطاقة (فيزا، ماستركارد، أمريكان إكسبرس) بدون حساب PayPal
        payment_source: { paypal: { experience_context: { brand_name: 'Lumi', user_action: 'PAY_NOW', shipping_preference: 'NO_SHIPPING', ...(extra ? { landing_page: body?.method === 'card' ? 'GUEST_CHECKOUT' : 'NO_PREFERENCE', locale: ppLocale(body) } : {}), return_url: `${site}?paid=1`, cancel_url: `${site}?cancelled=1` } } }
        })
      })
    });
    let res = await createPP(true);
    if (!res.ok && res.status >= 400 && res.status < 500) res = await createPP(false);
    if (!res.ok) return reply({ error: 'payment' }, 502);
    const pp = await res.json();
    const approve = (pp.links || []).find((l) => l.rel === 'payer-action' || l.rel === 'approve')?.href;
    if (!approve) return reply({ error: 'payment' }, 502);
    const order = {
      number, paypalId: pp.id, status: 'pending', createdAt: new Date().toISOString(), subtotal, discount, total, currency: PRICING.currency,
      ...(bundle.used.length ? { bundleOff: bundle.off } : {}),
      coupon: couponOff > 0 ? { prize: coupon.prize.id, nonce: coupon.nonce, ...(coupon.r ? { r: coupon.r } : {}) } : null,
      giftIp: items.some((i) => i.gift) ? ipOf(request) : '', items, customer, tracking: '', lang: clean(body?.lang, 5)
    };
    // طلبية ما انفعت بتنحذف لحالها بعد أسبوع (ما بتتراكم)
    await env.ORDERS.put(`order:${number}`, JSON.stringify(order), { expirationTtl: 60 * 60 * 24 * 7 });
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
    // نفس الكوبون انستعمل بطلبية تانية انفعت قبل؟ ما منسحب المصاري
    if (order.coupon?.nonce && await env.ORDERS.get(`used:${order.coupon.nonce}`)) {
      order.status = 'cancelled';
      await env.ORDERS.put(`order:${number}`, JSON.stringify(order), { expirationTtl: 60 * 60 * 24 * 7 });
      return reply({ error: 'coupon used' }, 409);
    }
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
    order.captureId = clean(data.purchase_units?.[0]?.payments?.captures?.[0]?.id, 40); // للاسترداد من المكتب
    // كشف احتيال: نفس الإيميل/الهاتف/العنوان دفعوا 3 مرات أو أكثر بآخر 24 ساعة، أو طلبية كبيرة → بتستنى موافقتك
    const norm = (v) => String(v || '').toLowerCase().replace(/[^\p{L}\p{N}@.]/gu, '');
    const keys = [`email:${norm(order.customer?.email)}`, `phone:${norm(order.customer?.phone).replace(/\D/g, '').slice(-9)}`, `addr:${norm(`${order.customer?.address}${order.customer?.city}`)}`];
    let repeats = 0;
    for (const k of keys) {
      const h = await sign(env, `risk:${k}`, 12);
      const n = (parseInt(await env.ORDERS.get(`risk:${h}`) || '0', 10) || 0) + 1;
      await env.ORDERS.put(`risk:${h}`, String(n), { expirationTtl: 86400 });
      repeats = Math.max(repeats, n);
    }
    if (repeats >= 3) order.hold = 'fraud';
    else if (order.total > BIG_ORDER) order.hold = 'big';
    else if (await deskPaused(env)) order.hold = 'paused';
    // من هون الطلبية بتنحفظ بشكل دائم (الـ put تحت بدون مدة)
    // الكوبون بينحرق بس بعد ما الدفع ينجح (إذا الزبون ما كمّل، بيضل يقدر يستعمله)
    if (order.coupon?.nonce) await env.ORDERS.put(`used:${order.coupon.nonce}`, number, { expirationTtl: 60 * 60 * 24 * 8 });
    // صاحب اشترى من رابط دعوة → الداعي بيكسب كوبون
    if (order.coupon?.r) {
      const n = parseInt(await env.ORDERS.get(`refn:${order.coupon.r}`) || '0', 10) || 0;
      await env.ORDERS.put(`refn:${order.coupon.r}`, String(n + 1));
    }
    if (order.giftIp) await env.ORDERS.put(`gift:${order.giftIp}`, number); // هدية أول طلبية مرة وحدة
    await env.ORDERS.put(`order:${number}`, JSON.stringify(order));
    await env.ORDERS.put(`open:${number}`, '1'); // قائمة الطلبيات المفتوحة لموظف الطلبيات
    // الموظف بيفتح الطلبية بعلي إكسبريس فوراً (وإذا ما زبط، بيرجع يحاول كل نص ساعة)
    if (!order.hold) { try { await placeNow(env, order); } catch { /* المكتب الأوتوماتيكي بيكمّل */ } }
    // 🔔 رنّة على تلفون صاحب المتجر: طلبية جديدة — افتح المكتب ووافق على الدفع بعلي إكسبريس
    const items = (order.items || []).reduce((x, it) => x + (Number(it.qty) || 1), 0);
    await notifyOwner(env, order.hold
      ? { title: `⚠️ طلبية ${number} بتستنى موافقتك`, message: `${order.total}₪ · ${items} قطع — موقوفة للفحص (${order.hold}). افتح المكتب ← الطلبيات.`, tags: ['warning'] }
      : { title: `🛒 طلبية جديدة ${number} — ${order.total}₪`, message: `${items} قطع. افتح المكتب ← الطلبيات، واكبس "ادفع بعلي إكسبريس" عشان توافق على الدفع.`, tags: ['moneybag'] });
    // مكافآت بترجّع الزبون: كوبون للطلبية الجاية (أسبوعين)، مفاجأة بالطلبية التالتة، ونقاط ولاء موقّعة
    const rewards = { coupons: [], points: null };
    try {
      rewards.coupons.push(await makeCoupon(env, prizeById('next')));
      const who = await sign(env, `cust:${norm(order.customer?.email)}`, 12);
      const count = (parseInt(await env.ORDERS.get(`cnt:${who}`) || '0', 10) || 0) + 1;
      await env.ORDERS.put(`cnt:${who}`, String(count));
      if (count === 3) rewards.coupons.push(await makeCoupon(env, prizeById('surprise')));
      const pts = Math.floor(order.total * POINTS.perShekel);
      if (pts > 0) rewards.points = { n: number, p: pts, s: await sign(env, `pts:${number}:${pts}`, 16) };
    } catch { /* المكافآت مش ضرورية للطلبية */ }
    return reply({ number, status: 'paid', total: order.total, items: order.items.filter((i) => !i.gift).map((i) => ({ id: i.id, name: i.name })).slice(0, 20), ...rewards });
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
    const auth = (request.headers.get('Authorization') || '').slice(0, 300);
    const aip = clean(request.headers.get('CF-Connecting-IP') || 'unknown', 64);
    // تخمين الرمز: بعد 8 محاولات غلط بالساعة من نفس الاتصال، أو 60 من الكل، المكتب بيتسكّر ساعة
    if (await peek(`adminfail:${aip}:${hourKey()}`) >= 8 || await peek(`adminfail:all:${hourKey()}`) >= 60) {
      return reply({ error: 'locked' }, 429);
    }
    if (!strongToken(env) || !(await sameSecret(auth, `Bearer ${env.ORDERS_ADMIN_TOKEN}`))) {
      await bump(`adminfail:${aip}:${hourKey()}`, 3600);
      const all = await bump(`adminfail:all:${hourKey()}`, 3600);
      // حارس السايبر: محاولات كثيرة غلط على المكتب ← رنّة على تلفونك (مرة بالساعة)
      if (all === 20 || all === 60) await notifyOwner(env, { title: '🛡️ تنبيه أمان — لومي', message: `${all} محاولات دخول غلط على المكتب بآخر ساعة. المكتب بيتسكّر لحالو إذا كثروا. إذا مش إنت، ما تعمل إشي — الرمز محمي.`, priority: 4, tags: ['shield'] }).catch(() => {});
      await new Promise((r) => setTimeout(r, 800));
      return reply({ error: 'unauthorized' }, 401);
    }
    // صور سينمائية بالذكاء الاصطناعي لإعلانات لومي (للمكتب والفريق بس)
    if (path === '/admin/ai-image' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      const prompt = clean(body?.prompt || '', 1500);
      const MODELS = ['@cf/leonardo/lucid-origin', '@cf/leonardo/phoenix-1.0', '@cf/black-forest-labs/flux-1-schnell'];
      const model = MODELS.includes(body?.model) ? body.model : MODELS[0];
      if (!prompt || !env.AI) return reply({ error: 'prompt' }, 400);
      const w = Math.min(1920, Math.max(512, Number(body?.width) || 1088));
      const h = Math.min(1920, Math.max(512, Number(body?.height) || 1920));
      const input = model.includes('flux-1-schnell') ? { prompt, steps: 8 }
        : model.includes('phoenix') ? { prompt, width: w, height: h, num_steps: 25 }
          : { prompt, width: w, height: h, steps: 30, guidance: 4.5 };
      try {
        const out = await env.AI.run(model, input);
        if (out?.image) return reply({ model, image: out.image });
        const buf = out instanceof ReadableStream ? await new Response(out).arrayBuffer() : out instanceof ArrayBuffer ? out : null;
        if (!buf) return reply({ error: 'empty', model }, 502);
        let bin = ''; const u = new Uint8Array(buf);
        for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode(...u.subarray(i, i + 0x8000));
        return reply({ model, image: btoa(bin) });
      } catch (e) {
        return reply({ error: String(e?.message || e).slice(0, 200), model }, 502);
      }
    }
    if (path === '/admin/orders' && request.method === 'GET') {
      // الأحدث أولاً (بنقرأ كل الأسماء وبناخد آخر 200)
      const names = [];
      let cursor;
      for (let i = 0; i < 10; i++) {
        const page = await env.ORDERS.list({ prefix: 'order:', limit: 1000, cursor });
        names.push(...page.keys.map((k) => k.name));
        if (page.list_complete) break;
        cursor = page.cursor;
      }
      const newest = names.sort().reverse().slice(0, 200);
      const orders = (await Promise.all(newest.map((k) => env.ORDERS.get(k)))).filter(Boolean).map((s) => JSON.parse(s));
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
        .reduce((s, o) => s + o.items.reduce((x, i) => x + (i.unit - i.cost) * i.qty, 0) - (o.discount || 0), 0);
      const month = new Date().toISOString().slice(0, 7);
      const live = orders.filter((o) => ['paid', 'ordered', 'shipped', 'delivered'].includes(o.status));
      const thisMonth = live.filter((o) => (o.paidAt || o.createdAt).startsWith(month));
      const highValue = orders.filter((o) => o.status === 'paid' && o.total > 2000).length;
      // أرقام بس، بدون أي بيانات زبائن (هاي بتروح لتقارير الفريق)
      return reply({ counts, late, noTracking, highValue, total: orders.length, revenue: Number(revenue.toFixed(2)), profit: Number(profit.toFixed(2)),
        monthOrders: thisMonth.length, monthRevenue: Number(thisMonth.reduce((x, o) => x + o.total, 0).toFixed(2)), ids: orders.map((o) => o.number) });
    }
    // مسح طلبيات الفحص التلقائي (Test Buyer) — بس اللي لسا ما اندفعت
    if (path === '/admin/clean-tests' && request.method === 'POST') {
      let removed = 0; let cursor;
      for (let i = 0; i < 10; i++) {
        const page = await env.ORDERS.list({ prefix: 'order:', limit: 1000, cursor });
        for (const k of page.keys) {
          const o = JSON.parse(await env.ORDERS.get(k.name) || 'null');
          if (o && o.status === 'pending' && o.customer?.email === 'test@example.com' && o.customer?.name === 'Test Buyer') { await env.ORDERS.delete(k.name); removed += 1; }
        }
        if (page.list_complete) break;
        cursor = page.cursor;
      }
      return reply({ removed });
    }
    if (path === '/admin/cj-balance' && request.method === 'GET') return reply({ ...(await cjBalance(env, { fresh: new URL(request.url).searchParams.get('fresh') === '1' })), connected: hasCJ(env) });
    // شحنت محفظة CJ؟ كبسة بالمكتب بتخلّي الطلبيات اللي بتستنى تنطلب هلأ (بدل ما تستنى الدورة الجاية)
    if (path === '/admin/cj-retry' && request.method === 'POST') {
      await cjBalance(env, { fresh: true }).catch(() => null);
      const page = await env.ORDERS.list({ prefix: 'open:', limit: 1000 });
      let placed = 0, waiting = 0;
      for (const k of page.keys.slice(0, 100)) {
        const order = JSON.parse(await env.ORDERS.get(`order:${k.name.slice(5)}`) || 'null');
        if (!order?.cjWait || order.status !== 'paid') continue;
        try { const o = await placeNow(env, order); if (o.cjOrder?.id) placed++; else waiting++; } catch { waiting++; }
      }
      return reply({ ok: true, placed, waiting, balance: await cjBalance(env).catch(() => null) });
    }
    if (path === '/admin/order' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      const number = clean(body?.number, 40);
      const order = JSON.parse(await env.ORDERS.get(`order:${number}`) || 'null');
      if (!order) return reply({ error: 'order' }, 404);
      if (body?.status && STATUSES.includes(body.status)) order.status = body.status;
      // موافقة صاحب المتجر على طلبية موقوفة → الموظف بيشتري فوراً
      if (body?.approve === true && order.hold) { order.approved = true; order.approvedAt = new Date().toISOString(); }
      if (typeof body?.tracking === 'string') order.tracking = clean(body.tracking, 60);
      order.updatedAt = new Date().toISOString();
      await env.ORDERS.put(`order:${number}`, JSON.stringify(order));
      if (['paid', 'ordered', 'shipped'].includes(order.status)) await env.ORDERS.put(`open:${number}`, '1');
      else await env.ORDERS.delete(`open:${number}`);
      if (body?.approve === true && order.status === 'paid') { try { return reply({ ok: true, order: await placeNow(env, order) }); } catch { /* المكتب بيكمّل */ } }
      return reply({ ok: true, order });
    }

    // 🔔 قناة الإشعارات (لتطبيق ntfy) + تجربة رنّة
    if (path === '/admin/notify') {
      const topic = await ntfyTopic(env);
      if (request.method === 'POST') {
        // موظف البحث بيبعت تقريره الأسبوعي هون (عنوان + نص)؛ بدونهم = رنّة تجربة
        const b = await request.json().catch(() => null);
        const msg = b?.title && b?.message ? { title: clean(b.title, 120), message: String(b.message).replace(/[<>]/g, '').slice(0, 900), priority: 3, tags: ['mag'] } : { title: '🔔 تجربة من لومي', message: 'هيك رح توصلك رنّة مع كل طلبية جديدة 👍', priority: 4, tags: ['bell'] };
        return reply({ topic, sent: await notifyOwner(env, msg) });
      }
      return reply({ topic });
    }

    // فهرس البحث بالمعنى: كل منتجات الكتالوج ← أرقام معنى (bge-m3، بيفهم كل اللغات) ← Vectorize
    if (path === '/admin/reindex' && request.method === 'POST') {
      if (!env.VEC || !env.AI) return reply({ error: 'no index' }, 503);
      const b = await request.json().catch(() => null) || {};
      const all = [...(await catalog(env)).values()];
      const from = Math.max(0, parseInt(b.offset, 10) || 0);
      const part = all.slice(from, from + 100);
      if (part.length) {
        const texts = part.map((p) => `${p.names?.en || ''} | ${p.names?.ar || ''} | ${p.names?.he || ''}`.slice(0, 400));
        const r = await env.AI.run('@cf/baai/bge-m3', { text: texts });
        const vecs = r?.data || [];
        await env.VEC.upsert(part.map((p, i) => ({ id: String(p.id), values: vecs[i], metadata: { c: p.category || '' } })).filter((v) => Array.isArray(v.values)));
      }
      return reply({ ok: true, done: from + part.length, total: all.length, next: from + part.length < all.length ? from + part.length : null });
    }

    // تقييمات الزباين: بتستنى موافقتك (بتشوف الصورة والكلام)، وبعد الموافقة بتبيّن بصفحة المنتج
    if (path === '/admin/reviews' && request.method === 'GET') {
      const list = await env.ORDERS.list({ prefix: 'rpending:', limit: 50 });
      const out = [];
      for (const k of list.keys) {
        const id = k.name.slice(9); const number = await env.ORDERS.get(k.name);
        const rev = await env.ORDERS.get(`review:${number}:${id.slice(number.length + 1)}`, 'json');
        if (rev?.status === 'pending') out.push({ ...rev, photo: rev.hasPhoto ? await env.ORDERS.get(`rphoto:${id}`) : '' });
      }
      return reply({ reviews: out });
    }
    if (path === '/admin/reviews' && request.method === 'POST') {
      const b = await request.json().catch(() => null) || {};
      const id = clean(b.id, 80).replace(/[^A-Za-z0-9-]/g, '');
      const number = await env.ORDERS.get(`rpending:${id}`);
      if (!number) return reply({ error: 'not found' }, 404);
      const key = `review:${number}:${id.slice(number.length + 1)}`;
      const rev = await env.ORDERS.get(key, 'json');
      if (!rev) return reply({ error: 'not found' }, 404);
      rev.status = b.approve ? 'approved' : 'rejected';
      await env.ORDERS.put(key, JSON.stringify(rev), { expirationTtl: 60 * 60 * 24 * 800 });
      await env.ORDERS.delete(`rpending:${id}`);
      if (b.approve) {
        const photo = rev.hasPhoto ? await env.ORDERS.get(`rphoto:${id}`) : '';
        await env.ORDERS.put(`rpub:${rev.itemId}:${id}`, JSON.stringify({ id, stars: rev.stars, text: rev.text, name: rev.name, at: rev.at, lang: rev.lang, photo: photo || '' }));
      }
      return reply({ ok: true, status: rev.status });
    }

    // العقل الذكي بالمكتب: شات مع صاحب المتجر عن أي إشي، مع أرقام لومي الحقيقية
    if (path === '/admin/brain' && request.method === 'POST') {
      if (await bump(`brain:${dayKey()}`, 26 * 3600) > 300) return reply({ error: 'limit' }, 429);
      const b = await request.json().catch(() => null) || {};
      const messages = Array.isArray(b.messages) ? b.messages.slice(-12) : [];
      // أرقام السيرفر (بدون أي معلومة عن الزباين)
      const facts = [];
      try {
        const list = await env.ORDERS.list({ prefix: 'order:', limit: 1000 });
        const orders = (await Promise.all(list.keys.map((k) => env.ORDERS.get(k.name)))).filter(Boolean).map((x) => JSON.parse(x));
        const live = orders.filter((o) => ['paid', 'ordered', 'shipped', 'delivered'].includes(o.status));
        const profit = live.reduce((x, o) => x + o.items.reduce((y, i) => y + (i.unit - i.cost) * i.qty, 0) - (o.discount || 0), 0);
        const counts = {}; for (const o of orders) counts[o.status] = (counts[o.status] || 0) + 1;
        const month = new Date().toISOString().slice(0, 7);
        facts.push(`Orders: total ${orders.length}, by status ${JSON.stringify(counts)} (pending = shopper opened payment but did not pay — includes tests; paid/ordered/shipped/delivered = real sales), paid revenue ₪${live.reduce((x, o) => x + o.total, 0).toFixed(2)}, estimated profit ₪${profit.toFixed(2)}, this month ${live.filter((o) => (o.paidAt || o.createdAt).startsWith(month)).length} orders, waiting for CJ balance ${orders.filter((o) => o.status === 'paid' && o.cjWait).length}, on hold ${orders.filter((o) => o.status === 'paid' && o.hold && !o.approved).length}.`);
      } catch { facts.push('Orders: unavailable right now.'); }
      try { const bal = await cjBalance(env); facts.push(`CJ wallet balance: $${Number(bal.amount || 0).toFixed(2)}${bal.ok ? '' : ' (last known)'}.`); } catch { /* */ }
      try {
        const st = await searchStats(env, 7);
        facts.push(`Shopper searches last 7 days: ${st.searches} searches, ${st.clicks} product clicks; top: ${st.top.slice(0, 8).map((r) => `${r.q}(${r.s})`).join(', ') || '-'}; no results: ${st.zero.slice(0, 6).map((r) => r.q).join(', ') || '-'}.`);
      } catch { /* */ }
      try { const sf = await env.ORDERS.get('storefront', 'json'); facts.push(`Live show running: ${sf?.live?.on ? 'yes' : 'no'}.`); } catch { /* */ }
      facts.push(`Pricing: margin tiers ≤₪20 +55%, ≤₪60 +40%, ≤₪150 +28%, above +21%, min profit ₪6; PayPal fee 4.4% + ₪1.2. Free shipping, delivery 7-22 business days.`);
      const fromOffice = clean(b.context || '', 5000);
      const out = await officeBrain(env, messages, `${facts.join('\n')}\n${fromOffice}`);
      if (out?.error === 'quota') return reply({ error: 'quota' }, 503);
      return out ? reply(out) : reply({ error: 'unavailable' }, 503);
    }

    // واجهة المتجر من المكتب: بث مباشر (رابط + منتجات مثبّتة)
    if (path === '/admin/storefront') {
      const cur = (await env.ORDERS.get('storefront', 'json').catch(() => null)) || {};
      if (request.method !== 'POST') return reply(cur);
      const b = await request.json().catch(() => null) || {};
      const next = { ...cur };
      delete next.whatsapp;
      if ('live' in b) {
        const l = b.live || {};
        let ok = '';
        try { const u = new URL(String(l.url || '')); if (u.protocol === 'https:' && /(^|\.)(youtube\.com|youtu\.be|tiktok\.com|instagram\.com|facebook\.com)$/.test(u.hostname)) ok = u.href.slice(0, 300); } catch { ok = ''; }
        next.live = ok && l.on ? { on: true, url: ok, title: clean(l.title, 80), items: (Array.isArray(l.items) ? l.items : []).map((x) => String(x).replace(/[^A-Za-z0-9-]/g, '').slice(0, 40)).filter(Boolean).slice(0, 12), at: new Date().toISOString() } : { on: false };
      }
      await env.ORDERS.put('storefront', JSON.stringify(next));
      return reply(next);
    }

    // موظف البحث: إحصائيات البحث (بدون معلومات شخصية) + تعليم القاموس كلمات جديدة
    if (path === '/admin/search-stats' && request.method === 'GET') {
      return reply(await searchStats(env, Number(new URL(request.url).searchParams.get('days')) || 1));
    }
    if (path === '/admin/search-learn' && request.method === 'POST') {
      const b = await request.json().catch(() => null);
      const qs = (Array.isArray(b?.queries) ? b.queries : []).map((q) => cleanQuery(q)).filter((q) => q.length >= 2).slice(0, 25);
      const dict = (await env.ORDERS.get('dict:learned', 'json').catch(() => null)) || {};
      const learnedNow = {};
      for (const q of qs) {
        if (dict[q]) continue;
        const en = await understandQuery(env, q).catch(() => null);
        if (en && /^[a-z0-9 -]{2,60}$/i.test(en)) learnedNow[q] = en.toLowerCase();
      }
      // كلمات مرادفة جاهزة من الموظف (مثلاً "شحاطة" ← slippers)
      for (const [k, v] of Object.entries(b?.pairs && typeof b.pairs === 'object' ? b.pairs : {}).slice(0, 50)) {
        const kk = cleanQuery(k); const vv = String(v || '').toLowerCase().replace(/[^a-z0-9 -]/g, '').trim().slice(0, 60);
        if (kk.length >= 2 && vv.length >= 2) learnedNow[kk] = vv;
      }
      const merged = { ...dict, ...learnedNow };
      const keys = Object.keys(merged);
      if (keys.length > 3000) for (const k of keys.slice(0, keys.length - 3000)) delete merged[k];
      if (Object.keys(learnedNow).length) await env.ORDERS.put('dict:learned', JSON.stringify(merged));
      return reply({ ok: true, learned: learnedNow, size: Object.keys(merged).length });
    }

    // زر الإيقاف للطلب الأوتوماتيكي
    if (path === '/admin/desk') {
      if (request.method === 'POST') {
        const body = await request.json().catch(() => null);
        if (body?.paused === true) await env.ORDERS.put('desk:paused', '1'); else await env.ORDERS.delete('desk:paused');
      }
      return reply({ paused: await deskPaused(env) });
    }

    // استرداد مصاري للزبون (من PayPal) — بس صاحب المتجر من المكتب
    if (path === '/admin/refund' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      const number = clean(body?.number, 40);
      const order = JSON.parse(await env.ORDERS.get(`order:${number}`) || 'null');
      if (!order || !order.captureId) return reply({ error: 'order' }, 404);
      const already = (order.refunds || []).reduce((x, r) => x + r.amount, 0);
      const left = Number((order.total - already).toFixed(2));
      const amount = body?.amount === 'all' ? left : Number(Number(body?.amount || 0).toFixed(2));
      if (!(amount > 0) || amount > left) return reply({ error: 'amount', left }, 400);
      const tok = await paypalToken(env);
      const res = await fetch(`${paypalBase(env)}/v2/payments/captures/${encodeURIComponent(order.captureId)}/refund`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json', 'PayPal-Request-Id': `ref-${number}-${(order.refunds || []).length}-${amount}` },
        body: JSON.stringify({ amount: { value: amount.toFixed(2), currency_code: order.currency || 'ILS' }, note_to_payer: 'Lumi refund' })
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !['COMPLETED', 'PENDING'].includes(d.status)) return reply({ error: 'paypal', detail: clean(d?.details?.[0]?.issue || d?.name || res.status, 80) }, 502);
      order.refunds = [...(order.refunds || []), { amount, at: new Date().toISOString(), id: clean(d.id, 40), status: d.status }];
      if (amount >= left - 0.01) { order.status = 'refunded'; await env.ORDERS.delete(`open:${number}`); await env.ORDERS.put(`ptsused:${number}`, '1', { expirationTtl: 60 * 60 * 24 * 400 }); } // طلبية رجعت مصاريها: نقاطها ما بتنصرف
      order.updatedAt = new Date().toISOString();
      await env.ORDERS.put(`order:${number}`, JSON.stringify(order));
      return reply({ ok: true, order });
    }

    // رسائل الزباين (من صفحة المساعدة)
    if (path === '/admin/messages' && request.method === 'GET') {
      const page = await env.ORDERS.list({ prefix: 'msg:', limit: 200 });
      const out = [];
      for (const k of page.keys.slice(-100)) { const m = JSON.parse(await env.ORDERS.get(k.name) || 'null'); if (m) out.push({ id: k.name.slice(4), ...m }); }
      return reply({ messages: out.sort((a, b) => (b.at || '').localeCompare(a.at || '')) });
    }
    if (path === '/admin/message' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      const id = clean(body?.id, 60);
      const m = JSON.parse(await env.ORDERS.get(`msg:${id}`) || 'null');
      if (!m) return reply({ error: 'message' }, 404);
      m.done = Boolean(body?.done);
      await env.ORDERS.put(`msg:${id}`, JSON.stringify(m), { expirationTtl: 60 * 60 * 24 * 180 });
      return reply({ ok: true });
    }
  }
  return reply({ error: 'not found' }, 404);
}
