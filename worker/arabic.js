// =====================================================================
// العربي بكل أشكاله: لهجات (شامي، خليجي، مصري، مغربي)، وعربي بحروف إنجليزية ("sa3a" = ساعة)
// + قاموس متعلَّم: موظف البحث بيزيد عليه كلمات جديدة كل يوم (محفوظ بـ KV)
// =====================================================================

// كلمات لهجات → إنجليزي (بتنضاف لقاموس البحث)
export const DIALECT = {
  // أحذية
  'صباط': 'shoes', 'صبابيط': 'shoes', 'كندرة': 'shoes', 'كنادر': 'shoes', 'جزمة': 'shoes', 'جزم': 'shoes', 'بابوج': 'slippers', 'شحاطة': 'slippers', 'شحاطات': 'slippers',
  'نعال': 'slippers', 'زنوبة': 'flip flops', 'بلغة': 'slippers', 'سبرديلة': 'sneakers', 'سبادري': 'sneakers', 'كوتشي': 'sneakers', 'كوتشيات': 'sneakers', 'بوت': 'boots',
  // تلفونات
  'موبايل': 'phone', 'موبايلات': 'phones', 'تليفون': 'phone', 'تلفونات': 'phones', 'خلوي': 'phone', 'بلفون': 'phone', 'جراب': 'phone case', 'جرابات': 'phone cases',
  'كفرات': 'phone cases', 'سكرينة': 'screen protector', 'لزقة شاشة': 'screen protector', 'باور بنك': 'power bank', 'بطارية': 'battery', 'شاحنة': 'charger', 'ايربودز': 'earbuds',
  // ملابس
  'نضارة': 'sunglasses', 'نضارات': 'glasses', 'جنطة': 'bag', 'شنتة': 'bag', 'شنط': 'bags', 'جنط': 'bags', 'فانيلة': 'tank top', 'فنيلة': 'tank top', 'كنزة': 'sweater',
  'كنزات': 'sweaters', 'بلوفر': 'sweater', 'سويتر': 'sweater', 'هودي': 'hoodie', 'سروال': 'pants', 'بنطال': 'pants', 'بنطلونات': 'pants', 'جينز': 'jeans', 'شورت': 'shorts',
  'تنورة': 'skirt', 'جيبة': 'skirt', 'عباية': 'abaya', 'عبايات': 'abayas', 'جلابية': 'kaftan', 'جلابيه': 'kaftan', 'دشداشة': 'thobe', 'ثوب': 'thobe', 'شماغ': 'shemagh',
  'طاقية': 'hat', 'طاقيه': 'hat', 'برنيطة': 'hat', 'كاب': 'cap', 'شال': 'scarf', 'لفحة': 'scarf', 'حجاب': 'hijab', 'إيشارب': 'scarf', 'ايشارب': 'scarf', 'بيجامة': 'pajamas',
  'بيجاما': 'pajamas', 'كلسات': 'socks', 'جرابات رجلين': 'socks', 'شرابات': 'socks', 'شراب': 'socks', 'كلسون': 'underwear', 'ستيان': 'bra', 'مايوه': 'swimsuit', 'بدلة': 'suit',
  'جاكيتة': 'jacket', 'جاكت': 'jacket', 'جكيت': 'jacket', 'معطف شتوي': 'winter coat', 'بالطو': 'coat', 'كبوت': 'coat', 'قفازات': 'gloves', 'كفوف': 'gloves', 'حزام': 'belt', 'قشاط': 'belt',
  // إكسسوارات
  'محبس': 'ring', 'دبلة': 'ring', 'سنسال': 'necklace', 'سنسلة': 'necklace', 'تعليقة': 'pendant', 'اسواره': 'bracelet', 'إسوارة': 'bracelet', 'غوايش': 'bangles', 'حلق اذن': 'earrings',
  'تراكي': 'earrings', 'خلخال': 'anklet', 'ساعه': 'watch', 'ساعة يد': 'wrist watch', 'ميدالية': 'keychain', 'ميداليه': 'keychain', 'جزدان': 'wallet', 'جزدان نسائي': 'women wallet',
  // بيت ومطبخ
  'حلة': 'pot', 'قدر': 'pot', 'طاسة': 'pan', 'صينية': 'tray', 'ابريق': 'kettle', 'غلاية': 'kettle', 'كاسة': 'cup', 'فنجان': 'coffee cup', 'فناجين': 'coffee cups', 'ملاعق': 'spoons',
  'شوك': 'forks', 'معلقة': 'spoon', 'ملعقة': 'spoon', 'وسادة': 'pillow', 'مخدات': 'pillows', 'شرشف': 'bed sheet', 'ملاية': 'bed sheet', 'ملاءة': 'bed sheet', 'بطانية': 'blanket',
  'لحاف': 'quilt', 'برادي': 'curtains', 'موكيت': 'carpet', 'زولية': 'rug', 'ثريا': 'chandelier', 'نجفة': 'chandelier', 'أباجورة': 'table lamp', 'اباجورة': 'table lamp', 'شمعة': 'candle',
  'مزهرية': 'vase', 'فازة': 'vase', 'مراية': 'mirror', 'مرآة': 'mirror', 'ساعة حيط': 'wall clock', 'ساعة حائط': 'wall clock', 'مكنسة': 'vacuum cleaner', 'خلاط': 'blender', 'محمصة': 'toaster',
  'قلاية هوائية': 'air fryer', 'مكواة': 'iron', 'مروحة': 'fan', 'دفاية': 'heater', 'سخان': 'heater', 'ترمس': 'thermos', 'مطارة': 'water bottle', 'شنطة اكل': 'lunch bag',
  // جمال
  'روج': 'lipstick', 'احمر شفايف': 'lipstick', 'أحمر شفاه': 'lipstick', 'كحل': 'eyeliner', 'ماسكرا': 'mascara', 'رموش': 'eyelashes', 'فرشاية': 'brush', 'فرشاة': 'brush', 'مشط': 'comb',
  'سشوار': 'hair dryer', 'استشوار': 'hair dryer', 'مكواة شعر': 'hair straightener', 'بكلة': 'hair clip', 'توكة': 'hair clip', 'ربطة شعر': 'hair tie', 'مناكير': 'nail polish', 'طلاء اظافر': 'nail polish',
  'كريم': 'cream', 'ماكينة حلاقة': 'shaver', 'شفرة': 'razor',
  // أطفال وألعاب
  'العاب اطفال': 'kids toys', 'دمية': 'doll', 'دبدوب': 'teddy bear', 'لعبة بنات': 'girls toy', 'لعبة ولاد': 'boys toy', 'تركيب': 'building blocks', 'ليجو': 'building blocks', 'بزاز': 'pacifier',
  'حفاضات': 'diapers', 'بامبرز': 'diapers', 'عربايه': 'stroller', 'عرباية': 'stroller', 'كرسي سيارة': 'car seat', 'مريلة': 'bib', 'سرير بيبي': 'baby crib',
  // سيارة وعدة
  'عدة سيارة': 'car tools', 'معطر سيارة': 'car air freshener', 'كفرات سيارة': 'car seat covers', 'غطا سيارة': 'car cover', 'شاحن سيارة': 'car charger', 'زامور': 'horn', 'طرمبة': 'pump',
  'منفاخ': 'air pump', 'مفك براغي': 'screwdriver', 'شنيور': 'drill', 'مطرقة': 'hammer', 'شاكوش': 'hammer', 'زرادية': 'pliers', 'كماشة': 'pliers', 'متر': 'tape measure', 'لحام': 'soldering',
  // صفات وكلمات عامة بلهجات
  'كبيرة': 'large', 'صغيرة': 'small', 'زغير': 'small', 'زغيرة': 'small', 'رخيص': 'cheap', 'رخيصة': 'cheap', 'حلو': 'cute', 'حلوة': 'cute', 'جديد': 'new', 'شتوي': 'winter', 'صيفي': 'summer',
  'للبنات': 'girls', 'للولاد': 'boys', 'للرجال': 'men', 'للنساء': 'women', 'للستات': 'women', 'ستاتي': 'women', 'حريمي': 'women', 'رجالي ': 'men', 'نسواني': 'women', 'زلامي': 'men',
  'بيج': 'beige', 'رمادي': 'gray', 'سكني': 'gray', 'بني': 'brown', 'كحلي': 'navy', 'برتقالي': 'orange', 'خمري': 'burgundy', 'نبيتي': 'burgundy', 'تركواز': 'turquoise'
};

