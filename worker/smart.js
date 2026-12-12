// =====================================================================
// البحث الذكي (Cloudflare Workers AI — مجاني لحد حد يومي)
// 1) بيفهم شو الزبون بدّه، بأي لغة وبأي صياغة ("إشي لتنظيف السيارة من جوا")
//    وبيحوّله لكلمات بحث دقيقة بالإنجليزي لعلي إكسبريس
// 2) بيفحص كل منتج رجع: إذا مش قريب من طلب الزبون، بيشيله
// إذا الذكاء مش متوفر (أو خلص الحد اليومي) البحث بيكمّل عادي بدونه
// =====================================================================
// موديلات حالية (القديمة بتنشال من Cloudflare مع الوقت، فبنجرّب بالترتيب)
const LLMS = ['@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/google/gemma-3-12b-it', '@cf/meta/llama-3.1-8b-instruct-fast'];
const textOf = (r) => (typeof r?.response === 'string' ? r.response : r?.response ? JSON.stringify(r.response) : r?.choices?.[0]?.message?.content || '');
export let lastAiError = '';
import { isArabizi } from './arabic.js';
const EMBED = '@cf/baai/bge-m3'; // بيفهم كل اللغات (عربي، عبري، إنجليزي...)

const clean = (s) => String(s || '').replace(/["'`<>{}[\]\\]/g, ' ').replace(/\s+/g, ' ').trim();

// لما رصيد الذكاء اليومي يخلص: بنعلّم "الذكاء طافي" 15 دقيقة، وما منضيّع وقت نجرّبه بكل بحث
const AI_OFF = new Request('https://cache.local/ai/off');
export const aiOff = async () => Boolean(await caches.default.match(AI_OFF));
async function noteAiError(err) {
  if (/4006|daily free allocation|neurons/i.test(String(err?.message || err))) {
    await caches.default.put(AI_OFF, new Response('1', { headers: { 'Cache-Control': 'public, max-age=900' } })).catch(() => {});
  }
}

async function cached(key, ttl, make) {
  const req = new Request(`https://cache.local/ai/${encodeURIComponent(key)}`);
  const hit = await caches.default.match(req);
  if (hit) return hit.json();
  const value = await make();
  if (value !== null && value !== undefined) {
    await caches.default.put(req, new Response(JSON.stringify(value), { headers: { 'Cache-Control': `public, max-age=${ttl}` } }));
  }
  return value;
}

// طلب الزبون → كلمات بحث إنجليزية دقيقة
export async function understandQuery(env, q) {
  if (!env.AI) return null;
  // كلمات إنجليزية قصيرة وواضحة؟ بنستعملها زي ما هي
  // (إلا إذا عربي بحروف إنجليزية: "fustan sahra 6awil")
  if (/^[\x20-\x7E]+$/.test(q) && q.trim().split(/\s+/).length <= 4 && !isArabizi(q)) return null;
  // ذاكرة دائمة (KV): كل طلب انفهم مرة بيضل محفوظ 90 يوم بكل العالم —
  // الذكاء ما بيتعب على نفس الكلمة مرتين، ورصيده اليومي بيكفّي أكثر، والبحث بيضل ذكي حتى لما يخلص الرصيد
  const kvKey = `aiq:${q.toLowerCase().trim().slice(0, 100)}`;
  if (env.ORDERS) { const saved = await env.ORDERS.get(kvKey).catch(() => null); if (saved) return saved; }
  const out = await cached(`q4:${q.toLowerCase()}`, 7 * 86400, async () => {
    if (await aiOff()) return null;
    for (const model of LLMS) {
      try {
        const r = await env.AI.run(model, {
          max_tokens: 24,
          temperature: 0,
          messages: [
            { role: 'system', content: 'Translate a shopper\'s request (any language, any wording, slang and dialects included; Arabic may be written in Latin letters with digits: 3=ع 7=ح 2=ء 5=خ 6=ط 9=ص) into English AliExpress search keywords. Keep exactly what the shopper said: the product type and only the details they mentioned. NEVER add details they did not say (no models, sizes, brands or types they did not mention). 1 to 6 words. Reply with the keywords only.' },
            { role: 'user', content: 'شي لتنظيف السيارة من جوا' },
            { role: 'assistant', content: 'car interior cleaning' },
            { role: 'user', content: 'כיסוי לטלפון' },
            { role: 'assistant', content: 'phone case' },
            { role: 'user', content: 'فستان احمر طويل للسهرة' },
            { role: 'assistant', content: 'long red evening dress' },
            { role: 'user', content: 'fustan sahra 6awil aswad' },
            { role: 'assistant', content: 'long black evening dress' },
            { role: 'user', content: 'بدي صباط رياضة للولاد' },
            { role: 'assistant', content: 'boys sports shoes' },
            { role: 'user', content: 'chaussures femme hiver' },
            { role: 'assistant', content: 'women winter shoes' },
            { role: 'user', content: q.slice(0, 120) }
          ]
        });
        const words = clean(textOf(r)).split('\n')[0].replace(/^keywords?:\s*/i, '').slice(0, 60);
        if (/[a-z]/i.test(words)) return words;
      } catch (err) { lastAiError = `${model}: ${String(err?.message || err).slice(0, 120)}`; await noteAiError(err); if (await aiOff()) return null; }
    }
    return null;
  });
  if (out && env.ORDERS) await env.ORDERS.put(kvKey, out, { expirationTtl: 90 * 86400 }).catch(() => {});
  return out;
}

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const norm = (a) => Math.sqrt(dot(a, a)) || 1;

// بيشيل المنتجات البعيدة عن طلب الزبون (بيحافظ على ترتيب علي إكسبريس)
// ترتيب بدون ذكاء (لما الرصيد خالص): بيفهم "الاسم الرئيسي" بالعنوان.
// "מחשב נייד" ← "מחשב נייד Lenovo" فوق، و"מעמד למחשב נייד" (إكسسوار) لتحت، و"רדיו נייד" (ما إله علاقة) بينشال
const PREFIX = /^(ה|ו|ב|כ|מ|ש|ל|ال|و|ب|ك|ف|لل|ل)/;
const ACCESSORY_LEAD = /^(ל|ל-|עבור|לל|ل|لل|ل-)/;
const tokensOf = (t) => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ').split(/\s+/).filter(Boolean);
const same = (a, b) => a === b || a.replace(PREFIX, '') === b || (a.length > 3 && b.length > 3 && (a.startsWith(b) || b.startsWith(a)));
export function lexicalRank(q, words, items, titleOf) {
  const qt = tokensOf(q).filter((w) => w.length > 1);
  const et = tokensOf(words).filter((w) => w.length > 2 && !['for', 'with', 'and', 'the'].includes(w));
  if (!qt.length && !et.length) return items;
  const head = qt[0]; const eHead = et[et.length - 1];
  const scored = items.map((it, i) => {
    const tt = tokensOf(titleOf(it));
    const text = tt.join(' ');
    let s = 0;
    for (const w of qt) if (tt.some((x) => same(x, w))) s += 2;
    for (const w of et) if (text.includes(w)) s += 2;
    // الاسم الرئيسي بأول العنوان (عربي/عبري: "מחשב נייד ..." / "لابتوب ...")
    if (head && tt[0] && same(tt[0], head)) s += 3;
    else if (head && !tt.some((x) => same(x, head))) s -= 3; // الاسم الرئيسي مش موجود أصلاً ("רדיו נייד" لما بدّك מחשב)
    // إكسسوار للشي المطلوب: "למחשב" / "للابتوب" / "for laptop" / "laptop stand"
    if (head && tt.some((x, k) => k > 0 && x !== head && ACCESSORY_LEAD.test(x) && x.replace(ACCESSORY_LEAD, '').replace(/^ה|^ال/, '') === head)) s -= 4;
    if (eHead && new RegExp(`\\bfor (an? )?([a-z]+ ){0,2}${eHead}`).test(text)) s -= 4;
    return { it, s, i };
  });
  const good = scored.filter((x) => x.s > 0);
  const keep = good.length >= Math.min(5, Math.ceil(items.length / 4)) ? good : scored;
  return keep.sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.it);
}

export async function keepRelevant(env, q, items, titleOf, words = '') {
  if (items.length < 2) return items;
  if (!env.AI || await aiOff()) return lexicalRank(q, words, items, titleOf);
  try {
    const texts = [q, ...items.map((it) => String(titleOf(it)).slice(0, 160))];
    const r = await env.AI.run(EMBED, { text: texts });
    const vecs = r?.data;
    if (!Array.isArray(vecs) || vecs.length !== texts.length) return lexicalRank(q, words, items, titleOf);
    const qv = vecs[0];
    const sims = vecs.slice(1).map((v) => dot(qv, v) / (norm(qv) * norm(v)));
    const top = Math.max(...sims);
    // قريب كفاية من الطلب، ونسبةً لأحسن نتيجة بنفس الصفحة
    const floor = Math.max(0.42, top - 0.14);
    // وبعد فلتر الذكاء: الشي نفسه قبل إكسسواراته ("מחשב נייד" قبل "תיק מחשב נייד")
    return lexicalRank(q, words, items.filter((_, i) => sims[i] >= floor), titleOf);
  } catch (err) { await noteAiError(err); return lexicalRank(q, words, items, titleOf); }
}

// =====================================================================
// البحث بالصورة: الذكاء بيشوف الصورة وبيحكي شو المنتج بكلمات بحث
// =====================================================================
const VISION = ['@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/google/gemma-3-12b-it', '@cf/meta/llama-3.2-11b-vision-instruct'];
const VISION_PROMPT = 'What product is shown in this photo? Reply with 2 to 5 English words a shopper would type to find the same product on AliExpress (product type, color, material). Keywords only.';

function toBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export async function describeImage(env, bytes) {
  if (!env.AI) return null;
  const dataUrl = `data:image/jpeg;base64,${toBase64(bytes)}`;
  const errors = [];
  for (const model of VISION) {
    try {
      const ask = () => env.AI.run(model, {
        max_tokens: 24,
        messages: [{ role: 'user', content: [{ type: 'text', text: VISION_PROMPT }, { type: 'image_url', image_url: { url: dataUrl } }] }]
      });
      let r;
      try { r = await ask(); } catch (err) {
        // بعض الموديلات بدها موافقة على الرخصة أول مرة
        if (!/agree/i.test(String(err?.message || err))) throw err;
        await env.AI.run(model, { prompt: 'agree' });
        r = await ask();
      }
      const text = typeof r?.response === 'string' ? r.response : r?.choices?.[0]?.message?.content || '';
      const words = clean(text).split('\n')[0].replace(/^keywords?:\s*/i, '').replace(/\.$/, '').slice(0, 60);
      if (/[a-z]{3}/i.test(words)) return words;
      errors.push(`${model}: empty`);
    } catch (err) { errors.push(`${model.split('/').pop()}: ${String(err?.message || err).slice(0, 90)}`); }
  }
  lastAiError = errors.join(' | ');
  return null;
}

// =====================================================================
// البحث بالصوت: Whisper بيسمع أي لغة وبيكتبها (بيعرف اللغة لحالو)
// =====================================================================
export async function transcribe(env, wavBytes) {
  if (!env.AI) return null;
  const errors = [];
  try {
    const r = await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio: toBase64(wavBytes), task: 'transcribe', vad_filter: true });
    if (r?.text?.trim()) return r.text.trim();
    errors.push('turbo: empty');
  } catch (err) { errors.push(`turbo: ${String(err?.message || err).slice(0, 90)}`); await noteAiError(err); }
  try {
    const r = await env.AI.run('@cf/openai/whisper', { audio: [...wavBytes] });
    if (r?.text?.trim()) return r.text.trim();
    errors.push('whisper: empty');
  } catch (err) { errors.push(`whisper: ${String(err?.message || err).slice(0, 90)}`); }
  lastAiError = errors.join(' | ');
  return null;
}

