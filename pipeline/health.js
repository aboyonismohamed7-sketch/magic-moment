// =====================================================================
// "مراقب الصحة": بيتأكد إنه المتجر والمكتب والبيانات شغّالين على الإنترنت
//   node pipeline/health.js --hourly  ← فحص كل ساعة، وبيفتح تقرير إذا في عطل
// =====================================================================
import { SITE_URL } from './office-store.js';
import { openIssue, hasOpenIssue } from './requests.js';

const PAGES = ['', 'office/', 'data/products.json', 'about.html', 'privacy.html', 'manifest.webmanifest'];

export async function checkHealth() {
  const failures = [];
  for (const page of PAGES) {
    const url = `${SITE_URL}${page}`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { 'Cache-Control': 'no-cache' } });
      if (!res.ok) failures.push(`${page || '/'} → ${res.status}`);
    } catch (err) {
      failures.push(`${page || '/'} → ${String(err.message).slice(0, 60)}`);
    }
  }
  return { checked: PAGES.length, failed: failures.length, failures };
}

if (process.argv.includes('--hourly')) {
  const r = await checkHealth();
  console.log('[health]', r);
  if (r.failed && !(await hasOpenIssue('[صحة]').catch(() => true))) {
    await openIssue(`[صحة] ${r.failed} صفحة لا تعمل`, `تقرير باسل (مراقب الصحة):\n\n${r.failures.map((f) => `- ${f}`).join('\n')}\n\nابعت هالتقرير لـ Claude.`).catch(() => {});
  }
}
