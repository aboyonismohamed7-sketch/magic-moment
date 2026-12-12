// =====================================================================
// "الشركة": 20 موظف آلي، كل واحد إله شغلة حقيقية بالكود، بيشتغلوا ورا بعض كل يوم
// تقاريرهم بتنكتب بـ public/data/team-status.json و history.json وبتنعرض بتطبيق المكتب
// =====================================================================
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CATEGORIES, scoutKeywords, LANGUAGES, SHIP_TO_COUNTRY, CURRENCY, QUALITY, VIDEO, CATEGORY_HINTS, HISTORY_DAYS
} from './config.js';
import { isFamilySafeProduct } from '../src/shared/family.js';
import { hasAliExpressKeys, hotProducts, affiliateLink, productImages, MODE } from './aliexpress.js';
import { hasFalKey, generateVideo, downloadTo } from './video.js';
import { loadRequests, replyAndClose } from './requests.js';
import { STATUS_FILE, HISTORY_FILE, EARNINGS_FILE, writeJson } from './office-store.js';
import { upcomingSeason } from './seasons.js';
import { checkHealth } from './health.js';
import { callApi } from './aliexpress.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'public', 'data');
const VIDEO_DIR = path.join(ROOT, 'public', 'videos');
const PRODUCTS_FILE = path.join(DATA_DIR, 'products.json');
// كل كلمة بحث: كم صفحة نجيب (20 منتج بالصفحة) — أكثر صفحات = واجهة أكبر
const RUN_AT = Date.now(); // نفس كلمات الكشافة لكل اللغات بهاي الدورة
const SCOUT_PAGES = MODE === 'dropship' ? [1, 2, 3] : [1];
const FIRST_CHUNK = 100; // أول دفعة صغيرة = فتح أسرع
const SHOP_CHUNK = 400; // التطبيق بيحمّل الواجهة على دفعات عشان يضل سريع
// تقارير المكتب (team-status, history) صارت بـ .office وبتتشفّر بآخر الدوام
const MANUAL_FILE = path.join(DATA_DIR, 'manual-products.json');

