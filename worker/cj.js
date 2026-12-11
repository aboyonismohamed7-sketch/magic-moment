// =====================================================================
// CJdropshipping: مصدر منتجات ثاني (بعد علي إكسبريس)
// - بحث بمنتجاتهم، تفاصيل وخيارات، سعر الشحن لبلد الزبون
// - بعد ما الزبون يدفع: الطلبية بتنفتح عندهم وبتندفع لحالها من رصيدك (payType=2)
// المفتاح CJ_API_KEY سري ومحفوظ بـ Cloudflare بس
// =====================================================================
const BASE = 'https://developers.cjdropshipping.com/api2.0/v1';
const txt = (v, max = 120) => String(v ?? '').replace(/[\u0000-\u001F<>`]/g, ' ').trim().slice(0, max);
const https = (u) => String(u || '').trim().replace(/^\/\//, 'https://').replace(/^http:\/\//, 'https://');
const firstNum = (v) => { const m = String(v ?? '').match(/\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };

export const hasCJ = (env) => typeof env.CJ_API_KEY === 'string' && env.CJ_API_KEY.length > 10 && env.CJ_API_KEY !== 'none';
export const isCJ = (id) => /^cj-[A-Za-z0-9-]{6,40}$/.test(String(id || ''));
const pidOf = (id) => String(id).slice(3);

// إذن الدخول: بنحفظه بالـ KV (CJ بيسمح بطلب وحدة بالثانية، وبيرجّع نفس الإذن لـ 24 ساعة)
async function token(env) {
  const now = Date.now();
  if (env.ORDERS) {
    const saved = JSON.parse(await env.ORDERS.get('cj:token') || 'null');
    if (saved?.accessToken && Date.parse(saved.until) - now > 3600_000) return saved.accessToken;
  }
  const res = await fetch(`${BASE}/authentication/getAccessToken`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ apiKey: env.CJ_API_KEY })
  });
  const d = await res.json();
  const t = d?.data?.accessToken;
  if (!t) throw new Error(txt(d?.message || 'cj auth', 120));
  if (env.ORDERS) await env.ORDERS.put('cj:token', JSON.stringify({ accessToken: t, until: d.data.accessTokenExpiryDate || new Date(now + 86400_000).toISOString() }), { expirationTtl: 60 * 60 * 24 * 10 });
  return t;
}

async function call(env, path, { method = 'GET', body } = {}) {
  const t = await token(env);
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'CJ-Access-Token': t, 'Content-Type': 'application/json', platformToken: '' },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const d = await res.json().catch(() => ({}));
  if (d?.result === false || (d?.code && d.code !== 200)) throw new Error(txt(d?.message || `cj ${d?.code}`, 160));
  return d?.data;
}

// رصيد محفظة CJ: منتجات CJ بتنعرض وبتنباع بس لما يكون في رصيد يكفي (عشان ولا طلبية تعلق بدون دفع)
export const CJ_MIN_BALANCE = 5; // دولار
export async function cjBalance(env, { fresh = false } = {}) {
  const key = new Request('https://cache.local/cj/balance');
  const hit = fresh ? null : await caches.default.match(key);
  if (hit) return JSON.parse(await hit.text());
  const lastKey = new Request('https://cache.local/cj/balance-last');
  let out;
  for (let tryNo = 0; tryNo < 2 && !out?.ok; tryNo++) {
    try {
      const d = await call(env, '/shopping/pay/getBalance');
      out = { ok: true, amount: Number(d?.amount ?? d?.balance ?? 0) || 0 };
    } catch (e) {
      out = { ok: false, amount: 0, error: txt(e.message, 120) };
      // CJ بيسمح بـ10 طلبات بالثانية بس: إذا انضغط، بنستنّى ثانية ونجرّب مرة ثانية
      if (tryNo === 0 && /QPS|Too Many/i.test(e.message || '')) await new Promise((r) => setTimeout(r, 1100)); else break;
    }
  }
  if (out.ok) {
    await caches.default.put(lastKey, new Response(JSON.stringify(out), { headers: { 'Cache-Control': 'public, max-age=86400' } }));
  } else {
    // غلطة مؤقتة ما بتخفي منتجات CJ: بنعتمد على آخر رصيد معروف، وبنجرّب كمان دقيقة
    const last = await caches.default.match(lastKey);
    if (last) out = { ...JSON.parse(await last.text()), stale: true };
  }
  await caches.default.put(key, new Response(JSON.stringify(out), { headers: { 'Cache-Control': `public, max-age=${out.ok && !out.stale ? 900 : 60}` } }));
  return out;
}
export const cjReady = async (env) => hasCJ(env) && (await cjBalance(env)).amount >= CJ_MIN_BALANCE;

// سعر الدولار بالشيكل (بيتحدّث مرتين باليوم، واحتياط 3.75)
export async function usdToIls() {
  const key = new Request('https://cache.local/fx/usd-ils');
  const hit = await caches.default.match(key);
  if (hit) return Number(await hit.text()) || 3.75;
  try {
    const d = await (await fetch('https://open.er-api.com/v6/latest/USD')).json();
    const rate = Number(d?.rates?.ILS);
    if (rate > 2 && rate < 6) {
      await caches.default.put(key, new Response(String(rate), { headers: { 'Cache-Control': 'public, max-age=43200' } }));
      return rate;
    }
  } catch { /* الاحتياط */ }
  return 3.75;
}

// تقدير شحن للقائمة (الشحن الدقيق بينحسب بصفحة المنتج وبالدفع)
const EST_SHIP_USD = 4;

// بحث بمنتجات CJ → نفس شكل منتجات علي إكسبريس عندنا (السعر بالشيكل = تكلفة + شحن تقديري)
export async function cjSearch(env, keyWord, page = 1, lang = 'en') {
  if (!hasCJ(env) || page > 300) return [];
  const data = await call(env, `/product/listV2?${new URLSearchParams({ keyWord, page: String(page), size: '20', orderBy: '0' })}`);
  const rate = await usdToIls();
  const list = (data?.content || []).flatMap((c) => c?.productList || []);
  return list.map((p) => {
    const cost = (firstNum(p.nowPrice || p.discountPrice || p.sellPrice) + EST_SHIP_USD) * rate;
    const name = txt(p.nameEn, 200);
    return {
      id: `cj-${txt(p.id, 40).replace(/[^A-Za-z0-9-]/g, '')}`,
      category: 'accessories',
      names: { ar: name, he: name, en: name, [lang]: name },
      price: Number(cost.toFixed(2)),
      originalPrice: 0,
      currency: 'ILS',
      positiveRate: 0,
      sales: Number(p.listedNum) || 0,
      images: [https(p.bigImage)].filter((u) => u.startsWith('https://')),
      link: `https://cjdropshipping.com/product/-p-${txt(p.id, 40)}.html`,
      videos: [],
      source: 'cj'
    };
  }).filter((p) => p.price > 0 && p.images.length && p.id.length > 6);
}

