// =====================================================================
// أقسام المتجر — مصدر واحد للتطبيق والفريق وخدمة البحث
// الخمسة الأولى أقسام الهدايا الأصلية (مستشار الهدايا والهدايا الجاهزة بيعتمدوا عليهم)
// =====================================================================
export const GIFT_CATEGORY_IDS = ['cameras', 'printers', 'frames', 'girls', 'accessories'];

export const MARKET_CATEGORY_IDS = [
  'women', 'men', 'phones', 'electronics', 'home', 'beauty',
  'jewelry', 'bags', 'kids', 'sports', 'auto', 'pets'
];

// ترتيب العرض بالتطبيق: أقسام السوق الكبيرة أولاً، وبعدين أقسام الهدايا
export const CATEGORY_IDS = [...MARKET_CATEGORY_IDS, ...GIFT_CATEGORY_IDS];
