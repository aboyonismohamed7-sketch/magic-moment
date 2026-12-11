// 200 موظف للبيع المباشر (دروبشيبينغ):
// - قسم الطلبيات (20): كل واحد مسؤول عن جزء من دورة الطلبية
// - فريق التسعير (90): المنتجات متقسّمة عليهم، وكل واحد بيفحص أسعار حصته
// - فريق خدمة الزبائن (90): الطلبيات متقسّمة عليهم
// شغلهم الحقيقي في pipeline/shopteam.js، وصفحة الطلبيات في Orders.jsx

// أسماء أولى + حرف العائلة: [ar, he, en, female]
const FIRST = [
  ['أحمد', 'אחמד', 'Ahmad', 0], ['مريم', 'מרים', 'Maryam', 1], ['محمد', 'מוחמד', 'Mohammad', 0], ['سارة', 'שרה', 'Sarah', 1],
  ['يوسف', 'יוסף', 'Yousef', 0], ['ليلى', 'ליילא', 'Layla', 1], ['عمر', 'עומר', 'Omar', 0], ['نور', 'נור', 'Nour', 1],
  ['خالد', "ח'אלד", 'Khaled', 0], ['هبة', 'הבה', 'Hiba', 1], ['سامي', 'סאמי', 'Sami', 0], ['رنا', 'רנא', 'Rana', 1],
  ['طارق', 'טארק', 'Tarek', 0], ['دانا', 'דאנה', 'Dana', 1], ['كريم', 'כרים', 'Karim', 0], ['لينا', 'לינה', 'Lina', 1],
  ['فادي', 'פאדי', 'Fadi', 0], ['ريم', 'רים', 'Reem', 1], ['رامي', 'ראמי', 'Rami', 0], ['مايا', 'מאיה', 'Maya', 1]
];
const FAMILY = [['ك', 'כ', 'K'], ['س', 'ס', 'S'], ['م', 'מ', 'M'], ['ع', 'ע', 'A'], ['ح', 'ח', 'H'], ['ن', 'נ', 'N'], ['ب', 'ב', 'B'], ['ج', "ג'", 'J'], ['ش', 'ש', 'Sh'], ['ر', 'ר', 'R']];
const personOf = (i) => {
  const f = FIRST[i % FIRST.length];
  const fam = FAMILY[Math.floor(i / FIRST.length) % FAMILY.length];
  return [`${f[0]} ${fam[0]}.`, `${f[1]} ${fam[1]}׳`.replace("'׳", "'"), `${f[2]} ${fam[2]}.`, f[3]];
};

