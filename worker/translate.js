// ترجمة كلمة البحث للإنجليزي (علي إكسبريس بيفهم الإنجليزي أحسن)
// أولاً: ذكاء Cloudflare الاصطناعي (مجاني). إذا مش متوفر: قاموس كلمات التسوق الشائعة.

const HEBREW = /[֐-׿]/;
const ARABIC = /[؀-ۿ]/;

const DICT = {
  // عربي
  'ساعة': 'watch', 'ساعات': 'watches', 'سماعات': 'headphones', 'سماعة': 'earphones', 'سماعات بلوتوث': 'bluetooth earbuds',
  'جوال': 'phone', 'هاتف': 'phone', 'تلفون': 'phone', 'كفر': 'phone case', 'غطاء': 'case', 'شاحن': 'charger', 'كابل': 'cable',
  'فستان': 'dress', 'فساتين': 'dresses', 'قميص': 'shirt', 'بلوزة': 'blouse', 'بنطلون': 'pants', 'جاكيت': 'jacket', 'معطف': 'coat',
  'حذاء': 'shoes', 'احذية': 'shoes', 'أحذية': 'shoes', 'بوط': 'boots', 'صندل': 'sandals', 'شنطة': 'bag', 'حقيبة': 'bag', 'محفظة': 'wallet',
  'نظارة': 'sunglasses', 'نظارات': 'glasses', 'خاتم': 'ring', 'سلسلة': 'necklace', 'قلادة': 'necklace', 'اسوارة': 'bracelet', 'أسوار': 'bracelet', 'حلق': 'earrings', 'اكسسوارات': 'accessories',
  'العاب': 'toys', 'ألعاب': 'toys', 'لعبة': 'toy', 'اطفال': 'kids', 'أطفال': 'kids', 'بيبي': 'baby', 'رضيع': 'baby',
  'مطبخ': 'kitchen', 'ادوات مطبخ': 'kitchen tools', 'كاسات': 'cups', 'صحون': 'plates', 'ديكور': 'home decor', 'اضاءة': 'lights', 'إضاءة': 'lights', 'لمبة': 'lamp',
  'مكياج': 'makeup', 'عطر': 'perfume', 'شعر': 'hair', 'اظافر': 'nails', 'أظافر': 'nails', 'عناية': 'skin care',
  'سيارة': 'car', 'اكسسوارات سيارة': 'car accessories', 'دراجة': 'bike', 'رياضة': 'sports', 'تخييم': 'camping', 'صيد': 'fishing',
  'لابتوب': 'laptop', 'كمبيوتر': 'computer', 'ماوس': 'mouse', 'كيبورد': 'keyboard', 'كاميرا': 'camera', 'تابلت': 'tablet',
  'رجالي': 'men', 'نسائي': 'women', 'هدية': 'gift', 'هدايا': 'gifts', 'قطة': 'cat', 'كلب': 'dog', 'حيوانات': 'pet',
  // עברית
  'שעון': 'watch', 'אוזניות': 'headphones', 'טלפון': 'phone', 'כיסוי': 'phone case', 'מטען': 'charger', 'כבל': 'cable',
  'שמלה': 'dress', 'חולצה': 'shirt', 'מכנסיים': 'pants', 'מעיל': 'jacket', 'נעליים': 'shoes', 'נעלי': 'shoes', 'תיק': 'bag', 'ארנק': 'wallet',
  'משקפיים': 'glasses', 'משקפי שמש': 'sunglasses', 'טבעת': 'ring', 'שרשרת': 'necklace', 'צמיד': 'bracelet', 'עגילים': 'earrings',
  'צעצועים': 'toys', 'צעצוע': 'toy', 'ילדים': 'kids', 'תינוק': 'baby', 'מטבח': 'kitchen', 'כוסות': 'cups', 'צלחות': 'plates', 'עיצוב הבית': 'home decor',
  'תאורה': 'lights', 'מנורה': 'lamp', 'איפור': 'makeup', 'בושם': 'perfume', 'שיער': 'hair', 'ציפורניים': 'nails', 'רכב': 'car', 'אופניים': 'bike',
  'ספורט': 'sports', 'קמפינג': 'camping', 'מחשב נייד': 'laptop', 'מחשב': 'computer', 'עכבר': 'mouse', 'מקלדת': 'keyboard', 'מצלמה': 'camera',
  'גברים': 'men', 'נשים': 'women', 'מתנה': 'gift', 'חתול': 'cat', 'כלב': 'dog'
};

// إزالة "ال" والحروف الملصوقة عشان القاموس يلاقي الكلمة
const variants = (w) => [w, w.replace(/^ال/, ''), w.replace(/^(و|ب|ل)ال/, ''), w.replace(/^ה/, ''), w.replace(/^ו/, '')];

function fromDict(q) {
  const whole = DICT[q];
  if (whole) return whole;
  const words = q.split(/\s+/).map((w) => {
    for (const v of variants(w)) if (DICT[v]) return DICT[v];
    return /^[\w-]+$/.test(w) ? w : '';
  }).filter(Boolean);
  return words.join(' ');
}

const clean = (s) => String(s || '').replace(/[^\w\s-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);

export async function toEnglish(env, q) {
  if (!HEBREW.test(q) && !ARABIC.test(q)) return q;
  if (env.AI) {
    try {
      const r = await env.AI.run('@cf/meta/m2m100-1.2b', { text: q, source_lang: HEBREW.test(q) ? 'hebrew' : 'arabic', target_lang: 'english' });
      const t = clean(r?.translated_text);
      if (t) return t;
    } catch { /* بنكمل بالقاموس */ }
  }
  return fromDict(q) || q;
}
