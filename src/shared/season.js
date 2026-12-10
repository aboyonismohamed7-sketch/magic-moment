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