// عربي بحروف إنجليزية (عربيزي / فرانكو) → إنجليزي
export const ARABIZI = {
  sa3a: 'watch', sa3ah: 'watch', sa3at: 'watches', saa3a: 'watch', sa3a7: 'watch',
  jawal: 'phone', jawwal: 'phone', mobile: 'phone', mobail: 'phone', tilifon: 'phone', telefon: 'phone', talafon: 'phone', tlifon: 'phone', khelwi: 'phone', '5elwi': 'phone',
  kfar: 'phone case', kafar: 'phone case', cover: 'phone case', jrab: 'phone case', jirab: 'phone case', sha7en: 'charger', shahen: 'charger', sha7in: 'charger', shahin: 'charger', kabel: 'cable', kable: 'cable',
  sama3at: 'headphones', sama3a: 'earphones', samaat: 'headphones', sama3at_bluetooth: 'bluetooth earbuds',
  shanta: 'bag', shante: 'bag', shanteh: 'bag', shanta2: 'bag', jinta: 'bag', janta: 'bag', '7a2ibe': 'bag', ha2ibe: 'bag', mahfaze: 'wallet', ma7faze: 'wallet', ma7fatha: 'wallet', jizdan: 'wallet', jezdan: 'wallet',
  fustan: 'dress', fostan: 'dress', fustaan: 'dress', fasatin: 'dresses', fasateen: 'dresses', '2amis': 'shirt', amis: 'shirt', amees: 'shirt', qamis: 'shirt', blouza: 'blouse', blouze: 'blouse',
  bantalon: 'pants', bantaloon: 'pants', bantalun: 'pants', sirwal: 'pants', jeans: 'jeans', jakeet: 'jacket', jakete: 'jacket', jaket: 'jacket', kanze: 'sweater', kanzeh: 'sweater', kanzi: 'sweater',
  hoodie: 'hoodie', tishirt: 't-shirt', tshirt: 't-shirt', '3abaya': 'abaya', abaya: 'abaya', '7ijab': 'hijab', hijab: 'hijab', shal: 'scarf', ta2iye: 'hat', ta2iyeh: 'hat', taqiya: 'hat', kalsat: 'socks', bijama: 'pajamas',
  kundara: 'shoes', kondara: 'shoes', kandara: 'shoes', sabbat: 'shoes', sbat: 'shoes', sabat: 'shoes', jazma: 'shoes', gazma: 'shoes', '7itha2': 'shoes', hitha2: 'shoes', shi7ata: 'slippers', shihata: 'slippers', shibshib: 'slippers', boot: 'boots',
  nadara: 'sunglasses', nadarat: 'glasses', naddara: 'sunglasses', nathara: 'sunglasses', '5atem': 'ring', khatem: 'ring', khatim: 'ring', ma7bas: 'ring', mahbas: 'ring', silsle: 'necklace', silsila: 'necklace', sinsal: 'necklace',
  eswara: 'bracelet', iswara: 'bracelet', swara: 'bracelet', aswara: 'bracelet', '7ala2': 'earrings', halak: 'earrings', '7alak': 'earrings', '7ala': 'earrings', '3o2d': 'necklace', '3i2d': 'necklace',
  '3otr': 'perfume', '3tr': 'perfume', '3itr': 'perfume', otr: 'perfume', parfan: 'perfume', mekyaj: 'makeup', mikyaj: 'makeup', makiyaj: 'makeup', rouge: 'lipstick', ro2: 'lipstick', ki7l: 'eyeliner', kohl: 'eyeliner',
  sha3r: 'hair', '2a6afer': 'nails', athafer: 'nails', '6ala2': 'nail polish', seshwar: 'hair dryer', sishwar: 'hair dryer', estshwar: 'hair dryer', mosht: 'comb', mesh6: 'comb',
  al3ab: 'toys', l3ab: 'toys', '2l3ab': 'toys', lo3be: 'toy', lo3beh: 'toy', lu3ba: 'toy', atfal: 'kids', a6fal: 'kids', '2atfal': 'kids', wlad: 'boys', wled: 'boys', awlad: 'boys', banat: 'girls', bnat: 'girls', baby: 'baby', bebe: 'baby',
  dabdoob: 'teddy bear', dabdub: 'teddy bear', domya: 'doll', dumye: 'doll', '3arabaye': 'stroller', '3arabiye': 'stroller',
  matbakh: 'kitchen', mat3am: 'kitchen', matba5: 'kitchen', mtba5: 'kitchen', kasat: 'cups', kase: 'cup', kase7: 'cup', sa7on: 'plates', s7oon: 'plates', '6anjara': 'pot', tanjara: 'pot', ma2laye: 'pan', makla: 'pan',
  ebri2: 'kettle', ibri2: 'kettle', fenjan: 'coffee cup', finjan: 'coffee cup', m5adde: 'pillow', mkhadde: 'pillow', mkhadda: 'pillow', '7aram': 'blanket', haram: 'blanket', bardaye: 'curtain', sitara: 'curtain',
  sajjade: 'rug', sajade: 'rug', lamba: 'lamp', lambe: 'lamp', daw: 'light', '9aw': 'light', ithaa: 'lights', mraye: 'mirror', mraya: 'mirror', mirwa7a: 'fan', marwaha: 'fan', mirwa7: 'fan', ma2las: 'scissors', mi2a9: 'scissors',
  sayyara: 'car', sayara: 'car', siyara: 'car', sayyare: 'car', '3arabiyye': 'car', '3arabeya': 'car', mo3a6er: 'air freshener', '3eddeh': 'tools', '3idde': 'tools', '3oddeh': 'tools', '3ide': 'tools', dril: 'drill', shnyor: 'drill',
  kamera: 'camera', camira: 'camera', labtop: 'laptop', laptob: 'laptop', kombyuter: 'computer', computer: 'computer', maws: 'mouse', kibord: 'keyboard', tablet: 'tablet', ipad: 'tablet', sha6e: 'screen protector',
  rjali: 'men', rijali: 'men', rjale: 'men', zlami: 'men', nisa2i: 'women', nisai: 'women', nisaee: 'women', nswani: 'women', setati: 'women', '7arimi': 'women', '7arime': 'women',
  hadiye: 'gift', hadiyeh: 'gift', hdiye: 'gift', hdiyeh: 'gift', hdaya: 'gifts',
  emmi: 'for mom', immi: 'for mom', ummi: 'for mom', mama: 'for mom', '2emmi': 'for mom', abui: 'for dad', abuy: 'for dad', baba: 'for dad', '2abui': 'for dad',
  zawjti: 'for wife', marti: 'for wife', mrati: 'for wife', jozi: 'for husband', zawji: 'for husband', ibni: 'for son', binti: 'for daughter', ukhti: 'for sister', akhui: 'for brother', a5ui: 'for brother', sa7bti: 'for girlfriend', '7abibti': 'for girlfriend', habibti: 'for girlfriend', hadiyye: 'gift', hadiya: 'gift', hadaya: 'gifts', '2ota': 'cat', '2otta': 'cat', bsse: 'cat', biss: 'cat', kalb: 'dog', kaleb: 'dog',
  abyad: 'white', abyad2: 'white', abyed: 'white', aswad: 'black', aswed: 'black', a7mar: 'red', ahmar: 'red', azra2: 'blue', azraq: 'blue', a5dar: 'green', akhdar: 'green', zahri: 'pink', wardi: 'pink',
  asfar: 'yellow', a9far: 'yellow', banafsaji: 'purple', mov: 'purple', dahabi: 'gold', thahabi: 'gold', fiddi: 'silver', fe22i: 'silver', fadi: 'silver', bni: 'brown', binni: 'brown', rmadi: 'gray', ramadi: 'gray', kohli: 'navy', beige: 'beige',
  sghir: 'small', zghir: 'small', z8ir: 'small', zgher: 'small', sa8ir: 'small', kbir: 'large', kber: 'large', kabir: 'large', '5afif': 'light', ra5ees: 'cheap', rakhis: 'cheap', '7elo': 'cute', helo: 'cute', '7ilwe': 'cute',
  lasilki: 'wireless', 'la-silki': 'wireless', blutooth: 'bluetooth', bluetooth: 'bluetooth', kahraba2i: 'electric', kahrabai: 'electric', thaki: 'smart', zaki: 'smart', shitawi: 'winter', shatawi: 'winter', sayfi: 'summer', seifi: 'summer',
  '3ala': '', '3l': '', la: '', lal: '', lel: '', ma3: 'with', w: '', o: '', bdi: '', biddi: '', badi: '', '3ayez': '', '3awz': '', abghi: '', abi: '', wa7ad: '', wa7de: '', shi: '', eshi: '', ishi: ''
};

