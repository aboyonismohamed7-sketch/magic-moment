// =====================================================================
// الخزنة: تشفير بيانات المكتب بالرمز السري (بيشتغل بالمتصفح وبـ Node.js)
// PBKDF2-SHA256 (600,000 دورة) لاشتقاق المفتاح من الرمز + AES-256-GCM للتشفير
// بدون الرمز الصحيح، الملف مستحيل يتقرأ — وأي تعديل عليه بيخلي فك التشفير يفشل
// =====================================================================
export const ITERATIONS = 600000;
const enc = new TextEncoder();
const dec = new TextDecoder();

const toB64 = (buf) => {
  let s = '';
  new Uint8Array(buf).forEach((b) => { s += String.fromCharCode(b); });
  return btoa(s);
};
const fromB64 = (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0));

async function deriveKey(pin, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', enc.encode(String(pin)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function sealData(data, pin) {
  if (!pin) throw new Error('no pin');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pin, salt, ITERATIONS);
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(data)));
  return { v: 1, alg: 'PBKDF2-SHA256/AES-256-GCM', iter: ITERATIONS, salt: toB64(salt), iv: toB64(iv), data: toB64(cipher) };
}

// بيرجّع البيانات، أو بيرمي خطأ إذا الرمز غلط أو الملف متلاعب فيه
const keyCache = new Map();
export async function openData(box, pin) {
  if (!box || box.v !== 1) throw new Error('bad box');
  const cacheKey = `${box.salt}:${pin}`;
  let key = keyCache.get(cacheKey);
  if (!key) {
    key = await deriveKey(pin, fromB64(box.salt), Math.min(2_000_000, Math.max(100_000, Number(box.iter) || ITERATIONS)));
    keyCache.clear();
    keyCache.set(cacheKey, key);
  }
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(box.iv) }, key, fromB64(box.data));
  return JSON.parse(dec.decode(plain));
}
