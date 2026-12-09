// =====================================================================
// واجهة الدروبشيبينغ (AliExpress DS API) — ملف مشترك بين الفريق اليومي وخدمة البحث
// بيحوّل منتجات aliexpress.ds.text.search لنفس شكل منتجات الأفلييت،
// عشان باقي الفريق والتطبيق يشتغلوا بدون أي تغيير
// =====================================================================

// "affiliate" (الافتراضي) أو "dropship" — بيتحدد من متغير ALIEXPRESS_MODE
export const modeOf = (value) => (String(value || '').trim().toLowerCase() === 'dropship' ? 'dropship' : 'affiliate');

// لغات علي إكسبريس بصيغة DS (حرفين لغة + بلد)
export const DS_LOCALES = {
  AR: 'ar_MA', HE: 'he_IL', EN: 'en_US', ES: 'es_ES', PT: 'pt_BR', FR: 'fr_FR', RU: 'ru_RU', TR: 'tr_TR', DE: 'de_DE'
};

export const DS_SEARCH = 'aliexpress.ds.text.search';

// باراميترات البحث بالكلمات، الأكثر طلباً أولاً
export function dsSearchParams({ keywords, language = 'EN', currency, shipTo, page = 1, pageSize = 30, sortBy = 'orders,desc' }) {
  return {
    keyWord: keywords,
    local: DS_LOCALES[String(language).toUpperCase()] || 'en_US',
    countryCode: shipTo,
    currency,
    ...(sortBy ? { sortBy } : {}),
    pageIndex: page,
    pageSize: Math.min(20, Math.max(1, pageSize))
  };
}

const https = (u) => {
  const s = String(u || '').trim();
  if (!s) return '';
  if (s.startsWith('//')) return `https:${s}`;
  if (s.startsWith('http://')) return `https://${s.slice(7)}`;
  return s;
};

// بيطلع قائمة المنتجات من رد الـ API مهما كان شكل التغليف
export function dsProductsFrom(data, method = DS_SEARCH) {
  if (data?.error_response) {
    throw new Error(`${method}: ${data.error_response.code} ${data.error_response.msg || ''}`.trim());
  }
  const body = data?.[`${method.replace(/\./g, '_')}_response`] ?? data;
  // كود نجاح علي إكسبريس "00"؛ أي كود تاني (زي EXCEPTION_TEXT_SEARCH_FOR_DS) = غلط واضح بدل قائمة فاضية
  const code = body?.code ?? body?.rsp_code;
  if (code !== undefined && !['00', '0', '200', 200, 0].includes(code)) {
    throw new Error(`${method}: ${code} ${body?.msg || body?.message || ''}`.trim());
  }
  const inner = body?.data ?? body?.result ?? body;
  if (!inner || typeof inner !== 'object') throw new Error(`${method}: empty response`);
  const list = inner.products;
  const items = Array.isArray(list) ? list : (list?.selection_search_product || list?.product || []);
  if (!Array.isArray(items)) throw new Error(`${method}: unexpected response`);
  return items;
}

// منتج DS ← نفس أسماء حقول الأفلييت
export function normalizeDsProduct(it, currency) {
  const id = String(it.itemId ?? it.item_id ?? it.productId ?? '').trim();
  const url = https(it.itemUrl) || (id ? `https://www.aliexpress.com/item/${id}.html` : '');
  return {
    product_id: id,
    product_title: String(it.title || ''),
    product_main_image_url: https(it.itemMainPic),
    product_small_image_urls: undefined,
    target_sale_price: it.targetSalePrice ?? it.salePrice ?? '',
    target_sale_price_currency: it.targetSalePriceCurrency || it.targetOriginalPriceCurrency || currency,
    target_original_price: it.targetOriginalPrice ?? it.originalPrice ?? '',
    sale_price: it.salePrice ?? '',
    original_price: it.originalPrice ?? '',
    discount: it.discount ?? '',
    lastest_volume: it.orders ?? 0,
    evaluate_rate: it.evaluateRate ?? '',
    product_video_url: https(it.productVideoUrl),
    product_detail_url: url,
    // بالدروبشيبينغ الرابط عادي (بدون عمولة) — الزبون بيشتري من التطبيق، والرابط بس للمعلومات
    promotion_link: url,
    commission_rate: 0,
    first_level_category_id: it.cateId ?? ''
  };
}