// =====================================================================
// مساعد الهدايا: الزبون بيحكي لمين الهدية، والذكاء بيقترح أفكار + كلمات بحث لكل فكرة
// =====================================================================
const LANG_NAMES = { ar: 'Arabic', he: 'Hebrew', en: 'English', es: 'Spanish', pt: 'Portuguese', fr: 'French', ru: 'Russian', tr: 'Turkish', de: 'German' };

export async function giftIdeas(env, text, lang) {
  if (!env.AI) return null;
  const language = LANG_NAMES[lang] || 'English';
  return cached(`gift5:${lang}:${text.toLowerCase()}`, 3 * 86400, async () => {
    for (const model of LLMS) {
      try {
        const r = await env.AI.run(model, {
          max_tokens: 400,
          temperature: 0.3,
          messages: [
            { role: 'system', content: `You are a gift expert for an online shop that sells AliExpress products. The shopper describes who the gift is for. Suggest 8 gift ideas that truly fit that person. Each idea must be a DIFFERENT kind of product (e.g. a toy, a kit, clothing, a bag, room decor, a gadget), not 8 versions of the same thing (age, gender, hobbies, occasion). Only physical, family-friendly products that AliExpress sells (toys, gadgets, clothes, home, accessories...). No books, DVDs, movies, tickets, food or services. Keep every idea suitable for the person described (e.g. a child gets kids items). Reply ONLY with JSON: {"ideas":[{"label":"short idea name in ${language}","query":"2-4 English search words, no shop names, no ages"}]}` },
            { role: 'user', content: text.slice(0, 300) }
          ]
        });
        const raw = String(textOf(r));
        const json = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
        const ideas = (Array.isArray(json?.ideas) ? json.ideas : [])
          .map((i) => ({ label: clean(i?.label).slice(0, 40), query: clean(i?.query).replace(/\baliexpress\b/gi, '').replace(/\s+/g, ' ').trim().split(' ').slice(0, 7).join(' ').slice(0, 60) }))
          .filter((i) => i.label && /[a-z]{3}/i.test(i.query))
          .slice(0, 10);
        if (ideas.length >= 3) return ideas;
      } catch (err) { lastAiError = `${model}: ${String(err?.message || err).slice(0, 120)}`; }
    }
    return null;
  });
}
