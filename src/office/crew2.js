// 100 موظف إضافي:
// - قسم علم النفس (20): كل واحد مسؤول عن مبدأ نفسي بيجذب الزبون، وبيفحص إذا مطبّق بالتطبيق
// - فريق المراجعة (80): كل مراجع إله حصة من المنتجات وبيفحصها كل يوم
// شغلهم الحقيقي في pipeline/squad.js

// [ar, he, en, female]
const NAMES = [
  ['علي', 'עלי', 'Ali', 0], ['أمل', 'אמל', 'Amal', 1], ['حسن', 'חסן', 'Hassan', 0], ['أسماء', 'אסמאא', 'Asma', 1],
  ['حسين', 'חוסיין', 'Hussein', 0], ['بيان', 'ביאן', 'Bayan', 1], ['مصطفى', 'מוסטפא', 'Mustafa', 0], ['داليا', 'דליה', 'Dalia', 1],
  ['إبراهيم', 'איברהים', 'Ibrahim', 0], ['دعاء', 'דועאא', 'Duaa', 1], ['إسماعيل', 'איסמאעיל', 'Ismail', 0], ['إيمان', 'אימאן', 'Eman', 1],
  ['يحيى', 'יחיא', 'Yahya', 0], ['فرح', 'פרח', 'Farah', 1], ['زكريا', 'זכריא', 'Zakaria', 0], ['فاطمة', 'פאטמה', 'Fatima', 1],
  ['سليمان', 'סולימאן', 'Suleiman', 0], ['حنين', 'חנין', 'Haneen', 1], ['داود', 'דאוד', 'Daoud', 0], ['إيناس', 'אינאס', 'Inas', 1],
  ['موسى', 'מוסא', 'Musa', 0], ['جود', "ג'וד", 'Joud', 1], ['عيسى', 'עיסא', 'Issa', 0], ['خلود', "ח'לוד", 'Kholoud', 1],
  ['ناصر', 'נאסר', 'Nasser', 0], ['لميس', 'למיס', 'Lamees', 1], ['جابر', "ג'אבר", 'Jaber', 0], ['لجين', "לוג'ין", 'Lujain', 1],
  ['شادي', 'שאדי', 'Shadi', 0], ['منار', 'מנאר', 'Manar', 1], ['رامز', 'ראמז', 'Ramez', 0], ['مرح', 'מרח', 'Marah', 1],
  ['فراس', 'פראס', 'Firas', 0], ['ندى', 'נדא', 'Nada', 1], ['مهند', 'מוהנד', 'Mohannad', 0], ['نجوى', "נג'וא", 'Najwa', 1],
  ['أمجد', "אמג'ד", 'Amjad', 0], ['نورة', 'נורה', 'Noura', 1], ['أيمن', 'איימן', 'Ayman', 0], ['علا', 'עולא', 'Ola', 1],
  ['أسامة', 'אוסאמה', 'Osama', 0], ['رهف', 'רהף', 'Rahaf', 1], ['حمزة', 'חמזה', 'Hamza', 0], ['رندة', 'רנדה', 'Randa', 1],
  ['خليل', "ח'ליל", 'Khalil', 0], ['رشا', 'רשא', 'Rasha', 1], ['جهاد', "ג'יהאד", 'Jihad', 0], ['رزان', 'רזאן', 'Razan', 1],
  ['مازن', 'מאזן', 'Mazen', 0], ['رقية', 'רוקיה', 'Ruqaya', 1], ['نزار', 'ניזאר', 'Nizar', 0], ['صفاء', 'צפאא', 'Safa', 1],
  ['ربيع', 'רביע', 'Rabih', 0], ['سماح', 'סמאח', 'Samah', 1], ['سميح', 'סמיח', 'Sameeh', 0], ['شهد', 'שהד', 'Shahd', 1],
  ['طاهر', 'טאהר', 'Taher', 0], ['سيرين', 'סירין', 'Sireen', 1], ['وسيم', 'וסים', 'Wassim', 0], ['سهى', 'סוהא', 'Suha', 1],
  ['يزن', 'יזן', 'Yazan', 0], ['تسنيم', 'תסנים', 'Tasneem', 1], ['زهير', 'זוהיר', 'Zuhair', 0], ['وفاء', 'ופאא', 'Wafaa', 1],
  ['عمار', 'עמאר', 'Ammar', 0], ['يارا', 'יארה', 'Yara', 1], ['بسام', 'בסאם', 'Bassam', 0], ['زينة', 'זינה', 'Zeina', 1],
  ['غسان', "ע'סאן", 'Ghassan', 0], ['عبير', 'עביר', 'Abeer', 1], ['حاتم', 'חאתם', 'Hatem', 0], ['أفنان', 'אפנאן', 'Afnan', 1],
  ['إيهاب', 'איהאב', 'Ihab', 0], ['آلاء', 'אלאא', 'Alaa', 1], ['كمال', 'כמאל', 'Kamal', 0], ['بتول', 'בתול', 'Batoul', 1],
  ['ليث', 'לית', 'Laith', 0], ['دنيا', 'דוניא', 'Dunia', 1], ['معتصم', 'מועתסם', 'Mutasem', 0], ['غدير', "ע'דיר", 'Ghadeer', 1],
  ['نديم', 'נדים', 'Nadim', 0], ['هديل', 'הדיל', 'Hadeel', 1], ['رفيق', 'רפיק', 'Rafiq', 0], ['جمانة', "ג'ומאנה", 'Jumana', 1],
  ['شكري', 'שוכרי', 'Shukri', 0], ['ليان', 'ליאן', 'Layan', 1], ['توفيق', 'תאופיק', 'Tawfiq', 0], ['ميساء', 'מייסאא', 'Maysa', 1],
  ['وجدي', "וג'די", 'Wajdi', 0], ['نوال', 'נואל', 'Nawal', 1], ['يامن', 'יאמן', 'Yamen', 0], ['رولا', 'רולא', 'Rola', 1],
  ['عادل', 'עאדל', 'Adel', 0], ['سلام', 'סלאם', 'Salam', 1], ['جواد', "ג'ואד", 'Jawad', 0], ['وئام', 'ויאם', 'Wiam', 1],
  ['فوزي', 'פאוזי', 'Fawzi', 0], ['هيام', 'היאם', 'Hiyam', 1], ['سعيد', 'סעיד', 'Saeed', 0], ['لمياء', 'למיאא', 'Lamya', 1]
];

