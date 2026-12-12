// =====================================================================
// محرّك "منتجات مشابهة" (موظف: similarityEngineer)
// كل دورة بيحسب لكل منتج أقرب 24 منتج — حسب المعنى (كلمات الاسم بوزن TF-IDF)،
// نفس القسم، وسعر قريب — وبيخزّنهم بملف صغير، فالتطبيق بيعرضهم فوراً بدون أي حساب
// =====================================================================
const STOP = new Set(['for', 'with', 'and', 'the', 'new', 'pcs', 'pc', 'set', 'of', 'to', 'in', 'on', 'a', 'an', 'hot', 'sale', 'free', 'shipping', 'women', 'men', 'kids', 'high', 'quality', 'style', 'fashion', 'mini', 'portable', 'original', '2024', '2025', '2026', 'pro', 'max', 'plus', 'ultra']);
const tokens = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/[\s-]+/).filter((w) => w.length > 2 && !/^\d+[a-z]*$/.test(w) && !STOP.has(w));

// نوع المنتج (الاسم الرئيسي): "phone stand" ≠ "storage box" حتى لو بيشتركوا بكلمات وصف زي foldable
const TYPES = /\b(shoes|sneakers|boots|sandals|slippers|watch|band|strap|earbuds|earphones|headphones|headset|speaker|projector|drone|camera|lamp|light|lights|strip|bag|handbag|backpack|wallet|dress|skirt|blouse|shirt|t-shirt|hoodie|jacket|coat|sweater|pants|jeans|shorts|leggings|pajamas|socks|necklace|bracelet|earrings|ring|perfume|palette|lipstick|brush|comb|mirror|toy|toys|doll|blocks|puzzle|gamepad|controller|keyboard|mouse|tablet|case|cover|charger|cable|adapter|holder|stand|mount|organizer|box|bottle|mug|cup|knife|pan|pot|blanket|pillow|curtain|rug|sticker|stickers|mat|tent|chair|table|shelf|frame|printer|massager|humidifier|clock|vase|candle|scissors|clipper|trimmer|tape|glass|protector|hub|bulb|fan|kit|tool|tools|wig|hat|cap|scarf|gloves|belt|glasses|sunglasses)\b/i;
const typeOf = (en) => { const m = String(en || '').match(TYPES); return m ? m[1].toLowerCase().replace(/s$/, '') : ''; };

export function buildSimilar(products, K = 24) {
  const docs = products.map((p) => [...new Set(tokens(p.names?.en))].slice(0, 25));
  const df = new Map();
  for (const d of docs) for (const w of d) df.set(w, (df.get(w) || 0) + 1);
  const N = products.length || 1;
  const vecs = docs.map((d) => { const v = new Map(); let n = 0; for (const w of d) { const x = Math.log(1 + N / (df.get(w) || 1)); v.set(w, x); n += x * x; } return { v, n: Math.sqrt(n) || 1 }; });
  const inv = new Map();
  docs.forEach((d, i) => { for (const w of d) { if ((df.get(w) || 0) > N * 0.2) continue; if (!inv.has(w)) inv.set(w, []); inv.get(w).push(i); } });
  const types = products.map((p) => typeOf(p.names?.en));
  const nn = products.map((p, i) => {
    const score = new Map();
    for (const [w, x] of vecs[i].v) for (const j of inv.get(w) || []) if (j !== i) score.set(j, (score.get(j) || 0) + x * (vecs[j].v.get(w) || 0));
    const out = [];
    for (const [j, dot] of score) {
      const q = products[j];
      let s = dot / (vecs[i].n * vecs[j].n);
      if (q.category === p.category) s += 0.12;
      if (types[i] && types[j]) s += types[i] === types[j] ? 0.35 : -0.15;
      if (p.price > 0 && q.price > 0) s += 0.08 * Math.max(0, 1 - Math.abs(Math.log(q.price / p.price)) / 1.5);
      s += Math.min(0.05, Math.log10((q.sales || 0) + 1) / 100);
      out.push([s, j]);
    }
    // ما في كفاية؟ بنكمّل من نفس القسم الأقرب بالسعر
    if (out.length < K) {
      const have = new Set(out.map((x) => x[1]));
      products.forEach((q, j) => { if (j !== i && !have.has(j) && q.category === p.category) out.push([0.05 * Math.max(0, 1 - Math.abs(Math.log((q.price || 1) / (p.price || 1))) / 2), j]); });
    }
    return out.sort((a, b) => b[0] - a[0]).slice(0, K).map((x) => x[1]);
  });
  return { ids: products.map((p) => p.id), nn };
}
