// قسم علم النفس (20) وفريق مراجعة المنتجات (80)
// - علماء النفس: كل واحد بيفحص إذا مبدأه مطبّق فعلاً بالكود والبيانات
// - المراجعين: المنتجات بتتقسّم عليهم بالتساوي (حسب رقم المنتج)، وكل واحد بيفحص حصته
import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT, makeEmployee, readJson } from './office-store.js';
import { SQUAD_SIZE, squadId } from '../src/office/crew2.js';

const DIST = path.join(ROOT, 'dist');
const ALI = /^https:\/\/([a-z0-9-]+\.)*(aliexpress\.(com|us|ru)|s\.click\.aliexpress\.com|a\.aliexpress\.com)\//i;
const off = (p) => (p.originalPrice > p.price && p.price > 0 ? Math.round((1 - p.price / p.originalPrice) * 100) : 0);
const exists = (f) => fs.access(f).then(() => true, () => false);

// رقم ثابت لكل منتج، حتى يضل عند نفس المراجع كل يوم
const shardOf = (id) => {
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % SQUAD_SIZE;
};

function problems(p, demo) {
  const out = [];
  if (!demo && !(p.images?.length >= 1)) out.push('image');
  if (!(p.price > 0)) out.push('price');
  if (p.rating && p.rating < 4) out.push('rating');
  if (!/[؀-ۿ]/.test(p.names?.ar || '') || !/[֐-׿]/.test(p.names?.he || '') || !(p.names?.en || '').trim()) out.push('names');
  if (!demo && !ALI.test(p.link || '')) out.push('link');
  return out;
}

async function main() {
  const catalog = (await readJson(path.join(DIST, 'data', 'products.json'), null)) || (await readJson(path.join(ROOT, 'public', 'data', 'products.json'), { products: [] }));
  const products = catalog.products || [];
  const src = await fs.readFile(path.join(ROOT, 'src', 'App.jsx'), 'utf8');
  const has = (s) => src.includes(s);

  // ---------- قسم علم النفس ----------
  const checks = {
    socialProof: () => ({ count: products.filter((p) => p.sales > 0 || p.rating).length }),
    scarcity: () => (has('function DealsTab') && has('function Countdown') ? { what: 'limited' } : null),
    urgency: () => (has('function Countdown') ? { what: 'countdown' } : null),
    anchoring: () => ({ count: products.filter((p) => off(p) > 0).length }),
    reciprocity: () => (has('function OccasionReminder') && has('function LuckyWheel') ? { what: 'free' } : null),
    variableReward: () => (has('function LuckyWheel') ? { what: 'wheel' } : null),
    faces: async () => ((await fs.readFile(path.join(ROOT, 'public', 'icons', 'logo.svg'), 'utf8').catch(() => '')).includes('Q256') ? { what: 'logo' } : null),
    choiceOverload: () => (has('deals.slice(0, 3)') ? { what: 'sections' } : null),
    endowment: () => (has('function GiftBoxTab') ? { what: 'box' } : null),
    commitment: () => (has("t('welcome.ask')") ? { what: 'welcome' } : null),
    personalization: () => (has('function AdvisorTab') ? { what: 'advisor' } : null),
    lossAversion: () => (has("'fav.priceDropped'") && has('function Countdown') ? { what: 'loss' } : null),
    bandwagon: () => (has("t('home.forYou')") ? { what: 'rank' } : null),
    charmPricing: () => ({ count: products.filter((p) => /\.(9\d?|49|99)$/.test(String(p.price))).length }),
    microcopy: () => (has("t('product.buyOn')") && has("'box.add'") ? { what: 'buttons' } : null),
    habit: () => (has('function LuckyWheel') && has("t('nudge.title')") ? { what: 'habit' } : null),
    trust: async () => ((await exists(path.join(ROOT, 'public', 'about.html'))) && has("t('product.secure')") ? { what: 'trust' } : null),
    storytelling: () => ({ count: products.filter((p) => p.tagline && Object.values(p.tagline).some(Boolean)).length }),
    firstImpression: () => (has("t('welcome.title')") && has("t('promo.upTo'") ? { what: 'first' } : null)
  };
  let applied = 0;
  for (const [id, check] of Object.entries(checks)) {
    const me = makeEmployee(id);
    const r = await check();
    if (r && r.what) { me.log('psy.applied', { what: r.what }); applied++; }
    else if (r && r.count > 0) { me.log('psy.count', { count: r.count }); applied++; }
    else me.log('psy.missing');
    await me.done(r?.count ?? 1, r && (r.what || r.count > 0) ? 'done' : 'warning');
  }
  const lead = makeEmployee('psychLead');
  lead.log('psy.lead', { done: applied, total: Object.keys(checks).length });
  await lead.done(applied);

  // ---------- فريق المراجعة ----------
  const real = products.filter((p) => !p.demo);
  const list = real.length ? real : products;
  const shards = Array.from({ length: SQUAD_SIZE }, () => []);
  for (const p of list) shards[shardOf(p.id)].push(p);
  for (let i = 0; i < SQUAD_SIZE; i++) {
    const me = makeEmployee(squadId(i + 1));
    const mine = shards[i];
    if (!mine.length) { me.log('squad.idle'); await me.done(0, 'idle'); continue; }
    const bad = mine.filter((p) => problems(p, Boolean(p.demo)).length > 0).length;
    me.log(bad ? 'squad.issues' : 'squad.ok', { count: mine.length, bad });
    await me.done(mine.length, bad ? 'warning' : 'done');
  }
}

main().catch((err) => console.error(err));