// عربي حروف إنجليزية: أرقام بنص الكلمة (3=ع، 7=ح، 2=ء، 5=خ، 6=ط، 9=ص، 8=ق) أو كلمة معروفة
const ARABIZI_DIGIT = /[a-z][2356789]|[2356789][a-z]/i;
export function isArabizi(q) {
  const s = String(q || '').toLowerCase().trim();
  if (!s || /[^\x20-\x7E]/.test(s)) return false;
  const words = s.split(/\s+/);
  return words.some((w) => ARABIZI_DIGIT.test(w) && !/^\d+(gb|tb|mm|cm|w|v|mah|k|pcs|pc|g|kg|m|l|ml|x)$/i.test(w) && !/^(5g|4g|3g|2in1|3in1|ps5|ps4|mp3|mp4|a4|a5|usb3|m2|h7|t9|g7)$/i.test(w))
    || words.filter((w) => Object.prototype.hasOwnProperty.call(ARABIZI, w) && !ENGLISH_TOO.has(w)).length >= Math.max(1, Math.ceil(words.length / 2));
}
// كلمات عربيزي هي كمان كلمات إنجليزية عادية — ما بتكفي لحالها لنقرّر إنه عربيزي
const ENGLISH_TOO = new Set(['mobile', 'cover', 'jeans', 'hoodie', 'tshirt', 'abaya', 'hijab', 'boot', 'baby', 'computer', 'tablet', 'ipad', 'bluetooth', 'beige', 'la', 'w', 'o', 'rouge', 'kohl']);

