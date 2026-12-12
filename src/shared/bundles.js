// =====================================================================
// الباقات الجاهزة ("كل شي للتخييم"، "عدّة المطبخ الأولى"...)
// نفس الحساب بالتطبيق وبالسيرفر: إذا كل قطع الباقة بالسلة ← خصم الباقة
// الخصم ما بياكل أكثر من نص ربح قطع الباقة (ما في بيع بخسارة)
// =====================================================================
export const BUNDLE_PCT = 8;

// lines: [{ id, unit (سعر البيع), cost (سعر المورد), qty }]
export function bundleOff(bundles, lines, paypalPct = 4.4) {
  const byId = new Map(lines.filter((l) => !l.gift).map((l) => [String(l.id), l]));
  let off = 0; const used = [];
  for (const b of Array.isArray(bundles) ? bundles : []) {
    const ids = (b.items || []).map(String);
    if (ids.length < 3 || !ids.every((id) => byId.has(id)) || ids.some((id) => used.includes(id))) continue;
    const sum = ids.reduce((s, id) => s + (Number(byId.get(id).unit) || 0), 0);
    const profit = ids.reduce((s, id) => { const l = byId.get(id); return s + (Number(l.unit) || 0) * (1 - paypalPct / 100) - (Number(l.cost) || 0); }, 0);
    const pct = Math.min(Number(b.pct) || BUNDLE_PCT, 15);
    const x = Math.max(0, Math.min(sum * pct / 100, profit * 0.5));
    if (x >= 1) { off += x; used.push(...ids); }
  }
  return { off: Number(off.toFixed(2)), used };
}