// مبادئ علم النفس الشرائي: [id, ar job, he job, en job, ar role, he role, en role]
const PSYCH = [
  ['psychLead', 'رئيس قسم علم النفس', 'ראש מחלקת הפסיכולוגיה', 'Head of psychology', 'يتابع كل مبادئ الجذب ويقرر أيها مطبّق في التطبيق وأيها ناقص.', 'עוקב אחרי כל עקרונות המשיכה וקובע מה מיושם באפליקציה ומה חסר.', 'Tracks every attraction principle and decides what is applied in the app and what is missing.'],
  ['socialProof', 'خبير الدليل الاجتماعي', 'מומחה הוכחה חברתית', 'Social proof expert', 'الناس تشتري ما يشتريه غيرهم: يتأكد أن عدد المبيعات والتقييم ظاهر على المنتجات.', 'אנשים קונים מה שאחרים קונים: מוודא שמספר המכירות והדירוג מוצגים על המוצרים.', 'People buy what others buy: makes sure sales counts and ratings show on products.'],
  ['scarcity', 'خبير الندرة', 'מומחה מחסור', 'Scarcity expert', 'الشيء المحدود يصبح مرغوباً: يتابع أن عروض اليوم محدودة وواضحة.', 'מה שמוגבל הופך לנחשק: מוודא שמבצעי היום מוגבלים וברורים.', 'Limited things feel more desirable: makes sure today’s deals are limited and clear.'],
  ['urgency', 'خبير الاستعجال', 'מומחה דחיפות', 'Urgency expert', 'العدّاد التنازلي يدفع لاتخاذ القرار: يتأكد أن العدّاد يعمل على العروض.', 'שעון ספירה לאחור דוחף להחלטה: מוודא שהשעון עובד על המבצעים.', 'A countdown pushes people to decide: makes sure the timer runs on deals.'],
  ['anchoring', 'خبير الإرساء السعري', 'מומחה עיגון מחירים', 'Price anchoring expert', 'السعر القديم المشطوب يجعل السعر الجديد يبدو صفقة: يعدّ المنتجات التي تعرضه.', 'מחיר ישן מחוק גורם למחיר החדש להיראות כמו מציאה: סופר את המוצרים שמציגים אותו.', 'A crossed-out old price makes the new one feel like a bargain: counts products that show it.'],
  ['reciprocity', 'خبير المعاملة بالمثل', 'מומחה הדדיות', 'Reciprocity expert', 'عندما نعطي الزبون شيئاً مجاناً يرد الجميل: يتابع الأدوات المجانية مثل التذكير والعجلة.', 'כשנותנים ללקוח משהו בחינם הוא מחזיר טובה: עוקב אחרי כלים חינמיים כמו תזכורת וגלגל.', 'When customers get something free they give back: tracks free tools like reminders and the wheel.'],
  ['variableReward', 'خبير المكافأة المفاجئة', 'מומחה תגמול משתנה', 'Variable reward expert', 'المفاجأة تجعل الزبون يعود كل يوم: يتابع عجلة الحظ اليومية.', 'הפתעה גורמת ללקוח לחזור כל יום: עוקב אחרי גלגל המזל היומי.', 'Surprise brings customers back every day: tracks the daily lucky wheel.'],
  ['faces', 'خبير الوجوه والشعار', 'מומחה פנים ולוגו', 'Faces & logo expert', 'العين تنجذب للوجوه المبتسمة: يتأكد أن الشعار ودود ومبتسم.', 'העין נמשכת לפנים מחייכות: מוודא שהלוגו ידידותי ומחייך.', 'Eyes are drawn to smiling faces: makes sure the logo is friendly and smiling.'],
  ['choiceOverload', 'خبير تبسيط الاختيار', 'מומחה פישוט בחירה', 'Choice simplicity expert', 'كثرة الخيارات تُتعب الزبون: يتأكد أن كل قسم في الصفحة الرئيسية يعرض 3 أو 4 منتجات فقط.', 'יותר מדי אפשרויות מעייפות: מוודא שכל אזור בעמוד הבית מציג רק 3 או 4 מוצרים.', 'Too many choices tire people: makes sure each home section shows only 3 or 4 products.'],
  ['endowment', 'خبير الشعور بالملكية', 'מומחה תחושת בעלות', 'Ownership expert', 'ما نضعه في صندوقنا نشعر أنه لنا: يتابع صندوق الهدية والمفضلة.', 'מה ששמים בקופסה מרגיש כבר שלנו: עוקב אחרי קופסת המתנה והמועדפים.', 'What we put in our box feels like ours: tracks the gift box and favorites.'],
  ['commitment', 'خبير الالتزام', 'מומחה מחויבות', 'Commitment expert', 'خطوة صغيرة تقود لخطوة أكبر: يتابع سؤال الترحيب «لمن الهدية؟».', 'צעד קטן מוביל לצעד גדול: עוקב אחרי שאלת הפתיחה «למי המתנה?».', 'A small step leads to a bigger one: tracks the welcome question “who is the gift for?”.'],
  ['personalization', 'خبير التخصيص', 'מומחה התאמה אישית', 'Personalization expert', 'الزبون يحب ما يشعر أنه صُنع له: يتابع مساعد الهدايا واقتراحاته.', 'לקוח אוהב מה שמרגיש מותאם לו: עוקב אחרי עוזר המתנות וההמלצות.', 'Customers love what feels made for them: tracks the gift helper and its picks.'],
  ['lossAversion', 'خبير الخوف من الخسارة', 'מומחה שנאת הפסד', 'Loss aversion expert', 'الخوف من تفويت الفرصة أقوى من الرغبة بالربح: يتابع «نزل السعر» و«ينتهي العرض».', 'הפחד לפספס חזק מהרצון להרוויח: עוקב אחרי «המחיר ירד» ו«המבצע נגמר».', 'Fear of missing out beats the wish to gain: tracks “price dropped” and “deal ends”.'],
  ['bandwagon', 'خبير تأثير الجماعة', 'מומחה אפקט העדר', 'Bandwagon expert', 'الناس تتبع الأكثر شعبية: يتابع ترتيب الأكثر مبيعاً 🥇🥈🥉.', 'אנשים הולכים אחרי הפופולרי: עוקב אחרי דירוג רבי המכר 🥇🥈🥉.', 'People follow what is popular: tracks the best-seller ranking 🥇🥈🥉.'],
  ['charmPricing', 'خبير الأسعار الجذابة', 'מומחה מחירים מושכים', 'Charm pricing expert', 'السعر 99.90 يبدو أرخص من 100: يعدّ الأسعار التي تنتهي بشكل جذاب.', 'מחיר 99.90 נראה זול יותר מ-100: סופר מחירים שמסתיימים בצורה מושכת.', '99.90 feels cheaper than 100: counts prices with an attractive ending.'],
  ['microcopy', 'خبير الكلمات المقنعة', 'מומחה מילים משכנעות', 'Persuasive words expert', 'كلمة الزر تصنع الفرق: يتأكد أن الأزرار تبدأ بفعل واضح مثل «اشترِ» و«أضف».', 'המילה על הכפתור עושה את ההבדל: מוודא שהכפתורים מתחילים בפועל ברור כמו «קנו» ו«הוסיפו».', 'The button word makes the difference: makes sure buttons start with a clear verb like “Buy” and “Add”.'],
  ['habit', 'خبير بناء العادة', 'מומחה יצירת הרגלים', 'Habit expert', 'نريد أن يفتح الزبون التطبيق كل يوم: يتابع العجلة والتذكير وإشعار التثبيت.', 'רוצים שהלקוח יפתח כל יום: עוקב אחרי הגלגל, התזכורות והזמנה להתקנה.', 'We want customers to open the app daily: tracks the wheel, reminders and the install invite.'],
  ['trust', 'خبير إشارات الثقة', 'מומחה סימני אמון', 'Trust signals expert', 'الزبون يشتري ممن يثق به: يتابع صفحات «من نحن» والخصوصية وجملة الدفع الآمن.', 'לקוח קונה ממי שהוא סומך עליו: עוקב אחרי «אודות», פרטיות והודעת התשלום המאובטח.', 'Customers buy from those they trust: tracks About, Privacy and the secure payment note.'],
  ['storytelling', 'خبير القصة والعاطفة', 'מומחה סיפור ורגש', 'Story & emotion expert', 'الهدية مشاعر قبل أن تكون منتجاً: يعدّ المنتجات التي لها جملة عاطفية قصيرة.', 'מתנה היא רגש לפני שהיא מוצר: סופר מוצרים שיש להם משפט רגשי קצר.', 'A gift is a feeling before it is a product: counts products with a short emotional line.'],
  ['firstImpression', 'خبير الانطباع الأول', 'מומחה רושם ראשוני', 'First impression expert', 'أول 3 ثوانٍ تقرر كل شيء: يتأكد أن أول شاشة فيها شعار وعرض قوي وترحيب.', '3 השניות הראשונות קובעות הכל: מוודא שבמסך הראשון יש לוגו, מבצע חזק וברכה.', 'The first 3 seconds decide everything: makes sure the first screen has a logo, a strong deal and a welcome.']
];