// قسم الطلبيات: [id, ar job, he job, en job, ar role, he role, en role]
const ORDERS_TEAM = [
  ['ordersLead', 'مدير الطلبيات', 'מנהל ההזמנות', 'Orders manager', 'يتابع كل الطلبيات من الدفع حتى وصولها للزبون.', 'עוקב אחרי כל ההזמנות מהתשלום ועד ההגעה ללקוח.', 'Follows every order from payment until it reaches the customer.'],
  ['paymentChecker', 'مدقق الدفعات', 'בודק תשלומים', 'Payment checker', 'يعدّ الطلبيات التي لم يكتمل دفعها بعد.', 'סופר הזמנות שהתשלום שלהן עוד לא הושלם.', 'Counts orders whose payment is not complete yet.'],
  ['supplierBuyer', 'مسؤول الشراء من المورّد', 'אחראי רכש מהספק', 'Supplier buyer', 'يجهّز قائمة الطلبيات المدفوعة التي يجب طلبها من المورّد.', 'מכין את רשימת ההזמנות ששולמו וצריך להזמין מהספק.', 'Prepares the list of paid orders that must be ordered from the supplier.'],
  ['lateWatcher', 'مراقب التأخير', 'מפקח עיכובים', 'Delay watcher', 'ينبّه إذا بقيت طلبية مدفوعة أكثر من يوم بدون طلب من المورّد.', 'מתריע אם הזמנה ששולמה נשארה יותר מיום בלי הזמנה מהספק.', 'Warns if a paid order waits more than a day without being ordered from the supplier.'],
  ['trackingKeeper', 'مسؤول أرقام التتبّع', 'אחראי מספרי מעקב', 'Tracking keeper', 'يتأكد أن لكل طلبية مشحونة رقم تتبّع.', 'מוודא שלכל הזמנה שנשלחה יש מספר מעקב.', 'Makes sure every shipped order has a tracking number.'],
  ['deliveryWatcher', 'مراقب الشحنات', 'מפקח משלוחים', 'Shipment watcher', 'يعدّ الطلبيات التي في الطريق للزبائن.', 'סופר את ההזמנות שבדרך ללקוחות.', 'Counts the orders on their way to customers.'],
  ['deliveredCounter', 'مسجّل التوصيل', 'רושם מסירות', 'Delivery recorder', 'يعدّ الطلبيات التي وصلت لأصحابها.', 'סופר את ההזמנות שהגיעו ללקוחות.', 'Counts the orders that reached their owners.'],
  ['cancelHandler', 'مسؤول الإلغاءات', 'אחראי ביטולים', 'Cancellations handler', 'يتابع الطلبيات الملغاة.', 'עוקב אחרי הזמנות שבוטלו.', 'Tracks cancelled orders.'],
  ['refundHandler', 'مسؤول المرتجعات', 'אחראי החזרים', 'Refunds handler', 'يتابع الطلبيات التي أُرجعت أموالها.', 'עוקב אחרי הזמנות שהכסף עליהן הוחזר.', 'Tracks refunded orders.'],
  ['revenueAccountant', 'محاسب المبيعات', 'רואה חשבון מכירות', 'Sales accountant', 'يحسب مجموع المبيعات.', 'מחשב את סך המכירות.', 'Calculates total sales.'],
  ['profitTracker', 'محاسب الربح الصافي', 'מחשב רווח נקי', 'Net profit tracker', 'يحسب ربحك الحقيقي بعد سعر المورّد.', 'מחשב את הרווח האמיתי שלך אחרי מחיר הספק.', 'Calculates your real profit after the supplier price.'],
  ['marginGuard', 'حارس هامش الربح', 'שומר שולי רווח', 'Margin guard', 'يتأكد أن كل منتج فيه ربح لا يقل عن الحد الأدنى.', 'מוודא שבכל מוצר יש רווח שלא יורד מהמינימום.', 'Makes sure every product keeps at least the minimum profit.'],
  ['priceSetter', 'مسؤول التسعير', 'אחראי תמחור', 'Price setter', 'يحسب سعر البيع لكل منتج: سعر المورّد + ربحك.', 'מחשב מחיר מכירה לכל מוצר: מחיר הספק + הרווח שלך.', 'Calculates the selling price of each product: supplier price + your profit.'],
  ['checkoutGuard', 'حارس صفحة الدفع', 'שומר עמוד התשלום', 'Checkout guard', 'يتأكد أن خدمة الطلبيات والدفع تعمل.', 'מוודא ששירות ההזמנות והתשלום עובד.', 'Makes sure the orders and payment service is working.'],
  ['privacyGuard', 'حارس خصوصية الزبائن', 'שומר פרטיות הלקוחות', 'Customer privacy guard', 'يتأكد أن سياسة الخصوصية تشرح كيف نحمي بيانات الطلبيات.', 'מוודא שמדיניות הפרטיות מסבירה איך מגינים על נתוני ההזמנות.', 'Makes sure the privacy policy explains how order data is protected.'],
  ['fraudGuard', 'حارس الاحتيال', 'שומר הונאות', 'Fraud guard', 'ينبّه على الطلبيات الكبيرة جداً لتتأكد منها قبل الشراء من المورّد.', 'מתריע על הזמנות גדולות מאוד כדי שתבדוק אותן לפני ההזמנה מהספק.', 'Flags very large orders so you can check them before buying from the supplier.'],
  ['vatHelper', 'مساعد الضرائب', 'עוזר מס', 'Tax helper', 'يجمع مبيعات الشهر لتسلّمها لمحاسبك.', 'מסכם את מכירות החודש כדי שתעביר לרואה החשבון.', 'Sums up the month’s sales for you to give your accountant.'],
  ['invoiceClerk', 'موظف الفواتير', 'פקיד חשבוניות', 'Invoice clerk', 'يعدّ طلبيات الشهر التي تحتاج فاتورة.', 'סופר את הזמנות החודש שצריכות חשבונית.', 'Counts this month’s orders that need an invoice.'],
  ['returnsDesk', 'مكتب المرتجعات', 'דלפק החזרות', 'Returns desk', 'يحسب نسبة الإلغاء والإرجاع من كل الطلبيات.', 'מחשב את אחוז הביטולים וההחזרים מכל ההזמנות.', 'Calculates the share of cancelled and refunded orders.'],
  ['customerCare', 'رئيس خدمة الزبائن', 'ראש שירות הלקוחות', 'Head of customer care', 'يتابع عدد كل الطلبيات ويوزّعها على فريق خدمة الزبائن.', 'עוקב אחרי כל ההזמנות ומחלק אותן לצוות שירות הלקוחות.', 'Tracks all orders and hands them out to the customer care team.']
];

