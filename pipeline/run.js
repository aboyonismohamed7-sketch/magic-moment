// =====================================================================
// "الشركة": سبع موظفين (وكلاء أوتوماتيكيين) بيشتغلوا ورا بعض كل يوم
// كل موظف بيكتب تقريره بملف public/data/team-status.json وبتشوفه بلوحة الفريق بالتطبيق
// =====================================================================
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORIES, LANGUAGES, SHIP_TO_COUNTRY, CURRENCY, QUALITY, VIDEO } from './config.js';
import { hasAliExpressKeys, hotProducts, affiliateLink } from './aliexpress.js';
import { hasFalKey, generateVideo, downloadTo } from './video.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'public', 'data');
const VIDEO_DIR = path.join(ROOT, 'public', 'videos');
const PRODUCTS_FILE = path.join(DATA_DIR, 'products.json');
const STATUS_FILE = path.join(DATA_DIR, 'team-status.json');

const readJson = async (file, fallback) => {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return fallback; }
};

// --- سجل الموظفين ---
const team = {};
const employee = (id) => {
  team[id] = { id, status: 'idle', processed: 0, log: [], startedAt: null, finishedAt: null };
  return {
    start() { team[id].status = 'working'; team[id].startedAt = new Date().toISOString(); },
    // كل رسالة بتنحفظ كمفتاح + قيم، والتطبيق بيترجمها للغة المستخدم
    log(key, params = {}) { team[id].log.push({ key, params, at: new Date().toISOString() }); console.log(`[${id}] ${key}`, params); },
    done(processed, status = 'done') { Object.assign(team[id], { processed, status, finishedAt: new Date().toISOString() }); }
  };
};

const scout = employee('scout');           // صيّاد المنتجات
const curator = employee('curator');       // مدققة الجودة
const linker = employee('linker');         // مسؤول روابط الربح
const translator = employee('translator'); // المترجمة
const director = employee('director');     // مخرج الفيديو
const publisher = employee('publisher');   // الناشرة
const accountant = employee('accountant'); // المحاسب