const PSY_DEMO = {
  ar: 'أحلّل كيف يفكر الزبون...',
  he: { m: 'מנתח איך הלקוח חושב...', f: 'מנתחת איך הלקוח חושב...' },
  en: 'Analyzing how customers think...'
};
const SQUAD_TEXT = {
  ar: { job: (n) => `مراجعة المنتجات · الحصة ${n}`, role: { m: 'يراجع حصته من المنتجات كل يوم: الصور والسعر والتقييم والترجمة والرابط.', f: 'تراجع حصتها من المنتجات كل يوم: الصور والسعر والتقييم والترجمة والرابط.' }, demo: 'أراجع منتجاتي...' },
  he: { job: (n) => `בדיקת מוצרים · חלק ${n}`, role: { m: 'בודק כל יום את חלקו במוצרים: תמונות, מחיר, דירוג, תרגום וקישור.', f: 'בודקת כל יום את חלקה במוצרים: תמונות, מחיר, דירוג, תרגום וקישור.' }, demo: { m: 'בודק את המוצרים שלי...', f: 'בודקת את המוצרים שלי...' } },
  en: { job: (n) => `Product review · share ${n}`, role: { m: 'Reviews his share of products every day: photos, price, rating, translation and link.', f: 'Reviews her share of products every day: photos, price, rating, translation and link.' }, demo: 'Reviewing my products...' }
};