export const PRICING_SQUAD = 90;
export const SUPPORT_SQUAD = 90;
export const pricingId = (n) => `prc${String(n).padStart(2, '0')}`;
export const supportId = (n) => `sup${String(n).padStart(2, '0')}`;

const SQ = {
  pricing: {
    ar: { job: (n) => `تسعير المنتجات · الحصة ${n}`, role: { m: 'يفحص أسعار حصته من المنتجات: الربح كافٍ والسعر منافس.', f: 'تفحص أسعار حصتها من المنتجات: الربح كافٍ والسعر منافس.' }, demo: 'أراجع الأسعار...' },
    he: { job: (n) => `תמחור מוצרים · חלק ${n}`, role: { m: 'בודק את המחירים בחלק שלו: רווח מספיק ומחיר תחרותי.', f: 'בודקת את המחירים בחלק שלה: רווח מספיק ומחיר תחרותי.' }, demo: { m: 'בודק מחירים...', f: 'בודקת מחירים...' } },
    en: { job: (n) => `Product pricing · share ${n}`, role: { m: 'Checks the prices in his share: enough profit and a competitive price.', f: 'Checks the prices in her share: enough profit and a competitive price.' }, demo: 'Reviewing prices...' }
  },
  support: {
    ar: { job: (n) => `خدمة الزبائن · المجموعة ${n}`, role: { m: 'يتابع طلبيات زبائنه ويرد على أسئلتهم.', f: 'تتابع طلبيات زبائنها وترد على أسئلتهم.' }, demo: 'أتابع طلبيات زبائني...' },
    he: { job: (n) => `שירות לקוחות · קבוצה ${n}`, role: { m: 'עוקב אחרי ההזמנות של הלקוחות שלו ועונה על שאלות.', f: 'עוקבת אחרי ההזמנות של הלקוחות שלה ועונה על שאלות.' }, demo: { m: 'עוקב אחרי ההזמנות שלי...', f: 'עוקבת אחרי ההזמנות שלי...' } },
    en: { job: (n) => `Customer care · group ${n}`, role: { m: 'Follows his customers’ orders and answers their questions.', f: 'Follows her customers’ orders and answers their questions.' }, demo: 'Following my customers’ orders...' }
  }
};
const DEMO_ORDERS = { ar: 'أتابع الطلبيات...', he: { m: 'עוקב אחרי ההזמנות...', f: 'עוקבת אחרי ההזמנות...' }, en: 'Following the orders...' };

const SHIRTS = ['#F43F5E', '#FB923C', '#FACC15', '#4ADE80', '#2DD4BF', '#38BDF8', '#818CF8', '#C084FC', '#F472B6', '#A3E635'];
const HAIRS = ['#151515', '#2B1B10', '#3A1E0A', '#4A2A12', '#1A1A1A'];
const SKINS = ['#EFC49C', '#D9A074', '#C98E62', '#E8B48C', '#F2CBA8', '#DDA77E'];
const lookOf = (i) => ({ shirt: SHIRTS[i % SHIRTS.length], hair: HAIRS[(i * 3) % HAIRS.length], skin: SKINS[(i * 5) % SKINS.length] });

const ROWS = [
  ...ORDERS_TEAM.map((o, i) => ({ id: o[0], dept: 'shopOrders', p: personOf(i), team: o })),
  ...Array.from({ length: PRICING_SQUAD }, (_, i) => ({ id: pricingId(i + 1), dept: 'pricing', p: personOf(20 + i), sq: 'pricing', n: i + 1 })),
  ...Array.from({ length: SUPPORT_SQUAD }, (_, i) => ({ id: supportId(i + 1), dept: 'support', p: personOf(110 + i), sq: 'support', n: i + 1 }))
];

export const CREW3_STAFF = ROWS.map((r, i) => ({ id: r.id, dept: r.dept, female: Boolean(r.p[3]), look: lookOf(i) }));
export const CREW3_DEPARTMENTS = ['shopOrders', 'pricing', 'support'];

