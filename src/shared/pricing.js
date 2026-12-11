// =====================================================================
// تسعير البيع المباشر (دروبشيبينغ): سعر المورّد + هامش ربحك
// نفس الملف بيستعمله التطبيق والسيرفر والفريق، عشان السعر يكون واحد بكل مكان.
// السيرفر دايماً بيحسب السعر من جديد، فما حدا بيقدر يغيّره من تلفونه.
// =====================================================================
export const PRICING = {
  // نسبة الربح حسب سعر المورّد: الرخيص نسبة أعلى، الغالي نسبة أقل عشان يضل منافس
  tiers: [
    { upTo: 20, pct: 62 },
    { upTo: 60, pct: 45 },
    { upTo: 150, pct: 32 },
    { upTo: Infinity, pct: 24 }
  ],
  marginPct: 45,        // للعرض بالتقارير (النسبة الوسطى)
  minProfit: 7,         // أقل ربح صافي بالشيكل لكل قطعة، بعد عمولة PayPal
  paypalPct: 4.4,       // عمولة PayPal التقريبية بإسرائيل
  paypalFixed: 1.2,     // + مبلغ ثابت لكل دفعة (تقريبي)
  maxQty: 10,           // أكثر كمية من نفس المنتج بطلبية وحدة
  maxItems: 20,         // أكثر عدد منتجات مختلفة بطلبية وحدة
  currency: 'ILS'
};

// سعر جذاب بينتهي بـ .90 وما بيقل أبداً عن السعر المطلوب
const charm = (v) => {
  let r = Math.ceil(v) - 0.1;
  if (r < v) r += 1;
  return Math.max(0.9, r);
};

const pctFor = (cost) => PRICING.tiers.find((t) => cost <= t.upTo).pct;

// الربح الصافي من قطعة: سعر البيع ناقص سعر المورّد وناقص عمولة PayPal
export function netProfitOf(cost, sell) {
  return sell * (1 - PRICING.paypalPct / 100) - PRICING.paypalFixed - cost;
}

export function sellPriceOf(cost) {
  const c = Number(cost);
  if (!(c > 0) || !Number.isFinite(c)) return 0;
  const withMargin = c * (1 + pctFor(c) / 100);
  // أقل سعر بيضمنلك minProfit صافي بعد العمولة
  const floor = (c + PRICING.minProfit + PRICING.paypalFixed) / (1 - PRICING.paypalPct / 100);
  return Number(charm(Math.max(withMargin, floor)).toFixed(2));
}

// المنتج كما يراه الزبون بالبيع المباشر: سعرك، والسعر قبل الخصم بنفس النسبة
export function toShopProduct(p) {
  const sell = sellPriceOf(p.price);
  if (!sell) return null;
  const ratio = sell / p.price;
  const original = p.originalPrice > p.price ? Number(charm(p.originalPrice * ratio).toFixed(2)) : 0;
  return { ...p, cost: p.price, price: sell, originalPrice: original > sell ? original : 0 };
}
