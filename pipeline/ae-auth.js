// =====================================================================
// تصريح علي إكسبريس (OAuth) لواجهة الدروبشيبينغ
//   node pipeline/ae-auth.js create <code>  → بيحوّل كود التصريح لـ access token
//   node pipeline/ae-auth.js refresh        → بيجدّد التوكن قبل ما يخلص، وبيحطه للفريق
// التوكن بينحفظ مشفّر بـ ADMIN_PIN بخزنة Cloudflare (KV) — مش بالمستودع العام
// (الملف القديم pipeline/ae-token.enc بينقرأ مرة وحدة للنقل وبعدين بينمسح)
// =====================================================================
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sealData, openData } from '../src/shared/vault.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const TOKEN_FILE = path.join(ROOT, 'ae-token.enc');
const REST = 'https://api-sg.aliexpress.com/rest';
const { ALIEXPRESS_APP_KEY: KEY, ALIEXPRESS_APP_SECRET: SECRET, ADMIN_PIN: PIN, GITHUB_ENV, CLOUDFLARE_API_TOKEN: CF } = process.env;
const CF_ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID || '43875978fcd2224bfaf1b878ee12a4af';

// خزنة Cloudflare KV (نفس مخزن الطلبيات، مفتاح ae:token)
let kvBase = null;
async function kv() {
  if (!CF) return null;
  if (kvBase) return kvBase;
  const api = `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT}/storage/kv/namespaces`;
  const list = await (await fetch(`${api}?per_page=100`, { headers: { Authorization: `Bearer ${CF}` } })).json().catch(() => ({}));
  const ns = (list.result || []).find((n) => n.title === 'lumi-orders');
  kvBase = ns ? `${api}/${ns.id}/values/ae%3Atoken` : null;
  return kvBase;
}

const note = (level, title, msg) => console.log(`::${level} title=${title}::${String(msg).replace(/%/g, '%25').replace(/\r?\n/g, ' ')}`);

// توقيع واجهات /rest: اسم المسار + المفاتيح مرتبة (مفتاح+قيمة)، HMAC-SHA256 بالحروف الكبيرة
function signRest(apiPath, params) {
  const base = apiPath + Object.keys(params).sort().map((k) => `${k}${params[k]}`).join('');
  return crypto.createHmac('sha256', SECRET).update(base, 'utf8').digest('hex').toUpperCase();
}

