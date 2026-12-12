// =====================================================================
// استوديو السوشيال (بالإنجليزي للعالم) — على طريقة إعلانات تيمو وعلي إكسبريس:
//   • ريلز 9:16 لإنستغرام وتيك توك: شبكة منتجات بتتبدّل + منتج اليوم بصوره
//   • كاروسيل 4:5: غلاف + منتج بكل صورة
//   • كابشن إنجليزي + هاشتاغات + أوقات النشر
//   • كتالوج منتجات (feed.csv) لإعلانات الكتالوج بميتا وتيك توك (بالدولار)
// كل الشغل بينحفظ بـ dist/social (منشور مع التطبيق)، والمكتب بيعرضه بتبويب "سوشيال".
// =====================================================================
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { ROOT, makeEmployee, readJson } from './office-store.js';
import { toShopProduct } from '../src/shared/pricing.js';
import { isFamilySafeProduct } from '../src/shared/family.js';

const DIST = path.join(ROOT, 'dist');
const OUT = path.join(DIST, 'social');
const SITE = (process.env.SITE_URL || 'https://aboyonismohamed7-sketch.github.io/magic-moment/').replace(/\/?$/, '/');
const TODAY = new Date().toISOString().slice(0, 10);
// 4 تشكيلات مختلفة باليوم (كل 6 ساعات): كل وحدة بتنحفظ بمكتبة السوشيال، فبيضل عندك محتوى جاهز كثير
export const SLOT = Math.floor(new Date().getUTCHours() / 6);
const FPS = 30;

