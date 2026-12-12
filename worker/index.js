// =====================================================================
// خدمة البحث المباشر (Cloudflare Worker) — بتخلي التطبيق يتصفح ملايين منتجات AliExpress
// المفاتيح السرية بتضل هون على السيرفر، والتطبيق ما بيشوفها أبداً
// =====================================================================
import { CATEGORIES, LANGUAGES, SHIP_TO_COUNTRY, CURRENCY } from '../pipeline/config.js';
import { handleShop, catalog as shopCatalog } from './shop.js';
import { toEnglish, quickEnglish } from './translate.js';
import { isFamilySafeProduct, isFamilySafe } from '../src/shared/family.js';
import { loadLearned, isArabizi } from './arabic.js';
import { isAccessoryFor } from '../src/shared/relevance.js';
import { note, scheduleFlush } from './searchlog.js';
import { understandQuery, keepRelevant, lexicalRank, lastAiError, describeImage, giftIdeas, transcribe, aiPick, supportReply } from './smart.js';
// سرعة: الذكاء ما بيأخّر الزبون — إذا ما ردّ بالوقت، بنكمّل بدونه (ونخلّيه يكمّل بالخلفية للمرة الجاية)
const within = (p, ms, fallback) => Promise.race([p, new Promise((r) => setTimeout(() => r(fallback), ms))]);
import { lookupProduct } from './supplier.js';
import { hasCJ, isCJ, cjSearch, cjProduct } from './cj.js';
import { sellPriceOf } from '../src/shared/pricing.js';
import { runOrderDesk } from './orders-desk.js';
import { bump, dayKey, hourKey } from './guard.js';
import { modeOf, DS_SEARCH, dsSearchParams, dsProductsFrom, normalizeDsProduct } from '../pipeline/ds-map.js';

const API_URL = 'https://api-sg.aliexpress.com/sync';
const PAGE_SIZE = 20;
const MAX_PAGE = 20000; // تصفّح بلا نهاية: كل الأقسام × صفحات كثيرة
// علي إكسبريس بيعطي لحد ~40 صفحة لكل ترتيب، فبنلف على 4 ترتيبات = 160 صفحة لكل بحث
// أول ترتيب = حسب الصلة بالبحث (زي علي إكسبريس)، بعدين الأكثر مبيعاً، الأحسن تقييم، الأرخص، الأغلى
const SORTS = ['', 'orders,desc', 'comments,desc', 'min_price,asc', 'min_price,desc'];
const CAP = 40;
const BROWSE_SORTS = ['orders,desc', 'comments,desc', ''];
const MAX_DEPTH = CAP * SORTS.length;
// كلمات بنزيدها على البحث عشان نوصل لمنتجات أكثر من نفس النوع
const MODIFIERS = ['set', 'kit', 'professional', 'mini', 'portable', 'new', 'accessories', 'for home', 'for car', 'for kids',
  'for women', 'for men', 'gift', 'cheap', 'premium', 'wireless', 'electric', 'large', 'small', 'multifunction',
  'original', 'outdoor', 'travel', 'smart', 'luxury', 'cute', 'vintage', 'waterproof', 'metal', 'plastic'];
const MAX_SEARCH = MAX_DEPTH * (MODIFIERS.length + 1); // ~4960 صفحة ≈ 99,000 منتج لكل بحث
const slot = (n) => ({ sortBy: SORTS[Math.floor((n - 1) / CAP) % SORTS.length], inner: ((n - 1) % CAP) + 1 });
const CACHE_SECONDS = 3600;

// حد بسيط لعدد الطلبات من نفس الجهاز (أفضل جهد داخل نفس النسخة من الخدمة)
const hits = new Map();
const RATE_LIMIT = 300; // طلب بالدقيقة (التمرير السريع بيعمل طلبات كثيرة)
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

