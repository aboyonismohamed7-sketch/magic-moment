// =====================================================================
// موظف الطلبيات: بيحكي مع علي إكسبريس (دروبشيبينغ)
// - بيجيب سعر وألوان/مقاسات أي منتج (عشان أي منتج من البحث ينباع)
// - بعد ما الزبون يدفع: بيفتح الطلبية بعلي إكسبريس على عنوان الزبون
// - بيتابع الطلبية وبيجيب رقم التتبع لحاله
// الدفع لعلي إكسبريس بيضل كبسة وحدة من صاحب المتجر (قانون علي إكسبريس)
// =====================================================================
const API_URL = 'https://api-sg.aliexpress.com/sync';

async function sign(params, secret) {
  const base = Object.keys(params).sort().map((k) => `${k}${params[k]}`).join('');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(base));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

export async function aeApi(env, method, biz) {
  const params = {
    app_key: env.ALIEXPRESS_APP_KEY,
    method,
    sign_method: 'sha256',
    timestamp: Date.now().toString(),
    format: 'json',
    v: '2.0',
    ...Object.fromEntries(Object.entries(biz).filter(([, v]) => v !== undefined && v !== ''))
  };
  if (env.ALIEXPRESS_ACCESS_TOKEN && env.ALIEXPRESS_ACCESS_TOKEN !== 'none') { params.session = env.ALIEXPRESS_ACCESS_TOKEN; params.access_token = env.ALIEXPRESS_ACCESS_TOKEN; }
  params.sign = await sign(params, env.ALIEXPRESS_APP_SECRET);
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
    body: new URLSearchParams(params).toString()
  });
  return res.json();
}

