// =====================================================================
// عجلة الجوايز: نفس الملف بيستعمله التطبيق والسيرفر، عشان الجايزة اللي بتشوفها هي اللي بتنخصم
// الخصم بينحسب من ربح الطلبية، وبيضلّك دايماً 60% من ربحك على الأقل
// weight = الحظ (من 100) — بينعرض للزبون بصفحة "الشروط والحظوظ"
// =====================================================================
export const PRIZES = [
  { id: 'p5', type: 'pct', value: 5, min: 0, weight: 40, color: '#F97316' },
  { id: 'a15', type: 'amt', value: 15, min: 120, weight: 25, color: '#E11D48' },
  { id: 'p10', type: 'pct', value: 10, min: 150, weight: 20, color: '#0D9488' },
  { id: 'a30', type: 'amt', value: 30, min: 250, weight: 10, color: '#DB2777' },
  { id: 'p15', type: 'pct', value: 15, min: 300, weight: 4, color: '#7C3AED' },
  { id: 'a60', type: 'amt', value: 60, min: 450, weight: 1, color: '#B45309' }
];

export const PRIZE_RULES = {
  validHours: 48,   // الكوبون صالح يومين من وقت اللفّة
  pctCap: 60,       // أقصى خصم بالشيكل لجوايز النسبة
  keepProfitPct: 60, // الخصم ما بياكل أكثر من 40% من ربح الطلبية — دايماً بيضلّك 60% من الربح على الأقل
  currency: 'ILS'
};

// =====================================================================
// مكافآت (تبويب "مكافآت"): مش من العجلة — بتنكسب بالتسجيل اليومي ودعوة الأصحاب
// نفس حماية الربح: الخصم ما بياكل أكثر من 40% من ربح الطلبية
// =====================================================================
export const REWARDS = [
  { id: 'w7', type: 'amt', value: 20, min: 100, weight: 0, color: '#059669' },  // 7 أيام ورا بعض
  { id: 'ref', type: 'amt', value: 15, min: 80, weight: 0, color: '#2563EB' }   // دعوة صاحب (للثنين)
];
export const REWARD_RULES = {
  streakDays: 7,
  validHours: 7 * 24,  // كوبونات المكافآت صالحة أسبوع
  giftPrice: 0.9,      // هدية أول طلبية بـ 0.90
  giftMaxCost: 12,     // بس منتجات تكلفتها 12₪ أو أقل
  giftMinOrder: 60,    // لازم السلة (بدون الهدية) 60₪ أو أكثر
  minNet: 10,          // وبعد كل إشي بيضلّك 10₪ ربح صافي على الأقل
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
