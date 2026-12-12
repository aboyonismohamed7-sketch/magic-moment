import React, { useState, useEffect, useRef, useMemo, useCallback, Fragment } from 'react';
import { createPortal } from 'react-dom';
import {
  Sparkles, Info, Gift, Heart, Star, Upload, Scan, Wand2, Settings, ChevronRight, ChevronLeft,
  ExternalLink, ShieldCheck, Volume2, Pause, Lock, Users, Check, Globe, LogOut, Clock,
  TrendingUp, CreditCard, Package, Film, AlertTriangle, Loader2, Trash2, Search, X, Play, Percent,
  ShoppingCart, Smartphone, Download, Zap, LayoutGrid, Camera, Printer, Gem, Image as ImageIcon, Share2, RefreshCw, Flame, Home, User, Banknote, Truck, Bell,
  CalendarCheck, UserPlus, Tag, Copy, ChevronDown, LifeBuoy, Mic, Square
} from 'lucide-react';
import { LANGS, translate, isWorldLang, loadWorldStrings } from './i18n.js';
import { sanitizeList, sanitizeProduct, sanitizeSeason } from './security.js';
import { toShopProduct, PRICING } from './shared/pricing.js';
import { bundleOff } from './shared/bundles.js';
import { isAccessoryFor } from './shared/relevance.js';
import { CATEGORY_IDS } from './shared/categories.js';
import { isFamilySafeProduct } from './shared/family.js';
import { seasonIcon, cnyNotice } from './shared/season.js';
// لوغو الموسم (أعياد، رمضان، صيف...) — بيتغيّر لحاله
const SEASON_ICON = seasonIcon();
import { POINTS, REWARDS, REWARD_RULES, PRIZES, PRIZE_RULES, MAX_PRIZE, prizeById, discountFor, drawPrize } from './shared/prizes.js';

// =====================================================================
// إعدادات عامة
// =====================================================================
const APP_VERSION = '6.3.0';
// رابط خدمة البحث المباشر (اختياري). بدونه التطبيق بيشتغل بالمنتجات اللي جابها الفريق
const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

// دفتر موظفة البحث: شو انبحث، كم نتيجة، وعلى شو انكبس — بدون أي معلومة شخصية
function logSearch(ev, lang) {
  if (!API_URL || !ev?.q) return;
  try {
    const body = JSON.stringify({ t: ev.t, q: String(ev.q).slice(0, 60), n: ev.n ?? null, lang });
    if (!navigator.sendBeacon?.(`${API_URL}/s/log`, new Blob([body], { type: 'text/plain' }))) fetch(`${API_URL}/s/log`, { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
  } catch { /* مش ضروري */ }
}

// البحث بالصوت: تسجيل قصير ← WAV ‏16kHz (صغير وبيشتغل على كل التلفونات) ← السيرفر بيحوّله لنص بأي لغة
function encodeWav(chunks, inRate, outRate = 16000) {
  const len = chunks.reduce((n, c) => n + c.length, 0);
  const all = new Float32Array(len);
  let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
  const ratio = inRate / outRate;
  const n = Math.floor(len / ratio);
  const view = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (off, x) => { for (let i = 0; i < x.length; i++) view.setUint8(off + i, x.charCodeAt(i)); };
  str(0, 'RIFF'); view.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, outRate, true); view.setUint32(28, outRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  str(36, 'data'); view.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * ratio); const b = Math.min(len - 1, Math.floor((i + 1) * ratio));
    let sum = 0; for (let k = a; k <= b; k++) sum += all[k];
    const v = Math.max(-1, Math.min(1, sum / (b - a + 1)));
    view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  return new Blob([view], { type: 'audio/wav' });
}
const SPEECH_LANG = { ar: 'ar-JO', he: 'he-IL', en: 'en-US', es: 'es-ES', pt: 'pt-BR', fr: 'fr-FR', ru: 'ru-RU', tr: 'tr-TR', de: 'de-DE' };
async function recordVoice({ lang, onState, stopRef }) {
  // 1) تسجيل بالتلفون نفسه وتحويل بالسيرفر (Whisper — بيعرف أي لغة لحالو)
  if (navigator.mediaDevices?.getUserMedia && (window.AudioContext || window.webkitAudioContext)) {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      await ctx.resume().catch(() => {});
      const src = ctx.createMediaStreamSource(stream);
      const proc = ctx.createScriptProcessor(4096, 1, 1);
      const chunks = [];
      onState('rec');
      await new Promise((done) => {
        let heard = false; let quiet = 0; const t0 = Date.now();
        stopRef.current = done;
        const cap = setTimeout(done, 8000);
        proc.onaudioprocess = (e) => {
          const d = e.inputBuffer.getChannelData(0);
          chunks.push(new Float32Array(d));
          let rms = 0; for (let i = 0; i < d.length; i += 4) rms += d[i] * d[i];
          rms = Math.sqrt(rms / (d.length / 4));
          if (rms > 0.025) { heard = true; quiet = 0; } else if (heard) quiet += d.length / ctx.sampleRate;
          // خلص يحكي (ثانية وربع سكوت بعد الحكي) ← بنوقف لحالنا
          if (heard && quiet > 1.25 && Date.now() - t0 > 900) { clearTimeout(cap); done(); }
        };
        src.connect(proc); proc.connect(ctx.destination);
      });
      proc.disconnect(); src.disconnect();
      stopRef.current = null;
      onState('busy');
      const wav = encodeWav(chunks, ctx.sampleRate);
      const res = await fetch(`${API_URL}/voice-search?lang=${encodeURIComponent(lang)}`, { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: wav });
      const d = await res.json().catch(() => ({}));
      return typeof d.text === 'string' ? d.text : (d.error === 'limit' ? Promise.reject(new Error('limit')) : '');
    } finally {
      stream?.getTracks().forEach((tr) => tr.stop());
      ctx.close().catch(() => {});
    }
  }
  // 2) احتياط: التعرّف على الكلام من المتصفح نفسه (بلغة التطبيق)
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) throw new Error('nomic');
  return new Promise((resolve, reject) => {
    const r = new SR();
    r.lang = SPEECH_LANG[lang] || 'en-US'; r.interimResults = false; r.maxAlternatives = 1;
    r.onresult = (e) => resolve(e.results?.[0]?.[0]?.transcript || '');
    r.onerror = () => reject(new Error('nomic'));
    r.onend = () => resolve('');
    stopRef.current = () => r.stop();
    onState('rec');
    r.start();
  });
}
// البيع المباشر: بيشتغل بس لما يكون في خدمة دفع (ENABLE_CHECKOUT بـ GitHub)
// أو بوضع المعاينة لصاحب المتجر (?shop=preview بالرابط)
const SHOP_LIVE = import.meta.env.VITE_CHECKOUT === 'on' && Boolean(API_URL);
const SHOP_PREVIEW = (() => {
  try {
    const q = new URLSearchParams(location.search).get('shop');
    if (q === 'preview') localStorage.setItem('mm.shopPreview', '1');
    if (q === 'off') localStorage.removeItem('mm.shopPreview');
    return localStorage.getItem('mm.shopPreview') === '1';
  } catch { return false; }
})();
const SHOP = SHOP_LIVE || SHOP_PREVIEW;
// فلتر العائلة دايماً، وبعدين أسعار البيع (إذا البيع مفعّل)
const shopify = (list) => { const safe = list.filter(isFamilySafeProduct); return SHOP ? safe.map(toShopProduct).filter(Boolean) : safe; };
const PAGE_SIZE = 20;
const MAX_UPLOAD_MB = 10;

// تخزين آمن (المتصفح ممكن يمنع localStorage)
const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* تجاهل */ }
  }
};

// لغة الزبون حسب تلفونه (أول لغة مدعومة بقائمة لغاته)
const detectLang = () => {
  const saved = store.get('mm.lang', null);
  if (saved && LANGS[saved]) return saved;
  const prefs = (typeof navigator !== 'undefined' && (navigator.languages?.length ? navigator.languages : [navigator.language])) || [];
  for (const raw of prefs) {
    const code = String(raw || '').toLowerCase().split('-')[0].replace('iw', 'he');
    if (LANGS[code]) return code;
  }
  return 'en';
};

// العملات المدعومة، والعملة الافتراضية حسب بلد الزبون أو لغته
const CURRENCIES = ['ILS', 'USD', 'EUR', 'GBP', 'SAR', 'AED', 'BRL', 'TRY', 'PLN'];
// البلاد اللي منشحن إلها (نفس البلاد اللي علي إكسبريس بيوصل إلها عادة)
const SHIP_COUNTRIES = ['IL', 'PS', 'JO', 'EG', 'SA', 'AE', 'QA', 'KW', 'BH', 'OM', 'MA', 'DZ', 'TN', 'IQ', 'LB',
  'US', 'CA', 'MX', 'BR', 'AR', 'CL', 'CO', 'PE', 'GB', 'IE', 'DE', 'FR', 'ES', 'PT', 'IT', 'NL', 'BE', 'AT', 'CH',
  'SE', 'NO', 'DK', 'FI', 'PL', 'CZ', 'RO', 'HU', 'GR', 'UA', 'TR', 'RU', 'KZ', 'IN', 'PK', 'ID', 'MY', 'TH', 'VN',
  'PH', 'SG', 'KR', 'JP', 'AU', 'NZ', 'ZA', 'NG'];
// كشف بلد الزبون من منطقة الساعة بتلفونه (بدون موقع وبدون أي خدمة برّا)، وإذا ما زبط من لغة التلفون
const TZ_COUNTRY = {
  'Asia/Jerusalem': 'IL', 'Asia/Tel_Aviv': 'IL', 'Asia/Hebron': 'PS', 'Asia/Gaza': 'PS', 'Asia/Amman': 'JO', 'Africa/Cairo': 'EG',
  'Asia/Riyadh': 'SA', 'Asia/Dubai': 'AE', 'Asia/Qatar': 'QA', 'Asia/Kuwait': 'KW', 'Asia/Bahrain': 'BH', 'Asia/Muscat': 'OM',
  'Africa/Casablanca': 'MA', 'Africa/Algiers': 'DZ', 'Africa/Tunis': 'TN', 'Asia/Baghdad': 'IQ', 'Asia/Beirut': 'LB',
  'America/New_York': 'US', 'America/Chicago': 'US', 'America/Denver': 'US', 'America/Los_Angeles': 'US', 'America/Phoenix': 'US',
  'America/Anchorage': 'US', 'Pacific/Honolulu': 'US', 'America/Detroit': 'US', 'America/Toronto': 'CA', 'America/Vancouver': 'CA',
  'America/Edmonton': 'CA', 'America/Winnipeg': 'CA', 'America/Halifax': 'CA', 'America/Mexico_City': 'MX', 'America/Sao_Paulo': 'BR',
  'America/Argentina/Buenos_Aires': 'AR', 'America/Buenos_Aires': 'AR', 'America/Santiago': 'CL', 'America/Bogota': 'CO', 'America/Lima': 'PE',
  'Europe/London': 'GB', 'Europe/Dublin': 'IE', 'Europe/Berlin': 'DE', 'Europe/Paris': 'FR', 'Europe/Madrid': 'ES', 'Europe/Lisbon': 'PT',
  'Europe/Rome': 'IT', 'Europe/Amsterdam': 'NL', 'Europe/Brussels': 'BE', 'Europe/Vienna': 'AT', 'Europe/Zurich': 'CH', 'Europe/Stockholm': 'SE',
  'Europe/Oslo': 'NO', 'Europe/Copenhagen': 'DK', 'Europe/Helsinki': 'FI', 'Europe/Warsaw': 'PL', 'Europe/Prague': 'CZ', 'Europe/Bucharest': 'RO',
  'Europe/Budapest': 'HU', 'Europe/Athens': 'GR', 'Europe/Kiev': 'UA', 'Europe/Kyiv': 'UA', 'Europe/Istanbul': 'TR', 'Europe/Moscow': 'RU',
  'Asia/Almaty': 'KZ', 'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN', 'Asia/Karachi': 'PK', 'Asia/Jakarta': 'ID', 'Asia/Kuala_Lumpur': 'MY',
  'Asia/Bangkok': 'TH', 'Asia/Ho_Chi_Minh': 'VN', 'Asia/Manila': 'PH', 'Asia/Singapore': 'SG', 'Asia/Seoul': 'KR', 'Asia/Tokyo': 'JP',
  'Australia/Sydney': 'AU', 'Australia/Melbourne': 'AU', 'Australia/Brisbane': 'AU', 'Australia/Perth': 'AU', 'Australia/Adelaide': 'AU',
  'Pacific/Auckland': 'NZ', 'Africa/Johannesburg': 'ZA', 'Africa/Lagos': 'NG'
};
// البلد اللي انكشف فعلاً (أو null إذا ما عرفنا)
const sensedCountry = () => {
  const saved = store.get('mm.shipTo', null);
  if (SHIP_COUNTRIES.includes(saved)) return saved;
  let tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* تجاهل */ }
  if (SHIP_COUNTRIES.includes(TZ_COUNTRY[tz])) return TZ_COUNTRY[tz];
  const langs = (typeof navigator !== 'undefined' && (navigator.languages?.length ? navigator.languages : [navigator.language])) || [];
  for (const l of langs) {
    const region = String(l || '').split('-').find((part, i) => i > 0 && /^[A-Za-z]{2}$/.test(part))?.toUpperCase();
    if (SHIP_COUNTRIES.includes(region)) return region;
  }
  const addr = store.get('mm.address', {})?.country;
  return SHIP_COUNTRIES.includes(addr) ? addr : null;
};
const detectCountry = () => sensedCountry() || 'IL';
const EMPTY_FORM = { name: '', email: '', phone: '', country: 'IL', city: '', address: '', zip: '', notes: '' };
// علم البلد من رمزه (IL → 🇮🇱)
const flagOf = (code) => (/^[A-Z]{2}$/.test(code || '') ? String.fromCodePoint(...[...code].map((c) => 0x1f1a5 + c.charCodeAt(0))) : '🌍');
const REGION_CURRENCY = { IL: 'ILS', PS: 'ILS', US: 'USD', GB: 'GBP', SA: 'SAR', AE: 'AED', BR: 'BRL', TR: 'TRY', PL: 'PLN', BH: 'SAR', KW: 'SAR', QA: 'SAR', OM: 'SAR',
  CY: 'EUR', LU: 'EUR', SK: 'EUR', SI: 'EUR', EE: 'EUR', LV: 'EUR', LT: 'EUR', HR: 'EUR', MT: 'EUR',
  DE: 'EUR', FR: 'EUR', ES: 'EUR', IT: 'EUR', PT: 'EUR', NL: 'EUR', BE: 'EUR', AT: 'EUR', IE: 'EUR', FI: 'EUR', GR: 'EUR' };
const LANG_CURRENCY = { ar: 'ILS', he: 'ILS', en: 'USD', es: 'EUR', pt: 'BRL', fr: 'EUR', ru: 'USD', tr: 'TRY', de: 'EUR' };
const detectCurrency = (lang) => {
  const saved = store.get('mm.currency', null);
  if (saved && CURRENCIES.includes(saved)) return saved;
  const country = sensedCountry();
  if (country) return REGION_CURRENCY[country] || 'USD';
  return LANG_CURRENCY[lang] || 'USD';
};

