// =====================================================================
// "مخ" لكل موظف: ذاكرة دائمة بين الدوامات (بتنحفظ مشفّرة بخزنة المكتب مع التقارير)
// كل موظف بيتذكّر: كم دوام اشتغل، كم مرة نجح/تعثّر، شو كان بيعمل آخر مرات،
// هل شغله عم يزيد ولا ينقص، وشو "تعلّم" (دروس بتطلع لحالها من تاريخه) — وصحته من 100
// =====================================================================
const HISTORY = 30;   // آخر 30 دوام
const MEMORY = 8;     // آخر 8 أشغال مختلفة

export function updateBrains(status, prev = {}) {
  const brains = { ...(prev || {}) };
  const now = new Date().toISOString();
  for (const e of status?.employees || []) {
    if (!e?.id) continue;
    const b = brains[e.id] || { runs: 0, ok: 0, warn: 0, err: 0, streak: 0, errStreak: 0, firstSeen: now, history: [], memory: [] };
    // نفس الدوام ما بينحسب مرتين (لو الختم صار مرتين بنفس الدورة)
    const stamp = e.finishedAt || e.startedAt || now;
    if (b.lastStamp === stamp) { brains[e.id] = b; continue; }
    b.lastStamp = stamp; b.lastAt = stamp; b.runs += 1;
    const st = e.status === 'done' ? 'ok' : e.status === 'warning' ? 'warn' : e.status === 'error' ? 'err' : 'ok';
    b[st] += 1;
    b.streak = st === 'ok' ? b.streak + 1 : 0;
    b.errStreak = st === 'err' ? b.errStreak + 1 : 0;
    b.history = [...b.history, { at: stamp, n: Number(e.processed) || 0, s: st }].slice(-HISTORY);
    // ذاكرة: آخر أشغال مختلفة (المفتاح + الأرقام)
    for (const l of (e.log || []).slice(-6)) {
      if (!l?.key || l.key === 'error') continue;
      const sig = `${l.key}:${JSON.stringify(l.params || {})}`;
      b.memory = [{ key: l.key, params: l.params || {}, at: l.at || stamp, sig }, ...b.memory.filter((m) => m.sig !== sig)].slice(0, MEMORY);
    }
    // اتجاه الشغل: آخر 5 دوامات مقابل الـ5 اللي قبلهم
    const ns = b.history.map((h) => h.n);
    const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
    const recent = avg(ns.slice(-5)); const before = avg(ns.slice(-10, -5));
    b.avg = Math.round(avg(ns) * 10) / 10;
    b.trend = ns.length < 6 ? 'new' : recent > before * 1.1 ? 'up' : recent < before * 0.9 ? 'down' : 'flat';
    // صحة من 100: النجاح الأخير أهم من القديم
    const last10 = b.history.slice(-10);
    b.health = Math.round(100 * last10.reduce((x, h) => x + (h.s === 'ok' ? 1 : h.s === 'warn' ? 0.6 : 0), 0) / Math.max(1, last10.length));
    // دروس بيتعلّمها لحاله من تاريخه
    const lessons = [];
    if (b.errStreak >= 2) lessons.push('brain.l.errStreak');
    if (b.trend === 'down') lessons.push('brain.l.down');
    if (b.trend === 'up') lessons.push('brain.l.up');
    if (b.streak >= 10) lessons.push('brain.l.reliable');
    if (b.warn >= 3 && b.warn > b.ok) lessons.push('brain.l.warns');
    if (!lessons.length) lessons.push('brain.l.steady');
    b.lessons = lessons;
    brains[e.id] = b;
  }
  return brains;
}
