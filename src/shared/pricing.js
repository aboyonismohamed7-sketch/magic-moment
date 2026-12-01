// =====================================================================
// تسعير البيع المباشر (دروبشيبينغ): سعر المورّد + هامش ربحك
// نفس الملف بيستعمله التطبيق والسيرفر والفريق، عشان السعر يكون واحد بكل مكان.
// السيرفر دايماً بيحسب السعر من جديد، فما حدا بيقدر يغيّره من تلفونه.
// =====================================================================
export const PRICING = {
  marginPct: 60,        // نسبة الربح فوق سعر المورّد
  minProfit: 15,        // أقل ربح بالشيكل لكل منتج
  maxQty: 10,           // أكثر كمية من نفس المنتج بطلبية وحدة
  maxItems: 20,         // أكثر عدد منتجات مختلفة بطلبية وحدة
  currency: 'ILS'
};

// سعر جذاب: بينتهي بـ .90 (مثلاً 101.90 بدل 101.40)
const charm = (v) => Math.max(0.9, Math.ceil(v) - 0.1);

export function sellPriceOf(cost) {
  const c = Number(cost);
  if (!(c > 0) || !Number.isFinite(c)) return 0;
  const withMargin = c * (1 + PRICING.marginPct / 100);
  return Number(charm(Math.max(withMargin, c + PRICING.minProfit)).toFixed(2));
}

// المنتج كما يراه الزبون بالبيع المباشر: سعرك، والسعر قبل الخصم بنفس النسبة
export function toShopProduct(p) {
  const sell = sellPriceOf(p.price);
  if (!sell) return null;
  const ratio = sell / p.price;
  const original = p.originalPrice > p.price ? Number(charm(p.originalPrice * ratio).toFixed(2)) : 0;
  return { ...p, cost: p.price, price: sell, originalPrice: original > sell ? original : 0 };
}