// ترجمة عربيزي → إنجليزي. complete=true إذا كل كلمة انفهمت
export function arabiziToEnglish(q) {
  const out = []; let known = 0;
  const words = String(q || '').toLowerCase().replace(/[^\w\s-]/g, ' ').split(/\s+/).filter(Boolean);
  for (const w of words) {
    const learnedHit = learned[w];
    if (learnedHit !== undefined) { if (learnedHit) out.push(learnedHit); known++; continue; }
    if (Object.prototype.hasOwnProperty.call(ARABIZI, w)) { if (ARABIZI[w]) out.push(ARABIZI[w]); known++; continue; }
    if (/^\d+$/.test(w) || (!ARABIZI_DIGIT.test(w) && /^[a-z-]+$/.test(w) && w.length > 2)) { out.push(w); known++; continue; } // كلمة إنجليزية أو رقم
    out.push(w);
  }
  // بالعربي الصفة بعد الاسم ("fustan a7mar")، بالإنجليزي قبله ("red dress")
  const adj = out.filter((w) => ADJ.has(w)); const rest = out.filter((w) => !ADJ.has(w));
  return { words: [...adj, ...rest].join(' ').replace(/\s+/g, ' ').trim(), complete: known === words.length && out.length > 0 };
}

const ADJ = new Set(['white', 'black', 'red', 'blue', 'green', 'pink', 'yellow', 'purple', 'gold', 'silver', 'brown', 'gray', 'navy', 'beige', 'small', 'large', 'cheap', 'cute', 'light', 'men', 'women', 'girls', 'boys', 'kids', 'baby', 'wireless', 'bluetooth', 'electric', 'smart', 'winter', 'summer']);

// توحيد الكتابة العربية: أ/إ/آ ← ا، ى ← ي، ة ← ه، بدون تشكيل وتطويل
export const normalizeArabic = (s) => String(s || '').replace(/[ً-ْـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');

// القاموس المتعلَّم (موظف البحث بيعبّيه كل يوم): كلمة/جملة → إنجليزي. محفوظ بـ KV تحت dict:learned
export let learned = {};
let learnedAt = 0;
export async function loadLearned(env) {
  if (!env?.ORDERS || Date.now() - learnedAt < 10 * 60_000) return learned;
  learnedAt = Date.now();
  try { const d = await env.ORDERS.get('dict:learned', 'json'); if (d && typeof d === 'object') learned = d; } catch { /* بنكمّل بالقديم */ }
  return learned;
}
export function setLearnedForTest(d) { learned = d || {}; learnedAt = Date.now(); }
