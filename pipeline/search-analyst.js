// =====================================================================
// موظفة البحث (searchAnalyst): كل يوم بتقرا دفتر البحث من السيرفر وبتشتغل عليه
// 1) البحثات اللي ما جابت نتايج أو ما حدا كبس فيها على إشي
// 2) بتعلّم القاموس: كل كلمة جديدة (لهجة، عربيزي، عبري...) ← إنجليزي، محفوظ بالسيرفر
// 3) بتطلب من صيّاد المنتجات يجيب المنتجات الناقصة (pipeline/wanted.json ← الدورة الجاية)
// 4) تقرير أسبوعي لصاحب التطبيق على التلفون (ntfy): أكثر البحثات، الناقص، وأضعف لغة
// خصوصية: ولا معلومة شخصية — كلمات بحث بس. بسجلات GitHub العامة بنكتب أرقام وكلمات إنجليزية بس
// =====================================================================
import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT, makeEmployee, readJson } from './office-store.js';

const WANTED = path.join(ROOT, 'pipeline', 'wanted.json');
const api = (process.env.API_URL || '').replace(/\/$/, '');
const token = process.env.ORDERS_ADMIN_TOKEN || '';
const LANG_AR = { ar: 'العربي', he: 'العبري', arabizi: 'العربي بحروف إنجليزية', ru: 'الروسي', tr: 'التركي', fr: 'الفرنسي', es: 'الإسباني', latin: 'الإنجليزي' };

async function call(p, body) {
  const res = await fetch(`${api}${p}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, Origin: 'https://aboyonismohamed7-sketch.github.io', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60000)
  });
  if (!res.ok) throw new Error(`${p} ${res.status}`);
  return res.json();
}

// أضعف لغة: أعلى نسبة "بدون نتايج" + "بدون كبسة" (من 5 بحثات وفوق)
export function weakestLanguage(byLang = {}) {
  let worst = null;
  for (const [w, b] of Object.entries(byLang)) {
    if (b.searches < 5) continue;
    const score = b.zero / b.searches + Math.max(0, 1 - b.clicks / b.searches) * 0.5;
    if (!worst || score > worst.score) worst = { lang: w, score, ...b };
  }
  return worst;
}

async function main() {
  const me = makeEmployee('searchAnalyst');
  if (!api || token.length < 24) { me.log('search.off'); await me.done(0, 'idle'); return; }
  try {
    const day = await call('/admin/search-stats?days=1');
    const prev = await readJson(WANTED, { keywords: [], lastReport: 0, lastLearn: 0 });
    // 1+2) الناقص ← القاموس بيتعلّمه (الذكاء بيترجمه مرة وبينحفظ للأبد)
    const weak = [...day.zero, ...day.noClick].map((r) => r.q);
    let learned = {};
    if (weak.length) {
      const r = await call('/admin/search-learn', { queries: weak.slice(0, 25) }).catch(() => ({ learned: {} }));
      learned = r.learned || {};
    }
    // 3) طلب للصيّاد: كلمات إنجليزية للمنتجات الناقصة (أقصى 12، الأحدث أولاً)
    const fresh = [...new Set([...Object.values(learned), ...day.zero.filter((r) => /^[a-z0-9 -]+$/i.test(r.q)).map((r) => r.q)])]
      .map((k) => String(k).toLowerCase().trim()).filter((k) => k.length > 2 && k.length <= 50);
    const keywords = [...new Set([...fresh, ...(prev.keywords || [])])].slice(0, 18);
    me.log('search.daily', { searches: day.searches, clicks: day.clicks, zero: day.zero.length, noClick: day.noClick.length, learned: Object.keys(learned).length });
    if (fresh.length) me.log('search.wanted', { count: fresh.length, words: fresh.slice(0, 6).join('، ') });

    // 4) التقرير الأسبوعي (مرة كل 7 أيام)
    let lastReport = prev.lastReport || 0;
    if (Date.now() - lastReport > 6.5 * 86400_000) {
      const week = await call('/admin/search-stats?days=7');
      const worst = weakestLanguage(week.byLang);
      const top = week.top.slice(0, 8).map((r) => `${r.q} (${r.s})`).join('، ') || '—';
      const missing = [...week.zero, ...week.noClick].slice(0, 8).map((r) => r.q).join('، ') || '—';
      const msg = [
        `بحثات الأسبوع: ${week.searches} · كبسات على منتجات: ${week.clicks}`,
        `🔝 الأكثر: ${top}`,
        `❓ الناقص (بدون نتايج أو بدون كبسة): ${missing}`,
        worst ? `🐢 أضعف لغة: ${LANG_AR[worst.lang] || worst.lang} (${worst.zero} بدون نتايج من ${worst.searches})` : '🐢 أضعف لغة: لسّا ما في بحثات كفاية',
        `🧠 تعلّمت ${Object.keys(learned).length} كلمات جديدة اليوم، وطلبت من الصيّاد ${keywords.length} منتجات ناقصة`
      ].join('\n');
      const sent = week.searches > 0 ? await call('/admin/notify', { title: '🔎 تقرير البحث الأسبوعي — لومي', message: msg }).then((d) => d.sent).catch(() => false) : false;
      me.log('search.weekly', { searches: week.searches, clicks: week.clicks, missing: week.zero.length + week.noClick.length, weakest: worst ? worst.lang : '-', sent: sent ? 1 : 0 });
      lastReport = Date.now();
    }
    await fs.writeFile(WANTED, `${JSON.stringify({ ...prev, keywords, lastReport, updated: new Date().toISOString() }, null, 1)}\n`);
    await me.done(day.searches, 'done');
  } catch (err) {
    me.log('error', { message: String(err.message).slice(0, 160) });
    await me.done(0, 'warning');
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
