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

// اللغات اللي بنجيب فيها أسماء المنتجات (أكواد AliExpress)
export const LANGUAGES = { ar: 'AR', he: 'HE', en: 'EN', es: 'ES', pt: 'PT', fr: 'FR', ru: 'RU', tr: 'TR', de: 'DE' };

// البلد والعملة (إسرائيل/فلسطين → شيكل)
export const SHIP_TO_COUNTRY = 'IL';
export const CURRENCY = 'ILS';

// معايير الجودة اللي بتطبقها "مدققة الجودة"
export const QUALITY = {
  minPositiveRate: 90,      // أقل نسبة تقييم إيجابي (%)
  minSales: 100,            // أقل عدد مبيعات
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