// أرقام عشوائية ثابتة لليوم (كل يوم تشكيلة جديدة، ونفس اليوم نفس التشكيلة)
function seeded(seedText) {
  let h = 2166136261;
  for (const c of seedText) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
const shuffle = (list, rnd) => list.map((x) => [rnd(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
const usdText = (n) => `$${n.toFixed(2)}`;
const short = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).replace(/[\s,;:-]+\S*$/, '')}…` : t; };
const salesText = (n) => (n >= 10000 ? `${Math.floor(n / 1000)}k+` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k+` : `${n}+`);

const TAGS = {
  women: ['#womensfashion', '#outfitideas', '#ootd'], men: ['#mensfashion', '#mensstyle', '#streetwear'],
  phones: ['#phoneaccessories', '#techfinds', '#gadgets'], electronics: ['#techgadgets', '#gadgets', '#desksetup'],
  home: ['#homefinds', '#homedecor', '#kitchengadgets'], beauty: ['#beautyfinds', '#skincare', '#makeup'],
  jewelry: ['#jewelry', '#accessories', '#giftsforher'], bags: ['#bags', '#travelessentials', '#accessories'],
  kids: ['#kidsfinds', '#momfinds', '#toys'], sports: ['#fitness', '#gymessentials', '#outdoors'],
  auto: ['#carfinds', '#caraccessories', '#cargadgets'], pets: ['#petfinds', '#doglover', '#catlover']
};
const BASE_TAGS = ['#lumi', '#shoppingfinds', '#dealsoftheday', '#musthaves', '#giftideas', '#onlineshopping'];
const CAT_NAMES = { women: 'Women', men: 'Men', phones: 'Phone', electronics: 'Tech', home: 'Home', beauty: 'Beauty', jewelry: 'Jewelry', bags: 'Bags', kids: 'Kids', sports: 'Sports', auto: 'Car', pets: 'Pet' };

async function loadCatalog() {
  const main = await readJson(path.join(DIST, 'data', 'products.json'), null) || await readJson(path.join(ROOT, 'public', 'data', 'products.json'), { products: [] });
  const rates = (await readJson(path.join(DIST, 'data', 'rates.json'), null) || await readJson(path.join(ROOT, 'public', 'data', 'rates.json'), {}))?.rates || {};
  const usdPerIls = rates.USD && rates.ILS ? rates.USD / rates.ILS : 0.27;
  const list = [];
  for (const raw of main.products || []) {
    if (raw.demo || !isFamilySafeProduct(raw) || (raw.images || []).length < 3) continue;
    const p = toShopProduct(raw);
    if (!p) continue;
    const usd = p.price * usdPerIls;
    const was = p.originalPrice > p.price ? p.originalPrice * usdPerIls : 0;
    const off = was ? Math.round((1 - usd / was) * 100) : 0;
    list.push({
      id: String(p.id), category: p.category, name: short(p.names?.en || '', 78), fullName: p.names?.en || '',
      tagline: p.tagline?.en || '', images: p.images.slice(0, 7), image: p.images[0], usd, was, off: off >= 15 ? off : 0,
      priceText: usdText(usd), wasText: was ? usdText(was) : '', sales: p.sales || 0, rating: p.positiveRate ? p.positiveRate / 20 : 0
    });
  }
  return { list, usdPerIls };
}

// ---------- الرسم: صفحة الاستوديو + لقطات + ffmpeg ----------
let browser = null;
const IMG = { ok: 0, total: 0 }; // كم صورة منتج نزلت فعلاً بالفيديوهات والصور
async function page() {
  if (!browser) {
    const { chromium } = await import('playwright');
    browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  }
  const p = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  if (process.env.SOCIAL_FAKE_IMAGES) {
    // للتجربة بدون إنترنت: صور ملونة بدل صور المنتجات
    await p.route(/alicdn|aliexpress-media/, (r) => r.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800"><rect width="800" height="800" fill="hsl(${Math.floor(Math.random() * 360)},70%,75%)"/><circle cx="400" cy="400" r="220" fill="#fff" opacity=".6"/></svg>` }));
  }
  await p.goto(`file://${path.join(ROOT, 'pipeline', 'social', 'studio.html')}`);
  await p.evaluate(() => document.fonts.ready);
  return p;
}
async function prepare(p, data) {
  await p.evaluate((d) => window.setup(d), data);
  const size = data.kind === 'grid' || data.kind === 'spot' ? { width: 1080, height: 1920 } : { width: 1080, height: 1350 };
  await p.setViewportSize(size);
  // نستنى كل الصور تنزل (أقصى إشي 25 ثانية)
  const got = await p.evaluate(async () => {
    const urls = [...document.querySelectorAll('[style*="url("]')].map((e) => (e.style.backgroundImage.match(/url\("?(.*?)"?\)/) || [])[1]).filter(Boolean);
    let ok = 0;
    await Promise.race([Promise.all(urls.map((u) => new Promise((r) => { const i = new Image(); i.onload = () => { ok += 1; r(); }; i.onerror = r; i.src = u; }))), new Promise((r) => setTimeout(r, 25000))]);
    return { ok, total: urls.length };
  });
  IMG.ok += got.ok; IMG.total += got.total;
  return size;
}
const hasFfmpeg = () => spawnSync('ffmpeg', ['-version']).status === 0;
async function renderVideo(p, data, file, seconds) {
  await prepare(p, data);
  const tmp = `${file}.part.mp4`;
  const beat = path.join(ROOT, 'media', 'beat.m4a');
  const audio = await fs.access(beat).then(() => ['-stream_loop', '-1', '-i', beat], () => ['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo']);
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', ...audio,
    '-filter_complex', `[1:a]atrim=0:${seconds},afade=t=out:st=${seconds - 1}:d=1[a]`, '-map', '0:v', '-map', '[a]',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', tmp], { stdio: ['pipe', 'ignore', 'inherit'] });
  const closed = new Promise((r) => ff.on('close', r));
  for (let i = 0; i < seconds * FPS; i++) {
    await p.evaluate((t) => window.render(t), i / FPS);
    const buf = await p.screenshot({ type: 'jpeg', quality: 90 });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
  }
  ff.stdin.end();
  if (await closed !== 0) throw new Error('ffmpeg failed');
  await fs.rename(tmp, file);
}
async function renderImage(p, data, file) {
  await prepare(p, data);
  await p.evaluate(() => window.render(0));
  await p.screenshot({ path: file, type: 'jpeg', quality: 90 });
}

// ---------- الكتالوج لإعلانات ميتا وتيك توك ----------
const csvCell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
function feedCsv(list) {
  const head = ['id', 'title', 'description', 'availability', 'condition', 'price', 'sale_price', 'link', 'image_link', 'additional_image_link', 'brand', 'product_type'];
  const rows = list.map((p) => {
    const regular = p.was > p.usd ? p.was : p.usd;
    const link = `${SITE}?p=${encodeURIComponent(p.id)}&utm_source=catalog&utm_medium=paid_social&utm_campaign=lumi_catalog`;
    return [p.id, short(p.fullName, 150), short(p.tagline || p.fullName, 500), 'in stock', 'new', `${regular.toFixed(2)} USD`, p.was > p.usd ? `${p.usd.toFixed(2)} USD` : '',
      link, p.images[0], p.images.slice(1, 10).join(','), 'Lumi', CAT_NAMES[p.category] || p.category].map(csvCell).join(',');
  });
  return `${head.join(',')}\n${rows.join('\n')}\n`;
}

async function main() {
  await fs.mkdir(OUT, { recursive: true });
  const rnd = seeded(`lumi-social-${TODAY}-${SLOT}`);
  const logo = `file://${path.join(ROOT, 'public', 'icons', 'icon-512.png')}`;
  const logoOk = await fs.access(logo.slice(7)).then(() => logo, () => `file://${path.join(ROOT, 'public', 'icon.png')}`);
  const { list } = await loadCatalog();

  // ١) المدير الإبداعي: تشكيلة اليوم
  const director = makeEmployee('creativeDirector');
  const strong = list.filter((p) => p.sales >= 100);
  const pool = strong.length >= 40 ? strong : list;
  const top = shuffle([...pool].sort((a, b) => b.sales - a.sales).slice(0, 160), rnd);
  const cheap = shuffle(pool.filter((p) => p.usd <= 10), rnd);
  const deals = [...pool].filter((p) => p.off >= 30).sort((a, b) => (b.off * Math.log10(b.sales + 10)) - (a.off * Math.log10(a.sales + 10)));
  const deal = deals[Math.floor(rnd() * Math.min(10, deals.length))] || top[0];
  const cats = Object.keys(CAT_NAMES).filter((c) => pool.filter((p) => p.category === c).length >= 5);
  const cat = cats[Math.floor(rnd() * cats.length)] || 'home';
  const catPicks = shuffle(pool.filter((p) => p.category === cat), rnd).slice(0, 5);
  const minPrice = (l) => usdText(Math.min(...l.map((p) => p.usd)));
  // "أغرب منتج اليوم": منتج غريب ومفيد (بيخلّي الناس تعلّق "شو هاد؟!" وتعمل منشن لصحابها)
  const WEIRD = /\b(gadget|creative|funny|novelty|weird|magic|mini|portable|automatic|smart|levitat|rotating|lazy|cute|hidden|transforming|foldable|self[- ]|anti[- ]|3d|glow|projector|robot)\b/i;
  const weirdPool = pool.filter((p) => WEIRD.test(p.name || '') && p.sales >= 50);
  const weird = weirdPool.length ? weirdPool[Math.floor(rnd() * Math.min(25, weirdPool.length))] : null;
  director.log('social.lineup', { count: top.length + cheap.length, cat });
  await director.done(list.length);
  if (!list.length) { console.log('social: no products'); return; }

  const posts = [];
  const caption = (lead, tags) => `${lead}\n\n🛍️ Shop on Lumi — link in bio\n\n${[...new Set([...tags, ...BASE_TAGS])].slice(0, 10).join(' ')}`;

  // ٢) صانع الريلز
  const reels = makeEmployee('reelMaker');
  let made = 0;
  if (hasFfmpeg()) {
    const p = await page();
    const jobs = [
      { file: 'reel-top.mp4', sec: 9, data: { kind: 'grid', logo: logoOk, title: "Today's top finds 🔥", sub: `Best sellers worldwide · from ${minPrice(top.slice(0, 27))}`, items: top.slice(0, 27) },
        lead: `Today's top finds 🔥 The most-loved picks worldwide, from ${minPrice(top.slice(0, 27))}.`, tags: ['#trending', '#bestsellers'], at: '18:00' },
      { file: 'reel-under10.mp4', sec: 9, data: { kind: 'grid', logo: logoOk, title: 'Everything under $10 💸', sub: 'Small prices · big smiles', items: cheap.slice(0, 27) },
        lead: 'Everything under $10 💸 Cute, useful and cheap — which one would you get?', tags: ['#under10', '#budgetfinds'], at: '23:30' },
      { file: 'reel-deal.mp4', sec: 8, data: { kind: 'spot', logo: logoOk, badge: deal.off ? `-${deal.off}% TODAY` : 'DEAL OF THE DAY', items: [{ ...deal, proof: `${deal.rating ? deal.rating.toFixed(1) + ' · ' : ''}${salesText(deal.sales)} sold worldwide` }] },
        lead: `Deal of the day ⚡ ${deal.name} — now ${deal.priceText}${deal.wasText ? ` (was ${deal.wasText})` : ''}.`, tags: TAGS[deal.category] || [], at: '14:00' },
      ...(weird ? [{ file: 'reel-weird.mp4', sec: 8, data: { kind: 'spot', logo: logoOk, badge: 'WEIRDEST FIND TODAY 🤯', items: [{ ...weird, proof: `${salesText(weird.sales)} people already got one` }] },
        lead: `Weirdest find of the day 🤯 What is this?! 👀 Tag a friend who needs it — ${weird.priceText}.`, tags: ['#weirdfinds', '#whatisthis', '#gadgets', '#tiktokmademebuyit'], at: '20:30', weird: true }] : [])
    ];
    for (const j of jobs) {
      if (!j.data.items.length) continue;
      try {
        await renderVideo(p, j.data, path.join(OUT, j.file), j.sec);
        made += 1;
        posts.push({ type: 'reel', platforms: ['instagram', 'tiktok'], files: [j.file], caption: caption(j.lead, j.tags), postAtUtc: j.at });
        if (j.weird) { const w = makeEmployee('weirdFinder'); w.log('weird.made', { name: String(weird.name || '').slice(0, 60) }); await w.done(1); }
      } catch (err) { reels.log('error', { message: String(err.message).slice(0, 160) }); }
    }
    reels.log('social.reels', { count: made });
    if (IMG.total) reels.log('social.images', { ok: IMG.ok, total: IMG.total });
  } else reels.log('social.noFfmpeg');
  await reels.done(made, made && IMG.ok >= IMG.total * 0.8 ? 'done' : 'warning');

  // ٣) مصممة الكاروسيل
  const carousel = makeEmployee('carouselDesigner');
  const slides = [];
  if (catPicks.length >= 4) {
    try {
      const p = await page();
      await renderImage(p, { kind: 'cover', logo: logoOk, title: `${CAT_NAMES[cat]} finds you'll love`, sub: `from ${minPrice(catPicks)} · swipe to see all`, items: catPicks }, path.join(OUT, 'carousel-1.jpg'));
      slides.push('carousel-1.jpg');
      for (const [i, item] of catPicks.slice(0, 4).entries()) {
        await renderImage(p, { kind: 'card', logo: logoOk, items: [{ ...item, proofShort: `${salesText(item.sales)} sold` }] }, path.join(OUT, `carousel-${i + 2}.jpg`));
        slides.push(`carousel-${i + 2}.jpg`);
      }
      posts.push({ type: 'carousel', platforms: ['instagram', 'tiktok'], files: slides, caption: caption(`${CAT_NAMES[cat]} finds you'll love 😍 Swipe to see them all — prices from ${minPrice(catPicks)}.`, TAGS[cat] || []), postAtUtc: '16:00' });
    } catch (err) { carousel.log('error', { message: String(err.message).slice(0, 160) }); }
  }
  carousel.log('social.slides', { count: slides.length });
  await carousel.done(slides.length, slides.length ? 'done' : 'warning');
  if (browser) await browser.close();

  // ٤) كاتبة الكابشن + خبير الهاشتاغات (الكابشن جوّا الخطة)
  const writer = makeEmployee('socialWriter');
  writer.log('social.captions', { count: posts.length });
  await writer.done(posts.length);
  const tagger = makeEmployee('hashtagExpert');
  tagger.log('crew.hashtags', { count: new Set(posts.flatMap((p) => p.caption.match(/#\w+/g) || [])).size });
  await tagger.done(posts.length);

  // ٥) مدير الكتالوج: ملف المنتجات لإعلانات ميتا وتيك توك (بالدولار)
  const catalogMgr = makeEmployee('catalogManager');
  await fs.writeFile(path.join(OUT, 'feed.csv'), feedCsv(list));
  catalogMgr.log('social.feed', { count: list.length });
  await catalogMgr.done(list.length);

  // ٦) مخطط النشر: الخطة اللي بيشوفها المكتب
  const planner = makeEmployee('postPlanner');
  const plan = { id: `${TODAY}-s${SLOT}`, date: TODAY, slot: SLOT, site: SITE, bioLink: `${SITE}?utm_source=instagram&utm_medium=social&utm_campaign=bio`, feed: 'feed.csv', products: list.length, posts };
  await fs.writeFile(path.join(OUT, 'plan.json'), JSON.stringify(plan, null, 2));
  planner.log('social.plan', { count: posts.length });
  await planner.done(posts.length);
  console.log('social done:', posts.length, 'posts,', list.length, 'catalog items');
}

main().catch(async (err) => { console.error('social failed:', err); if (browser) await browser.close(); process.exitCode = 1; });
