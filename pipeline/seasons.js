// =====================================================================
// "مخططة المواسم": مواعيد المناسبات اللي الناس بتشتري فيها هدايا
// المناسبات القمرية (رمضان والأعياد وحانوكا) تواريخها تقريبية ±يوم
// =====================================================================
const fixed = (month, day) => (year) => new Date(Date.UTC(year, month - 1, day));
// الجمعة السوداء: اليوم اللي بعد رابع خميس بنوفمبر
const blackFriday = (year) => {
  const d = new Date(Date.UTC(year, 10, 1));
  const firstThu = (4 - d.getUTCDay() + 7) % 7 + 1;
  return new Date(Date.UTC(year, 10, firstThu + 21 + 1));
};
// عيد الأم بالعالم (أمريكا وأوروبا وإسرائيل): الأحد الثاني من أيار
const secondSundayMay = (year) => { const d = new Date(Date.UTC(year, 4, 1)); return new Date(Date.UTC(year, 4, 1 + ((7 - d.getUTCDay()) % 7) + 7)); };
const lunar = (dates) => (year) => (dates[year] ? new Date(`${dates[year]}T00:00:00Z`) : null);

export const SEASONS = [
  { id: 'newyear', date: fixed(1, 1), keywords: ['new year gift', 'party decoration'] },
  { id: 'valentine', date: fixed(2, 14), keywords: ['valentine gift for her', 'couple gift', 'heart jewelry'] },
  { id: 'mothersDay', date: fixed(3, 21), keywords: ['mother day gift', 'gift for mom'] },
  { id: 'ramadan', date: lunar({ 2027: '2027-02-08', 2028: '2028-01-28', 2029: '2029-01-16' }), keywords: ['ramadan decoration', 'ramadan lantern'] },
  { id: 'eidFitr', date: lunar({ 2027: '2027-03-10', 2028: '2028-02-26', 2029: '2029-02-14' }), keywords: ['eid gift', 'gift box'] },
  { id: 'eidAdha', date: lunar({ 2027: '2027-05-16', 2028: '2028-05-05', 2029: '2029-04-24' }), keywords: ['eid gift', 'family gift'] },
  { id: 'mothersDayWorld', date: secondSundayMay, keywords: ['mother day gift', 'jewelry gift for mom', 'flower gift box'] },
  { id: 'backToSchool', date: fixed(8, 25), keywords: ['school backpack', 'pencil case', 'kids lunch box', 'stationery set'] },
  { id: 'graduation', date: fixed(6, 15), keywords: ['graduation gift', 'instant camera'] },
  { id: 'singlesDay', date: fixed(11, 11), keywords: ['best seller gift', 'gadget gift'] },
  { id: 'blackFriday', date: blackFriday, keywords: ['best seller gadget', 'instant camera'] },
  { id: 'hanukkah', date: lunar({ 2026: '2026-12-04', 2027: '2027-12-24', 2028: '2028-12-12' }), keywords: ['hanukkah gift', 'kids gift'] },
  { id: 'christmas', date: fixed(12, 25), keywords: ['christmas gift', 'christmas decoration'] }
];

const DAY = 86_400_000;
// أقرب مناسبة خلال 30 يوم قادم (موظفة المواسم بتجهّز الحملة قبل بشهر) (أو بدأت من 3 أيام أو أقل)
export function upcomingSeason(now = new Date()) {
  let best = null;
  for (const s of SEASONS) {
    for (const year of [now.getUTCFullYear(), now.getUTCFullYear() + 1]) {
      const d = s.date(year);
      if (!d) continue;
      const days = Math.round((d - now) / DAY);
      if (days >= -3 && days <= 30 && (!best || days < best.days)) best = { id: s.id, date: d.toISOString().slice(0, 10), days, keywords: s.keywords };
    }
  }
  return best;
}
