// =====================================================================
// إياد — خبير جوجل (SEO): بعد بناء التطبيق بيعمل صفحة HTML لكل منتج،
// وخريطة للموقع (sitemap.xml) وملف robots.txt، عشان المنتجات تطلع بجوجل
// كل نص بينحط بالصفحات بيتنظف (escape) عشان ما حدا يقدر يدخّل كود خبيث
// =====================================================================
import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT, SITE_URL, makeEmployee } from './office-store.js';

const DIST = path.join(ROOT, 'dist');
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isAli = (u) => { try { const { protocol, hostname } = new URL(u); return protocol === 'https:' && /(^|\.)aliexpress\.(com|us|ru)$/.test(hostname); } catch { return false; } };
const isHttps = (u) => { try { return new URL(u).protocol === 'https:'; } catch { return false; } };
const safeId = (id) => String(id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);

function productPage(p) {
  const name = p.names?.ar || p.names?.en || '';
  const nameHe = p.names?.he || name;
  const nameEn = p.names?.en || name;
  const img = isHttps(p.images?.[0]) ? p.images[0] : '';
  const url = `${SITE_URL}p/${safeId(p.id)}.html`;
  const ld = {
    '@context': 'https://schema.org', '@type': 'Product', name: nameEn, image: img ? [img] : undefined,
    offers: { '@type': 'Offer', price: String(p.price), priceCurrency: p.currency || 'ILS', availability: 'https://schema.org/InStock', url }
  };
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="referrer" content="strict-origin-when-cross-origin" />
<title>${esc(name)} | لحظة سحرية</title>
<meta name="description" content="${esc(`${name} — ${nameEn}`).slice(0, 300)}" />
<link rel="canonical" href="${esc(url)}" />
<meta property="og:title" content="${esc(name)}" />
${img ? `<meta property="og:image" content="${esc(img)}" />` : ''}
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<style>body{font-family:system-ui,Arial,sans-serif;background:#0D0D12;color:#e4e4e7;margin:0}main{max-width:640px;margin:0 auto;padding:24px 16px}img{width:100%;max-height:420px;object-fit:contain;background:#fff;border-radius:16px}h1{font-size:22px}.price{color:#fbbf24;font-size:28px;font-weight:900}.buy{display:block;text-align:center;background:#fbbf24;color:#000;font-weight:900;padding:16px;border-radius:16px;text-decoration:none;margin:16px 0}a{color:#fbbf24}.small{font-size:12px;color:#a1a1aa}</style>
</head>
<body>
<main>
${img ? `<img src="${esc(img)}" alt="${esc(name)}" referrerpolicy="no-referrer" />` : ''}
<h1>${esc(name)}</h1>
<p lang="he" dir="rtl">${esc(nameHe)}</p>
<p lang="en" dir="ltr">${esc(nameEn)}</p>
<p class="price">${esc(p.price)} ${esc(p.currency || 'ILS')}</p>
${isAli(p.link) ? `<a class="buy" href="${esc(p.link)}" rel="sponsored nofollow noopener" target="_blank">اشترِ الآن من AliExpress · קנו עכשיו · Buy now</a>` : ''}
<p><a href="${esc(SITE_URL)}">← لحظة سحرية / רגע קסום / Magic Moment</a></p>
<p class="small">قد نحصل على عمولة من المشتريات عبر روابطنا. · We may earn a commission on purchases.</p>
</main>
</body>
</html>`;
}

async function main() {
  const me = makeEmployee('seoExpert');
  let products = [];
  try { products = JSON.parse(await fs.readFile(path.join(DIST, 'data', 'products.json'), 'utf8')).products || []; } catch { /* فاضي */ }
  const real = products.filter((p) => !p.demo && isAli(p.link));
  await fs.mkdir(path.join(DIST, 'p'), { recursive: true });
  for (const p of real) await fs.writeFile(path.join(DIST, 'p', `${safeId(p.id)}.html`), productPage(p));

  const urls = ['', 'about.html', 'privacy.html', ...real.map((p) => `p/${safeId(p.id)}.html`)];
  const today = new Date().toISOString().slice(0, 10);
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(SITE_URL + u)}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`;
  await fs.writeFile(path.join(DIST, 'sitemap.xml'), sitemap);
  const base = new URL(SITE_URL).pathname;
  await fs.writeFile(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: ${base}\nDisallow: ${base}office/\nDisallow: ${base}data/office.enc\nSitemap: ${SITE_URL}sitemap.xml\n`);
  me.log('seoDone', { pages: real.length });
  await me.done(real.length);
}

main().catch(async (err) => {
  console.error(err);
  const me = makeEmployee('seoExpert');
  me.log('error', { message: String(err.message).slice(0, 200) });
  await me.done(0, 'error');
});
