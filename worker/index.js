// =====================================================================
// خدمة البحث المباشر (Cloudflare Worker) — بتخلي التطبيق يتصفح ملايين منتجات AliExpress
// المفاتيح السرية بتضل هون على السيرفر، والتطبيق ما بيشوفها أبداً
// =====================================================================
import { CATEGORIES, LANGUAGES, SHIP_TO_COUNTRY, CURRENCY } from '../pipeline/config.js';
import { handleShop } from './shop.js';
import { toEnglish } from './translate.js';
import { modeOf, DS_SEARCH, dsSearchParams, dsProductsFrom, normalizeDsProduct } from '../pipeline/ds-map.js';

const API_URL = 'https://api-sg.aliexpress.com/sync';
const PAGE_SIZE = 20;
const MAX_PAGE = 50;
const CACHE_SECONDS = 3600;

// حد بسيط لعدد الطلبات من نفس الجهاز (أفضل جهد داخل نفس النسخة من الخدمة)
const hits = new Map();
const RATE_LIMIT = 60; // طلب بالدقيقة
function rateLimited(ip) {
  const now = Date.now();
  const entry = hits.get(ip) || { count: 0, start: now };
  if (now - entry.start > 60_000) { entry.count = 0; entry.start = now; }
  entry.count++;
  hits.set(ip, entry);
  if (hits.size > 5000) hits.clear();
  return entry.count > RATE_LIMIT;
}

async function sign(params, secret) {
  const base = Object.keys(params).sort().map((k) => `${k}${params[k]}`).join('');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(base));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

// صور المنتج كلها (البحث بيرجّع صورة وحدة بس)
async function productGallery(env, id, to) {
  const data = await rawApi(env, 'aliexpress.ds.product.get', { product_id: id, ship_to_country: to, target_currency: 'USD', target_language: 'EN' });
  const body = data?.aliexpress_ds_product_get_response ?? data;
  const result = body?.result ?? body;
  const raw = String(result?.ae_multimedia_info_dto?.image_urls || '');
  return [...new Set(raw.split(';').map((u) => u.trim().replace(/^\/\//, 'https://').replace(/^http:\/\//, 'https://')).filter((u) => /^https:\/\/[\w.-]+\.(alicdn|aliexpress-media)\.com\//.test(u)))].slice(0, 10);
}

async function rawApi(env, method, biz) {
  const params = {
    app_key: env.ALIEXPRESS_APP_KEY,
    method,
    sign_method: 'sha256',
    timestamp: Date.now().toString(),
    format: 'json',
    v: '2.0',
    ...Object.fromEntries(Object.entries(biz).filter(([, v]) => v !== undefined && v !== ''))
  };
  if (env.ALIEXPRESS_ACCESS_TOKEN) { params.session = env.ALIEXPRESS_ACCESS_TOKEN; params.access_token = env.ALIEXPRESS_ACCESS_TOKEN; }
  params.sign = await sign(params, env.ALIEXPRESS_APP_SECRET);
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
    body: new URLSearchParams(params).toString()
  });
  return res.json();
}

async function callApi(env, method, biz) {
  const params = {
    app_key: env.ALIEXPRESS_APP_KEY,
    method,
    sign_method: 'sha256',
    timestamp: Date.now().toString(),
    format: 'json',
    v: '2.0',
    ...Object.fromEntries(Object.entries(biz).filter(([, v]) => v !== undefined && v !== ''))
  };
  // الدروبشيبينغ بيحتاج إذن الدخول (بيتجدد تلقائياً من GitHub كل 6 ساعات)
  if (env.ALIEXPRESS_ACCESS_TOKEN) { params.session = env.ALIEXPRESS_ACCESS_TOKEN; params.access_token = env.ALIEXPRESS_ACCESS_TOKEN; }
  params.sign = await sign(params, env.ALIEXPRESS_APP_SECRET);
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
    body: new URLSearchParams(params).toString()
  });
  const data = await res.json();
  if (method === DS_SEARCH) {
    try { return dsProductsFrom(data).map((it) => normalizeDsProduct(it, biz.currency)).filter((p) => p.product_id); }
    catch { throw new Error('upstream'); }
  }
  const result = data[`${method.replace(/\./g, '_')}_response`]?.resp_result;
  if (!result || Number(result.resp_code) !== 200) throw new Error('upstream');
  return result.result?.products?.product || [];
}

const num = (v) => {
  const n = parseFloat(String(v ?? '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

function mapProduct(it, category, lang) {
  const title = String(it.product_title || '');
  const images = [it.product_main_image_url, ...((it.product_small_image_urls?.string) || [])].filter(Boolean);
  return {
    id: String(it.product_id),
    category,
    names: { ar: title, he: title, en: title, [lang]: title },
    price: num(it.target_sale_price || it.sale_price),
    originalPrice: num(it.target_original_price || it.original_price),
    currency: it.target_sale_price_currency || CURRENCY,
    positiveRate: num(it.evaluate_rate),
    sales: num(it.lastest_volume),
    images: [...new Set(images)].slice(0, 6),
    link: it.promotion_link || '',
    commissionRate: num(it.commission_rate) / 100,
    videos: []
  };
}

function json(body, status, origin, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': origin,
      'Vary': 'Origin',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      ...extra
    }
  });
}

