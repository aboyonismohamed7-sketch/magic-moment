// قسم النمو والأفكار: 4 موظفين بيقرأوا بيانات المتجر كل يوم وبيكتبوا أفكار للمدير
// - رنا (أفكار مالية): من وين نجيب مصاري أكثر
// - آدم (أفكار الميزات): شو نزيد على التطبيق عشان يجذب الزبون
// - تالا (الاسم والماركة): بتقيّم اسم التطبيق وبتقترح بدائل
// - لمى (منسّقة الألوان): بتفحص إن ألوان التطبيق مريحة وواضحة وبتشجّع على الشراء
// كل إشي هون قواعد ثابتة وبيانات حقيقية، بدون أي خدمة مدفوعة.
import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT, makeEmployee } from './office-store.js';
import { upcomingSeason } from './seasons.js';
import { CATEGORY_IDS } from '../src/shared/categories.js';

const DIST = path.join(ROOT, 'dist');
const dayOfYear = Math.floor((Date.now() - Date.UTC(new Date().getUTCFullYear(), 0, 0)) / 864e5);
const discount = (p) => (p.originalPrice > p.price && p.price > 0 ? Math.round((1 - p.price / p.originalPrice) * 100) : 0);

async function loadProducts() {
  for (const file of [path.join(DIST, 'data', 'products.json'), path.join(ROOT, 'public', 'data', 'products.json')]) {
    try { return JSON.parse(await fs.readFile(file, 'utf8')).products || []; } catch { /* جرّب اللي بعده */ }
  }
  return [];
}

// ---------------- رنا: أفكار مالية ----------------
async function moneyIdeas(products) {
  const me = makeEmployee('moneyIdeas');
  const real = products.filter((p) => !p.demo);
  const list = real.length ? real : products;
  let ideas = 0;

  const season = upcomingSeason();
  if (season) {
    me.log('idea.season', { id: season.id, days: Math.max(0, season.days) }); ideas++;
  }
  const best = [...list].sort((a, b) => discount(b) - discount(a))[0];
  if (best && discount(best) >= 30) { me.log('idea.bigDeal', { off: discount(best) }); ideas++; }

  const cheap = list.filter((p) => p.price > 0 && p.price <= 50).length;
  if (cheap > 0) { me.log('idea.cheap', { count: cheap }); ideas++; }

  const counts = {};
  for (const p of list) counts[p.category] = (counts[p.category] || 0) + 1;
  const cats = [...CATEGORY_IDS];
  const weakest = cats.sort((a, b) => (counts[a] || 0) - (counts[b] || 0))[0];
  me.log('idea.needMore', { cat: weakest, count: counts[weakest] || 0 }); ideas++;

  me.log('idea.giftBox'); ideas++;
  me.log('idea.whatsapp'); ideas++;
  if (!real.length) { me.log('idea.unlockApi'); ideas++; }
  await me.done(ideas);
}

// ---------------- آدم: أفكار ميزات ----------------
// done: موجودة بالتطبيق | next: مقترحة للمدير
const FEATURES = [
  ['giftBox', 'done'], ['tryCamera', 'done'], ['flashDeals', 'done'], ['shareWhatsapp', 'done'],
  ['priceAlert', 'done'], ['giftCard', 'next'], ['spinWheel', 'done'], ['reviewsPhotos', 'next'],
  ['occasionReminder', 'done'], ['aiTryOn', 'next'], ['compare', 'next'], ['bundles', 'done']
];
async function featureScout() {
  const me = makeEmployee('featureScout');
  const done = FEATURES.filter(([, s]) => s === 'done');
  const next = FEATURES.filter(([, s]) => s === 'next');
  me.log('feature.doneCount', { count: done.length });
  // كل يوم بيقترح فكرتين مختلفات بالدور
  for (let i = 0; i < 2; i++) me.log(`feature.${next[(dayOfYear * 2 + i) % next.length][0]}`);
  await me.done(2);
}

// ---------------- تالا: الاسم والماركة ----------------
const NAME_OPTIONS = ['Gifty', 'WowBox', 'Hadiya'];
async function brandExpert() {
  const me = makeEmployee('brandExpert');
  me.log('brand.current');
  for (const name of NAME_OPTIONS) me.log('brand.option', { name });
  me.log('brand.advice');
  await me.done(NAME_OPTIONS.length);
}

// ---------------- لمى: الألوان ----------------
// بتحسب وضوح النص على كل لون (معيار WCAG: لازم 4.5 أو أكثر للنص العادي، و3 للنص الكبير)
const PALETTE = {
  header: { bg: '#0F766E', fg: '#FFFFFF', large: true },
  button: { bg: '#EA580C', fg: '#FFFFFF', large: true },
  price: { bg: '#FFFFFF', fg: '#E11D48', large: true },
  body: { bg: '#FFF7F2', fg: '#18181B', large: false },
  muted: { bg: '#FFFFFF', fg: '#71717A', large: false }
};
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

async function colorDesigner() {
  const me = makeEmployee('colorDesigner');
  let low = 0;
  for (const [part, { bg, fg, large }] of Object.entries(PALETTE)) {
    const ratio = contrast(bg, fg);
    if (ratio < (large ? 3 : 4.5)) { me.log('color.low', { part, ratio: ratio.toFixed(1) }); low++; }
  }
  if (!low) me.log('color.ok', { count: Object.keys(PALETTE).length });
  for (const k of ['trust', 'action', 'urgency', 'warm']) me.log(`color.${k}`);
  await me.done(Object.keys(PALETTE).length, low ? 'warning' : 'done');
}

async function main() {
  const products = await loadProducts();
  for (const job of [() => moneyIdeas(products), featureScout, brandExpert, colorDesigner]) {
    try { await job(); } catch (err) { console.error(err); }
  }
}

main();