const TEXT = {
  ar: {
    'dept.shopOrders': 'قسم الطلبيات والبيع المباشر', 'dept.pricing': 'فريق التسعير', 'dept.support': 'فريق خدمة الزبائن', 'tab.orders': 'الطلبيات',
    'orders.off': 'البيع المباشر غير مفعّل بعد', 'orders.offHint': 'عندما تفعّل خدمة الطلبيات والدفع (Cloudflare + PayPal)، ستظهر هنا كل طلبيات زبائنك مع عناوينهم ورابط المورّد.',
    'orders.locked': 'الطلبيات محمية برمز خاص', 'orders.token': 'رمز المكتب', 'orders.payAe': 'بتستنى دفعك بعلي إكسبريس — اكبس هون وادفع', 'orders.aePaid': 'انطلبت وانْدفعت بعلي إكسبريس', 'orders.aeError': 'الموظف ما قدر يفتح الطلبية، بيرجع يحاول', 'orders.open': 'افتح الطلبيات', 'orders.denied': 'الرمز غير صحيح.', 'orders.paused': 'الطلب الأوتوماتيكي موقوف — ولا طلبية بتنشرى', 'orders.running': 'الطلب الأوتوماتيكي شغّال', 'orders.pause': 'إيقاف', 'orders.resume': 'تشغيل', 'orders.heldCount': '{n} طلبيات بتستنى موافقتك', 'orders.lateCount': '{n} طلبيات متأخرة', 'orders.messages': 'رسائل الزباين ({n} جديدة)', 'orders.msgKind.question': 'سؤال', 'orders.msgKind.return': 'إرجاع / إلغاء', 'orders.msgKind.late': 'طلبية متأخرة', 'orders.msgKind.delete': 'حذف بيانات', 'orders.msgKind.other': 'رسالة', 'orders.reply': 'رد بالإيميل', 'orders.done': 'تمّ', 'orders.undone': 'رجّعها', 'orders.hold.fraud': 'موقوفة: نفس الزبون أو العنوان دفع 3 مرات أو أكثر بيوم — تأكد إنه مش احتيال', 'orders.hold.big': 'موقوفة: طلبية كبيرة — بدها موافقتك', 'orders.hold.paused': 'موقوفة لأن الطلب الأوتوماتيكي موقوف', 'orders.hold.price': 'موقوفة: سعر المورد طلع من {then} لـ {now} ₪ (ربحك هلأ {net} ₪)', 'orders.hold.loss': 'موقوفة: الشراء هلأ بخسارة (ربحك {net} ₪) — فكّر تلغي وترجّع المصاري', 'orders.hold.gone': 'موقوفة: المنتج انشال من عند المورد — رجّع المصاري للزبون', 'orders.hold.stock': 'موقوفة: المنتج خلص عند المورد — رجّع المصاري للزبون', 'orders.approve': 'موافق — اشتري', 'orders.cjWait': 'بتستنى رصيد CJ: اشحن المحفظة بـ{need}$ على الأقل (فيها هلأ {have}$) — وبعدها بتنطلب لحالها', 'orders.cjWaitCount': '{n} طلبيات بتستنى رصيد بمحفظة CJ — اشحنها',  'orders.late.noShip': 'متأخرة: انطلبت من أكثر من 10 أيام وما انشحنت', 'orders.late.slow': 'متأخرة: انشحنت من أكثر من 35 يوم وما وصلت', 'orders.refunded': 'رجّعت للزبون {amount}', 'orders.refund': 'استرداد', 'orders.refundAll': 'المبلغ (فاضي = كامل)', 'orders.all': 'كامل المبلغ', 'orders.refundConfirm': 'تأكيد: رجّع {amount}', 'orders.refundError': 'الاسترداد ما زبط', 'orders.showUnpaid': 'عرض طلبيات ما اندفعت ({n}) — زباين فتحوا الدفع وما كمّلوا', 'orders.hideUnpaid': 'إخفاء الطلبيات اللي ما اندفعت', 'orders.lockedOut': 'محاولات كثيرة غلط — الطلبيات مسكّرة ساعة، جرّب بعدين', 'orders.error': 'تعذّر الاتصال، حاول مرة أخرى.',
    'orders.title': 'الطلبيات', 'orders.refresh': 'تحديث', 'orders.active': 'طلبيات تحتاج متابعة: {n}', 'orders.none': 'لا توجد طلبيات بعد.',
    'orders.supplier': 'اطلب من المورّد', 'orders.profit': 'ربحك من الطلبية: {amount}', 'orders.tracking': 'رقم التتبّع', 'orders.cancel': 'إلغاء',
    'orders.status.pending': 'بانتظار الدفع', 'orders.status.paid': 'مدفوعة', 'orders.status.ordered': 'طُلبت من المورّد', 'orders.status.shipped': 'في الطريق', 'orders.status.delivered': 'وصلت', 'orders.status.cancelled': 'ملغاة', 'orders.status.refunded': 'مُرجعة',
    'orders.next.paid': 'طلبتها من المورّد', 'orders.next.ordered': 'شُحنت', 'orders.next.shipped': 'وصلت للزبون',
    'log.shop.off': 'البيع المباشر غير مفعّل بعد ⏳',
    'log.shop.summary': 'الطلبيات: {total}، منها {paid} مدفوعة تنتظر الطلب',
    'log.shop.pending': 'طلبيات بانتظار الدفع: {count}', 'log.shop.toOrder': 'طلبيات مدفوعة يجب طلبها من المورّد: {count}',
    'log.shop.late': '⚠️ {count} طلبيات مدفوعة تنتظر أكثر من يوم!', 'log.shop.notLate': 'لا توجد طلبيات متأخرة ✅',
    'log.shop.noTracking': '⚠️ {count} طلبيات مشحونة بدون رقم تتبّع', 'log.shop.trackingOk': 'كل الشحنات لها رقم تتبّع ✅',
    'log.shop.shipped': 'في الطريق للزبائن: {count}', 'log.shop.delivered': 'وصلت للزبائن: {count} 🎉', 'log.shop.cancelled': 'طلبيات ملغاة: {count}', 'log.shop.refunded': 'طلبيات مُرجعة: {count}',
    'log.shop.revenue': 'مجموع المبيعات: {amount} ₪', 'log.shop.profit': 'ربحك الصافي: {amount} ₪ 💰',
    'log.shop.margin': 'كل المنتجات ({count}) فيها ربح لا يقل عن {min} ₪ ✅', 'log.shop.priced': 'تم تسعير {count} منتجات بهامش {pct}٪',
    'log.shop.checkoutOk': 'خدمة الطلبيات والدفع تعمل ✅', 'log.shop.privacyOk': 'سياسة الخصوصية تشرح حماية بيانات الطلبيات ✅', 'log.shop.privacyMissing': 'سياسة الخصوصية لا تذكر الطلبيات بعد',
    'log.shop.highValue': '⚠️ {count} طلبيات كبيرة جداً، تأكد منها قبل الشراء', 'log.shop.fraudOk': 'لا توجد طلبيات مشبوهة ✅',
    'log.shop.month': 'مبيعات هذا الشهر: {amount} ₪ ({count} طلبيات)', 'log.shop.invoices': 'طلبيات هذا الشهر التي تحتاج فاتورة: {count}',
    'log.shop.returns': 'نسبة الإلغاء والإرجاع: {pct}٪', 'log.shop.total': 'كل الطلبيات منذ البداية: {count}',
    'log.price.idle': 'لا توجد منتجات في حصتي بعد ⏳', 'log.price.ok': 'أسعار {count} منتجات سليمة ومنافسة ✅', 'log.price.high': 'من {count} منتجات، {high} سعرها أعلى من سعر AliExpress الأصلي',
    'log.support.idle': 'لا توجد طلبيات في مجموعتي بعد ⏳', 'log.support.ok': 'أتابع {count} طلبيات لزبائني'
  },
  he: {
    'dept.shopOrders': 'מחלקת הזמנות ומכירה ישירה', 'dept.pricing': 'צוות תמחור', 'dept.support': 'צוות שירות לקוחות', 'tab.orders': 'הזמנות',
    'orders.off': 'המכירה הישירה עוד לא פעילה', 'orders.offHint': 'כשתפעיל את שירות ההזמנות והתשלום (Cloudflare + PayPal), יופיעו כאן כל ההזמנות עם הכתובות וקישור לספק.',
    'orders.locked': 'ההזמנות מוגנות בקוד מיוחד', 'orders.token': 'קוד המשרד', 'orders.payAe': 'ממתינה לתשלום שלך ב-AliExpress — לחץ כאן ושלם', 'orders.aePaid': 'הוזמנה ושולמה ב-AliExpress', 'orders.aeError': 'העובד לא הצליח לפתוח את ההזמנה, ינסה שוב', 'orders.open': 'לפתוח את ההזמנות', 'orders.denied': 'הקוד שגוי.', 'orders.paused': 'ההזמנה האוטומטית מושהית — אף הזמנה לא נקנית', 'orders.running': 'ההזמנה האוטומטית פועלת', 'orders.pause': 'השהיה', 'orders.resume': 'הפעלה', 'orders.heldCount': '{n} הזמנות מחכות לאישור שלך', 'orders.lateCount': '{n} הזמנות מתעכבות', 'orders.messages': 'הודעות מלקוחות ({n} חדשות)', 'orders.msgKind.question': 'שאלה', 'orders.msgKind.return': 'החזרה / ביטול', 'orders.msgKind.late': 'הזמנה מתעכבת', 'orders.msgKind.delete': 'מחיקת מידע', 'orders.msgKind.other': 'הודעה', 'orders.reply': 'לענות במייל', 'orders.done': 'טופל', 'orders.undone': 'להחזיר', 'orders.hold.fraud': 'מושהית: אותו לקוח או כתובת שילמו 3 פעמים או יותר ביום — כדאי לוודא שזו לא הונאה', 'orders.hold.big': 'מושהית: הזמנה גדולה — צריכה את האישור שלך', 'orders.hold.paused': 'מושהית כי ההזמנה האוטומטית מושהית', 'orders.hold.price': 'מושהית: מחיר הספק עלה מ-{then} ל-{now} ₪ (הרווח עכשיו {net} ₪)', 'orders.hold.loss': 'מושהית: קנייה עכשיו בהפסד (רווח {net} ₪) — כדאי לבטל ולהחזיר כסף', 'orders.hold.gone': 'מושהית: המוצר הוסר אצל הספק — להחזיר ללקוח כסף', 'orders.hold.stock': 'מושהית: המוצר אזל אצל הספק — להחזיר ללקוח כסף', 'orders.approve': 'מאשר — לקנות', 'orders.cjWait': 'ממתינה ליתרת CJ: יש להטעין את הארנק ב-${need} לפחות (יש בו עכשיו ${have}) — ואז היא תוזמן לבד', 'orders.cjWaitCount': '{n} הזמנות ממתינות ליתרה בארנק CJ — יש להטעין',  'orders.late.noShip': 'מתעכבת: הוזמנה לפני יותר מ-10 ימים ולא נשלחה', 'orders.late.slow': 'מתעכבת: נשלחה לפני יותר מ-35 ימים ולא הגיעה', 'orders.refunded': 'הוחזר ללקוח {amount}', 'orders.refund': 'החזר כספי', 'orders.refundAll': 'סכום (ריק = מלא)', 'orders.all': 'הסכום המלא', 'orders.refundConfirm': 'לאשר: להחזיר {amount}', 'orders.refundError': 'ההחזר לא הצליח', 'orders.showUnpaid': 'להציג הזמנות שלא שולמו ({n}) — לקוחות שהתחילו תשלום ולא סיימו', 'orders.hideUnpaid': 'להסתיר הזמנות שלא שולמו', 'orders.lockedOut': 'יותר מדי ניסיונות שגויים — ההזמנות נעולות לשעה, נסו אחר כך', 'orders.error': 'אין חיבור, נסה שוב.',
    'orders.title': 'הזמנות', 'orders.refresh': 'רענון', 'orders.active': 'הזמנות שצריכות טיפול: {n}', 'orders.none': 'עוד אין הזמנות.',
    'orders.supplier': 'להזמין מהספק', 'orders.profit': 'הרווח שלך מההזמנה: {amount}', 'orders.tracking': 'מספר מעקב', 'orders.cancel': 'ביטול',
    'orders.status.pending': 'ממתינה לתשלום', 'orders.status.paid': 'שולמה', 'orders.status.ordered': 'הוזמנה מהספק', 'orders.status.shipped': 'בדרך', 'orders.status.delivered': 'הגיעה', 'orders.status.cancelled': 'בוטלה', 'orders.status.refunded': 'הוחזרה',
    'orders.next.paid': 'הזמנתי מהספק', 'orders.next.ordered': 'נשלחה', 'orders.next.shipped': 'הגיעה ללקוח',
    'log.shop.off': 'המכירה הישירה עוד לא פעילה ⏳',
    'log.shop.summary': 'הזמנות: {total}, מתוכן {paid} שולמו וממתינות להזמנה',
    'log.shop.pending': 'הזמנות שממתינות לתשלום: {count}', 'log.shop.toOrder': 'הזמנות ששולמו וצריך להזמין מהספק: {count}',
    'log.shop.late': '⚠️ {count} הזמנות ששולמו ממתינות יותר מיום!', 'log.shop.notLate': 'אין הזמנות מתעכבות ✅',
    'log.shop.noTracking': '⚠️ {count} הזמנות נשלחו בלי מספר מעקב', 'log.shop.trackingOk': 'לכל המשלוחים יש מספר מעקב ✅',
    'log.shop.shipped': 'בדרך ללקוחות: {count}', 'log.shop.delivered': 'הגיעו ללקוחות: {count} 🎉', 'log.shop.cancelled': 'הזמנות שבוטלו: {count}', 'log.shop.refunded': 'הזמנות שהוחזרו: {count}',
    'log.shop.revenue': 'סך המכירות: {amount} ₪', 'log.shop.profit': 'הרווח הנקי שלך: {amount} ₪ 💰',
    'log.shop.margin': 'בכל המוצרים ({count}) יש רווח של לפחות {min} ₪ ✅', 'log.shop.priced': 'תומחרו {count} מוצרים עם רווח של {pct}%',
    'log.shop.checkoutOk': 'שירות ההזמנות והתשלום עובד ✅', 'log.shop.privacyOk': 'מדיניות הפרטיות מסבירה את הגנת נתוני ההזמנות ✅', 'log.shop.privacyMissing': 'מדיניות הפרטיות עוד לא מזכירה הזמנות',
    'log.shop.highValue': '⚠️ {count} הזמנות גדולות מאוד, כדאי לבדוק לפני הרכישה', 'log.shop.fraudOk': 'אין הזמנות חשודות ✅',
    'log.shop.month': 'מכירות החודש: {amount} ₪ ({count} הזמנות)', 'log.shop.invoices': 'הזמנות החודש שצריכות חשבונית: {count}',
    'log.shop.returns': 'אחוז ביטולים והחזרים: {pct}%', 'log.shop.total': 'כל ההזמנות מההתחלה: {count}',
    'log.price.idle': 'עוד אין מוצרים בחלק שלי ⏳', 'log.price.ok': 'המחירים של {count} מוצרים תקינים ותחרותיים ✅', 'log.price.high': 'מתוך {count} מוצרים, ב-{high} המחיר גבוה ממחיר המקור ב-AliExpress',
    'log.support.idle': 'עוד אין הזמנות בקבוצה שלי ⏳', 'log.support.ok': 'במעקב: {count} הזמנות של הלקוחות שלי'
  },
  en: {
    'dept.shopOrders': 'Orders & direct sales', 'dept.pricing': 'Pricing team', 'dept.support': 'Customer care team', 'tab.orders': 'Orders',
    'orders.off': 'Direct sales are not active yet', 'orders.offHint': 'Once you turn on the orders and payment service (Cloudflare + PayPal), all your customers’ orders will show here with addresses and the supplier link.',
    'orders.locked': 'Orders are protected by a special code', 'orders.token': 'Office code', 'orders.payAe': 'Waiting for your AliExpress payment — tap to pay', 'orders.aePaid': 'Ordered and paid on AliExpress', 'orders.aeError': 'Could not place the supplier order, retrying', 'orders.open': 'Open orders', 'orders.denied': 'Wrong code.', 'orders.paused': 'Automatic ordering is paused — no orders are bought', 'orders.running': 'Automatic ordering is running', 'orders.pause': 'Pause', 'orders.resume': 'Resume', 'orders.heldCount': '{n} orders are waiting for your approval', 'orders.lateCount': '{n} orders are late', 'orders.messages': 'Customer messages ({n} new)', 'orders.msgKind.question': 'Question', 'orders.msgKind.return': 'Return / cancel', 'orders.msgKind.late': 'Late order', 'orders.msgKind.delete': 'Delete data', 'orders.msgKind.other': 'Message', 'orders.reply': 'Reply by email', 'orders.done': 'Done', 'orders.undone': 'Reopen', 'orders.hold.fraud': 'On hold: the same customer or address paid 3+ times in a day — make sure it is not fraud', 'orders.hold.big': 'On hold: large order — needs your approval', 'orders.hold.paused': 'On hold because automatic ordering is paused', 'orders.hold.price': 'On hold: supplier price rose from {then} to {now} ₪ (profit now {net} ₪)', 'orders.hold.loss': 'On hold: buying now would lose money (profit {net} ₪) — consider cancelling and refunding', 'orders.hold.gone': 'On hold: the product was removed by the supplier — refund the customer', 'orders.hold.stock': 'On hold: out of stock at the supplier — refund the customer', 'orders.approve': 'Approve — buy it', 'orders.cjWait': 'Waiting for CJ balance: top up the wallet with at least ${need} (it has ${have} now) — then it is ordered automatically', 'orders.cjWaitCount': '{n} orders are waiting for CJ wallet balance — top it up',  'orders.late.noShip': 'Late: ordered over 10 days ago and not shipped', 'orders.late.slow': 'Late: shipped over 35 days ago and not delivered', 'orders.refunded': 'Refunded {amount}', 'orders.refund': 'Refund', 'orders.refundAll': 'Amount (empty = full)', 'orders.all': 'the full amount', 'orders.refundConfirm': 'Confirm: refund {amount}', 'orders.refundError': 'Refund failed', 'orders.showUnpaid': 'Show unpaid orders ({n}) — shoppers who started paying but did not finish', 'orders.hideUnpaid': 'Hide unpaid orders', 'orders.lockedOut': 'Too many wrong tries — orders are locked for an hour, try later', 'orders.error': 'Could not connect, try again.',
    'orders.title': 'Orders', 'orders.refresh': 'Refresh', 'orders.active': 'Orders that need attention: {n}', 'orders.none': 'No orders yet.',
    'orders.supplier': 'Order from supplier', 'orders.profit': 'Your profit on this order: {amount}', 'orders.tracking': 'Tracking number', 'orders.cancel': 'Cancel',
    'orders.status.pending': 'Awaiting payment', 'orders.status.paid': 'Paid', 'orders.status.ordered': 'Ordered from supplier', 'orders.status.shipped': 'On the way', 'orders.status.delivered': 'Delivered', 'orders.status.cancelled': 'Cancelled', 'orders.status.refunded': 'Refunded',
    'orders.next.paid': 'I ordered it from the supplier', 'orders.next.ordered': 'Shipped', 'orders.next.shipped': 'Delivered to customer',
    'log.shop.off': 'Direct sales are not active yet ⏳',
    'log.shop.summary': 'Orders: {total}, of which {paid} are paid and waiting to be ordered',
    'log.shop.pending': 'Orders awaiting payment: {count}', 'log.shop.toOrder': 'Paid orders to order from the supplier: {count}',
    'log.shop.late': '⚠️ {count} paid orders have waited more than a day!', 'log.shop.notLate': 'No late orders ✅',
    'log.shop.noTracking': '⚠️ {count} shipped orders have no tracking number', 'log.shop.trackingOk': 'Every shipment has a tracking number ✅',
    'log.shop.shipped': 'On the way to customers: {count}', 'log.shop.delivered': 'Delivered to customers: {count} 🎉', 'log.shop.cancelled': 'Cancelled orders: {count}', 'log.shop.refunded': 'Refunded orders: {count}',
    'log.shop.revenue': 'Total sales: {amount} ₪', 'log.shop.profit': 'Your net profit: {amount} ₪ 💰',
    'log.shop.margin': 'All products ({count}) keep at least {min} ₪ profit ✅', 'log.shop.priced': 'Priced {count} products with a {pct}% margin',
    'log.shop.checkoutOk': 'The orders and payment service is working ✅', 'log.shop.privacyOk': 'The privacy policy explains how order data is protected ✅', 'log.shop.privacyMissing': 'The privacy policy does not mention orders yet',
    'log.shop.highValue': '⚠️ {count} very large orders, check them before buying', 'log.shop.fraudOk': 'No suspicious orders ✅',
    'log.shop.month': 'Sales this month: {amount} ₪ ({count} orders)', 'log.shop.invoices': 'This month’s orders that need an invoice: {count}',
    'log.shop.returns': 'Cancellation and refund rate: {pct}%', 'log.shop.total': 'All orders since the start: {count}',
    'log.price.idle': 'No products in my share yet ⏳', 'log.price.ok': 'Prices of {count} products are fine and competitive ✅', 'log.price.high': 'Of {count} products, {high} cost more than the original AliExpress price',
    'log.support.idle': 'No orders in my group yet ⏳', 'log.support.ok': 'Following {count} orders for my customers'
  }
};

export function crew3Strings(lang) {
  const li = { ar: 0, he: 1, en: 2 }[lang];
  const out = { ...TEXT[lang] };
  for (const r of ROWS) {
    const g = r.p[3] ? 'f' : 'm';
    out[`emp.${r.id}.name`] = r.p[li];
    if (r.team) {
      out[`emp.${r.id}.job`] = r.team[1 + li];
      out[`emp.${r.id}.role`] = r.team[4 + li];
      const d = DEMO_ORDERS[lang];
      out[`demo.${r.id}`] = typeof d === 'string' ? d : d[g];
    } else {
      const s = SQ[r.sq][lang];
      out[`emp.${r.id}.job`] = s.job(r.n);
      out[`emp.${r.id}.role`] = s.role[g];
      out[`demo.${r.id}`] = typeof s.demo === 'string' ? s.demo : s.demo[g];
    }
  }
  return out;
}
