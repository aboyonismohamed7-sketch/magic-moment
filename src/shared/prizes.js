// =====================================================================
// عجلة الجوايز: نفس الملف بيستعمله التطبيق والسيرفر، عشان الجايزة اللي بتشوفها هي اللي بتنخصم
// الخصم بينحسب من ربح الطلبية، وبيضلّك دايماً 60% من ربحك على الأقل
// weight = الحظ (من 100) — بينعرض للزبون بصفحة "الشروط والحظوظ"
// =====================================================================
export const PRIZES = [
  { id: 'p5', type: 'pct', value: 8, min: 0, weight: 40, color: '#F97316' },
  { id: 'a15', type: 'amt', value: 20, min: 100, weight: 25, color: '#E11D48' },
  { id: 'p10', type: 'pct', value: 12, min: 130, weight: 20, color: '#0D9488' },
  { id: 'a30', type: 'amt', value: 40, min: 220, weight: 10, color: '#DB2777' },
  { id: 'p15', type: 'pct', value: 20, min: 280, weight: 4, color: '#7C3AED' },
  { id: 'a60', type: 'amt', value: 80, min: 400, weight: 1, color: '#B45309' }
];

export const PRIZE_RULES = {
  validHours: 48,   // الكوبون صالح يومين من وقت اللفّة
  pctCap: 80,       // أقصى خصم بالشيكل لجوايز النسبة
  keepProfitPct: 50, // الخصم ما بياكل أكثر من نص ربح الطلبية — دايماً بيضلّك 50% من الربح على الأقل
  currency: 'ILS'
};

// =====================================================================
// مكافآت (تبويب "مكافآت"): مش من العجلة — بتنكسب بالتسجيل اليومي ودعوة الأصحاب
// نفس حماية الربح: الخصم ما بياكل أكثر من 40% من ربح الطلبية
// =====================================================================
export const REWARDS = [
  { id: 'w7', type: 'amt', value: 30, min: 90, weight: 0, color: '#059669' },  // 7 أيام ورا بعض
  { id: 'ref', type: 'amt', value: 20, min: 70, weight: 0, color: '#2563EB' },  // دعوة صاحب (للثنين)
  { id: 'next', type: 'amt', value: 15, min: 70, weight: 0, color: '#EA580C', hours: 14 * 24 },  // للطلبية الجاية (أسبوعين)
  { id: 'surprise', type: 'amt', value: 25, min: 90, weight: 0, color: '#DB2777', hours: 14 * 24 }, // مفاجأة بالطلبية التالتة
  { id: 'pts', type: 'amt', value: 10, min: 50, weight: 0, color: '#7C3AED', hours: 30 * 24 }   // بدل 200 نقطة
];
// نقاط الولاء: كل شيكل = نقطة، وكل 200 نقطة = كوبون 10₪
export const POINTS = { perShekel: 1, redeemAt: 200, prize: 'pts' };
export const REWARD_RULES = {
  streakDays: 7,
  validHours: 7 * 24,  // كوبونات المكافآت صالحة أسبوع
  giftPrice: 0.9,      // هدية أول طلبية بـ 0.90
  giftMaxCost: 12,     // بس منتجات تكلفتها 12₪ أو أقل
  giftMinOrder: 60,    // لازم السلة (بدون الهدية) 60₪ أو أكثر
  minNet: 8,           // وبعد كل إشي بيضلّك 8₪ ربح صافي على الأقل
  under: 19.9          // صفحة "كل إشي تحت 20₪"
};

export const MAX_PRIZE = Math.max(...PRIZES.map((p) => (p.type === 'amt' ? p.value : PRIZE_RULES.pctCap)));

export const prizeById = (id) => PRIZES.find((p) => p.id === id) || REWARDS.find((p) => p.id === id) || null;

// قيمة الخصم على سلة معيّنة (0 إذا السلة أقل من الحد الأدنى)
// profit = ربحك الصافي من الطلبية: إذا معروف، الخصم ما بيتعدّى 40% منه
export function discountFor(prize, subtotal, profit) {
  const s = Number(subtotal) || 0;
  if (!prize || s <= 0 || s < prize.min) return 0;
  let raw = prize.type === 'pct' ? Math.min(s * prize.value / 100, PRIZE_RULES.pctCap) : prize.value;
  if (Number.isFinite(profit)) raw = Math.min(raw, Math.max(0, profit * (1 - PRIZE_RULES.keepProfitPct / 100)));
  return Number(Math.max(0, Math.min(raw, s - 1)).toFixed(2));
}

// سحب جايزة حسب الحظوظ؛ rand = رقم بين 0 و 1
export function drawPrize(rand) {
  const total = PRIZES.reduce((s, p) => s + p.weight, 0);
  let r = Math.min(Math.max(rand, 0), 0.999999) * total;
  for (const p of PRIZES) { r -= p.weight; if (r < 0) return p; }
  return PRIZES[0];
}
