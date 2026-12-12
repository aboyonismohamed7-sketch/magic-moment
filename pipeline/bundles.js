// =====================================================================
// موظف الباقات (باسل): كل دوام بيركّب باقات جاهزة من منتجات الكتالوج الحقيقية
// كل باقة 3-5 قطع بتكمّل بعض، أحسن قطعة لكل خانة (مبيعات وتقييم وسعر معقول)
// القطع الناقصة بيطلبها من صيّاد المنتجات (pipeline/wanted.json)
// =====================================================================
import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT, makeEmployee, readJson } from './office-store.js';
import { sellPriceOf } from '../src/shared/pricing.js';
import { BUNDLE_PCT } from '../src/shared/bundles.js';

export const THEMES = [
  { id: 'camping', cats: ['sports','home','electronics','accessories'], emoji: '⛺', names: { ar: 'كل شي بتحتاجه للتخييم', he: 'כל מה שצריך לקמפינג', en: 'Everything for camping' },
    slots: [['tent', /\btent\b/], ['camping lantern', /\b(lantern|camping light|camp light)\b/], ['camping chair', /\b(camping|folding) chair\b/], ['sleeping bag', /sleeping bag/], ['camping cookware', /\b(camping (pot|stove|cookware)|portable stove)\b/], ['headlamp', /head ?lamp|headlight torch/]] },
  { id: 'kitchen', cats: ['home'], emoji: '🍳', names: { ar: 'عدّة المطبخ الأولى', he: 'ערכת המטבח הראשונה', en: 'First kitchen kit' },
    slots: [['knife set', /knife( set)?\b/], ['cutting board', /cutting board|chopping board/], ['non stick pan', /\b(frying )?pan\b/], ['kitchen utensils set', /utensil|spatula|ladle/], ['spice rack', /spice/], ['measuring cups', /measuring (cup|spoon)/]] },
  { id: 'car', cats: ['auto','phones','electronics'], emoji: '🚗', names: { ar: 'عدّة السيارة', he: 'ערכת הרכב', en: 'Car essentials' },
    slots: [['car phone holder', /car (phone )?(holder|mount)/], ['car charger', /car charger/], ['car vacuum cleaner', /car vacuum/], ['car organizer', /car (organizer|storage|trunk)/], ['car air freshener', /car (air freshener|aromatherapy|perfume)/], ['dash cam', /dash ?cam/]] },
  { id: 'baby', cats: ['kids','girls','home'], emoji: '👶', names: { ar: 'باقة البيبي الجديد', he: 'מארז לתינוק החדש', en: 'New baby pack' },
    slots: [['baby bottle', /baby bottle|feeding bottle/], ['pacifier', /pacifier/], ['baby bib', /\bbib/], ['baby blanket', /baby (blanket|swaddle)/], ['baby toy rattle', /rattle|teether/], ['baby socks', /baby (sock|shoe)/]] },
  { id: 'desk', cats: ['electronics','phones','home','accessories'], emoji: '💻', names: { ar: 'زاوية الشغل والدراسة', he: 'פינת עבודה ולימודים', en: 'Work & study desk' },
    slots: [['laptop stand', /laptop stand/], ['wireless mouse', /\b(wireless|bluetooth|gaming|silent) mouse\b/], ['wireless keyboard', /\b(wireless|bluetooth|mechanical|gaming|office) keyboard\b/], ['desk lamp', /desk lamp|table lamp/], ['desk organizer', /desk organi[sz]er|pen holder/], ['mouse pad', /mouse ?pad|desk mat/]] },
  { id: 'gym', cats: ['sports'], emoji: '🏋️', names: { ar: 'باقة الرياضة بالبيت', he: 'מארז כושר בבית', en: 'Home workout pack' },
    slots: [['resistance bands', /resistance band/], ['jump rope', /jump rope|skipping rope/], ['yoga mat', /yoga mat/], ['dumbbells', /dumbbell/], ['ab roller', /ab (roller|wheel)/], ['sports water bottle', /sport(s)? (water )?bottle|shaker/]] },
  { id: 'beauty', cats: ['beauty','women','girls','accessories'], emoji: '💄', names: { ar: 'باقة الجمال', he: 'מארז יופי', en: 'Beauty kit' },
    slots: [['makeup brushes', /makeup brush|brush set/], ['makeup organizer', /makeup (organizer|storage|bag)|cosmetic bag/], ['hair clips', /hair (clips?|claws?)\b/], ['mirror led', /makeup mirror|led mirror/], ['nail kit', /nail (kit|clipper|art)/]] },
  { id: 'school', cats: ['kids','bags','accessories','home'], emoji: '🎒', names: { ar: 'رجعة المدارس', he: 'חזרה לבית הספר', en: 'Back to school' },
    slots: [['school backpack', /\b(school|kids|children|student)('s)? (backpack|bag|schoolbag)\b/], ['pencil case', /pencil (case|bag)/], ['kids water bottle', /\b(kids|children|cute|school) water bottle\b/], ['lunch box', /lunch ?box|bento/], ['stationery set', /stationery|pen set|highlighter/]] }
];

const NOT = /\b(pet|pets|cat|cats|dog|dogs|puppy|kitten|glue|replacement|spare|repair|sticker|decal|fidget|clicker|tactical|switch|switches|keycaps?|for (iphone|samsung|xiaomi))\b/;

export function buildBundles(products, now = new Date()) {
  const real = products.filter((p) => !p.demo && p.price > 0 && (p.images || []).length);
  const score = (p) => Math.log10((p.sales || 0) + 10) * ((p.positiveRate || 90) / 100);
  const out = []; const missing = [];
  for (const th of THEMES) {
    const items = []; const taken = new Set();
    for (const [kw, re] of th.slots) {
      // الاسم لازم يبلّش بالشي نفسه بأول 6 كلمات (مش "مكشطة للمطبخ" لما بدنا سكينة)، من الأقسام الصح، وبدون أغراض حيوانات/قطع غيار
      const head = (p) => String(p.names?.en || '').toLowerCase().split(/\s+/).slice(0, 7).join(' ');
      const best = real.filter((p) => !taken.has(p.id) && th.cats.includes(p.category) && re.test(head(p)) && !NOT.test(String(p.names?.en || '').toLowerCase()) && (p.positiveRate || 95) >= 92 && sellPriceOf(p.price) <= 220)
        .sort((a, b) => score(b) - score(a))[0];
      if (best) { items.push(String(best.id)); taken.add(best.id); } else missing.push(kw);
      if (items.length >= 5) break;
    }
    if (items.length >= 3) out.push({ id: th.id, emoji: th.emoji, names: th.names, items, pct: BUNDLE_PCT });
  }
  return { generatedAt: now.toISOString(), bundles: out, missing };
}

async function main() {
  const me = makeEmployee('bundleMaker');
  const cat = await readJson(path.join(ROOT, 'public', 'data', 'products.json'), { products: [] });
  const { bundles, missing, generatedAt } = buildBundles(cat.products || []);
  await fs.writeFile(path.join(ROOT, 'public', 'data', 'bundles.json'), `${JSON.stringify({ generatedAt, bundles })}\n`);
  // قطع ناقصة ← طلب للصيّاد (مع طلبات موظفة البحث)
  const wf = path.join(ROOT, 'pipeline', 'wanted.json');
  const w = await readJson(wf, { keywords: [] });
  const keywords = [...new Set([...(w.keywords || []), ...missing.slice(0, 6)])].slice(0, 18);
  await fs.writeFile(wf, `${JSON.stringify({ ...w, keywords }, null, 1)}\n`);
  me.log('bundle.made', { count: bundles.length, names: bundles.map((b) => b.names.ar).join('، ') || '-', missing: missing.length });
  await me.done(bundles.length, bundles.length ? 'done' : 'warning');
}
if (import.meta.url === `file://${process.argv[1]}`) main();
