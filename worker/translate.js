// ترجمة كلمة البحث للإنجليزي (علي إكسبريس بيفهم الإنجليزي أحسن)
// أولاً: ذكاء Cloudflare الاصطناعي (مجاني). إذا مش متوفر: قاموس كلمات التسوق الشائعة.

import { DIALECT, isArabizi, arabiziToEnglish, normalizeArabic, learned } from './arabic.js';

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
  'ספורט': 'sports', 'קמפינג': 'camping', 'מחשב נייד': 'laptop', 'מחשב': 'laptop computer', 'עכבר': 'mouse', 'מקלדת': 'keyboard', 'מצלמה': 'camera',
  'גברים': 'men', 'נשים': 'women', 'מתנה': 'gift', 'חתול': 'cat', 'כלב': 'dog',
  // עברית — עוד מילים נפוצות (גיבוי כשהבינה המלאכותית לא זמינה)
  'כרטיס': 'card', 'כרטיס זיכרון': 'memory card', 'זיכרון': 'memory', 'דיסק': 'disk', 'דיסק און קי': 'usb flash drive', 'דיסק קשיח': 'hard drive', 'כונן': 'drive',
  'מסך': 'monitor', 'טלוויזיה': 'tv', 'שלט': 'remote control', 'רמקול': 'speaker', 'מיקרופון': 'microphone', 'נתב': 'router', 'מגן מסך': 'screen protector',
  'סוללה': 'battery', 'מטען נייד': 'power bank', 'שעון חכם': 'smart watch', 'אוזניות אלחוטיות': 'wireless earbuds', 'טאבלט': 'tablet', 'מדפסת': 'printer',
  'רחפן': 'drone', 'קונסולה': 'game console', 'שלט משחק': 'gamepad', 'משחק': 'game', 'פאזל': 'puzzle', 'בובה': 'doll', 'לגו': 'building blocks', 'מכונית': 'car toy',
  'חולצת': 'shirt', 'טישרט': 't-shirt', 'סווטשירט': 'hoodie', 'קפוצון': 'hoodie', 'ג׳ינס': 'jeans', 'גינס': 'jeans', 'חצאית': 'skirt', 'פיג׳מה': 'pajamas', 'גרביים': 'socks',
  'תחתונים': 'underwear', 'בגד ים': 'swimsuit', 'כובע': 'hat', 'צעיף': 'scarf', 'כפפות': 'gloves', 'חגורה': 'belt', 'סנדלים': 'sandals', 'כפכפים': 'slippers', 'מגפיים': 'boots',
  'תכשיטים': 'jewelry', 'שעונים': 'watches', 'מברשת': 'brush', 'מסרק': 'comb', 'מייבש שיער': 'hair dryer', 'מחליק שיער': 'hair straightener', 'מכונת גילוח': 'shaver', 'קרם': 'cream',
  'שפתון': 'lipstick', 'לק': 'nail polish', 'ריסים': 'eyelashes', 'מראה': 'mirror', 'מגבת': 'towel', 'סדין': 'bed sheet', 'כרית': 'pillow', 'שמיכה': 'blanket', 'וילון': 'curtain',
  'שטיח': 'rug', 'מדבקות': 'stickers', 'מדף': 'shelf', 'ארגונית': 'organizer', 'קופסה': 'box', 'בקבוק': 'bottle', 'ספל': 'mug', 'סיר': 'pot', 'מחבת': 'pan', 'סכין': 'knife',
  'כלים': 'tools', 'מברגה': 'drill', 'מברג': 'screwdriver', 'פנס': 'flashlight', 'לד': 'led', 'נורה': 'bulb', 'שרשרת אורות': 'string lights', 'מצלמת אבטחה': 'security camera',
  'מחזיק': 'holder', 'מחזיק לטלפון': 'phone holder', 'מעמד': 'stand', 'תושבת': 'mount', 'מצלמת רכב': 'dash cam', 'כיסוי למושב': 'seat cover', 'מטהר אוויר': 'air purifier',
  'אוהל': 'tent', 'תרמיל': 'backpack', 'מזוודה': 'suitcase', 'משקולות': 'dumbbells', 'יוגה': 'yoga', 'כדור': 'ball', 'אופניים חשמליים': 'electric bike', 'קורקינט': 'scooter',
  'עגלה': 'stroller', 'מוצץ': 'pacifier', 'בקבוק לתינוק': 'baby bottle', 'קולר': 'collar', 'רצועה': 'leash', 'מיטה לכלב': 'dog bed', 'אקווריום': 'aquarium',
  'לבן': 'white', 'שחור': 'black', 'אדום': 'red', 'כחול': 'blue', 'ירוק': 'green', 'ורוד': 'pink', 'צהוב': 'yellow', 'סגול': 'purple', 'זהב': 'gold', 'כסף': 'silver',
  'קטן': 'small', 'גדול': 'large', 'אלחוטי': 'wireless', 'חשמלי': 'electric', 'נייד': 'portable', 'חכם': 'smart', 'עמיד למים': 'waterproof', 'ילדה': 'girl', 'ילד': 'boy',
  'שעון יד': 'wrist watch', 'לגבר': 'men', 'לגברים': 'men', 'גבר': 'men', 'לאישה': 'women', 'לנשים': 'women', 'אישה': 'women', 'לילד': 'kids', 'לילדה': 'girls', 'לתינוק': 'baby',
  'לרכב': 'car', 'לבית': 'home', 'למטבח': 'kitchen', 'לטלפון': 'phone', 'למחשב': 'computer', 'מתנה לאישה': 'gift for women', 'מתנה לגבר': 'gift for men',
  'رجالي': 'men', 'للرجال': 'men', 'نسائي': 'women', 'للنساء': 'women', 'للاطفال': 'kids', 'للأطفال': 'kids', 'للسيارة': 'car', 'للبيت': 'home', 'للمطبخ': 'kitchen', 'ساعة يد': 'wrist watch',
  // أسماء أجهزة بالحروف العربية/العبرية
  'ايفون': 'iphone', 'آيفون': 'iphone', 'ايباد': 'ipad', 'آيباد': 'ipad', 'سامسونج': 'samsung', 'سامسونغ': 'samsung', 'شاومي': 'xiaomi', 'هواوي': 'huawei', 'ريدمي': 'redmi',
  'ماك بوك': 'macbook', 'ايربود': 'airpods case', 'ساعة ابل': 'apple watch band', 'بلايستيشن 5': 'ps5', 'اكس بوكس': 'xbox', 'نينتندو': 'nintendo switch',
  'איפון': 'iphone', 'אייפון': 'iphone', 'אייפד': 'ipad', 'סמסונג': 'samsung', 'שיאומי': 'xiaomi', 'וואווי': 'huawei', 'מקבוק': 'macbook', 'איירפודס': 'airpods case',
  'אפל ווטש': 'apple watch band', 'פלייסטיישן': 'ps5', 'אקסבוקס': 'xbox', 'נינטנדו': 'nintendo switch', 'גלקסי': 'galaxy',
  // عربي — كلمات زيادة
  'كرت': 'card', 'بطاقة': 'card', 'كرت ذاكرة': 'memory card', 'ذاكرة': 'memory', 'فلاشة': 'usb flash drive', 'هارد': 'hard drive', 'هارديسك': 'hard drive', 'شاشة': 'monitor',
  'تلفزيون': 'tv', 'ريموت': 'remote control', 'سبيكر': 'speaker', 'مايك': 'microphone', 'راوتر': 'router', 'لزقة شاشة': 'screen protector', 'بطارية': 'battery',
  'باور بنك': 'power bank', 'ساعة ذكية': 'smart watch', 'ايربودز': 'wireless earbuds', 'طابعة': 'printer', 'درون': 'drone', 'بلايستيشن': 'game console', 'يد تحكم': 'gamepad',
  'بازل': 'puzzle', 'دمية': 'doll', 'ليجو': 'building blocks', 'تيشيرت': 't-shirt', 'هودي': 'hoodie', 'جينز': 'jeans', 'تنورة': 'skirt', 'بيجاما': 'pajamas', 'جرابات': 'socks',
  'كلسات': 'socks', 'ملابس داخلية': 'underwear', 'مايوه': 'swimsuit', 'طاقية': 'hat', 'قبعة': 'hat', 'شال': 'scarf', 'كفوف': 'gloves', 'قشاط': 'belt', 'حزام': 'belt',
  'شبشب': 'slippers', 'مجوهرات': 'jewelry', 'فرشاة': 'brush', 'مشط': 'comb', 'سشوار': 'hair dryer', 'مكواة شعر': 'hair straightener', 'ماكينة حلاقة': 'shaver', 'كريم': 'cream',
  'احمر شفاه': 'lipstick', 'روج': 'lipstick', 'مناكير': 'nail polish', 'رموش': 'eyelashes', 'مراية': 'mirror', 'منشفة': 'towel', 'شرشف': 'bed sheet', 'مخدة': 'pillow',
  'حرام': 'blanket', 'برداية': 'curtain', 'ستارة': 'curtain', 'سجادة': 'rug', 'ستيكر': 'stickers', 'رف': 'shelf', 'منظم': 'organizer', 'علبة': 'box', 'قنينة': 'bottle',
  'مطرة': 'bottle', 'كوب': 'mug', 'طنجرة': 'pot', 'مقلاة': 'pan', 'سكين': 'knife', 'عدة': 'tools', 'ادوات': 'tools', 'دريل': 'drill', 'مفك': 'screwdriver', 'كشاف': 'flashlight',
  'ليد': 'led', 'لمبات': 'bulbs', 'كاميرا مراقبة': 'security camera', 'حامل': 'holder', 'حامل جوال': 'phone holder', 'ستاند': 'stand', 'كاميرا سيارة': 'dash cam',
  'خيمة': 'tent', 'شنطة ظهر': 'backpack', 'شنطة سفر': 'suitcase', 'دمبل': 'dumbbells', 'يوغا': 'yoga', 'طابة': 'ball', 'كرة': 'ball', 'سكوتر': 'scooter', 'عربة اطفال': 'stroller',
  'مصاصة': 'pacifier', 'رضاعة': 'baby bottle', 'طوق': 'collar', 'ابيض': 'white', 'أبيض': 'white', 'اسود': 'black', 'أسود': 'black', 'احمر': 'red', 'أحمر': 'red', 'ازرق': 'blue',
  'أزرق': 'blue', 'اخضر': 'green', 'أخضر': 'green', 'زهري': 'pink', 'اصفر': 'yellow', 'أصفر': 'yellow', 'بنفسجي': 'purple', 'ذهبي': 'gold', 'فضي': 'silver',
  'صغير': 'small', 'كبير': 'large', 'لاسلكي': 'wireless', 'بلوتوث': 'bluetooth', 'كهربائي': 'electric', 'ذكي': 'smart', 'ضد الماء': 'waterproof', 'بنات': 'girls', 'ولاد': 'boys', 'اولاد': 'boys'
};

