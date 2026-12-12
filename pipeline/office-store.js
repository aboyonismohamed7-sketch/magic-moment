// =====================================================================
// مكان تقارير المكتب أثناء الدوام: مجلد .office (مش منشور ومش محفوظ بالمستودع)
// بآخر الدوام بيتشفّر كله بملف واحد public/data/office.enc
// =====================================================================
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const OFFICE_DIR = path.join(ROOT, '.office');
export const STATUS_FILE = path.join(OFFICE_DIR, 'team-status.json');
export const HISTORY_FILE = path.join(OFFICE_DIR, 'history.json');
export const EARNINGS_FILE = path.join(OFFICE_DIR, 'earnings.json');
export const BRAINS_FILE = path.join(OFFICE_DIR, 'brains.json');
export const VAULT_FILE = path.join(ROOT, 'public', 'data', 'office.enc');
export const SITE_URL = (process.env.SITE_URL || 'https://aboyonismohamed7-sketch.github.io/magic-moment/').replace(/\/?$/, '/');

export async function readJson(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return fallback; }
}

export async function writeJson(file, data) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(data, null, 2));
}

// موظف بيشتغل بعد بناء التطبيق بيضيف تقريره لتقرير الفريق
export async function appendEmployee(entry) {
  const status = await readJson(STATUS_FILE, { employees: [] });
  status.employees = [...(status.employees || []).filter((e) => e.id !== entry.id), entry];
  await writeJson(STATUS_FILE, status);
}

export function makeEmployee(id) {
  const entry = { id, status: 'working', processed: 0, log: [], startedAt: new Date().toISOString(), finishedAt: null };
  return {
    entry,
    log(key, params = {}) { entry.log.push({ key, params, at: new Date().toISOString() }); console.log(`[${id}] ${key}`, params); },
    async done(processed, status = 'done') {
      Object.assign(entry, { processed, status, finishedAt: new Date().toISOString() });
      await appendEmployee(entry);
    }
  };
}
