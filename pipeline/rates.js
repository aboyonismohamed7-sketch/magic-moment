// أسعار الصرف اليومية من البنك المركزي الأوروبي (رسمي ومجاني)
// الريال السعودي والدرهم الإماراتي مربوطين رسمياً بالدولار، فبنحسبهم منه.
// النتيجة: public/data/rates.json (بالنسبة لليورو)
import path from 'node:path';
import { ROOT, writeJson, readJson } from './office-store.js';

const ECB = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
const WANT = ['USD', 'ILS', 'GBP', 'BRL', 'TRY', 'PLN'];
const PEGS = { SAR: 3.75, AED: 3.6725 };
const OUT = path.join(ROOT, 'public', 'data', 'rates.json');

async function main() {
  const res = await fetch(ECB, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`ECB ${res.status}`);
  const xml = await res.text();
  const date = xml.match(/time=['"](\d{4}-\d{2}-\d{2})['"]/)?.[1];
  const rates = { EUR: 1 };
  for (const [, cur, rate] of xml.matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)) {
    if (WANT.includes(cur)) rates[cur] = Number(rate);
  }
  if (!rates.USD || !rates.ILS) throw new Error('missing USD/ILS');
  for (const [cur, perUsd] of Object.entries(PEGS)) rates[cur] = Number((rates.USD * perUsd).toFixed(6));
  await writeJson(OUT, { date, base: 'EUR', source: 'ECB', rates });
  console.log('rates', date, rates);
}

main().catch(async (err) => {
  // إذا ما زبط اليوم، منضل على أسعار امبارح
  const old = await readJson(OUT, null);
  console.error('rates failed:', err.message, old ? `(keeping ${old.date})` : '(no rates yet)');
});
