// =====================================================================
// دفتر موظف البحث: شو الزباين بيدوّروا، شو ما لقوا، وعلى شو كبسوا
// بدون أي معلومة شخصية: بس كلمة البحث + لغة التطبيق + عدد النتايج + كبسة
// بنجمّع بالذاكرة وبنكتب دفعة وحدة لـ KV كل ~20 ثانية (عشان حد الكتابة اليومي المجاني)
// =====================================================================
import { bump, dayKey } from './guard.js';

const buf = new Map(); // `${lang}|${q}` → {q, l, s, z, c}
let pending = null;

export const cleanQuery = (q) => String(q || '').toLowerCase().replace(/[<>"'`{}\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
// لغة الكلمة نفسها (مش لغة التطبيق): عربي، عبري، عربيزي، روسي... أو لاتيني
export function scriptOf(q) {
  if (/[؀-ۿ]/.test(q)) return 'ar';
  if (/[֐-׿]/.test(q)) return 'he';
  if (/[Ѐ-ӿ]/.test(q)) return 'ru';
  if (/[a-z][2356789]|[2356789][a-z]/i.test(q)) return 'arabizi';
  if (/[çğışöü]/i.test(q)) return 'tr';
  if (/[àâéèêëîïôùûœ]/i.test(q)) return 'fr';
  if (/[áéíóúñ¿¡]/i.test(q)) return 'es';
  return 'latin';
}

export function note(ev) {
  const q = cleanQuery(ev.q);
  if (q.length < 2) return;
  const l = /^[a-z]{2}$/.test(ev.lang || '') ? ev.lang : 'xx';
  const k = `${l}|${q}`;
  const row = buf.get(k) || { q, l, w: scriptOf(q), s: 0, z: 0, c: 0 };
  if (ev.t === 'c') row.c++;
  else { row.s++; if (!(Number(ev.n) > 0)) row.z++; }
  buf.set(k, row);
  if (buf.size > 500) buf.delete(buf.keys().next().value);
}

export function scheduleFlush(env, ctx) {
  if (pending || !env.ORDERS) return;
  pending = new Promise((r) => setTimeout(r, 20_000)).then(() => flush(env)).finally(() => { pending = null; });
  ctx.waitUntil(pending);
}

async function flush(env) {
  if (!buf.size) return;
  const rows = [...buf.values()];
  buf.clear();
  // سقف كتابة يومي (احتياط لحد KV المجاني): فوقه بنجمّع أكثر قبل ما نكتب
  if (await bump(`slogw:${dayKey()}`, 26 * 3600) > 400) { for (const r of rows) buf.set(`${r.l}|${r.q}`, r); return; }
  const key = `slog:${dayKey()}:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  await env.ORDERS.put(key, JSON.stringify(rows), { expirationTtl: 40 * 86400 }).catch(() => {});
}

// تجميع أيام: لكل كلمة بحث كم مرة، كم مرة بدون نتايج، كم كبسة
export async function searchStats(env, days = 1) {
  const today = new Date();
  const all = new Map();
  for (let d = 0; d < Math.min(31, Math.max(1, days)); d++) {
    const day = new Date(today.getTime() - d * 86400_000).toISOString().slice(0, 10);
    let cursor;
    for (let i = 0; i < 5; i++) {
      const page = await env.ORDERS.list({ prefix: `slog:${day}:`, limit: 1000, cursor });
      for (const k of page.keys) {
        const rows = await env.ORDERS.get(k.name, 'json').catch(() => null);
        for (const r of Array.isArray(rows) ? rows : []) {
          const id = `${r.l}|${r.q}`;
          const a = all.get(id) || { q: r.q, l: r.l, w: r.w || scriptOf(r.q), s: 0, z: 0, c: 0 };
          a.s += r.s || 0; a.z += r.z || 0; a.c += r.c || 0;
          all.set(id, a);
        }
      }
      if (page.list_complete) break;
      cursor = page.cursor;
    }
  }
  const rows = [...all.values()];
  const byLang = {};
  for (const r of rows) {
    const b = byLang[r.w] || (byLang[r.w] = { searches: 0, zero: 0, clicks: 0 });
    b.searches += r.s; b.zero += r.z; b.clicks += r.c;
  }
  return {
    days, searches: rows.reduce((x, r) => x + r.s, 0), clicks: rows.reduce((x, r) => x + r.c, 0), byLang,
    top: [...rows].sort((a, b) => b.s - a.s).slice(0, 40),
    zero: rows.filter((r) => r.z > 0 && r.z >= r.s / 2).sort((a, b) => b.z - a.z).slice(0, 40),
    noClick: rows.filter((r) => r.s >= 2 && r.c === 0 && r.z < r.s / 2).sort((a, b) => b.s - a.s).slice(0, 40)
  };
}
