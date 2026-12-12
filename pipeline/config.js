// =====================================================================
// إعدادات "الفريق" — كل شي ممكن تغيّره بدون ما تلمس باقي الكود
// =====================================================================

// الأقسام وكلمات البحث اللي "صياد المنتجات" بيدوّر فيها عن الأكثر مبيعاً
// (لازم الأرقام تطابق src/shared/categories.js)
export const CATEGORIES = [
  { id: 'women', keywords: ['women dress', 'women blouse', 'women cardigan sweater', 'women jeans', 'women sneakers', 'women coat winter'] },
  { id: 'men', keywords: ['men t shirt cotton', 'men jacket', 'men sneakers', 'men hoodie', 'men watch sport', 'men shorts'] },
  { id: 'phones', keywords: ['phone case', 'usb c fast charger', 'wireless earbuds bluetooth', 'phone holder stand', 'screen protector', 'power bank'] },
  { id: 'electronics', keywords: ['smart watch', 'portable bluetooth speaker', 'mini projector', 'wireless mouse', 'bluetooth earphones', 'smart home camera'] },
  { id: 'home', keywords: ['kitchen gadgets', 'led strip lights', 'home storage organizer', 'bathroom accessories', 'bedding set', 'wall decor'] },
  { id: 'beauty', keywords: ['makeup brush set', 'hair straightener', 'nail art kit', 'skin care serum', 'perfume women', 'makeup palette'] },
  { id: 'jewelry', keywords: ['women necklace', 'stainless steel bracelet', 'men watch', 'earrings women', 'ring set', 'men chain necklace'] },
  { id: 'bags', keywords: ['women handbag', 'laptop backpack', 'men leather wallet', 'crossbody bag', 'travel bag', 'school backpack'] },
  { id: 'kids', keywords: ['educational toys kids', 'baby clothes', 'rc car toy', 'baby toys', 'girls dress', 'building blocks'] },
  { id: 'sports', keywords: ['yoga mat', 'resistance bands fitness', 'cycling accessories', 'fitness tracker', 'sports bottle', 'camping gear'] },
  { id: 'auto', keywords: ['car phone holder', 'car interior accessories', 'car vacuum cleaner', 'car seat cover', 'car led lights', 'dash cam'] },
  { id: 'pets', keywords: ['cat toys', 'dog harness', 'pet grooming brush', 'dog toys', 'cat bed', 'pet collar'] },
  {
    id: 'cameras',
    keywords: ['instax mini 12 instant camera', 'instant print camera', 'kids instant print camera', 'instax mini evo']
  },
  {
    id: 'printers',
    keywords: ['mini photo printer bluetooth', 'pocket thermal printer', 'instax mini link printer', 'portable photo printer phone']
  },
  {
    id: 'frames',
    keywords: ['digital photo frame wifi', 'photo frame gift personalized', 'instax photo album', 'led photo frame']
  },
  {
    id: 'girls',
    keywords: ['women watch gold', 'jewelry box girls gift', 'led makeup mirror', 'kawaii gift girls']
  },
  {
    id: 'accessories',
    keywords: ['instax mini film', 'thermal paper sticker roll', 'instax camera case']
  }
];

// "كشّافة الترند": كل دورة للفريق (كل 3 ساعات) بتدوّر بكلمات جديدة من هاي القوائم
// فالمنتجات بالتطبيق بتضل تتغيّر طول الوقت، والأكثر مبيعاً بكل قسم بيضل موجود
export const TRENDS = {
  auto: ['car organizer', 'tire inflator portable', 'car air freshener', 'car charger fast', 'car wash tools', 'steering wheel cover', 'car trunk organizer', 'car sun shade', 'car seat gap filler', 'car cleaning gel', 'wireless car charger', 'car neck pillow'],
  pets: ['cat scratcher', 'dog bed', 'pet water fountain', 'cat litter mat', 'dog leash', 'pet hair remover', 'dog clothes', 'cat tunnel', 'automatic pet feeder', 'dog chew toy', 'pet carrier bag', 'cat window perch'],
  women: ['women pajamas set', 'women skirt', 'women sandals', 'women sports set', 'women trench coat', 'women knit sweater', 'women wide leg pants', 'women summer dress', 'women boots', 'women hoodie', 'women shirt', 'women slippers'],
  men: ['men polo shirt', 'men cargo pants', 'men sweatpants', 'men belt leather', 'men casual shoes', 'men winter jacket', 'men sunglasses', 'men slippers', 'men tracksuit', 'men socks', 'men jeans', 'men sweater'],
  phones: ['magsafe case', 'phone lanyard', 'charging cable 3 in 1', 'phone camera lens', 'selfie stick tripod', 'phone ring holder', 'wireless charger stand', 'earphone case', 'phone cooler', 'gaming phone trigger', 'tablet stand', 'phone wallet case'],
  electronics: ['mechanical keyboard', 'gaming mouse', 'webcam hd', 'usb hub', 'led desk lamp', 'mini fan portable', 'smart plug', 'action camera', 'gaming headset', 'ring light', 'digital alarm clock', 'electric toothbrush'],
  home: ['kitchen organizer', 'shower head', 'vacuum storage bags', 'night light', 'curtains', 'cushion cover', 'kitchen knife set', 'silicone kitchen utensils', 'humidifier', 'wall clock', 'blackout curtains', 'spice rack'],
  beauty: ['hair curler', 'lip gloss set', 'face mask skin care', 'eyelash curler', 'hair dryer brush', 'nail polish gel', 'makeup sponge', 'eyebrow pencil', 'facial cleansing brush', 'hair clips women', 'body lotion', 'makeup bag'],
  jewelry: ['pearl necklace', 'charm bracelet', 'hoop earrings', 'couple rings', 'anklet women', 'name necklace', 'men ring', 'jewelry set women', 'hair accessories pearl', 'stud earrings', 'layered necklace', 'cuff bracelet'],
  bags: ['tote bag', 'mini backpack women', 'belt bag', 'card holder', 'duffle bag', 'cosmetic bag', 'shoulder bag women', 'men messenger bag', 'clutch bag', 'phone bag crossbody', 'canvas bag', 'travel organizer'],
  kids: ['kids backpack', 'kids watch', 'puzzle toys', 'kids drawing board', 'plush toys', 'baby shoes', 'kids pajamas', 'stem toys', 'toy cars', 'baby bath toys', 'kids water bottle', 'doll toys'],
  sports: ['jump rope', 'gym gloves', 'running belt', 'knee support', 'massage gun', 'dumbbells', 'swimming goggles', 'hiking backpack', 'cycling gloves', 'ab roller', 'sports headband', 'fishing tackle']
};
// كلمات كل قسم بهاي الدورة: 3 ثابتين (الأقوى) + 3 بيتبدّلوا كل 3 ساعات
export function scoutKeywords(cat, now = Date.now()) {
  const extra = [...cat.keywords.slice(3), ...(TRENDS[cat.id] || [])];
  if (!extra.length || cat.keywords.length <= 3) return cat.keywords;
  const turn = Math.floor(now / (3 * 3600 * 1000));
  const pick = [];
  for (let i = 0; i < 3 && i < extra.length; i++) pick.push(extra[(turn * 3 + i) % extra.length]);
  return [...cat.keywords.slice(0, 3), ...pick];
}

