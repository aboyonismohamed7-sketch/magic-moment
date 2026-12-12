// فتح وقفل خزنة المكتب
//   node pipeline/vault-cli.js open   ← بيفك تشفير office.enc لمجلد .office (أول الدوام)
//   node pipeline/vault-cli.js seal   ← بيشفّر .office لـ office.enc (آخر الدوام) ونسخة لـ dist
import fs from 'node:fs/promises';
import path from 'node:path';
import { sealData, openData } from '../src/shared/vault.js';
import { ROOT, OFFICE_DIR, STATUS_FILE, HISTORY_FILE, EARNINGS_FILE, BRAINS_FILE, VAULT_FILE, readJson, writeJson } from './office-store.js';
import { updateBrains } from './brains.js';

const PIN = process.env.ADMIN_PIN || '';
const mode = process.argv[2];

if (!PIN) {
  console.log('[vault] ADMIN_PIN غير موجود — المكتب بيضل مقفل لحد ما تضيفه بـ GitHub Secrets');
  process.exit(0);
}

if (mode === 'open') {
  const box = await readJson(VAULT_FILE, null);
  await fs.mkdir(OFFICE_DIR, { recursive: true });
  if (!box) { console.log('[vault] لا توجد خزنة بعد — بداية جديدة'); process.exit(0); }
  try {
    // رمز مكتب جديد؟ منجرّب الجديد وبعدين القديم — وآخر الدوام بينقفل بالجديد
    const OLD = process.env.ADMIN_PIN_OLD || '';
    let data;
    try { data = await openData(box, PIN); } catch (e) { if (!OLD || OLD === PIN) throw e; data = await openData(box, OLD); console.log('[vault] opened with the previous office code — will re-lock with the new one'); }
    if (data.status) await writeJson(STATUS_FILE, data.status);
    if (data.history) await writeJson(HISTORY_FILE, data.history);
    if (data.earnings) await writeJson(EARNINGS_FILE, data.earnings);
    if (data.brains) await writeJson(BRAINS_FILE, data.brains);
    console.log('[vault] opened');
  } catch {
    // الرمز تغيّر: منبلّش أرشيف جديد بدل ما نوقف الدوام
    console.log('[vault] تعذّر فتح الخزنة (ربما تغيّر الرمز) — بداية أرشيف جديد');
  }
} else if (mode === 'seal') {
  // قبل القفل: كل موظف بيحدّث "مخه" (ذاكرته) من تقرير هالدوام
  const statusNow = await readJson(STATUS_FILE, null);
  const brains = updateBrains(statusNow, await readJson(BRAINS_FILE, {}));
  await writeJson(BRAINS_FILE, brains);
  const data = {
    status: statusNow,
    brains,
    history: await readJson(HISTORY_FILE, { days: [] }),
    earnings: await readJson(EARNINGS_FILE, null),
    sealedAt: new Date().toISOString()
  };
  if (!data.status) { console.log('[vault] لا يوجد تقرير لتشفيره'); process.exit(0); }
  const box = await sealData(data, PIN);
  await writeJson(VAULT_FILE, box);
  const distVault = path.join(ROOT, 'dist', 'data', 'office.enc');
  try { await fs.access(path.join(ROOT, 'dist')); await writeJson(distVault, box); } catch { /* ما في dist */ }
  // ما بنخلي أي نسخة غير مشفّرة بالموقع المنشور
  for (const f of ['team-status.json', 'history.json', 'earnings.json', 'brains.json']) {
    await fs.rm(path.join(ROOT, 'dist', 'data', f), { force: true });
    await fs.rm(path.join(ROOT, 'public', 'data', f), { force: true });
  }
  console.log('[vault] sealed');
} else {
  console.log('usage: open | seal');
}
