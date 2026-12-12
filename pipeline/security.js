// =====================================================================
// فريق الأمان والسايبر — بيشتغل كل ساعة (24/7) مع كل دوام
// كل فحص هون حقيقي: على ملفات المستودع، وعلى المتجر والسيرفر والمكتب الحقيقيين
// إذا لقوا مشكلة خطيرة جديدة: رنّة على تلفون صاحب التطبيق (ntfy)
// سجلات GitHub عامة: ما بنطبع ولا سر، بس أسماء الملفات وعدد المشاكل
// =====================================================================
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import { ROOT, makeEmployee } from './office-store.js';

const SITE = 'https://aboyonismohamed7-sketch.github.io/magic-moment/';
const API = (process.env.API_URL || 'https://magic-moment-api.lumi-shop.workers.dev').replace(/\/$/, '');
const OFFICE = 'https://lumi-office.lumi-shop.workers.dev/office/';
const STATE = path.join(ROOT, 'pipeline', 'security-state.json');
const token = process.env.ORDERS_ADMIN_TOKEN || '';
const EVIL = 'https://evil.example';

const problems = []; // {sev: 'critical'|'warn', key}
const get = (url, opts = {}) => fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(25000), ...opts });

async function job(id, work) {
  const me = makeEmployee(id);
  try {
    const r = (await work(me)) || {};
    await me.done(r.count ?? 1, r.bad ? 'warning' : 'done');
  } catch (err) {
    me.log('error', { message: String(err.message).slice(0, 160) });
    await me.done(0, 'warning');
  }
}