// سعر الشحن الدقيق لخيار معيّن (أرخص طريقة)
export async function cjFreight(env, vid, qty, to) {
  const data = await call(env, '/logistic/freightCalculate', {
    method: 'POST', body: { startCountryCode: 'CN', endCountryCode: to, products: [{ quantity: qty, vid }] }
  });
  const opts = (Array.isArray(data) ? data : []).map((o) => ({ name: txt(o.logisticName, 60), usd: Number(o.logisticPrice) || 0, days: txt(o.logisticAging, 20) }))
    .filter((o) => o.name && o.usd >= 0).sort((a, b) => a.usd - b.usd);
  return opts[0] || null;
}

// تفاصيل منتج CJ: صور + خيارات بسعر الشيكل (التكلفة شاملة الشحن لبلد الزبون)
export async function cjProduct(env, id, to = 'IL') {
  const key = new Request(`https://cache.local/cj/product?id=${id}&to=${to}`);
  const hit = await caches.default.match(key);
  if (hit) return hit.json();
  const d = await call(env, `/product/query?${new URLSearchParams({ pid: pidOf(id) })}`);
  const rate = await usdToIls();
  let set = d?.productImageSet;
  if (typeof set === 'string') { try { set = JSON.parse(set); } catch { set = set.split(','); } }
  const images = [...new Set([d?.bigImage, ...(Array.isArray(set) ? set : [])].map(https).filter((u) => u.startsWith('https://')))].slice(0, 10);
  const variants = (d?.variants || []).slice(0, 120);
  // الشحن: بنحسبه مرة للخيار الأول (نفس الوزن تقريباً لكل الخيارات) — بالدفع بينحسب للخيار المختار بالزبط
  let ship = null;
  try { if (variants[0]?.vid) ship = await cjFreight(env, variants[0].vid, 1, to); } catch { ship = null; }
  // إذا CJ ما بيشحن هالمنتج لبلد الزبون، ما منبيعه (عشان ما ينباع إشي ما بيوصل)
  if (!ship) return { id, name: txt(d?.productNameEn, 200), images, skus: [], specs: [], about: '', rating: 0, reviews: 0, deliveryDays: 0, logistic: '', noShipping: true };
  const shipUsd = ship.usd;
  const skus = variants.map((v) => {
    const label = txt(v.variantKey || v.variantNameEn, 60);
    return {
      id: txt(v.vid, 60),
      attr: '',
      price: Number(((firstNum(v.variantSellPrice) + shipUsd) * rate).toFixed(2)),
      currency: 'ILS',
      stock: 99,
      props: label ? [{ name: 'Option', value: label, image: https(v.variantImage) }] : [],
      image: https(v.variantImage)
    };
  }).filter((s) => s.id && s.price > 0);
  const about = txt(String(d?.description || '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' '), 600);
  const out = {
    id, name: txt(d?.productNameEn, 200), images, skus, specs: [], about, rating: 0, reviews: 0,
    deliveryDays: firstNum(ship?.days) || 0, logistic: ship?.name || ''
  };
  if (skus.length) await caches.default.put(key, new Response(JSON.stringify(out), { headers: { 'Cache-Control': 'public, max-age=1800' } }));
  return out;
}

// طلبية عند CJ، مدفوعة من رصيدك عندهم (payType=2) — بدون ولا كبسة منك
export async function placeCJOrder(env, order, items) {
  const c = order.customer;
  const first = items[0];
  let logistic = first.logistic;
  if (!logistic) { try { logistic = (await cjFreight(env, first.sku, first.qty, c.country))?.name; } catch { logistic = ''; } }
  if (!logistic) throw new Error('no CJ shipping to this country');
  const data = await call(env, '/shopping/order/createOrderV2', {
    method: 'POST',
    body: {
      orderNumber: `${order.number}-CJ`,
      shippingCountryCode: c.country, shippingCountry: c.country, shippingProvince: c.region || c.city, shippingCity: c.city,
      shippingAddress: c.address, shippingZip: c.zip || '', shippingCustomerName: c.name, shippingPhone: c.phone, email: c.email,
      logisticName: logistic, fromCountryCode: 'CN', payType: 2,
      remark: 'Lumi order. No invoice/price in the package please.',
      products: items.map((i) => ({ vid: i.sku, quantity: i.qty }))
    }
  });
  if (!data?.orderId) throw new Error('CJ order failed');
  return { id: txt(data.orderId, 60), status: txt(data.orderStatus, 30) };
}

export async function cjOrderStatus(env, orderId) {
  const d = await call(env, `/shopping/order/getOrderDetail?${new URLSearchParams({ orderId })}`);
  return { status: txt(d?.orderStatus, 30), tracking: txt(d?.trackNumber, 60) };
}