const unwrap = (data, method) => {
  const body = data?.[`${method.replace(/\./g, '_')}_response`] ?? data;
  return body?.result ?? body;
};
const list = (v, key) => (Array.isArray(v) ? v : Array.isArray(v?.[key]) ? v[key] : v?.[key] ? [v[key]] : []);
const https = (u) => String(u || '').trim().replace(/^\/\//, 'https://').replace(/^http:\/\//, 'https://');
const txt = (v, max = 80) => String(v ?? '').replace(/[\u0000-\u001F<>`]/g, ' ').trim().slice(0, max);

// تفاصيل منتج: الصور + الخيارات (لون/مقاس) + سعر كل خيار بالشيكل
export async function lookupProduct(env, id, to = 'IL') {
  const cacheKey = new Request(`https://cache.local/product5?id=${id}&to=${to}`);
  const hit = await caches.default.match(cacheKey);
  if (hit) return hit.json();
  const method = 'aliexpress.ds.product.get';
  const r = unwrap(await aeApi(env, method, { product_id: id, ship_to_country: to, target_currency: 'ILS', target_language: 'EN' }), method);
  const base = r?.ae_item_base_info_dto || {};
  const images = String(r?.ae_multimedia_info_dto?.image_urls || '').split(';').map(https)
    .filter((u) => /^https:\/\/[\w.-]+\.(alicdn|aliexpress-media)\.com\//.test(u)).slice(0, 10);
  const skus = list(r?.ae_item_sku_info_dtos, 'ae_item_sku_info_d_t_o').map((s) => {
    const props = list(s.ae_sku_property_dtos, 'ae_sku_property_d_t_o').map((p) => ({
      name: txt(p.sku_property_name, 30),
      value: txt(p.property_value_definition_name || p.sku_property_value, 40),
      image: https(p.sku_image)
    }));
    return {
      id: txt(s.sku_id || s.id, 30).replace(/\D/g, ''),
      attr: txt(s.sku_attr, 200),
      price: Number(s.offer_sale_price || s.sku_price || 0),
      currency: txt(s.currency_code, 3) || 'ILS',
      stock: Number(s.sku_available_stock ?? s.ipm_sku_stock ?? 99),
      props: props.filter((p) => p.name && p.value),
      image: props.find((p) => /^https:/.test(p.image))?.image || ''
    };
  }).filter((s) => s.price > 0);
  // مواصفات + تقييم + وقت توصيل (لصفحة المنتج)
  const specs = list(r?.ae_item_properties, 'ae_item_property')
    .map((a) => ({ name: txt(a.attr_name, 40), value: txt(a.attr_value, 80) }))
    .filter((a) => a.name && a.value && !/brand|model number|origin|certification|cn$/i.test(a.name)).slice(0, 16);
  // صور الوصف اللي حاطها البيّاع (زي علي إكسبريس: "Application Scenarios"...) — بس صور علي إكسبريس
  const detailImages = [...String(base.detail || r?.ae_item_base_info_dto?.mobile_detail || '').matchAll(/<img[^>]+src=["']([^"']+)["']/gi)]
    .map((m) => https(m[1])).filter((u) => /^https:\/\/[\w.-]+\.(alicdn|aliexpress-media)\.com\/[^\s"'<>]+\.(jpe?g|png|webp)/i.test(u))
    .filter((u, i, a) => a.indexOf(u) === i).slice(0, 16);
  const about = txt(String(base.detail || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' '), 600);
  // فيديو المنتج الحقيقي من علي إكسبريس (لو البيّاع حاطط فيديو)
  const videos = list(r?.ae_multimedia_info_dto?.ae_video_dtos, 'ae_video_d_t_o')
    .filter((v) => /^\d{5,20}$/.test(String(v.media_id || '')) && /^\d{3,20}$/.test(String(v.ali_member_id || '')))
    .map((v) => ({ src: `https://video.aliexpress-media.com/play/u/ae_sg_item/${v.ali_member_id}/p/1/e/6/t/10301/${v.media_id}.mp4`, poster: https(v.poster_url) }))
    .slice(0, 2);
  const out = {
    id: String(id), name: txt(base.subject, 200), images, skus, specs, about, videos, detailImages,
    rating: Number(base.avg_evaluation_rating) || 0,
    reviews: Number(base.evaluation_count) || 0,
    deliveryDays: Number(r?.logistics_info_dto?.delivery_time) || 0
  };
  if (skus.length) await caches.default.put(cacheKey, new Response(JSON.stringify(out), { headers: { 'Cache-Control': 'public, max-age=900' } }));
  return out;
}

// أرخص طريقة شحن (المجاني أولاً)
async function cheapestShipping(env, productId, skuId, qty, to) {
  try {
    const method = 'aliexpress.ds.freight.query';
    const r = unwrap(await aeApi(env, method, {
      queryDeliveryReq: JSON.stringify({ quantity: qty, shipToCountry: to, productId, selectedSkuId: skuId, language: 'en_US', currency: 'USD', locale: 'en_US' })
    }), method);
    const opts = list(r?.delivery_options, 'delivery_option_d_t_o');
    opts.sort((a, b) => (a.free_shipping ? 0 : 1) - (b.free_shipping ? 0 : 1) || Number(a.shipping_fee_cent || 0) - Number(b.shipping_fee_cent || 0));
    return opts[0]?.code || '';
  } catch { return ''; }
}

// فتح الطلبية بعلي إكسبريس على عنوان الزبون (بتستنى الدفع منك)
export async function placeSupplierOrder(env, order) {
  const c = order.customer;
  const digits = String(c.phone || '').replace(/[^\d+]/g, '');
  const local = digits.replace(/^\+?972/, '').replace(/^0/, '');
  const items = [];
  for (const i of order.items) {
    const logistics = await cheapestShipping(env, i.id, i.sku, i.qty, c.country);
    items.push({
      product_id: Number(i.id), product_count: i.qty, sku_attr: i.skuAttr || '',
      ...(logistics ? { logistics_service_name: logistics } : {}),
      order_memo: `Lumi ${order.number}. No invoice/price in the package please.`
    });
  }
  const method = 'aliexpress.ds.order.create';
  const r = unwrap(await aeApi(env, method, {
    param_place_order_request4_open_api_d_t_o: JSON.stringify({
      out_order_id: order.number,
      logistics_address: {
        full_name: c.name, contact_person: c.name, country: c.country,
        province: c.region || c.city, city: c.city, address: c.address, zip: c.zip || '0000000',
        phone_country: c.country === 'IL' ? '+972' : '', mobile_no: c.country === 'IL' ? local : digits, locale: 'en_US'
      },
      product_items: items
    }),
    ds_extend_request: JSON.stringify({ payment: { pay_currency: 'USD', try_to_pay: 'false' } })
  }), method);
  const ids = list(r?.order_list, 'number').map(String);
  if (!(r?.is_success === true || r?.is_success === 'true') || !ids.length) {
    throw new Error(txt(r?.error_msg || r?.error_code || r?.msg || 'order failed', 160));
  }
  return ids;
}

// حالة الطلبية عند علي إكسبريس + رقم التتبع
export async function supplierOrderStatus(env, aeOrderId) {
  const method = 'aliexpress.trade.ds.order.get';
  const r = unwrap(await aeApi(env, method, { single_order_query: JSON.stringify({ order_id: aeOrderId }) }), method);
  const tracking = list(r?.logistics_info_list, 'ae_order_logistics_info').map((l) => txt(l.logistics_no, 60)).filter(Boolean);
  return { status: txt(r?.order_status, 40), tracking: tracking[0] || '' };
}
