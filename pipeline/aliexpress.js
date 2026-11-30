// عميل AliExpress Open Platform (واجهة الأفلييت)
// التوقيع: كل الباراميترات مرتبة أبجدياً ومدموجة (مفتاح+قيمة) ثم HMAC-SHA256 بالـ App Secret
import crypto from 'node:crypto';

const API_URL = 'https://api-sg.aliexpress.com/sync';

const { ALIEXPRESS_APP_KEY, ALIEXPRESS_APP_SECRET, ALIEXPRESS_TRACKING_ID } = process.env;

export const hasAliExpressKeys = () =>
  Boolean(ALIEXPRESS_APP_KEY && ALIEXPRESS_APP_SECRET && ALIEXPRESS_TRACKING_ID);

const sign = (params, secret) => {
  const base = Object.keys(params)
    .sort()
    .map((k) => `${k}${params[k]}`)
    .join('');
  return crypto.createHmac('sha256', secret).update(base, 'utf8').digest('hex').toUpperCase();
};

export async function callApi(method, bizParams = {}) {
  const params = {
    app_key: ALIEXPRESS_APP_KEY,
    method,
    sign_method: 'sha256',
    timestamp: Date.now().toString(),
    format: 'json',
    v: '2.0',
    ...Object.fromEntries(Object.entries(bizParams).filter(([, v]) => v !== undefined && v !== ''))
  };
  params.sign = sign(params, ALIEXPRESS_APP_SECRET);

  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
    body: new URLSearchParams(params).toString()
  });
  const data = await res.json();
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

// الأكثر مبيعاً لكلمة بحث معيّنة بلغة معيّنة
export async function hotProducts({ keywords, language, currency, shipTo, pageSize = 30 }) {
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
  const result = await callApi('aliexpress.affiliate.link.generate', {
    promotion_link_type: 0,
    source_values: url,
    tracking_id: ALIEXPRESS_TRACKING_ID
  });
  return result?.promotion_links?.promotion_link?.[0]?.promotion_link || '';
}
