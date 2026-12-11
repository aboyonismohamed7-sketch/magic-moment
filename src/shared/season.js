// الموسم الحالي (نفس الحساب للوغو على التلفون ولوغو جوّا التطبيق)
// رمضان والعيد تقريبي حسب القمر
const RAMADAN = [[20270206, 20270312], [20280126, 20280229], [20290114, 20290217], [20300103, 20300206], [20301224, 20310127]];

export function seasonOf(date = new Date()) {
  const d = new Date(date.toLocaleString('en-US', { timeZone: 'Asia/Jerusalem' }));
  const md = (d.getMonth() + 1) * 100 + d.getDate();
  const ymd = d.getFullYear() * 10000 + md;
  if (RAMADAN.some(([a, b]) => ymd >= a && ymd <= b)) return 'ramadan';
  if (md >= 1201 || md <= 106) return 'christmas'; // الأعياد ورأس السنة (وكمان حانوكا)
  if (md >= 207 && md <= 214) return 'valentine';
  if (md >= 1120 && md <= 1130) return 'sale'; // بلاك فرايداي
  if (md >= 701 && md <= 831) return 'summer';
  return null;
}

export const seasonIcon = (s = seasonOf()) => (s ? `./icons/season/${s}-512.png` : './icons/logo.svg');

// رأس السنة الصينية: المصانع بتسكّر تقريباً أسبوعين لشهر والشحن بيتأخر.
// بنعرض تنبيه من 3 أسابيع قبل لحد أسبوعين بعد.
const CNY = ['2027-02-06', '2028-01-26', '2029-02-13', '2030-02-03', '2031-01-23', '2032-02-11'];
export function cnyNotice(date = new Date()) {
  const t = date.getTime();
  for (const d of CNY) {
    const day = Date.parse(`${d}T00:00:00Z`);
    if (t >= day - 21 * 864e5 && t <= day + 14 * 864e5) return { date: d };
  }
  return null;
}
