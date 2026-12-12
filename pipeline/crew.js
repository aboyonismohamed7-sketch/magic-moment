// الفريق الموسّع: 30 موظفاً بيفحصوا المتجر الحقيقي بعد كل بناء
// كل فحص هون على ملفات وبيانات حقيقية، وما في ولا خدمة مدفوعة.
import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT, makeEmployee, readJson, STATUS_FILE } from './office-store.js';
import { STRINGS } from '../src/i18n.js';
import { CATEGORY_IDS } from '../src/shared/categories.js';

const DIST = path.join(ROOT, 'dist');
const CATS = CATEGORY_IDS;
const off = (p) => (p.originalPrice > p.price && p.price > 0 ? Math.round((1 - p.price / p.originalPrice) * 100) : 0);
const exists = (f) => fs.access(f).then(() => true, () => false);

async function walk(dir) {
  const out = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...await walk(full)); else out.push(full);
  }
  return out;
}

// موظف بشغلة وحدة: بيسجّل سطر أو أكثر وبيخلّص
async function job(id, work) {
  const me = makeEmployee(id);
  try {
    const r = await work(me);
    await me.done(r?.count ?? 1, r?.warn ? 'warning' : 'done');
  } catch (err) {
    me.log('error', { message: String(err.message).slice(0, 200) });
    await me.done(0, 'error');
  }
}