const num = (v) => {
  const n = parseFloat(String(v ?? '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

async function main() {
  const t0 = Date.now();
  const previous = await readJson(PRODUCTS_FILE, { products: [] });
  const prevById = new Map(previous.products.map((p) => [p.id, p]));

  if (!hasAliExpressKeys()) {
    // بدون مفاتيح: ما بنخرب الكتالوج الحالي، بس بنسجّل إنه الفريق مستني المفاتيح
    for (const e of [scout, curator, linker, translator, director, publisher, accountant]) {
      e.log('waitingKeys');
      e.done(0, 'waiting');
    }
    await writeStatus({ t0, mode: 'demo', totals: { products: previous.products.length, newProducts: 0, videosMade: 0, videoCostUsd: 0 } });
    return;
  }

  // 1) صيّاد المنتجات: الأكثر مبيعاً بكل قسم، بالإنجليزي أولاً
  scout.start();
  const raw = new Map(); // productId -> { category, en }
  let queries = 0;
  for (const cat of CATEGORIES) {
    for (const kw of cat.keywords) {
      try {
        const items = await hotProducts({ keywords: kw, language: LANGUAGES.en, currency: CURRENCY, shipTo: SHIP_TO_COUNTRY });
        queries++;
        for (const it of items) {
          const id = String(it.product_id);
          if (!raw.has(id)) raw.set(id, { category: cat.id, en: it });
        }
      } catch (err) {
        scout.log('error', { message: `${kw}: ${err.message}` });
      }
    }
  }
  scout.log('found', { count: raw.size, queries });
  scout.done(raw.size, raw.size ? 'done' : 'error');

  // 2) مدققة الجودة: تقييم ومبيعات، ونخلي الأفضل بكل قسم
  curator.start();
  const byCat = {};
  let rejected = 0;
  for (const [id, { category, en }] of raw) {
    const positive = num(en.evaluate_rate);
    const sales = num(en.lastest_volume);
    if (positive < QUALITY.minPositiveRate || sales < QUALITY.minSales || !en.product_main_image_url) { rejected++; continue; }
    (byCat[category] ||= []).push({ id, category, en, sales, positive });
  }
  let kept = [];
  for (const list of Object.values(byCat)) {
    kept.push(...list.sort((a, b) => b.sales - a.sales).slice(0, QUALITY.perCategory));
  }
  kept = kept.sort((a, b) => b.sales - a.sales).slice(0, QUALITY.maxTotal);
  curator.log('kept', { kept: kept.length, rejected });
  curator.done(kept.length);

  // 3) المترجمة: نفس المنتجات بالعربي والعبري (أسماء AliExpress الرسمية)
  translator.start();
  const names = new Map(kept.map((k) => [k.id, { en: k.en.product_title }]));
  let missing = 0;
  for (const [lang, code] of Object.entries(LANGUAGES)) {
    if (lang === 'en') continue;
    for (const cat of CATEGORIES) {
      for (const kw of cat.keywords) {
        try {
          const items = await hotProducts({ keywords: kw, language: code, currency: CURRENCY, shipTo: SHIP_TO_COUNTRY });
          for (const it of items) {
            const n = names.get(String(it.product_id));
            if (n && it.product_title) n[lang] = it.product_title;
          }
        } catch { /* بنكمل بالإنجليزي إذا فشل */ }
      }
    }
  }
  for (const n of names.values()) for (const lang of Object.keys(LANGUAGES)) if (!n[lang]) { n[lang] = n.en; missing++; }
  translator.log('translated', { langs: Object.keys(LANGUAGES).length, missing });
  translator.done(names.size, missing ? 'warning' : 'done');

  // 4) مسؤول الروابط: كل منتج لازم يكون إله رابط ربح تبعك
  linker.start();
  let fixed = 0;
  const links = new Map();
  for (const k of kept) {
    let link = k.en.promotion_link;
    if (!link) {
      try { link = await affiliateLink(k.en.product_detail_url); fixed++; } catch (err) { linker.log('error', { message: err.message }); }
    }
    if (link) links.set(k.id, link);
  }
  kept = kept.filter((k) => links.has(k.id));
  linker.log('linked', { count: links.size, fixed });
  linker.done(links.size);

  // 5) مخرج الفيديو: فيديوهين خياليين لكل منتج جديد (مع سقف للمصروف)
  director.start();
  let videosMade = 0;
  let videoCostUsd = 0;
  const videos = new Map();
  for (const k of kept) if (prevById.get(k.id)?.videos?.length) videos.set(k.id, prevById.get(k.id).videos);

  if (!VIDEO.enabled) director.log('skipped', { reason: 'disabled' });
  else if (!hasFalKey()) director.log('skipped', { reason: 'noKey' });
  else {
    const needVideos = kept.filter((k) => !videos.has(k.id)).slice(0, VIDEO.maxNewProductsPerRun);
    for (const k of needVideos) {
      const files = [];
      for (let i = 0; i < VIDEO.prompts.length; i++) {
        try {
          const url = await generateVideo({ model: VIDEO.model, imageUrl: k.en.product_main_image_url, prompt: VIDEO.prompts[i], duration: VIDEO.duration });
          const rel = `videos/${k.id}-${i + 1}.mp4`;
          await downloadTo(url, path.join(ROOT, 'public', rel));
          files.push(rel);
          videosMade++;
          videoCostUsd += 0.25 * (Number(VIDEO.duration) / 5);
        } catch (err) {
          director.log('error', { message: `${k.id}: ${err.message}` });
        }
      }
      if (files.length) videos.set(k.id, files);
    }
    const waiting = kept.filter((k) => !videos.has(k.id)).length;
    director.log('made', { made: videosMade, cost: videoCostUsd.toFixed(2), waiting });
  }
  director.done(videosMade, hasFalKey() ? 'done' : 'waiting');

  // 6) الناشرة: تكتب الكتالوج الجديد وتمسح فيديوهات المنتجات اللي طلعت
  publisher.start();
  const now = new Date().toISOString();
  const products = kept.map((k) => {
    const e = k.en;
    const gallery = [e.product_main_image_url, ...((e.product_small_image_urls?.string) || [])].filter(Boolean);
    return {
      id: k.id,
      category: k.category,
      names: names.get(k.id),
      price: num(e.target_sale_price || e.sale_price),
      originalPrice: num(e.target_original_price || e.original_price),
      currency: e.target_sale_price_currency || CURRENCY,
      positiveRate: k.positive,
      sales: k.sales,
      images: [...new Set(gallery)].slice(0, 6),
      link: links.get(k.id),
      commissionRate: num(e.commission_rate) / 100,
      videos: videos.get(k.id) || [],
      addedAt: prevById.get(k.id)?.addedAt || now,
      updatedAt: now
    };
  });
  const keepIds = new Set(products.map((p) => p.id));
  let removedVideos = 0;
  try {
    for (const f of await fs.readdir(VIDEO_DIR)) {
      if (!f.endsWith('.mp4')) continue;
      const id = f.split('-')[0];
      if (!keepIds.has(id)) { await fs.unlink(path.join(VIDEO_DIR, f)); removedVideos++; }
    }
  } catch { /* لسا ما في فيديوهات */ }
  const added = products.filter((p) => !prevById.has(p.id)).length;
  const removed = previous.products.filter((p) => !keepIds.has(p.id)).length;

  if (products.length) {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(PRODUCTS_FILE, JSON.stringify({ generatedAt: now, demo: false, products }, null, 2));
    publisher.log('published', { total: products.length, added, removed, removedVideos });
    publisher.done(products.length);
  } else {
    publisher.log('nothingToPublish');
    publisher.done(0, 'error');
  }

  // 7) المحاسب: العمولة المتوقعة لو انباعت قطعة من كل منتج + مصروف الفيديو
  accountant.start();
  const commission = products.reduce((s, p) => s + p.price * p.commissionRate, 0);
  accountant.log('report', { commission: commission.toFixed(2), currency: CURRENCY, cost: videoCostUsd.toFixed(2) });
  accountant.done(products.length);

  await writeStatus({ t0, mode: 'live', totals: { products: products.length, newProducts: added, videosMade, videoCostUsd } });
}

async function writeStatus({ t0, mode, totals }) {
  const next = new Date();
  next.setUTCDate(next.getUTCDate() + 1);
  next.setUTCHours(3, 17, 0, 0);
  const status = {
    lastRun: new Date().toISOString(),
    nextRun: next.toISOString(),
    durationSec: Math.round((Date.now() - t0) / 1000),
    mode,
    totals,
    employees: Object.values(team)
  };
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(STATUS_FILE, JSON.stringify(status, null, 2));
}

main().catch(async (err) => {
  console.error(err);
  publisher.log('error', { message: err.message });
  publisher.done(0, 'error');
  await writeStatus({ t0: Date.now(), mode: 'error', totals: {} });
  process.exit(1);
});