async function rest(apiPath, extra) {
  const params = { app_key: KEY, timestamp: Date.now().toString(), sign_method: 'sha256', ...extra };
  params.sign = signRest(apiPath, params);
  const res = await fetch(`${REST}${apiPath}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
    body: new URLSearchParams(params).toString()
  });
  const data = await res.json().catch(() => ({}));
  if (!data.access_token) {
    // ما منطبع الرد كامل؛ بس الكود والرسالة (ما فيهم أسرار)
    throw new Error(`${apiPath}: ${data.code ?? res.status} ${data.message || data.msg || data.error_msg || ''}`.trim());
  }
  return data;
}

const toMs = (v, fallbackSec) => {
  const n = Number(v);
  if (n > 1e12) return n;              // وقت بالملّي ثانية
  if (n > 0) return Date.now() + n * 1000; // مدة بالثواني
  return Date.now() + fallbackSec * 1000;
};

function pack(data, prev = null) {
  return {
    // الحساب اللي وافق (للمكتب بس، جوّا الخزنة المشفّرة)
    account: String(data.account || prev?.account || '').slice(0, 120),
    nick: String(data.user_nick || prev?.nick || '').slice(0, 80),
    access: String(data.access_token),
    refresh: String(data.refresh_token || ''),
    accessUntil: toMs(data.expire_time, Number(data.expires_in) || 86_400),
    refreshUntil: toMs(data.refresh_token_valid_time, Number(data.refresh_expires_in) || 172_800),
    savedAt: Date.now()
  };
}

async function save(token) {
  const sealed = JSON.stringify(await sealData(token, PIN));
  const url = await kv();
  if (url) {
    const r = await fetch(url, { method: 'PUT', headers: { Authorization: `Bearer ${CF}`, 'Content-Type': 'text/plain' }, body: sealed });
    if (r.ok) { await fs.rm(TOKEN_FILE, { force: true }); return; }
    note('warning', 'ae-token', `vault save failed (${r.status}) — keeping the file`);
  }
  await fs.writeFile(TOKEN_FILE, `${sealed}\n`);
}

async function load() {
  const url = await kv().catch(() => null);
  if (url) {
    const r = await fetch(url, { headers: { Authorization: `Bearer ${CF}` } }).catch(() => null);
    if (r?.ok) {
      const box = JSON.parse(await r.text());
      try { return await openData(box, PIN); } catch { /* يمكن رمز مكتب جديد */ }
      const OLD = process.env.ADMIN_PIN_OLD;
      if (OLD && OLD !== PIN) {
        try {
          const token = await openData(box, OLD);
          await save(token); // بينقفل بالرمز الجديد
          note('notice', 'ae-token', 're-locked with the new office code');
          return token;
        } catch { /* الملف القديم */ }
      }
    }
  }
  try {
    const token = await openData(JSON.parse(await fs.readFile(TOKEN_FILE, 'utf8')), PIN);
    // نقل لمرة وحدة: من الملف العام للخزنة
    if (token && url) { await save(token); note('notice', 'ae-token', 'moved to the private vault'); }
    return token;
  } catch { return null; }
}

async function exportForTeam(token) {
  console.log(`::add-mask::${token.access}`);
  if (GITHUB_ENV) await fs.appendFile(GITHUB_ENV, `ALIEXPRESS_ACCESS_TOKEN=${token.access}\n`);
  const hours = Math.round((token.accessUntil - Date.now()) / 3_600_000);
  const rh = Math.round((token.refreshUntil - Date.now()) / 3_600_000);
  note('notice', 'ae-token', `ready, valid ~${hours}h (renewal key ~${rh}h)`);
}

// بطاقة "علي إكسبريس" بالمكتب: أي حساب مربوط وللمتى التصريح (بتنقفل مع تقارير المكتب المشفّرة)
async function officeCard(token) {
  try {
    // بدون طباعة بالسجل العام: بينكتب بس لتقرير المكتب اللي بينقفل مشفّر
    const { appendEmployee } = await import('./office-store.js');
    const at = new Date().toISOString();
    await appendEmployee({
      id: 'aeLink', status: token.refreshUntil > Date.now() + 3 * 86_400_000 ? 'done' : 'warning', processed: 1, startedAt: at, finishedAt: at,
      log: [{ key: 'ae.link', params: { account: token.account || '', nick: token.nick || '', accessUntil: token.accessUntil, refreshUntil: token.refreshUntil, savedAt: token.savedAt || 0 }, at }]
    });
  } catch (err) { note('warning', 'ae-token', `office card: ${err.message}`); }
}

async function main() {
  const [cmd, rawCode] = process.argv.slice(2);
  if (!KEY || !SECRET) { note('warning', 'ae-token', 'AliExpress keys are missing'); return; }
  if (!PIN || PIN.length < 8) { note('error', 'ae-token', 'ADMIN_PIN (8+ characters) is needed to store the token safely'); process.exitCode = 1; return; }

  if (cmd === 'create') {
    const code = String(rawCode || '').trim();
    if (!/^[\w.-]{6,200}$/.test(code)) { note('error', 'ae-token', 'the code looks wrong — copy it again from the Lumi page'); process.exitCode = 1; return; }
    console.log(`::add-mask::${code}`);
    const token = pack(await rest('/auth/token/create', { code }));
    await save(token);
    await exportForTeam(token);
    return;
  }

  // بس قراءة (بدون تجديد) — التجديد بيعمله فريق المكتب لحاله، عشان ما يصير تجديدين بنفس الوقت
  if (cmd === 'current') {
    const token = await load();
    if (!token || token.accessUntil <= Date.now()) { note('warning', 'ae-token', 'no valid AliExpress authorization right now'); return; }
    await exportForTeam(token);
    return;
  }

  if (cmd === 'refresh') {
    let token = await load();
    if (!token) { note('warning', 'ae-token', 'no AliExpress authorization yet — run the "aliexpress-authorize" workflow'); return; }
    const soon = Date.now() + 12 * 3_600_000; // بنجدد قبل بنص يوم عشان البحث المباشر ما يوقف
    // كمان بنجدّد مرة وحدة إذا لسا ما بنعرف أي حساب مربوط (علي إكسبريس بيبعته مع التجديد)
    // بنجرّب نجدّد حتى لو مفتاح التجديد شكله خلص (التاريخ اللي بيبعته علي إكسبريس مش دايماً دقيق) — هو بيرفض إذا فعلاً خلص
    // بنجدّد كمان لما مفتاح التجديد نفسه قرب يخلص (عند علي إكسبريس بيخلص قبل التصريح) — هيك ما بيوقف أبداً
    if ((token.accessUntil < soon || token.refreshUntil < soon || !token.account) && token.refresh) {
      try {
        token = pack(await rest('/auth/token/refresh', { refresh_token: token.refresh }), token);
        await save(token);
        // بالسجل العام بس شكل مخفي للإيميل (للتأكد إنه الحساب الصحيح)
        const masked = token.account ? token.account.replace(/^(.)(.*)(.@.*)$/, (_, a, mid, b) => `${a}${'*'.repeat(Math.min(mid.length, 6))}${b}`) : 'not sent by AliExpress';
        note('notice', 'ae-token', `renewed — linked account: ${masked}`);
      } catch (err) { note('warning', 'ae-token', `refresh failed: ${err.message}`); }
    }
    if (token.accessUntil <= Date.now()) {
      note('warning', 'ae-token', 'authorization expired — authorize Lumi again (one tap)');
      return;
    }
    await exportForTeam(token);
    await officeCard(token);
    return;
  }

  // بطاقة المكتب بس (بعد وردية الفريق اللي بتبدأ تقرير جديد) — بدون تجديد
  if (cmd === 'card') {
    const token = await load();
    if (token) await officeCard(token);
    return;
  }

  note('error', 'ae-token', 'usage: create <code> | refresh | current | card');
  process.exitCode = 1;
}

main().catch((err) => { note('error', 'ae-token', err.message); process.exitCode = 1; });