// أنماط أسرار حقيقية (مفاتيح، توكنات، مفاتيح خاصة) — بنفحص كل ملف بالمستودع العام
const SECRET_PATTERNS = [
  /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{36,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{40,}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/,
  /\bsk_live_[A-Za-z0-9]{20,}\b/,
  /\bAIza[0-9A-Za-z_-]{35}\b/,
  /\b(?:PAYPAL_CLIENT_SECRET|ALIEXPRESS_APP_SECRET|CJ_API_KEY|CLOUDFLARE_API_TOKEN|ADMIN_PIN|NEW_ADMIN_PIN|ORDERS_ADMIN_TOKEN|FAL_KEY|GROW_API_KEY)\s*[:=]\s*["'][A-Za-z0-9_\-+/=]{8,}["']/
];

async function main() {
  // 1) كاشف الأسرار
  await job('secretScanner', async (me) => {
    const files = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter((f) => f && !/\.(enc|png|jpe?g|webp|gif|mp4|mp3|woff2?|ico|zip)$/i.test(f) && !f.startsWith('node_modules/'));
    const hits = [];
    for (const f of files) {
      const text = await fs.readFile(path.join(ROOT, f), 'utf8').catch(() => '');
      if (text.length > 2_000_000) continue;
      if (SECRET_PATTERNS.some((re) => re.test(text))) hits.push(f);
    }
    if (hits.length) problems.push({ sev: 'critical', key: `secret:${hits.join(',')}` });
    me.log(hits.length ? 'sec.secretsFound' : 'sec.secretsOk', { count: files.length, files: hits.slice(0, 5).join(', ') });
    return { count: files.length, bad: hits.length > 0 };
  });

  // 2) حارس الخزنة: تقارير المكتب ما بتنزل للموقع إلا مشفّرة
  await job('vaultGuard', async (me) => {
    const leaks = [];
    for (const f of ['team-status.json', 'history.json', 'earnings.json', 'brains.json']) {
      const r = await get(`${SITE}data/${f}`).catch(() => null);
      if (r?.status === 200) leaks.push(f);
    }
    const enc = await get(`${SITE}data/office.enc`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const sealed = !enc || (enc.ct || enc.data || enc.cipher) && !enc.status && !enc.employees;
    if (leaks.length || !sealed) problems.push({ sev: 'critical', key: `vault:${leaks.join(',')}:${sealed}` });
    me.log(leaks.length || !sealed ? 'sec.vaultLeak' : 'sec.vaultOk', { files: leaks.join(', ') });
    return { bad: leaks.length > 0 || !sealed };
  });

  // 3) مدقق المكتبات (ثغرات معروفة بالحزم)
  await job('depAuditor', async (me) => {
    let crit = 0; let high = 0;
    try {
      execFileSync('npm', ['audit', '--omit=dev', '--json'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    } catch (e) {
      try { const v = JSON.parse(e.stdout || '{}').metadata?.vulnerabilities || {}; crit = v.critical || 0; high = v.high || 0; } catch { /* */ }
    }
    if (crit) problems.push({ sev: 'critical', key: `deps:${crit}` });
    else if (high) problems.push({ sev: 'warn', key: `deps-high:${high}` });
    me.log(crit || high ? 'sec.depsBad' : 'sec.depsOk', { critical: crit, high });
    return { bad: crit + high > 0 };
  });

  // 4) مختبر الاختراق: بيحاول يدخل على السيرفر زي المخترق (بدون رمز، من موقع غريب، بملف ضخم، بسكربت)
  await job('apiPenTester', async (me) => {
    const fails = [];
    const noTok = await get(`${API}/admin/orders`).catch(() => null);
    if (!noTok || ![401, 429].includes(noTok.status)) fails.push(`admin-no-token:${noTok?.status}`);
    const badTok = await get(`${API}/admin/orders`, { headers: { Authorization: 'Bearer x'.padEnd(70, 'x') } }).catch(() => null);
    if (!badTok || ![401, 429].includes(badTok.status)) fails.push(`admin-bad-token:${badTok?.status}`);
    const evil = await get(`${API}/products?q=watch&page=1`, { headers: { Origin: EVIL } }).catch(() => null);
    if (!evil || evil.status !== 403) fails.push(`cors:${evil?.status}`);
    const big = await get(`${API}/checkout`, { method: 'POST', headers: { Origin: 'https://aboyonismohamed7-sketch.github.io', 'Content-Type': 'application/json' }, body: 'x'.repeat(30_000) }).catch(() => null);
    if (!big || big.status !== 413) fails.push(`size:${big?.status}`);
    const xss = await get(`${API}/products?q=${encodeURIComponent('<script>alert(1)</script>')}&page=1&lang=en`, { headers: { Origin: 'https://aboyonismohamed7-sketch.github.io' } }).then((r) => r.text()).catch(() => '');
    if (/<script>alert/i.test(xss)) fails.push('xss-reflect');
    const voice = await get(`${API}/voice-search`, { method: 'POST', headers: { Origin: 'https://aboyonismohamed7-sketch.github.io', 'Content-Type': 'audio/wav' }, body: 'not audio at all, just text pretending'.repeat(40) }).catch(() => null);
    if (!voice || voice.status !== 400) fails.push(`voice-validate:${voice?.status}`);
    if (fails.length) problems.push({ sev: fails.some((f) => f.startsWith('admin')) ? 'critical' : 'warn', key: `pen:${fails.join(',')}` });
    me.log(fails.length ? 'sec.penBad' : 'sec.penOk', { tests: 6, failed: fails.join(', ') || '-' });
    return { count: 6, bad: fails.length > 0 };
  });

  // 5) حارس الحماية بالصفحات: سياسة أمان المحتوى بالمتجر، وقفل الإطارات بالمكتب
  await job('headerGuard', async (me) => {
    const bad = [];
    const html = await get(SITE).then((r) => r.text()).catch(() => '');
    if (!/Content-Security-Policy/.test(html) || !/object-src 'none'/.test(html)) bad.push('shop-csp');
    if (/office\.enc|lumi-orders-v2/.test(html)) bad.push('shop-office-code');
    const off = await get(OFFICE).catch(() => null);
    if (off?.status === 200) {
      if (off.headers.get('x-frame-options') !== 'DENY') bad.push('office-frame');
      if (!/max-age/.test(off.headers.get('strict-transport-security') || '')) bad.push('office-hsts');
    }
    if (bad.length) problems.push({ sev: 'warn', key: `headers:${bad.join(',')}` });
    me.log(bad.length ? 'sec.headersBad' : 'sec.headersOk', { issues: bad.join(', ') || '-', office: off?.status === 200 ? 1 : 0 });
    return { bad: bad.length > 0 };
  });

  // 6) حارس الفصل: المكتب على عنوان لحاله، والمتجر ما فيه كود المكتب
  await job('separationGuard', async (me) => {
    const off = await get(OFFICE).then((r) => r.status).catch(() => 0);
    const old = await get(`${SITE}office/`).then((r) => r.text()).catch(() => '');
    const moved = off === 200 && !/assets\/office-/.test(old);
    me.log(moved ? 'sec.separated' : 'sec.notSeparated', { office: off });
    if (!moved) problems.push({ sev: 'warn', key: `sep:${off}` });
    return { bad: !moved };
  });

  // قائد الفريق: بيلخّص، وإذا في مشكلة خطيرة جديدة بيرنّ على تلفونك (مرة لكل مشكلة جديدة)
  await job('cyberLead', async (me) => {
    const crit = problems.filter((p) => p.sev === 'critical');
    const hash = crypto.createHash('sha256').update(crit.map((p) => p.key).sort().join('|')).digest('hex').slice(0, 16);
    const prev = JSON.parse(await fs.readFile(STATE, 'utf8').catch(() => '{}'));
    let sent = 0;
    if (crit.length && prev.hash !== hash && token.length >= 24) {
      const r = await fetch(`${API}/admin/notify`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, Origin: 'https://aboyonismohamed7-sketch.github.io', 'Content-Type': 'application/json' }, body: JSON.stringify({ title: '🛡️ فريق الأمان — مشكلة لازم تنحل', message: `لقينا ${crit.length} مشكلة أمان خطيرة. افتح المكتب ← الموظفين ← فريق الأمان، أو احكي مع Claude يصلحها.` }) }).catch(() => null);
      sent = r?.ok ? 1 : 0;
    }
    await fs.writeFile(STATE, `${JSON.stringify({ hash: crit.length ? hash : '', at: new Date().toISOString() })}\n`);
    me.log(crit.length ? 'sec.leadAlert' : problems.length ? 'sec.leadWarn' : 'sec.leadOk', { critical: crit.length, warn: problems.length - crit.length, sent });
    console.log(`::notice title=security::critical=${crit.length} warn=${problems.length - crit.length}`);
    return { count: problems.length, bad: crit.length > 0 };
  });
}

main();
