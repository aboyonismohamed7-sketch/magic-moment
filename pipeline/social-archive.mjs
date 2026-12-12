// =====================================================================
// أمينة مكتبة السوشيال (لين): كل تشكيلة جديدة (ريلز + كاروسيل + كابشن) بتنحفظ للأبد تقريباً
// بتنحفظ كـ "إصدار" بـ GitHub (مش جوّا الكود، فالمشروع ما بيتقّل) — آخر 60 تشكيلة (~15 يوم)
// وبتكتب social/library.json اللي المكتب بيعرض منه "المكتبة": كل المحتوى الجاهز للنشر
// =====================================================================
import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT, makeEmployee } from './office-store.js';

const OUT = path.join(ROOT, 'dist', 'social');
const { GITHUB_TOKEN, GITHUB_REPOSITORY } = process.env;
const API = `https://api.github.com/repos/${GITHUB_REPOSITORY}`;
const KEEP = 60;
const MIME = { '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json' };

async function gh(url, opts = {}) {
  const res = await fetch(url.startsWith('http') ? url : `${API}${url}`, {
    ...opts,
    headers: { Authorization: `Bearer ${GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opts.headers || {}) }
  });
  if (!res.ok && res.status !== 404) throw new Error(`github ${res.status} ${url.split('?')[0].slice(-60)}`);
  return res.status === 404 ? null : res.status === 204 ? {} : res.json();
}

async function socialReleases() {
  const all = [];
  for (let page = 1; page <= 5; page++) {
    const list = await gh(`/releases?per_page=100&page=${page}`);
    if (!list?.length) break;
    all.push(...list.filter((r) => /^social-\d{4}-\d{2}-\d{2}-s\d$/.test(r.tag_name)));
    if (list.length < 100) break;
  }
  return all.sort((a, b) => b.tag_name.localeCompare(a.tag_name));
}

async function main() {
  const me = makeEmployee('socialLibrarian');
  if (!GITHUB_TOKEN || !GITHUB_REPOSITORY) { me.log('lib.off'); await me.done(0, 'idle'); return; }
  try {
    const plan = JSON.parse(await fs.readFile(path.join(OUT, 'plan.json'), 'utf8').catch(() => 'null'));
    let added = 0;
    if (plan?.id && plan.posts?.length) {
      const tag = `social-${plan.id}`;
      const exists = await gh(`/releases/tags/${tag}`);
      if (!exists) {
        // الخطة كاملة جوّا وصف الإصدار (المكتب بيقراها بدون تحميل إضافي)
        const body = `Lumi social set ${plan.id} — ready-to-post reels, carousels and captions.\n\n<!--plan:${Buffer.from(JSON.stringify({ id: plan.id, date: plan.date, slot: plan.slot, posts: plan.posts })).toString('base64')}-->`;
        const rel = await gh('/releases', { method: 'POST', body: JSON.stringify({ tag_name: tag, name: `Social ${plan.id}`, body, make_latest: 'false', prerelease: true }) });
        const files = [...new Set(plan.posts.flatMap((p) => p.files || []))];
        for (const f of files) {
          const buf = await fs.readFile(path.join(OUT, f)).catch(() => null);
          if (!buf) continue;
          const up = `https://uploads.github.com/repos/${GITHUB_REPOSITORY}/releases/${rel.id}/assets?name=${encodeURIComponent(f)}`;
          await gh(up, { method: 'POST', headers: { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' }, body: buf });
        }
        added = 1;
      }
    }
    // مكتبة: آخر 60 تشكيلة؛ الأقدم بتنشال
    const rels = await socialReleases();
    for (const old of rels.slice(KEEP)) {
      await gh(`/releases/${old.id}`, { method: 'DELETE' }).catch(() => null);
      await gh(`/git/refs/tags/${old.tag_name}`, { method: 'DELETE' }).catch(() => null);
    }
    const sets = [];
    for (const r of rels.slice(0, KEEP)) {
      const m = String(r.body || '').match(/<!--plan:([A-Za-z0-9+/=]+)-->/);
      if (!m) continue;
      let p; try { p = JSON.parse(Buffer.from(m[1], 'base64').toString('utf8')); } catch { continue; }
      const urls = Object.fromEntries((r.assets || []).map((a) => [a.name, a.browser_download_url]));
      const posts = (p.posts || []).map((post) => ({ ...post, urls: (post.files || []).map((f) => urls[f]).filter(Boolean) })).filter((post) => post.urls.length);
      if (posts.length) sets.push({ id: p.id, date: p.date, slot: p.slot, posts });
    }
    await fs.mkdir(OUT, { recursive: true });
    await fs.writeFile(path.join(OUT, 'library.json'), JSON.stringify({ updated: new Date().toISOString(), sets }));
    const reels = sets.reduce((x, s) => x + s.posts.filter((p) => p.type === 'reel').length, 0);
    const carousels = sets.reduce((x, s) => x + s.posts.filter((p) => p.type !== 'reel').length, 0);
    me.log('lib.saved', { added, sets: sets.length, reels, carousels });
    await me.done(sets.length);
  } catch (err) {
    me.log('error', { message: String(err.message).slice(0, 160) });
    await me.done(0, 'warning');
  }
}
main();