// لهجات (شامي، خليجي، مصري، مغربي) بتنضاف للقاموس، وكل كلمة بتنحفظ كمان بكتابة موحّدة (أ/ا، ة/ه، ى/ي)
for (const [k, v] of Object.entries(DIALECT)) if (!DICT[k.trim()]) DICT[k.trim()] = v;
for (const k of Object.keys(DICT)) { const n = normalizeArabic(k); if (!DICT[n]) DICT[n] = DICT[k]; }
// القاموس المتعلَّم (موظف البحث) أولاً، بعدين القاموس الثابت
const look = (w) => learned[w] || learned[normalizeArabic(w)] || DICT[w];

// إزالة "ال" والحروف الملصوقة عشان القاموس يلاقي الكلمة
const variants0 = (w) => [w, w.replace(/^ال/, ''), w.replace(/^(و|ب|ل|ف|ك)ال/, ''), w.replace(/^لل/, ''), w.replace(/^ה/, ''), w.replace(/^ו/, ''), w.replace(/^ל/, '')];
const variants = (w) => { const v = variants0(w); return [...v, ...v.map(normalizeArabic)]; };

function fromDict(q) {
  const whole = look(q);
  if (whole) return whole;
  const parts = q.split(/\s+/);
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    // عبارة من كلمتين أولاً ("כרטיס זיכרון" = memory card)، وبعدين كلمة كلمة
    const two = i + 1 < parts.length ? `${parts[i]} ${parts[i + 1]}` : '';
    const hit2 = two && variants(two).map(look).find(Boolean);
    if (hit2) { out.push(hit2); i++; continue; }
    const w = parts[i];
    const hit = variants(w).map(look).find(Boolean);
    if (hit) out.push(hit); else if (/^[\w-]+$/.test(w)) out.push(w);
  }
  return out.join(' ');
}

// ترجمة فورية بالقاموس بس (بدون ذكاء): complete=true إذا كل كلمة انفهمت
export function quickEnglish(q) {
  if (learned[q.toLowerCase().trim()]) return { words: learned[q.toLowerCase().trim()], complete: true };
  if (isArabizi(q)) return arabiziToEnglish(q); // "sa3a" ← ساعة ← watch
  if (!HEBREW.test(q) && !ARABIC.test(q)) return { words: q, complete: true };
  const words = fromDict(q);
  const parts = q.split(/\s+/);
  let known = 0;
  for (let i = 0; i < parts.length; i++) {
    const two = i + 1 < parts.length ? `${parts[i]} ${parts[i + 1]}` : '';
    if (two && variants(two).some((v) => look(v))) { known += 2; i++; continue; }
    if (variants(parts[i]).some((v) => look(v)) || /^[\w-]+$/.test(parts[i])) known++;
  }
  return { words, complete: Boolean(look(q)) || (known === parts.length && Boolean(words)) };
}

const clean = (s) => String(s || '').replace(/[^\w\s-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);

export async function toEnglish(env, q) {
  if (isArabizi(q)) return arabiziToEnglish(q).words || q;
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