// اللغات اللي بنجيب فيها أسماء المنتجات (أكواد AliExpress)
export const LANGUAGES = { ar: 'AR', he: 'HE', en: 'EN', es: 'ES', pt: 'PT', fr: 'FR', ru: 'RU', tr: 'TR', de: 'DE' };

// البلد والعملة (إسرائيل/فلسطين → شيكل)
export const SHIP_TO_COUNTRY = 'IL';
export const CURRENCY = 'ILS';

// معايير الجودة اللي بتطبقها "مدققة الجودة"
export const QUALITY = {
  minPositiveRate: 92,      // أقل نسبة تقييم إيجابي (%) — 92 بدل 90: منتجات أقل مشاكل = إرجاع أقل (حارس الإرجاع)
  minSales: 100,            // أقل عدد مبيعات
  premiumPositiveRate: 94,  // "مميز": تقييم ~4.7 نجوم وفوق
  premiumSales: 500,        // و500 طلب وفوق — بينحطوا أول بكل قسم
  perCategory: 170,         // كم منتج نخلي من كل قسم
  maxTotal: 2000            // سقف المنتجات المحفوظة بالتطبيق (الباقي بييجي مباشرة من البحث)
};

// "مخرج الفيديو": فيديوهين لكل منتج جديد
export const VIDEO = {
  enabled: true,
  // Kling 2.1 Standard على fal.ai: تقريباً 0.25$ لكل فيديو 5 ثواني
  model: 'fal-ai/kling-video/v2.1/standard/image-to-video',
  duration: '5',
  maxNewProductsPerRun: 5,  // سقف يومي = 5 منتجات × 2 فيديو = 10 فيديوهات
  maxDailyUsd: 2.5,         // "مراقب الميزانية" ما بيسمح يصرف أكثر من هيك باليوم
  costPerVideoUsd: 0.25,
  prompts: [
    // فيديو 1: عالم خيالي
    'The product floats gently in a dreamy fantasy world of glowing pastel clouds, sparkling stardust and soft golden light, slow cinematic camera orbit, magical, elegant, high-end commercial, the product stays exactly the same shape and colors',
    // فيديو 2: لحظة فتح الهدية
    'A magical gift reveal: a luxury gift box opens and the product rises out of it surrounded by floating flower petals, tiny butterflies and warm bokeh lights, slow motion, enchanting fairytale atmosphere, premium advertising shot, the product stays faithful to its real design'
  ]
};

// "منظّمة الأقسام": كلمات بالاسم بتحدد القسم الصحيح للمنتج
// بتنطبق بس على أقسام الهدايا (أقسام السوق الكبيرة بتضل زي ما انبحثت)
export const CATEGORY_HINTS = {
  printers: ['printer', 'thermal', 'zink', 'print paper'],
  frames: ['frame', 'album', 'photo display'],
  accessories: ['film', 'paper', 'case', 'bag', 'strap', 'refill'],
  cameras: ['camera', 'instax', 'polaroid'],
  girls: ['watch', 'jewelry', 'necklace', 'bracelet', 'makeup', 'mirror', 'earring']
};

// "أمينة الأرشيف": كم يوم نحفظ تقارير
export const HISTORY_DAYS = 60;
