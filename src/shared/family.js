// =====================================================================
// فلتر العائلة: لومي تطبيق هدايا للعيلة، فبنخفي المنتجات غير المناسبة
// (ملابس داخلية مكشوفة، منتجات للكبار...) — نفس الملف للفريق والسيرفر والتطبيق
// =====================================================================
const BLOCK = [
  'lingerie', 'erotic', 'thong', 'g-string', 'bdsm', 'fetish', 'adult toy', 'sex toy', 'vibrator', 'dildo',
  'masturbat', 'nipple', 'bondage', 'see-through', 'see through', 'crotchless', 'porn', 'stripper', 'condom',
  'babydoll', 'garter belt', 'pasties', 'open crotch', 'cupless', 'micro bikini', 'sissy', 'body stocking',
  'bodystocking', 'لانجري', 'לנז\'רי',
  // منتجات ممنوعة أو خطرة (أسلحة، أدوية، تدخين، تقليد ماركات) — زي ما بالتعليمات
  'stun gun', 'taser', 'pepper spray', 'brass knuckle', 'knuckle duster', 'switchblade', 'butterfly knife', 'balisong',
  'crossbow', 'airsoft gun', 'bb gun', 'ammunition', 'gun holster', 'e-cigarette', 'vape pen', 'vaporizer', 'nicotine',
  'cbd oil', 'kratom', 'diet pill', 'weight loss pill', 'slimming pill', 'viagra', 'steroid', 'prescription',
  'replica', '1:1 copy', 'counterfeit'
];
const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// "sexy" لحاله عادي بالموضة، بس مع ملابس داخلية/نوم = مش للعيلة
const COMBOS = [
  /sexy.{0,40}(underwear|panties|bra\b|nightdress|nightgown|sleepwear|lace (?:set|dress)|bikini|bodysuit|camisole)/i,
  /(underwear|panties|nightdress|nightgown|sleepwear).{0,40}sexy/i,
  /مثير.{0,30}(داخلي|نوم|بيكيني)/,
  /(داخلي|نوم|بيكيني).{0,30}مثير/,
  /סקסי.{0,30}(תחתונ|הלבשה|כותונת|חזיי|ביקיני)/,
  /(תחתונ|הלבשה|כותונת|חזיי|ביקיני).{0,30}סקסי/
];
const RE = new RegExp(BLOCK.map(esc).join('|'), 'i');

export function isFamilySafe(text) {
  const t = String(text || '');
  return !RE.test(t) && !COMBOS.some((re) => re.test(t));
}

// منتج كامل: بنفحص أسماءه بكل اللغات
export function isFamilySafeProduct(p) {
  const names = p?.names ? Object.values(p.names) : [p?.title, p?.product_title];
  return names.every((n) => isFamilySafe(n));
}