const readJson = async (file, fallback) => {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return fallback; }
};
const num = (v) => {
  const n = parseFloat(String(v ?? '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

// --- الموظفين بترتيب الدوام ---
export const STAFF = [
  'manager', 'seasonPlanner', 'healthMonitor', 'scout', 'deduper', 'categorizer', 'curator', 'imageChecker',
  'translator', 'copywriter', 'linker', 'linkGuard', 'linkCleaner', 'priceWatcher', 'trendAnalyst', 'dealHunter',
  'budgetGuard', 'director', 'director2', 'securityGuard', 'publisher', 'accountant', 'profitAccountant', 'archivist'
];

const team = {};
const E = {};
for (const id of STAFF) {
  team[id] = { id, status: 'idle', processed: 0, log: [], startedAt: null, finishedAt: null };
  E[id] = {
    start() { team[id].status = 'working'; team[id].startedAt = new Date().toISOString(); },
    log(key, params = {}) { team[id].log.push({ key, params, at: new Date().toISOString() }); console.log(`[${id}] ${key}`, params); },
    done(processed, status = 'done') { Object.assign(team[id], { processed, status, finishedAt: new Date().toISOString() }); }
  };
}

const isHttps = (u) => { try { return new URL(u).protocol === 'https:'; } catch { return false; } };
const isAliLink = (u) => {
  try {
    const { protocol, hostname } = new URL(u);
    return protocol === 'https:' && /(^|\.)aliexpress\.(com|us|ru)$/.test(hostname);
  } catch { return false; }
};
// أنماط مفاتيح سرية — إذا ظهرت بأي ملف منشور، "حارس الأمن" بيوقف النشر
const SECRET_PATTERNS = [
  process.env.ALIEXPRESS_APP_SECRET, process.env.FAL_KEY, process.env.ALIEXPRESS_APP_KEY
].filter((s) => s && s.length >= 8);

async function main() {
  const t0 = Date.now();
  const previous = await readJson(PRODUCTS_FILE, { products: [] });
  const prevById = new Map(previous.products.map((p) => [p.id, p]));

  E.manager.start();
  // طلبات صاحب المتجر من الدردشة
  let allRequests = [];
  try { allRequests = await loadRequests(); } catch (err) { E.manager.log('error', { message: `requests: ${err.message}` }); }
  const addRequests = allRequests.filter((r) => r.type === 'add');
  const requests = allRequests.filter((r) => r.type === 'search');

  // منتجات بيضيفها صاحب المتجر بإيده (بتشتغل حتى بدون مفاتيح API)
  const manualStore = await readJson(MANUAL_FILE, { products: [] });
  const nowIso = new Date().toISOString();
  const addResults = [];
  for (const r of addRequests) {
    const m = r.product;
    const product = {
      id: `m${r.number}`,
      category: m.category,
      names: { ar: m.name, he: m.name, en: m.name },
      price: m.price,
      originalPrice: m.originalPrice,
      currency: CURRENCY,
      sales: 0,
      images: m.image ? [m.image] : [],
      link: m.link,
      commissionRate: 0,
      videos: [],
      manual: true,
      addedAt: nowIso,
      updatedAt: nowIso
    };
    manualStore.products = [product, ...manualStore.products.filter((p) => p.id !== product.id)].slice(0, 500);
    E.publisher.log('addedManual', { name: m.name });
    addResults.push({ number: r.number, query: m.name, status: 'added', found: 1 });
    const text = `✅ مايا أضافت «${m.name}» للمتجر.\n\n✅ מאיה הוסיפה את "${m.name}" לחנות.\n\n✅ Maya added "${m.name}" to the store.`;
    try { await replyAndClose(r.number, text); } catch (err) { E.manager.log('error', { message: `reply #${r.number}: ${err.message}` }); }
  }
  if (addRequests.length) {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(MANUAL_FILE, JSON.stringify(manualStore, null, 2));
  }
  // --- موظفين بيشتغلوا حتى بدون مفاتيح API ---

  // جنى (مخططة المواسم): أقرب مناسبة هدايا
  E.seasonPlanner.start();
  const season = upcomingSeason();
  if (season) E.seasonPlanner.log('season', { id: season.id, date: season.date });
  else E.seasonPlanner.log('noSeason');
  E.seasonPlanner.done(season ? 1 : 0);

  // باسل (مراقب الصحة): هل الموقع المنشور شغّال؟
  E.healthMonitor.start();
  try {
    const h = await checkHealth();
    E.healthMonitor.log(h.failed ? 'healthFail' : 'healthOk', { checked: h.checked, failed: h.failed });
    E.healthMonitor.done(h.checked, h.failed ? 'warning' : 'done');
  } catch (err) { E.healthMonitor.log('error', { message: err.message }); E.healthMonitor.done(0, 'error'); }

  // مراد (منظف الروابط): روابطك اليدوية لازم تفتح؛ 3 مرات فشل ورا بعض = بينشال
  E.linkCleaner.start();
  let cleaned = 0;
  for (const p of manualStore.products) {
    let ok = false;
    try {
      const res = await fetch(p.link, { redirect: 'follow', signal: AbortSignal.timeout(12000) });
      ok = res.status < 400;
    } catch { ok = false; }
    p.failCount = ok ? 0 : (p.failCount || 0) + 1;
  }
  const beforeClean = manualStore.products.length;
  manualStore.products = manualStore.products.filter((p) => (p.failCount || 0) < 3);
  cleaned = beforeClean - manualStore.products.length;
  if (beforeClean) await writeJson(MANUAL_FILE, manualStore);
  E.linkCleaner.log('linksCleaned', { checked: beforeClean, removed: cleaned });
  E.linkCleaner.done(beforeClean);

  const manualProducts = manualStore.products.map(({ failCount, ...p }) => p);
  const seasonMeta = season ? { id: season.id, date: season.date } : null;

  console.log(`::notice title=aliexpress::mode=${MODE} keys=${hasAliExpressKeys() ? 'yes' : 'no'}`);
  if (!hasAliExpressKeys()) {
    const preKeys = new Set(['seasonPlanner', 'healthMonitor', 'linkCleaner']);
    for (const id of STAFF) { if (preKeys.has(id)) continue; E[id].log('waitingKeys'); E[id].done(0, 'waiting'); }
    // المتجر = منتجاتك اليدوية + منتجات تجريبية لحد ما يصير عندك 4 منتجات أو أكثر
    const seeds = previous.products.filter((p) => p.demo || String(p.id).startsWith('seed-')).map((p) => ({ ...p, demo: true }));
    const catalog = manualProducts.length >= 4 ? manualProducts : [...manualProducts, ...seeds];
    if (addRequests.length || cleaned || JSON.stringify(previous.season || null) !== JSON.stringify(seasonMeta)) {
      await fs.writeFile(PRODUCTS_FILE, JSON.stringify({ generatedAt: nowIso, demo: false, season: seasonMeta, products: catalog }, null, 2));
      E.publisher.log('published', { total: catalog.length, added: addRequests.length, removed: 0 });
      E.publisher.done(catalog.length);
    }
    await writeStatus({
      t0, mode: 'demo',
      totals: { products: catalog.length, newProducts: addRequests.length, videosMade: 0, videoCostUsd: 0, manual: manualProducts.length, season: seasonMeta },
      requests: [...addResults, ...requests.map((r) => ({ number: r.number, query: r.query, status: 'pending', found: 0 }))]
    });
    return;
  }
  E.manager.log('started');
  if (requests.length) E.manager.log('requests', { count: requests.length });

  // 1) صيّاد المنتجات
  E.scout.start();
  let items = [];
  let queries = 0;
  for (const cat of CATEGORIES) {
    for (const kw of scoutKeywords(cat, RUN_AT)) for (const page of SCOUT_PAGES) {
      try {
        const found = await hotProducts({ keywords: kw, language: LANGUAGES.en, currency: CURRENCY, shipTo: SHIP_TO_COUNTRY, page });
        queries++;
        for (const it of found) items.push({ id: String(it.product_id), category: cat.id, en: it });
      } catch (err) { E.scout.log('error', { message: `${kw}: ${err.message}` }); if (!globalThis.__aeWarned) { globalThis.__aeWarned = 1; console.log(`::warning title=scout::${String(err.message).slice(0, 300)}`); } }
    }
  }
  // كلمات الموسم من جنى
  if (season) {
    for (const kw of season.keywords) {
      try {
        const found = await hotProducts({ keywords: kw, language: LANGUAGES.en, currency: CURRENCY, shipTo: SHIP_TO_COUNTRY });
        queries++;
        for (const it of found) items.push({ id: String(it.product_id), category: 'girls', en: it, season: true });
      } catch (err) { E.scout.log('error', { message: `${kw}: ${err.message}` }); if (!globalThis.__aeWarned) { globalThis.__aeWarned = 1; console.log(`::warning title=scout::${String(err.message).slice(0, 300)}`); } }
    }
  }

  console.log(`::notice title=scout::queries=${queries} items=${items.length}`);
  // طلبات البحث الخاصة من صاحب المتجر
  for (const r of requests) {
    try {
      const found = await hotProducts({ keywords: r.query, language: LANGUAGES.en, currency: CURRENCY, shipTo: SHIP_TO_COUNTRY });
      queries++;
      // نحطهم بأول القائمة عشان مزيل التكرار يخلّي نسخة الطلب
      items.unshift(...found.map((it) => ({ id: String(it.product_id), category: 'girls', en: it, request: r.number })));
      E.scout.log('searchedRequest', { query: r.query, count: found.length });
    } catch (err) { E.scout.log('error', { message: `${r.query}: ${err.message}` }); }
  }
  // طلبات موظفة البحث: منتجات دوّر عليها الزباين وما لقوها (pipeline/wanted.json)
  try {
    const wanted = JSON.parse(await fs.readFile(path.join(ROOT, 'pipeline', 'wanted.json'), 'utf8'));
    for (const kw of (Array.isArray(wanted.keywords) ? wanted.keywords : []).slice(0, 18)) {
      if (!/^[a-z0-9 -]{3,50}$/i.test(kw)) continue;
      try {
        const found = await hotProducts({ keywords: kw, language: LANGUAGES.en, currency: CURRENCY, shipTo: SHIP_TO_COUNTRY });
        queries++;
        items.unshift(...found.slice(0, 20).map((it) => ({ id: String(it.product_id), category: 'girls', en: it })));
      } catch { /* بنكمّل */ }
    }
    if (wanted.keywords?.length) E.scout.log('searchedWanted', { count: wanted.keywords.length });
  } catch { /* لسّا ما في طلبات */ }
  E.scout.log('found', { count: items.length, queries });
  E.scout.done(items.length, items.length ? 'done' : 'error');

  // 2) مزيل التكرار: نفس المنتج، أو نفس الصورة الرئيسية، أو نفس الاسم
  E.deduper.start();
  const seen = new Set();
  const before = items.length;
  items = items.filter((k) => {
    const keys = [`id:${k.id}`, `img:${k.en.product_main_image_url}`, `t:${String(k.en.product_title || '').toLowerCase().replace(/\W+/g, '').slice(0, 60)}`];
    if (keys.some((x) => seen.has(x))) return false;
    keys.forEach((x) => seen.add(x));
    return true;
  });
  E.deduper.log('deduped', { removed: before - items.length, left: items.length });
  E.deduper.done(items.length);

  // 3) منظّمة الأقسام: بتصحح القسم حسب كلمات الاسم
  E.categorizer.start();
  let moved = 0;
  for (const k of items) {
    if (!Object.prototype.hasOwnProperty.call(CATEGORY_HINTS, k.category)) continue;
    const title = String(k.en.product_title || '').toLowerCase();
    for (const [cat, words] of Object.entries(CATEGORY_HINTS)) {
      if (words.some((w) => title.includes(w))) {
        if (k.category !== cat) { k.category = cat; moved++; }
        break;
      }
    }
  }
  E.categorizer.log('categorized', { moved });
  E.categorizer.done(items.length);

  // 4) مدققة الجودة
  E.curator.start();
  const byCat = {};
  let rejected = 0;
  for (const k of items) {
    k.positive = num(k.en.evaluate_rate);
    k.sales = num(k.en.lastest_volume);
    if (k.positive < QUALITY.minPositiveRate || k.sales < QUALITY.minSales || !k.en.product_main_image_url) { rejected++; continue; }
    (byCat[k.category] ||= []).push(k);
  }
  // منتجات الطلبات الخاصة بتنحفظ لحالها (لحد 6 لكل طلب) فوق السقف العادي
  const requested = [];
  for (const r of requests) {
    const mine = Object.values(byCat).flat().filter((k) => k.request === r.number).sort((a, b) => b.sales - a.sales).slice(0, 6);
    requested.push(...mine);
  }
  const requestedIds = new Set(requested.map((k) => k.id));
  // الأفضل أولاً: تقييم عالي جداً ومبيعات كثيرة (زي التعليمات: ~4.7 نجوم و500 طلب) قبل الباقي
  const premium = (k) => k.positive >= QUALITY.premiumPositiveRate && k.sales >= QUALITY.premiumSales;
  let kept = Object.values(byCat).flatMap((list) => list.filter((k) => !requestedIds.has(k.id))
    .sort((a, b) => (premium(b) - premium(a)) || (b.sales - a.sales)).slice(0, QUALITY.perCategory));
  E.curator.log('premium', { count: kept.filter(premium).length });
  kept = [...requested, ...kept.sort((a, b) => b.sales - a.sales).slice(0, QUALITY.maxTotal)];
  E.curator.log('kept', { kept: kept.length, rejected });
  E.curator.done(kept.length);

  // 5) فاحص الصور: بيتأكد إنه الصورة الرئيسية بتفتح فعلاً
  E.imageChecker.start();
  let broken = 0;
  const checked = [];
  for (const k of kept) {
    const url = k.en.product_main_image_url;
    let ok = isHttps(url);
    if (ok) {
      try {
        const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(8000) });
        ok = res.ok && String(res.headers.get('content-type') || '').startsWith('image');
      } catch { ok = false; }
    }
    if (ok) checked.push(k); else broken++;
  }
  kept = checked;
  E.imageChecker.log('imagesChecked', { checked: kept.length + broken, broken });
  E.imageChecker.done(kept.length);

  // 6) المترجمة
  E.translator.start();
  const names = new Map(kept.map((k) => [k.id, { en: k.en.product_title }]));
  let missing = 0;
  for (const [lang, code] of Object.entries(LANGUAGES)) {
    if (lang === 'en') continue;
    for (const cat of CATEGORIES) {
      // العربي والعبري لكل الصفحات، باقي اللغات الصفحة الأولى (والباقي بالإنجليزي)
      for (const kw of scoutKeywords(cat, RUN_AT)) for (const page of (['ar', 'he'].includes(lang) ? SCOUT_PAGES : [1])) {
        try {
          const found = await hotProducts({ keywords: kw, language: code, currency: CURRENCY, shipTo: SHIP_TO_COUNTRY, page });
          for (const it of found) {
            const n = names.get(String(it.product_id));
            if (n && it.product_title) n[lang] = it.product_title;
          }
        } catch { /* بنكمل بالإنجليزي */ }
      }
    }
  }
  for (const n of names.values()) for (const lang of Object.keys(LANGUAGES)) if (!n[lang]) { n[lang] = n.en; missing++; }
  E.translator.log('translated', { langs: Object.keys(LANGUAGES).length, missing });
  E.translator.done(names.size, missing ? 'warning' : 'done');

  // 7) كاتبة الإعلانات: عبارة قصيرة لكل منتج بالثلاث لغات (من بيانات حقيقية، بدون مبالغة)
  E.copywriter.start();
  const taglines = new Map();
  for (const k of kept) {
    const sales = Math.round(k.sales);
    const rate = Math.round(k.positive);
    taglines.set(k.id, {
      ar: `أكثر من ${sales} قطعة مبيعة • ${rate}% تقييمات إيجابية`,
      he: `יותר מ-${sales} יחידות נמכרו • ${rate}% דירוגים חיוביים`,
      en: `${sales}+ sold • ${rate}% positive reviews`
    });
  }
  E.copywriter.log('wrote', { count: taglines.size });
  E.copywriter.done(taglines.size);

  // 8) مسؤول الروابط
  E.linker.start();
  let fixed = 0;
  const links = new Map();
  for (const k of kept) {
    let link = k.en.promotion_link;
    if (!link) {
      try { link = await affiliateLink(k.en.product_detail_url); fixed++; } catch (err) { E.linker.log('error', { message: err.message }); }
    }
    if (link) links.set(k.id, link);
  }
  E.linker.log('linked', { count: links.size, fixed });
  E.linker.done(links.size);

  // 9) حارس الروابط: بس https ومن AliExpress
  E.linkGuard.start();
  let badLinks = 0;
  kept = kept.filter((k) => {
    const ok = isAliLink(links.get(k.id));
    if (!ok) badLinks++;
    return ok;
  });
  E.linkGuard.log('linksVerified', { ok: kept.length, removed: badLinks });
  E.linkGuard.done(kept.length);

  // 10) مراقبة الأسعار: مقارنة مع أمس
  E.priceWatcher.start();
  let drops = 0;
  let rises = 0;
  const priceDrop = new Map();
  for (const k of kept) {
    const price = num(k.en.target_sale_price || k.en.sale_price);
    const old = prevById.get(k.id)?.price;
    if (old && price < old) { drops++; priceDrop.set(k.id, Math.round((1 - price / old) * 100)); }
    else if (old && price > old) rises++;
  }
  E.priceWatcher.log('pricesWatched', { drops, rises });
  E.priceWatcher.done(kept.length);

  // 11) محلل الترند: مبيعات طالعة مقارنة مع أمس
  E.trendAnalyst.start();
  const trending = new Set();
  for (const k of kept) {
    const oldSales = prevById.get(k.id)?.sales;
    if (oldSales && k.sales > oldSales * 1.05) trending.add(k.id);
  }
  E.trendAnalyst.log('trends', { trending: trending.size });
  E.trendAnalyst.done(trending.size);

  // 12) صيّادة التنزيلات: أكبر 12 خصم
  E.dealHunter.start();
  const discountOf = (k) => {
    const sale = num(k.en.target_sale_price || k.en.sale_price);
    const orig = num(k.en.target_original_price || k.en.original_price);
    return orig > sale && sale > 0 ? Math.round((1 - sale / orig) * 100) : 0;
  };
  const dealIds = new Set(kept.filter((k) => discountOf(k) > 0).sort((a, b) => discountOf(b) - discountOf(a)).slice(0, 12).map((k) => k.id));
  const best = Math.max(0, ...kept.map(discountOf));
  E.dealHunter.log('deals', { count: dealIds.size, best });
  E.dealHunter.done(dealIds.size);

  // 13) مراقب الميزانية: كم منتج مسموح نعمله فيديو اليوم
  E.budgetGuard.start();
  const videos = new Map();
  for (const k of kept) if (prevById.get(k.id)?.videos?.length) videos.set(k.id, [...prevById.get(k.id).videos]);
  const perProduct = VIDEO.costPerVideoUsd * VIDEO.prompts.length * (Number(VIDEO.duration) / 5);
  let quota = 0;
  if (!VIDEO.enabled || !hasFalKey()) {
    E.budgetGuard.log('budgetNoKey');
    E.budgetGuard.done(0, 'waiting');
  } else {
    quota = Math.min(VIDEO.maxNewProductsPerRun, Math.floor(VIDEO.maxDailyUsd / perProduct));
    E.budgetGuard.log('budget', { quota, cap: VIDEO.maxDailyUsd.toFixed(2) });
    E.budgetGuard.done(quota);
  }
  const videoTargets = kept.filter((k) => !videos.has(k.id)).slice(0, quota);

  // 14 + 15) المخرجين: يوسف بيعمل "العالم الخيالي"، وريم بتعمل "لحظة الهدية"
  let videosMade = 0;
  let videoCostUsd = 0;
  for (const [idx, who] of [[0, 'director'], [1, 'director2']]) {
    E[who].start();
    if (!quota) {
      E[who].log('skipped', { reason: !VIDEO.enabled ? 'disabled' : 'noKey' });
      E[who].done(0, 'waiting');
      continue;
    }
    let made = 0;
    for (const k of videoTargets) {
      try {
        const url = await generateVideo({ model: VIDEO.model, imageUrl: k.en.product_main_image_url, prompt: VIDEO.prompts[idx], duration: VIDEO.duration });
        const rel = `videos/${k.id}-${idx + 1}.mp4`;
        await downloadTo(url, path.join(ROOT, 'public', rel));
        const list = videos.get(k.id) || [];
        list[idx] = rel;
        videos.set(k.id, list);
        made++;
        videoCostUsd += VIDEO.costPerVideoUsd * (Number(VIDEO.duration) / 5);
      } catch (err) {
        E[who].log('error', { message: `${k.id}: ${err.message}` });
      }
    }
    videosMade += made;
    E[who].log('made', { made, cost: (made * VIDEO.costPerVideoUsd).toFixed(2) });
    E[who].done(made);
  }

  // معرض الصور: كل صور المنتج (مش بس الرئيسية). اللي عنده صور من قبل ما منسأل عنه كمان مرة
  const galleries = new Map();
  if (MODE === 'dropship') {
    const known = new Map(previous.products.map((p) => [String(p.id), p.images || []]));
    let fetched = 0; let failed = 0;
    for (const k of kept) {
      const old = known.get(k.id);
      if (old && old.length > 1) { galleries.set(k.id, old); continue; }
      try { galleries.set(k.id, await productImages(k.id, SHIP_TO_COUNTRY)); fetched++; } catch { failed++; }
    }
    console.log(`::notice title=gallery::fetched=${fetched} failed=${failed}`);
  }

  // تجهيز الكتالوج
  const now = new Date().toISOString();
  let products = kept.map((k) => {
    const e = k.en;
    const gallery = [e.product_main_image_url, ...((e.product_small_image_urls?.string) || []), ...(galleries.get(k.id) || [])].filter(isHttps);
    return {
      id: k.id,
      category: k.category,
      names: names.get(k.id),
      tagline: taglines.get(k.id),
      price: num(e.target_sale_price || e.sale_price),
      originalPrice: num(e.target_original_price || e.original_price),
      currency: e.target_sale_price_currency || CURRENCY,
      positiveRate: k.positive,
      sales: k.sales,
      images: [...new Set(gallery)].slice(0, 8),
      link: links.get(k.id),
      commissionRate: num(e.commission_rate) / 100,
      videos: (videos.get(k.id) || []).filter(Boolean),
      deal: dealIds.has(k.id),
      requested: Boolean(k.request),
      season: Boolean(k.season),
      trending: trending.has(k.id),
      priceDrop: priceDrop.get(k.id) || 0,
      addedAt: prevById.get(k.id)?.addedAt || now,
      updatedAt: now
    };
  });

  // كل منتج بالواجهة لازم يكون إله أكثر من صورة
  if (MODE === 'dropship') {
    const before = products.length;
    products = products.filter((p) => p.images.length >= 2);
    console.log(`::notice title=gallery::multi-photo products=${products.length} (dropped ${before - products.length} with one photo)`);

    // فحص الصور: كل صورة ما بتفتح بتنشال، وإذا الصورة الأساسية خربانة المنتج كله بيروح
    const ok = async (url) => {
      try {
        let r = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(8000) });
        // سيرفرات ما بتقبل HEAD: بنجرّب أول بايت بس
        if (!r.ok && [403, 405, 501].includes(r.status)) r = await fetch(url, { headers: { Range: 'bytes=0-0' }, signal: AbortSignal.timeout(8000) });
        return (r.ok || r.status === 206) && /^image\//.test(r.headers.get('content-type') || 'image/');
      } catch { return false; }
    };
    let badImages = 0;
    const backup = products.map((p) => ({ ...p, images: [...p.images] }));
    for (let i = 0; i < products.length; i += 25) {
      await Promise.all(products.slice(i, i + 25).map(async (p) => {
        const checks = await Promise.all(p.images.slice(0, 8).map(ok));
        const good = p.images.slice(0, 8).filter((_, k) => checks[k]);
        badImages += p.images.length - good.length;
        p.images = checks[0] ? good : [];
      }));
    }
    const beforeImg = products.length;
    products = products.filter((p) => p.images.length >= 2);
    // أمان: إذا الفحص شال أكثر من ربع المنتجات، يعني المشكلة بالفحص نفسه (مش بالصور) — بنرجع زي ما كان
    if (products.length < beforeImg * 0.75) {
      console.log(`::warning title=images::check looked wrong (${products.length}/${beforeImg} left) — keeping all photos`);
      products = backup;
    }
    console.log(`::notice title=images::checked, broken images removed=${badImages}, products dropped=${beforeImg - products.length}`);
  }

  // منتجاتك اليدوية دايماً بأول المتجر
  const autoIds = new Set(products.map((p) => p.link));
  products = [...manualProducts.filter((p) => !autoIds.has(p.link)), ...products];

  // 16) حارس الأمن: فحص أخير قبل النشر
  E.securityGuard.start();
  const beforeSec = products.length;
  products = products.filter((p) => isFamilySafeProduct(p) && isAliLink(p.link) && p.images.every(isHttps) && p.videos.every((v) => /^videos\/[A-Za-z0-9_-]+\.mp4$/.test(v)));
  const output = JSON.stringify({ generatedAt: now, demo: false, season: seasonMeta, products });
  const leaks = SECRET_PATTERNS.filter((secret) => output.includes(secret)).length;
  E.securityGuard.log('secured', { checked: beforeSec, removed: beforeSec - products.length, leaks });
  E.securityGuard.done(products.length, leaks ? 'error' : 'done');

  // 17) الناشرة
  E.publisher.start();
  const keepIds = new Set(products.map((p) => p.id));
  try {
    for (const f of await fs.readdir(VIDEO_DIR)) {
      if (!f.endsWith('.mp4')) continue;
      if (!keepIds.has(f.split('-')[0])) await fs.unlink(path.join(VIDEO_DIR, f));
    }
  } catch { /* لسا ما في فيديوهات */ }
  const added = products.filter((p) => !prevById.has(p.id)).length;
  const removed = previous.products.filter((p) => !keepIds.has(p.id)).length;
  if (leaks) {
    E.publisher.log('nothingToPublish');
    E.publisher.done(0, 'error');
  } else if (products.length) {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(PRODUCTS_FILE, output);
    // نسخة التطبيق: دفعات صغيرة (الأولى بتنزل فوراً، والباقي لما الزبون ينزل لتحت)
    for (const f of await fs.readdir(DATA_DIR)) if (/^shop-\d+\.json$/.test(f)) await fs.unlink(path.join(DATA_DIR, f));
    // الدفعة الأولى صغيرة (FIRST_CHUNK) عشان الواجهة تفتح بلحظة، والباقي دفعات أكبر
    const parts = 1 + Math.max(0, Math.ceil((products.length - FIRST_CHUNK) / SHOP_CHUNK));
    // حقول ما بيحتاجها تلفون الزبون — بنشيلها من نسخة التطبيق عشان الملفات تصغر
    const slim = ({ addedAt, updatedAt, requested, ...rest }) => rest; // eslint-disable-line no-unused-vars
    for (let i = 0; i < parts; i++) {
      const from = i === 0 ? 0 : FIRST_CHUNK + (i - 1) * SHOP_CHUNK;
      const chunk = products.slice(from, i === 0 ? FIRST_CHUNK : from + SHOP_CHUNK).map(slim);
      const meta = i === 0 ? { generatedAt: now, demo: false, season: seasonMeta, parts, total: products.length } : {};
      await fs.writeFile(path.join(DATA_DIR, `shop-${i + 1}.json`), JSON.stringify({ ...meta, products: chunk }));
    }
    // منتجات مشابهة محسوبة مسبقاً (أقرب 24 لكل منتج) — صفحة المنتج بتعرضهم فوراً
    try {
      const { buildSimilar } = await import('./similar.js');
      await fs.writeFile(path.join(DATA_DIR, 'similar.json'), JSON.stringify({ generatedAt: now, ...buildSimilar(products) }));
    } catch (err) { console.warn('[similar]', String(err.message).slice(0, 120)); }
    E.publisher.log('published', { total: products.length, added, removed });
    E.publisher.done(products.length);
  } else {
    E.publisher.log('nothingToPublish');
    E.publisher.done(0, 'error');
  }

  // 18) المحاسب
  E.accountant.start();
  const commission = products.reduce((s, p) => s + p.price * p.commissionRate, 0);
  E.accountant.log('report', { commission: commission.toFixed(2), currency: CURRENCY, cost: videoCostUsd.toFixed(2) });
  E.accountant.done(products.length);

  // وعد (محاسبة الأرباح الحقيقية): الطلبات اللي انباعت فعلاً بآخر 30 يوم
  E.profitAccountant.start();
  let earnings = null;
  try {
    const end = new Date();
    const start = new Date(end.getTime() - 30 * 86_400_000);
    const fmt = (d) => d.toISOString().slice(0, 19).replace('T', ' ');
    // بالدروبشيبينغ الأرباح بتنحسب من طلبيات المتجر (shopteam)، مش من العمولات
    if (MODE === 'dropship') throw new Error('dropship mode');
    const res = await callApi('aliexpress.affiliate.order.list', {
      start_time: fmt(start), end_time: fmt(end), status: 'Payment Completed', page_no: 1, page_size: 50
    });
    const orders = res?.orders?.order || [];
    const amount = orders.reduce((sum, o) => sum + num(o.estimated_paid_commission ?? o.estimated_finished_commission ?? o.commission ?? 0), 0);
    earnings = { updatedAt: now, days30: { orders: orders.length, amount: Number(amount.toFixed(2)), currency: 'USD' } };
    await writeJson(EARNINGS_FILE, earnings);
    E.profitAccountant.log('earnings', { orders: orders.length, amount: amount.toFixed(2), currency: 'USD' });
    E.profitAccountant.done(orders.length);
  } catch (err) {
    E.profitAccountant.log('earningsUnavailable');
    E.profitAccountant.done(0, 'warning');
  }

  // 19) أمينة الأرشيف: تقرير يومي للإحصائيات
  E.archivist.start();
  const history = await readJson(HISTORY_FILE, { days: [] });
  const today = now.slice(0, 10);
  history.days = history.days.filter((d) => d.date !== today);
  history.days.push({ date: today, products: products.length, added, videos: videosMade, videoCostUsd: Number(videoCostUsd.toFixed(2)), commission: Number(commission.toFixed(2)), deals: dealIds.size, trending: trending.size, earnings: earnings?.days30?.amount ?? null });
  history.days = history.days.slice(-HISTORY_DAYS);
  await writeJson(HISTORY_FILE, history);
  E.archivist.log('archived', { days: history.days.length });
  E.archivist.done(history.days.length);

  // 20) المدير: تقرير نهائي وصحة النظام
  const statuses = Object.values(team).filter((m) => m.id !== 'manager').map((m) => m.status);
  const health = Math.round((statuses.filter((s) => s === 'done' || s === 'waiting').length / statuses.length) * 100);
  E.manager.log('finished', { seconds: Math.round((Date.now() - t0) / 1000), health });
  E.manager.done(STAFF.length - 1, health >= 80 ? 'done' : 'warning');

  // المدير بيرد على كل طلب وبيسكّره
  const requestResults = [];
  for (const r of requests) {
    const found = kept.filter((k) => k.request === r.number && keepIds.has(k.id)).length;
    const text = found
      ? `✅ سامي دوّر على «${r.query}» ولقى ${found} منتجاً، وصاروا بالمتجر.\n\n✅ סמי חיפש "${r.query}" ומצא ${found} מוצרים, והם כבר בחנות.\n\n✅ Sami searched for "${r.query}" and found ${found} products. They're now in the store.`
      : `ℹ️ سامي دوّر على «${r.query}» بس ما لقى منتجات بجودة كافية.\n\nℹ️ סמי חיפש "${r.query}" אבל לא מצא מוצרים באיכות מספיקה.\n\nℹ️ Sami searched for "${r.query}" but found no products of good enough quality.`;
    try { await replyAndClose(r.number, text); } catch (err) { E.manager.log('error', { message: `reply #${r.number}: ${err.message}` }); }
    requestResults.push({ number: r.number, query: r.query, status: 'done', found });
  }

  await writeStatus({ t0, mode: 'live', totals: { products: products.length, newProducts: added, videosMade, videoCostUsd, health, earnings: earnings?.days30 || null, season: seasonMeta }, requests: [...addResults, ...requestResults] });
}

async function writeStatus({ t0, mode, totals, requests = [] }) {
  const next = new Date();
  next.setUTCDate(next.getUTCDate() + 1);
  next.setUTCHours(3, 17, 0, 0);
  await writeJson(STATUS_FILE, ({
    lastRun: new Date().toISOString(),
    nextRun: next.toISOString(),
    durationSec: Math.round((Date.now() - t0) / 1000),
    mode,
    totals,
    requests,
    employees: STAFF.map((id) => team[id])
  }));
}

main().catch(async (err) => {
  console.error(err);
  E.manager.log('error', { message: String(err.message).slice(0, 200) });
  E.manager.done(0, 'error');
  await writeStatus({ t0: Date.now(), mode: 'error', totals: {} });
  process.exit(1);
});