export default {
  async fetch(request, env, ctx) {
    const allowed = env.ALLOWED_ORIGIN || '';
    const origin = request.headers.get('Origin') || '';
    const corsOrigin = allowed;

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: { 'Access-Control-Allow-Origin': corsOrigin, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400' } });
    }
    // طلبات من مواقع غريبة بالمتصفح بنرفضها
    if (origin && origin !== allowed) return json({ error: 'origin' }, 403, corsOrigin);

    const url = new URL(request.url);
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    if (rateLimited(ip)) return json({ error: 'slow down' }, 429, corsOrigin, { 'Retry-After': '60' });

    // المتجر: الطلبيات والدفع
    if (['/spin', '/checkout', '/capture', '/order-status'].includes(url.pathname) || url.pathname.startsWith('/admin/')) {
      if (request.method === 'POST' && Number(request.headers.get('Content-Length') || 0) > 20_000) return json({ error: 'too big' }, 413, corsOrigin);
      try {
        return await handleShop(request, { ...env, SITE_URL: env.SITE_URL || `${allowed}/magic-moment/` }, url.pathname, (body, status = 200) => json(body, status, corsOrigin, { 'Cache-Control': 'no-store' }));
      } catch {
        return json({ error: 'unavailable' }, 502, corsOrigin, { 'Cache-Control': 'no-store' });
      }
    }

    if (request.method !== 'GET') return json({ error: 'method' }, 405, corsOrigin);
    if (url.pathname === '/images') {
      const id = url.searchParams.get('id') || '';
      const to = /^[A-Z]{2}$/.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : SHIP_TO_COUNTRY;
      if (!/^\d{6,20}$/.test(id)) return json({ error: 'id' }, 400, corsOrigin);
      const key = new Request(`https://cache.local/images?id=${id}&to=${to}`);
      const hit = await caches.default.match(key);
      if (hit) return new Response(await hit.text(), { headers: { ...Object.fromEntries(hit.headers), 'Access-Control-Allow-Origin': corsOrigin } });
      try {
        const images = await productGallery(env, id, to);
        const response = json({ images }, 200, corsOrigin, { 'Cache-Control': 'public, max-age=86400' });
        if (images.length) ctx.waitUntil(caches.default.put(key, response.clone()));
        return response;
      } catch {
        return json({ images: [] }, 200, corsOrigin, { 'Cache-Control': 'no-store' });
      }
    }
    if (url.pathname !== '/products') return json({ error: 'not found' }, 404, corsOrigin);

    // فحص المدخلات
    const q = (url.searchParams.get('q') || '').trim().replace(/[<>"'`;{}]/g, '').slice(0, 80);
    const catParam = url.searchParams.get('cat') || 'all';
    const cat = CATEGORIES.find((c) => c.id === catParam) ? catParam : 'all';
    const page = Math.min(MAX_PAGE, Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1));
    const lang = Object.prototype.hasOwnProperty.call(LANGUAGES, url.searchParams.get('lang')) ? url.searchParams.get('lang') : 'ar';
    // بلد الزبون (حرفين بس)، عشان الأسعار والشحن يطلعوا لبلده
    const to = /^[A-Z]{2}$/.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : SHIP_TO_COUNTRY;

    // كاش: نفس الطلب ما بيروح على AliExpress أكثر من مرة بالساعة
    const cacheKey = new Request(`https://cache.local/products?q=${encodeURIComponent(q)}&cat=${cat}&page=${page}&lang=${lang}&to=${to}`);
    const cache = caches.default;
    const cached = await cache.match(cacheKey);
    if (cached) {
      const body = await cached.text();
      return new Response(body, { headers: { ...Object.fromEntries(cached.headers), 'Access-Control-Allow-Origin': corsOrigin } });
    }

    try {
      let items;
      let category = cat === 'all' ? 'accessories' : cat;
      const common = {
        page_no: q ? page : Math.ceil(page / 4),
        page_size: PAGE_SIZE,
        sort: 'LAST_VOLUME_DESC',
        target_currency: CURRENCY,
        target_language: LANGUAGES[lang],
        ship_to_country: to,
        tracking_id: env.ALIEXPRESS_TRACKING_ID
      };
      const dropship = modeOf(env.ALIEXPRESS_MODE) === 'dropship';
      const search = (keywords, pageNo) => (dropship
        ? callApi(env, DS_SEARCH, dsSearchParams({ keywords, language: LANGUAGES[lang], currency: CURRENCY, shipTo: to, page: pageNo, pageSize: PAGE_SIZE }))
        : null);
      // الزبون بيكتب بالعربي أو العبري، وعلي إكسبريس بيدوّر بالإنجليزي
      const words = q ? await toEnglish(env, q) : '';
      if (q && dropship) {
        items = await search(words, page);
      } else if (q) {
        items = await callApi(env, 'aliexpress.affiliate.product.query', { ...common, keywords: words });
      } else {
        // تصفح بدون بحث: بنلف على كلمات الأقسام عشان تطلع منتجات منوعة بلا نهاية
        const pool = cat === 'all' ? CATEGORIES.flatMap((c) => c.keywords.map((k) => [c.id, k])) : CATEGORIES.find((c) => c.id === cat).keywords.map((k) => [cat, k]);
        const [c, kw] = pool[(page - 1) % pool.length];
        category = c;
        items = dropship
          ? await search(kw, Math.ceil(page / 4))
          : await callApi(env, 'aliexpress.affiliate.hotproduct.query', { ...common, keywords: kw });
      }
      const products = items.map((it) => mapProduct(it, category, lang)).filter((p) => p.link && p.images.length);
      const body = { products, page, hasMore: page < MAX_PAGE && items.length > 0 };
      const response = json(body, 200, corsOrigin, { 'Cache-Control': `public, max-age=${CACHE_SECONDS}` });
      ctx.waitUntil(cache.put(cacheKey, response.clone()));
      return response;
    } catch {
      // ما بنرجّع تفاصيل الخطأ عشان ما نكشف اشي عن السيرفر
      return json({ error: 'unavailable' }, 502, corsOrigin);
    }
  }
};