const SHIRTS = ['#EF4444', '#F97316', '#F59E0B', '#84CC16', '#10B981', '#14B8A6', '#06B6D4', '#3B82F6', '#6366F1', '#8B5CF6', '#D946EF', '#EC4899'];
const HAIRS = ['#151515', '#2B1B10', '#3A1E0A', '#4A2A12', '#1A1A1A', '#2A160A'];
const SKINS = ['#EFC49C', '#D9A074', '#C98E62', '#E8B48C', '#F2CBA8', '#DDA77E', '#D49B70'];
const lookOf = (i) => ({ shirt: SHIRTS[i % SHIRTS.length], hair: HAIRS[(i * 5) % HAIRS.length], skin: SKINS[(i * 3) % SKINS.length] });

export const SQUAD_SIZE = 80;
export const squadId = (n) => `rev${String(n).padStart(2, '0')}`;

const ROWS = [
  ...PSYCH.map((p, i) => ({ id: p[0], dept: 'psychology', person: NAMES[i], psych: p, n: i })),
  ...Array.from({ length: SQUAD_SIZE }, (_, i) => ({ id: squadId(i + 1), dept: 'squad', person: NAMES[PSYCH.length + i], squad: i + 1, n: PSYCH.length + i }))
];

export const CREW2_STAFF = ROWS.map((r) => ({ id: r.id, dept: r.dept, female: Boolean(r.person[3]), look: lookOf(r.n) }));
export const CREW2_DEPARTMENTS = ['psychology', 'squad'];