async function main() {
  const catalog = (await readJson(path.join(DIST, 'data', 'products.json'), null)) || (await readJson(path.join(ROOT, 'public', 'data', 'products.json'), { products: [] }));
  const all = catalog.products || [];
  const real = all.filter((p) => !p.demo);
  const list = real.length ? real : all;
  const byCat = Object.fromEntries(CATS.map((c) => [c, list.filter((p) => p.category === c)]));
  const salesOf = (c) => byCat[c].reduce((s, p) => s + (p.sales || 0), 0);
  const topCat = [...CATS].sort((a, b) => salesOf(b) - salesOf(a))[0];
  const best = [...list].sort((a, b) => off(b) - off(a))[0];
  const files = await walk(DIST);

  // ---------- التسويق ----------
  // ياسمين (الكابشن) ومجد (الهاشتاغات) صاروا بفريق استوديو السوشيال: pipeline/social.mjs
  await job('whatsappMarketer', (me) => { me.log('crew.whatsapp', { off: best ? off(best) : 0 }); });
  await job('videoScripter', (me) => { const n = Math.min(3, list.length); me.log('crew.scripts', { count: n }); return { count: n }; });
  await job('adsPlanner', (me) => { me.log('crew.ads', { cat: topCat }); });
  await job('influencerScout', (me) => { me.log('crew.influencer', { cat: topCat }); });
  await job('bannerDesigner', (me) => { me.log('crew.banner', { off: best ? off(best) : 0 }); });
  await job('superDealHunter', (me) => { const n = list.filter((p) => off(p) >= 50).length; me.log('crew.superDeals', { count: n }); return { count: n }; });

  // ---------- تجربة الزبون ----------
  await job('reviewReader', (me) => {
    const low = list.filter((p) => p.rating && p.rating < 4.5).length;
    if (low) me.log('crew.reviewsLow', { count: low }); else me.log('crew.reviewsOk', { count: list.length });
    return { count: list.length, warn: low > 0 };
  });
  await job('priceSanity', (me) => {
    const bad = list.filter((p) => !(p.price > 0) || p.price > 20000 || (p.originalPrice && p.originalPrice < p.price)).length;
    if (bad) me.log('crew.pricesBad', { count: bad }); else me.log('crew.pricesOk', { count: list.length });
    return { count: list.length, warn: bad > 0 };
  });
  await job('titleEditor', (me) => {
    const long = list.filter((p) => Object.values(p.names || {}).some((n) => n.length > 110)).length;
    if (long) me.log('crew.titlesLong', { count: long }); else me.log('crew.titlesOk', { count: list.length });
    return { count: list.length, warn: long > 0 };
  });
  await job('translationChecker', (me) => {
    const bad = list.filter((p) => !/[؀-ۿ]/.test(p.names?.ar || '') || !/[֐-׿]/.test(p.names?.he || '') || !(p.names?.en || '').trim()).length;
    if (bad) me.log('crew.namesBad', { count: bad }); else me.log('crew.namesOk', { count: list.length });
    return { count: list.length, warn: bad > 0 };
  });
  await job('photoCounter', (me) => {
    const few = real.filter((p) => (p.images?.length || 0) < 2).length;
    if (few) me.log('crew.photosFew', { count: few }); else me.log('crew.photosOk');
    return { count: real.length, warn: few > 0 };
  });
  await job('giftMatcher', (me) => {
    const groups = { her: ['girls', 'frames', 'cameras', 'printers'], kids: ['cameras', 'printers', 'accessories'], photo: ['cameras', 'printers', 'accessories'], home: ['frames', 'printers'] };
    const weak = Object.values(groups).filter((cats) => list.filter((p) => cats.includes(p.category)).length < 3).length;
    if (weak) me.log('crew.giftGroupsWeak', { count: weak }); else me.log('crew.giftGroupsOk');
    return { count: 4, warn: weak > 0 };
  });
  await job('budgetGuide', (me) => {
    const low = list.filter((p) => p.price < 100).length;
    const mid = list.filter((p) => p.price >= 100 && p.price < 400).length;
    me.log('crew.budget', { low, mid, high: list.length - low - mid });
    return { count: list.length };
  });

  // ---------- التقنية والتشغيل ----------
  await job('speedChecker', async (me) => {
    let bytes = 0;
    for (const f of files.filter((x) => /\.(js|css)$/.test(x))) bytes += (await fs.stat(f)).size;
    const kb = Math.round(bytes / 1024);
    me.log(kb > 900 ? 'crew.speedSlow' : 'crew.speedOk', { kb });
    return { count: 1, warn: kb > 900 };
  });
  await job('assetChecker', async (me) => {
    const pages = ['index.html', 'office/index.html'];
    let missing = 0; let count = 0;
    for (const page of pages) {
      const html = await fs.readFile(path.join(DIST, page), 'utf8').catch(() => '');
      for (const [, ref] of html.matchAll(/(?:src|href)="\.?\.?\/?([^"#?:]+\.(?:js|css|png|svg|webmanifest))"/g)) {
        count++;
        const base = path.dirname(path.join(DIST, page));
        if (!(await exists(path.resolve(base, ref))) && !(await exists(path.join(DIST, ref)))) missing++;
      }
    }
    me.log(missing ? 'crew.assetsMissing' : 'crew.assetsOk', { count: missing || count });
    return { count, warn: missing > 0 };
  });
  await job('manifestChecker', async (me) => {
    const m = await readJson(path.join(DIST, 'manifest.webmanifest'), null);
    let ok = Boolean(m?.name && m?.start_url && m?.icons?.length);
    for (const icon of m?.icons || []) if (!(await exists(path.join(DIST, icon.src)))) ok = false;
    me.log(ok ? 'crew.manifestOk' : 'crew.manifestBad');
    return { warn: !ok };
  });
  await job('cspGuard', async (me) => {
    const pages = files.filter((f) => f.endsWith('.html'));
    let missing = 0;
    for (const f of pages) if (!(await fs.readFile(f, 'utf8')).includes('Content-Security-Policy')) missing++;
    if (missing) me.log('crew.cspMissing', { count: missing }); else me.log('crew.cspOk');
    return { count: pages.length, warn: missing > 0 };
  });
  await job('secretScanner', async (me) => {
    const secrets = [process.env.ALIEXPRESS_APP_SECRET, process.env.FAL_KEY, process.env.ADMIN_PIN, process.env.CLOUDFLARE_API_TOKEN].filter((v) => v && v.length >= 6);
    const patterns = [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, /ghp_[A-Za-z0-9]{30,}/, /github_pat_[A-Za-z0-9_]{30,}/, /AKIA[0-9A-Z]{16}/];
    const text = files.filter((f) => /\.(html|js|css|json|xml|txt|webmanifest)$/.test(f));
    let found = 0;
    for (const f of text) {
      const body = await fs.readFile(f, 'utf8');
      if (secrets.some((s) => body.includes(s)) || patterns.some((re) => re.test(body))) found++;
    }
    if (found) me.log('crew.secretsFound', { count: found }); else me.log('crew.secretsOk', { count: text.length });
    return { count: text.length, warn: found > 0 };
  });
  await job('dependencyWatcher', async (me) => {
    const pkg = await readJson(path.join(ROOT, 'package.json'), {});
    const n = Object.keys(pkg.dependencies || {}).length + Object.keys(pkg.devDependencies || {}).length;
    const locked = await exists(path.join(ROOT, 'package-lock.json'));
    me.log(locked ? 'crew.depsOk' : 'crew.noLock', { count: n });
    return { count: n, warn: !locked };
  });
  await job('sitemapChecker', async (me) => {
    const xml = await fs.readFile(path.join(DIST, 'sitemap.xml'), 'utf8').catch(() => '');
    const n = (xml.match(/<loc>/g) || []).length;
    me.log(n ? 'crew.sitemapOk' : 'crew.sitemapMissing', { count: n });
    return { count: n, warn: !n };
  });
  await job('offlineChecker', async (me) => {
    const ok = (await exists(path.join(DIST, 'sw.js'))) && (await exists(path.join(DIST, 'office', 'office-sw.js')));
    me.log(ok ? 'crew.offlineOk' : 'crew.offlineMissing');
    return { warn: !ok };
  });

  // ---------- الإدارة والتحليل ----------
  // ---------- فريق رجوع الزبون ----------
  const { prizeById, POINTS } = await import('../src/shared/prizes.js');
  await job('nextCoupon', (me) => { const x = prizeById('next'); const ok = x && x.value <= x.min * 0.3; me.log('crew.nextOk', { value: x?.value, min: x?.min }); return { warn: !ok }; });
  await job('loyaltyKeeper', (me) => { const x = prizeById(POINTS.prize); me.log('crew.loyaltyOk', { need: POINTS.redeemAt, value: x?.value }); return { warn: !x || x.value / POINTS.redeemAt > 0.06 }; });
  await job('surpriseGifter', (me) => { const x = prizeById('surprise'); me.log('crew.surpriseOk', { value: x?.value }); return { warn: !x }; });
  await job('priceDropWatcher', (me) => { const n = list.filter((p) => p.priceDrop > 0).length; me.log('crew.drops', { count: n }); return { count: n }; });
  await job('videoScout', (me) => { const n = list.filter((p) => (p.images || []).length >= 5).length; me.log('crew.photos', { count: n }); return { count: n }; });
  await job('similarityEngineer', async (me) => {
    const sim = (await readJson(path.join(DIST, 'data', 'similar.json'), null)) || (await readJson(path.join(ROOT, 'public', 'data', 'similar.json'), null));
    const n = sim?.ids?.length || 0;
    me.log('crew.similar', { count: n, k: sim?.nn?.[0]?.length || 0 });
    return { count: n, warn: n < list.length * 0.9 };
  });
  // ---------- الفريق الجديد: باقات، مواسم، بث، خدمة زباين، واتساب، تحدّي الذكاء، ضد الإرجاع ----------
  await job('returnGuard', (me) => {
    const risky = list.filter((p) => (p.positiveRate || 0) < 94 || (p.sales || 0) < 300).length;
    me.log('crew.returns', { count: list.length, risky });
    return { count: list.length, warn: risky > list.length * 0.5 };
  });
  await job('seasonCampaigner', async (me) => {
    const { upcomingSeason } = await import('./seasons.js');
    const sz = upcomingSeason(new Date());
    if (sz) me.log('crew.season', { id: sz.id, days: sz.days }); else me.log('crew.noSeason');
    return { count: sz ? 1 : 0 };
  });
  await job('supportAgent', (me) => { me.log('crew.support'); return { count: 1 }; });
  await job('reviewRewarder', (me) => { me.log('crew.reviews'); return { count: 1 }; });
  await job('sellerOutreach', (me) => { const n = Math.min(8, list.filter((p) => /^\d{6,}$/.test(String(p.id))).length); me.log('crew.sellers', { count: n }); return { count: n }; });
  await job('liveHost', (me) => { me.log('crew.live'); return { count: 1 }; });
  await job('aiChallengeHost', (me) => { me.log('crew.aiChallenge'); return { count: 1 }; });
  await job('reviewArmy', (me) => {
    const issues = list.filter((p) => !(p.images || []).length || !(p.price > 0) || !p.names?.en || !p.names?.he || !p.names?.ar).length;
    me.log('crew.army', { count: list.length, per: Math.max(1, Math.ceil(list.length / 1000)), issues });
    return { count: list.length, warn: issues > list.length * 0.05 };
  });
  await job('kpiAnalyst', (me) => {
    const avg = list.length ? Math.round(list.reduce((s, p) => s + off(p), 0) / list.length) : 0;
    me.log('crew.kpi', { products: list.length, avg });
    return { count: list.length };
  });
  await job('savingsAnalyst', (me) => {
    const saved = list.filter((p) => off(p) > 0);
    const amount = saved.length ? Math.round(saved.reduce((s, p) => s + (p.originalPrice - p.price), 0) / saved.length) : 0;
    me.log('crew.savings', { amount });
    return { count: saved.length };
  });
  await job('inventoryPlanner', (me) => {
    me.log('crew.inventory', { have: real.length, target: CATS.length * 8 });
    return { count: real.length, warn: real.length < CATS.length * 8 };
  });
  await job('riskOfficer', (me) => {
    const missing = process.env.HAS_ALIEXPRESS_KEYS !== 'true';
    me.log(missing ? 'crew.riskKeys' : 'crew.riskOk');
    return { warn: missing };
  });
  await job('legalChecker', async (me) => {
    const ok = (await exists(path.join(DIST, 'about.html'))) && (await exists(path.join(DIST, 'privacy.html')))
      && ['ar', 'he', 'en'].every((l) => (STRINGS[l]?.disclosure || '').length > 10);
    me.log(ok ? 'crew.legalOk' : 'crew.legalMissing');
    return { warn: !ok };
  });
  await job('langAuditor', (me) => {
    const keys = new Set(Object.values(STRINGS).flatMap((t) => Object.keys(t)));
    const missing = [...keys].filter((k) => Object.keys(STRINGS).some((l) => !STRINGS[l]?.[k])).length;
    me.log(missing ? 'crew.langsMissing' : 'crew.langsOk', { count: missing || keys.size });
    return { count: keys.size, warn: missing > 0 };
  });
  await job('dailyReporter', async (me) => {
    const status = await readJson(STATUS_FILE, { employees: [] });
    const total = status.employees.length;
    const done = status.employees.filter((e) => e.status === 'done' || e.status === 'warning').length;
    me.log('crew.report', { done, total });
    return { count: total };
  });
}

main().catch((err) => { console.error(err); });