// =====================================================================
// رسومات بديلة إذا الصورة ما اشتغلت
// =====================================================================
const FallbackArt = ({ category, className = 'w-24 h-24' }) => {
  const common = { viewBox: '0 0 120 120', className, fill: 'none' };
  if (category === 'printers') {
    return (
      <svg {...common}>
        <rect x="24" y="20" width="72" height="54" rx="14" fill="#27272A" stroke="#F59E0B" strokeWidth="3" />
        <circle cx="78" cy="36" r="5" fill="#10B981" />
        <rect x="36" y="64" width="48" height="42" rx="4" fill="#FAFAFA" />
        <rect x="42" y="70" width="36" height="26" rx="2" fill="#A855F7" />
        <circle cx="60" cy="83" r="6" fill="#FDE047" />
      </svg>
    );
  }
  if (category === 'frames') {
    return (
      <svg {...common}>
        <rect x="18" y="14" width="84" height="92" rx="12" stroke="#D97706" strokeWidth="6" fill="#18181B" />
        <rect x="28" y="24" width="64" height="72" rx="6" fill="#7C3AED" />
        <circle cx="60" cy="54" r="14" fill="#FDE68A" />
        <path d="M36 82C45 72 55 72 62 78C70 84 78 74 84 70" stroke="#FDE68A" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (category === 'girls') {
    return (
      <svg {...common}>
        <path d="M46 12H74L70 36H50L46 12Z" fill="#B45309" />
        <path d="M50 84H70L74 108H46L50 84Z" fill="#B45309" />
        <circle cx="60" cy="60" r="28" fill="#18181B" stroke="#FBBF24" strokeWidth="5" />
        <path d="M60 44V60L71 67" stroke="#FBBF24" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }
  if (category === 'accessories') {
    return (
      <svg {...common}>
        <rect x="28" y="22" width="64" height="76" rx="6" fill="#16A34A" />
        <rect x="38" y="34" width="44" height="40" rx="3" fill="#FAFAFA" />
        <circle cx="60" cy="54" r="10" fill="#F472B6" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <rect x="16" y="30" width="88" height="62" rx="16" fill="#1E1B4B" stroke="#F59E0B" strokeWidth="3.5" />
      <circle cx="60" cy="61" r="21" fill="#09090B" stroke="#FBBF24" strokeWidth="4" />
      <circle cx="60" cy="61" r="12" fill="#312E81" />
      <circle cx="55" cy="56" r="4" fill="#FFFFFF" fillOpacity="0.7" />
      <rect x="28" y="38" width="14" height="8" rx="3" fill="#FDE68A" />
    </svg>
  );
};

// صورة المنتج الحقيقية: إذا صورة ما فتحت، بنجرّب الصورة اللي بعدها من نفس المنتج
// وإذا ولا صورة فتحت: onBroken (الكرت بيختفي من القائمة بدل ما يبيّن رسمة كاميرا)
// صور علي إكسبريس الأصلية كبيرة (لحد 300KB للصورة). السيرفر تبعهم بيعطي نسخة مصغّرة لو زدنا
// على الرابط مقاس — الكرت الصغير بياخذ صورة 480 بدل الأصلية، والتطبيق بيصير أسرع بكثير
const thumbOf = (src, size = 480) => {
  if (!src || !size || !/^https:\/\/(ae\d*\.alicdn\.com|ae-pic-[a-z0-9]+\.aliexpress-media\.com)\/kf\/[^?#]+\.(jpe?g|png|webp)$/i.test(src)) return src;
  return `${src}_${size}x${size}q75.jpg_.webp`;
};
const ProductImage = ({ product, index = 0, className = 'w-28 h-28', alt, onBroken, size = 480 }) => {
  const list = product.images || [];
  const [skip, setSkip] = useState(0);
  const [full, setFull] = useState(false);
  useEffect(() => { setSkip(0); setFull(false); }, [product.id, index]);
  const raw = list.length ? list[(index + skip) % list.length] : '';
  // إذا النسخة المصغّرة ما فتحت، بنجرّب الأصلية قبل ما ننتقل للصورة اللي بعدها
  const small = full ? raw : thumbOf(raw, size);
  const src = small;
  const dead = !raw || skip >= list.length;
  useEffect(() => { if (dead && onBroken) onBroken(); }, [dead]);
  if (!dead) {
    return (
      <img
        key={src}
        src={src}
        alt={alt}
        loading="lazy"
        draggable={false}
        referrerPolicy="no-referrer"
        decoding="async"
        onError={() => { if (!full && small !== raw) setFull(true); else { setFull(false); setSkip((k) => k + 1); } }}
        className={`${className} object-contain rounded-2xl bg-white`}
      />
    );
  }
  return <FallbackArt category={product.category} className={className} />;
};

// =====================================================================
// تأثيرات ثلاثية الأبعاد
// =====================================================================
const Tilt3D = ({ children, className = '', max = 10 }) => {
  const ref = useRef(null);
  const [t, setT] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  const move = (e) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    setT({ rx: (0.5 - py) * max * 2, ry: (px - 0.5) * max * 2, gx: px * 100, gy: py * 100, active: true });
  };
  const reset = () => setT({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  return (
    <div style={{ perspective: '1000px' }} className="h-full">
      <div
        ref={ref}
        onPointerMove={move}
        onPointerLeave={reset}
        onPointerUp={reset}
        onPointerCancel={reset}
        className={`relative h-full ${className}`}
        style={{
          transformStyle: 'preserve-3d',
          transform: `rotateX(${t.rx}deg) rotateY(${t.ry}deg) ${t.active ? 'scale(1.02)' : ''}`,
          transition: t.active ? 'transform 80ms linear' : 'transform 600ms cubic-bezier(.2,.8,.2,1)'
        }}
      >
        {children}
        <div
          className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300"
          style={{
            opacity: t.active ? 1 : 0,
            background: `radial-gradient(circle at ${t.gx}% ${t.gy}%, rgba(255,255,255,0.16), transparent 55%)`
          }}
        />
      </div>
    </div>
  );
};

const Frame3D = ({ front, back, t, width = 224, height = 256, depth = 14 }) => {
  const [rot, setRot] = useState({ x: -8, y: -18 });
  const [flipped, setFlipped] = useState(false);
  const [dragging, setDragging] = useState(false);
  const last = useRef(null);

  const onDown = (e) => {
    last.current = { x: e.clientX, y: e.clientY };
    setDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e) => {
    if (!dragging || !last.current) return;
    const dx = e.clientX - last.current.x;
    const dy = e.clientY - last.current.y;
    last.current = { x: e.clientX, y: e.clientY };
    setRot((r) => ({ x: Math.max(-35, Math.min(35, r.x - dy * 0.4)), y: r.y + dx * 0.5 }));
  };
  const onUp = () => { setDragging(false); last.current = null; };
  const side = 'absolute bg-gradient-to-b from-amber-600 to-amber-800';

  return (
    <div className="flex flex-col items-center gap-3 select-none">
      <div style={{ perspective: '900px' }}>
        <div
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          className="relative cursor-grab active:cursor-grabbing touch-none"
          style={{
            width, height,
            transformStyle: 'preserve-3d',
            transform: `rotateX(${rot.x}deg) rotateY(${rot.y + (flipped ? 180 : 0)}deg)`,
            transition: dragging ? 'none' : 'transform 700ms cubic-bezier(.2,.8,.2,1)'
          }}
        >
          <div className="absolute inset-0 rounded-2xl p-3 bg-gradient-to-b from-amber-300 via-amber-500 to-amber-700 shadow-2xl"
            style={{ transform: `translateZ(${depth / 2}px)`, backfaceVisibility: 'hidden' }}>
            <div className="w-full h-full rounded-xl overflow-hidden">{front}</div>
          </div>
          <div className="absolute inset-0 rounded-2xl p-3 bg-gradient-to-b from-amber-800 to-amber-950 shadow-2xl"
            style={{ transform: `rotateY(180deg) translateZ(${depth / 2}px)`, backfaceVisibility: 'hidden' }}>
            <div className="w-full h-full rounded-xl bg-[#2a1a0e] border border-amber-700/50 flex items-center justify-center p-4 text-center">{back}</div>
          </div>
          <div className={`${side} top-0`} style={{ width: depth, height, left: `calc(50% - ${depth / 2}px)`, transform: `rotateY(90deg) translateZ(${width / 2}px)` }} />
          <div className={`${side} top-0`} style={{ width: depth, height, left: `calc(50% - ${depth / 2}px)`, transform: `rotateY(-90deg) translateZ(${width / 2}px)` }} />
          <div className={`${side} left-0`} style={{ width, height: depth, top: `calc(50% - ${depth / 2}px)`, transform: `rotateX(90deg) translateZ(${height / 2}px)` }} />
          <div className={`${side} left-0`} style={{ width, height: depth, top: `calc(50% - ${depth / 2}px)`, transform: `rotateX(-90deg) translateZ(${height / 2}px)` }} />
        </div>
        <div className="mx-auto mt-6 h-4 rounded-[50%] bg-black/50 blur-md" style={{ width: width * 0.8 }} />
      </div>
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => setFlipped((f) => !f)}
          className="text-[11px] font-bold px-3 py-1.5 rounded-xl bg-black/60 border border-amber-500/40 text-amber-300">
          {flipped ? t('frame.front') : t('frame.flip')}
        </button>
        <button type="button" onClick={() => { setRot({ x: -8, y: -18 }); setFlipped(false); }}
          className="text-[11px] font-bold px-3 py-1.5 rounded-xl bg-black/60 border border-zinc-700 text-zinc-300">
          {t('frame.reset')}
        </button>
      </div>
      <p className="text-[10px] text-zinc-400">{t('frame.drag')}</p>
    </div>
  );
};

// =====================================================================
// عناصر صغيرة مشتركة
// =====================================================================
const Stars = ({ product, t, fmtNum }) => {
  if (product.rating) {
    return (
      <span className="flex items-center gap-1 text-[10.5px] text-zinc-700 font-bold">
        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
        <span>{fmtNum(product.rating, 1)}</span>
      </span>
    );
  }
  if (product.positiveRate) {
    return <span className="text-[10.5px] text-emerald-600 font-bold">{t('product.positive', { n: fmtNum(product.positiveRate, 0) })}</span>;
  }
  return null;
};

const discountOf = (p) => (p.originalPrice > p.price && p.price > 0 ? Math.round((1 - p.price / p.originalPrice) * 100) : 0);

// =====================================================================
// التطبيق
// =====================================================================
const AppCtx = React.createContext(null);
const useApp = () => React.useContext(AppCtx);

// =====================================================================
// الشاشات
// =====================================================================
function ProductDetail({ p }) {
  const { t, lang, fmtNum, fmtPrice, isDemo, nameOf, favorites, toggleFavorite, buy, setSelected, BackIcon, inBox, toggleBox, addToCart, go, products, openProduct, boxItems, showToast, shipTo } = useApp();
  const [imgIndex, setImgIndex] = useState(0);
  const [gallery, setGallery] = useState({ id: null, images: [] });
  const swipeX = useRef(0);
  const [trying, setTrying] = useState(false);
  const [videoIndex, setVideoIndex] = useState(0);
  const [section, setSection] = useState('overview');
  const boxed = inBox(p);
  const off = discountOf(p);
  const fav = favorites.includes(p.id);
  // قعد على المنتج أكثر من 8 ثواني؟ يعني عاجبه — التطبيق بيتعلّم
  useEffect(() => { const id = setTimeout(() => learn('dwell', p), 8000); return () => clearTimeout(id); }, [p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // البحث بيجيب صورة وحدة، فلما الزبون يفتح المنتج بنجيب كل صوره + ألوانه ومقاساته
  const baseId = String(p.pid || p.id);
  useEffect(() => {
    if (!API_URL || !(/^\d{6,20}$/.test(baseId) || /^cj-[A-Za-z0-9-]{6,40}$/.test(baseId))) return undefined;
    let alive = true;
    fetch(`${API_URL}/quote?${new URLSearchParams({ id: baseId, to: shipTo || 'IL' })}`)
      .then((r) => (r.ok ? r.json() : {}))
      .then((d) => {
        if (!alive) return;
        const skus = (Array.isArray(d.skus) ? d.skus : []).filter((k) => /^[A-Za-z0-9-]{1,60}$/.test(String(k.id)) && k.price > 0 && Array.isArray(k.props)).slice(0, 300);
        const specs = cleanSpecs(d.specs);
        setGallery({
          id: p.id, images: (d.images || []).filter((u) => typeof u === 'string' && u.startsWith('https://')), skus, specs,
          about: typeof d.about === 'string' ? d.about.slice(0, 600) : '',
          rating: Number(d.rating) > 0 && Number(d.rating) <= 5 ? Number(d.rating) : 0,
          reviews: Math.max(0, parseInt(d.reviews, 10) || 0),
          deliveryDays: Math.min(120, Math.max(0, parseInt(d.deliveryDays, 10) || 0)),
          noShipping: d.noShipping === true,
          // اسم المنتج بالإنجليزي (للمنتجات المشابهة) + صور الوصف تبع البيّاع
          nameEn: typeof d.name === 'string' ? d.name.slice(0, 200) : '',
          detailImages: (Array.isArray(d.detailImages) ? d.detailImages : []).filter((u) => typeof u === 'string' && /^https:\/\/[\w.-]+\.(alicdn|aliexpress-media)\.com\//.test(u)).slice(0, 16),
          // فيديو حقيقي للمنتج من علي إكسبريس (بس روابط فيديو علي إكسبريس)
          videos: (Array.isArray(d.videos) ? d.videos : []).filter((v) => /^https:\/\/video\.aliexpress-media\.com\/[\w/.-]+\.mp4$/.test(String(v?.src || ''))).slice(0, 2).map((v) => ({ src: v.src, poster: /^https:\/\//.test(String(v.poster || '')) ? v.poster : '' }))
        });
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [baseId, shipTo]);
  const images = useMemo(() => [...new Set([...(p.images || []), ...(gallery.id === p.id ? gallery.images : [])])].slice(0, 10), [p, gallery]);

  // الخيارات (لون، مقاس...)
  const skus = SHOP && gallery.id === p.id ? (gallery.skus || []) : [];
  const optionNames = useMemo(() => [...new Set(skus.flatMap((k) => k.props.map((x) => x.name)))].slice(0, 4), [skus]);
  const [picked, setPicked] = useState({});
  useEffect(() => setPicked({}), [p.id]);
  const valuesOf = (name) => {
    const seen = new Map();
    for (const k of skus) for (const x of k.props) if (x.name === name && !seen.has(x.value)) seen.set(x.value, typeof x.image === 'string' && x.image.startsWith('https://') ? x.image : '');
    return [...seen.entries()].slice(0, 40);
  };
  const chosen = skus.length === 1 ? skus[0]
    : skus.find((k) => optionNames.every((n) => k.props.some((x) => x.name === n && x.value === picked[n]))) || null;
  const available = (name, value) => skus.some((k) => k.stock > 0 && k.props.some((x) => x.name === name && x.value === value)
    && optionNames.every((n) => n === name || !picked[n] || k.props.some((x) => x.name === n && x.value === picked[n])));
  const shownPrice = chosen ? chosen.price : p.price;
  const cartItem = () => {
    if (live.noShipping) return null;
    if (!skus.length) return p;
    if (!chosen) return null;
    const label = chosen.props.map((x) => x.value).join(' / ');
    return { ...p, id: `${baseId}-s${chosen.id}`, pid: baseId, sku: String(chosen.id), skuLabel: label, price: chosen.price, cost: Number(chosen.cost) || 0, images: chosen.image ? [chosen.image, ...images] : images };
  };
  const needOption = () => {
    if (live.noShipping) { showToast(t('pd.noShipping')); return; }
    showToast(t('pd.chooseFirst'));
    document.getElementById('pd-options')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  const SECTIONS = ['overview', 'reviews', 'description', 'recommended'];
  const live = gallery.id === p.id ? gallery : {};

  // منتجات زي هاد المنتج بالزبط (زي علي إكسبريس): أول إشي نفس النوع، بعدين نفس القسم — وبلا نهاية
  // الكلمات بأي لغة (عبري/عربي/إنجليزي) — منتجات البحث أسماؤها بلغة الزبون، مش بالإنجليزي
  const nameWords = useMemo(() => new Set([...wordsOf(p.names?.en), ...wordsOf(nameOf(p)), ...wordsOf(live.nameEn)].filter((w) => w.length > 2)), [p, live.nameEn]); // eslint-disable-line react-hooks/exhaustive-deps
  const productById = useMemo(() => new Map(products.map((x) => [x.id, x])), [products]);
  // أقرب 24 منتج محسوبين مسبقاً من فريق الموظفين (معنى + قسم + سعر) — بيطلعوا فوراً
  const sim = useSimilar();
  const related = useMemo(() => {
    const pre = (sim?.[p.id] || []).map((id) => productById.get(id)).filter(Boolean);
    const preIds = new Set(pre.map((x) => x.id));
    const head = wordsOf(nameOf(p))[0] || '';
    const overlap = (x) => {
      const xw = [...wordsOf(x.names?.en), ...wordsOf(nameOf(x))];
      return new Set(xw.filter((w) => nameWords.has(w))).size + (head && wordsOf(nameOf(x))[0] === head ? 2 : 0);
    };
    const scored = products.filter((x) => x.id !== p.id).map((x) => [overlap(x), x]);
    const same = bestFirst(scored.filter(([o]) => o >= 2).sort((a, b) => b[0] - a[0]).map((x) => x[1]), 0.3, 0.1);
    // نفس القسم بس إذا القسم حقيقي (منتجات البحث بتوصل بقسم "إكسسوارات" عام — كان يجيب لاصقات وكفرات لشاشة)
    const cat = p.category !== 'accessories' ? bestFirst(scored.filter(([o, x]) => o < 2 && x.category === p.category).map((x) => x[1]), 0.3, 0.3) : [];
    return [...pre, ...same.filter((x) => !preIds.has(x.id)), ...cat.filter((x) => !preIds.has(x.id)).slice(0, 40)];
  }, [products, p, nameWords, sim]); // eslint-disable-line react-hooks/exhaustive-deps

  // كلمات البحث عن "منتجات مشابهة": أول إشي الكلمة اللي الزبون لقى فيها المنتج (بالإنجليزي)،
  // بعدين الاسم الإنجليزي، بعدين أول كلمتين من الاسم بلغة الزبون (السيرفر بيترجمهم) — وآخر إشي الأكثر رواجاً عشان ما تخلص
  const relatedTerms = useMemo(() => {
    const en = typeOfProduct(p.names?.en) || typeOfProduct(live.nameEn);
    const local = wordsOf(nameOf(p)).filter((w) => !/[0-9]/.test(w)).slice(0, 2).join(' ');
    return [...new Set([p.term, p.term, en, local, ...HOT_TERMS.slice(0, 2)].filter((x) => x && x.length > 2))];
  }, [p, live.nameEn]); // eslint-disable-line react-hooks/exhaustive-deps
  const notThis = useMemo(() => [p.id], [p.id]);

  // التبويب الفعّال حسب مكان التمرير
  useEffect(() => {
    const onScroll = () => {
      let current = 'overview';
      for (const id of SECTIONS) {
        const el = document.getElementById(`pd-${id}`);
        if (el && el.getBoundingClientRect().top < 140) current = id;
      }
      setSection(current);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [p.id]);
  useEffect(() => { setImgIndex(0); setVideoIndex(0); }, [p.id]);
  const jump = (id) => {
    const el = document.getElementById(`pd-${id}`);
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 100, behavior: 'smooth' });
  };
  const share = async () => {
    const url = `${location.origin}${location.pathname}`;
    const text = `${t('pd.shareText')}\n${nameOf(p)}`;
    try {
      if (navigator.share) await navigator.share({ title: nameOf(p), text, url });
      else { await navigator.clipboard.writeText(`${text}\n${url}`); showToast(t('pd.copied')); }
    } catch { /* الزبون سكّر نافذة المشاركة */ }
  };
  const card = 'bg-white px-3 py-3';

  return (
    <>
    <div className="pb-24 animate-fadeIn">
      {/* الشريط العلوي + التبويبات */}
      <div className="sticky top-0 z-40 bg-white shadow-sm">
        <div className="flex items-center gap-2 px-2 pt-2">
          <button onClick={() => setSelected(null)} aria-label={t('product.back')} className="p-2 text-zinc-800"><BackIcon className="w-6 h-6" /></button>
          <button onClick={() => { setSelected(null); go('store'); }} className="flex-1 flex items-center gap-2 rounded-full border-2 border-zinc-900 px-3 py-1.5 text-start">
            <Search className="w-4 h-4 text-zinc-500" />
            <span className="text-sm text-zinc-500 truncate">{t('pd.search')}</span>
          </button>
          <button onClick={share} aria-label={t('pd.share')} className="p-2 text-zinc-800"><Share2 className="w-5 h-5" /></button>
        </div>
        <div className="flex justify-around">
          {SECTIONS.map((id) => (
            <button key={id} onClick={() => jump(id)} className={`py-2.5 text-[13px] border-b-2 ${section === id ? 'font-black text-zinc-900 border-zinc-900' : 'font-bold text-zinc-500 border-transparent'}`}>
              {t(`pd.${id}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2.5">
        {/* نظرة عامة */}
        <section id="pd-overview" className="space-y-2.5">
          <div
            className="relative bg-white aspect-square flex items-center justify-center touch-pan-y"
            onTouchStart={(e) => { swipeX.current = e.touches[0].clientX; }}
            onTouchEnd={(e) => {
              const dx = e.changedTouches[0].clientX - swipeX.current;
              if (Math.abs(dx) < 40 || images.length < 2) return;
              const forward = document.dir === 'rtl' || document.documentElement.dir === 'rtl' ? dx > 0 : dx < 0;
              setImgIndex((i) => (i + (forward ? 1 : -1) + images.length) % images.length);
            }}
          >
            <ProductImage product={{ ...p, images }} index={imgIndex} size={960} alt={nameOf(p)} className="w-full h-full !rounded-none" />
            {images.length > 1 && <span className="absolute bottom-3 end-3 text-[11px] font-bold bg-black/55 text-white px-2 py-0.5 rounded-full" dir="ltr">{imgIndex + 1}/{images.length}</span>}
            {(isDemo || p.demo) && <span className="absolute top-3 start-3 text-[10px] font-bold bg-white text-orange-700 px-2 py-0.5 rounded-full shadow">{t('product.demo')}</span>}
            <button onClick={() => toggleFavorite(p)} aria-label={t('product.save')} className="absolute top-3 end-3 p-2 rounded-full bg-white/90 shadow">
              <Heart className={`w-5 h-5 ${fav ? 'fill-rose-500 text-rose-500' : 'text-zinc-600'}`} />
            </button>
          </div>
          {images.length > 1 && (
            <div className="flex gap-2 overflow-x-auto no-scrollbar px-3">
              {images.map((src, i) => (
                <button key={src} onClick={() => setImgIndex(i)} className={`shrink-0 w-14 h-14 rounded-lg bg-white p-0.5 border-2 ${i === imgIndex ? 'border-zinc-900' : 'border-zinc-100'}`}>
                  <img src={thumbOf(src, 120)} onError={(e) => { if (e.currentTarget.src !== src) e.currentTarget.src = src; }} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-full h-full object-contain" />
                </button>
              ))}
            </div>
          )}
          {live.videos?.length > 0 && <AeVideo key={live.videos[0].src} v={live.videos[0]} />}

          <div className={`${card} space-y-1.5`}>
            <div className="flex items-end gap-2 flex-wrap">
              <span className="text-3xl font-black text-rose-600">{fmtPrice(shownPrice, p.currency)}</span>
              {off > 0 && !chosen && <span className="text-sm text-zinc-400 line-through">{fmtPrice(p.originalPrice, p.currency)}</span>}
              {off > 0 && !chosen && <span className="text-xs font-black bg-rose-600 text-white px-1.5 py-0.5 rounded" dir="ltr">-{fmtNum(off)}%</span>}
            </div>
            {(p.trending || p.priceDrop > 0) && (
              <div className="flex gap-1.5">
                {p.trending && <span className="text-[10px] font-black text-orange-700 border border-orange-300 px-1.5 rounded">{t('product.trending')}</span>}
                {p.priceDrop > 0 && <span className="text-[10px] font-black text-emerald-700 border border-emerald-300 px-1.5 rounded">{t('product.priceDrop', { n: fmtNum(p.priceDrop) })}</span>}
              </div>
            )}
            <h1 className="text-[15px] font-bold text-zinc-900 leading-snug">{nameOf(p)}</h1>
            <div className="flex items-center gap-2 text-xs text-zinc-600">
              <Stars product={p} t={t} fmtNum={fmtNum} />
              {p.sales > 0 && <><span className="text-zinc-300">|</span><span>{t('product.sold', { n: fmtNum(p.sales) })}</span></>}
            </div>
            {p.tagline?.[lang] && <p className="text-xs font-bold text-orange-700">{p.tagline[lang]}</p>}
            {!SHOP && <p className="text-[11px] text-zinc-500">{t('product.priceNote')}</p>}
          </div>

          {optionNames.length > 0 && (
            <div id="pd-options" className={`${card} space-y-3`}>
              {optionNames.map((name) => (
                <div key={name} className="space-y-1.5">
                  <p className="text-xs font-black text-zinc-900">{name}{picked[name] && <span className="font-bold text-zinc-500">: {picked[name]}</span>}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {valuesOf(name).map(([value, img]) => {
                      const on = picked[name] === value;
                      const ok = available(name, value);
                      return (
                        <button key={value} disabled={!ok} onClick={() => setPicked((x) => ({ ...x, [name]: on ? undefined : value }))}
                          className={`flex items-center gap-1.5 rounded-lg border-2 px-2 py-1 text-[12px] font-bold ${on ? 'border-zinc-900 bg-zinc-50' : 'border-zinc-200'} ${ok ? 'text-zinc-800' : 'text-zinc-300 line-through'}`}>
                          {img && <img src={thumbOf(img, 100)} onError={(e) => { if (e.currentTarget.src !== img) e.currentTarget.src = img; }} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-8 h-8 rounded object-cover" />}
                          <span className="max-w-[9rem] truncate">{value}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className={`${card} space-y-2`}>
            <p className="flex items-start gap-2 text-xs text-zinc-700"><ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />{t(SHOP ? 'shop.secure' : 'product.secure')}</p>
            <button onClick={() => setTrying(true)} disabled={!images.length}
              className="w-full py-2.5 rounded-xl border border-orange-300 text-orange-700 font-black text-xs flex items-center justify-center gap-1.5 disabled:opacity-40">
              <Camera className="w-4 h-4" />{t('try.button')}
            </button>
          </div>
          {trying && <TryCamera p={p} onClose={() => setTrying(false)} />}

          {/* الفيديوهات */}
          <div className={`${card} space-y-2`}>
            <div className="flex gap-2">
              {[0, 1].map((i) => (
                <button key={i} onClick={() => setVideoIndex(i)}
                  className={`flex-1 text-xs font-bold py-2 rounded-xl border flex items-center justify-center gap-1.5 ${videoIndex === i ? 'bg-zinc-900 border-zinc-900 text-white' : 'border-zinc-200 text-zinc-500'}`}>
                  <Film className="w-3.5 h-3.5" />{t(i === 0 ? 'product.video1' : 'product.video2')}
                </button>
              ))}
            </div>
            {p.videos?.[videoIndex] ? (
              <>
                <video key={p.videos[videoIndex]} src={`./${p.videos[videoIndex]}`} autoPlay muted loop playsInline controls className="w-full rounded-xl bg-black aspect-video object-cover" />
                <p className="text-[10px] text-zinc-500">{t('product.aiNote')}</p>
              </>
            ) : (
              <p className="text-xs text-zinc-500 text-center py-3">{t('product.noVideo')}</p>
            )}
          </div>
        </section>

        {/* التقييمات: أرقام حقيقية من AliExpress بس، بدون أي تقييم مخترع */}
        <section id="pd-reviews" className={`${card} space-y-3`}>
          <h2 className="text-lg font-black text-zinc-900">{t('pd.reviews')}</h2>
          {live.rating || p.rating || p.positiveRate ? (
            <div className="flex items-center gap-4">
              {(live.rating || p.rating) > 0 && (
                <div className="flex items-baseline gap-1.5">
                  <span className="text-4xl font-black text-zinc-900">{fmtNum(live.rating || p.rating, 1)}</span>
                  <span className="text-xs text-zinc-500">{t('pd.outOf')}</span>
                </div>
              )}
              <div className="space-y-0.5">
                {live.reviews > 0 && <p className="text-xs text-zinc-600 font-bold">{t('pd.reviewCount', { n: fmtNum(live.reviews) })}</p>}
                {(live.rating || p.rating) > 0 && (
                  <div className="flex gap-0.5">
                    {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`w-4 h-4 ${(live.rating || p.rating) >= n - 0.25 ? 'fill-amber-400 text-amber-400' : 'text-zinc-300'}`} />)}
                  </div>
                )}
                {p.positiveRate > 0 && <p className="text-xs text-emerald-700 font-bold">{t('product.positive', { n: fmtNum(p.positiveRate, 0) })}</p>}
                {p.sales > 0 && <p className="text-xs text-zinc-500">{t('product.sold', { n: fmtNum(p.sales) })}</p>}
              </div>
            </div>
          ) : (
            <p className="text-sm text-zinc-500">{t('pd.noReviews')}</p>
          )}
          {!SHOP && !p.demo && (
            <button onClick={() => buy(p)} className="w-full py-2.5 rounded-xl bg-zinc-50 border border-zinc-200 text-xs font-bold text-zinc-800 flex items-center justify-center gap-1.5">
              {t('pd.readReviews')} <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}
        </section>

        {/* الوصف */}
        <section id="pd-description" className={`${card} space-y-2`}>
          <h2 className="text-lg font-black text-zinc-900">{t('pd.specs')}</h2>
          <dl className="rounded-xl border border-zinc-200 overflow-hidden text-sm">
            {[
              [t('pd.category'), t(`cat.${p.category}`)],
              p.sales > 0 && [t('pd.salesLabel'), fmtNum(p.sales)],
              p.positiveRate > 0 && [t('pd.positiveLabel'), `${fmtNum(p.positiveRate, 0)}%`],
              p.rating > 0 && [t('pd.rating'), `${fmtNum(p.rating, 1)} ★`],
              live.deliveryDays > 0 && [t('pd.delivery'), t('pd.deliveryDays', { n: fmtNum(live.deliveryDays) })],
              ...(live.specs || []).map((x) => [x.name, x.value])
            ].filter(Boolean).map(([k, v]) => (
              <div key={`${k}-${v}`} className="grid grid-cols-[40%_60%] border-b border-zinc-100 last:border-0">
                <dt className="bg-zinc-50 px-3 py-2.5 text-zinc-500">{k}</dt>
                <dd className="px-3 py-2.5 text-zinc-900">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm text-zinc-700 leading-relaxed">{nameOf(p)}</p>
          {live.about && live.about.length > 40 && <p className="text-xs text-zinc-600 leading-relaxed whitespace-pre-line" dir="auto">{live.about}</p>}
          {/* صور الوصف (زي علي إكسبريس): صور طويلة بتشرح المنتج وهو بينستعمل */}
          {live.detailImages?.length > 0 && (
            <div className="-mx-3 space-y-0" data-detail-images>
              {live.detailImages.map((src) => (
                <img key={src} src={thumbOf(src, 960)} onError={(e) => { if (e.currentTarget.src !== src) e.currentTarget.src = src; else e.currentTarget.style.display = 'none'; }}
                  alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="w-full h-auto block bg-zinc-50" />
              ))}
            </div>
          )}
        </section>
        <RealReviews pid={String(p.pid || p.id)} />

        {/* منتجات زيه — بلا نهاية */}
        <section id="pd-recommended" className="pt-1">
          <EndlessGrid key={p.id} title={t('pd.similar')} local={related} terms={relatedTerms} sort="" exclude={notThis} resetKey={`${p.id}|${relatedTerms[0] || ''}`} />
        </section>
      </div>

    </div>

      {/* شريط الشراء الثابت تحت (برّا الحركة عشان يضل ثابت) */}
      <div className="fixed bottom-0 inset-x-0 mx-auto w-full max-w-md md:max-w-2xl lg:max-w-5xl z-50 bg-white border-t border-zinc-200 px-2 py-2 flex items-center gap-1.5">
        <button onClick={() => { setSelected(null); go('store'); }} className="flex flex-col items-center px-2 text-zinc-700" aria-label={t('pd.home')}>
          <Home className="w-5 h-5" /><span className="text-[9.5px] font-bold">{t('pd.home')}</span>
        </button>
        <button onClick={() => { setSelected(null); go('box'); }} className="relative flex flex-col items-center px-2 text-zinc-700" aria-label={t(SHOP ? 'shop.cart' : 'box.title')}>
          {SHOP ? <ShoppingCart className="w-5 h-5" /> : <Gift className="w-5 h-5" />}
          <span className="text-[9.5px] font-bold">{t(SHOP ? 'shop.cart' : 'nav.box')}</span>
          {boxItems.length > 0 && <span className="absolute -top-1 end-0 min-w-4 h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center">{fmtNum(boxItems.length)}</span>}
        </button>
        {SHOP ? (
          <>
            <button onClick={() => { const it = cartItem(); if (it) addToCart(it); else needOption(); }} className="flex-1 py-3 rounded-full border-2 border-zinc-900 text-zinc-900 font-black text-[13px]">{t('shop.addToCart')}</button>
            <button onClick={() => { const it = cartItem(); if (!it) { needOption(); return; } addToCart(it, true); setSelected(null); go('checkout'); }} className="flex-1 py-3 rounded-full bg-rose-600 text-white font-black text-[13px]">{t('shop.buyNow')}</button>
          </>
        ) : (
          <>
            <button onClick={() => toggleBox(p)} className="flex-1 py-3 rounded-full border-2 border-zinc-900 text-zinc-900 font-black text-[12px] leading-tight">{t(boxed ? 'box.inBox' : 'box.add')}</button>
            <button onClick={() => buy(p)} className="flex-1 py-3 rounded-full bg-rose-600 text-white font-black text-[13px]">{t('product.buy')}</button>
          </>
        )}
      </div>
    </>
  );
}

// ملف "المنتجات المشابهة" (بينزل مرة وحدة لما أول منتج ينفتح)
let simCache = null; let simLoading = null;
function useSimilar() {
  const [m, setM] = useState(simCache);
  useEffect(() => {
    if (simCache) return;
    if (!simLoading) simLoading = fetch('./data/similar.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (!d || !Array.isArray(d.ids) || !Array.isArray(d.nn)) return null;
      const map = {}; d.ids.forEach((id, i) => { map[id] = (d.nn[i] || []).map((j) => d.ids[j]).filter(Boolean); });
      simCache = map; return map;
    }).catch(() => null);
    simLoading.then((x) => x && setM(x));
  }, []);
  return m;
}

// سرعة: أول ما الإصبع يلمس الكرت (قبل ما يرفعه) بنبلّش نجيب تفاصيل المنتج وصورته الكبيرة —
// لما تفتح الصفحة بتكون جاهزة (نفس الرابط بالضبط، فالتلفون بيستعمل النسخة المحفوظة)
const warmed = new Set();
function warmProduct(p, shipTo) {
  const id = String(p?.pid || p?.id || '');
  if (!API_URL || !id || warmed.has(id) || !(/^\d{6,20}$/.test(id) || /^cj-[A-Za-z0-9-]{6,40}$/.test(id))) return;
  warmed.add(id);
  fetch(`${API_URL}/quote?${new URLSearchParams({ id, to: shipTo || 'IL' })}`).catch(() => {});
  const img = p.images?.[0];
  if (img) { const im = new Image(); im.decoding = 'async'; im.src = thumbOf(img, 960); }
}

// فيديو المنتج وهو بينستعمل (من علي إكسبريس) — إذا ما فتح، بيختفي لحاله
function AeVideo({ v }) {
  const { t } = useApp();
  const [dead, setDead] = useState(false);
  if (dead) return null;
  return (
    <div className="bg-white px-3 py-2.5 space-y-1.5" data-ae-video>
      <p className="text-[13px] font-black text-zinc-900 flex items-center gap-1.5"><Play className="w-4 h-4 text-rose-600" />{t('pd.realVideo')}</p>
      <video src={v.src} poster={v.poster || undefined} controls playsInline muted preload="none" onError={() => setDead(true)} className="w-full rounded-xl bg-black aspect-video object-contain" />
    </div>
  );
}

function ProductCard({ p }) {
  const { t, fmtNum, fmtPrice, favorites, toggleFavorite, openProduct, nameOf, inBox, toggleBox, showToast, shipTo } = useApp();
  const off = discountOf(p);
  const fav = favorites.includes(p.id);
  const boxed = inBox(p);
  // منتج كل صوره خربانة؟ بنخفيه من القائمة
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  return (
    <div
      onPointerDown={() => warmProduct(p, shipTo)}
      onClick={() => openProduct(p)}
      className="h-full bg-white rounded-xl overflow-hidden flex flex-col cursor-pointer shadow-[0_1px_3px_rgba(0,0,0,.06)] active:scale-[0.99] transition"
    >
      <div className="relative aspect-square bg-white flex items-center justify-center">
        <ProductImage product={p} alt={nameOf(p)} className="w-full h-full !rounded-none" onBroken={() => setBroken(true)} />
        {off > 0 && (
          <span className="absolute top-1.5 start-1.5 text-[10px] font-black bg-rose-600 text-white px-1.5 py-0.5 rounded" ><bdi dir="ltr">-{fmtNum(off)}%</bdi></span>
        )}
        {p.videos?.length > 0 && (
          <span className="absolute bottom-1.5 start-1.5 flex items-center gap-0.5 text-[9px] font-bold bg-black/60 text-white px-1.5 py-0.5 rounded-full">
            <Film className="w-3 h-3" /> AI
          </span>
        )}
        <button
          type="button"
          aria-label={t('product.save')}
          onClick={(e) => { e.stopPropagation(); toggleFavorite(p); }}
          className="absolute top-1.5 end-1.5 p-1.5 rounded-full bg-white/85 shadow-sm"
        >
          <Heart className={`w-3.5 h-3.5 ${fav ? 'fill-rose-500 text-rose-500' : 'text-zinc-500'}`} />
        </button>
      </div>
      <div className="p-2 flex flex-col gap-1 flex-1">
        <h3 className="text-[12.5px] text-zinc-800 line-clamp-2 leading-snug min-h-[2.5em]">{nameOf(p)}</h3>
        {(p.trending || p.priceDrop > 0) && (
          <div className="flex flex-wrap gap-1">
            {p.trending && <span className="text-[9.5px] font-bold text-orange-700 border border-orange-300 px-1 rounded">{t('product.trending')}</span>}
            {p.priceDrop > 0 && <span className="text-[9.5px] font-bold text-emerald-700 border border-emerald-300 px-1 rounded">{t('product.priceDrop', { n: fmtNum(p.priceDrop) })}</span>}
          </div>
        )}
        <div className="mt-auto flex items-end justify-between gap-1">
          <div className="min-w-0">
            <span className="block text-[16px] font-black text-rose-600 leading-tight">{fmtPrice(p.price, p.currency)}</span>
            {off > 0 && <span className="block text-[10.5px] text-zinc-400 line-through">{fmtPrice(p.originalPrice, p.currency)}</span>}
          </div>
          <button
            type="button"
            aria-label={t(boxed ? 'box.inBox' : 'box.add')}
            onClick={(e) => {
              e.stopPropagation();
              // بالبيع: لازم يختار لون/مقاس أول (زي علي إكسبريس)، فبنفتحله صفحة المنتج
              if (SHOP && !boxed) { openProduct(p); showToast(t('pd.chooseFirst')); return; }
              toggleBox(p);
            }}
            className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition ${boxed ? 'bg-gradient-to-r from-orange-600 to-rose-600 text-white' : 'border border-orange-300 text-orange-600 bg-orange-50'}`}
          >
            {boxed ? <Check className="w-4 h-4" /> : <Gift className="w-4 h-4" />}
          </button>
        </div>
        {/* زي علي إكسبريس: ★4.8 | 10,000+ نمכרו */}
        <div className="flex items-center gap-1 text-[10.5px] text-zinc-500 whitespace-nowrap overflow-hidden">
          {(p.rating || p.positiveRate) > 0 && (
            <span className="flex items-center gap-0.5 font-bold text-zinc-700">
              <Star className="w-3 h-3 fill-zinc-800 text-zinc-800" />
              {fmtNum(p.rating || Math.min(5, Math.round(p.positiveRate / 2) / 10), 1)}
            </span>
          )}
          {(p.rating || p.positiveRate) > 0 && p.sales > 0 && <span className="text-zinc-300">|</span>}
          {p.sales > 0 && <span className="truncate">{t('product.sold', { n: `${fmtNum(p.sales)}+` })}</span>}
        </div>
      </div>
    </div>
  );
}

// رقم عشوائي ثابت لكل "خلطة" (نفس الـ seed = نفس الترتيب، عشان ما يتنطط وهو بيتمرّر)
function seeded(seed) {
  let a = Math.floor(seed * 2 ** 31) || 1;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// المواصفات زي علي إكسبريس: نفس الاسم بسطر واحد (مثلاً "Use": كاميرا، تلفون…) وبدون قيم فاضية
const JUNK_SPEC = /^(none|no|n\/a|null|other|others|-|\/|0)$/i;
const JUNK_NAME = /high-?concerned chemical|certification|cn$|origin|brand name|model number/i;
function cleanSpecs(raw) {
  const merged = new Map();
  for (const x of Array.isArray(raw) ? raw : []) {
    if (typeof x?.name !== 'string' || typeof x?.value !== 'string') continue;
    const name = x.name.trim().slice(0, 40); const value = x.value.trim().slice(0, 80);
    if (!name || !value || JUNK_SPEC.test(value) || JUNK_NAME.test(name)) continue;
    const key = name.toLowerCase();
    if (!merged.has(key)) merged.set(key, { name, values: [] });
    const m = merged.get(key);
    if (!m.values.some((v) => v.toLowerCase() === value.toLowerCase())) m.values.push(value);
  }
  return [...merged.values()].slice(0, 14).map((m) => ({ name: m.name, value: m.values.slice(0, 5).join(' · ') + (m.values.length > 5 ? ' …' : '') }));
}

// جودة المنتج (زي ترتيب علي إكسبريس): مبيعات + تقييم + صور + خصم
// "بيجذب": منتجات بتلفت النظر (ساعات، سماعات، شنط، مجوهرات، إضاءة، ألعاب…) بتطلع لفوق،
// وأغراض "مملة" (لاصق، كوابل، براغي، قطع غيار، فلاتر) بتنزل لتحت — حتى لو مبيعها عالي
const APPEAL_UP = /\b(watch|earbuds?|headphones?|speaker|projector|drone|camera|smart|lamp|light|led|neon|galaxy|bag|handbag|backpack|wallet|dress|jacket|hoodie|sneakers?|shoes|boots|necklace|bracelet|earrings?|ring|jewelry|perfume|makeup|lipstick|palette|mirror|hair|toy|toys|plush|doll|blocks|lego|rc|puzzle|game|gamepad|console|gift|kawaii|cute|decor|vase|candle|blanket|pajamas?|sunglasses|keyboard|mouse|tablet|massager|humidifier|aroma|instax|printer|frame)\b/i;
const APPEAL_DOWN = /\b(tape|adhesive|glue|sealant|cable|wire|cord|screws?|nuts?|bolts?|washer|replacement|spare|parts?|filter|adapter|connector|terminal|fuse|relay|valve|hose|clamp|gasket|bearing|sandpaper|drill bits?|nozzle|refill|cartridge|tool ?kit|sticker roll|thermal paper|zip ties?|velcro|hook|staples?|soldering|multimeter|insulation|charger|charging|tempered glass|screen protector|protector film|hub|socks?|underwear)\b/i;
const appealOf = (p) => { const n = p.names?.en || ''; return (APPEAL_UP.test(n) ? 0.5 : 0) - (APPEAL_DOWN.test(n) ? 1.6 : 0); };
const qualityOf = (p) => Math.log10((p.sales || 0) + 10) + ((p.rating || (p.positiveRate ? p.positiveRate / 20 : 4.3)) - 4.3) * 1.2 +
  Math.min((p.images || []).length, 5) * 0.06 + (discountOf(p) > 0 ? 0.15 : 0) + appealOf(p);
function bestFirst(list, seed = 0.5, spread = 0.25) {
  const rnd = seeded(seed || 0.5);
  return list.map((p) => [qualityOf(p) * (1 - spread / 2 + rnd() * spread), p]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
}
// اهتمامات الزبون (بحثه، اللي فتحه، المفضلة والسلة) — كله على تلفونه بس
const wordsOf = (t) => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ').split(/\s+/).filter((w) => w.length > 1 && !/^\d+$/.test(w));
// =====================================================================
// "بيحس فيك": ملف ذوق الزبون (على تلفونه بس، ما بيطلع لأي سيرفر)
// كل حركة إلها وزن: فتح منتج 1، قعد عليه أكثر من 8 ثواني 2، بحث 2، مفضلة 3، سلة 4، شراء 6
// والوزن بيخفّ مع الوقت (نص قيمته كل أسبوع) — فالتطبيق بيلحق شو بيفكر فيه الزبون هلأ
// =====================================================================
const PROFILE_KEY = 'mm.profile';
const HALF_LIFE = 7 * 864e5;
const readProfile = () => { const p = store.get(PROFILE_KEY, null); return p && typeof p === 'object' && p.terms ? p : { terms: {}, cats: {}, prices: [] }; };
const decayed = (e, now = Date.now()) => (e?.w || 0) * 0.5 ** ((now - (e?.t || now)) / HALF_LIFE);
const profileListeners = new Set();
// "نوع" المنتج من اسمه الإنجليزي: "Li-Ning Men's Running Shoes RED HARE" ← "running shoes"
const PRODUCT_TYPES = /\b(shoes|sneakers|boots|sandals|slippers|watch|earbuds|earphones|headphones|headset|speaker|projector|drone|camera|lamp|light|lights|strip|bag|handbag|backpack|wallet|dress|skirt|blouse|shirt|t-shirt|hoodie|jacket|coat|sweater|pants|jeans|shorts|leggings|pajamas|necklace|bracelet|earrings|ring|perfume|palette|lipstick|brush|mirror|toy|toys|doll|blocks|puzzle|gamepad|controller|keyboard|mouse|tablet|phone case|case|charger|cable|holder|stand|organizer|bottle|mug|cup|knife|pan|pot|blanket|pillow|curtain|rug|sticker|stickers|mat|tent|chair|table|shelf|frame|printer|massager|humidifier|clock|vase|candle)\b/i;
function typeOfProduct(en) {
  const name = String(en || '');
  if (!name || /[\u0590-\u06FF]/.test(name)) return '';
  const m = name.match(PRODUCT_TYPES);
  if (!m) return name.replace(/[^\w\s-]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && /^[a-z]/.test(w)).slice(0, 2).join(' ').toLowerCase();
  const before = name.slice(0, m.index).replace(/[^\w\s-]/g, ' ').trim().split(/\s+/).pop() || '';
  const lead = /^[a-z]{3,}$/i.test(before) && !/^(for|with|and|men|women|mens|womens|kids|the|new|pcs)$/i.test(before) && before === before.toLowerCase() || /^(smart|running|wireless|mini|led|gaming|sports|winter|leather|baby|car|kitchen|makeup)$/i.test(before) ? `${before.toLowerCase()} ` : '';
  return `${lead}${m[1].toLowerCase()}`;
}
function learn(kind, p, termOverride) {
  const W = { view: 1, dwell: 2, search: 2, fav: 3, cart: 4, buy: 6 }[kind] || 1;
  const prof = readProfile(); const now = Date.now();
  const add = (bag, key, label, w) => {
    if (!key || key.length < 3) return;
    const k = key.toLowerCase().slice(0, 60);
    bag[k] = { w: decayed(bag[k], now) + w, t: now, label: (label || bag[k]?.label || key).slice(0, 40) };
  };
  if (termOverride) add(prof.terms, termOverride, termOverride, W);
  if (p) {
    const key = p.term || typeOfProduct(p.names?.en);
    const L = store.get('mm.lang', 'he');
    // الاسم بلغة الزبون بدون الماركة (حروف لاتينية) — "נעלי ריצה" مش "Li-Ning"
    const localWords = wordsOf(p.names?.[L] || '').filter((w) => L === 'en' || !/[a-z]/.test(w));
    const label = (localWords.length ? localWords : wordsOf(key)).slice(0, 2).join(' ');
    add(prof.terms, key, label, W);
    if (p.category && p.category !== 'accessories') add(prof.cats, p.category, p.category, W);
    if (p.price > 0 && kind !== 'search') prof.prices = [...(prof.prices || []), p.price].slice(-30);
  }
  // بنحتفظ بأقوى 40 اهتمام بس
  prof.terms = Object.fromEntries(Object.entries(prof.terms).sort((a, b) => decayed(b[1], now) - decayed(a[1], now)).slice(0, 40));
  store.set(PROFILE_KEY, prof);
  profileListeners.forEach((f) => f());
}
function useProfile() {
  const [v, setV] = useState(0);
  useEffect(() => { const f = () => setV((x) => x + 1); profileListeners.add(f); return () => profileListeners.delete(f); }, []);
  return useMemo(() => {
    const prof = readProfile(); const now = Date.now();
    const top = Object.entries(prof.terms).map(([k, e]) => ({ term: k, label: e.label, w: decayed(e, now) })).filter((x) => x.w > 0.4).sort((a, b) => b.w - a.w);
    const prices = [...(prof.prices || [])].sort((a, b) => a - b);
    const mid = prices.length >= 3 ? prices[Math.floor(prices.length / 2)] : 0;
    const cats = Object.fromEntries(Object.entries(prof.cats || {}).map(([k, e]) => [k, decayed(e, now)]));
    return { top, mid, cats };
  }, [v]);
}

function useInterests(recentOverride) {
  const { history, favItems, boxItems } = useApp();
  const profile = useProfile();
  return useMemo(() => {
    const recent = recentOverride || (store.get('mm.searches', []) || []).filter((x) => typeof x === 'string').slice(0, 5);
    const seen = new Set();
    return [...profile.top.slice(0, 6).map((x) => x.term), ...recent, ...[...boxItems, ...favItems, ...history].slice(0, 12).map((p) => typeOfProduct(p.names?.en))]
      .map((x) => x.trim()).filter((x) => x.length > 2 && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase())).slice(0, 10);
  }, [recentOverride, history, favItems, boxItems, profile]);
}
const BEST_TERMS = ['best seller', 'hot sale', 'top rated', 'gift ideas'];
const DEAL_TERMS = ['clearance sale', 'flash deal', 'big sale', 'discount gadgets', 'sale women', 'sale men'];
const hasDiscount = (p) => discountOf(p) > 0;
const HOT_TERMS = ['best seller', 'trending gadgets', 'new arrivals', 'home gadgets', 'phone accessories', 'women fashion'];

// قائمة منتجات ما بتخلص: بتبلّش بالمنتجات الموجودة، وبتكمّل بمنتجات مباشرة من علي إكسبريس (حسب كلمات)
// القائمة بس بتزيد (ما بتتنطط)، وكل دفعة بمكانها
function useEndless({ local = [], terms = [], sort = 'orders,desc', exclude = [], keep, resetKey = '', step = PAGE_SIZE }) {
  const { lang, shipTo } = useApp();
  const [count, setCount] = useState(step);
  const [extra, setExtra] = useState([]);
  const [busy, setBusy] = useState(false);
  const [fails, setFails] = useState(0);
  const pages = useRef({});
  const turn = useRef(0);
  const dead = useRef(new Set());
  const termKey = terms.join('|');
  useEffect(() => { setCount(step); setExtra([]); pages.current = {}; turn.current = 0; dead.current = new Set(); setFails(0); }, [resetKey, termKey, lang, shipTo, step]);
  const more = useCallback(async () => {
    if (busy) return;
    const live = terms.filter((x) => !dead.current.has(x));
    const canApi = Boolean(API_URL) && live.length > 0 && fails < 6;
    const apiTurn = canApi && (count >= local.length || turn.current % 2 === 1);
    turn.current += 1;
    if (!apiTurn) { if (count < local.length) setCount((c) => c + step); return; }
    setBusy(true);
    try {
      const term = live[Math.floor(turn.current / 2) % live.length];
      const page = (pages.current[term] || 0) + 1;
      pages.current[term] = page;
      const params = new URLSearchParams({ q: term, page: String(page), lang, cat: 'all', to: shipTo });
      if (sort) params.set('sort', sort);
      const res = await fetch(`${API_URL}/products?${params}`);
      if (!res.ok) throw new Error('api');
      const data = await res.json();
      let clean = shopify(sanitizeList(data.products));
      if (keep) clean = clean.filter(keep);
      if (!data.hasMore || page >= 300) dead.current.add(term);
      const at = Math.min(count, local.length);
      setExtra((prev) => {
        const seen = new Set([...exclude, ...local.map((p) => p.id), ...prev.map((p) => p.id)]);
        return [...prev, ...clean.filter((p) => !seen.has(p.id) && seen.add(p.id)).map((p) => ({ ...p, at }))];
      });
      setFails(0);
    } catch {
      await new Promise((r) => setTimeout(r, Math.min(15000, 1200 * 2 ** fails)));
      setFails((f) => f + 1);
    } finally {
      setBusy(false);
    }
  }, [busy, terms, fails, count, local, step, lang, shipTo, sort, keep, exclude]);
  const items = useMemo(() => {
    const ex = new Set(exclude);
    const a = local.slice(0, count).map((p, i) => [i, p]);
    const b = extra.map((p, j) => [Math.min(p.at, count) - 0.5 + j / 1e6, p]);
    return [...a, ...b].sort((x, y) => x[0] - y[0]).map((x) => x[1]).filter((p) => !ex.has(p.id));
  }, [local, count, extra, exclude]);
  const done = count >= local.length && (!API_URL || terms.every((x) => dead.current.has(x)));
  return { items, more, busy, fails, retry: () => setFails(0), done };
}

// شبكة منتجات بلا نهاية (لكل صفحة فيها منتجات)
function EndlessGrid({ title, ...opts }) {
  const { t } = useApp();
  const { items, more, busy, fails, retry } = useEndless(opts);
  const end = useRef(null);
  useEffect(() => {
    const el = end.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) more(); }, { rootMargin: '700px' });
    io.observe(el);
    return () => io.disconnect();
  }, [more]);
  if (!items.length && !busy && !API_URL) return null;
  return (
    <section className="space-y-2.5" data-endless="grid">
      {title && (
        <h2 className="flex items-center justify-center gap-2 text-[15px] font-black text-zinc-900 px-3">
          <span className="h-px w-8 bg-zinc-300" />{title}<span className="h-px w-8 bg-zinc-300" />
        </h2>
      )}
      <Masonry items={items} />
      <div ref={end} className="h-8" />
      {busy && <p className="text-center text-xs text-zinc-500 flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />{t('home.loadingMore')}</p>}
      {fails >= 6 && <button onClick={retry} className="mx-auto block px-5 py-2 rounded-full bg-zinc-900 text-white text-xs font-black">{t('home.retry')}</button>}
    </section>
  );
}

// شريط منتجات بالعرض: كل ما تسحب لجنب بتيجي منتجات جديدة
function EndlessRow({ render, className = '', ...opts }) {
  const { items, more, busy } = useEndless(opts);
  const row = useRef(null);
  const end = useRef(null);
  useEffect(() => {
    const el = end.current;
    if (!el || !row.current || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) more(); }, { root: row.current, rootMargin: '0px 500px' });
    io.observe(el);
    return () => io.disconnect();
  }, [more]);
  return (
    <div ref={row} className={`flex gap-2 overflow-x-auto no-scrollbar ${className}`} data-endless="row">
      {items.map((p, i) => render(p, i))}
      <div ref={end} className="shrink-0 w-8 flex items-center justify-center">{busy && <Loader2 className="w-5 h-5 animate-spin text-zinc-400" />}</div>
    </div>
  );
}

// "بيلبق معو" بالسلة (زي أمازون): إشي بيكمّل اللي اشتراه — تلفون ← كفر، لابتوب ← شنطة وماوس، فستان ← سلسال…
const COMPLEMENTS = [
  [/\b(phone|iphone|samsung|galaxy|xiaomi|redmi)\b/i, ['phone case', 'screen protector']],
  [/\b(laptop|notebook|macbook)\b/i, ['laptop bag', 'wireless mouse']],
  [/\b(tablet|ipad)\b/i, ['tablet case', 'stylus pen']],
  [/\b(camera|instax)\b/i, ['camera bag', 'memory card']],
  [/\b(watch)\b/i, ['watch band', 'watch box']],
  [/\b(earbuds|earphones|headphones|airpods)\b/i, ['earbuds case', 'headphone stand']],
  [/\b(dress|skirt|blouse)\b/i, ['women necklace', 'women handbag']],
  [/\b(shoes|sneakers|boots)\b/i, ['sports socks', 'shoe cleaner']],
  [/\b(makeup|palette|lipstick|foundation)\b/i, ['makeup brush set', 'makeup bag']],
  [/\b(necklace|bracelet|earrings|ring)\b/i, ['jewelry box', 'earrings women']],
  [/\b(dog|puppy)\b/i, ['dog toys', 'dog leash']],
  [/\b(cat|kitten)\b/i, ['cat toys', 'cat scratcher']],
  [/\b(baby|infant)\b/i, ['baby toys', 'baby bib']],
  [/\b(car)\b/i, ['car phone holder', 'car organizer']],
  [/\b(console|gamepad|controller|ps5|switch)\b/i, ['controller charging stand', 'gaming headset']],
  [/\b(projector)\b/i, ['projector screen', 'projector stand']],
  [/\b(yoga|fitness|gym)\b/i, ['yoga mat', 'sports bottle']],
  [/\b(kitchen|knife|pan|pot)\b/i, ['kitchen organizer', 'kitchen gadgets']]
];
// نفس الإشي بأسماء عبري/عربي (منتجات البحث أساميها بلغة الزبون) — بنفس الترتيب
const COMPLEMENTS_LOCAL = [/טלפון|אייפון|סמסונג|جوال|هاتف|ايفون|آيفون|سامسونج/, /מחשב נייד|لابتوب|حاسوب محمول/, /טאבלט|אייפד|تابلت|ايباد/, /מצלמה|كاميرا/, /שעון|ساعة/, /אוזניות|سماعات/, /שמלה|חצאית|فستان|تنورة/, /נעליים|נעלי|سنيكرز|حذاء|احذية|أحذية|بوط/, /איפור|שפתון|مكياج|احمر شفاه/, /שרשרת|צמיד|עגילים|טבעת|سلسلة|قلادة|اسوارة|حلق|خاتم/, /כלב|كلب/, /חתול|قطة|قط/, /תינוק|رضيع|بيبي/, /רכב|سيارة/, /קונסולה|שלט משחק|بلايستيشن|يد تحكم/, /מקרן|بروجكتر|جهاز عرض/, /יוגה|כושר|يوغا|رياضة/, /מטבח|סכין|מחבת|مطبخ|سكين|مقلاة/];
// 🎁 الباقات الجاهزة (موظف الباقات بيركّبها من منتجات حقيقية): كل القطع بالسلة ← خصم
let bundlesPromise = null;
function useBundles() {
  const [list, setList] = useState([]);
  useEffect(() => {
    bundlesPromise ||= fetch('./data/bundles.json').then((r) => (r.ok ? r.json() : null)).then((d) => (Array.isArray(d?.bundles) ? d.bundles.filter((b) => b && /^[a-z]{2,20}$/.test(b.id) && Array.isArray(b.items)) : [])).catch(() => []);
    let live = true; bundlesPromise.then((l) => live && setList(l));
    return () => { live = false; };
  }, []);
  return list;
}
const cartLines = (boxItems, qtyOf) => boxItems.map((p) => ({ id: String(p.pid || p.id), unit: p.price || 0, cost: p.cost || 0, qty: qtyOf(p), gift: p.gift }));

function BundlesRail({ onOpen }) {
  const { t, products, lang, fmtPrice } = useApp();
  const bundles = useBundles();
  const byId = useMemo(() => new Map(products.map((p) => [String(p.id), p])), [products]);
  const ready = bundles.map((b) => ({ ...b, list: b.items.map((id) => byId.get(String(id))).filter(Boolean) })).filter((b) => b.list.length >= 3);
  if (!ready.length) return null;
  return (
    <section className="mx-3 rounded-2xl bg-white p-3 shadow-[0_1px_3px_rgba(0,0,0,.05)] space-y-2" data-bundles>
      <div className="flex items-center gap-2"><span className="text-lg">🎁</span><h2 className="flex-1 text-base font-black text-zinc-900">{t('bundle.title')}</h2><span className="text-[10px] font-bold text-emerald-700">{t('bundle.save')}</span></div>
      <div className="flex gap-2.5 overflow-x-auto no-scrollbar -mx-1 px-1">
        {ready.map((b) => {
          const sum = b.list.reduce((x, p) => x + p.price, 0);
          return (
            <button key={b.id} onClick={() => onOpen(b)} className="shrink-0 w-44 rounded-xl border border-zinc-100 p-2 text-start bg-gradient-to-br from-amber-50 to-rose-50">
              <span className="grid grid-cols-2 gap-1">{b.list.slice(0, 4).map((p) => <span key={p.id} className="aspect-square rounded-lg overflow-hidden bg-white"><ProductImage product={p} alt="" className="w-full h-full !rounded-none" /></span>)}</span>
              <span className="block mt-1.5 text-[13px] font-black text-zinc-900 line-clamp-1">{b.emoji} {b.names?.[lang] || b.names?.en}</span>
              <span className="block text-[11px] font-bold text-zinc-500">{t('bundle.pieces', { n: b.list.length })} · <span className="line-through">{fmtPrice(sum, 'ILS')}</span></span>
              <span className="block text-sm font-black text-rose-600">{fmtPrice(sum * (1 - (b.pct || 8) / 100), 'ILS')} <span className="text-[10px] text-emerald-700">-{b.pct || 8}%</span></span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function BundleSheet({ bundle, onClose }) {
  const { t, products, lang, fmtPrice, nameOf, openProduct, boxItems } = useApp();
  const byId = useMemo(() => new Map(products.map((p) => [String(p.id), p])), [products]);
  const list = bundle.items.map((id) => byId.get(String(id))).filter(Boolean);
  const inCart = new Set(boxItems.map((p) => String(p.pid || p.id)));
  const have = list.filter((p) => inCart.has(String(p.id))).length;
  const sum = list.reduce((x, p) => x + p.price, 0);
  return (
    <div className="fixed inset-0 z-[80] bg-black/50 flex items-end" onClick={onClose} data-bundle-sheet>
      <div className="w-full max-h-[85vh] overflow-y-auto bg-white rounded-t-3xl p-4 space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2"><span className="text-2xl">{bundle.emoji}</span><h3 className="flex-1 text-lg font-black text-zinc-900">{bundle.names?.[lang] || bundle.names?.en}</h3><button onClick={onClose} aria-label={t('search.clear')} className="p-1 text-zinc-500"><X className="w-5 h-5" /></button></div>
        <p className="text-xs text-zinc-600">{t('bundle.how', { pct: bundle.pct || 8 })}</p>
        <div className="rounded-xl bg-emerald-50 p-2.5 text-xs font-black text-emerald-800">{have >= list.length ? t('bundle.done') : t('bundle.progress', { have, n: list.length })}</div>
        {list.map((p) => (
          <div key={p.id} className="flex items-center gap-2.5">
            <span className="w-14 h-14 rounded-lg overflow-hidden bg-zinc-50 shrink-0"><ProductImage product={p} alt="" className="w-full h-full" /></span>
            <span className="flex-1 min-w-0"><span className="text-xs text-zinc-800 line-clamp-2">{nameOf(p)}</span><span className="block text-sm font-black text-rose-600">{fmtPrice(p.price, p.currency)}</span></span>
            {inCart.has(String(p.id)) ? <span className="px-3 py-1.5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-black flex items-center gap-1"><Check className="w-3.5 h-3.5" />{t('bundle.inCart')}</span>
              : <button onClick={() => { onClose(); openProduct(p); }} className="px-3 py-1.5 rounded-full bg-rose-600 text-white text-xs font-black">{t('bundle.choose')}</button>}
          </div>
        ))}
        <div className="border-t border-zinc-100 pt-2 flex justify-between text-sm"><span className="text-zinc-600">{t('bundle.total')}</span><span><span className="text-zinc-400 line-through me-1.5">{fmtPrice(sum, 'ILS')}</span><span className="font-black text-rose-600">{fmtPrice(sum * (1 - (bundle.pct || 8) / 100), 'ILS')}</span></span></div>
      </div>
    </div>
  );
}

function GoesWith({ items }) {
  const { t, products, nameOf } = useApp();
  const terms = useMemo(() => {
    const out = [];
    for (const p of items) COMPLEMENTS.forEach(([re, ts], k) => { if (re.test(`${p.names?.en || ''} ${p.term || ''}`) || COMPLEMENTS_LOCAL[k]?.test(`${nameOf(p)} ${p.names?.he || ''} ${p.names?.ar || ''}`)) out.push(...ts); });
    return [...new Set(out)].slice(0, 6);
  }, [items]); // eslint-disable-line react-hooks/exhaustive-deps
  const local = useMemo(() => {
    if (!terms.length) return [];
    const words = terms.map((x) => x.toLowerCase());
    return bestFirst(products.filter((p) => { const n = (p.names?.en || '').toLowerCase(); return words.some((w) => w.split(' ').every((k) => n.includes(k))); }), 0.4, 0.3);
  }, [terms, products]);
  if (!terms.length) return null;
  return <EndlessGrid title={t('cart.goesWith')} local={local} terms={terms} exclude={items.map((p) => p.id)} resetKey={terms.join('|')} />;
}

// "منتجات ممكن تعجبك" تحت كل صفحة (بلا نهاية، حسب اهتمامات الزبون)
function MoreToLove({ exclude = [] }) {
  const { t, products } = useApp();
  const interests = useInterests();
  const [seed] = useState(() => Math.random());
  const local = useMemo(() => bestFirst(products, seed, 0.5), [products, seed]);
  const terms = useMemo(() => [...interests.slice(0, 5), ...HOT_TERMS], [interests]);
  return <EndlessGrid title={t('home.moreToLove')} local={local} terms={terms} exclude={exclude} />;
}

// "بنفكر فيك": شريط بأول الصفحة الرئيسية — منتجات حسب شو الزبون عم يفكر فيه هلأ (مع السبب)
function ForYou({ full = false }) {
  const { t, products, openProduct, nameOf, fmtPrice } = useApp();
  const profile = useProfile();
  const top = profile.top.slice(0, 3);
  const terms = useMemo(() => top.map((x) => x.term), [top.map((x) => x.term).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const local = useMemo(() => {
    if (!terms.length) return [];
    const scoreOf = (p) => {
      const n = `${p.names?.en || ''} ${nameOf(p)}`.toLowerCase();
      let sc = 0;
      top.forEach((x, i) => { if (x.term.split(' ').every((w) => n.includes(w)) || (x.label && x.label.split(' ').every((w) => n.includes(w)))) sc += (3 - i) * x.w; });
      sc += (profile.cats[p.category] || 0) * 0.3;
      // ميزانيته: منتجات قريبة من الأسعار اللي بيتفرّج عليها
      if (profile.mid && p.price > 0) sc *= p.price <= profile.mid * 2.2 && p.price >= profile.mid * 0.35 ? 1.25 : 0.8;
      return sc;
    };
    return products.map((p) => [scoreOf(p), p]).filter(([sc]) => sc > 0).sort((a, b) => b[0] - a[0]).slice(0, 60).map((x) => x[1]);
  }, [terms, products, profile]); // eslint-disable-line react-hooks/exhaustive-deps
  if (full) {
    // صفحة كاملة: حسب ذوقه، وإذا لسا ما في ذوق — الأحلى والأكثر رواجاً
    return (
      <>
        <p className="px-3 text-xs font-bold text-violet-700">{terms.length ? t('fy.because', { x: top.map((x) => x.label).join(' · ') }) : t('fy.start')}</p>
        <EndlessGrid title={t('fy.title')} local={terms.length ? local : bestFirst(products.filter((p) => appealOf(p) >= 0), 0.4, 0.5)} terms={terms.length ? terms : HOT_TERMS} resetKey={terms.join('|')} />
      </>
    );
  }
  if (!terms.length) return null;
  return (
    <section className="mx-3 rounded-2xl bg-gradient-to-br from-violet-50 to-rose-50 p-3 shadow-[0_1px_3px_rgba(0,0,0,.05)] space-y-2" data-foryou>
      <div className="flex items-center gap-2">
        <Sparkles className="w-5 h-5 text-violet-600" />
        <h2 className="flex-1 text-base font-black text-zinc-900">{t('fy.title')}</h2>
      </div>
      <p className="text-[11px] font-bold text-violet-700 truncate">{t('fy.because', { x: top.map((x) => x.label).join(' · ') })}</p>
      <EndlessRow className="-mx-1 px-1" local={local} terms={terms} sort="" resetKey={terms.join('|')} render={(p) => (
        <button key={p.id} onClick={() => openProduct(p)} className="shrink-0 w-28 text-start">
          <span className="block aspect-square rounded-xl overflow-hidden bg-white"><ProductImage product={p} alt={nameOf(p)} className="w-full h-full !rounded-none" /></span>
          <span className="block text-[13px] font-black text-rose-600 mt-1">{fmtPrice(p.price, p.currency)}</span>
          <span className="block text-[10px] text-zinc-500 truncate">{nameOf(p)}</span>
        </button>
      )} />
    </section>
  );
}

// عرض المنتجات بعمودين متدرّجين (زي "More to love" بعلي إكسبريس)
function Masonry({ items }) {
  const cols = typeof window !== 'undefined' && window.innerWidth >= 1024 ? 4 : typeof window !== 'undefined' && window.innerWidth >= 640 ? 3 : 2;
  const columns = Array.from({ length: cols }, () => []);
  // كل منتج بيروح للعمود الأقصر (تقدير حسب طول الاسم والشارات)
  const heights = new Array(cols).fill(0);
  for (const p of items) {
    const h = 1 + (p.trending || p.priceDrop > 0 ? 0.08 : 0) + (discountOf(p) > 0 ? 0.06 : 0);
    const i = heights.indexOf(Math.min(...heights));
    columns[i].push(p); heights[i] += h;
  }
  return (
    <div className="flex gap-2 px-3 items-start">
      {columns.map((col, i) => (
        <div key={i} className="flex-1 min-w-0 flex flex-col gap-2">
          {col.map((p) => <ProductCard key={p.id} p={p} />)}
        </div>
      ))}
    </div>
  );
}

// فيديو قصير (ريلز) لمنتج: إذا إله فيديو بيشتغل، وإلا صورته بحركة سينمائية
function ReelCard({ p }) {
  const { fmtPrice, openProduct, nameOf } = useApp();
  const video = p.videos?.[0];
  return (
    <button onClick={() => openProduct(p)} className="relative shrink-0 w-28 aspect-[9/16] rounded-xl overflow-hidden bg-zinc-100 text-start">
      {video ? (
        <video src={`./${video}`} autoPlay muted loop playsInline preload="metadata" className="absolute inset-0 w-full h-full object-cover" />
      ) : (
        <div className="absolute inset-0 bg-white">
          <ProductImage product={p} alt={nameOf(p)} className="w-full h-full !rounded-none animate-kenburns" />
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
      <Play className="absolute top-2 end-2 w-4 h-4 text-white fill-white/80" />
      <div className="absolute bottom-0 inset-x-0 p-2 space-y-0.5">
        <p className="text-[10px] font-bold text-white line-clamp-2 leading-tight">{nameOf(p)}</p>
        <p className="text-xs font-black text-white">{fmtPrice(p.price, p.currency)}</p>
      </div>
    </button>
  );
}

function DealCard({ p, wide = false }) {
  const { fmtNum, fmtPrice, openProduct, nameOf } = useApp();
  return (
    <button onClick={() => openProduct(p)} className={`${wide ? 'w-full' : 'shrink-0 w-[104px]'} text-start`}>
      <div className="relative aspect-square bg-zinc-50 rounded-xl overflow-hidden">
        <ProductImage product={p} alt={nameOf(p)} className="w-full h-full !rounded-none" />
        <span className="absolute top-1 start-1 text-[10px] font-black bg-rose-600 text-white px-1.5 py-0.5 rounded" ><bdi dir="ltr">-{fmtNum(discountOf(p))}%</bdi></span>
      </div>
      <p className="mt-1 text-[14px] font-black text-rose-600 leading-tight">{fmtPrice(p.price, p.currency)}</p>
      <p className="text-[10.5px] text-zinc-400 line-through">{fmtPrice(p.originalPrice, p.currency)}</p>
    </button>
  );
}

// عدّاد تنازلي لنهاية اليوم (عروض الفلاش بتتجدّد كل يوم مع الفريق)
function Countdown() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const end = new Date(now); end.setHours(24, 0, 0, 0);
  const left = Math.max(0, Math.floor((end - now) / 1000));
  const parts = [Math.floor(left / 3600), Math.floor((left % 3600) / 60), left % 60].map((n) => String(n).padStart(2, '0'));
  return (
    <span className="flex items-center gap-0.5" dir="ltr">
      {parts.map((v, i) => (
        <React.Fragment key={i}>
          {i > 0 && <span className="text-rose-600 font-black text-xs">:</span>}
          <span className="bg-rose-600 text-white text-[11px] font-black rounded px-1 py-0.5 tabular-nums">{v}</span>
        </React.Fragment>
      ))}
    </span>
  );
}

function Panel({ title, icon: Icon, color = 'text-zinc-900', extra, children }) {
  return (
    <section className="mx-3 bg-white rounded-2xl p-3 space-y-2.5 shadow-[0_1px_3px_rgba(0,0,0,.05)]">
      {title && (
        <div className="flex items-center justify-between gap-2">
          <h2 className={`text-[15px] font-black flex items-center gap-1.5 ${color}`}>
            {Icon && <Icon className="w-4 h-4" />}<span>{title}</span>
          </h2>
          {extra}
        </div>
      )}
      {children}
    </section>
  );
}

const CATEGORY_LOOK = {
  all: { icon: LayoutGrid, bg: 'bg-orange-100', fg: 'text-orange-700' },
  cameras: { icon: Camera, bg: 'bg-orange-100', fg: 'text-orange-600' },
  printers: { icon: Printer, bg: 'bg-sky-100', fg: 'text-sky-600' },
  frames: { icon: ImageIcon, bg: 'bg-amber-100', fg: 'text-amber-700' },
  girls: { icon: Gem, bg: 'bg-rose-100', fg: 'text-rose-600' },
  accessories: { icon: Film, bg: 'bg-emerald-100', fg: 'text-emerald-700' }
};

// =====================================================================
// هدايا جاهزة: الفريق بيجمع 3 منتجات من أقسام مختلفة لهدية متكاملة
// =====================================================================
const GIFT_SETS = [
  { id: 'photo', cats: ['cameras', 'accessories', 'frames'] },
  { id: 'her', cats: ['girls', 'frames', 'printers'] },
  { id: 'home', cats: ['frames', 'printers', 'accessories'] }
];

function GiftSets() {
  const { t, products, fmtPrice, addManyToBox, nameOf } = useApp();
  const sets = useMemo(() => {
    const bestOf = (cat, used) => products.filter((p) => p.category === cat && !used.has(p.id))
      .sort((a, b) => (b.sales || 0) - (a.sales || 0))[0];
    return GIFT_SETS.map((set) => {
      const used = new Set();
      const items = set.cats.map((c) => { const p = bestOf(c, used); if (p) used.add(p.id); return p; }).filter(Boolean);
      return { ...set, items, total: items.reduce((s, p) => s + (p.price || 0), 0) };
    }).filter((set) => set.items.length >= 2);
  }, [products]);
  if (!sets.length) return null;
  return (
    <Panel title={t('sets.title')} icon={Gift} color="text-orange-700">
      <div className="flex gap-2.5 overflow-x-auto no-scrollbar">
        {sets.map((set) => (
          <div key={set.id} className="shrink-0 w-44 rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50 border border-orange-100 p-2.5 space-y-2">
            <div className="flex justify-center -space-x-4 rtl:space-x-reverse h-16">
              {set.items.map((p, i) => (
                <span key={p.id} className="w-16 h-16 rounded-xl bg-white shadow border border-white overflow-hidden" style={{ transform: `rotate(${(i - 1) * 8}deg)` }}>
                  <ProductImage product={p} alt={nameOf(p)} className="w-full h-full" />
                </span>
              ))}
            </div>
            <p className="text-xs font-black text-zinc-800">{t(`sets.${set.id}`)}</p>
            <p className="text-sm font-black text-rose-600">{fmtPrice(set.total, set.items[0].currency)}</p>
            <button onClick={() => addManyToBox(set.items)} className="w-full py-1.5 rounded-full bg-gradient-to-r from-orange-600 to-rose-600 text-white text-[11px] font-black flex items-center justify-center gap-1">
              <Gift className="w-3.5 h-3.5" />{t('sets.add')}
            </button>
          </div>
        ))}
      </div>
    </Panel>
  );
}

// =====================================================================
// عجلة الحظ اليومية: لفّة وحدة باليوم بتكشف عرض مخفّض
// =====================================================================
const WHEEL_COLORS = ['#C2410C', '#F59E0B', '#E11D48', '#EA580C', '#BE123C', '#FACC15', '#9F1239', '#DB2777'];
const todayKey = () => new Date().toISOString().slice(0, 10);

function LuckyWheel() {
  const { t, products, fmtNum, openProduct } = useApp();
  const pool = useMemo(() => products.filter((p) => discountOf(p) > 0), [products]);
  const [saved, setSaved] = useState(() => store.get('mm.wheel', null));
  const [angle, setAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const won = saved?.day === todayKey() ? pool.find((p) => p.id === saved.id) : null;
  if (pool.length === 0) return null;

  const spin = () => {
    if (spinning || won) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    setSpinning(true);
    setAngle((a) => a + 360 * 5 + Math.floor(Math.random() * 360));
    setTimeout(() => {
      const next = { day: todayKey(), id: pick.id };
      store.set('mm.wheel', next);
      setSaved(next);
      setSpinning(false);
    }, 3200);
  };

  return (
    <Panel title={t('wheel.title')} icon={Sparkles} color="text-orange-600">
      <div className="flex items-center gap-4">
        <div className="relative w-28 h-28 shrink-0">
          <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-md"
            style={{ transform: `rotate(${angle}deg)`, transition: spinning ? 'transform 3s cubic-bezier(.15,.85,.25,1)' : 'none' }}>
            {WHEEL_COLORS.map((c, i) => {
              const a1 = (i / 8) * 2 * Math.PI; const a2 = ((i + 1) / 8) * 2 * Math.PI;
              return <path key={i} d={`M50 50 L${50 + 48 * Math.cos(a1)} ${50 + 48 * Math.sin(a1)} A48 48 0 0 1 ${50 + 48 * Math.cos(a2)} ${50 + 48 * Math.sin(a2)} Z`} fill={c} />;
            })}
            <circle cx="50" cy="50" r="10" fill="#fff" />
          </svg>
          <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-0 h-0 border-x-[7px] border-x-transparent border-t-[12px] border-t-zinc-900" />
        </div>
        <div className="flex-1 space-y-2">
          {won ? (
            <>
              <p className="text-sm font-black text-rose-600">{t('wheel.result', { off: fmtNum(discountOf(won)) })}</p>
              <button onClick={() => openProduct(won)} className="px-4 py-2 rounded-full bg-gradient-to-r from-orange-600 to-rose-600 text-white text-xs font-black">{t('wheel.open')}</button>
              <p className="text-[10.5px] text-zinc-500">{t('wheel.tomorrow')}</p>
            </>
          ) : (
            <>
              <p className="text-xs text-zinc-600">{t('wheel.hint')}</p>
              <button onClick={spin} disabled={spinning} className="px-4 py-2 rounded-full bg-gradient-to-r from-orange-600 to-rose-600 text-white text-xs font-black disabled:opacity-70">
                {spinning ? t('wheel.spinning') : t('wheel.spin')}
              </button>
            </>
          )}
        </div>
      </div>
    </Panel>
  );
}

// =====================================================================
// عجلة الجوايز (للمتجر): خصومات حقيقية موقّعة من السيرفر وبتنخصم عند الدفع
// صادقة: العجلة بتوقف على الجايزة اللي طلعت، والشروط والحظوظ مكتوبة واضحة
// =====================================================================
const couponValid = (c) => Boolean(c && c.token && prizeById(c.prize) && c.exp > Date.now());

function useNow(active) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

const clock = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':');
};

function prizeText(t, fmtPrice, prize) {
  if (!prize) return '';
  return prize.type === 'pct' ? t('prize.pct', { v: prize.value }) : t('prize.amt', { v: fmtPrice(prize.value, PRIZE_RULES.currency, true) });
}
function prizeCondition(t, fmtPrice, prize) {
  return prize?.min > 0 ? t('prize.min', { min: fmtPrice(prize.min, PRIZE_RULES.currency, true) }) : t('prize.noMin');
}

const SEG = 360 / PRIZES.length;

function WheelArt({ angle, spinning }) {
  const pt = (deg, r) => [100 + r * Math.cos(((deg - 90) * Math.PI) / 180), 100 + r * Math.sin(((deg - 90) * Math.PI) / 180)];
  return (
    <div className="relative w-[min(78vw,300px)] aspect-square mx-auto">
      <div className="absolute inset-0 rounded-full bg-gradient-to-br from-amber-300 via-orange-500 to-rose-600 p-2.5 animate-glowRing">
        <svg viewBox="0 0 200 200" className="w-full h-full rounded-full"
          style={{ transform: `rotate(${angle}deg)`, transition: spinning ? 'transform 4.2s cubic-bezier(.12,.8,.18,1)' : 'none' }}>
          {PRIZES.map((p, i) => {
            const [x1, y1] = pt(i * SEG, 96); const [x2, y2] = pt((i + 1) * SEG, 96);
            return <path key={p.id} d={`M100 100 L${x1} ${y1} A96 96 0 0 1 ${x2} ${y2} Z`} fill={i % 2 ? '#FFF7ED' : p.color} />;
          })}
          {PRIZES.map((p, i) => (
            <g key={`l-${p.id}`} transform={`rotate(${i * SEG + SEG / 2} 100 100)`}>
              <text x="100" y="40" textAnchor="middle" direction="ltr" fontSize={p.type === 'amt' ? 19 : 21} fontWeight="900"
                fill={i % 2 ? p.color : '#FFFFFF'} style={{ fontFamily: 'system-ui, sans-serif' }}>
                {p.type === 'pct' ? `${p.value}%` : `₪${p.value}`}
              </text>
              <text x="100" y="56" textAnchor="middle" fontSize="8.5" fontWeight="800" fill={i % 2 ? '#71717A' : '#FFFFFFCC'}>
                OFF
              </text>
            </g>
          ))}
          {Array.from({ length: 18 }, (_, i) => {
            const [x, y] = pt(i * 20, 92);
            return <circle key={`b-${i}`} cx={x} cy={y} r="2.2" fill="#FDE68A" className="animate-bulbs" style={{ animationDelay: `${(i % 2) * 0.45}s` }} />;
          })}
        </svg>
      </div>
      <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[24%] aspect-square rounded-full bg-gradient-to-br from-orange-500 to-rose-600 border-4 border-white shadow-xl flex items-center justify-center">
        <Gift className="w-1/2 h-1/2 text-white" />
      </span>
      <span className="absolute -top-2 left-1/2 -translate-x-1/2 w-0 h-0 border-x-[14px] border-x-transparent border-t-[26px] border-t-white drop-shadow-[0_3px_3px_rgba(0,0,0,.35)]" />
    </div>
  );
}

function Confetti() {
  const bits = useMemo(() => Array.from({ length: 28 }, (_, i) => ({
    left: `${(i * 37) % 100}%`, dx: `${((i * 53) % 120) - 60}px`, delay: `${(i % 7) * 0.08}s`,
    color: ['#F97316', '#E11D48', '#FACC15', '#14B8A6', '#A855F7', '#FFFFFF'][i % 6], w: 6 + (i % 3) * 3
  })), []);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 h-0 overflow-visible" aria-hidden="true">
      {bits.map((b, i) => (
        <span key={i} className="absolute top-0 rounded-sm animate-confetti" style={{ left: b.left, width: b.w, height: b.w * 1.6, background: b.color, animationDelay: b.delay, '--dx': b.dx }} />
      ))}
    </div>
  );
}

function PrizeWheelModal() {
  const { t, fmtPrice, fmtNum, coupon, saveCoupon, setPrizeOpen, go } = useApp();
  const [angle, setAngle] = useState(0);
  const [phase, setPhase] = useState(couponValid(coupon) ? 'won' : 'ready'); // ready | spinning | won | error
  const [terms, setTerms] = useState(false);
  const now = useNow(phase === 'won');
  const prize = couponValid(coupon) ? prizeById(coupon.prize) : null;
  const close = () => setPrizeOpen(false);

  const spin = async () => {
    if (phase === 'spinning') return;
    setPhase('spinning');
    let won;
    try {
      if (SHOP_LIVE) {
        const res = await fetch(`${API_URL}/spin`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        const data = await res.json();
        if (!res.ok || !prizeById(data?.prize) || typeof data?.token !== 'string') throw new Error('spin');
        won = { token: data.token.slice(0, 400), prize: data.prize, exp: Number(data.exp) };
      } else {
        // معاينة بدون سيرفر: نفس الحظوظ، بس الكوبون ما بينفع للدفع الحقيقي
        const p = drawPrize(crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32);
        won = { token: 'preview', prize: p.id, exp: Date.now() + PRIZE_RULES.validHours * 3_600_000 };
      }
    } catch {
      setPhase('error');
      return;
    }
    const idx = PRIZES.findIndex((p) => p.id === won.prize);
    const target = (360 - (idx * SEG + SEG / 2)) % 360;
    const jitter = (Math.random() - 0.5) * SEG * 0.6;
    setAngle((a) => a + 360 * 6 + ((target - (a % 360) + 360) % 360) + jitter);
    setTimeout(() => { saveCoupon(won); setPhase('won'); }, 4300);
  };

  return (
    <div className="fixed inset-0 z-[80] bg-gradient-to-b from-indigo-950/95 via-fuchsia-950/95 to-rose-950/95 flex flex-col items-center justify-center p-5 text-white text-center animate-fadeIn"
      role="dialog" aria-modal="true" aria-label={t('prize.title', { max: fmtPrice(MAX_PRIZE, PRIZE_RULES.currency, true) })}>
      <button onClick={close} aria-label={t('try.close')} className="absolute top-4 end-4 w-10 h-10 rounded-full border-2 border-white/70 flex items-center justify-center">
        <X className="w-5 h-5" />
      </button>

      {phase === 'won' && prize ? (
        <div className="relative w-full max-w-sm space-y-4">
          <Confetti />
          <p className="text-lg font-black text-amber-300">{t('prize.won')}</p>
          <div className="rounded-3xl bg-white text-zinc-900 p-5 shadow-2xl space-y-2 border-4 border-amber-300 animate-popIn">
            <p className="text-4xl font-black text-rose-600">{prizeText(t, fmtPrice, prize)}</p>
            <p className="text-sm font-bold text-zinc-600">{prizeCondition(t, fmtPrice, prize)}</p>
            <p className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 text-rose-700 text-xs font-black">
              <Clock className="w-3.5 h-3.5" />{t('prize.expires', { time: clock(coupon.exp - now) })}
            </p>
          </div>
          <p className="text-xs text-white/80">{t('prize.auto')}</p>
          <button onClick={() => { close(); go('store'); }} className="w-full py-4 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-zinc-950 font-black text-lg shadow-xl">
            {t('prize.use')}
          </button>
        </div>
      ) : (
        <div className="w-full max-w-sm space-y-4">
          <p className="inline-block px-4 py-1 rounded-full border border-amber-300/60 text-amber-200 text-xs font-black">{t('prize.badge')}</p>
          <h2 className="text-[26px] leading-tight font-black">{t('prize.title', { max: fmtPrice(MAX_PRIZE, PRIZE_RULES.currency, true) })}</h2>
          <WheelArt angle={angle} spinning={phase === 'spinning'} />
          {phase === 'error' && <p className="text-xs font-bold text-rose-200">{t('prize.error')}</p>}
          <button onClick={spin} disabled={phase === 'spinning'}
            className="w-full py-4 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-zinc-950 font-black text-xl shadow-xl disabled:opacity-80">
            {phase === 'spinning' ? t('prize.spinning') : t('prize.spin')}
          </button>
          <p className="text-[11px] text-white/75">{t('prize.sub')}</p>
        </div>
      )}

      <button onClick={() => setTerms((v) => !v)} className="mt-4 text-[11px] text-white/80 underline">{t('prize.terms')}</button>
      {terms && (
        <div className="mt-2 w-full max-w-sm rounded-2xl bg-white/10 border border-white/20 p-3 text-start text-[11px] space-y-1.5">
          <p>{t('prize.rules', { h: fmtNum(PRIZE_RULES.validHours), cap: fmtPrice(PRIZE_RULES.pctCap, PRIZE_RULES.currency, true) })}</p>
          <p className="font-black">{t('prize.odds')}</p>
          {PRIZES.map((p) => (
            <p key={p.id} className="flex justify-between gap-2">
              <span>{prizeText(t, fmtPrice, p)} · {prizeCondition(t, fmtPrice, p)}</span><span dir="ltr">{p.weight}%</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

// بطاقة صغيرة بصفحة العروض والحساب: إما "لفّ واربح" أو الكوبون مع العدّاد
function PrizeCard() {
  const { t, fmtPrice, coupon, setPrizeOpen } = useApp();
  const valid = couponValid(coupon);
  const now = useNow(valid);
  const prize = valid ? prizeById(coupon.prize) : null;
  return (
    <button onClick={() => setPrizeOpen(true)} className="w-full rounded-2xl bg-gradient-to-r from-indigo-900 via-fuchsia-800 to-rose-700 p-3 flex items-center gap-3 text-start text-white shadow-lg">
      <span className="w-12 h-12 rounded-full bg-gradient-to-br from-amber-300 to-orange-500 flex items-center justify-center shrink-0 animate-glowRing"><Gift className="w-6 h-6 text-white" /></span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-black">{valid ? prizeText(t, fmtPrice, prize) : t('prize.title', { max: fmtPrice(MAX_PRIZE, PRIZE_RULES.currency, true) })}</span>
        <span className="block text-[11px] text-white/80">{valid ? t('prize.expires', { time: clock(coupon.exp - now) }) : t('prize.sub')}</span>
      </span>
      <span className="px-3 py-1.5 rounded-full bg-amber-400 text-zinc-950 text-xs font-black shrink-0">{valid ? t('prize.view') : t('prize.spin')}</span>
    </button>
  );
}

// سطر هدية أول طلبية بالسلة والدفع
function GiftLine({ subtotal }) {
  const { t, fmtPrice, gift, nameOf, go } = useApp();
  if (!SHOP || !gift?.product) return null;
  const ok = subtotal >= REWARD_RULES.giftMinOrder;
  return ok ? (
    <div className="flex justify-between gap-2 text-sm font-black text-rose-600">
      <span className="flex items-center gap-1.5 min-w-0"><Gift className="w-4 h-4 shrink-0" /><span className="truncate">{t('rw.giftLine', { name: nameOf(gift.product) })}{gift.label ? ` (${gift.label})` : ''}</span></span>
      <span dir="ltr" className="shrink-0">{fmtPrice(REWARD_RULES.giftPrice, PRIZE_RULES.currency)}</span>
    </div>
  ) : (
    <button onClick={() => go('rewards')} className="w-full rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-black text-rose-700 text-start flex items-center gap-2">
      <Gift className="w-4 h-4 shrink-0" />{t('rw.giftMore', { amount: fmtPrice(REWARD_RULES.giftMinOrder - subtotal, PRIZE_RULES.currency) })}
    </button>
  );
}

// سطر الكوبون بالسلة والدفع: الخصم، أو قديش ناقص عشان يستفيد
function CouponLine({ subtotal }) {
  const { t, fmtPrice, pickCoupon, setPrizeOpen, cartProfit } = useApp();
  const coupon = pickCoupon(subtotal);
  if (!SHOP) return null;
  if (!couponValid(coupon)) {
    return (
      <button onClick={() => setPrizeOpen(true)} className="w-full rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-black text-amber-800 flex items-center gap-2">
        <Gift className="w-4 h-4 shrink-0" />{t('prize.title', { max: fmtPrice(MAX_PRIZE, PRIZE_RULES.currency, true) })} ›
      </button>
    );
  }
  const prize = prizeById(coupon.prize);
  const off = discountFor(prize, subtotal, cartProfit);
  if (off > 0) {
    return (
      <div className="flex justify-between text-sm font-black text-emerald-700">
        <span className="flex items-center gap-1.5"><Gift className="w-4 h-4" />{t('prize.applied')} ({prizeText(t, fmtPrice, prize)})</span>
        <span dir="ltr">−{fmtPrice(off, PRIZE_RULES.currency)}</span>
      </div>
    );
  }
  return (
    <p className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-black text-rose-700">
      {t('prize.addMore', { amount: fmtPrice(Math.max(0, prize.min - subtotal), PRIZE_RULES.currency), prize: prizeText(t, fmtPrice, prize) })}
    </p>
  );
}

// =====================================================================
// ذكّرني بمناسبة: ملف تقويم (ics) بيتحفظ على تلفون الزبون، بدون أي سيرفر
// =====================================================================
const icsText = (v) => String(v).replace(/[\u0000-\u001f]/g, ' ').replace(/([,;\\])/g, '\\$1').slice(0, 120);

function OccasionReminder() {
  const { t, showToast } = useApp();
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const ok = name.trim() && /^\d{4}-\d{2}-\d{2}$/.test(date);

  const add = () => {
    if (!ok) return;
    const day = date.replace(/-/g, '');
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const title = icsText(t('remind.event', { name: name.trim().slice(0, 40) }));
    const note = icsText(`${t('remind.note')}: ${location.origin}${location.pathname}`);
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Lumi//Gifts//EN', 'BEGIN:VEVENT',
      `UID:${stamp}-${Math.random().toString(36).slice(2)}@lumi`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day}`, 'RRULE:FREQ=YEARLY', `SUMMARY:${title}`, `DESCRIPTION:${note}`,
      'BEGIN:VALARM', 'TRIGGER:-P7D', 'ACTION:DISPLAY', `DESCRIPTION:${title}`, 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'lumi-reminder.ics';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    showToast(t('remind.done'));
    setName(''); setDate('');
  };

  return (
    <section className="bg-white rounded-2xl p-4 space-y-3 border border-orange-100">
      <h3 className="text-sm font-black text-zinc-900 flex items-center gap-1.5"><Clock className="w-4 h-4 text-orange-700" />{t('remind.title')}</h3>
      <p className="text-[11px] text-zinc-500 leading-relaxed">{t('remind.hint')}</p>
      <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder={t('remind.name')}
        className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-2.5 text-sm text-zinc-900 outline-none focus:border-orange-500" />
      <label className="flex items-center gap-2 text-xs text-zinc-600">
        <span className="shrink-0">{t('remind.date')}</span>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)}
          className="flex-1 bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-2 text-sm text-zinc-900 outline-none focus:border-orange-500" />
      </label>
      <button onClick={add} disabled={!ok} className="w-full py-2.5 rounded-xl bg-gradient-to-r from-orange-600 to-rose-600 text-white font-black text-xs disabled:opacity-40">
        📅 {t('remind.add')}
      </button>
    </section>
  );
}

function StoreTab() {
  const { t, fmtNum, fmtPrice, catalog, products, category, query, lang, canInstall, install, go, openProduct, nameOf, setPrizeOpen, shipTo, loadNextPart, moreParts, history, favItems, boxItems, runSearch } = useApp();
  const [extra, setExtra] = useState([]);      // منتجات إضافية من البحث المباشر
  // آخر عمليات بحث للزبون (على التلفون بس) — عشان الصفحة الرئيسية تجيبله منتجات زي اللي بدوّر عليها
  const [recent, setRecent] = useState(() => (store.get('mm.searches', []) || []).filter((x) => typeof x === 'string').slice(0, 5));
  // كل ما يسحب الشاشة لتحت (أو يفتح التطبيق) بتنخلط المنتجات من جديد
  const [seed, setSeed] = useState(() => Math.random());
  const browseStart = (sd) => Math.floor(sd * 400); // بداية مختلفة بالمنتجات المباشرة كل مرة
  const [page, setPage] = useState(() => browseStart(seed));
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  // لما نتايج البحث تخلص، بنكمّل بمنتجات ممكن تعجبه (زي تيمو) — القائمة ما بتخلص
  const [phase, setPhase] = useState('main'); // main | more
  // فلترة وترتيب نتايج البحث (زي علي إكسبريس)
  const [sortBy, setSortBy] = useState('');
  const [minStars, setMinStars] = useState(0);
  const [priceRange, setPriceRange] = useState({ min: '', max: '' });
  const [fails, setFails] = useState(0);
  const [localCount, setLocalCount] = useState(PAGE_SIZE);
  const emptyRun = useRef(0);
  const searchGen = useRef(0);
  const [bundleOpen, setBundleOpen] = useState(null);
  const inflight = useRef(null);
  const sentinel = useRef(null);
  const q = query.trim();
  useEffect(() => {
    const v = (q || '').trim().slice(0, 60);
    if (v.length < 2) return;
    saveSearch(v);
    setRecent(readHistory().slice(0, 5));
  }, [q]);

  // الصفحة الرئيسية بتمتلي لحالها بمنتجات زي اللي بيفكر فيها الزبون، بدون أقسام أو عناوين
  const interests = useInterests(recent);
  const profile = useProfile();
  const likedCats = useMemo(() => {
    const c = { ...profile.cats };
    for (const p of [...boxItems, ...favItems, ...history].slice(0, 30)) c[p.category] = (c[p.category] || 0) + 1;
    return c;
  }, [history, favItems, boxItems, profile]);
  // نتايج ذكية فورية بالمعنى (من السيرفر، أقل من ثانية) — بتبيّن قبل ما توصل نتايج علي إكسبريس
  const [instant, setInstant] = useState({ q: '', list: [] });
  useEffect(() => {
    if (!q || !API_URL || q.trim().length < 2) return undefined;
    const ctl = new AbortController();
    fetch(`${API_URL}/instant?${new URLSearchParams({ q: q.slice(0, 80), lang })}`, { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : null)).then((d) => { if (Array.isArray(d?.products)) setInstant({ q, list: shopify(sanitizeList(d.products)).slice(0, 12) }); })
      .catch(() => {});
    return () => ctl.abort();
  }, [q, lang]);
  const localMatches = useMemo(() => {
    // سرعة: بالبحث، المنتجات اللي عنا بالتطبيق وفيها كل كلمات البحث بتطلع فوراً (بلحظة)،
    // ونتايج علي إكسبريس بتكمّل وراها لما توصل
    if (q && API_URL) {
      const words = wordsOf(q).filter((w) => w.length > 1);
      if (!words.length) return [];
      // بس الشي نفسه، مش إكسسواره ("מחשב" ← مش "משקפי מחשב")، واللي اسمه بيبلّش بكلمة البحث أول
      const all = products.filter((p) => { const n = `${nameOf(p)} ${p.names?.en || ''}`.toLowerCase(); return words.every((w) => n.includes(w)); });
      const main = all.filter((p) => !isAccessoryFor(nameOf(p), q));
      // إذا تقريباً كله إكسسوارات (زي "רכב": ما في سيارات، في أغراض سيارة) بنعرضهم
      const hits = main.length >= Math.min(3, Math.ceil(all.length / 3)) ? main : all;
      const starts = (p) => wordsOf(nameOf(p))[0] === words[0];
      const text = [...bestFirst(hits.filter(starts), 0.5, 0.1), ...bestFirst(hits.filter((p) => !starts(p)), 0.5, 0.1)];
      const seen = new Set(text.map((p) => String(p.id)));
      const smart = instant.q === q ? instant.list.filter((p) => !seen.has(String(p.id))) : [];
      return [...text.slice(0, 6), ...smart, ...text.slice(6)].slice(0, 16);
    }
    const needle = q.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = needle ? new RegExp(`(^|[^\\p{L}])${needle}(s|es)?(?![\\p{L}])`, 'iu') : null;
    const list = [...products].sort((a, b) => Number(b.season) - Number(a.season)).filter((p) =>
      (category === 'all' || p.category === category) &&
      (!re || re.test(p.names[lang] || '') || re.test(p.names.en || '')));
    if (needle) return list;
    // خلطة جديدة كل مرة، بس الأحلى (الأكثر مبيعاً والأعلى تقييماً) دايماً فوق — زي علي إكسبريس
    const rnd = seeded(seed);
    const totalLikes = Object.values(likedCats).reduce((a, b) => a + b, 0) || 1;
    // الأقسام اللي بيحبها الزبون بتطلع لفوق أكثر
    const score = new Map(list.map((p) => [p.id, (qualityOf(p) + 0.8 * ((likedCats[p.category] || 0) / totalLikes)) * (0.82 + rnd() * 0.36)]));
    list.sort((a, b) => score.get(b.id) - score.get(a.id));
    if (category !== 'all') return list;
    // الصفحة الرئيسية زي علي إكسبريس: الأقسام متداخلة (مش كل قسم لحاله)
    const byCat = new Map();
    for (const p of list) { if (!byCat.has(p.category)) byCat.set(p.category, []); byCat.get(p.category).push(p); }
    const queues = [...byCat.values()].sort(() => rnd() - 0.5);
    const mixed = [];
    while (mixed.length < list.length) for (const qu of queues) if (qu.length) mixed.push(qu.shift());
    // الأغراض "المملة" (كوابل، لاصق، قطع غيار) بتروح لآخر الصفحة — فوق بس الإشي اللي بيجذب
    return [...mixed.filter((p) => appealOf(p) >= 0), ...mixed.filter((p) => appealOf(p) < 0)];
  }, [products, category, q, lang, seed, likedCats, instant]);

  // كل ما تغيّر البحث أو القسم أو اللغة، بنبلّش من الأول
  const tick = useRef(0);
  const interestPage = useRef(0);
  useEffect(() => { searchGen.current += 1; inflight.current?.abort(); setLoading(false); tick.current = 0; interestPage.current = 0; setExtra([]); setPage(q ? 0 : browseStart(seed)); setHasMore(Boolean(API_URL)); setLocalCount(PAGE_SIZE); setPhase('main'); setFails(0); emptyRun.current = 0; }, [q, category, lang, shipTo, sortBy, seed]);

  const loadMore = useCallback(async () => {
    // الصفحة الرئيسية: كل ثالث دفعة منتجات زي اللي بيفكر فيها الزبون (من أول القائمة، مش بس بالآخر)
    const interestTurn = !q && category === 'all' && interests.length > 0 && Boolean(API_URL) && !loading && fails < 6 && tick.current % 3 === 2;
    if (!interestTurn) {
      if (localCount < localMatches.length) { tick.current += 1; setLocalCount((c) => c + PAGE_SIZE); return; }
      // بالتصفح: باقي الواجهة أولاً. بالبحث: لا — بنروح عالسيرفر فوراً (كان يستنّى 5 ملفات تنزل قبل أول نتيجة)
      if (moreParts && !q) { await loadNextPart(); return; }
    }
    if (!API_URL || loading || (!interestTurn && !hasMore) || fails >= 6) return;
    tick.current += 1;
    setLoading(true);
    const gen = searchGen.current;
    try {
      const next = page + 1;
      const params = new URLSearchParams({ page: String(next), lang, cat: phase === 'more' ? 'all' : category, to: shipTo });
      if (q && phase === 'main') params.set('q', q);
      if (interestTurn) {
        const k = interestPage.current++;
        params.set('q', interests[(k + Math.floor(seed * 10)) % interests.length]);
        params.set('page', String(Math.floor(k / interests.length) % 40 + 1));
        params.set('sort', 'orders,desc'); // الأكثر مبيعاً من نفس الاهتمام
      }
      if (q && phase === 'main' && sortBy) params.set('sort', sortBy);
      // ما منستنّى السيرفر للأبد: بعد 25 ثانية بنلغي وبنرجع نحاول (بدل دوّارة عالقة)
      const ctrl = new AbortController();
      inflight.current = ctrl;
      const timer = setTimeout(() => ctrl.abort(), 25000);
      let data;
      try {
        const res = await fetch(`${API_URL}/products?${params}`, { signal: ctrl.signal });
        if (!res.ok) throw new Error('api');
        data = await res.json();
      } finally { clearTimeout(timer); }
      // الزبون غيّر البحث وهاد الطلب لسا ماشي؟ نتيجته قديمة — منرميها (كانت تخرب البحث الجديد وتعلّق الدوّارة)
      if (gen !== searchGen.current) return;
      // كل دفعة بتنحط بمكانها الحالي بالقائمة (بعد آخر منتج ظاهر) — القائمة ما بتتنطط
      if (q && phase === 'main' && !interestTurn && next === 1) logSearch({ t: 's', q, n: (data.products || []).length }, lang);
      const at = localCount;
      const term = typeof data.understood === 'string' && /^[\w\s-]{3,60}$/.test(data.understood) && !interestTurn && phase === 'main' ? data.understood : '';
      const clean = shopify(sanitizeList(data.products)).map((p) => ({ ...p, at, ...(term ? { term } : {}), ...(phase === 'more' && q ? { suggested: true } : {}) }));
      setExtra((prev) => {
        const seen = new Set([...products.map((p) => p.id), ...prev.map((p) => p.id)]);
        return [...prev, ...clean.filter((p) => !seen.has(p.id))];
      });
      setFails(0);
      // صفحات فاضية ورا بعض (ولا منتج جديد)؟ ما منضل نلف: بعد 3 بنروح للمقترحات أو بنوقف
      emptyRun.current = clean.length ? 0 : emptyRun.current + 1;
      if (!interestTurn && emptyRun.current >= 3) {
        emptyRun.current = 0;
        if (phase === 'main') { setPhase('more'); setPage(0); } else setHasMore(false);
      }
      else if (interestTurn) { /* دفعة اهتمامات: صفحة التصفح ما بتتغيّر */ }
      else if (data.hasMore) setPage(Math.max(next, parseInt(data.page, 10) || next));
      else if (phase === 'main') { setPhase('more'); setPage(0); } // البحث خلص؟ بنكمّل بمنتجات مقترحة
      else setHasMore(false);
    } catch {
      if (gen !== searchGen.current) return; // انلغى لأنه في بحث جديد — مش غلط
      // خطأ بالشبكة أو ضغط: بنستنى أكثر كل مرة (1.5، 3، 6... ثواني) وبنرجع نحاول لحالنا
      await new Promise((r) => setTimeout(r, Math.min(20000, 1500 * 2 ** fails)));
      if (gen !== searchGen.current) return;
      setFails((f) => f + 1);
    } finally {
      if (gen === searchGen.current) setLoading(false);
    }
  }, [localCount, localMatches.length, loading, hasMore, page, lang, category, q, products, shipTo, moreParts, loadNextPart, phase, fails, sortBy, interests, seed]);

  // تحميل تلقائي لما توصل لآخر الصفحة (تمرير بلا نهاية)
  useEffect(() => {
    const el = sentinel.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => { if (entries[0].isIntersecting) loadMore(); }, { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore]);

  const starsOf = (p) => p.rating || (p.positiveRate ? Math.round(p.positiveRate / 2) / 10 : 0);
  const pMin = parseFloat(priceRange.min) || 0;
  const pMax = parseFloat(priceRange.max) || Infinity;
  const filtered = (p) => (!minStars || starsOf(p) >= minStars) && p.price >= pMin && p.price <= pMax;
  // دمج بالترتيب: منتجات الواجهة + الدفعات اللي اجت (كل دفعة بمكانها) — بدون ما إشي يتحرك
  const grid = useMemo(() => {
    const local = localMatches.slice(0, localCount).map((p, i) => [i, p]);
    const more = extra.map((p, j) => [(Number.isFinite(p.at) ? Math.min(p.at, localCount) : localCount) - 0.5 + j / 1e6, p]);
    return [...local, ...more].sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  }, [localMatches, localCount, extra]).filter(filtered);
  // تصفية ذكية تحت البحث: أنواع المنتجات اللي طلعت ("מחשב נייד" ← "מחשב נייד גיימינג" · "תיק למחשב"…)
  const refine = useMemo(() => {
    if (!q || grid.length < 6) return [];
    const qn = q.toLowerCase().trim();
    const count = new Map();
    for (const p of grid.slice(0, 60)) {
      const w = wordsOf(nameOf(p)).filter((x) => !SUGGEST_STOP.has(x) && !/[0-9]/.test(x));
      for (const n of [2, 3]) { const v = w.slice(0, n).join(' '); if (w.length >= n && v !== qn && v.length > 3) count.set(v, (count.get(v) || 0) + 1); }
    }
    return [...count.entries()].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).map(([v]) => v).filter((v, i, arr) => !arr.slice(0, i).some((x) => v.startsWith(x))).slice(0, 8);
  }, [q, grid, nameOf]); // eslint-disable-line react-hooks/exhaustive-deps
  // العروض والأكثر مبيعاً والريلز بيتغيروا كمان مع كل سحب (من بين أحسن المنتجات)
  const mix = (list, n, poolSize, salt) => {
    const rnd = seeded((seed + salt) % 1);
    return list.slice(0, poolSize).map((p) => [rnd(), p]).sort((a, b) => a[0] - b[0]).slice(0, n).map((x) => x[1]);
  };
  const nice = useMemo(() => products.filter((p) => appealOf(p) >= 0), [products]); // للأشرطة: بس الإشي اللي بيجذب
  const reels = mix([...nice.filter((p) => p.videos?.length), ...bestFirst(nice.filter((p) => !p.videos?.length), seed, 0.5)], 12, 80, 0.11);
  const flagged = products.filter((p) => p.deal);
  // عروض الفريق أولاً، وبعدها كل المنتجات اللي عليها خصم (الشريط ما بيخلص)
  const flaggedIds = new Set(flagged.map((p) => p.id));
  const dealPool = [...flagged, ...nice.filter((p) => !flaggedIds.has(p.id) && discountOf(p) > 0)].sort((a, b) => discountOf(b) - discountOf(a));
  const dealRail = useMemo(() => bestFirst(dealPool.slice(0, 600), seed, 0.7), [products, seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const deals = mix(dealPool, 12, 120, 0.37);
  const finished = !loading && !moreParts && (!API_URL || !hasMore) && localCount >= localMatches.length;
  const maxOff = dealPool.length ? discountOf(dealPool[0]) : 0;
  // الأكثر مبيعاً بالعالم اليوم: 20 من أكثر 150 مبيعاً، بتتغيّر كل يوم (والفريق بيحدّث المنتجات كل 3 ساعات)
  const dayKey = new Date().toISOString().slice(0, 10);
  const daySeed = [...dayKey].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 100000, 7) / 100000;
  const bestToday = useMemo(() => {
    const rnd = seeded(daySeed);
    return [...nice].filter((p) => p.sales > 0).sort((a, b) => b.sales - a.sales).slice(0, 150)
      .map((p) => [rnd(), p]).sort((a, b) => a[0] - b[0]).slice(0, 20).map((x) => x[1])
      .sort((a, b) => b.sales - a.sales);
  }, [nice, daySeed]);
  // الشريط بيكمّل لحاله: باقي الأكثر مبيعاً، وبعدها مباشرة من علي إكسبريس
  const bestRail = useMemo(() => {
    const ids = new Set(bestToday.map((p) => p.id));
    return [...bestToday, ...nice.filter((p) => !ids.has(p.id) && p.sales > 0).sort((a, b) => b.sales - a.sales)];
  }, [bestToday, nice]);
  const reelRail = useMemo(() => { const ids = new Set(reels.map((p) => p.id)); return [...reels, ...bestFirst(products.filter((p) => !ids.has(p.id)), seed, 0.6)]; }, [reels, products, seed]);
  const top = mix([...nice].sort((a, b) => (b.sales || 0) - (a.sales || 0)), 3, 30, 0.73).sort((a, b) => (b.sales || 0) - (a.sales || 0));

  // اسحب لتحت من أعلى الصفحة = منتجات جديدة (زي تطبيقات التسوق)
  const [pull, setPull] = useState(0);
  const pullStart = useRef(null);
  useEffect(() => {
    const down = (e) => { pullStart.current = window.scrollY <= 0 ? e.touches[0].clientY : null; };
    const move = (e) => {
      if (pullStart.current == null) return;
      const d = e.touches[0].clientY - pullStart.current;
      setPull(d > 0 && window.scrollY <= 0 ? Math.min(110, d * 0.5) : 0);
    };
    const up = () => {
      setPull((d) => {
        if (d >= 70) { setSeed(Math.random()); try { navigator.vibrate?.(15); } catch { /* */ } }
        return 0;
      });
      pullStart.current = null;
    };
    window.addEventListener('touchstart', down, { passive: true });
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', up);
    return () => { window.removeEventListener('touchstart', down); window.removeEventListener('touchmove', move); window.removeEventListener('touchend', up); };
  }, []);

  // تبويبات خاصة بشريط الأقسام: "חשבנו עליך" و"הנמכרים ביותר בעולם" (صاروا صفحات لحالهم بدل الصفحة الرئيسية)
  if (!q && category === 'foryou') return <div className="py-3 space-y-3"><ForYou full /></div>;
  if (!q && category === 'best') {
    return (
      <div className="py-3 space-y-3" data-best>
        <EndlessGrid title={t('home.bestWorld')} local={bestRail} terms={BEST_TERMS} resetKey={dayKey} />
      </div>
    );
  }

  return (
    <div className="py-3 space-y-3">
      {pull > 0 && (
        <div className="flex justify-center -mb-1" style={{ height: pull * 0.6 }}>
          <span className={`self-end w-9 h-9 rounded-full bg-white shadow flex items-center justify-center ${pull >= 70 ? 'text-rose-600' : 'text-zinc-400'}`}>
            <RefreshCw className="w-5 h-5" style={{ transform: `rotate(${pull * 4}deg)` }} />
          </span>
        </div>
      )}
      {!q && category === 'all' && <LiveBanner />}
      {!q && category === 'all' && <BundlesRail onOpen={setBundleOpen} />}
      {bundleOpen && <BundleSheet bundle={bundleOpen} onClose={() => setBundleOpen(null)} />}
      {false && bestToday.length > 0 && (
        <section className="mx-3 rounded-2xl bg-white p-3 shadow-[0_1px_3px_rgba(0,0,0,.05)] space-y-2">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-rose-600" />
            <h2 className="flex-1 text-base font-black text-zinc-900">{t('home.bestWorld')}</h2>
            <span className="text-[10px] font-bold text-zinc-400">{t('home.bestDaily')}</span>
          </div>
          <EndlessRow className="-mx-1 px-1" local={bestRail} terms={BEST_TERMS} resetKey={dayKey} render={(p, i) => (
              <button key={p.id} onClick={() => openProduct(p)} className="shrink-0 w-28 text-start">
                <span className="relative block aspect-square rounded-xl overflow-hidden bg-zinc-50">
                  <ProductImage product={p} alt={nameOf(p)} className="w-full h-full !rounded-none" />
                  <span className={`absolute top-1 start-1 min-w-6 h-6 px-1.5 rounded-full text-[11px] font-black flex items-center justify-center ${i < 3 ? 'bg-amber-400 text-zinc-900' : 'bg-zinc-900/80 text-white'}`}>{i + 1}</span>
                </span>
                <span className="block text-[13px] font-black text-rose-600 mt-1">{fmtPrice(p.price, p.currency)}</span>
                <span className="block text-[10px] font-bold text-zinc-500 truncate">{t('product.sold', { n: `${fmtNum(p.sales)}+` })}</span>
              </button>
          )} />
        </section>
      )}

      {canInstall && !q && (
        <div className="mx-3 rounded-2xl bg-white p-3 flex items-center gap-3 shadow-[0_1px_3px_rgba(0,0,0,.05)]">
          <Smartphone className="w-6 h-6 text-orange-700 shrink-0" />
          <p className="flex-1 text-xs font-bold text-zinc-800">{t('install.title')}</p>
          <button onClick={install} className="px-3 py-1.5 rounded-full bg-gradient-to-r from-orange-600 to-rose-600 text-white text-xs font-black">{t('install.button')}</button>
        </div>
      )}

      {!q && cnyNotice() && (
        <div className="mx-3 rounded-2xl bg-red-50 border border-red-200 p-3 flex items-start gap-2.5 text-[12px] text-red-800">
          <span className="text-lg leading-none">🏮</span><p><b>{t('cny.title')}</b> {t('pol.cny')}</p>
        </div>
      )}

      {!q && deals.length > 0 && (
        <div className="mx-3 rounded-2xl bg-gradient-to-br from-rose-600 via-orange-500 to-amber-400 p-3 text-white shadow-lg space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold text-white/90">{catalog?.season && (catalog.season.id !== 'hanukkah' || shipTo === 'IL') ? t(`season.${catalog.season.id}`) : t('promo.title')}</p>
              <p className="text-2xl font-black leading-tight drop-shadow">{t('promo.upTo', { n: fmtNum(maxOff) })}</p>
            </div>
            <span className="flex items-center gap-1 text-[11px] text-white/90"><Countdown /></span>
          </div>
          <EndlessRow className="gap-1.5 -mx-1 px-1" local={dealRail} terms={DEAL_TERMS} keep={hasDiscount} resetKey={String(seed)} render={(p) => (
            <button key={p.id} onClick={() => openProduct(p)} className="shrink-0 w-[23%] min-w-[76px] bg-white rounded-xl p-1 text-center">
              <span className="block aspect-square rounded-lg overflow-hidden bg-white"><ProductImage product={p} alt={nameOf(p)} className="w-full h-full !rounded-none" /></span>
              <span className="block text-[11px] font-black text-rose-600 mt-0.5 truncate">{fmtPrice(p.price, p.currency)}</span>
              <span className="block text-[9.5px] font-bold text-zinc-500" dir="ltr">-{fmtNum(discountOf(p))}%</span>
            </button>
          )} />
          <button onClick={() => go('deals')} className="w-full py-2 rounded-full bg-white text-rose-600 text-sm font-black">{t('promo.shop')} ›</button>
        </div>
      )}

      {!q && (
        <Panel>
          <div className="grid grid-cols-6 gap-1">
            {[
              { id: 'ai', icon: Sparkles, label: t('ai.short'), bg: 'bg-fuchsia-100', fg: 'text-fuchsia-700', to: 'advisor' },
              { id: 'deals', icon: Flame, label: t('nav.deals'), bg: 'bg-rose-100', fg: 'text-rose-600', to: 'deals' },
              { id: 'wheel', icon: Sparkles, label: SHOP ? t('prize.short') : t('wheel.title'), bg: 'bg-amber-100', fg: 'text-amber-700', to: 'deals', run: SHOP ? () => setPrizeOpen(true) : null },
              { id: 'box', icon: Gift, label: t('box.title'), bg: 'bg-orange-100', fg: 'text-orange-600', to: 'box' },
              { id: 'advisor', icon: Wand2, label: t('nav.advisor'), bg: 'bg-orange-100', fg: 'text-orange-700', to: 'advisor' },
              { id: 'remind', icon: Clock, label: t('remind.title'), bg: 'bg-sky-100', fg: 'text-sky-700', to: 'account' }
            ].map((x) => (
              <button key={x.id} onClick={() => (x.run ? x.run() : go(x.to))} className="flex flex-col items-center gap-1">
                <span className={`w-11 h-11 rounded-2xl flex items-center justify-center ${x.bg}`}><x.icon className={`w-5 h-5 ${x.fg}`} /></span>
                <span className="text-[10px] leading-tight text-center text-zinc-700 line-clamp-2">{x.label}</span>
              </button>
            ))}
          </div>
        </Panel>
      )}

      {!q && deals.length > 0 && (
        <Panel title={t('home.flash')} icon={Zap} color="text-rose-600"
          extra={<button onClick={() => go('deals')} className="text-[11px] font-bold text-rose-600">{t('promo.upTo', { n: fmtNum(maxOff) })} ›</button>}>
          <div className="grid grid-cols-3 gap-2">
            {deals.slice(4, 7).map((p) => <DealCard key={p.id} p={p} wide />)}
          </div>
        </Panel>
      )}



      {!q && reels.length > 0 && (
        <Panel title={t('home.videos')} icon={Film} color="text-orange-700">
          <EndlessRow className="gap-2.5" local={reelRail} terms={HOT_TERMS} resetKey={String(seed)} render={(p) => <ReelCard key={p.id} p={p} />} />
        </Panel>
      )}

      <section className="space-y-2.5">
        <h2 className="flex items-center justify-center gap-2 text-[15px] font-black text-zinc-900 px-3">
          <span className="h-px w-8 bg-zinc-300" />
          {q ? t('search.results', { n: fmtNum(grid.length) }) : (category === 'all' ? t('home.moreToLove') : t(`cat.${category}`))}
          <span className="h-px w-8 bg-zinc-300" />
        </h2>
        {q && refine.length > 0 && (
          <div className="px-3 flex gap-1.5 overflow-x-auto no-scrollbar" data-refine>
            {refine.map((v) => (
              <button key={v} onClick={() => runSearch(v)} className="shrink-0 px-3 py-1.5 rounded-full text-xs font-bold bg-orange-50 text-orange-800 border border-orange-200" dir="auto">{v}</button>
            ))}
          </div>
        )}
        {q && (
          <div className="px-3 space-y-2">
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {[['', 'sort.best'], ['orders,desc', 'sort.orders'], ['min_price,asc', 'sort.cheap'], ['min_price,desc', 'sort.expensive']].map(([v, k]) => (
                <button key={k} onClick={() => setSortBy(v)} className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-black border ${sortBy === v ? 'bg-zinc-900 text-white border-zinc-900' : 'bg-white text-zinc-700 border-zinc-200'}`}>{t(k)}</button>
              ))}
              <button onClick={() => setMinStars(minStars ? 0 : 4)} className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-black border flex items-center gap-1 ${minStars ? 'bg-zinc-900 text-white border-zinc-900' : 'bg-white text-zinc-700 border-zinc-200'}`}>
                <Star className="w-3 h-3 fill-current" />4+
              </button>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="font-bold text-zinc-600 shrink-0">{t('sort.price')}</span>
              <input inputMode="decimal" value={priceRange.min} onChange={(e) => setPriceRange((r) => ({ ...r, min: e.target.value.replace(/[^\d.]/g, '').slice(0, 7) }))} placeholder={t('sort.min')} className="w-20 px-2 py-1.5 rounded-lg border border-zinc-200 bg-white" />
              <span className="text-zinc-400">–</span>
              <input inputMode="decimal" value={priceRange.max} onChange={(e) => setPriceRange((r) => ({ ...r, max: e.target.value.replace(/[^\d.]/g, '').slice(0, 7) }))} placeholder={t('sort.max')} className="w-20 px-2 py-1.5 rounded-lg border border-zinc-200 bg-white" />
              {(priceRange.min || priceRange.max || minStars > 0) && <button onClick={() => { setPriceRange({ min: '', max: '' }); setMinStars(0); }} className="text-rose-600 font-black">{t('sort.clear')}</button>}
            </div>
          </div>
        )}
        {!catalog ? (
          <p className="text-center text-sm text-zinc-500 py-10">{t('common.loading')}</p>
        ) : grid.length === 0 && !loading ? (
          <div className="mx-3 bg-white rounded-2xl p-8 text-center space-y-2">
            <Package className="w-10 h-10 text-zinc-300 mx-auto" />
            <p className="text-sm text-zinc-600">{q ? t('search.none') : t('store.emptyCategory')}</p>
          </div>
        ) : (
          <>
            {[grid.filter((p) => !p.suggested), grid.filter((p) => p.suggested)].map((part, k) => part.length > 0 && (
              <Fragment key={k}>
                {k === 1 && <p className="px-3 pt-2 text-sm font-black text-zinc-700">✨ {t('home.alsoLike')}</p>}
                <Masonry items={part} />
              </Fragment>
            ))}
          </>
        )}
        <div ref={sentinel} className="h-8" />
        {loading && <p className="text-center text-xs text-zinc-500 flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />{t('home.loadingMore')}</p>}
        {fails >= 6 && (
          <button onClick={() => setFails(0)} className="mx-auto block px-5 py-2 rounded-full bg-zinc-900 text-white text-xs font-black">{t('home.retry')}</button>
        )}
        {finished && grid.length > 0 && <p className="text-center text-[11px] text-zinc-400">{t('home.end')}</p>}
      </section>
    </div>
  );
}

// =====================================================================
// صندوق الهدية: الزبون بيجمع كذا منتج وبيشوفهم مع بعض (زي غرفة القياس)
// =====================================================================
const BOX_MAX = 12;
const BOX_SPOTS = [
  { x: 50, y: 46, r: -4, s: 1 }, { x: 24, y: 30, r: -12, s: 0.8 }, { x: 76, y: 30, r: 10, s: 0.8 },
  { x: 22, y: 66, r: 8, s: 0.78 }, { x: 78, y: 66, r: -9, s: 0.78 }, { x: 50, y: 18, r: 4, s: 0.7 },
  { x: 36, y: 82, r: -6, s: 0.68 }, { x: 64, y: 82, r: 6, s: 0.68 }, { x: 10, y: 46, r: -14, s: 0.62 },
  { x: 90, y: 46, r: 14, s: 0.62 }, { x: 30, y: 10, r: -10, s: 0.58 }, { x: 70, y: 10, r: 10, s: 0.58 }
];

function DealsTab() {
  const { t, products } = useApp();
  const list = useMemo(() => bestFirst(products.filter((p) => discountOf(p) > 0), 0.4, 0.3).sort((a, b) => Math.round(discountOf(b) / 10) - Math.round(discountOf(a) / 10)), [products]);
  return (
    <div className="py-3 space-y-3 animate-fadeIn">
      <div className="mx-3 rounded-2xl bg-gradient-to-br from-rose-600 via-orange-500 to-amber-400 p-4 text-white">
        <h2 className="text-xl font-black flex items-center gap-2"><Flame className="w-5 h-5" />{t('deals.title')}</h2>
        <p className="text-xs text-white/90">{t('deals.subtitle')}</p>
      </div>
      {SHOP ? <PrizeCard /> : <LuckyWheel />}
      {/* العروض ما بتخلص: بعد الموجودة بتيجي عروض مباشرة (بس اللي عليها خصم) */}
      <EndlessGrid local={list} terms={DEAL_TERMS} keep={hasDiscount} />
    </div>
  );
}

function CheckoutTab() {
  const { t, lang, fmtNum, fmtPrice, boxItems, qtyOf, nameOf, go, pickCoupon, shipTo, profileName, cartProfit, gift, setGift } = useApp();
  const [form, setForm] = useState(() => ({ ...EMPTY_FORM, country: shipTo, name: profileName, ...(store.get('mm.address', {}) || {}) }));
  const [state, setState] = useState('idle'); // idle | sending | error | invalid
  const [agree, setAgree] = useState(false);
  const [method, setMethod] = useState(() => (store.get('mm.payMethod', 'card') === 'paypal' ? 'paypal' : 'card'));
  useEffect(() => store.set('mm.payMethod', method), [method]);
  const regionName = useMemo(() => {
    try { const dn = new Intl.DisplayNames([LANGS[lang].locale], { type: 'region' }); return (c) => dn.of(c); } catch { return (c) => c; }
  }, [lang]);
  const subtotal = boxItems.reduce((s, p) => s + (p.price || 0) * qtyOf(p), 0);
  const origTotal = boxItems.reduce((s, p) => s + Math.max(p.price || 0, p.originalPrice || 0) * qtyOf(p), 0);
  const bundles = useBundles();
  const bOff = bundleOff(bundles, cartLines(boxItems, qtyOf), PRICING.paypalPct).off;
  const coupon = pickCoupon(subtotal);
  const couponOff = couponValid(coupon) ? discountFor(prizeById(coupon.prize), subtotal - bOff, Number.isFinite(cartProfit) ? cartProfit - bOff : cartProfit) : 0;
  const withGift = Boolean(gift) && subtotal >= REWARD_RULES.giftMinOrder;
  const total = subtotal - bOff - couponOff + (withGift ? REWARD_RULES.giftPrice : 0);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value.slice(0, k === 'notes' ? 300 : 160) }));
  const valid = form.name.trim().length >= 2 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) && /^[+\d][\d\s-]{6,}$/.test(form.phone.trim())
    && SHIP_COUNTRIES.includes(form.country) && form.city.trim().length >= 2 && form.address.trim().length >= 4;

  // فورم البطاقة جوا التطبيق: بنفتح الطلبية عندنا وبنعطي PayPal رقمها (بدون تحويل لصفحة تانية)
  const [inlineOff, setInlineOff] = useState(false);
  const createInlineOrder = async () => {
    if (!valid) { setState('invalid'); throw new Error('invalid'); }
    if (!agree) { setState('agree'); document.getElementById('co-agree')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); throw new Error('agree'); }
    const { notes, ...remember } = form; // eslint-disable-line no-unused-vars
    store.set('mm.address', remember);
    setState('idle');
    const res = await fetch(`${API_URL}/checkout`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lang, method: 'card', inline: true, customer: form, items: boxItems.map((p) => ({ id: p.pid || p.id, ...(p.sku ? { sku: p.sku } : {}), qty: qtyOf(p) })), ...(couponOff > 0 ? { coupon: coupon.token } : {}), ...(withGift ? { gift: { id: gift.id, ...(gift.sku ? { sku: gift.sku } : {}) } } : {}) })
    });
    const data = await res.json();
    if (data?.error) { setState(data.error === 'choose option' ? 'needOption' : data.error === 'unavailable' ? 'unavailable' : String(data.error).startsWith('gift') ? 'giftOff' : 'error'); throw new Error(data.error); }
    store.set('mm.paying', { coupon: couponOff > 0 ? coupon.token : '', gift: withGift });
    const id = new URL(String(data.approveUrl || '')).searchParams.get('token');
    if (!id) { setState('error'); throw new Error('no id'); }
    return id;
  };
  const pay = async (method = 'paypal') => {
    if (!valid) { setState('invalid'); return; }
    if (!agree) { setState('agree'); document.getElementById('co-agree')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    // العنوان بينحفظ على جهاز الزبون بس (بدون الملاحظات) عشان ما يكتبه كل مرة
    const { notes, ...remember } = form;
    store.set('mm.address', remember);
    if (!SHOP_LIVE) { setState('preview'); return; }
    setState('sending');
    try {
      const res = await fetch(`${API_URL}/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lang, method, customer: form, items: boxItems.map((p) => ({ id: p.pid || p.id, ...(p.sku ? { sku: p.sku } : {}), qty: qtyOf(p) })), ...(couponOff > 0 ? { coupon: coupon.token } : {}), ...(withGift ? { gift: { id: gift.id, ...(gift.sku ? { sku: gift.sku } : {}) } } : {}) })
      });
      const data = await res.json();
      // الهدية ما انفعت (انستعملت قبل أو الطلبية صغيرة): منشيلها والزبون بيدفع بدونها
      if (data?.error === 'gift' || data?.error === 'gift used') { if (data.error === 'gift used') store.set('mm.giftUsed', true); setGift(null); setState('giftOff'); return; }
      store.set('mm.paying', { coupon: couponOff > 0 ? coupon.token : '', gift: withGift });
      // منتج بالسلة بدّه اختيار لون/مقاس، أو ما بينشحن لبلد الزبون
      if (data?.error === 'choose option') { setState('needOption'); return; }
      if (data?.error === 'unavailable') { setState('unavailable'); return; }
      const url = new URL(String(data?.approveUrl || ''));
      // ما منحوّل الزبون إلا لـ PayPal الحقيقي
      if (url.protocol !== 'https:' || !/(^|\.)paypal\.com$/.test(url.hostname)) throw new Error('bad url');
      window.location.href = url.href;
    } catch {
      setState('error');
    }
  };

  if (!boxItems.length) {
    return (
      <div className="p-6 text-center space-y-3 animate-fadeIn">
        <ShoppingCart className="w-12 h-12 text-zinc-300 mx-auto" />
        <p className="text-sm font-bold text-zinc-700">{t('shop.empty')}</p>
        <button onClick={() => go('store')} className="px-5 py-2.5 rounded-full bg-gradient-to-r from-orange-600 to-rose-600 text-white font-black text-xs">{t('shop.continue')}</button>
      </div>
    );
  }

  const field = 'w-full bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-2.5 text-sm text-zinc-900 outline-none focus:border-orange-500';
  return (
    <div className="p-3 space-y-3 animate-fadeIn">
      <h2 className="text-xl font-black text-zinc-900 flex items-center gap-2 pt-1"><ShieldCheck className="w-5 h-5 text-emerald-600" />{t('shop.checkout')}</h2>
      {!SHOP_LIVE && <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">{t('shop.preview')}</p>}

      <section className="bg-white rounded-2xl p-3 space-y-2">
        <p className="text-sm font-black text-zinc-900">{t('shop.summary')}</p>
        {boxItems.map((p) => (
          <div key={p.id} className="flex items-center gap-2.5">
            <span className="w-11 h-11 rounded-lg overflow-hidden bg-white shrink-0"><ProductImage product={p} alt="" className="w-full h-full" /></span>
            <p className="flex-1 text-xs text-zinc-700 line-clamp-2">{nameOf(p)}{p.skuLabel && <span className="block text-[11px] font-bold text-zinc-500">{p.skuLabel}</span>}</p>
            <span className="text-xs text-zinc-500" dir="ltr">×{fmtNum(qtyOf(p))}</span>
            <span className="text-sm font-black text-zinc-900">{fmtPrice((p.price || 0) * qtyOf(p), p.currency)}</span>
          </div>
        ))}
        <div className="border-t border-zinc-100 pt-2 space-y-1 text-sm">
          <div className="flex justify-between text-zinc-600"><span>{t('shop.shipping')}</span><span className="font-bold text-emerald-700">{t('shop.free')}</span></div>
          {bOff > 0 && <div className="flex justify-between text-emerald-700 font-bold" data-bundle-line><span>🎁 {t('bundle.line')}</span><span dir="ltr">-{fmtPrice(bOff, PRICING.currency)}</span></div>}
          <CouponLine subtotal={subtotal} />
          <GiftLine subtotal={subtotal} />
          <div className="flex justify-between font-black text-zinc-900"><span>{t('shop.total')}</span><span className="text-rose-600 text-lg">{fmtPrice(total, PRICING.currency)}</span></div>
        </div>
      </section>

      <section className="bg-white rounded-2xl p-3 space-y-2">
        <p className="text-sm font-black text-zinc-900">{t('shop.details')}</p>
        <input className={field} value={form.name} onChange={set('name')} placeholder={t('shop.name')} autoComplete="name" />
        <input className={field} value={form.email} onChange={set('email')} placeholder={t('shop.email')} type="email" autoComplete="email" dir="ltr" />
        <input className={field} value={form.phone} onChange={set('phone')} placeholder={t('shop.phone')} type="tel" autoComplete="tel" dir="ltr" />
        <select className={field} value={form.country} onChange={set('country')} aria-label={t('shop.country')}>
          {SHIP_COUNTRIES.map((c) => <option key={c} value={c}>{regionName(c)}</option>)}
        </select>
        <div className="grid grid-cols-2 gap-2">
          <input className={field} value={form.city} onChange={set('city')} placeholder={t('shop.city')} autoComplete="address-level2" />
          <input className={field} value={form.zip} onChange={set('zip')} placeholder={t('shop.zip')} autoComplete="postal-code" dir="ltr" />
        </div>
        <input className={field} value={form.address} onChange={set('address')} placeholder={t('shop.address')} autoComplete="street-address" />
        <p className="text-[11px] text-zinc-500">{t('shop.latinHint')}</p>
        <textarea className={field} rows={2} value={form.notes} onChange={set('notes')} placeholder={t('shop.notes')} />
        <p className="text-[11px] text-zinc-500 flex items-start gap-1.5"><Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />{t('shop.privacy')} <a href="./privacy.html" className="underline">{t('footer.privacy')}</a></p>
      </section>

      {/* قبل الدفع: مدة التوصيل، الجمارك، والموافقة على الشروط (حسب القانون) */}
      <section className="rounded-2xl bg-amber-50 border border-amber-200 p-3 space-y-2 text-[12px] text-amber-900">
        <p className="flex gap-2"><Truck className="w-4 h-4 shrink-0 mt-0.5" /><span>{t('pol.delivery')}</span></p>
        <p className="flex gap-2"><Globe className="w-4 h-4 shrink-0 mt-0.5" /><span>{t('pol.customs')} <a href="./shipping.html" className="underline font-bold">{t('pol.shippingLink')}</a></span></p>
        {cnyNotice() && <p className="flex gap-2 font-bold"><Clock className="w-4 h-4 shrink-0 mt-0.5" /><span>{t('pol.cny')}</span></p>}
        <label id="co-agree" className={`flex gap-2 items-start rounded-xl p-2 ${state === 'agree' ? 'bg-rose-100 ring-2 ring-rose-400' : 'bg-white/70'}`}>
          <input type="checkbox" checked={agree} onChange={(e) => { setAgree(e.target.checked); if (state === 'agree') setState('idle'); }} className="mt-0.5 w-4 h-4 accent-orange-600" />
          <span>{t('pol.agree')} <a href="./terms.html" className="underline font-bold">{t('pol.terms')}</a> · <a href="./returns.html" className="underline font-bold">{t('pol.returns')}</a></span>
        </label>
        {state === 'agree' && <p className="text-rose-600 font-bold">{t('pol.mustAgree')}</p>}
      </section>

      {state === 'invalid' && <p className="text-xs font-bold text-rose-600 text-center">{t('shop.invalid')}</p>}
      {state === 'error' && <p className="text-xs font-bold text-rose-600 text-center">{t('shop.error')}</p>}
      {state === 'needOption' && <p className="text-xs font-bold text-rose-600 text-center">{t('shop.needOption')}</p>}
      {state === 'unavailable' && <p className="text-xs font-bold text-rose-600 text-center">{t('pd.noShipping')}</p>}
      {state === 'giftOff' && <p className="text-xs font-bold text-rose-600 text-center">{t('rw.giftOff')}</p>}
      {state === 'preview' && <p className="text-xs font-bold text-amber-700 text-center">{t('shop.preview')}</p>}
      {/* طرق الدفع (زي تيمو): بتختار وحدة، وزر واحد تحت بيكمّل بطريقتها */}
      {/* طرق الدفع — نفس شكل تيمو: دائرة اختيار، أيقونة، اسم، وشعارات الكروت */}
      <section className="bg-white rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,.06)]" data-paymethods>
        <h3 className="px-4 pt-4 text-xl font-black text-zinc-900">{t('pay.methods')}</h3>
        <p className="px-4 pt-1 pb-2 text-sm text-zinc-500 flex items-center gap-1.5"><Info className="w-4 h-4" />{t('pay.choose')}</p>
        {/* כרטיס אשראי */}
        <div className="px-4 py-4 border-t border-zinc-100">
          <label data-pay="card" className="flex items-center gap-3 cursor-pointer">
            <input type="radio" name="paymethod" checked={method === 'card'} onChange={() => setMethod('card')} className="w-7 h-7 accent-zinc-900 shrink-0" />
            <span className="w-14 h-9 rounded-md border border-zinc-300 bg-white flex flex-col justify-between p-1 shrink-0"><span className="h-1.5 bg-zinc-900 rounded-sm" /><span className="self-end w-3 h-1 bg-zinc-900 rounded-sm" /></span>
            <span className="text-lg font-black text-zinc-900">{t('pay.card')}</span>
          </label>
          <div className="mt-3 ps-10 space-y-2.5">
            <CardBrands />
            <p className="text-sm font-bold text-emerald-700 flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 shrink-0 fill-emerald-600 text-white" />{t('pay.protect')}</p>
            {method === 'card' && (SHOP_LIVE && PP_CLIENT && !inlineOff
              ? <div id="co-card"><InlineCard createOrder={createInlineOrder} onFallback={() => setInlineOff(true)} /><p className="mt-1.5 text-[11px] text-zinc-500">{t('pay.cardHint')}</p></div>
              : <p className="text-[11px] text-zinc-500">{t('pay.cardNote')}</p>)}
          </div>
        </div>
        {/* PayPal */}
        <label data-pay="paypal" className="flex items-center gap-3 px-4 py-4 border-t border-zinc-100 cursor-pointer">
          <input type="radio" name="paymethod" checked={method === 'paypal'} onChange={() => setMethod('paypal')} className="w-7 h-7 accent-zinc-900 shrink-0" />
          <span className="w-14 h-9 rounded-md bg-[#5EC2F2] flex items-center justify-center text-[12px] font-black italic text-[#0B2A6F] shrink-0" dir="ltr">PayPal</span>
          <span className="text-lg font-black text-zinc-900">PayPal</span>
        </label>
      </section>
      {/* الشريط اللي تحت (زي تيمو): المجموع، السعر قبل الخصم، وزر "שליחת הזמנה" */}
      <div className="sticky bottom-16 z-30 -mx-4 px-4 py-3 bg-white border-t border-zinc-200 shadow-[0_-4px_12px_rgba(0,0,0,.06)] flex items-center gap-3" data-paybar>
        <button onClick={() => (method === 'card' && SHOP_LIVE && PP_CLIENT && !inlineOff ? document.getElementById('co-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' }) : pay(method))} disabled={state === 'sending'} data-pay-submit
          className="flex-1 py-3.5 rounded-full bg-orange-500 text-white font-black text-lg shadow disabled:opacity-70">
          {state === 'sending' ? t('shop.paying') : t('pay.send', { n: boxItems.reduce((x, p) => x + qtyOf(p), 0) })}
        </button>
        <div className="text-end shrink-0">
          <p className="text-xl font-black text-zinc-900" dir="ltr">{fmtPrice(total, boxItems[0]?.currency || 'ILS')}{origTotal > total + 0.5 && <span className="ms-1.5 text-xs font-bold text-zinc-400 line-through">{fmtPrice(origTotal, boxItems[0]?.currency || 'ILS')}</span>}</p>
          {origTotal > total + 0.5 && <p className="text-sm font-bold text-orange-600">-{Math.round((1 - total / origTotal) * 100)}% {t('pay.limited')}</p>}
        </div>
      </div>
      <p className="text-[11px] text-zinc-500 text-center">{t('shop.track')}</p>
    </div>
  );
}

// فورم البطاقة جوا التطبيق (زي تيمو): PayPal بيرسم خانات البطاقة جوا صفحتنا (iframe آمن)،
// فالزبون ما بيطلع من لومي. إذا PayPal ما سمح بهالخيار لهالزبون/البلد، بنرجع للطريقة العادية (تحويل)
const PP_CLIENT = import.meta.env.VITE_PAYPAL_CLIENT_ID || '';
let ppSdk = null;
function loadPayPal() {
  if (!PP_CLIENT) return Promise.reject(new Error('no client'));
  if (!ppSdk) {
    ppSdk = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = `https://www.paypal.com/sdk/js?${new URLSearchParams({ 'client-id': PP_CLIENT, currency: 'ILS', intent: 'capture', components: 'buttons', 'enable-funding': 'card', 'disable-funding': 'paylater,venmo', locale: 'en_US' })}`;
      s.async = true;
      s.onload = () => (window.paypal ? resolve(window.paypal) : reject(new Error('sdk')));
      s.onerror = () => { ppSdk = null; reject(new Error('sdk')); };
      document.head.appendChild(s);
    });
  }
  return ppSdk;
}
function InlineCard({ createOrder, onFallback }) {
  const ref = useRef(null);
  const [state, setState] = useState('loading');
  const create = useRef(createOrder);
  create.current = createOrder;
  useEffect(() => {
    let alive = true; let btn;
    loadPayPal().then((paypal) => {
      if (!alive || !ref.current) return;
      btn = paypal.Buttons({
        fundingSource: paypal.FUNDING.CARD,
        style: { layout: 'vertical', color: 'black', shape: 'rect', label: 'pay', height: 48 },
        createOrder: () => create.current(),
        onApprove: (data) => { location.href = `${location.pathname}?paid=1&token=${encodeURIComponent(String(data.orderID).slice(0, 40))}`; },
        onError: () => setState('error'),
        onCancel: () => {}
      });
      if (!btn.isEligible()) { setState('off'); onFallback?.(); return; }
      btn.render(ref.current).then(() => alive && setState('ready')).catch(() => { setState('off'); onFallback?.(); });
    }).catch(() => { if (alive) { setState('off'); onFallback?.(); } });
    return () => { alive = false; try { btn?.close?.(); } catch { /* تجاهل */ } };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div data-inline-card>
      {state === 'loading' && <div className="h-12 rounded-xl bg-zinc-100 animate-pulse" />}
      <div ref={ref} className={state === 'ready' || state === 'error' ? '' : 'hidden'} />
    </div>
  );
}

// شعارات الكروت المقبولة (رسومات بسيطة بألوان الكروت)
function CardBrands() {
  const box = 'h-9 w-14 rounded-md border border-zinc-200 bg-white flex items-center justify-center font-black';
  return (
    <span className="flex flex-wrap gap-2">
      <span className={`${box} text-[#1A1F71] italic text-[15px]`}>VISA</span>
      <span className={box}><svg width="34" height="22" viewBox="0 0 34 22"><circle cx="12" cy="11" r="9" fill="#EB001B" /><circle cx="22" cy="11" r="9" fill="#F79E1B" fillOpacity="0.9" /></svg></span>
      <span className="h-9 w-14 rounded-md bg-[#2E77BC] text-white flex flex-col items-center justify-center text-[8px] font-black leading-tight"><span>AMERICAN</span><span>EXPRESS</span></span>
      <span dir="ltr" className={`${box} text-[9px] text-zinc-900`}>DISC<span className="inline-block w-2 h-2 rounded-full bg-[#E55C20] mx-px" />VER</span>
      <span className={`${box} flex-col text-[8px] text-[#0B4EA2] leading-tight`}><span className="w-3.5 h-3.5 rounded-full border-2 border-[#0B4EA2]" />Diners Club</span>
      <span dir="ltr" className="h-9 w-14 rounded-md border border-zinc-200 bg-white flex items-center justify-center gap-px text-[12px] font-black text-white"><span className="px-0.5 rounded-sm bg-[#0B4EA2]">J</span><span className="px-0.5 rounded-sm bg-[#C8102E]">C</span><span className="px-0.5 rounded-sm bg-[#00843D]">B</span></span>
    </span>
  );
}

// =====================================================================
// مكافآت (زي تيمو): تسجيل يومي، ادعِ صاحبك، هدية أول طلبية، عروض الساعة،
// كل إشي تحت 20₪، وفيديوهات "اكتشف". كل خصم موقّع من السيرفر ومحمي الربح
// =====================================================================
const STREAK = REWARD_RULES.streakDays;
const dayStr = (offset = 0) => new Date(Date.now() - offset * 864e5).toISOString().slice(0, 10);
function streakOf(stamps) {
  const days = new Set((stamps || []).map((x) => x?.d));
  const end = days.has(dayStr(0)) ? 0 : 1;
  let n = 0;
  while (n < STREAK && days.has(dayStr(end + n))) n += 1;
  return { n, today: days.has(dayStr(0)) };
}
function deviceIdOf() {
  let id = store.get('mm.devId', '');
  if (!/^[\w-]{16,40}$/.test(String(id))) {
    const b = crypto.getRandomValues(new Uint8Array(16));
    id = btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    store.set('mm.devId', id);
  }
  return id;
}
const postApi = async (path, body) => {
  const r = await fetch(`${API_URL}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d?.error || 'api'), { info: d });
  return d;
};
const hourSeed = () => Math.floor(Date.now() / 3_600_000);
const underOk = (p) => p.price > 0 && p.price <= REWARD_RULES.under;
const giftOk = (p) => SHOP && Number(p.cost) > 0 && Number(p.cost) <= REWARD_RULES.giftMaxCost * 0.85;
const UNDER_TERMS = ['cheap gadgets', 'phone accessories cheap', 'cute stickers', 'hair accessories', 'kitchen gadgets small', 'earrings set', 'keychain', 'socks women'];

function RewardCard({ icon: Icon, title, sub, tone = 'from-orange-600 to-rose-600', children, id }) {
  return (
    <section id={id} className="mx-3 rounded-2xl bg-white border border-zinc-100 shadow-sm overflow-hidden">
      <div className={`bg-gradient-to-r ${tone} px-4 py-3 text-white flex items-center gap-2.5`}>
        <Icon className="w-5 h-5 shrink-0" />
        <div className="min-w-0"><h2 className="text-[15px] font-black leading-tight">{title}</h2>{sub && <p className="text-[11px] text-white/85">{sub}</p>}</div>
      </div>
      <div className="p-3 space-y-3">{children}</div>
    </section>
  );
}

function CheckinCard() {
  const { t, fmtPrice, addCoupons, showToast } = useApp();
  const [stamps, setStamps] = useState(() => (store.get('mm.stamps', []) || []).filter((x) => x && typeof x.d === 'string').slice(-14));
  const [busy, setBusy] = useState(false);
  const { n, today } = streakOf(stamps);
  const save = (list) => { const l = list.slice(-14); store.set('mm.stamps', l); setStamps(l); };
  const checkin = async () => {
    if (busy || today) return;
    setBusy(true);
    try {
      const stamp = SHOP_LIVE ? await postApi('/checkin') : { d: dayStr(0), n: 'demo', s: 'demo' };
      save([...stamps.filter((x) => x.d !== stamp.d), stamp]);
      showToast(t('rw.checked'));
    } catch { showToast(t('rw.error')); } finally { setBusy(false); }
  };
  const claim = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const c = await postApi('/checkin/claim', { stamps });
      addCoupons([c]);
      save([]);
      showToast(t('rw.claimed', { amount: fmtPrice(prizeById('w7').value, PRIZE_RULES.currency, true) }));
    } catch { showToast(t('rw.error')); } finally { setBusy(false); }
  };
  const prize = prizeById('w7');
  return (
    <RewardCard id="rw-checkin" icon={CalendarCheck} title={t('rw.checkinTitle')} sub={t('rw.checkinSub', { days: STREAK, amount: fmtPrice(prize.value, PRIZE_RULES.currency, true), min: fmtPrice(prize.min, PRIZE_RULES.currency, true) })} tone="from-emerald-600 to-teal-600">
      <div className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: STREAK }, (_, i) => {
          const done = i < n;
          const last = i === STREAK - 1;
          return (
            <div key={i} className={`aspect-square rounded-xl flex flex-col items-center justify-center text-[10px] font-black border ${done ? 'bg-emerald-500 border-emerald-500 text-white' : last ? 'bg-amber-50 border-amber-300 text-amber-700' : 'bg-zinc-50 border-zinc-200 text-zinc-400'}`}>
              {done ? <Check className="w-4 h-4" /> : last ? <Gift className="w-4 h-4" /> : <span>{i + 1}</span>}
            </div>
          );
        })}
      </div>
      {n >= STREAK ? (
        <button onClick={claim} disabled={busy} className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-white font-black text-sm">{t('rw.claim', { amount: fmtPrice(prize.value, PRIZE_RULES.currency, true) })}</button>
      ) : (
        <button onClick={checkin} disabled={busy || today} className={`w-full py-2.5 rounded-xl font-black text-sm ${today ? 'bg-zinc-100 text-zinc-500' : 'bg-emerald-600 text-white'}`}>
          {busy ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : today ? t('rw.comeBack', { left: STREAK - n }) : t('rw.checkin')}
        </button>
      )}
    </RewardCard>
  );
}

function InviteCard() {
  const { t, fmtPrice, addCoupons, showToast } = useApp();
  const [me, setMe] = useState(() => store.get('mm.refMe', null));
  const [busy, setBusy] = useState(false);
  const prize = prizeById('ref');
  const load = useCallback(async (claim = false) => {
    if (!SHOP_LIVE) return;
    setBusy(true);
    try {
      const d = await postApi('/ref/me', { id: deviceIdOf(), claim });
      if (Array.isArray(d.coupons) && d.coupons.length) { addCoupons(d.coupons); showToast(t('rw.claimed', { amount: fmtPrice(prize.value * d.coupons.length, PRIZE_RULES.currency, true) })); }
      const m = { code: String(d.code || '').slice(0, 20), earned: Number(d.earned) || 0, ready: Number(d.ready) || 0 };
      store.set('mm.refMe', m); setMe(m);
    } catch { /* بيرجع يحاول */ } finally { setBusy(false); }
  }, [addCoupons, showToast, t, fmtPrice, prize.value]);
  useEffect(() => { load(false); }, []);
  const link = me?.code ? `${location.origin}${location.pathname}?ref=${me.code}` : '';
  const share = async () => {
    if (!link) { load(false); return; }
    const text = t('rw.shareText', { amount: fmtPrice(prize.value, PRIZE_RULES.currency, true) });
    try {
      if (navigator.share) await navigator.share({ title: t('app.name'), text, url: link });
      else { await navigator.clipboard.writeText(`${text} ${link}`); showToast(t('rw.copied')); }
    } catch { /* الزبون سكّر */ }
  };
  return (
    <RewardCard id="rw-invite" icon={UserPlus} title={t('rw.inviteTitle')} sub={t('rw.inviteSub', { amount: fmtPrice(prize.value, PRIZE_RULES.currency, true), min: fmtPrice(prize.min, PRIZE_RULES.currency, true) })} tone="from-blue-600 to-indigo-600">
      <div className="flex items-center gap-2">
        <div className="flex-1 rounded-xl bg-zinc-50 border border-dashed border-zinc-300 px-3 py-2 text-center font-black tracking-wider text-zinc-800 text-sm" dir="ltr">{me?.code || '••••••'}</div>
        <button onClick={share} className="px-4 py-2.5 rounded-xl bg-blue-600 text-white font-black text-sm flex items-center gap-1.5">{navigator.share ? <Share2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}{t('rw.share')}</button>
      </div>
      <div className="flex items-center justify-between text-xs font-bold text-zinc-600">
        <span>{t('rw.friends', { n: me?.earned || 0 })}</span>
        {me?.ready > 0 && <button onClick={() => load(true)} disabled={busy} className="px-3 py-1.5 rounded-full bg-amber-500 text-white font-black">{t('rw.claim', { amount: fmtPrice(prize.value * me.ready, PRIZE_RULES.currency, true) })}</button>}
      </div>
    </RewardCard>
  );
}

function FirstGiftCard() {
  const { t, fmtPrice, products, myOrders, gift, setGift, nameOf, showToast, lang, shipTo } = useApp();
  const [opts, setOpts] = useState(null); // اختيار لون/مقاس للهدية
  const list = useMemo(() => bestFirst(products.filter(giftOk), hourSeed() % 97, 0.6).slice(0, 12), [products]);
  if (!SHOP || myOrders.length || store.get('mm.giftUsed', false) || !list.length) return null;
  const pick = async (p) => {
    if (!SHOP_LIVE) { setGift({ id: p.id, product: p }); showToast(t('rw.giftPicked')); return; }
    try {
      const r = await fetch(`${API_URL}/quote?${new URLSearchParams({ id: p.pid || p.id, lang, to: shipTo })}`);
      const d = r.ok ? await r.json() : {};
      const skus = (Array.isArray(d.skus) ? d.skus : []).filter((k) => k && k.stock > 0 && Array.isArray(k.props) && (!k.cost || k.cost <= REWARD_RULES.giftMaxCost));
      if (d.noShipping || (Array.isArray(d.skus) && d.skus.length && !skus.length)) { showToast(t('pd.noShipping')); return; }
      if (skus.length > 1) { setOpts({ p, skus: skus.slice(0, 24) }); return; }
      setGift({ id: p.pid || p.id, sku: skus[0] ? String(skus[0].id) : '', label: skus[0] ? skus[0].props.map((x) => x.value).join(' / ') : '', product: p });
      showToast(t('rw.giftPicked'));
    } catch { showToast(t('rw.error')); }
  };
  return (
    <RewardCard id="rw-gift" icon={Gift} title={t('rw.giftTitle', { price: fmtPrice(REWARD_RULES.giftPrice, PRIZE_RULES.currency) })} sub={t('rw.giftSub', { min: fmtPrice(REWARD_RULES.giftMinOrder, PRIZE_RULES.currency, true) })} tone="from-rose-600 to-pink-600">
      {gift && <p className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-black text-emerald-700 flex items-center gap-2"><Check className="w-4 h-4 shrink-0" />{t('rw.giftChosen', { name: nameOf(gift.product) })}</p>}
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1">
        {list.map((p) => (
          <button key={p.id} onClick={() => pick(p)} className={`shrink-0 w-[104px] text-start rounded-xl p-1 ${gift?.product?.id === p.id ? 'ring-2 ring-rose-500' : ''}`}>
            <div className="relative aspect-square bg-zinc-50 rounded-lg overflow-hidden">
              <ProductImage product={p} alt={nameOf(p)} className="w-full h-full !rounded-none" />
            </div>
            <p className="mt-1 text-[14px] font-black text-rose-600 leading-tight">{fmtPrice(REWARD_RULES.giftPrice, PRIZE_RULES.currency)}</p>
            <p className="text-[11px] text-zinc-400 line-through">{fmtPrice(p.price, p.currency)}</p>
          </button>
        ))}
      </div>
      {opts && (
        <div className="rounded-xl bg-zinc-50 p-2.5 space-y-2">
          <p className="text-xs font-black text-zinc-700">{t('pd.chooseFirst')}</p>
          <div className="flex flex-wrap gap-1.5">
            {opts.skus.map((k) => {
              const label = k.props.map((x) => x.value).join(' / ');
              return <button key={k.id} onClick={() => { setGift({ id: opts.p.pid || opts.p.id, sku: String(k.id), label, product: opts.p }); setOpts(null); showToast(t('rw.giftPicked')); }} className="px-2.5 py-1.5 rounded-lg bg-white border border-zinc-200 text-xs font-bold">{label.slice(0, 40)}</button>;
            })}
          </div>
        </div>
      )}
    </RewardCard>
  );
}

function HourlyDeals() {
  const { t, products } = useApp();
  const now = useNow(true);
  const h = Math.floor(now / 3_600_000);
  const list = useMemo(() => bestFirst(products.filter((p) => discountOf(p) >= 20), h % 997, 0.9).slice(0, 9), [products, h]);
  if (!list.length) return null;
  const left = 3_600_000 - (now % 3_600_000);
  const mm = String(Math.floor(left / 60000)).padStart(2, '0'); const ss = String(Math.floor(left / 1000) % 60).padStart(2, '0');
  return (
    <RewardCard id="rw-hour" icon={Zap} title={t('rw.hourTitle')} sub={t('rw.hourSub')} tone="from-amber-500 to-orange-600">
      <div className="flex items-center justify-center gap-2 text-xs font-black text-zinc-700"><Clock className="w-4 h-4 text-orange-600" />{t('rw.nextIn')} <bdi dir="ltr" className="font-mono text-sm text-orange-700">{mm}:{ss}</bdi></div>
      <div className="grid grid-cols-3 gap-2">{list.map((p) => <DealCard key={p.id} p={p} wide />)}</div>
    </RewardCard>
  );
}

// نقاط الولاء: كل شيكل = نقطة (إيصالات موقّعة من السيرفر على جهاز الزبون)، 200 نقطة = كوبون 10₪
function PointsCard() {
  const { t, fmtPrice, addCoupons, showToast } = useApp();
  const [receipts, setReceipts] = useState(() => (store.get('mm.points', []) || []).filter((r) => r && typeof r.s === 'string'));
  const [busy, setBusy] = useState(false);
  const total = receipts.reduce((x, r) => x + (Number(r.p) || 0), 0);
  const need = POINTS.redeemAt;
  const redeem = async () => {
    setBusy(true);
    try {
      const d = await postApi('/points/redeem', { receipts });
      if (!Array.isArray(d?.coupons)) throw new Error('x');
      addCoupons(d.coupons);
      const left = d.rest ? [d.rest] : [];
      store.set('mm.points', left); setReceipts(left);
      showToast(t('rw.pointsRedeemed'));
    } catch { showToast(t('shop.error')); } finally { setBusy(false); }
  };
  return (
    <section className="mx-3 rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,.05)] space-y-2" data-points>
      <div className="flex items-center gap-2">
        <Star className="w-5 h-5 text-violet-600 fill-violet-600" />
        <h3 className="flex-1 text-base font-black text-zinc-900">{t('rw.points')}</h3>
        <span className="text-lg font-black text-violet-700">{total}</span>
      </div>
      <p className="text-xs text-zinc-600">{t('rw.pointsHow', { need, amount: fmtPrice(prizeById(POINTS.prize).value, PRIZE_RULES.currency, true) })}</p>
      <div className="h-2 rounded-full bg-zinc-100 overflow-hidden"><div className="h-full bg-violet-600" style={{ width: `${Math.min(100, (total / need) * 100)}%` }} /></div>
      <button disabled={total < need || busy} onClick={redeem} className="w-full py-2.5 rounded-xl bg-violet-600 text-white font-black text-sm disabled:opacity-40">
        {total >= need ? t('rw.pointsRedeem') : t('rw.pointsLeft', { n: need - total })}
      </button>
    </section>
  );
}

function RewardsTab() {
  const { t, go } = useApp();
  return (
    <div className="py-3 space-y-3 animate-fadeIn" data-tab="rewards">
      <div className="mx-3 rounded-2xl bg-gradient-to-br from-fuchsia-600 via-rose-600 to-orange-500 p-4 text-white">
        <h2 className="text-xl font-black flex items-center gap-2"><Gift className="w-5 h-5" />{t('rw.title')}</h2>
        <p className="text-xs text-white/90">{t('rw.subtitle')}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button onClick={() => go('discover')} className="rounded-xl bg-white/15 backdrop-blur px-3 py-2.5 text-start font-black text-sm flex items-center gap-2"><Film className="w-4 h-4" />{t('rw.discover')}</button>
          <button onClick={() => go('under')} className="rounded-xl bg-white/15 backdrop-blur px-3 py-2.5 text-start font-black text-sm flex items-center gap-2"><Tag className="w-4 h-4" />{t('rw.under')}</button>
        </div>
      </div>
      {SHOP && <PointsCard />}
      {SHOP && <CheckinCard />}
      {SHOP && <FirstGiftCard />}
      {SHOP && <InviteCard />}
      <HourlyDeals />
      <MoreToLove />
    </div>
  );
}

// كل إشي تحت 20₪ — بلا نهاية
function UnderTab() {
  const { t, products, go, BackIcon } = useApp();
  const list = useMemo(() => bestFirst(products.filter(underOk), hourSeed() % 89, 0.5), [products]);
  return (
    <div className="py-3 space-y-3 animate-fadeIn" data-tab="under">
      <div className="mx-3 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-500 p-4 text-white flex items-center gap-3">
        <button onClick={() => go('rewards')} aria-label={t('product.back')} className="p-1.5 rounded-full bg-white/20"><BackIcon className="w-4 h-4" /></button>
        <div><h2 className="text-xl font-black">{t('rw.underTitle')}</h2><p className="text-xs text-white/90">{t('rw.underSub')}</p></div>
      </div>
      <EndlessGrid local={list} terms={UNDER_TERMS} sort="orders,desc" keep={underOk} />
    </div>
  );
}

// "اكتشف": منتجات بفيديو/صور على كل الشاشة، بتسحب لفوق زي تيك توك
function DiscoverSlide({ p }) {
  const { t, fmtPrice, fmtNum, openProduct, nameOf, toggleFavorite, favorites } = useApp();
  const video = p.videos?.[0];
  const fav = favorites.includes(p.id);
  return (
    <div className="relative h-[calc(100dvh-8.5rem)] snap-start snap-always bg-black overflow-hidden">
      {video ? <video src={`./${video}`} autoPlay muted loop playsInline preload="metadata" className="absolute inset-0 w-full h-full object-cover" />
        : <div className="absolute inset-0 bg-white"><ProductImage product={p} size={960} alt={nameOf(p)} className="w-full h-full !rounded-none object-contain animate-kenburns" /></div>}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/0 to-black/10 pointer-events-none" />
      <div className="absolute end-3 bottom-28 flex flex-col gap-3">
        <button onClick={() => toggleFavorite(p)} aria-label={t('nav.favorites')} className="w-11 h-11 rounded-full bg-white/20 backdrop-blur flex items-center justify-center"><Heart className={`w-6 h-6 ${fav ? 'fill-rose-500 text-rose-500' : 'text-white'}`} /></button>
        <button onClick={() => openProduct(p)} aria-label={t('shop.cart')} className="w-11 h-11 rounded-full bg-rose-600 flex items-center justify-center"><ShoppingCart className="w-5 h-5 text-white" /></button>
      </div>
      <button onClick={() => openProduct(p)} className="absolute bottom-0 inset-x-0 p-4 text-start space-y-1">
        <p className="text-white font-black text-[15px] line-clamp-2 drop-shadow">{nameOf(p)}</p>
        <p className="flex items-baseline gap-2"><span className="text-xl font-black text-white">{fmtPrice(p.price, p.currency)}</span>
          {discountOf(p) > 0 && <span className="text-xs font-black bg-rose-600 text-white px-1.5 py-0.5 rounded"><bdi dir="ltr">-{fmtNum(discountOf(p))}%</bdi></span>}
          {p.sales > 0 && <span className="text-[11px] text-white/80">{t('product.sold', { n: fmtNum(p.sales) })}</span>}</p>
      </button>
    </div>
  );
}
function DiscoverTab() {
  const { t, products, go, BackIcon } = useApp();
  const interests = useInterests();
  const [seed] = useState(() => Math.random());
  const local = useMemo(() => {
    const vids = products.filter((p) => p.videos?.length);
    const ids = new Set(vids.map((p) => p.id));
    return [...bestFirst(vids, seed, 0.8), ...bestFirst(products.filter((p) => !ids.has(p.id) && (p.images || []).length >= 3), seed, 0.8)];
  }, [products, seed]);
  const terms = useMemo(() => [...interests.slice(0, 4), ...HOT_TERMS], [interests]);
  const { items, more, busy } = useEndless({ local, terms, step: 8 });
  const end = useRef(null);
  const box = useRef(null);
  useEffect(() => {
    const el = end.current;
    if (!el || !box.current || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) more(); }, { root: box.current, rootMargin: '1600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [more]);
  return (
    <div className="relative" data-tab="discover">
      <button onClick={() => go('rewards')} aria-label={t('product.back')} className="absolute top-3 start-3 z-10 p-2 rounded-full bg-black/40 text-white"><BackIcon className="w-5 h-5" /></button>
      <div ref={box} className="h-[calc(100dvh-8.5rem)] overflow-y-auto snap-y snap-mandatory no-scrollbar">
        {items.map((p) => <DiscoverSlide key={p.id} p={p} />)}
        <div ref={end} className="h-10 flex items-center justify-center">{busy && <Loader2 className="w-5 h-5 animate-spin text-zinc-400" />}</div>
      </div>
    </div>
  );
}

// =====================================================================
// المساعدة والتواصل: أسئلة متكررة + رسالة لصاحب المتجر (بتوصل للمكتب)
// =====================================================================
const FAQ = ['delivery', 'track', 'customs', 'return', 'damaged', 'pay', 'data'];
// واجهة المتجر من المكتب: رقم واتساب للطلبات + بث مباشر
let storefrontPromise = null;
function useStorefront() {
  const [sf, setSf] = useState({ live: null });
  useEffect(() => {
    if (!API_URL) return undefined;
    storefrontPromise ||= fetch(`${API_URL}/storefront`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
    let live = true;
    storefrontPromise.then((d) => live && setSf({ live: d?.live?.on && /^https:\/\//.test(d.live.url || '') ? d.live : null }));
    return () => { live = false; };
  }, []);
  return sf;
}
// يوتيوب بينعرض جوّا التطبيق؛ تيك توك/إنستغرام/فيسبوك بيفتحوا بتطبيقهم
function youtubeEmbed(u) {
  try {
    const x = new URL(u); let id = '';
    if (/youtu\.be$/.test(x.hostname)) id = x.pathname.slice(1);
    else if (/youtube\.com$/.test(x.hostname)) id = x.searchParams.get('v') || (x.pathname.match(/\/(live|embed|shorts)\/([\w-]{6,})/) || [])[2] || '';
    return /^[\w-]{6,20}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1` : '';
  } catch { return ''; }
}

// 🔴 بث مباشر: صاحب المتجر أو مؤثر بيعرض منتجات، والناس بتشتري وهي بتتفرج
function LiveBanner() {
  const { t, products, openProduct, fmtPrice, nameOf } = useApp();
  const { live } = useStorefront();
  const [open, setOpen] = useState(false);
  if (!live) return null;
  const byId = new Map(products.map((p) => [String(p.id), p]));
  const pins = (live.items || []).map((id) => byId.get(String(id))).filter(Boolean);
  const embed = youtubeEmbed(live.url);
  return (
    <>
      <button onClick={() => (embed ? setOpen(true) : window.open(live.url, '_blank', 'noopener'))} className="mx-3 w-[calc(100%-1.5rem)] rounded-2xl bg-gradient-to-r from-rose-600 to-fuchsia-600 text-white p-3 flex items-center gap-3 text-start" data-live>
        <span className="relative flex w-3 h-3"><span className="absolute inset-0 rounded-full bg-white animate-ping" /><span className="relative w-3 h-3 rounded-full bg-white" /></span>
        <span className="flex-1"><span className="block text-[11px] font-black uppercase tracking-wide">{t('live.now')}</span><span className="block text-sm font-black line-clamp-1">{live.title || t('live.default')}</span></span>
        <span className="px-3 py-1.5 rounded-full bg-white text-rose-600 text-xs font-black">{t('live.watch')}</span>
      </button>
      {open && (
        <div className="fixed inset-0 z-[85] bg-black flex flex-col" data-live-player>
          <div className="flex items-center justify-between p-3 text-white"><span className="text-sm font-black">🔴 {live.title || t('live.default')}</span><button onClick={() => setOpen(false)} aria-label={t('search.clear')}><X className="w-6 h-6" /></button></div>
          <iframe title="live" src={embed} className="w-full flex-1" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
          {pins.length > 0 && (
            <div className="bg-white p-2 flex gap-2 overflow-x-auto no-scrollbar">
              {pins.map((p) => (
                <button key={p.id} onClick={() => { setOpen(false); openProduct(p); }} className="shrink-0 w-28 text-start">
                  <span className="block aspect-square rounded-xl overflow-hidden bg-zinc-50"><ProductImage product={p} alt={nameOf(p)} className="w-full h-full !rounded-none" /></span>
                  <span className="block text-xs font-black text-rose-600 mt-0.5">{fmtPrice(p.price, p.currency)} · {t('live.buy')}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}

// 💬 سما — موظفة خدمة الزباين (ذكاء اصطناعي، 24 ساعة، بلغة الزبون)
function SupportChat() {
  const { t, lang, runSearch } = useApp();
  const [msgs, setMsgs] = useState(() => { const m = store.get('mm.chat', []); return Array.isArray(m) ? m.slice(-20) : []; });
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef(null);
  useEffect(() => { store.set('mm.chat', msgs.slice(-20)); end.current?.scrollIntoView?.({ block: 'nearest' }); }, [msgs]);
  const send = async (v = text) => {
    const q = v.trim().slice(0, 500);
    if (!q || busy || !API_URL) return;
    const next = [...msgs, { role: 'user', content: q }];
    setMsgs(next); setText(''); setBusy(true);
    try {
      const r = await fetch(`${API_URL}/support-chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lang, messages: next.slice(-8).map(({ role, content }) => ({ role, content })) }) });
      const d = await r.json();
      if (!d.reply) throw new Error('none');
      setMsgs((m) => [...m, { role: 'assistant', content: String(d.reply).slice(0, 900), search: /^[a-z0-9 -]{3,50}$/i.test(d.search || '') ? d.search : '', human: Boolean(d.human) }]);
    } catch { setMsgs((m) => [...m, { role: 'assistant', content: t('chat.busy'), human: true }]); }
    finally { setBusy(false); }
  };
  const quick = ['chat.q1', 'chat.q2', 'chat.q3', 'chat.q4'];
  return (
    <section className="mx-3 rounded-2xl bg-white border border-zinc-100 p-3 space-y-2" data-support-chat>
      <div className="flex items-center gap-2"><span className="w-9 h-9 rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center font-black">س</span><div className="flex-1"><p className="text-sm font-black text-zinc-900">{t('chat.title')}</p><p className="text-[11px] text-emerald-600 font-bold">● {t('chat.online')}</p></div></div>
      <div className="max-h-80 overflow-y-auto space-y-2 py-1">
        {!msgs.length && <p className="rounded-2xl bg-zinc-100 p-2.5 text-[13px] text-zinc-800 w-fit max-w-[85%]">{t('chat.hello')}</p>}
        {msgs.map((m, i) => (
          <div key={i} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
            <p dir="auto" className={`rounded-2xl p-2.5 text-[13px] max-w-[85%] whitespace-pre-wrap ${m.role === 'user' ? 'bg-sky-600 text-white' : 'bg-zinc-100 text-zinc-800'}`}>{m.content}</p>
            {m.search && <button onClick={() => runSearch(m.search)} className="mt-1 px-3 py-1 rounded-full bg-orange-100 text-orange-700 text-[11px] font-black">🔎 {t('chat.seeProducts')}</button>}
            {m.human && <button onClick={() => document.getElementById('help-form')?.scrollIntoView({ behavior: 'smooth' })} className="mt-1 px-3 py-1 rounded-full bg-emerald-500 text-white text-[11px] font-black">✉️ {t('chat.human')}</button>}
          </div>
        ))}
        {busy && <p className="text-xs text-zinc-400 flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />{t('chat.typing')}</p>}
        <div ref={end} />
      </div>
      {!msgs.length && <div className="flex gap-1.5 overflow-x-auto no-scrollbar">{quick.map((k) => <button key={k} onClick={() => send(t(k))} className="shrink-0 px-3 py-1.5 rounded-full border border-zinc-200 text-[11px] font-bold text-zinc-700">{t(k)}</button>)}</div>}
      <div className="flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value.slice(0, 500))} onKeyDown={(e) => { if (e.key === 'Enter') send(); }} placeholder={t('chat.placeholder')} dir="auto" className="flex-1 min-w-0 rounded-full border border-zinc-200 px-4 py-2 text-sm outline-none focus:border-sky-400" />
        <button onClick={() => send()} disabled={busy || !text.trim()} className="shrink-0 px-4 rounded-full bg-sky-600 text-white text-xs font-black disabled:opacity-50">{t('chat.send')}</button>
      </div>
      <p className="text-[10px] text-zinc-400">{t('chat.note')}</p>
    </section>
  );
}

function HelpTab() {
  const { t, lang, myOrders, go, BackIcon } = useApp();
  const saved = store.get('mm.address', {}) || {};
  const [form, setForm] = useState({ kind: 'question', name: saved.name || '', email: saved.email || '', order: myOrders[0]?.number || '', message: '' });
  const [state, setState] = useState('idle');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const send = async (e) => {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(form.email.trim()) || form.message.trim().length < 5) { setState('invalid'); return; }
    if (!SHOP_LIVE) { setState('sent'); return; }
    setState('sending');
    try { await postApi('/contact', { ...form, lang }); setState('sent'); } catch (err) { setState(err?.message === 'too many' ? 'many' : 'error'); }
  };
  const field = 'w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-orange-400';
  return (
    <div className="py-3 space-y-3 animate-fadeIn" data-tab="help">
      <div className="mx-3 rounded-2xl bg-gradient-to-br from-sky-600 to-indigo-600 p-4 text-white flex items-center gap-3">
        <button onClick={() => go('account')} aria-label={t('product.back')} className="p-1.5 rounded-full bg-white/20"><BackIcon className="w-4 h-4" /></button>
        <div><h2 className="text-xl font-black">{t('help.title')}</h2><p className="text-xs text-white/90">{t('help.sub')}</p></div>
      </div>
      <SupportChat />
      <section className="mx-3 rounded-2xl bg-white border border-zinc-100 divide-y divide-zinc-100">
        {FAQ.map((k) => (
          <details key={k} className="group p-3">
            <summary className="cursor-pointer list-none flex items-center justify-between gap-2 text-sm font-black text-zinc-900">{t(`faq.${k}.q`)}<ChevronDown className="w-4 h-4 shrink-0 transition group-open:rotate-180" /></summary>
            <p className="mt-2 text-[13px] leading-relaxed text-zinc-600">{t(`faq.${k}.a`)}</p>
          </details>
        ))}
      </section>
      <div className="mx-3 grid grid-cols-2 gap-2 text-[12px] font-bold">
        {[['./returns.html', 'pol.returns'], ['./shipping.html', 'pol.shippingLink'], ['./terms.html', 'pol.terms'], ['./privacy.html', 'footer.privacy']].map(([h, k]) => (
          <a key={h} href={h} className="rounded-xl bg-white border border-zinc-100 px-3 py-2.5 text-zinc-700 flex items-center justify-between">{t(k)}<ExternalLink className="w-3.5 h-3.5" /></a>
        ))}
      </div>
      <form onSubmit={send} className="mx-3 rounded-2xl bg-white border border-zinc-100 p-3 space-y-2.5" id="help-form">
        <h3 className="text-sm font-black text-zinc-900">{t('help.contact')}</h3>
        {state === 'sent' ? (
          <p className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm font-bold text-emerald-700 flex gap-2"><Check className="w-5 h-5 shrink-0" />{t('help.sent')}</p>
        ) : (
          <>
            <select value={form.kind} onChange={set('kind')} className={field} aria-label={t('help.kind')}>
              {['question', 'return', 'late', 'delete', 'other'].map((k) => <option key={k} value={k}>{t(`help.kind.${k}`)}</option>)}
            </select>
            <input value={form.name} onChange={set('name')} maxLength={80} placeholder={t('shop.name')} autoComplete="name" className={field} />
            <input value={form.email} onChange={set('email')} maxLength={120} placeholder={t('shop.email')} type="email" autoComplete="email" dir="ltr" className={field} />
            <input value={form.order} onChange={set('order')} maxLength={40} placeholder={t('help.order')} dir="ltr" className={field} />
            <textarea value={form.message} onChange={set('message')} maxLength={1500} rows={4} placeholder={t('help.message')} className={field} />
            {state === 'invalid' && <p className="text-xs font-bold text-rose-600">{t('help.invalid')}</p>}
            {state === 'error' && <p className="text-xs font-bold text-rose-600">{t('shop.error')}</p>}
            {state === 'many' && <p className="text-xs font-bold text-rose-600">{t('help.many')}</p>}
            <button type="submit" disabled={state === 'sending'} className="w-full py-3 rounded-xl bg-gradient-to-r from-orange-600 to-rose-600 text-white font-black text-sm">{state === 'sending' ? '…' : t('help.send')}</button>
            <p className="text-[11px] text-zinc-500">{t('help.ai')}</p>
          </>
        )}
      </form>
    </div>
  );
}

// =====================================================================
// شاشة البحث زي علي إكسبريس: سجل البحث (محفوظ على التلفون) + "اكتشف أكثر"
// =====================================================================
const MAX_HISTORY = 20;
// اقتراح ما بيخلص بكلمة ربط ("lamp for" / "כיסוי של")
const SUGGEST_STOP = new Set(['for', 'with', 'and', 'to', 'of', 'in', 'on', 'the', 'a', 'an', 'from', 'by', 'من', 'في', 'مع', 'على', 'عن', 'إلى', 'الى', 'و', 'של', 'עם', 'על', 'את', 'עבור', 'או', 'ו', 'ל']);
const readHistory = () => (store.get('mm.searches', []) || []).filter((x) => typeof x === 'string' && x.trim()).slice(0, MAX_HISTORY);
function saveSearch(v) {
  const term = String(v || '').trim().slice(0, 60);
  if (term.length < 2) return;
  store.set('mm.searches', [term, ...readHistory().filter((x) => x.toLowerCase() !== term.toLowerCase())].slice(0, MAX_HISTORY));
}
function SearchOverlay({ top, typed, onPick, onClose }) {
  const { t, products, nameOf, fmtPrice } = useApp();
  const [hist, setHist] = useState(readHistory);
  const [more, setMore] = useState(false);
  const typedLc = typed.trim().toLowerCase();
  const shown = (typedLc ? hist.filter((x) => x.toLowerCase().includes(typedLc)) : hist);
  // "اكتشف أكثر": منتجات زي اللي بحثت عنه، وبعدها الأكثر مبيعاً — كل كرت بصورة وسعر حقيقي
  const discover = useMemo(() => {
    const out = []; const used = new Set();
    const add = (term, list, label) => {
      const key = term.toLowerCase();
      if (!list.length || used.has(key) || out.length >= 10) return;
      used.add(key);
      out.push({ term, label: label || term, image: list[0], from: Math.min(...list.map((p) => p.price)), currency: list[0].currency });
    };
    for (const h of hist.slice(0, 6)) {
      const words = h.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
      const hits = products.filter((p) => { const n = `${p.names?.en || ''} ${nameOf(p)}`.toLowerCase(); return words.every((w) => n.includes(w)); }).sort((a, b) => (b.sales || 0) - (a.sales || 0));
      add(h, hits.slice(0, 20));
    }
    const top = products.filter((p) => appealOf(p) >= 0).sort((a, b) => (b.sales || 0) - (a.sales || 0)).slice(0, 120);
    for (const p of top) {
      // نوع المنتج ("running shoes") مش أول كلمتين من اسمه ("1pcs-5pcs 60W" كان يجيب ترانزستورات)
      const term = typeOfProduct(p.names?.en);
      if (term.length < 4) continue;
      const lc = term.toLowerCase();
      const label = wordsOf(nameOf(p)).filter((w) => !/[a-z0-9]/.test(w) && !SUGGEST_STOP.has(w)).slice(0, 2).join(' ');
      add(term, products.filter((x) => term.split(' ').every((w) => (x.names?.en || '').toLowerCase().includes(w))).slice(0, 20), label.length > 2 ? label : term);
    }
    return out;
  }, [hist, products, nameOf]);
  // اقتراحات وإنت بتكتب (زي علي إكسبريس): من سجلّك + من أسماء منتجات حقيقية فيها نفس الكلمة
  const suggestions = useMemo(() => {
    if (typedLc.length < 2) return [];
    const out = []; const seen = new Set();
    const push = (v) => { const k = v.toLowerCase(); if (v && !seen.has(k) && out.length < 8) { seen.add(k); out.push(v); } };
    hist.filter((x) => x.toLowerCase().startsWith(typedLc)).forEach(push);
    // من أسماء المنتجات بلغة الزبون: الكلمة اللي كتبها + الكلمة أو الكلمتين اللي بعدها ("שעון" ← "שעון חכם לגברים")
    const typedWords = typedLc.split(/\s+/).filter(Boolean);
    const score = new Map();
    for (const p of products) {
      const toks = String(nameOf(p) || '').toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ').split(/\s+/).filter(Boolean);
      for (let i = 0; i + typedWords.length <= toks.length; i++) {
        const ok = typedWords.every((w, j) => (j === typedWords.length - 1 ? toks[i + j].startsWith(w) : toks[i + j] === w));
        if (!ok) continue;
        const end = i + typedWords.length;
        for (const extra of [1, 2]) {
          const phrase = toks.slice(i, end + extra);
          if (phrase.length < typedWords.length + extra || phrase.slice(typedWords.length).some((x) => /[0-9]/.test(x) || x.length < 2) || SUGGEST_STOP.has(phrase[phrase.length - 1])) continue;
          const v = phrase.join(' ');
          score.set(v, (score.get(v) || 0) + 1 + Math.log10(1 + (p.sales || 0)) / 4);
        }
        break;
      }
    }
    [...score.entries()].sort((x, y) => y[1] - x[1]).forEach(([v]) => push(v));
    return out;
  }, [typedLc, hist, products, nameOf]);
  const clear = () => { store.set('mm.searches', []); setHist([]); };
  const Chip = ({ v }) => (
    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(v)} className="max-w-full truncate px-3.5 py-2 rounded-full bg-zinc-100 text-[13px] font-bold text-zinc-800">{v}</button>
  );
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 bg-white overflow-y-auto animate-fadeIn" style={{ top }} data-search-overlay>
      <div className="max-w-2xl mx-auto p-3 space-y-4">
        {suggestions.length > 0 && (
          <ul className="-mx-3 divide-y divide-zinc-100 border-b border-zinc-100" data-suggest>
            {suggestions.map((v) => (
              <li key={v}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(v)} className="w-full flex items-center gap-3 px-4 py-3 text-start">
                  <Search className="w-4 h-4 text-zinc-400 shrink-0" />
                  <span className="text-sm font-bold text-zinc-800 truncate" dir="auto">{v}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {shown.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-[15px] font-black text-zinc-900">{t('search.history')}</h2>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={clear} aria-label={t('search.clearHistory')} className="p-1.5 text-zinc-400"><Trash2 className="w-5 h-5" /></button>
            </div>
            <div className="flex flex-wrap gap-2">
              {(more ? shown : shown.slice(0, 8)).map((v) => <Chip key={v} v={v} />)}
              {shown.length > 8 && (
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setMore((x) => !x)} aria-label={t('search.more')} className="px-3 py-2 rounded-full bg-zinc-100 text-zinc-500">
                  <ChevronDown className={`w-4 h-4 transition ${more ? 'rotate-180' : ''}`} />
                </button>
              )}
            </div>
          </section>
        )}
        {discover.length > 0 && (
          <section>
            <h2 className="text-[15px] font-black text-zinc-900 mb-2">{t('search.discover')}</h2>
            <div className="grid grid-cols-2 gap-2">
              {discover.map((d) => (
                <button type="button" key={d.term} onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(d.term)} className="flex items-center gap-2 rounded-xl bg-zinc-50 p-2 text-start">
                  <span className="w-14 h-14 shrink-0 rounded-lg overflow-hidden bg-white"><ProductImage product={d.image} alt="" className="w-full h-full !rounded-none" /></span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-black text-zinc-900 line-clamp-2 leading-tight">{d.label}</span>
                    <span className="block text-[11px] text-zinc-500 mt-0.5">{t('search.from', { price: fmtPrice(d.from, d.currency) })}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
        <button type="button" onClick={onClose} className="w-full py-2.5 text-xs font-bold text-zinc-400">{t('search.close')}</button>
      </div>
    </div>
  );
}

function OrderDoneTab() {
  const { t, orderDone, go, fmtPrice } = useApp();
  return (
    <div className="p-6 text-center space-y-4 animate-fadeIn">
      <img src="./icons/logo.svg" alt="" className="w-24 h-24 mx-auto rounded-3xl shadow-lg" />
      {orderDone?.pending && <p className="text-sm font-bold text-zinc-700 flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />{t('shop.confirming')}</p>}
      {orderDone?.number && (
        <>
          <h2 className="text-xl font-black text-zinc-900">{t('shop.doneTitle')}</h2>
          <p className="text-sm text-zinc-600">{t('shop.doneText', { number: orderDone.number })}</p>
          <p className="text-xs text-zinc-500">{t('shop.track')}</p>
          {(orderDone.rewards?.length > 0 || orderDone.points > 0) && (
            <div className="rounded-2xl bg-gradient-to-br from-orange-50 to-rose-50 border border-orange-200 p-3 space-y-1.5 text-start" data-rewards>
              {orderDone.rewards?.includes('next') && <p className="text-sm font-black text-orange-800">🎁 {t('rw.nextGot', { amount: fmtPrice(prizeById('next').value, PRIZE_RULES.currency, true) })}</p>}
              {orderDone.rewards?.includes('surprise') && <p className="text-sm font-black text-rose-700">🎉 {t('rw.surpriseGot', { amount: fmtPrice(prizeById('surprise').value, PRIZE_RULES.currency, true) })}</p>}
              {orderDone.points > 0 && <p className="text-xs font-bold text-violet-700">⭐ {t('rw.pointsGot', { n: orderDone.points })}</p>}
            </div>
          )}
        </>
      )}
      {orderDone?.error && <p className="text-sm font-bold text-rose-600">{t('shop.error')}</p>}
      <button onClick={() => go('store')} className="px-6 py-3 rounded-full bg-gradient-to-r from-orange-600 to-rose-600 text-white font-black text-sm">{t('shop.continue')}</button>
      <div className="-mx-6 text-start"><MoreToLove /></div>
    </div>
  );
}

// صفحة الإشعارات
function NotesTab() {
  const { t, notes, setNotes, go, fmtDate, products, openProduct, BackIcon } = useApp();
  useEffect(() => { const id = setTimeout(() => setNotes((l) => l.map((n) => ({ ...n, read: true }))), 1200); return () => clearTimeout(id); }, []);
  const canAsk = typeof Notification !== 'undefined' && Notification.permission === 'default';
  return (
    <div className="p-3 space-y-3">
      <div className="flex items-center gap-2">
        <button onClick={() => go('account')} className="p-1.5 text-zinc-700" aria-label={t('product.back')}><BackIcon className="w-5 h-5" /></button>
        <h1 className="text-lg font-black text-zinc-900 flex-1">{t('note.title')}</h1>
        {notes.length > 0 && <button onClick={() => setNotes([])} className="text-xs font-bold text-zinc-500">{t('note.clear')}</button>}
      </div>
      {canAsk && (
        <button onClick={() => Notification.requestPermission().then(() => setNotes((l) => [...l]))} className="w-full rounded-2xl bg-orange-50 border border-orange-200 p-3 text-xs font-black text-orange-800 text-start">
          🔔 {t('note.enable')}
        </button>
      )}
      {notes.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center text-sm text-zinc-500">{t('note.none')}</div>
      ) : notes.map((n) => (
        <button key={n.id} onClick={() => { if (n.kind === 'order') go('myorders'); else { const p = products.find((x) => x.id === n.productId); if (p) openProduct(p); } }}
          className={`w-full text-start bg-white rounded-2xl p-3 flex gap-3 ${n.read ? '' : 'ring-2 ring-orange-300'}`}>
          <span className="text-2xl">{n.kind === 'order' ? '📦' : '📉'}</span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-black text-zinc-900">{n.title}</span>
            <span className="block text-xs text-zinc-600 truncate">{n.body}</span>
            <span className="block text-[10px] text-zinc-400 mt-0.5">{fmtDate(n.at)}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

// =====================================================================
// حسابي: نفس ترتيب صفحات الحساب بتطبيقات التسوق الكبيرة
// طلبياتي (5 حالات) · شاهدتها مؤخراً · المفضلة · السلة · عجلة الحظ · الخدمات · قد يعجبك
// =====================================================================
const ORDER_GROUPS = [
  { id: 'pending', icon: Clock, match: ['pending'] },
  { id: 'processing', icon: Package, match: ['paid', 'ordered'] },
  { id: 'shipped', icon: Truck, match: ['shipped'] },
  { id: 'delivered', icon: Check, match: ['delivered'] },
  { id: 'returns', icon: RefreshCw, match: ['cancelled', 'refunded'] }
];

function AccountTab() {
  const { t, fmtNum, favorites, boxItems, go, myOrders, history, products, openProduct, nameOf, showToast, profileName, shipTo, unread } = useApp();
  const countOf = (g) => myOrders.filter((o) => g.match.includes(o.status)).length;
  const activeOrders = myOrders.filter((o) => ['paid', 'ordered', 'shipped'].includes(o.status)).length;
  const tile = (icon, label, onClick, badge) => {
    const Icon = icon;
    return (
      <button onClick={onClick} className="relative flex flex-col items-center gap-1.5 py-1">
        <Icon className="w-6 h-6 text-zinc-800" strokeWidth={1.6} />
        <span className="text-[11px] text-zinc-700 leading-tight text-center break-words hyphens-auto max-w-full">{label}</span>
        {badge > 0 && <span className="absolute -top-1 end-3 min-w-4 h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center">{fmtNum(badge)}</span>}
      </button>
    );
  };

  return (
    <div className="pb-3 space-y-2.5 animate-fadeIn">
      <div className="bg-white px-4 pt-4 pb-3 flex items-center gap-2">
        <span className="w-14 h-14 rounded-full bg-gradient-to-br from-orange-500 to-rose-600 text-white text-2xl font-black flex items-center justify-center shadow shrink-0">
          {profileName ? profileName.trim().charAt(0).toUpperCase() : <img src="./icons/logo.svg" alt="" className="w-full h-full rounded-full" />}
        </span>
        <div className="flex-1 min-w-0 px-1">
          <p className="text-lg font-black text-zinc-900 truncate">{profileName || t('acct.guest')}</p>
          <p className="text-xs text-zinc-500">{t('account.hello')}</p>
        </div>
        <button onClick={() => go('settings')} aria-label={t('set.shipTo')} className="w-9 h-9 rounded-full border border-zinc-200 text-lg flex items-center justify-center">{flagOf(shipTo)}</button>
        <button onClick={() => go('settings')} aria-label={t('settings.title')} className="p-2 text-zinc-700"><Settings className="w-6 h-6" /></button>
        <button onClick={() => go('notes')} aria-label={t('note.title')} className="relative p-2 text-zinc-700">
          <Bell className="w-6 h-6" />
          {unread > 0 && <span className="absolute top-0.5 end-0.5 min-w-4 h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center">{fmtNum(unread)}</span>}
        </button>
      </div>

      {/* طلبياتي */}
      <section className="bg-white px-3 py-3 space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-black text-zinc-900">{t('acct.orders')}</h2>
          <button onClick={() => go('myorders')} className="text-xs text-zinc-500">{t('acct.viewAll')} ›</button>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {ORDER_GROUPS.map((g) => tile(g.icon, t(`acct.st.${g.id}`), () => (SHOP ? go('myorders') : showToast(t('acct.aliOrders'))), countOf(g)))}
        </div>
      </section>

      <section className="bg-white px-3 py-3 grid grid-cols-4 gap-1">
        {tile(Clock, t('acct.history'), () => go('history'), 0)}
        {tile(Heart, t('account.favs'), () => go('favorites'), favorites.length)}
        {tile(SHOP ? ShoppingCart : Gift, t(SHOP ? 'shop.cart' : 'box.title'), () => go('box'), boxItems.length)}
        {tile(Flame, t('nav.deals'), () => go('deals'), 0)}
      </section>

      {/* عجلة الحظ (مكان العملات) */}
      {SHOP ? <div className="mx-3"><PrizeCard /></div> : <button onClick={() => go('deals')} className="mx-3 w-[calc(100%-1.5rem)] rounded-2xl bg-gradient-to-r from-amber-100 to-orange-100 border border-amber-200 p-3 flex items-center gap-3 text-start">
        <span className="w-11 h-11 rounded-full bg-gradient-to-br from-amber-300 to-orange-500 flex items-center justify-center shrink-0"><Sparkles className="w-6 h-6 text-white" /></span>
        <span className="flex-1">
          <span className="block text-sm font-black text-zinc-900">{t('wheel.title')}</span>
          <span className="block text-[11px] text-zinc-600">{t('acct.wheelText')}</span>
        </span>
        <span className="px-3 py-1.5 rounded-full bg-white border border-orange-300 text-orange-600 text-xs font-black shrink-0">{t('wheel.spin')}</span>
      </button>}

      {/* الخدمات */}
      <section className="bg-white px-3 py-3 space-y-2">
        <h2 className="text-base font-black text-zinc-900">{t('acct.services')}</h2>
        <div className="grid grid-cols-4 gap-1">
          {tile(Wand2, t('nav.advisor'), () => go('advisor'), 0)}
          {tile(Globe, t('settings.language'), () => go('settings'), 0)}
          {tile(LifeBuoy, t('help.title'), () => go('help'), 0)}
          {tile(ShieldCheck, t('footer.privacy'), () => { location.href = './privacy.html'; }, 0)}
        </div>
      </section>

      <div className="px-3"><OccasionReminder /></div>

      {history.length > 0 && (
        <section className="bg-white px-3 py-3 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black text-zinc-900">{t('acct.history')}</h2>
            <button onClick={() => go('history')} className="text-xs text-zinc-500">{t('acct.viewAll')} ›</button>
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar">
            {history.slice(0, 10).map((p) => (
              <button key={p.id} onClick={() => openProduct(p)} className="shrink-0 w-20 h-20 rounded-xl overflow-hidden bg-zinc-50">
                <ProductImage product={p} alt={nameOf(p)} className="w-full h-full !rounded-none" />
              </button>
            ))}
          </div>
        </section>
      )}

      <MoreToLove />
    </div>
  );
}

function HistoryTab() {
  const { t, history, clearHistory, go } = useApp();
  return (
    <div className="py-3 space-y-3 animate-fadeIn">
      <div className="px-3 flex items-center justify-between">
        <h2 className="text-xl font-black text-zinc-900 flex items-center gap-2"><Clock className="w-5 h-5 text-orange-700" />{t('acct.history')}</h2>
        {history.length > 0 && <button onClick={clearHistory} className="text-xs font-bold text-zinc-500">{t('acct.clearHistory')}</button>}
      </div>
      {history.length === 0 ? (
        <div className="mx-3 bg-white rounded-2xl p-8 text-center space-y-3">
          <Clock className="w-10 h-10 text-zinc-300 mx-auto" />
          <p className="text-sm text-zinc-600">{t('acct.historyEmpty')}</p>
          <button onClick={() => go('store')} className="px-5 py-2.5 rounded-full bg-gradient-to-r from-orange-600 to-rose-600 text-white font-black text-xs">{t('fav.browse')}</button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 px-3">{history.map((p) => <ProductCard key={p.id} p={p} />)}</div>
      )}
      <MoreToLove />
    </div>
  );
}

// ⭐ تقييمات حقيقية من زباين لومي (اشتروا فعلاً، وصاحب المتجر وافق عليها)
function RealReviews({ pid }) {
  const { t } = useApp();
  const [list, setList] = useState([]);
  useEffect(() => {
    if (!API_URL || !pid) return undefined;
    let live = true;
    fetch(`${API_URL}/reviews?pid=${encodeURIComponent(pid)}`).then((r) => (r.ok ? r.json() : null)).then((d) => { if (live && Array.isArray(d?.reviews)) setList(d.reviews.filter((x) => x && typeof x.id === 'string').slice(0, 20)); }).catch(() => {});
    return () => { live = false; };
  }, [pid]);
  if (!list.length) return null;
  const avg = list.reduce((x, r) => x + (Number(r.stars) || 5), 0) / list.length;
  return (
    <section className="mx-3 mt-3 rounded-2xl bg-white p-3 space-y-3" data-real-reviews>
      <div className="flex items-center gap-2"><h2 className="flex-1 text-base font-black text-zinc-900">{t('rv.title')}</h2><span className="text-sm font-black text-zinc-900">★ {avg.toFixed(1)}</span><span className="text-[11px] text-zinc-500">({list.length})</span></div>
      <p className="text-[11px] font-bold text-emerald-700">✓ {t('rv.verified')}</p>
      {list.map((r) => (
        <div key={r.id} className="border-t border-zinc-100 pt-2 space-y-1.5">
          <div className="flex items-center gap-2 text-xs"><span className="text-amber-500">{'★'.repeat(Math.min(5, Math.max(1, Number(r.stars) || 5)))}</span><span className="text-zinc-500" dir="ltr">{String(r.name || '').slice(0, 20)}</span></div>
          {r.text && <p className="text-[13px] text-zinc-800" dir="auto">{String(r.text).slice(0, 400)}</p>}
          {/^data:image\/jpeg;base64,/.test(r.photo || '') && <img src={r.photo} alt="" loading="lazy" className="w-32 h-32 object-cover rounded-xl" />}
        </div>
      ))}
    </section>
  );
}

// كتابة تقييم مع صورة ← نقاط
function shrinkPhoto(file, max = 900) {
  return new Promise((ok, bad) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      let q = 0.75; let out = c.toDataURL('image/jpeg', q);
      while (out.length > 380_000 && q > 0.35) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
      URL.revokeObjectURL(img.src); ok(out);
    };
    img.onerror = () => bad(new Error('img'));
    img.src = URL.createObjectURL(file);
  });
}
function ReviewSheet({ order, item, onClose, onDone }) {
  const { t, lang, showToast } = useApp();
  const [stars, setStars] = useState(5);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState('');
  const [busy, setBusy] = useState(false);
  const pick = async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { setPhoto(await shrinkPhoto(f)); } catch { showToast(t('rv.photoFail')); } };
  const send = async () => {
    if (busy || (!photo && text.trim().length < 10)) return;
    setBusy(true);
    try {
      const r = await fetch(`${API_URL}/review`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ number: order.number, email: order.email, itemId: item.id, stars, text: text.slice(0, 400), photo, lang }) });
      const d = await r.json().catch(() => ({}));
      if (d.points && typeof d.points.s === 'string') { store.set('mm.points', [...(store.get('mm.points', []) || []), d.points].slice(-60)); showToast(t('rv.thanks', { n: d.points.p })); onDone(); return; }
      showToast(t(d.error === 'too early' ? 'rv.tooEarly' : d.error === 'done' ? 'rv.already' : 'rv.fail'));
      if (d.error === 'done') onDone();
    } catch { showToast(t('rv.fail')); } finally { setBusy(false); }
  };
  // portal: الصفحة بتتحرك (fadeIn) فـ "fixed" جوّاها بيضيع تحت — بنرسم الورقة على مستوى الصفحة كلها
  return createPortal(
    <div className="fixed inset-0 z-[95] bg-black/50 flex items-end" onClick={onClose} data-review-sheet>
      <div className="w-full bg-white rounded-t-3xl p-4 space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between"><h3 className="text-base font-black text-zinc-900">{t('rv.write')}</h3><button onClick={onClose} aria-label={t('search.clear')}><X className="w-5 h-5 text-zinc-500" /></button></div>
        <p className="text-xs text-zinc-600 line-clamp-2" dir="auto">{item.name}</p>
        <div className="flex gap-1" dir="ltr">{[1, 2, 3, 4, 5].map((n) => <button key={n} onClick={() => setStars(n)} className={`text-3xl ${n <= stars ? 'text-amber-400' : 'text-zinc-300'}`} aria-label={`${n}`}>★</button>)}</div>
        <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, 400))} rows={3} dir="auto" placeholder={t('rv.placeholder')} className="w-full rounded-xl border border-zinc-200 p-3 text-sm outline-none focus:border-orange-400" />
        <label className="flex items-center gap-3 rounded-xl border-2 border-dashed border-orange-300 bg-orange-50 p-3 cursor-pointer">
          {photo ? <img src={photo} alt="" className="w-16 h-16 rounded-lg object-cover" /> : <Camera className="w-8 h-8 text-orange-600" />}
          <span className="flex-1"><span className="block text-sm font-black text-orange-700">{t(photo ? 'rv.photoOk' : 'rv.addPhoto')}</span><span className="block text-[11px] text-orange-800/80">{t('rv.photoBonus')}</span></span>
          <input type="file" accept="image/*" className="hidden" onChange={pick} />
        </label>
        <button onClick={send} disabled={busy || (!photo && text.trim().length < 10)} className="w-full py-3 rounded-full bg-gradient-to-r from-orange-600 to-rose-600 text-white font-black text-sm disabled:opacity-50">{busy ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : t('rv.send', { n: photo ? 100 : 20 })}</button>
        <p className="text-[10px] text-zinc-400 text-center">{t('rv.note')}</p>
      </div>
    </div>,
    document.body
  );
}

function MyOrdersTab() {
  const { t, myOrders, setMyOrders, fmtPrice, fmtDate } = useApp();
  const [rate, setRate] = useState(null); // {order, item}
  const canRate = (o) => ['shipped', 'delivered'].includes(o.status) || (o.status === 'ordered' && Date.now() - Date.parse(o.date || 0) > 7 * 86400_000);
  return (
    <div className="p-3 space-y-3 animate-fadeIn">
      <h2 className="text-xl font-black text-zinc-900 flex items-center gap-2"><Package className="w-5 h-5 text-orange-700" />{t('acct.orders')}</h2>
      {!SHOP && <p className="text-xs text-zinc-600 bg-white rounded-2xl p-3">{t('acct.aliOrders')}</p>}
      {myOrders.length === 0 ? (
        <p className="text-sm text-zinc-500 text-center py-8">{t('acct.noOrders')}</p>
      ) : myOrders.map((o) => {
        const group = ORDER_GROUPS.find((g) => g.match.includes(o.status)) || ORDER_GROUPS[0];
        return (
          <div key={o.number} className="bg-white rounded-2xl p-3 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-sm font-black text-zinc-900">{t('acct.order', { number: o.number })}</span>
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 rounded-full px-2 py-0.5">{t(`acct.st.${group.id}`)}</span>
            </div>
            <p className="text-xs text-zinc-500">{fmtDate(o.date)} · {fmtPrice(o.total, 'ILS')}</p>
            {o.tracking && <p className="text-xs text-zinc-700" dir="auto">{t('acct.tracking', { code: o.tracking })}</p>}
            {SHOP_LIVE && o.email && canRate(o) && (o.items || []).map((it) => (
              <div key={it.id} className="flex items-center gap-2 pt-1">
                <span className="flex-1 text-[11px] text-zinc-600 truncate" dir="auto">{it.name}</span>
                {o.reviewed?.[it.id] ? <span className="text-[11px] font-bold text-emerald-700">✓ {t('rv.doneShort')}</span>
                  : <button onClick={() => setRate({ order: o, item: it })} className="shrink-0 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-black" data-rate>⭐ {t('rv.cta')}</button>}
              </div>
            ))}
          </div>
        );
      })}
      {rate && <ReviewSheet order={rate.order} item={rate.item} onClose={() => setRate(null)} onDone={() => { setMyOrders((l) => l.map((o) => (o.number === rate.order.number ? { ...o, reviewed: { ...(o.reviewed || {}), [rate.item.id]: true } } : o))); setRate(null); }} />}
      <div className="-mx-3"><MoreToLove /></div>
    </div>
  );
}

function GiftBoxTab() {
  const { t, fmtNum, fmtPrice, boxItems, removeFromBox, clearBox, buy, openProduct, nameOf, go, qtyOf, setQty, pickCoupon, cartProfit, gift } = useApp();
  const total = boxItems.reduce((sum, p) => sum + (p.price || 0) * qtyOf(p), 0);
  const currency = boxItems[0]?.currency || 'ILS';
  const bundles = useBundles();
  const bOff = SHOP ? bundleOff(bundles, cartLines(boxItems, qtyOf), PRICING.paypalPct).off : 0;
  const coupon = pickCoupon(total);
  const couponOff = (SHOP && couponValid(coupon) ? discountFor(prizeById(coupon.prize), total - bOff, Number.isFinite(cartProfit) ? cartProfit - bOff : cartProfit) : 0) + bOff;
  const giftAdd = SHOP && gift && total >= REWARD_RULES.giftMinOrder ? REWARD_RULES.giftPrice : 0;

  const share = () => {
    const site = `${location.origin}${location.pathname}`;
    const lines = boxItems.map((p) => `🎁 ${nameOf(p)} - ${fmtPrice(p.price, p.currency)}${SHOP ? '' : `\n${p.link}`}`);
    if (SHOP) lines.push(`👉 ${site}`);
    const text = `${t('box.shareText')}\n\n${lines.join('\n\n')}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="p-3 space-y-3 animate-fadeIn">
      <div className="text-center space-y-0.5 pt-1">
        <h2 className="text-xl font-black text-zinc-900 flex items-center justify-center gap-2">{SHOP ? <ShoppingCart className="w-5 h-5 text-orange-500" /> : <Gift className="w-5 h-5 text-orange-500" />}{t(SHOP ? 'shop.cart' : 'box.title')}</h2>
        <p className="text-xs text-zinc-500">{t('box.subtitle')}</p>
      </div>

      {boxItems.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center space-y-3">
          <Gift className="w-12 h-12 text-zinc-300 mx-auto" />
          <p className="text-sm font-bold text-zinc-700">{t('box.empty')}</p>
          <p className="text-xs text-zinc-500">{t('box.emptyHint')}</p>
          <button onClick={() => go('store')} className="mt-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-orange-600 to-rose-600 text-white font-black text-xs">{t('fav.browse')}</button>
        </div>
      ) : (
        <>
          {/* المشهد: كل المنتجات مع بعض */}
          <div className="relative aspect-square max-w-md mx-auto rounded-3xl overflow-hidden bg-gradient-to-br from-amber-50 via-orange-50 to-amber-50 border border-orange-200">
            <div className="absolute inset-x-[18%] bottom-[6%] h-[22%] rounded-xl bg-gradient-to-b from-orange-400 to-rose-500 shadow-lg" />
            <div className="absolute left-1/2 -translate-x-1/2 bottom-[6%] w-[9%] h-[22%] bg-amber-300/90" />
            {boxItems.map((p, i) => {
              const spot = BOX_SPOTS[i % BOX_SPOTS.length];
              return (
                <button key={p.id} onClick={() => removeFromBox(p)} aria-label={t('fav.remove')}
                  className="absolute w-[34%] aspect-square -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-1.5 shadow-xl animate-popIn"
                  style={{ left: `${spot.x}%`, top: `${spot.y}%`, transform: `translate(-50%,-50%) rotate(${spot.r}deg) scale(${spot.s})`, zIndex: 20 - i }}>
                  <ProductImage product={p} alt={nameOf(p)} className="w-full h-full" />
                </button>
              );
            })}
          </div>
          <p className="text-center text-[11px] text-zinc-500">{t('box.tapHint')}</p>

          <div className="bg-white rounded-2xl p-3 space-y-2">
            <CouponLine subtotal={total} />
            <GiftLine subtotal={total} />
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-zinc-700">{t('box.total')} · {t('box.items', { n: fmtNum(boxItems.length) })}</span>
              <span className="text-end">
                {couponOff > 0 && <span className="block text-xs text-zinc-400 line-through">{fmtPrice(total, currency)}</span>}
                <span className="text-xl font-black text-rose-600">{fmtPrice(total - couponOff + giftAdd, currency)}</span>
              </span>
            </div>
          </div>

          {SHOP && (
            <button onClick={() => go('checkout')} className="w-full py-4 rounded-2xl bg-gradient-to-r from-orange-600 to-rose-600 text-white font-black text-base shadow-lg shadow-orange-500/20">
              {t('shop.checkout')} ›
            </button>
          )}

          <button onClick={share} className="w-full py-3 rounded-2xl bg-[#25D366] text-white font-black text-sm flex items-center justify-center gap-2">
            <Share2 className="w-4 h-4" />{t('box.share')}
          </button>

          <div className="space-y-2">
            {boxItems.map((p) => (
              <div key={p.id} className="bg-white rounded-2xl p-2.5 flex items-center gap-3">
                <button onClick={() => openProduct(p)} className="w-14 h-14 rounded-xl bg-white shrink-0 overflow-hidden">
                  <ProductImage product={p} alt={nameOf(p)} className="w-full h-full" />
                </button>
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-zinc-800 line-clamp-2">{nameOf(p)}</p>
                  {p.skuLabel && <p className="text-[11px] font-bold text-zinc-500 truncate">{p.skuLabel}</p>}
                  <p className="text-sm font-black text-rose-600">{fmtPrice(p.price, p.currency)}</p>
                </div>
                {SHOP ? (
                  <div className="flex items-center gap-1 shrink-0" dir="ltr" aria-label={t('shop.qty')}>
                    <button onClick={() => setQty(p, qtyOf(p) - 1)} className="w-7 h-7 rounded-full border border-zinc-300 text-zinc-700 font-black">−</button>
                    <span className="w-6 text-center text-sm font-black">{fmtNum(qtyOf(p))}</span>
                    <button onClick={() => setQty(p, qtyOf(p) + 1)} className="w-7 h-7 rounded-full border border-zinc-300 text-zinc-700 font-black">+</button>
                  </div>
                ) : (
                  <button onClick={() => buy(p)} className="px-3 py-1.5 rounded-full bg-gradient-to-r from-orange-600 to-rose-600 text-white text-[11px] font-black flex items-center gap-1 shrink-0">
                    {t('product.buy')} <ExternalLink className="w-3 h-3" />
                  </button>
                )}
                <button onClick={() => removeFromBox(p)} aria-label={t('fav.remove')} className="p-1.5 text-zinc-400 shrink-0"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
          <button onClick={clearBox} className="w-full py-2 text-xs font-bold text-zinc-500">{t('box.clear')}</button>
        </>
      )}
      <div className="-mx-3"><GoesWith items={boxItems} /></div>
      <div className="-mx-3"><MoreToLove /></div>
    </div>
  );
}

// =====================================================================
// جرّبه بالكاميرا: صورة المنتج فوق الكاميرا، والزبون بيحرّكها ويكبّرها
// كل إشي على الجهاز، ولا إشي بينرفع
// =====================================================================
function TryCamera({ p, onClose }) {
  const { t, nameOf } = useApp();
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const drag = useRef(null);
  const [facing, setFacing] = useState('user');
  const [failed, setFailed] = useState(false);
  const [pos, setPos] = useState({ x: 50, y: 45 });
  const [size, setSize] = useState(45);
  const [rotate, setRotate] = useState(0);
  const [blend, setBlend] = useState(true);
  const src = p.images?.[0];

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera');
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing }, audio: false });
        if (cancelled) { stream.getTracks().forEach((tr) => tr.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play().catch(() => {}); }
      } catch { if (!cancelled) setFailed(true); }
    })();
    return () => { cancelled = true; streamRef.current?.getTracks().forEach((tr) => tr.stop()); streamRef.current = null; };
  }, [facing]);

  const onDown = (e) => { e.currentTarget.setPointerCapture?.(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, start: pos }; };
  const onMove = (e) => {
    if (!drag.current) return;
    const box = e.currentTarget.parentElement.getBoundingClientRect();
    const nx = drag.current.start.x + ((e.clientX - drag.current.x) / box.width) * 100;
    const ny = drag.current.start.y + ((e.clientY - drag.current.y) / box.height) * 100;
    setPos({ x: Math.min(95, Math.max(5, nx)), y: Math.min(95, Math.max(5, ny)) });
  };
  const onUp = () => { drag.current = null; };

  return (
    <div className="fixed inset-0 z-[60] bg-black flex flex-col" role="dialog" aria-label={t('try.title')}>
      <div className="flex items-center justify-between p-3 text-white">
        <button onClick={onClose} className="p-2 rounded-full bg-white/15" aria-label={t('try.close')}><X className="w-5 h-5" /></button>
        <p className="text-sm font-black">{t('try.title')}</p>
        <button onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))} className="p-2 rounded-full bg-white/15" aria-label={t('try.switch')}><RefreshCw className="w-5 h-5" /></button>
      </div>
      <div className="relative flex-1 overflow-hidden touch-none select-none">
        <video ref={videoRef} playsInline muted autoPlay className={`absolute inset-0 w-full h-full object-cover ${facing === 'user' ? '-scale-x-100' : ''}`} />
        {failed && <p className="absolute inset-x-6 top-1/3 text-center text-sm text-white bg-black/60 rounded-2xl p-4">{t('try.noCamera')}</p>}
        {src && (
          <img src={src} alt={nameOf(p)} draggable={false} referrerPolicy="no-referrer"
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
            className="absolute cursor-grab active:cursor-grabbing"
            style={{ left: `${pos.x}%`, top: `${pos.y}%`, width: `${size}%`, transform: `translate(-50%,-50%) rotate(${rotate}deg)`, mixBlendMode: blend ? 'multiply' : 'normal' }} />
        )}
      </div>
      <div className="p-3 space-y-2 bg-black text-white">
        <p className="text-[11px] text-white/70 text-center">{t('try.hint')}</p>
        <label className="flex items-center gap-3 text-xs"><span className="w-16 shrink-0">{t('try.size')}</span>
          <input type="range" min={15} max={95} value={size} onChange={(e) => setSize(Number(e.target.value))} className="flex-1 accent-orange-500" /></label>
        <label className="flex items-center gap-3 text-xs"><span className="w-16 shrink-0">{t('try.rotate')}</span>
          <input type="range" min={-180} max={180} value={rotate} onChange={(e) => setRotate(Number(e.target.value))} className="flex-1 accent-orange-500" /></label>
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={blend} onChange={(e) => setBlend(e.target.checked)} className="accent-orange-500" />{t('try.blend')}</label>
        <p className="text-[10px] text-white/50 text-center">{t('try.private')}</p>
      </div>
    </div>
  );
}

// 🤖 تحدّي "خلّي الذكاء يختار": طلب مجنون ← قائمة منتجات حقيقية بالميزانية ← بطاقة حلوة للمشاركة
function AiChallenge() {
  const { t, lang, fmtPrice, nameOf, openProduct, shipTo, showToast } = useApp();
  const [text, setText] = useState(() => { try { return (new URLSearchParams(location.search).get('ai') || '').slice(0, 200); } catch { return ''; } });
  const [state, setState] = useState('idle'); // idle | thinking | error
  const [res, setRes] = useState(null); // {title, budget, picks:[{label, p}]}
  const cardRef = useRef(null);
  const examples = ['ai.ex1', 'ai.ex2', 'ai.ex3', 'ai.ex4'];
  const run = async (v = text) => {
    const q = v.trim();
    if (q.length < 4 || !API_URL) return;
    setState('thinking'); setRes(null);
    try {
      const r = await fetch(`${API_URL}/ai-pick?${new URLSearchParams({ text: q, lang })}`);
      const d = await r.json();
      if (!Array.isArray(d.items)) throw new Error('none');
      const items = d.items.filter((i) => typeof i?.query === 'string').slice(0, 7);
      // لكل قطعة: أحسن منتج حقيقي بحدود ميزانيتها (وإلا الأرخص)
      const picks = await Promise.all(items.map(async (i) => {
        try {
          const pr = await fetch(`${API_URL}/products?${new URLSearchParams({ q: i.query.replace(/[<>"'`;{}]/g, ''), page: '1', lang, to: shipTo, cat: 'all' })}`);
          const list = shopify(sanitizeList((await pr.json()).products)).filter((p) => p.price > 0);
          const fit = list.filter((p) => p.price <= (Number(i.max) || 1e9));
          const p = (fit.length ? fit : [...list].sort((a, b) => a.price - b.price))[0];
          return p ? { label: String(i.label || '').slice(0, 40), p } : null;
        } catch { return null; }
      }));
      const ok = picks.filter(Boolean);
      if (ok.length < 2) throw new Error('none');
      setRes({ title: String(d.title || q).slice(0, 60), budget: Number(d.budget) || 0, ask: q, picks: ok });
      setState('idle');
    } catch { setState('error'); }
  };
  useEffect(() => { if (text) run(text); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const total = res ? res.picks.reduce((x, k) => x + k.p.price, 0) : 0;
  // بطاقة صورة للمشاركة (تيك توك، إنستغرام، واتساب) + رابط بيفتح نفس التحدّي عند صاحبك
  const share = async () => {
    if (!res) return;
    const link = `${location.origin}${location.pathname}?ai=${encodeURIComponent(res.ask)}`;
    try {
      const W = 1080; const H = 1350; const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
      const grad = g.createLinearGradient(0, 0, W, H); grad.addColorStop(0, '#f97316'); grad.addColorStop(1, '#be123c'); g.fillStyle = grad; g.fillRect(0, 0, W, H);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.direction = document.dir || 'rtl';
      g.font = 'bold 44px system-ui, sans-serif'; g.fillText(`🤖 ${t('ai.title')}`, W / 2, 90);
      g.font = 'bold 60px system-ui, sans-serif'; g.fillText(res.title.slice(0, 30), W / 2, 180);
      g.font = '36px system-ui, sans-serif'; g.fillText(`«${res.ask.slice(0, 44)}»`, W / 2, 240);
      const load = (src) => new Promise((ok) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; setTimeout(() => ok(null), 4000); });
      const cells = res.picks.slice(0, 6); const cw = 300; const ch = 380; const gap = 30; const x0 = (W - (cw * 3 + gap * 2)) / 2;
      const imgs = await Promise.all(cells.map((k) => load(k.p.images?.[0] || '')));
      cells.forEach((k, i) => {
        const x = x0 + (i % 3) * (cw + gap); const y = 300 + Math.floor(i / 3) * (ch + gap);
        g.fillStyle = '#fff'; g.beginPath(); g.roundRect?.(x, y, cw, ch, 28); g.fill();
        try { if (imgs[i]) g.drawImage(imgs[i], x + 20, y + 20, cw - 40, cw - 40); } catch { /* صورة بدون إذن */ }
        g.fillStyle = '#18181b'; g.font = 'bold 30px system-ui, sans-serif'; g.fillText(k.label.slice(0, 16), x + cw / 2, y + cw + 10);
        g.fillStyle = '#e11d48'; g.font = 'bold 34px system-ui, sans-serif'; g.fillText(fmtPrice(k.p.price, 'ILS'), x + cw / 2, y + cw + 52);
      });
      g.fillStyle = '#fff'; g.font = 'bold 64px system-ui, sans-serif'; g.fillText(`${t('ai.total')}: ${fmtPrice(total, 'ILS')}`, W / 2, H - 150);
      g.font = 'bold 40px system-ui, sans-serif'; g.fillText(`Lumi · ${t('ai.tryYou')}`, W / 2, H - 80);
      let blob = null; try { blob = await new Promise((ok) => c.toBlob(ok, 'image/png')); } catch { blob = null; }
      const file = blob ? new File([blob], 'lumi-ai-challenge.png', { type: 'image/png' }) : null;
      if (file && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: `${res.title} — ${link}` }); return; }
      if (navigator.share) { await navigator.share({ title: res.title, text: res.title, url: link }); return; }
      if (blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'lumi-ai-challenge.png'; a.click(); }
      await navigator.clipboard?.writeText(link); showToast(t('ai.copied'));
    } catch { /* الزبون سكّر المشاركة */ }
  };
  return (
    <div className="mx-3 rounded-2xl p-4 space-y-3 bg-gradient-to-br from-fuchsia-600 to-rose-600 text-white" data-ai-challenge>
      <div className="flex items-center gap-2"><span className="text-xl">🤖</span><h2 className="text-base font-black">{t('ai.title')}</h2></div>
      <p className="text-xs text-white/85">{t('ai.sub')}</p>
      <div className="flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value.slice(0, 200))} onKeyDown={(e) => { if (e.key === 'Enter') run(); }} placeholder={t('ai.placeholder')} dir="auto"
          className="flex-1 min-w-0 rounded-full px-4 py-2.5 text-sm text-zinc-900 outline-none" />
        <button onClick={() => run()} disabled={state === 'thinking' || text.trim().length < 4} className="shrink-0 px-4 rounded-full bg-zinc-900 text-white text-xs font-black disabled:opacity-60">{state === 'thinking' ? <Loader2 className="w-4 h-4 animate-spin" /> : t('ai.go')}</button>
      </div>
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">{examples.map((k) => <button key={k} onClick={() => { setText(t(k)); run(t(k)); }} className="shrink-0 px-3 py-1.5 rounded-full bg-white/15 text-[11px] font-bold">{t(k)}</button>)}</div>
      {state === 'thinking' && <p className="text-xs font-bold flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />{t('ai.thinking')}</p>}
      {state === 'error' && <p className="text-xs font-bold text-amber-200">{t('ai.error')}</p>}
      {res && (
        <div ref={cardRef} className="rounded-2xl bg-white text-zinc-900 p-3 space-y-2" data-ai-card>
          <p className="text-sm font-black">✨ {res.title}</p>
          <div className="grid grid-cols-3 gap-2">
            {res.picks.map((k) => (
              <button key={k.p.id} onClick={() => openProduct(k.p)} className="text-start">
                <span className="block aspect-square rounded-xl overflow-hidden bg-zinc-50"><ProductImage product={k.p} alt={nameOf(k.p)} className="w-full h-full !rounded-none" /></span>
                <span className="block text-[11px] font-bold text-zinc-600 truncate mt-1">{k.label}</span>
                <span className="block text-xs font-black text-rose-600">{fmtPrice(k.p.price, k.p.currency)}</span>
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between text-sm font-black"><span>{t('ai.total')}</span><span className={res.budget && total > res.budget * 1.05 ? 'text-amber-600' : 'text-emerald-700'}>{fmtPrice(total, 'ILS')}{res.budget ? <span className="text-[11px] text-zinc-400 ms-1">/ {fmtPrice(res.budget, 'ILS')}</span> : null}</span></div>
          <button onClick={share} className="w-full py-2.5 rounded-full bg-gradient-to-r from-fuchsia-600 to-rose-600 text-white text-sm font-black flex items-center justify-center gap-2"><Share2 className="w-4 h-4" />{t('ai.share')}</button>
        </div>
      )}
    </div>
  );
}

function AdvisorTab() {
  const { t, lang, fmtPrice, products, nameOf, shipTo } = useApp();
  // الزبون بيكتب لمين الهدية بكلامه، والذكاء بيقترح أفكار، وكل فكرة إلها منتجات بلا نهاية
  const saved = store.get('mm.giftAsk', {}) || {};
  const [text, setText] = useState(typeof saved.text === 'string' ? saved.text : '');
  const [budget, setBudget] = useState(Number(saved.budget) || 300);
  const [ideas, setIdeas] = useState(Array.isArray(saved.ideas) ? saved.ideas : []);
  const [pick, setPick] = useState('all');
  const [state, setState] = useState('idle'); // idle | thinking | error
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [fails, setFails] = useState(0);
  const sentinel = useRef(null);
  useEffect(() => store.set('mm.giftAsk', { text, budget, ideas }), [text, budget, ideas]);

  const ask = async (value = text) => {
    const v = value.trim();
    if (v.length < 3 || !API_URL) return;
    setState('thinking');
    try {
      const res = await fetch(`${API_URL}/gift-ideas?${new URLSearchParams({ text: v, lang })}`);
      const d = await res.json();
      const list = (Array.isArray(d.ideas) ? d.ideas : [])
        .filter((i) => typeof i?.label === 'string' && typeof i?.query === 'string')
        .map((i) => ({ label: i.label.slice(0, 40), query: i.query.replace(/[<>"'`;{}]/g, '').slice(0, 60) }))
        .slice(0, 10);
      if (!list.length) throw new Error('none');
      setIdeas(list); setPick('all'); setState('idle');
    } catch { setState('error'); }
  };

  // كل ما تغيّرت الأفكار أو الاختيار، بنبلّش القائمة من جديد
  useEffect(() => { setItems([]); setPage(0); setFails(0); }, [ideas, pick, shipTo]);
  const active = pick === 'all' ? ideas : ideas.filter((i) => i.query === pick);
  const loadMore = useCallback(async () => {
    if (!API_URL || loading || !active.length || fails >= 6) return;
    setLoading(true);
    try {
      const next = page + 1;
      // بنلف على الأفكار: صفحة من كل فكرة بالدور
      const idea = active[(next - 1) % active.length];
      const depth = Math.floor((next - 1) / active.length) + 1;
      const res = await fetch(`${API_URL}/products?${new URLSearchParams({ q: idea.query, page: String(depth), lang, to: shipTo, cat: 'all' })}`);
      if (!res.ok) throw new Error('api');
      const d = await res.json();
      const clean = shopify(sanitizeList(d.products));
      setItems((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...clean.filter((p) => !seen.has(p.id))];
      });
      setPage(next); setFails(0);
    } catch {
      await new Promise((r) => setTimeout(r, Math.min(20000, 1500 * 2 ** fails)));
      setFails((f) => f + 1);
    } finally { setLoading(false); }
  }, [loading, active, page, fails, lang, shipTo]);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) loadMore(); }, { rootMargin: '700px' });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore]);

  const shown = items.filter((p) => p.price <= budget);
  const examples = ['advisor.ex1', 'advisor.ex2', 'advisor.ex3', 'advisor.ex4'];

  return (
    <div className="py-4 space-y-4">
      <AiChallenge />
      <div className="mx-3 bg-gradient-to-br from-amber-50 to-orange-50 border border-orange-200 rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Wand2 className="w-5 h-5 text-orange-700" />
          <h2 className="text-base font-black text-zinc-900">{t('advisor.aiTitle')}</h2>
        </div>
        <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, 300))} rows={3}
          placeholder={t('advisor.aiPlaceholder')} dir="auto"
          className="w-full rounded-xl border border-orange-200 bg-white p-3 text-sm text-zinc-900 outline-none focus:border-orange-500 resize-none" />
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {examples.map((k) => (
            <button key={k} onClick={() => { setText(t(k)); ask(t(k)); }} className="shrink-0 px-3 py-1.5 rounded-full bg-white border border-orange-200 text-[11px] font-bold text-orange-800">{t(k)}</button>
          ))}
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-zinc-700">
            <span>{t('advisor.budget')}</span><span className="text-orange-700">{fmtPrice(budget)}</span>
          </div>
          <input type="range" min={20} max={2000} step={10} value={budget} onChange={(e) => setBudget(Number(e.target.value))} className="w-full accent-orange-600" />
        </div>
        <button onClick={() => ask()} disabled={state === 'thinking' || text.trim().length < 3}
          className="w-full py-3 rounded-full bg-gradient-to-r from-orange-600 to-rose-600 text-white font-black text-sm disabled:opacity-50 flex items-center justify-center gap-2">
          {state === 'thinking' ? <><Loader2 className="w-4 h-4 animate-spin" />{t('advisor.thinking')}</> : <><Sparkles className="w-4 h-4" />{t('advisor.suggest')}</>}
        </button>
        {state === 'error' && <p className="text-xs text-rose-600 font-bold">{t('advisor.aiError')}</p>}
      </div>

      {ideas.length > 0 && (
        <>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar px-3">
            {[{ label: t('advisor.allIdeas'), query: 'all' }, ...ideas].map((i) => (
              <button key={i.query} onClick={() => setPick(i.query)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-black border ${pick === i.query ? 'bg-zinc-900 text-white border-zinc-900' : 'bg-white text-zinc-700 border-zinc-200'}`}>{i.label}</button>
            ))}
          </div>
          {shown.length > 0 && <Masonry items={shown} />}
          <div ref={sentinel} className="h-8" />
          {loading && <p className="text-center text-xs text-zinc-500 flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />{t('home.loadingMore')}</p>}
          {fails >= 6 && <button onClick={() => setFails(0)} className="mx-auto block px-5 py-2 rounded-full bg-zinc-900 text-white text-xs font-black">{t('home.retry')}</button>}
        </>
      )}
    </div>
  );
}

function FavoritesTab() {
  const { t, lang, dir, BackIcon, fmtNum, fmtPrice, fmtDate, catalog, products, isDemo, nameOf, category, setCategory, favorites, setLang, toggleFavorite, buy, openProduct, go, fileRef, uploadedImage, message, setMessage, shownMessage, visible, setSelected, showToast, favItems, query, canInstall, install } = useApp();
    const list = favItems;
    return (
      <div className="p-4 md:p-6 space-y-5">
        <h2 className="text-xl font-black text-zinc-900 flex items-center gap-2">
          <Heart className="w-5 h-5 text-rose-400" /><span>{t('fav.title')}</span>
        </h2>
        {list.length === 0 ? (
          <div className="bg-white border border-zinc-200 rounded-3xl p-8 text-center space-y-3">
            <Gift className="w-12 h-12 text-zinc-300 mx-auto" />
            <p className="text-sm font-bold text-zinc-700">{t('fav.empty')}</p>
            <p className="text-xs text-zinc-500">{t('fav.emptyHint')}</p>
            <button onClick={() => go('store')} className="mt-2 px-5 py-2.5 rounded-xl bg-orange-700 text-white font-black text-xs">{t('fav.browse')}</button>
          </div>
        ) : (
          <div className="space-y-3">
            {list.map((p) => (
              <div key={p.id} className="bg-white border border-zinc-200 rounded-2xl p-3 flex items-center gap-3">
                <button onClick={() => openProduct(p)} className="w-16 h-16 rounded-xl bg-white flex items-center justify-center shrink-0 overflow-hidden">
                  <ProductImage product={p} alt={nameOf(p)} className="w-14 h-14" />
                </button>
                <div className="flex-1 min-w-0 space-y-1">
                  <h3 className="text-xs font-extrabold text-zinc-900 line-clamp-2">{nameOf(p)}</h3>
                  {(() => {
                    const now = products.find((x) => x.id === p.id);
                    const drop = now && now.price < p.price ? p.price - now.price : 0;
                    return (
                      <>
                        <span className="text-sm font-black text-rose-600">{fmtPrice(now ? now.price : p.price, p.currency)}</span>
                        {drop > 0 && <span className="block text-[10.5px] font-black text-emerald-700 bg-emerald-50 rounded px-1.5 py-0.5 w-fit">{t('fav.priceDropped', { amount: fmtPrice(drop, p.currency) })}</span>}
                      </>
                    );
                  })()}
                </div>
                <div className="flex flex-col gap-1.5 shrink-0">
                  <button onClick={() => buy(p)} className="px-3 py-1.5 rounded-xl bg-orange-700 text-white text-[11px] font-black flex items-center gap-1">
                    {t('product.buy')} <ExternalLink className="w-3 h-3" />
                  </button>
                  <button onClick={() => toggleFavorite(p)} className="px-3 py-1.5 rounded-xl bg-zinc-100 text-zinc-700 text-[11px] font-bold flex items-center gap-1">
                    <Trash2 className="w-3 h-3" /> {t('fav.remove')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="-mx-4 md:-mx-6"><MoreToLove /></div>
      </div>
    );
}

// =====================================================================
// الإعدادات (زي علي إكسبريس): قائمة صفوف، وكل صف بيفتح نافذة صغيرة من تحت
// كل الإعدادات محفوظة على جهاز الزبون بس، وما في حساب أو كلمة سر
// =====================================================================
function Sheet({ title, onClose, children }) {
  const { t } = useApp();
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal((
    <div className="fixed inset-0 z-[90] bg-black/45 flex items-end justify-center animate-fadeIn" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-t-3xl p-4 pb-8 space-y-3 max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-black text-zinc-900">{title}</h3>
          <button onClick={onClose} aria-label={t('try.close')} className="p-1.5 rounded-full bg-zinc-100"><X className="w-4 h-4" /></button>
        </div>
        {children}
      </div>
    </div>
  ), document.body);
}

function SettingsTab() {
  const { t, lang, setLang, canInstall, install, currency, setCurrency, availableCurrencies, shipTo, setShipTo, profileName, setProfileName, clearHistory, go, BackIcon, showToast } = useApp();
  const [sheet, setSheet] = useState(null); // name | address | ship | currency | lang | clear | wipe
  const [nameDraft, setNameDraft] = useState(profileName);
  const [address, setAddress] = useState(() => store.get('mm.address', null));
  const regionName = useMemo(() => {
    try { const dn = new Intl.DisplayNames([LANGS[lang].locale], { type: 'region' }); return (c) => dn.of(c); } catch { return (c) => c; }
  }, [lang]);
  const close = useCallback(() => setSheet(null), []);

  const row = (label, value, onClick, opts = {}) => (
    <button onClick={onClick} className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-start active:bg-zinc-50">
      <span className={`text-[15px] ${opts.muted ? 'text-zinc-400' : 'text-zinc-900'}`}>{label}</span>
      <span className="flex items-center gap-1.5 text-sm text-zinc-500 min-w-0">
        <span className="truncate" dir={opts.ltr ? 'ltr' : undefined}>{value}</span>
        {!opts.noArrow && <ChevronRight className="w-4 h-4 shrink-0 rtl:rotate-180" />}
      </span>
    </button>
  );
  const group = (...rows) => <section className="bg-white divide-y divide-zinc-100">{rows}</section>;
  const pick = (active) => `w-full flex items-center justify-between px-3 py-3 rounded-xl text-sm font-bold border ${active ? 'bg-orange-50 text-orange-800 border-orange-300' : 'bg-white text-zinc-800 border-zinc-200'}`;

  const shareApp = async () => {
    const url = `${location.origin}${location.pathname}`;
    try {
      if (navigator.share) await navigator.share({ title: t('app.name'), text: t('set.shareText'), url });
      else window.open(`https://wa.me/?text=${encodeURIComponent(`${t('set.shareText')} ${url}`)}`, '_blank', 'noopener,noreferrer');
    } catch { /* الزبون لغى */ }
  };
  const wipe = () => {
    try { Object.keys(localStorage).filter((k) => k.startsWith('mm.')).forEach((k) => localStorage.removeItem(k)); } catch { /* تجاهل */ }
    try { sessionStorage.clear(); } catch { /* تجاهل */ }
    location.reload();
  };

  return (
    <div className="pb-6 space-y-2.5 animate-fadeIn bg-zinc-100 min-h-full">
      <div className="bg-zinc-900 text-white px-3 py-3.5 flex items-center gap-2">
        <button onClick={() => go('account')} aria-label={t('product.back')} className="p-1"><BackIcon className="w-6 h-6" /></button>
        <h2 className="text-lg font-black">{t('settings.title')}</h2>
      </div>

      {group(
        <React.Fragment key="a">{row(t('set.account'), profileName || t('acct.guest'), () => { setNameDraft(profileName); setSheet('name'); })}</React.Fragment>,
        <React.Fragment key="b">{row(t('set.address'), address?.city ? `${address.city}${address.address ? `, ${address.address}` : ''}` : t('set.noAddress'), () => setSheet('address'))}</React.Fragment>
      )}

      {group(
        <React.Fragment key="s">{row(t('set.shipTo'), `${flagOf(shipTo)} ${regionName(shipTo)}`, () => setSheet('ship'))}</React.Fragment>,
        <React.Fragment key="c">{row(t('settings.currency'), currency, () => setSheet('currency'), { ltr: true })}</React.Fragment>,
        <React.Fragment key="l">{row(t('settings.language'), LANGS[lang].name, () => setSheet('lang'))}</React.Fragment>
      )}

      {group(
        <React.Fragment key="i">{row(t('install.title'), canInstall ? t('install.button') : '', () => (canInstall ? install() : showToast(t('install.hint'))))}</React.Fragment>,
        <React.Fragment key="r">{row(t('remind.title'), '', () => go('account'))}</React.Fragment>,
        <React.Fragment key="x">{row(t('set.clearCache'), '', () => setSheet('clear'))}</React.Fragment>
      )}

      {group(
        <React.Fragment key="sh">{row(t('set.share'), '', shareApp)}</React.Fragment>,
        <React.Fragment key="hl">{row(t('help.title'), '', () => go('help'))}</React.Fragment>,
        <React.Fragment key="rt">{row(t('pol.returns'), '', () => { location.href = './returns.html'; })}</React.Fragment>,
        <React.Fragment key="sp">{row(t('pol.shippingLink'), '', () => { location.href = './shipping.html'; })}</React.Fragment>,
        <React.Fragment key="tm">{row(t('pol.terms'), '', () => { location.href = './terms.html'; })}</React.Fragment>,
        <React.Fragment key="p">{row(t('footer.privacy'), '', () => { location.href = './privacy.html'; })}</React.Fragment>,
        <React.Fragment key="ab">{row(t('footer.about'), '', () => { location.href = './about.html'; })}</React.Fragment>,
        <React.Fragment key="v">{row(t('settings.version'), APP_VERSION, () => {}, { noArrow: true, ltr: true })}</React.Fragment>
      )}

      {group(<React.Fragment key="w">{row(t('set.deleteData'), '', () => setSheet('wipe'))}</React.Fragment>)}

      <div className="text-center pt-3 space-y-1">
        <img src="./icons/logo.svg" alt="" className="w-12 h-12 mx-auto rounded-2xl" />
        <p className="text-xs text-zinc-500">{t('app.name')} · {t('settings.version')} <span dir="ltr">{APP_VERSION}</span></p>
      </div>

      {sheet === 'name' && (
        <Sheet title={t('set.account')} onClose={close}>
          <input value={nameDraft} onChange={(e) => setNameDraft(e.target.value.slice(0, 40))} placeholder={t('set.namePh')} autoComplete="name"
            className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-3 text-sm outline-none focus:border-orange-500" />
          <p className="text-[11px] text-zinc-500">{t('set.localNote')}</p>
          <button onClick={() => { setProfileName(nameDraft.replace(/[<>\u0000-\u001F]/g, '').trim()); close(); }} className="w-full py-3 rounded-xl bg-orange-700 text-white font-black text-sm">{t('set.save')}</button>
        </Sheet>
      )}

      {sheet === 'address' && (
        <Sheet title={t('set.address')} onClose={close}>
          {address?.city ? (
            <div className="rounded-xl border border-zinc-200 p-3 text-sm text-zinc-800 space-y-0.5">
              <p className="font-black">{address.name}</p>
              <p dir="ltr" className="text-end text-zinc-600">{address.phone}</p>
              <p>{address.address}, {address.city} {address.zip}</p>
              <p>{flagOf(address.country)} {regionName(address.country)}</p>
            </div>
          ) : <p className="text-sm text-zinc-500">{t('set.noAddressLong')}</p>}
          {address?.city && (
            <button onClick={() => { try { localStorage.removeItem('mm.address'); } catch { /* تجاهل */ } setAddress(null); showToast(t('set.addressDeleted')); }}
              className="w-full py-3 rounded-xl border border-rose-300 text-rose-700 font-black text-sm">{t('set.deleteAddress')}</button>
          )}
        </Sheet>
      )}

      {sheet === 'ship' && (
        <Sheet title={t('set.shipTo')} onClose={close}>
          <div className="space-y-1.5">
            {SHIP_COUNTRIES.map((c) => (
              <button key={c} onClick={() => { setShipTo(c); close(); }} className={pick(shipTo === c)}>
                <span>{flagOf(c)} {regionName(c)}</span>{shipTo === c && <Check className="w-4 h-4" />}
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {sheet === 'currency' && (
        <Sheet title={t('settings.currency')} onClose={close}>
          <div className="space-y-1.5">
            {availableCurrencies.map((c) => (
              <button key={c} onClick={() => { setCurrency(c); close(); }} className={pick(currency === c)} dir="ltr">
                <span>{c}</span>{currency === c && <Check className="w-4 h-4" />}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-zinc-500">{t('settings.currencyNote')}</p>
        </Sheet>
      )}

      {sheet === 'lang' && (
        <Sheet title={t('settings.language')} onClose={close}>
          <div className="space-y-1.5">
            {Object.entries(LANGS).map(([code, info]) => (
              <button key={code} onClick={() => { setLang(code); close(); }} lang={code} dir={info.dir} className={pick(lang === code)}>
                <span>{info.name}</span>{lang === code && <Check className="w-4 h-4" />}
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {sheet === 'clear' && (
        <Sheet title={t('set.clearCache')} onClose={close}>
          <p className="text-sm text-zinc-600">{t('set.clearText')}</p>
          <button onClick={() => {
            clearHistory();
            try { ['mm.searches', 'mm.prizeShown', 'mm.nudgeAt'].forEach((k) => localStorage.removeItem(k)); } catch { /* تجاهل */ }
            if ('caches' in window) caches.keys().then((ks) => ks.forEach((k) => caches.delete(k))).catch(() => {});
            close(); showToast(t('set.cleared'));
          }} className="w-full py-3 rounded-xl bg-orange-700 text-white font-black text-sm">{t('set.clearCache')}</button>
        </Sheet>
      )}

      {sheet === 'wipe' && (
        <Sheet title={t('set.deleteData')} onClose={close}>
          <p className="text-sm text-zinc-600">{t('set.wipeText')}</p>
          <button onClick={wipe} className="w-full py-3 rounded-xl bg-rose-600 text-white font-black text-sm">{t('set.wipeConfirm')}</button>
          <button onClick={close} className="w-full py-3 rounded-xl border border-zinc-200 text-zinc-700 font-black text-sm">{t('set.cancel')}</button>
        </Sheet>
      )}
    </div>
  );
}

export default function App() {
  const [lang, setLang] = useState(detectLang);
  const dir = LANGS[lang].dir;
  const locale = LANGS[lang].locale;
  // لغة عالمية (فرنسي، روسي…): نصوصها بتنزل بالخلفية، ولحد ما توصل بيبيّن إنجليزي
  const [worldReady, setWorldReady] = useState(0);
  useEffect(() => { if (isWorldLang(lang)) loadWorldStrings().then(() => setWorldReady((x) => x + 1)).catch(() => {}); }, [lang]);
  const t = useCallback((key, params) => translate(lang, key, params), [lang, worldReady]); // eslint-disable-line react-hooks/exhaustive-deps
  const BackIcon = dir === 'rtl' ? ChevronRight : ChevronLeft;

  // اتجاه الصفحة ولغتها يتغيروا مع اللغة
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    document.title = t('app.name');
    store.set('mm.lang', lang);
  }, [lang, dir, t]);

  const fmtNum = useCallback((n, digits = 0) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n), [locale]);
  // العملة: الأسعار بتيجي بالشيكل، وبنحوّلها لعملة الزبون بسعر صرف اليوم (data/rates.json)
  const [currency, setCurrencyState] = useState(() => detectCurrency(lang));
  const setCurrency = (c) => { if (CURRENCIES.includes(c)) { setCurrencyState(c); store.set('mm.currency', c); } };
  const [rates, setRates] = useState(null);
  useEffect(() => {
    fetch('./data/rates.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((d) => {
      const clean = {};
      for (const c of CURRENCIES) { const v = Number(d?.rates?.[c]); if (v > 0 && Number.isFinite(v)) clean[c] = v; }
      if (Object.keys(clean).length > 1) setRates(clean);
    }).catch(() => {});
  }, []);
  const availableCurrencies = rates ? CURRENCIES.filter((c) => rates[c]) : ['ILS'];
  const fmtPrice = useCallback((n, from = 'ILS', whole = false) => {
    let amount = Number(n) || 0;
    let cur = from || 'ILS';
    if (rates && rates[cur] && rates[currency] && cur !== currency) { amount = (amount / rates[cur]) * rates[currency]; cur = currency; }
    const digits = whole ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : { maximumFractionDigits: 2 };
    try { return new Intl.NumberFormat(locale, { style: 'currency', currency: cur, ...digits }).format(amount); }
    catch { return `${amount.toFixed(2)} ${cur}`; }
  }, [locale, rates, currency]);
  const fmtDate = useCallback((iso) => {
    try { return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso)); }
    catch { return iso; }
  }, [locale]);

  // --- البيانات من الفريق ---
  const [catalog, setCatalog] = useState(null);
  useEffect(() => {
    // الواجهة على دفعات: الأولى فوراً، والباقي لما الزبون ينزل لتحت (التطبيق بيضل خفيف)
    fetch('./data/shop-1.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : fetch('./data/products.json', { cache: 'no-cache' }).then((x) => x.json())))
      .then((d) => setCatalog({ demo: Boolean(d.demo), season: sanitizeSeason(d.season), products: shopify(sanitizeList(d.products)), parts: Math.min(20, Math.max(1, parseInt(d.parts, 10) || 1)), loaded: 1 }))
      .catch(() => setCatalog({ products: [] }));
  }, []);
  const partLoading = useRef(false);
  const loadNextPart = useCallback(async () => {
    if (!catalog || partLoading.current || (catalog.loaded || 1) >= (catalog.parts || 1)) return false;
    partLoading.current = true;
    try {
      const next = (catalog.loaded || 1) + 1;
      const d = await fetch(`./data/shop-${next}.json`, { cache: 'no-cache' }).then((r) => r.json());
      const more = shopify(sanitizeList(d.products));
      setCatalog((c) => {
        const seen = new Set(c.products.map((p) => p.id));
        return { ...c, loaded: next, products: [...c.products, ...more.filter((p) => !seen.has(p.id))] };
      });
      return true;
    } catch { setCatalog((c) => ({ ...c, parts: c.loaded || 1 })); return false; }
    finally { partLoading.current = false; }
  }, [catalog]);
  // أول دفعة صغيرة بتفتح الواجهة فوراً؛ الدفعة الثانية بتنزل بالخلفية بعد ما الصفحة تهدى
  useEffect(() => {
    if (!catalog || (catalog.loaded || 1) !== 1 || (catalog.parts || 1) < 2) return undefined;
    const id = setTimeout(() => { loadNextPart(); }, 2500);
    return () => clearTimeout(id);
  }, [catalog, loadNextPart]);
  const moreParts = Boolean(catalog) && (catalog.loaded || 1) < (catalog.parts || 1);
  const products = catalog?.products || [];
  const isDemo = Boolean(catalog?.demo);
  const nameOf = (p) => p.names?.[lang] || p.names?.en || '';

  // --- الحالة ---
  const [tab, setTab] = useState(() => { try { const u = new URLSearchParams(location.search); return u.get('page') === 'help' ? 'help' : u.get('ai') ? 'advisor' : 'store'; } catch { return 'store'; } });
  const [category, setCategory] = useState('all');
  const [selected, setSelected] = useState(null);
  // المفضلة بتنحفظ كمنتجات كاملة (عشان منتجات البحث المباشر كمان تضل محفوظة)
  const [favItems, setFavItems] = useState(() => sanitizeList(store.get('mm.favItems', [])));
  const favorites = useMemo(() => favItems.map((p) => p.id), [favItems]);
  const [query, setQuery] = useState('');
  const [advisorWho, setAdvisorWho] = useState('her');
  // شاشة الترحيب لأول زيارة (سؤال صغير بيخلّي الزائر يكمّل)
  const [welcome, setWelcome] = useState(() => !store.get('mm.welcomed', false));
  const closeWelcome = (pick) => {
    store.set('mm.welcomed', true);
    setWelcome(false);
    if (pick) { setAdvisorWho(pick); setTab('advisor'); }
  };
  // إعدادات الزبون (على جهازه بس)
  const [shipTo, setShipToState] = useState(detectCountry);
  const setShipTo = (c) => { if (SHIP_COUNTRIES.includes(c)) { store.set('mm.shipTo', c); setShipToState(c); } };
  const [profileName, setProfileNameState] = useState(() => String(store.get('mm.name', '') || '').slice(0, 40));
  const setProfileName = (v) => { store.set('mm.name', v); setProfileNameState(v); };
  // كوبون عجلة الجوايز (بينحفظ على جهاز الزبون؛ السيرفر بيتأكد منه عند الدفع)
  const [coupon, setCoupon] = useState(() => { const c = store.get('mm.coupon', null); return couponValid(c) ? c : null; });
  const saveCoupon = (c) => { store.set('mm.coupon', c); setCoupon(c); };
  const [prizeOpen, setPrizeOpen] = useState(false);
  // العجلة بتطلع لحالها كل ما يفتح التطبيق (لحد 3 مرات باليوم) لحد ما يلف ويربح كوبون
  useEffect(() => {
    if (!SHOP || welcome || couponValid(coupon)) return undefined;
    const seen = store.get('mm.prizeShown', {});
    const today = todayKey();
    const count = seen && seen.day === today ? Number(seen.n) || 0 : 0;
    if (count >= 3) return undefined;
    const id = setTimeout(() => { store.set('mm.prizeShown', { day: today, n: count + 1 }); setPrizeOpen(true); }, 2500);
    return () => clearTimeout(id);
  }, [welcome]);
  // تذكير التثبيت بعد ما الزائر يتصفّح شوي (مش أول ما يفتح)
  const [nudge, setNudge] = useState(false);
  useEffect(() => {
    if (welcome) return undefined;
    const visits = store.get('mm.visits', 0) + 1;
    store.set('mm.visits', visits);
    const dismissed = store.get('mm.nudgeAt', 0);
    if (Date.now() - dismissed < 3 * 864e5) return undefined;
    const id = setTimeout(() => setNudge(true), visits > 1 ? 8000 : 40000);
    return () => clearTimeout(id);
  }, [welcome]);
  const closeNudge = () => { store.set('mm.nudgeAt', Date.now()); setNudge(false); };
  const [queryInput, setQueryInput] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const headerRef = useRef(null);
  const searchInput = useRef(null);
  // شاشة البحث بتتسكّر لحالها لما الزبون يروح لصفحة ثانية أو يفتح منتج
  useEffect(() => { if (tab !== 'store' || selected) setSearchOpen(false); }, [tab, selected]);
  const runSearch = (v) => { const term = String(v || '').trim().slice(0, 80); if (term.length > 2) learn('search', null, term); setQueryInput(term); setQuery(term); saveSearch(term); setSearchOpen(false); searchInput.current?.blur(); go('store'); };
  const [installEvent, setInstallEvent] = useState(null);
  const [toast, setToast] = useState(null);
  const [uploadedImage, setUploadedImage] = useState(null);
  const [message, setMessage] = useState('');
  const fileRef = useRef(null);
  const toastTimer = useRef(null);

  useEffect(() => store.set('mm.favItems', favItems), [favItems]);

  // صندوق الهدية
  const [boxItems, setBoxItems] = useState(() => sanitizeList(store.get('mm.box', [])).slice(0, BOX_MAX));
  useEffect(() => store.set('mm.box', boxItems), [boxItems]);

  // البحث بيستنى نص ثانية بعد ما توقف كتابة
  useEffect(() => {
    const id = setTimeout(() => setQuery(queryInput.trim().slice(0, 80)), 450);
    return () => clearTimeout(id);
  }, [queryInput]);

  // زر "تثبيت التطبيق" على الموبايل
  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); setInstallEvent(e); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);
  const canInstall = Boolean(installEvent);
  const install = async () => {
    if (!installEvent) return;
    installEvent.prompt();
    try { await installEvent.userChoice; } catch { /* تجاهل */ }
    setInstallEvent(null);
  };

  const showToast = (msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2800);
  };

  const toggleFavorite = (product) => {
    const has = favorites.includes(product.id);
    if (!has) learn('fav', product);
    showToast(t(has ? 'toast.removed' : 'toast.saved'));
    setFavItems((prev) => has ? prev.filter((x) => x.id !== product.id) : [...prev, product].slice(-200));
  };

  const inBox = (p) => boxItems.some((x) => x.id === p.id);
  const removeFromBox = (p) => { setBoxItems((prev) => prev.filter((x) => x.id !== p.id)); showToast(t('box.removedToast')); };
  const toggleBox = (p) => {
    if (inBox(p)) { removeFromBox(p); return; }
    if (boxItems.length >= BOX_MAX) { showToast(t('box.full')); return; }
    const safe = sanitizeProduct(p);
    if (!safe) return;
    learn('cart', p);
    setBoxItems((prev) => [...prev, safe]);
    showToast(t('box.added'));
  };
  const clearBox = () => { setBoxItems([]); setQtyMap({}); };
  // الكميات (للبيع المباشر)
  const [qtyMap, setQtyMap] = useState(() => store.get('mm.qty', {}) || {});
  useEffect(() => store.set('mm.qty', qtyMap), [qtyMap]);
  const qtyOf = (p) => Math.min(PRICING.maxQty, Math.max(1, parseInt(qtyMap[p.id], 10) || 1));
  const setQty = (p, n) => {
    if (n < 1) { removeFromBox(p); return; }
    setQtyMap((m) => ({ ...m, [p.id]: Math.min(PRICING.maxQty, n) }));
  };
  const addToCart = (p, quiet = false) => {
    if (inBox(p)) { if (!quiet) { setQty(p, qtyOf(p) + 1); showToast(t('shop.added')); } return; }
    if (boxItems.length >= BOX_MAX) { showToast(t('box.full')); return; }
    const safe = sanitizeProduct(p);
    if (!safe) return;
    learn('cart', p);
    setBoxItems((prev) => [...prev, safe]);
    if (!quiet) showToast(t('shop.added'));
  };
  // رابط دعوة من صاحب (?ref=…): بياخذ كوبون ترحيب
  useEffect(() => {
    let code = '';
    try { code = new URLSearchParams(location.search).get('ref') || ''; } catch { return; }
    if (!/^[\w-]{14}$/.test(code)) return;
    try { history.replaceState(null, '', location.pathname); } catch { /* تجاهل */ }
    if (!SHOP_LIVE) return;
    postApi('/ref/welcome', { code, id: deviceIdOf() })
      .then((c) => { addCoupons([c]); setTimeout(() => showToast(t('rw.welcomeGift', { amount: fmtPrice(prizeById('ref').value, PRIZE_RULES.currency, true) })), 1500); })
      .catch(() => {});
  }, []);
  // الرجوع من PayPal: بنأكد الدفع على السيرفر
  const [orderDone, setOrderDone] = useState(null);
  useEffect(() => {
    let params;
    try { params = new URLSearchParams(location.search); } catch { return; }
    const clearUrl = () => { try { history.replaceState(null, '', location.pathname); } catch { /* تجاهل */ } };
    if (params.get('cancelled')) { clearUrl(); setTimeout(() => showToast(t('shop.cancelled')), 300); return; }
    const token = params.get('token');
    if (!params.get('paid') || !token || !SHOP_LIVE) return;
    clearUrl();
    setOrderDone({ pending: true });
    setTab('done');
    fetch(`${API_URL}/capture`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: token.slice(0, 40) }) })
      .then((r) => r.json())
      .then((d) => {
        if (!['paid', 'ordered', 'shipped', 'delivered'].includes(d?.status)) { setOrderDone({ error: true }); return; }
        const number = String(d.number).slice(0, 40);
        // مكافآت: كوبون للطلبية الجاية + مفاجأة (بالطلبية التالتة) + نقاط ولاء
        const rewards = Array.isArray(d.coupons) ? d.coupons.filter((c) => c && typeof c.token === 'string').slice(0, 3) : [];
        if (rewards.length) addCoupons(rewards);
        if (d.points && typeof d.points.s === 'string') store.set('mm.points', [...(store.get('mm.points', []) || []), d.points].slice(-60));
        setOrderDone({ number, rewards: rewards.map((c) => c.prize), points: Number(d.points?.p) || 0 });
        const items = (Array.isArray(d.items) ? d.items : []).filter((i) => i && typeof i.id === 'string').slice(0, 20).map((i) => ({ id: i.id.slice(0, 40), name: String(i.name || '').slice(0, 120) }));
        setMyOrders((list) => [{ number, status: d.status, date: new Date().toISOString(), total: Number(d.total) || 0, email: store.get('mm.address', {})?.email || '', items }, ...list.filter((o) => o.number !== number)].slice(0, 50));
        setBoxItems([]); setQtyMap({});
        const paying = store.get('mm.paying', null);
        if (paying?.coupon) dropCoupon(paying.coupon);
        if (paying?.gift) { store.set('mm.giftUsed', true); setGift(null); }
        store.set('mm.paying', null);
      })
      .catch(() => setOrderDone({ error: true }));
  }, []);
  const addManyToBox = (items) => {
    setBoxItems((prev) => {
      const have = new Set(prev.map((x) => x.id));
      const extra = items.map(sanitizeProduct).filter((x) => x && !have.has(x.id));
      return [...prev, ...extra].slice(0, BOX_MAX);
    });
    showToast(t('sets.added'));
  };

  // الشراء: بنفحص الرابط مرة ثانية قبل ما نفتحه (بس AliExpress)
  const buy = (p) => {
    const safe = sanitizeProduct(p);
    if (safe) window.open(safe.link, '_blank', 'noopener,noreferrer');
  };
  // شاهدتها مؤخراً (على الجهاز بس)
  const [history, setHistory] = useState(() => sanitizeList(store.get('mm.history', [])).slice(0, 40));
  useEffect(() => store.set('mm.history', history), [history]);
  const clearHistory = () => setHistory([]);
  const openProduct = (p) => {
    if (query && tab === 'store') logSearch({ t: 'c', q: query }, lang);
    setSelected(p);
    learn('view', p);
    const safe = sanitizeProduct(p);
    if (safe) setHistory((h) => [safe, ...h.filter((x) => x.id !== safe.id)].slice(0, 40));
    window.scrollTo?.({ top: 0 });
  };
  // رابط منتج من إعلان أو منشور (?p=ID): بيفتح المنتج مباشرة
  const deepPid = useRef((() => { try { return (new URLSearchParams(location.search).get('p') || '').slice(0, 40); } catch { return ''; } })());
  useEffect(() => {
    const id = deepPid.current;
    if (!id || !products.length) return;
    const hit = products.find((x) => String(x.id) === id);
    if (!hit) { if (moreParts) loadNextPart(); else deepPid.current = ''; return; } // بيدوّر بباقي أجزاء الكتالوج
    deepPid.current = '';
    try { history.replaceState(null, '', location.pathname); } catch { /* تجاهل */ }
    openProduct(hit);
  }, [products, moreParts]); // eslint-disable-line react-hooks/exhaustive-deps
  // طلبياتي (البيع المباشر): الأرقام محفوظة على الجهاز، والحالة بتنجاب من السيرفر
  const [myOrders, setMyOrders] = useState(() => (store.get('mm.orders', []) || []).filter((o) => o && typeof o.number === 'string').slice(0, 50));
  useEffect(() => store.set('mm.orders', myOrders), [myOrders]);
  useEffect(() => {
    if (!SHOP_LIVE) return undefined;
    // بنفحص الطلبيات اللي لسا ما وصلت: أول ما يفتح التطبيق، وكل 10 دقايق وهو مفتوح
    const check = () => {
      const open = myOrders.filter((o) => !['delivered', 'cancelled', 'refunded'].includes(o.status)).slice(0, 8);
      if (!open.length) return;
      const email = store.get('mm.address', {})?.email || '';
      Promise.all(open.map((o) => fetch(`${API_URL}/order-status?number=${encodeURIComponent(o.number)}&email=${encodeURIComponent(o.email || email)}`)
        .then((r) => (r.ok ? r.json() : null)).catch(() => null)))
        .then((res) => setMyOrders((list) => list.map((o) => {
          const i = open.findIndex((x) => x.number === o.number);
          return i >= 0 && res[i]?.status ? { ...o, status: String(res[i].status).slice(0, 20), tracking: String(res[i].tracking || '').slice(0, 60) } : o;
        })));
    };
    check();
    const id = setInterval(check, 10 * 60 * 1000);
    return () => clearInterval(id);
  }, [myOrders.length]);
  const go = (next) => { setSelected(null); setTab(next); window.scrollTo?.({ top: 0 }); };

  // ===== الإشعارات: تحديثات الطلبيات + نزول سعر على المفضلة (على الجهاز، بدون جمع بيانات) =====
  const [notes, setNotes] = useState(() => (store.get('mm.notes', []) || []).filter((n) => n && typeof n.id === 'string').slice(0, 40));
  useEffect(() => store.set('mm.notes', notes.slice(0, 40)), [notes]);
  const unread = notes.filter((n) => !n.read).length;
  // رقم على أيقونة التطبيق (زي تيمو) — بيشتغل على التلفونات اللي بتدعمه
  useEffect(() => {
    try { if (unread > 0) navigator.setAppBadge?.(unread); else navigator.clearAppBadge?.(); } catch { /* مش مدعوم */ }
  }, [unread]);
  const notify = useCallback((note) => {
    setNotes((list) => (list.some((n) => n.id === note.id) ? list : [{ ...note, at: new Date().toISOString(), read: false }, ...list].slice(0, 40)));
    // إشعار على التلفون (إذا الزبون سمح)
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        navigator.serviceWorker?.getRegistration?.().then((reg) => reg?.showNotification(note.title, { body: note.body, icon: './icons/icon-192.png', tag: note.id }));
      }
    } catch { /* مش مدعوم */ }
  }, []);
  // طلبية تغيّرت حالتها
  const lastStatus = useRef(store.get('mm.orderSeen', {}) || {});
  useEffect(() => {
    for (const o of myOrders) {
      const prev = lastStatus.current[o.number];
      if (prev && prev !== o.status && ['ordered', 'shipped', 'delivered', 'refunded', 'cancelled'].includes(o.status)) {
        notify({ id: `o-${o.number}-${o.status}`, kind: 'order', title: t(`note.order.${o.status}`), body: `#${o.number}${o.tracking ? ` · ${o.tracking}` : ''}` });
      }
      lastStatus.current[o.number] = o.status;
    }
    store.set('mm.orderSeen', lastStatus.current);
  }, [myOrders]);
  // سعر نزل على منتج بالمفضلة (5% وأكثر)
  useEffect(() => {
    if (!products.length || (!favItems.length && !boxItems.length)) return;
    const now = new Map(products.map((p) => [p.id, p]));
    const watched = [...boxItems, ...favItems.filter((f) => !boxItems.some((b) => b.id === f.id))];
    for (const f of watched) {
      const cur = now.get(f.id);
      if (cur && f.price > 0 && cur.price > 0 && cur.price <= f.price * 0.95) {
        notify({ id: `d-${f.id}-${cur.price}`, kind: 'drop', productId: f.id, title: t('note.drop'), body: `${nameOf(cur).slice(0, 60)} · ${fmtPrice(f.price, cur.currency)} → ${fmtPrice(cur.price, cur.currency)}` });
      }
    }
  }, [products.length]);

  const onUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    // بس صور، وحجم معقول (الصورة بتضل على الجهاز وما بتنرفع لأي مكان)
    if (!file || !file.type.startsWith('image/') || file.size > MAX_UPLOAD_MB * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = (ev) => { setUploadedImage(ev.target.result); showToast(t('toast.photo')); };
    reader.readAsDataURL(file);
  };

  const shownMessage = message || t('frame.defaultMessage');
  const visible = category === 'all' ? products : products.filter((p) => p.category === category);

  // =====================================================================
  // واجهات
  // =====================================================================
  // =====================================================================
  // الهيكل
  // =====================================================================
  // ربحك الصافي من السلة (عشان خصم العجلة ما ياكل ربحك) — undefined إذا في منتج ما بنعرف سعر مورّده
  const cartProfit = boxItems.every((p) => p.cost > 0)
    ? boxItems.reduce((x, p) => x + (p.price * (1 - PRICING.paypalPct / 100) - p.cost) * qtyOf(p), 0) - PRICING.paypalFixed
    : undefined;
  // محفظة كوبونات المكافآت (تسجيل يومي، دعوة صاحب) — الدفع بيختار أحسن كوبون لحاله
  const [wallet, setWallet] = useState(() => (store.get('mm.wallet', []) || []).filter(couponValid).slice(-10));
  const addCoupons = useCallback((list) => setWallet((w) => {
    const have = new Set(w.map((c) => c.token));
    const next = [...w, ...(list || []).filter((c) => couponValid(c) && !have.has(c.token))].filter(couponValid).slice(-10);
    store.set('mm.wallet', next);
    return next;
  }), []);
  const dropCoupon = useCallback((token) => {
    setWallet((w) => { const next = w.filter((c) => c.token !== token); store.set('mm.wallet', next); return next; });
    if (coupon?.token === token) saveCoupon(null);
  }, [coupon]);
  const pickCoupon = useCallback((subtotal) => {
    const all = [coupon, ...wallet].filter(couponValid);
    let best = null; let off = 0;
    for (const c of all) { const o = discountFor(prizeById(c.prize), subtotal, cartProfit); if (o > off) { best = c; off = o; } }
    return best || all.sort((a, b) => prizeById(a.prize).min - prizeById(b.prize).min)[0] || null;
  }, [coupon, wallet, cartProfit]);
  // هدية أول طلبية (بتنضاف للطلبية بـ 0.90 لما السلة توصل الحد الأدنى)
  const [gift, setGiftState] = useState(() => { const g = store.get('mm.gift', null); return g && typeof g.id === 'string' && g.product ? { ...g, product: sanitizeProduct(g.product) } : null; });
  const setGift = (g) => { store.set('mm.gift', g); setGiftState(g); };
  // البحث بالصورة: بنصغّر الصورة على التلفون (ما بتطلع الصورة الأصلية) والذكاء بيحكيلنا شو المنتج
  const [photoBusy, setPhotoBusy] = useState(false);
  const [voice, setVoice] = useState(''); // '' | 'rec' | 'busy'
  const voiceStop = useRef(null);
  const searchByVoice = async () => {
    if (voice === 'rec') { voiceStop.current?.(); return; }
    if (voice || !API_URL) return;
    try {
      const text = String(await recordVoice({ lang, onState: setVoice, stopRef: voiceStop }) || '').replace(/[<>"'`;{}]/g, '').trim().slice(0, 80);
      if (text) runSearch(text); else showToast(t('search.voiceFail'));
    } catch (e) { showToast(t(e?.message === 'limit' ? 'search.photoLimit' : e?.name === 'NotAllowedError' ? 'search.micDenied' : e?.message === 'nomic' ? 'search.noMic' : 'search.voiceFail')); }
    finally { setVoice(''); voiceStop.current = null; }
  };
  const searchByPhoto = async (file) => {
    if (!API_URL || !file || !/^image\//.test(file.type) || file.size > 25 * 1024 * 1024) return;
    setPhotoBusy(true);
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 512 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.8));
      const res = await fetch(`${API_URL}/image-search`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob });
      const d = await res.json().catch(() => ({}));
      const q = typeof d.query === 'string' ? d.query.replace(/[<>"'`;{}]/g, '').trim().slice(0, 80) : '';
      if (q) { setQueryInput(q); setQuery(q); setSelected(null); go('store'); }
      else showToast(t(d.error === 'limit' ? 'search.photoLimit' : 'search.photoFail'));
    } catch { showToast(t('search.photoFail')); }
    finally { setPhotoBusy(false); }
  };

  // سرعة صاروخ: وإنت لسا بتكتب، بنطلب أول صفحة نتايج بالخلفية (نفس الرابط بالضبط) —
  // لما تكبس "חיפוש" النتيجة بتكون جاهزة بمخزن التلفون وبتطلع فوراً
  useEffect(() => {
    const v = queryInput.trim().slice(0, 80);
    if (!API_URL || !searchOpen || v.length < 4) return undefined;
    const id = setTimeout(() => {
      const params = new URLSearchParams({ page: '1', lang, cat: category, to: shipTo });
      params.set('q', v);
      fetch(`${API_URL}/products?${params}`).catch(() => {});
    }, 900);
    return () => clearTimeout(id);
  }, [queryInput, searchOpen, lang, category, shipTo]);
  const ctx = { runSearch, t, lang, dir, BackIcon, fmtNum, fmtPrice, fmtDate, catalog, products, isDemo, nameOf, category, setCategory, favorites, favItems, setLang, toggleFavorite, buy, openProduct, go, fileRef, uploadedImage, message, setMessage, shownMessage, visible, setSelected, showToast, query, canInstall, install, currency, setCurrency, availableCurrencies, boxItems, inBox, toggleBox, removeFromBox, clearBox, addManyToBox, advisorWho, setAdvisorWho, qtyOf, setQty, addToCart, orderDone, history, clearHistory, myOrders, setMyOrders, coupon, saveCoupon, setPrizeOpen, shipTo, setShipTo, profileName, setProfileName, loadNextPart, moreParts, cartProfit, notes, setNotes, unread, wallet, addCoupons, pickCoupon, gift, setGift };

  const navItems = [
    { id: 'store', icon: Home },
    { id: SHOP ? 'rewards' : 'advisor', icon: SHOP ? Gift : Wand2 },
    { id: 'deals', icon: Flame, center: true },
    { id: 'box', icon: SHOP ? ShoppingCart : Gift, count: boxItems.length, label: SHOP ? 'shop.cart' : null },
    { id: 'account', icon: User }
  ];

  return (
    <AppCtx.Provider value={ctx}>
    <div dir={dir} lang={lang} className={`min-h-screen bg-[#FFF7F2] text-zinc-900 flex justify-center ${lang === 'he' ? 'font-[Heebo,Cairo,sans-serif]' : 'font-sans'}`}>
      <div className="w-full max-w-md md:max-w-2xl lg:max-w-5xl bg-[#FFF7F2] min-h-screen flex flex-col relative pb-24">
        {toast && (
          <div className="fixed top-20 inset-x-0 mx-auto z-50 bg-zinc-900/90 text-white font-bold px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-2 text-sm animate-toast w-[90%] max-w-md justify-center">
            <Sparkles className="w-4 h-4 shrink-0" /><span>{toast}</span>
          </div>
        )}

        {!selected && tab !== 'settings' && <header ref={headerRef} className="sticky top-0 z-40 bg-gradient-to-r from-orange-700 via-red-600 to-rose-700 px-3 pt-3 pb-3 space-y-2.5 shadow-md">
          <div className="flex items-center justify-between gap-2">
            <button className="flex items-center gap-2" onClick={() => { setQueryInput(''); go('store'); }}>
              <img src={SEASON_ICON} alt="" className="w-9 h-9 rounded-xl shadow" />
              <div className="text-start">
                <h1 className="text-base font-black text-white leading-tight">{t('app.name')}</h1>
                <p className="text-[10px] text-white/80">{t('app.tagline')}</p>
              </div>
            </button>
            <div className="flex items-center gap-1">
              <button onClick={() => go('settings')} aria-label={t('set.shipTo')} title={t('set.shipTo')}
                className="h-9 px-2 rounded-full bg-white/15 border border-white/30 text-white text-[11px] font-black flex items-center gap-1">
                <span className="text-lg leading-none">{flagOf(shipTo)}</span><span dir="ltr">{shipTo}</span>
              </button>
              <button onClick={() => go('favorites')} aria-label={t('nav.favorites')} className="relative p-2 text-white">
                <Heart className="w-6 h-6" />
                {favorites.length > 0 && (
                  <span className="absolute top-0.5 end-0.5 min-w-4 h-4 px-1 rounded-full bg-white text-rose-600 text-[10px] font-black flex items-center justify-center">{fmtNum(favorites.length)}</span>
                )}
              </button>
            </div>
          </div>
          {/* شريط البحث */}
          <form role="search" onSubmit={(e) => { e.preventDefault(); runSearch(queryInput); }}
            className="flex items-center gap-1 bg-white rounded-full p-1 ps-3.5 shadow">
            <Search className="w-4 h-4 text-zinc-400 shrink-0" />
            <input
              type="search"
              value={queryInput}
              maxLength={80}
              onChange={(e) => setQueryInput(e.target.value)}
              ref={searchInput}
              onKeyDown={(e) => { if (e.key === 'Escape') { setSearchOpen(false); e.currentTarget.blur(); } }}
              onFocus={() => { if (selected || tab !== 'store') go('store'); setSearchOpen(true); }}
              placeholder={t('search.placeholder')}
              aria-label={t('search.placeholder')}
              enterKeyHint="search"
              className="flex-1 bg-transparent py-1.5 text-sm text-zinc-900 outline-none placeholder:text-zinc-400 min-w-0"
            />
            {queryInput && (
              <button type="button" aria-label={t('search.clear')} onClick={() => { setQueryInput(''); setQuery(''); }} className="p-1 text-zinc-400">
                <X className="w-4 h-4" />
              </button>
            )}
            {API_URL && (
              <button type="button" aria-label={t('search.byVoice')} onClick={searchByVoice} data-voice
                className={`p-1.5 ${voice === 'rec' ? 'text-rose-600 animate-pulse' : voice === 'busy' ? 'text-orange-600 animate-pulse' : 'text-zinc-500'}`}>
                {voice === 'rec' ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-5 h-5" />}
              </button>
            )}
            {API_URL && (
              <label aria-label={t('search.byPhoto')} className={`p-1.5 text-zinc-500 cursor-pointer ${photoBusy ? 'animate-pulse text-orange-600' : ''}`}>
                <Camera className="w-5 h-5" />
                <input type="file" accept="image/*" className="hidden" disabled={photoBusy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) searchByPhoto(f); }} />
              </label>
            )}
            <button type="submit" className="shrink-0 rounded-full bg-gradient-to-r from-orange-600 to-rose-600 text-white text-xs font-black px-4 py-2">
              {t('search.button')}
            </button>
          </form>
          {/* أقسام المتجر */}
          <div className="flex gap-4 overflow-x-auto no-scrollbar -mb-1">
            {['all', 'foryou', 'best', ...CATEGORY_IDS].map((id) => (
              <button key={id} onClick={() => { setCategory(id); go('store'); }}
                className={`shrink-0 pb-1 text-[13px] whitespace-nowrap border-b-2 transition ${category === id && tab === 'store' && !selected ? 'text-white font-black border-white' : 'text-white/75 font-bold border-transparent'}`}>
                {t(`cat.${id}`)}
              </button>
            ))}
          </div>
        </header>}
        {voice && (
          <div className="fixed inset-x-0 z-[65] flex justify-center px-4" style={{ top: (headerRef.current?.getBoundingClientRect().bottom || 120) + 8 }}>
            <button type="button" onClick={searchByVoice} className="flex items-center gap-3 rounded-full bg-zinc-900/95 text-white px-5 py-3 shadow-xl">
              <span className={`w-3 h-3 rounded-full ${voice === 'rec' ? 'bg-rose-500 animate-ping' : 'bg-orange-400 animate-pulse'}`} />
              <span className="text-sm font-black">{t(voice === 'rec' ? 'search.listening' : 'search.understanding')}</span>
              {voice === 'rec' && <span className="text-xs text-white/70">{t('search.tapStop')}</span>}
            </button>
          </div>
        )}
        {searchOpen && !selected && tab === 'store' && (
          <SearchOverlay top={(headerRef.current?.getBoundingClientRect().bottom || 120)} typed={queryInput} onPick={runSearch} onClose={() => { setSearchOpen(false); searchInput.current?.blur(); }} />
        )}

        {welcome && (
          <div className="fixed inset-0 z-[70] bg-gradient-to-b from-orange-400 via-rose-500 to-fuchsia-700 flex flex-col items-center justify-center p-6 text-white text-center animate-fadeIn">
            <img src={SEASON_ICON} alt="" className="w-28 h-28 rounded-[2rem] shadow-2xl animate-popIn" />
            <h2 className="mt-5 text-2xl font-black">{t('welcome.title')}</h2>
            <p className="mt-1 text-sm text-white/90 max-w-xs">{t('welcome.subtitle')}</p>
            <p className="mt-7 text-base font-black">{t('welcome.ask')}</p>
            <div className="mt-3 grid grid-cols-2 gap-2.5 w-full max-w-xs">
              {[['her', '💝'], ['kids', '🧸'], ['photo', '📸'], ['home', '🏡']].map(([k, emoji]) => (
                <button key={k} onClick={() => closeWelcome(k)} className="bg-white text-zinc-900 rounded-2xl py-3.5 font-black text-sm shadow-lg active:scale-95 transition">
                  <span className="block text-2xl mb-0.5">{emoji}</span>{t(`advisor.${k}`)}
                </button>
              ))}
            </div>
            <button onClick={() => closeWelcome(null)} className="mt-5 text-sm font-bold text-white/90 underline underline-offset-4">{t('welcome.skip')}</button>
            <p className="mt-6 text-[11px] text-white/80">{t(SHOP ? 'shop.trust' : 'welcome.trust')}</p>
          </div>
        )}

        {prizeOpen && <PrizeWheelModal />}

        {nudge && !welcome && !prizeOpen && (
          <div className="fixed bottom-[76px] inset-x-0 mx-auto z-50 w-[94%] max-w-sm bg-white rounded-2xl shadow-2xl border border-zinc-100 p-3 flex items-center gap-3 animate-popIn">
            <img src="./icons/logo.svg" alt="" className="w-12 h-12 rounded-xl shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-black text-zinc-900">{t('nudge.title')}</p>
              <p className="text-[11px] text-zinc-500 leading-snug">{t('nudge.text')}</p>
            </div>
            <div className="flex flex-col gap-1 shrink-0">
              <button onClick={() => { if (canInstall) install(); else go('account'); closeNudge(); }} className="px-3 py-1.5 rounded-full bg-gradient-to-r from-orange-600 to-rose-600 text-white text-xs font-black">{t('install.button')}</button>
              <button onClick={closeNudge} className="text-[11px] text-zinc-500">{t('nudge.later')}</button>
            </div>
          </div>
        )}

        <input ref={fileRef} type="file" accept="image/*" onChange={onUpload} className="hidden" />

        <main className="flex-1">
          {selected ? <ProductDetail p={selected} /> : (
            <>
              {tab === 'store' && <StoreTab />}
              {tab === 'deals' && <DealsTab />}
              {tab === 'account' && <AccountTab />}
              {tab === 'advisor' && <AdvisorTab />}
              {tab === 'rewards' && <RewardsTab />}
              {tab === 'under' && <UnderTab />}
              {tab === 'discover' && <DiscoverTab />}
              {tab === 'help' && <HelpTab />}
              {tab === 'favorites' && <FavoritesTab />}
              {tab === 'settings' && <SettingsTab />}
              {tab === 'box' && <GiftBoxTab />}
              {tab === 'checkout' && <CheckoutTab />}
              {tab === 'history' && <HistoryTab />}
              {tab === 'myorders' && <MyOrdersTab />}
              {tab === 'notes' && <NotesTab />}
              {tab === 'done' && <OrderDoneTab />}
            </>
          )}
        </main>

        {!SHOP && <p className="px-4 pt-3 text-center text-[10px] text-zinc-400">{t('disclosure')}</p>}
        <p className="px-4 pb-3 pt-1 text-center text-[10px] text-zinc-500 space-x-3 rtl:space-x-reverse">
          <a href="./about.html" className="underline">{t('footer.about')}</a>
          <a href="./privacy.html" className="underline">{t('footer.privacy')}</a>
        </p>

        {!selected && <nav className="fixed bottom-0 inset-x-0 mx-auto w-full max-w-md md:max-w-2xl lg:max-w-5xl bg-white/95 backdrop-blur-xl border-t border-zinc-200 px-2 py-2 z-40">
          <div className="grid grid-cols-5 gap-1">
            {navItems.map(({ id, icon: Icon, count, center, label }) => {
              const active = !selected && tab === id;
              if (center) {
                return (
                  <button key={id} onClick={() => go(id)} className="flex items-center justify-center">
                    <span className={`px-3 py-2 rounded-full bg-gradient-to-r from-orange-600 to-rose-600 text-white text-[11px] font-black flex items-center gap-1 shadow-md shadow-rose-500/30 ${active ? 'ring-2 ring-offset-2 ring-rose-400' : ''}`}>
                      <Icon className="w-4 h-4" />{t(`nav.${id}`)}
                    </span>
                  </button>
                );
              }
              return (
                <button key={id} onClick={() => go(id)}
                  className={`relative flex flex-col items-center justify-center py-1.5 rounded-2xl transition ${active ? 'text-rose-600' : 'text-zinc-500'}`}>
                  <Icon className="w-5 h-5" />
                  <span className="text-[10px] font-bold mt-1 leading-tight text-center max-w-full truncate px-0.5">{t(label || `nav.${id}`)}</span>
                  {count > 0 && (
                    <span className="absolute top-0.5 end-1/4 min-w-4 h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center">{fmtNum(count)}</span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>}
      </div>
    </div>
    </AppCtx.Provider>
  );
}