const LOGS = {
  ar: {
    'dept.psychology': 'قسم علم النفس وجذب الزبائن', 'dept.squad': 'فريق مراجعة المنتجات',
    'office.showAll': 'عرض الكل ({n})', 'office.showLess': 'عرض أقل',
    'log.psy.applied': '✅ مطبّق في التطبيق: {what}',
    'log.psy.count': '✅ مطبّق على {count} منتجات',
    'log.psy.missing': '💡 غير مطبّق بعد، وأقترح إضافته',
    'log.psy.lead': 'المبادئ المطبّقة: {done} من {total} 🧠',
    'log.squad.idle': 'لا توجد منتجات في حصتي بعد ⏳',
    'log.squad.ok': 'راجعت {count} منتجات، وكلها سليمة ✅',
    'log.squad.issues': 'راجعت {count} منتجات، و{bad} منها فيها مشكلة',
    'psy.what.countdown': 'عدّاد تنازلي على العروض', 'psy.what.wheel': 'عجلة الحظ اليومية', 'psy.what.logo': 'شعار مبتسم بوجه ودود',
    'psy.what.sections': '3–4 منتجات في كل قسم', 'psy.what.box': 'صندوق الهدية والمفضلة', 'psy.what.welcome': 'سؤال الترحيب «لمن الهدية؟»',
    'psy.what.advisor': 'مساعد الهدايا', 'psy.what.loss': '«نزل السعر» و«ينتهي خلال»', 'psy.what.rank': 'ترتيب الأكثر مبيعاً',
    'psy.what.buttons': 'أزرار تبدأ بفعل واضح', 'psy.what.habit': 'العجلة والتذكير ودعوة التثبيت', 'psy.what.trust': 'صفحات الثقة والدفع الآمن',
    'psy.what.free': 'تذكير بالمناسبات وعجلة مجانية', 'psy.what.first': 'شعار وعرض قوي وترحيب في أول شاشة', 'psy.what.limited': 'عروض اليوم فقط'
  },
  he: {
    'dept.psychology': 'מחלקת פסיכולוגיה ומשיכת לקוחות', 'dept.squad': 'צוות בדיקת מוצרים',
    'office.showAll': 'להציג הכל ({n})', 'office.showLess': 'להציג פחות',
    'log.psy.applied': '✅ מיושם באפליקציה: {what}',
    'log.psy.count': '✅ מיושם על {count} מוצרים',
    'log.psy.missing': '💡 עוד לא מיושם, ומומלץ להוסיף',
    'log.psy.lead': 'עקרונות מיושמים: {done} מתוך {total} 🧠',
    'log.squad.idle': 'עוד אין מוצרים בחלק שלי ⏳',
    'log.squad.ok': 'נבדקו {count} מוצרים, וכולם תקינים ✅',
    'log.squad.issues': 'נבדקו {count} מוצרים, וב-{bad} מהם יש בעיה',
    'psy.what.countdown': 'שעון ספירה לאחור על המבצעים', 'psy.what.wheel': 'גלגל המזל היומי', 'psy.what.logo': 'לוגו מחייך עם פנים ידידותיות',
    'psy.what.sections': '3–4 מוצרים בכל אזור', 'psy.what.box': 'קופסת המתנה והמועדפים', 'psy.what.welcome': 'שאלת הפתיחה «למי המתנה?»',
    'psy.what.advisor': 'עוזר המתנות', 'psy.what.loss': '«המחיר ירד» ו«מסתיים בעוד»', 'psy.what.rank': 'דירוג רבי המכר',
    'psy.what.buttons': 'כפתורים שמתחילים בפועל ברור', 'psy.what.habit': 'הגלגל, התזכורות וההזמנה להתקנה', 'psy.what.trust': 'עמודי אמון ותשלום מאובטח',
    'psy.what.free': 'תזכורות לאירועים וגלגל בחינם', 'psy.what.first': 'לוגו, מבצע חזק וברכה במסך הראשון', 'psy.what.limited': 'מבצעים להיום בלבד'
  },
  en: {
    'dept.psychology': 'Psychology & customer attraction', 'dept.squad': 'Product review team',
    'office.showAll': 'Show all ({n})', 'office.showLess': 'Show less',
    'log.psy.applied': '✅ Applied in the app: {what}',
    'log.psy.count': '✅ Applied on {count} products',
    'log.psy.missing': '💡 Not applied yet, I suggest adding it',
    'log.psy.lead': 'Principles applied: {done} of {total} 🧠',
    'log.squad.idle': 'No products in my share yet ⏳',
    'log.squad.ok': 'Reviewed {count} products, all fine ✅',
    'log.squad.issues': 'Reviewed {count} products, {bad} of them have a problem',
    'psy.what.countdown': 'a countdown on deals', 'psy.what.wheel': 'the daily lucky wheel', 'psy.what.logo': 'a smiling, friendly logo',
    'psy.what.sections': '3–4 products per section', 'psy.what.box': 'the gift box and favorites', 'psy.what.welcome': 'the welcome question “who is the gift for?”',
    'psy.what.advisor': 'the gift helper', 'psy.what.loss': '“price dropped” and “ends in”', 'psy.what.rank': 'the best-seller ranking',
    'psy.what.buttons': 'buttons that start with a clear verb', 'psy.what.habit': 'the wheel, reminders and install invite', 'psy.what.trust': 'trust pages and secure payment',
    'psy.what.free': 'free occasion reminders and wheel', 'psy.what.first': 'a logo, a strong deal and a welcome on the first screen', 'psy.what.limited': 'today-only deals'
  }
};

export function crew2Strings(lang) {
  const li = { ar: 0, he: 1, en: 2 }[lang];
  const out = { ...LOGS[lang] };
  for (const r of ROWS) {
    const female = Boolean(r.person[3]);
    const g = female ? 'f' : 'm';
    out[`emp.${r.id}.name`] = r.person[li];
    if (r.psych) {
      out[`emp.${r.id}.job`] = r.psych[1 + li];
      out[`emp.${r.id}.role`] = r.psych[4 + li];
      const d = PSY_DEMO[lang];
      out[`demo.${r.id}`] = typeof d === 'string' ? d : d[g];
    } else {
      const s = SQUAD_TEXT[lang];
      out[`emp.${r.id}.job`] = s.job(r.squad);
      out[`emp.${r.id}.role`] = s.role[g];
      out[`demo.${r.id}`] = typeof s.demo === 'string' ? s.demo : s.demo[g];
    }
  }
  return out;
}
