import { CATEGORY_IDS } from './shared/categories.js';
// =====================================================================
// حماية: أي بيانات جاية من برّا (ملف المنتجات أو خدمة البحث) بتنفحص هون قبل ما تنعرض
// الهدف: ما حدا يقدر يحط رابط مزيّف أو صورة أو سكربت خبيث جوّا التطبيق
// =====================================================================

// الروابط المسموحة للشراء: AliExpress فقط
const ALLOWED_LINK_HOSTS = ['aliexpress.com', 'aliexpress.us', 'aliexpress.ru', 'aliexpress-media.com', 'cjdropshipping.com'];

const parseUrl = (value) => {
  try { return new URL(String(value)); } catch { return null; }
};

const hostAllowed = (host, list) => list.some((h) => host === h || host.endsWith(`.${h}`));

export function safeLink(value) {
  const url = parseUrl(value);
  if (!url || url.protocol !== 'https:' || !hostAllowed(url.hostname, ALLOWED_LINK_HOSTS)) return null;
  return url.toString();
}

// الصور: بس https (ممنوع javascript: أو data: من برّا)
export function safeImage(value) {
  const url = parseUrl(value);
  if (!url || url.protocol !== 'https:') return null;
  return url.toString();
}

// الفيديوهات: بس ملفات mp4 من مجلد videos تبعنا
export function safeVideo(value) {
  const v = String(value || '');
  return /^videos\/[A-Za-z0-9_-]+\.mp4$/.test(v) ? v : null;
}

const clampText = (v, max = 300) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').slice(0, max);
const clampNum = (v, min = 0, max = 1e7) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : 0;
};

const CATEGORIES = new Set(CATEGORY_IDS);
const NAME_LANGS = ['ar', 'he', 'en', 'es', 'pt', 'fr', 'ru', 'tr', 'de'];
const CURRENCIES = new Set(['ILS', 'USD', 'EUR', 'GBP', 'SAR', 'AED', 'BRL', 'TRY', 'PLN']);

// ينظّف منتج واحد؛ إذا ما إله رابط شراء سليم بنرفضه
export function sanitizeProduct(p) {
  if (!p || typeof p !== 'object') return null;
  const link = safeLink(p.link);
  if (!link) return null;
  const names = {};
  for (const lang of NAME_LANGS) { const v = clampText(p.names?.[lang]); if (v || ['ar', 'he', 'en'].includes(lang)) names[lang] = v; }
  const tagline = {};
  for (const lang of ['ar', 'he', 'en']) tagline[lang] = clampText(p.tagline?.[lang], 160);
  return {
    tagline,
    deal: p.deal === true,
    demo: p.demo === true,
    season: p.season === true,
    trending: p.trending === true,
    priceDrop: clampNum(p.priceDrop, 0, 100),
    id: clampText(p.id, 110).replace(/[^A-Za-z0-9_-]/g, ''),
    category: CATEGORIES.has(p.category) ? p.category : 'accessories',
    names,
    price: clampNum(p.price),
    originalPrice: clampNum(p.originalPrice),
    currency: CURRENCIES.has(p.currency) ? p.currency : 'ILS',
    rating: clampNum(p.rating, 0, 5),
    positiveRate: clampNum(p.positiveRate, 0, 100),
    sales: clampNum(p.sales, 0, 1e9),
    images: (Array.isArray(p.images) ? p.images : []).map(safeImage).filter(Boolean).slice(0, 8),
    videos: (Array.isArray(p.videos) ? p.videos : []).map(safeVideo).filter(Boolean).slice(0, 2),
    link,
    commissionRate: clampNum(p.commissionRate, 0, 1),
    cost: clampNum(p.cost),
    // الخيار اللي اختاره الزبون (لون/مقاس)
    ...((/^\d{6,20}$/.test(String(p.pid || '')) || /^cj-[A-Za-z0-9-]{6,40}$/.test(String(p.pid || ''))) && /^[A-Za-z0-9-]{1,60}$/.test(String(p.sku || '')) ? { pid: String(p.pid), sku: String(p.sku), skuLabel: clampText(p.skuLabel, 80) } : {})
  };
}

export const sanitizeList = (list) =>
  (Array.isArray(list) ? list : []).map(sanitizeProduct).filter((p) => p && p.id);

// تشفير الرمز السري (SHA-256) عشان الرمز نفسه ما يكون مكتوب جوّا التطبيق
export async function sha256(text) {
  const data = new TextEncoder().encode(String(text));
  const hash = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const SEASON_IDS = new Set(['newyear', 'valentine', 'mothersDay', 'ramadan', 'eidFitr', 'eidAdha', 'graduation', 'singlesDay', 'blackFriday', 'hanukkah', 'christmas']);
export const sanitizeSeason = (x) => (x && SEASON_IDS.has(x.id) && /^\d{4}-\d{2}-\d{2}$/.test(String(x.date)) ? { id: x.id, date: x.date } : null);