// البحث بالمعنى بكتالوج لومي (Vectorize + bge-m3): بيفهم أي لغة، وبدون إكسسوارات بدل الشي نفسه
async function semanticHits(env, q, words, lang, allowed, k = 24) {
  if (!env.VEC || !env.AI || !q) return [];
  try {
    // Arabizi ('fustan'): search by its translation, the meaning model doesn't know Arabic in Latin letters
    const er = await within(env.AI.run('@cf/baai/bge-m3', { text: [isArabizi(q) ? words : q] }), 600, null);
    const v = er?.data?.[0];
    if (!Array.isArray(v)) return [];
    const res = await within(env.VEC.query(v, { topK: k }), 500, null);
    const cat = await shopCatalog({ ...env, SITE_URL: env.SITE_URL || `${allowed}/magic-moment/` });
    const near = (res?.matches || []).filter((m) => m.score >= 0.55).map((m) => cat.get(String(m.id))).filter((p) => p && isFamilySafeProduct(p));
    const main = near.filter((p) => !isAccessoryFor(p.names?.en || '', words) && !isAccessoryFor(p.names?.[lang] || '', q));
    return main.length >= Math.min(3, Math.ceil(near.length / 3)) ? main : near;
  } catch { return []; }
}

// أقصى عدد طلبات ذكاء باليوم (لكل منطقة) — بيحمي الفاتورة من أي مفاجأة
const AI_DAILY_CAP = 4000;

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
  // موظف الطلبيات: كل نص ساعة بيفتح الطلبيات المدفوعة بعلي إكسبريس وبيجيب أرقام التتبع
  async scheduled(event, env, ctx) {
    if (env.ORDERS) ctx.waitUntil(runOrderDesk(env));
  },

  async fetch(request, env, ctx) {
    const allowed = env.ALLOWED_ORIGIN || '';
    const origin = request.headers.get('Origin') || '';
    // المكتب على عنوان منفصل (lumi-office...): مسموح كمان، بس لصفحات المكتب (/admin)
    const officeOrigin = env.OFFICE_ORIGIN || '';
    const fromOffice = Boolean(officeOrigin) && origin === officeOrigin;
    const corsOrigin = fromOffice ? officeOrigin : allowed;

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: { 'Access-Control-Allow-Origin': corsOrigin, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400' } });
    }
    // طلبات من مواقع غريبة بالمتصفح بنرفضها
    if (origin && origin !== allowed && !fromOffice) return json({ error: 'origin' }, 403, corsOrigin);

    // حد مصاريف الذكاء اليومي (بعد الاشتراك المدفوع): فوق الحد، الذكاء بيرتاح لحد بكرا والتطبيق بيكمّل بالقاموس
    if (env.AI && !env.AI.__guarded) {
      const real = env.AI;
      env = { ...env, AI: { __guarded: true, run: async (...a) => { if (await bump(`aibudget:${dayKey()}`, 26 * 3600) > AI_DAILY_CAP) throw new Error('4006 daily budget reached'); return real.run(...a); } } };
    }
    const url = new URL(request.url);
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    if (rateLimited(ip)) return json({ error: 'slow down' }, 429, corsOrigin, { 'Retry-After': '60' });

    // تصريح علي إكسبريس من جديد (كبسة من المكتب): بيحوّل لصفحة الموافقة عند علي إكسبريس،
    // وبعد الموافقة علي إكسبريس بيرجّع على صفحة لومي مع الكود (state=lumi-ae)
    if (url.pathname === '/ae/authorize' && request.method === 'GET') {
      if (!env.ALIEXPRESS_APP_KEY) return json({ error: 'not configured' }, 503, corsOrigin);
      const site = (env.SITE_URL || `${allowed}/magic-moment/`).replace(/\/?$/, '/');
      const to = `https://api-sg.aliexpress.com/oauth/authorize?${new URLSearchParams({ response_type: 'code', force_auth: 'true', redirect_uri: site, client_id: env.ALIEXPRESS_APP_KEY, state: 'lumi-ae' })}`;
      return new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': 'no-store' } });
    }

    // دفتر موظف البحث: التطبيق بيبعت (بدون معلومات شخصية) شو انبحث، كم نتيجة طلعت، وعلى شو انكبس
    if (url.pathname === '/s/log' && request.method === 'POST') {
      if (Number(request.headers.get('Content-Length') || 0) > 2000) return json({ error: 'too big' }, 413, corsOrigin);
      if (await bump(`slogip:${ip.slice(0, 64)}:${hourKey()}`, 3700) <= 120) {
        try {
          const ev = JSON.parse(await request.text());
          if (ev && typeof ev.q === 'string' && (ev.t === 's' || ev.t === 'c')) { note(ev); scheduleFlush(env, ctx); }
        } catch { /* تجاهل */ }
      }
      return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': corsOrigin } });
    }

    // موظفة خدمة الزباين (سما): شات جوّا التطبيق
    if (url.pathname === '/support-chat' && request.method === 'POST') {
      if (Number(request.headers.get('Content-Length') || 0) > 8000) return json({ error: 'too big' }, 413, corsOrigin);
      if (await bump(`chat:${ip.slice(0, 64)}:${dayKey()}`, 26 * 3600) > 80) return json({ error: 'limit' }, 429, corsOrigin);
      try {
        const body = await request.json();
        const messages = Array.isArray(body?.messages) ? body.messages.slice(-10) : [];
        const clang = Object.prototype.hasOwnProperty.call(LANGUAGES, body?.lang) ? body.lang : 'ar';
        // حالة طلبية: بس إذا الزبون كتب رقم الطلبية والإيميل تبعها مع بعض (زي صفحة "طلبياتي")
        let extra = '';
        const userText = messages.filter((m) => m?.role !== 'assistant').map((m) => String(m?.content || '')).join(' ').slice(-2000);
        const num = (userText.match(/\bLM-[A-Z0-9-]{4,30}\b/i) || [])[0];
        const mail = (userText.match(/[^\s@]+@[^\s@]+\.[a-z]{2,}/i) || [])[0];
        if (num && mail && env.ORDERS) {
          const o = JSON.parse(await env.ORDERS.get(`order:${num.toUpperCase()}`) || 'null');
          if (o && o.customer?.email?.toLowerCase() === mail.toLowerCase()) extra = `Verified order ${o.number}: status=${o.status}, paid=${o.paidAt || '-'}, tracking=${o.tracking || o.cjOrder?.tracking || 'not yet'}.`;
          else extra = 'The shopper gave an order number and email that do not match any order; ask them to check both.';
        }
        const out = await supportReply(env, messages, clang, extra);
        return out ? json(out, 200, corsOrigin, { 'Cache-Control': 'no-store' }) : json({ error: 'unavailable' }, 503, corsOrigin, { 'Cache-Control': 'no-store' });
      } catch { return json({ error: 'unavailable' }, 502, corsOrigin); }
    }

    // البحث بالصوت: الزبون بيحكي بأي لغة ← نص (Whisper بيعرف اللغة لحالو) ← نفس البحث
    if (url.pathname === '/voice-search' && request.method === 'POST') {
      const len = Number(request.headers.get('Content-Length') || 0);
      if (len > 900_000) return json({ error: 'too big' }, 413, corsOrigin);
      if (await bump(`voice:${ip.slice(0, 64)}:${dayKey()}`, 26 * 3600) > 60) return json({ error: 'limit' }, 429, corsOrigin);
      if (!env.AI) return json({ error: 'unavailable' }, 503, corsOrigin);
      try {
        const buf = new Uint8Array(await request.arrayBuffer());
        // لازم يكون ملف صوت WAV حقيقي (RIFF....WAVE)
        if (buf.length < 1000 || buf.length > 900_000 || String.fromCharCode(...buf.subarray(0, 4)) !== 'RIFF' || String.fromCharCode(...buf.subarray(8, 12)) !== 'WAVE') return json({ error: 'audio' }, 400, corsOrigin);
        const hint = ['ar', 'he', 'en', 'es', 'pt', 'fr', 'ru', 'tr', 'de'].includes(url.searchParams.get('lang')) ? url.searchParams.get('lang') : '';
        const text = await transcribe(env, buf, hint);
        const clean = String(text || '').replace(/[<>"'`;{}[\]\\]/g, ' ').replace(/[.!?،؟]+$/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
        return json(clean ? { text: clean } : { error: 'unclear' }, clean ? 200 : 422, corsOrigin, { 'Cache-Control': 'no-store' });
      } catch {
        return json({ error: 'unavailable' }, 502, corsOrigin);
      }
    }

    // المتجر: الطلبيات والدفع
    if (['/spin', '/checkout', '/capture', '/order-status', '/checkin', '/checkin/claim', '/ref/me', '/ref/welcome', '/points/redeem', '/contact', '/review', '/reviews'].includes(url.pathname) || url.pathname.startsWith('/admin/')) {
      if (request.method === 'POST' && Number(request.headers.get('Content-Length') || 0) > 20_000) return json({ error: 'too big' }, 413, corsOrigin);
      try {
        return await handleShop(request, { ...env, SITE_URL: env.SITE_URL || `${allowed}/magic-moment/` }, url.pathname, (body, status = 200) => json(body, status, corsOrigin, { 'Cache-Control': 'no-store' }));
      } catch {
        return json({ error: 'unavailable' }, 502, corsOrigin, { 'Cache-Control': 'no-store' });
      }
    }

    // البحث بالصورة: الزبون بيبعت صورة صغيرة، وبنرجّعله كلمات بحث
    if (url.pathname === '/image-search' && request.method === 'POST') {
      const len = Number(request.headers.get('Content-Length') || 0);
      if (len > 700_000) return json({ error: 'too big' }, 413, corsOrigin);
      // حد يومي لكل اتصال (بالكاش، مش بالـ KV)
      if (await bump(`img:${ip.slice(0, 64)}:${dayKey()}`, 26 * 3600) > 40) return json({ error: 'limit' }, 429, corsOrigin);
      try {
        const buf = new Uint8Array(await request.arrayBuffer());
        // لازم تكون صورة JPEG/PNG/WebP حقيقية
        const isImg = (buf[0] === 0xff && buf[1] === 0xd8) || (buf[0] === 0x89 && buf[1] === 0x50) || (buf[8] === 0x57 && buf[9] === 0x45);
        if (!isImg || buf.length > 700_000) return json({ error: 'image' }, 400, corsOrigin);
        const query = await describeImage(env, buf);
        return json(query ? { query } : { error: 'unclear', ...(url.searchParams.get('why') === '1' ? { ai: lastAiError } : {}) }, query ? 200 : 422, corsOrigin, { 'Cache-Control': 'no-store' });
      } catch {
        return json({ error: 'unavailable' }, 502, corsOrigin);
      }
    }

    if (request.method !== 'GET') return json({ error: 'method' }, 405, corsOrigin);
    // واجهة المتجر (عام): البث المباشر إذا شغّال
    if (url.pathname === '/storefront') {
      const sf = env.ORDERS ? (await env.ORDERS.get('storefront', { type: 'json', cacheTtl: 60 }).catch(() => null)) || {} : {};
      return json({ live: sf.live?.on ? sf.live : null }, 200, corsOrigin, { 'Cache-Control': 'public, max-age=60' });
    }
    // نتايج فورية ذكية (أقل من ثانية) من كتالوج لومي، بتبيّن للزبون وعلي إكسبريس لسّا عم يحمّل
    if (url.pathname === '/instant') {
      const q = (url.searchParams.get('q') || '').replace(/[<>`{}]/g, ' ').trim().slice(0, 80);
      const ilang = Object.prototype.hasOwnProperty.call(LANGUAGES, url.searchParams.get('lang')) ? url.searchParams.get('lang') : 'en';
      if (q.length < 2) return json({ products: [] }, 200, corsOrigin);
      if (await bump(`inst:${ip.slice(0, 64)}:${hourKey()}`, 3700) > 400) return json({ products: [] }, 200, corsOrigin);
      await within(loadLearned(env), 150, null);
      const words = quickEnglish(q).words || q;
      const list = (await semanticHits(env, q, words, ilang, allowed, 20)).slice(0, 12);
      return json({ products: list }, 200, corsOrigin, { 'Cache-Control': 'public, max-age=3600' });
    }
    // تحدّي "خلّي الذكاء يختار"
    if (url.pathname === '/ai-pick') {
      const text = (url.searchParams.get('text') || '').replace(/[<>`{}]/g, ' ').trim().slice(0, 300);
      const plang = Object.prototype.hasOwnProperty.call(LANGUAGES, url.searchParams.get('lang')) ? url.searchParams.get('lang') : 'ar';
      if (text.length < 4) return json({ error: 'text' }, 400, corsOrigin);
      if (await bump(`pick:${ip.slice(0, 64)}:${dayKey()}`, 26 * 3600) > 40) return json({ error: 'limit' }, 429, corsOrigin);
      const out = await aiPick(env, text, plang);
      const safe = out && isFamilySafe(out.title) ? { ...out, items: out.items.filter((i) => isFamilySafe(i.query) && isFamilySafe(i.label)) } : null;
      return safe?.items?.length >= 3
        ? json(safe, 200, corsOrigin, { 'Cache-Control': 'public, max-age=3600' })
        : json({ error: 'unavailable', ...(url.searchParams.get('why') === '1' ? { ai: lastAiError } : {}) }, 503, corsOrigin, { 'Cache-Control': 'no-store' });
    }
    // مساعد الهدايا الذكي
    if (url.pathname === '/gift-ideas') {
      const text = (url.searchParams.get('text') || '').replace(/[<>`{}]/g, ' ').trim().slice(0, 300);
      const glang = Object.prototype.hasOwnProperty.call(LANGUAGES, url.searchParams.get('lang')) ? url.searchParams.get('lang') : 'ar';
      if (text.length < 3) return json({ error: 'text' }, 400, corsOrigin);
      // إذا الذكاء مش متوفر: أفكار هدايا عامة ومحبوبة، عشان الزبون ما يطلع بإيد فاضية
      const FALLBACK = [
        ['gift box set', 'طقم هدية', 'מארז מתנה', 'Gift set'], ['smart watch', 'ساعة ذكية', 'שעון חכם', 'Smart watch'],
        ['wireless earbuds', 'سماعات لاسلكية', 'אוזניות אלחוטיות', 'Wireless earbuds'], ['LED night light', 'ضوء ليلي', 'מנורת לילה', 'Night light'],
        ['leather wallet', 'محفظة', 'ארנק', 'Wallet'], ['perfume set', 'عطور', 'בשמים', 'Perfume'],
        ['phone accessories', 'إكسسوارات تلفون', 'אביזרים לטלפון', 'Phone accessories'], ['home decor', 'ديكور للبيت', 'עיצוב לבית', 'Home decor']
      ];
      const col = glang === 'ar' ? 1 : glang === 'he' ? 2 : 3;
      const ideas = (await giftIdeas(env, text, glang)) || FALLBACK.map((f) => ({ label: f[col], query: f[0], generic: true }));
      return ideas
        ? json({ ideas: ideas.filter((i) => isFamilySafe(i.query) && isFamilySafe(i.label)) }, 200, corsOrigin, { 'Cache-Control': 'public, max-age=3600' })
        : json({ error: 'unavailable', ...(url.searchParams.get('why') === '1' ? { ai: lastAiError } : {}) }, 503, corsOrigin, { 'Cache-Control': 'no-store' });
    }

    // صور المنتج + خياراته (لون/مقاس) بسعر البيع — البحث بيجيب صورة وحدة بس
    if (url.pathname === '/images' || url.pathname === '/quote') {
      const id = url.searchParams.get('id') || '';
      const to = /^[A-Z]{2}$/.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : SHIP_TO_COUNTRY;
      if (!/^\d{6,20}$/.test(id) && !isCJ(id)) return json({ error: 'id' }, 400, corsOrigin);
      try {
        const p = isCJ(id) ? await cjProduct(env, id, to) : await lookupProduct(env, id, to);
        const skus = p.skus.filter((s) => s.currency === 'ILS').map((s) => ({ id: s.id, price: sellPriceOf(s.price), cost: s.price, stock: s.stock, props: s.props.map(({ name, value, image }) => ({ name, value, image: /^https:\/\/[\w.-]+\.(alicdn|aliexpress-media|cjdropshipping|cjdropshipping\.cn|cloudfront)\.[a-z.]+\//.test(image) ? image : '' })), image: s.image }));
        return json({ name: p.name || '', detailImages: (p.detailImages || []).slice(0, 16), images: p.images, videos: (p.videos || []).filter((v) => /^https:\/\/video\.aliexpress-media\.com\//.test(v.src)), skus, specs: p.specs || [], about: p.about || '', rating: p.rating || 0, reviews: p.reviews || 0, deliveryDays: p.deliveryDays || 0, ...(p.noShipping ? { noShipping: true } : {}) }, 200, corsOrigin, { 'Cache-Control': 'public, max-age=900' });
      } catch {
        return json({ images: [], skus: [], specs: [] }, 200, corsOrigin, { 'Cache-Control': 'no-store' });
      }
    }
    if (url.pathname !== '/products') return json({ error: 'not found' }, 404, corsOrigin);

    // فحص المدخلات
    const q = (url.searchParams.get('q') || '').trim().replace(/[<>"'`;{}]/g, '').slice(0, 80);
    const catParam = url.searchParams.get('cat') || 'all';
    const cat = CATEGORIES.find((c) => c.id === catParam) ? catParam : 'all';
    const page = Math.min(Math.max(MAX_PAGE, MAX_SEARCH), Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1));
    const lang = Object.prototype.hasOwnProperty.call(LANGUAGES, url.searchParams.get('lang')) ? url.searchParams.get('lang') : 'ar';
    // بلد الزبون (حرفين بس)، عشان الأسعار والشحن يطلعوا لبلده
    const to = /^[A-Z]{2}$/.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : SHIP_TO_COUNTRY;

    // كاش: نفس الطلب ما بيروح على AliExpress أكثر من مرة بالساعة
    const cacheKey = new Request(`https://cache.local/v5/products?w=${url.searchParams.get("why") || ""}&q=${encodeURIComponent(q)}&cat=${cat}&page=${page}&lang=${lang}&to=${to}&s=${encodeURIComponent(url.searchParams.get("sort") || "")}`);
    const cache = caches.default;
    const cached = await cache.match(cacheKey);
    if (cached) {
      const body = await cached.text();
      return new Response(body, { headers: { ...Object.fromEntries(cached.headers), 'Access-Control-Allow-Origin': corsOrigin } });
    }

    try {
      let items = [];
      let pageOut = page;
      let rawCount = -1;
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
      const sortParam = url.searchParams.get('sort') || '';
      const search = (keywords, pageNo, sortBy) => (dropship
        ? callApi(env, DS_SEARCH, dsSearchParams({ keywords, language: LANGUAGES[lang], currency: CURRENCY, shipTo: to, page: pageNo, pageSize: PAGE_SIZE, sortBy }))
        : null);
      // الزبون بيكتب بالعربي أو العبري، وعلي إكسبريس بيدوّر بالإنجليزي
      // الذكاء بيفهم طلب الزبون وبيحوّله لكلمات بحث دقيقة (واحتياط: ترجمة عادية)
      // سرعة: إذا القاموس فاهم كل الكلمات، بنبحث فوراً بدون ما نستنّى الذكاء (هو بيكمّل بالخلفية وبينحفظ للمرة الجاية).
      // إذا في كلمة مش معروفة، بنعطي الذكاء لحد 1.3 ثانية
      if (q) await within(loadLearned(env), 150, null);
      const quick = q ? quickEnglish(q) : { words: '', complete: true };
      // كلمة وحدة أو كلمتين القاموس بيعرفهم بالزبط ("מחשב" = laptop computer): القاموس هو الحكم (الذكاء ممكن يعمّم لـ "computer" ويجيب إكسسوارات)
      const dictRules = quick.complete && q.trim().split(/\s+/).length <= 2;
      const smartTask = q && !dictRules ? understandQuery(env, q).catch(() => null) : null;
      const smartWords = smartTask ? await within(smartTask, quick.complete ? 250 : 1300, null) : null;
      if (smartTask && !smartWords) ctx.waitUntil(smartTask); // بيخلص وبينحفظ بالذاكرة الدائمة — البحث الجاي بيكون ذكي وفوري
      const rawWords = q ? (smartWords || (quick.complete ? quick.words : await within(toEnglish(env, q), 800, quick.words || q))) : '';
      // كميات ومواصفات تعبئة ("1pcs-5pcs", "10 pcs", "set of 3") بتخرب البحث — بنشيلها
      let words = rawWords.replace(/\b\d+\s*(pcs|pc)?\s*-\s*\d+\s*(pcs|pc)\b/gi, ' ').replace(/\b\d+\s*(pcs|pc|pieces?|packs?|sets?)\b/gi, ' ').replace(/\b(set|pack) of \d+\b/gi, ' ').replace(/\s+/g, ' ').trim() || rawWords;
      const semP = q && page === 1 && !sortParam ? semanticHits(env, q, words, lang, allowed) : null;
      // بدون الذكاء (خلص الحد اليومي) الترجمة أضعف: بنخزّن النتيجة 5 دقايق بس، عشان أول ما يرجع الذكاء تتحسّن
      // CJ بيشتغل بالتوازي مع علي إكسبريس (مش وراه) — أسرع، ومحدود بـ3.5 ثواني
      const cjP = q && dropship && hasCJ(env) && page <= 300
        ? Promise.race([cjSearch(env, words, page, lang), new Promise((r) => setTimeout(() => r([]), 3500))]).catch(() => [])
        : null;
      if (q && dropship) {
        // إذا ترتيب خلص قبل الـ 40 صفحة، بنقفز للترتيب اللي بعده
        // وبعد ما يخلص البحث نفسه، بنكمّل بأنواع قريبة منه (مثلاً: tools set، tools kit...)
        // الزبون اختار ترتيب (الأرخص مثلاً)؟ بنلتزم فيه
        const fixed = SORTS.includes(sortParam) && sortParam ? sortParam : null;
        const block = fixed ? CAP : MAX_DEPTH;
        const last = fixed ? CAP * (MODIFIERS.length + 1) : MAX_SEARCH;
        let n = page;
        for (let tries = 0; n <= last && tries < 6; tries++) {
          const v = Math.floor((n - 1) / block);
          const { sortBy, inner } = fixed ? { sortBy: fixed, inner: ((n - 1) % CAP) + 1 } : slot(((n - 1) % MAX_DEPTH) + 1);
          items = await search(v ? `${words} ${MODIFIERS[v - 1]}` : words, inner, sortBy);
          if (items.length) break;
          n = (Math.floor((n - 1) / CAP) + 1) * CAP + 1;
        }
        // ولا نتيجة؟ يمكن الكلمة مش إنجليزي (عربيزي جديد، لهجة، غلطة إملاء): بنخلّي الذكاء يفهمها ونجرّب كمان مرة
        if (!items.length && page === 1 && !smartWords) {
          const fixed2 = await within(understandQuery(env, q, { force: true }).catch(() => null), 1500, null);
          if (fixed2 && fixed2.toLowerCase() !== words.toLowerCase()) { items = await search(fixed2, 1, fixed || slot(1).sortBy).catch(() => []); if (items.length) words = fixed2; }
        }
        pageOut = n;
        rawCount = items.length;
        // الذكاء بيشيل المنتجات اللي مش من نوع طلب الزبون
        const titleOf = (it) => it.product_title || '';
        const rq = isArabizi(q) ? words : q; // عربيزي: بنرتّب حسب الترجمة (العناوين مش مكتوبة عربيزي)
        items = await within(keepRelevant(env, rq, items, titleOf, words).catch(() => items), 500, lexicalRank(rq, words, items, titleOf));
      } else if (q) {
        items = await callApi(env, 'aliexpress.affiliate.product.query', { ...common, keywords: words });
      } else {
        // تصفح بدون بحث: بنلف على كلمات الأقسام عشان تطلع منتجات منوعة بلا نهاية
        const pool = cat === 'all' ? CATEGORIES.flatMap((c) => c.keywords.map((k) => [c.id, k])) : CATEGORIES.find((c) => c.id === cat).keywords.map((k) => [cat, k]);
        // كل لفّة على كل الكلمات بتنزل صفحة أعمق، فالمنتجات ما بتتكرر وما بتخلص
        const [c, kw] = pool[(page - 1) % pool.length];
        // أول 3 صفحات من كل كلمة موجودة أصلاً بالواجهة، فبنبلّش من الرابعة عشان ما يتكرر إشي
        // التصفح بيبلّش بالأكثر مبيعاً، بعدين الأعلى تقييماً (زي الصفحة الرئيسية بعلي إكسبريس)
        const depth = Math.floor((page - 1) / pool.length) + 4;
        const sortBy = BROWSE_SORTS[Math.floor((depth - 1) / CAP) % BROWSE_SORTS.length];
        const inner = ((depth - 1) % CAP) + 1;
        category = c;
        items = dropship
          ? await search(kw, inner, sortBy)
          : await callApi(env, 'aliexpress.affiliate.hotproduct.query', { ...common, keywords: kw });
      }
      let products = items.map((it) => mapProduct(it, category, lang)).filter((p) => p.link && p.images.length && isFamilySafeProduct(p));
      // البحث بالمعنى: أول صفحة بتبلّش بمنتجات من كتالوج لومي اللي معناها قريب من طلب الزبون (بأي لغة) — بلّش بالتوازي مع علي إكسبريس
      if (semP) {
        const best = await semP;
        const seen = new Set(products.map((p) => String(p.id)));
        const add = best.filter((p) => !seen.has(String(p.id))).slice(0, 8);
        if (add.length) products = [...add, ...products];
      }
      // تصفح أو ترتيب "الأكثر مبيعاً": المنتجات الضعيفة (مبيعات قليلة) بتنزل لتحت أو بتنشال
      if (!q || sortParam === 'orders,desc') {
        const strong = products.filter((p) => p.sales >= 30);
        if (strong.length >= 8) products = [...strong].sort((a, b) => b.sales - a.sales);
      }
      // مصدر ثاني: منتجات CJdropshipping بتنخلط مع نتايج البحث (كل 3 من علي إكسبريس، 1 من CJ)
      if (cjP) {
        try {
          let cj = (await cjP).filter(isFamilySafeProduct);
          const cq = isArabizi(q) ? words : q;
          cj = await within(keepRelevant(env, cq, cj, (p) => p.names.en, words).catch(() => cj), 700, lexicalRank(cq, words, cj, (p) => p.names.en));
          const mixed = [];
          let k = 0;
          products.forEach((p, i) => { mixed.push(p); if (i % 3 === 2 && k < cj.length) mixed.push(cj[k++]); });
          while (k < Math.min(cj.length, 6)) mixed.push(cj[k++]);
          products = mixed;
        } catch { /* CJ مش متوفر هلأ — بنكمّل بعلي إكسبريس */ }
      }
      const body = { products, page: pageOut, hasMore: q ? pageOut < MAX_SEARCH && (rawCount >= 0 ? rawCount : items.length) > 0 : page < MAX_PAGE, ...(q ? { understood: words } : {}), ...(q && url.searchParams.get('why') === '1' ? { ai: lastAiError || 'ok' } : {}) };
      const response = json(body, 200, corsOrigin, { 'Cache-Control': `public, max-age=${q && !smartWords && /[\u0590-\u05FF\u0600-\u06FF]/.test(q) ? 300 : CACHE_SECONDS}` });
      ctx.waitUntil(cache.put(cacheKey, response.clone()));
      return response;
    } catch {
      // ما بنرجّع تفاصيل الخطأ عشان ما نكشف اشي عن السيرفر
      return json({ error: 'unavailable' }, 502, corsOrigin);
    }
  }
};
