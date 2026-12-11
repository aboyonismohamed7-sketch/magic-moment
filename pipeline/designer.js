// =====================================================================
// الموظفة 21: نادين — مصممة الواجهة
// بعد بناء التطبيق، بتفتح المتجر والمكتب بثلاث لغات على شاشة موبايل وبتفحص:
// أخطاء برمجية، نصوص مش مترجمة، صفحة أعرض من الشاشة، صور خربانة، واتجاه الصفحة
// إذا لقت مشاكل: بتكتبها بتقريرها وبتفتح طلب تصليح (Issue) على GitHub
// =====================================================================
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openIssue, hasOpenIssue } from './requests.js';
import { appendEmployee } from './office-store.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const PIN = process.env.ADMIN_PIN || '';
const ISSUE_PREFIX = '[تصميم]';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.mp4': 'video/mp4', '.svg': 'image/svg+xml' };

// سيرفر صغير لملفات dist (مع منع الخروج برّا المجلد)
function serve() {
  const server = http.createServer(async (req, res) => {
    try {
      let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (rel.endsWith('/')) rel += 'index.html';
      const file = path.normalize(path.join(DIST, rel));
      if (!file.startsWith(DIST)) { res.writeHead(403); res.end(); return; }
      const data = await fs.readFile(file);
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
      res.end(data);
    } catch { res.writeHead(404); res.end(); }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const KEY_PATTERN = /\b(?:app|nav|store|cat|product|frame|magic|advisor|fav|settings|search|home|install|footer|office|gate|tab|dept|sum|team|mode|stats|status|emp|log|demo|toast|common|disclosure|box|try|sets|wheel|remind|promo|deals|account|crew|idea|feature|brand|color)\.[A-Za-z][\w.]*\b/g;

async function checkPage(browser, url, lang, expectedDir, initScript, pin = '') {
  const issues = [];
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await context.addInitScript(initScript);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|blocked by CORS policy|net::ERR_/.test(m.text())) errors.push(m.text()); });
  await page.goto(url, { waitUntil: 'load', timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(1500);
  // المكتب مقفل: نادين بتفتحه بالرمز عشان تفحص الشاشات من جوّا
  if (pin && (await page.locator('input[type=password]').count())) {
    await page.fill('input[type=password]', pin);
    await page.click('button[type=submit]');
    await page.waitForTimeout(6000);
  }

  const result = await page.evaluate((pattern) => {
    const text = document.body.innerText || '';
    const keys = [...new Set(text.match(new RegExp(pattern, 'g')) || [])];
    const overflow = document.documentElement.scrollWidth - window.innerWidth;
    const broken = [...document.images].filter((img) => img.complete && img.naturalWidth === 0 && img.src.startsWith(location.origin)).length;
    return { keys, overflow, broken, dir: document.documentElement.dir, empty: text.trim().length < 20 };
  }, KEY_PATTERN.source);

  if (errors.length) issues.push({ type: 'jsError', detail: errors.slice(0, 3).join(' | ').slice(0, 300) });
  if (result.keys.length) issues.push({ type: 'missingText', detail: result.keys.slice(0, 8).join(', ') });
  if (result.overflow > 4) issues.push({ type: 'overflow', detail: `${result.overflow}px` });
  if (result.broken) issues.push({ type: 'brokenImages', detail: String(result.broken) });
  if (result.dir !== expectedDir) issues.push({ type: 'direction', detail: `${result.dir} ≠ ${expectedDir}` });
  if (result.empty) issues.push({ type: 'emptyPage', detail: '' });
  await context.close();
  return issues.map((i) => ({ ...i, lang }));
}

async function main() {
  const startedAt = new Date().toISOString();
  const entry = { id: 'designer', status: 'working', processed: 0, log: [], startedAt, finishedAt: null };
  const log = (key, params = {}) => { entry.log.push({ key, params, at: new Date().toISOString() }); console.log(`[designer] ${key}`, params); };

  let chromium;
  try { ({ chromium } = await import('playwright')); } catch {
    log('designNoBrowser');
    entry.status = 'waiting';
    return finish(entry);
  }

  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const all = [];
  const langs = { ar: 'rtl', he: 'rtl', en: 'ltr' };
  let pages = 0;
  let browser;
  try {
    browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  } catch (err) {
    server.close();
    log('designNoBrowser');
    entry.status = 'waiting';
    return finish(entry);
  }
  try {
    for (const [lang, dir] of Object.entries(langs)) {
      const store = await checkPage(browser, `${base}/`, lang, dir, `localStorage.setItem('mm.lang', JSON.stringify('${lang}'));`);
      const office = await checkPage(browser, `${base}/office/`, lang, dir, `localStorage.setItem('mmo.lang', JSON.stringify('${lang}'));`, PIN);
      all.push(...store.map((i) => ({ ...i, page: 'store' })), ...office.map((i) => ({ ...i, page: 'office' })));
      pages += 2;
    }
  } finally {
    await browser.close().catch(() => {});
    server.close();
  }

  entry.processed = pages;
  if (!all.length) {
    log('designOk', { pages });
    entry.status = 'done';
  } else {
    log('designIssues', { count: all.length, pages });
    for (const i of all.slice(0, 3)) log('designIssue', { page: i.page, lang: i.lang, type: i.type, detail: i.detail });
    entry.status = 'warning';
    try {
      if (!(await hasOpenIssue(ISSUE_PREFIX))) {
        const body = [
          'تقرير نادين (مصممة الواجهة) — مشاكل لقتها بالفحص اليومي:',
          '',
          '| الصفحة | اللغة | المشكلة | التفاصيل |',
          '|---|---|---|---|',
          ...all.map((i) => `| ${i.page} | ${i.lang} | ${i.type} | ${String(i.detail).replace(/\|/g, '/')} |`),
          '',
          'ابعت هالتقرير لـ Claude عشان يصلّح المشاكل.'
        ].join('\n');
        const number = await openIssue(`${ISSUE_PREFIX} ${all.length} مشكلة بالتصميم`, body);
        if (number) log('reportOpened', { number });
      }
    } catch (err) { log('error', { message: `issue: ${err.message}` }); }
  }
  return finish(entry);
}

async function finish(entry) {
  entry.finishedAt = new Date().toISOString();
  await appendEmployee(entry);
}

main().catch(async (err) => {
  console.error(err);
  await finish({ id: 'designer', status: 'error', processed: 0, log: [{ key: 'error', params: { message: String(err.message).slice(0, 200) }, at: new Date().toISOString() }], startedAt: null, finishedAt: null });
});
