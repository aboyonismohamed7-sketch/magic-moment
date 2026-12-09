// عميل AliExpress Open Platform — بيشتغل بوضعين:
//   affiliate (عمولة) أو dropship (البيع من التطبيق) حسب متغير ALIEXPRESS_MODE
// التوقيع: كل الباراميترات مرتبة أبجدياً ومدموجة (مفتاح+قيمة) ثم HMAC-SHA256 بالـ App Secret
import crypto from 'node:crypto';
import { modeOf, DS_SEARCH, dsSearchParams, dsProductsFrom, normalizeDsProduct } from './ds-map.js';

const API_URL = 'https://api-sg.aliexpress.com/sync';

const { ALIEXPRESS_APP_KEY, ALIEXPRESS_APP_SECRET, ALIEXPRESS_TRACKING_ID } = process.env;

export const MODE = modeOf(process.env.ALIEXPRESS_MODE);

// الدروبشيبينغ ما بيحتاج Tracking ID
export const hasAliExpressKeys = () =>
  Boolean(ALIEXPRESS_APP_KEY && ALIEXPRESS_APP_SECRET && (MODE === 'dropship' || ALIEXPRESS_TRACKING_ID));

const sign = (params, secret) => {
  const base = Object.keys(params)
    .sort()
    .map((k) => `${k}${params[k]}`)
    .join('');
  return crypto.createHmac('sha256', secret).update(base, 'utf8').digest('hex').toUpperCase();
};

async function request(method, bizParams) {
  const params = {
    app_key: ALIEXPRESS_APP_KEY,
    method,
    sign_method: 'sha256',
    timestamp: Date.now().toString(),
    format: 'json',
    v: '2.0',
    ...Object.fromEntries(Object.entries(bizParams).filter(([, v]) => v !== undefined && v !== ''))
  };
  // توكن التصريح (للدروبشيبينغ) — بيجي من خطوة ae-auth.js
  const token = process.env.ALIEXPRESS_ACCESS_TOKEN;
  if (token) { params.session = token; params.access_token = token; }
  params.sign = sign(params, ALIEXPRESS_APP_SECRET);

  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
    body: new URLSearchParams(params).toString()
  });
  return res.json();
}

export async function callApi(method, bizParams = {}) {
  const data = await request(method, bizParams);
  if (data.error_response) {
    throw new Error(`${method}: ${data.error_response.code} ${data.error_response.msg}`);
  }
  // اسم مفتاح الرد = اسم الميثود بالنقاط مستبدلة بـ _ + "_response"
  const key = `${method.replace(/\./g, '_')}_response`;
  const result = data[key]?.resp_result;
  if (!result || Number(result.resp_code) !== 200) {
    throw new Error(`${method}: ${result?.resp_code} ${result?.resp_msg || 'empty response'}`);
  }
  return result.result;
}

// صور المنتج كاملة (واجهة الدروبشيبينغ): بترجّع قائمة روابط https
export async function productImages(productId, shipTo) {
  if (MODE !== 'dropship' || !process.env.ALIEXPRESS_ACCESS_TOKEN) return [];
  const data = await request('aliexpress.ds.product.get', { product_id: productId, ship_to_country: shipTo, target_currency: 'USD', target_language: 'EN' });
  const body = data?.aliexpress_ds_product_get_response ?? data;
  const result = body?.result ?? body;
  const raw = String(result?.ae_multimedia_info_dto?.image_urls || '');
  return raw.split(';').map((u) => u.trim().replace(/^\/\//, 'https://').replace(/^http:\/\//, 'https://')).filter((u) => u.startsWith('https://'));
}

// الأكثر مبيعاً لكلمة بحث معيّنة بلغة معيّنة
export async function hotProducts({ keywords, language, currency, shipTo, pageSize = 30, page = 1 }) {
  if (MODE === 'dropship') {
    const data = await request(DS_SEARCH, dsSearchParams({ keywords, language, currency, shipTo, pageSize, page }));
    return dsProductsFrom(data).map((it) => normalizeDsProduct(it, currency)).filter((p) => p.product_id);
  }
  const result = await callApi('aliexpress.affiliate.hotproduct.query', {
    keywords,
    page_no: 1,
    page_size: pageSize,
    sort: 'LAST_VOLUME_DESC',
    target_currency: currency,
    target_language: language,
    ship_to_country: shipTo,
    tracking_id: ALIEXPRESS_TRACKING_ID
  });
  return result?.products?.product || [];
}

// يحوّل أي رابط منتج لرابط أفلييت تبعك
export async function affiliateLink(url) {
  if (MODE === 'dropship') return url;
  const result = await callApi('aliexpress.affiliate.link.generate', {
    promotion_link_type: 0,
    source_values: url,
    tracking_id: ALIEXPRESS_TRACKING_ID
  });
  return result?.promotion_links?.promotion_link?.[0]?.promotion_link || '';
}
