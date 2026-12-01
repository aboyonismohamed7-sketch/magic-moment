import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Sparkles, Gift, Heart, Star, Upload, Scan, Wand2, Settings, ChevronRight, ChevronLeft,
  ExternalLink, ShieldCheck, Volume2, Pause, Lock, Users, Check, Globe, LogOut, Clock,
  TrendingUp, Package, Film, AlertTriangle, Loader2, Trash2, Search, X, Play, Percent,
  ShoppingCart, Smartphone, Download
} from 'lucide-react';
import { LANGS, translate } from './i18n.js';
import { sanitizeList, sanitizeProduct, sha256 } from './security.js';

// =====================================================================
// إعدادات عامة
// =====================================================================
const APP_VERSION = '3.0.0';
// بصمة الرمز السري (SHA-256) — الرمز نفسه مش مكتوب بالتطبيق. بتنحسب من ADMIN_PIN بـ GitHub Secrets.
// القيمة الافتراضية = بصمة 2468 (لازم تغيّرها بإضافة ADMIN_PIN)
const DEFAULT_PIN_HASH = 'a1fb4e703a9ef1fa4936801721ff285a97ac85330856674412e054892afe6972';
const ADMIN_PIN_HASH = import.meta.env.VITE_ADMIN_PIN_HASH || DEFAULT_PIN_HASH;
const MAX_PIN_TRIES = 5;
const LOCK_MINUTES = 15;
// رابط خدمة البحث المباشر (اختياري). بدونه التطبيق بيشتغل بالمنتجات اللي جابها الفريق
const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const PAGE_SIZE = 20;
const MAX_UPLOAD_MB = 10;
// الموظفات (عشان العربي والعبري يطلعوا بصيغة المؤنث الصحيحة)
const FEMALE_EMPLOYEES = ['curator', 'translator', 'publisher'];
const CATEGORY_IDS = ['cameras', 'printers', 'frames', 'girls', 'accessories'];

// تخزين آمن (المتصفح ممكن يمنع localStorage)
const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* تجاهل */ }
  }
};

// جلسة الإدارة بتنتهي لما يتسكّر المتصفح
const session = {
  get(key) { try { return sessionStorage.getItem(key) === '1'; } catch { return false; } },
  set(key, on) { try { on ? sessionStorage.setItem(key, '1') : sessionStorage.removeItem(key); } catch { /* تجاهل */ } }
};

const detectLang = () => {
  const saved = store.get('mm.lang', null);
  if (saved && LANGS[saved]) return saved;
  const nav = (typeof navigator !== 'undefined' && navigator.language) || 'ar';
  if (nav.startsWith('he') || nav.startsWith('iw')) return 'he';
  if (nav.startsWith('en')) return 'en';
  return 'ar';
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

// صورة المنتج الحقيقية مع بديل آمن
const ProductImage = ({ product, index = 0, className = 'w-28 h-28', alt }) => {
  const src = product.images?.[index];
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (src && !failed) {
    return (
      <img
        src={src}
        alt={alt}
        loading="lazy"
        draggable={false}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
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
      <span className="flex items-center gap-1 text-xs text-amber-400 font-bold">
        <Star className="w-3.5 h-3.5 fill-amber-400" />
        <span>{fmtNum(product.rating, 1)}</span>
      </span>
    );
  }
  if (product.positiveRate) {
    return <span className="text-[11px] text-emerald-400 font-bold">{t('product.positive', { n: fmtNum(product.positiveRate, 0) })}</span>;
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
  const { t, lang, dir, BackIcon, fmtNum, fmtPrice, fmtDate, catalog, products, isDemo, nameOf, category, setCategory, favorites, admin, setAdmin, setLang, toggleFavorite, buy, openProduct, go, fileRef, uploadedImage, message, setMessage, shownMessage, visible, setSelected, teamStatus, showToast, favItems, query, canInstall, install } = useApp();
    const [imgIndex, setImgIndex] = useState(0);
    const [videoIndex, setVideoIndex] = useState(0);
    const off = discountOf(p);
    const fav = favorites.includes(p.id);
    const hasImages = p.images?.length > 0;

    return (
      <div className="p-4 md:p-6 space-y-5 animate-fadeIn">
        <button onClick={() => setSelected(null)} className="flex items-center gap-1.5 text-sm text-zinc-400 hover:text-amber-400 font-semibold">
          <BackIcon className="w-4 h-4" />
          <span>{t('product.back')}</span>
        </button>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            {/* الصور الحقيقية */}
            <div className="rounded-3xl bg-white p-3 flex items-center justify-center min-h-[280px] relative">
              <ProductImage product={p} index={imgIndex} alt={nameOf(p)} className="w-full h-72" />
              {isDemo && (
                <span className="absolute top-3 start-3 text-[10px] font-bold bg-zinc-900 text-amber-300 px-2 py-0.5 rounded-full">{t('product.demo')}</span>
              )}
            </div>
            {hasImages ? (
              <div className="flex gap-2 overflow-x-auto no-scrollbar">
                {p.images.map((src, i) => (
                  <button key={src} onClick={() => setImgIndex(i)}
                    className={`shrink-0 w-16 h-16 rounded-xl bg-white p-1 border-2 ${i === imgIndex ? 'border-amber-400' : 'border-transparent'}`}>
                    <img src={src} alt="" referrerPolicy="no-referrer" className="w-full h-full object-contain" />
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-zinc-500">{t('product.noPhotos')}</p>
            )}

            {/* الفيديوهات الخيالية */}
            <div className="bg-gradient-to-r from-purple-950/50 to-zinc-900 border border-purple-500/30 rounded-2xl p-3 space-y-3">
              <div className="flex gap-2">
                {[0, 1].map((i) => (
                  <button key={i} onClick={() => setVideoIndex(i)}
                    className={`flex-1 text-xs font-bold py-2 rounded-xl border flex items-center justify-center gap-1.5 ${videoIndex === i ? 'bg-purple-500/25 border-purple-400 text-purple-100' : 'border-zinc-800 text-zinc-400'}`}>
                    <Film className="w-3.5 h-3.5" />
                    {t(i === 0 ? 'product.video1' : 'product.video2')}
                  </button>
                ))}
              </div>
              {p.videos?.[videoIndex] ? (
                <>
                  <video key={p.videos[videoIndex]} src={`./${p.videos[videoIndex]}`} autoPlay muted loop playsInline controls
                    className="w-full rounded-xl bg-black aspect-video object-cover" />
                  <p className="text-[10px] text-purple-200/80">{t('product.aiNote')}</p>
                </>
              ) : (
                <div className="aspect-video rounded-xl bg-black/40 flex flex-col items-center justify-center gap-2 text-zinc-400">
                  <Loader2 className="w-6 h-6 animate-spin text-purple-400" />
                  <span className="text-xs">{t('product.noVideo')}</span>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-bold text-purple-400">{t(`cat.${p.category}`)}</span>
                <Stars product={p} t={t} fmtNum={fmtNum} />
              </div>
              <h2 className="text-xl md:text-2xl font-black text-white leading-snug">{nameOf(p)}</h2>
              {p.sales > 0 && <p className="text-xs text-zinc-400 mt-1">{t('product.sold', { n: fmtNum(p.sales) })}</p>}
            </div>

            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-1">
              <div className="flex items-end gap-3 flex-wrap">
                <span className="text-3xl font-black text-amber-400">{fmtPrice(p.price, p.currency)}</span>
                {off > 0 && (
                  <>
                    <span className="text-sm text-zinc-500 line-through">{fmtPrice(p.originalPrice, p.currency)}</span>
                    <span className="text-xs font-black bg-rose-500 text-white px-2 py-0.5 rounded-full">{t('product.discount', { n: fmtNum(off) })}</span>
                  </>
                )}
              </div>
              <p className="text-[11px] text-zinc-500">{t('product.priceNote')}</p>
              {admin && (
                <p className="text-xs font-bold text-emerald-400 pt-1">
                  {t('admin.commission')}: {fmtPrice(p.price * p.commissionRate, p.currency)} • {t('admin.rate', { n: fmtNum(p.commissionRate * 100, 1) })}
                </p>
              )}
            </div>

            <button onClick={() => buy(p)}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 text-black font-black text-base shadow-xl shadow-amber-500/20 flex items-center justify-center gap-2 active:scale-[0.98] transition">
              <ExternalLink className="w-5 h-5" />
              <span>{t('product.buyOn')}</span>
            </button>
            <button onClick={() => toggleFavorite(p)}
              className="w-full py-3 rounded-2xl bg-zinc-900 border border-zinc-700 hover:border-amber-500/50 text-zinc-200 font-bold text-sm flex items-center justify-center gap-2">
              <Heart className={`w-4 h-4 ${fav ? 'fill-rose-500 text-rose-500' : 'text-rose-400'}`} />
              <span>{t(fav ? 'product.saved' : 'product.save')}</span>
            </button>

            <div className="flex items-start gap-2 text-[11px] text-zinc-400 bg-zinc-900/70 border border-zinc-800 rounded-xl p-3">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{t('product.secure')}</span>
            </div>

            {/* معاينة الصورة داخل برواز ثلاثي الأبعاد */}
            {(p.category === 'frames' || p.category === 'cameras' || p.category === 'printers') && (
              <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-300">{t('product.preview3d')}</span>
                  <button onClick={() => fileRef.current?.click()}
                    className="text-xs bg-amber-500/20 text-amber-300 border border-amber-500/40 px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{t('product.upload')}</span>
                  </button>
                </div>
                <Frame3D
                  t={t}
                  front={uploadedImage
                    ? <img src={uploadedImage} alt="" draggable={false} className="w-full h-full object-cover" />
                    : <div className="w-full h-full flex flex-col items-center justify-center text-center p-3 bg-gradient-to-br from-purple-700 via-pink-600 to-amber-500">
                        <span className="text-4xl mb-2">📸✨</span>
                        <p className="font-black text-white text-sm drop-shadow">{t('frame.memory')}</p>
                      </div>}
                  back={<div className="space-y-2">
                    <Lock className="w-5 h-5 text-amber-400 mx-auto" />
                    <p className="text-[11px] text-amber-200/80 font-bold">{t('frame.message')}</p>
                    <p className="text-xs text-amber-100 leading-relaxed">{shownMessage}</p>
                  </div>}
                />
                <textarea rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t('frame.messagePlaceholder')}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-2.5 text-xs text-zinc-200 outline-none focus:border-amber-400" />
              </div>
            )}
          </div>
        </div>
      </div>
    );
}

function ProductCard({ p }) {
  const { t, fmtNum, fmtPrice, favorites, admin, toggleFavorite, buy, openProduct, nameOf } = useApp();
  const off = discountOf(p);
  const fav = favorites.includes(p.id);
  return (
    <Tilt3D className="rounded-2xl" max={6}>
      <div
        onClick={() => openProduct(p)}
        className="group h-full bg-zinc-900/80 border border-zinc-800/90 hover:border-amber-500/50 rounded-2xl overflow-hidden flex flex-col cursor-pointer relative preserve-3d"
      >
        <div className="relative aspect-square bg-white flex items-center justify-center">
          <ProductImage product={p} alt={nameOf(p)} className="w-full h-full !rounded-none" />
          {off > 0 && (
            <span className="absolute top-2 start-2 text-[10px] font-black bg-rose-500 text-white px-1.5 py-0.5 rounded-md" dir="ltr">-{fmtNum(off)}%</span>
          )}
          {p.videos?.length > 0 && (
            <span className="absolute bottom-2 start-2 flex items-center gap-0.5 text-[9px] font-bold bg-black/70 text-purple-200 px-1.5 py-0.5 rounded-full">
              <Film className="w-3 h-3" /> AI
            </span>
          )}
          <button
            type="button"
            aria-label={t('product.save')}
            onClick={(e) => { e.stopPropagation(); toggleFavorite(p); }}
            className="absolute top-2 end-2 p-1.5 rounded-full bg-black/40"
          >
            <Heart className={`w-3.5 h-3.5 ${fav ? 'fill-rose-500 text-rose-500' : 'text-white'}`} />
          </button>
        </div>
        <div className="p-2.5 flex flex-col gap-1 flex-1">
          <h3 className="text-[12px] font-bold text-zinc-100 line-clamp-2 leading-snug min-h-[2.4em]">{nameOf(p)}</h3>
          <div className="flex items-center justify-between gap-1">
            <Stars product={p} t={t} fmtNum={fmtNum} compact />
            {p.sales > 0 && <span className="text-[10px] text-zinc-500 truncate">{t('product.sold', { n: fmtNum(p.sales) })}</span>}
          </div>
          <div className="mt-auto flex items-end justify-between gap-1 pt-1">
            <div className="min-w-0">
              <span className="block text-[15px] font-black text-amber-400 leading-tight">{fmtPrice(p.price, p.currency)}</span>
              {off > 0 && <span className="block text-[10px] text-zinc-500 line-through">{fmtPrice(p.originalPrice, p.currency)}</span>}
              {admin && <span className="block text-[9px] font-bold text-emerald-400">+{fmtPrice(p.price * p.commissionRate, p.currency)}</span>}
            </div>
            <button
              type="button"
              aria-label={t('product.buy')}
              onClick={(e) => { e.stopPropagation(); buy(p); }}
              className="shrink-0 w-8 h-8 rounded-xl bg-amber-400 hover:bg-amber-300 text-black flex items-center justify-center"
            >
              <ShoppingCart className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </Tilt3D>
  );
}

// فيديو قصير (ريلز) لمنتج: إذا إله فيديو بيشتغل، وإلا صورته بحركة سينمائية
function ReelCard({ p }) {
  const { fmtPrice, openProduct, nameOf } = useApp();
  const video = p.videos?.[0];
  return (
    <button onClick={() => openProduct(p)} className="relative shrink-0 w-32 aspect-[9/16] rounded-2xl overflow-hidden bg-zinc-900 border border-purple-500/30 text-start">
      {video ? (
        <video src={`./${video}`} autoPlay muted loop playsInline preload="metadata" className="absolute inset-0 w-full h-full object-cover" />
      ) : (
        <div className="absolute inset-0 bg-white">
          <ProductImage product={p} alt={nameOf(p)} className="w-full h-full !rounded-none animate-kenburns" />
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
      {video && <Play className="absolute top-2 end-2 w-4 h-4 text-white fill-white/80" />}
      <div className="absolute bottom-0 inset-x-0 p-2 space-y-0.5">
        <p className="text-[10px] font-bold text-white line-clamp-2 leading-tight">{nameOf(p)}</p>
        <p className="text-xs font-black text-amber-300">{fmtPrice(p.price, p.currency)}</p>
      </div>
    </button>
  );
}

function DealCard({ p }) {
  const { fmtNum, fmtPrice, openProduct, nameOf } = useApp();
  return (
    <button onClick={() => openProduct(p)} className="shrink-0 w-28 rounded-2xl overflow-hidden bg-zinc-900 border border-rose-500/30 text-start">
      <div className="relative aspect-square bg-white">
        <ProductImage product={p} alt={nameOf(p)} className="w-full h-full !rounded-none" />
        <span className="absolute top-1.5 start-1.5 text-[10px] font-black bg-rose-500 text-white px-1.5 py-0.5 rounded-md" dir="ltr">-{fmtNum(discountOf(p))}%</span>
      </div>
      <div className="p-2">
        <p className="text-[13px] font-black text-amber-400 leading-tight">{fmtPrice(p.price, p.currency)}</p>
        <p className="text-[10px] text-zinc-500 line-through">{fmtPrice(p.originalPrice, p.currency)}</p>
      </div>
    </button>
  );
}

function SectionTitle({ icon: Icon, children, color = 'text-amber-400' }) {
  return (
    <h2 className="text-sm font-black text-white flex items-center gap-1.5 px-4">
      <Icon className={`w-4 h-4 ${color}`} />
      <span>{children}</span>
    </h2>
  );
}

function StoreTab() {
  const { t, fmtNum, catalog, products, category, setCategory, query, lang, nameOf, canInstall, install } = useApp();
  const [extra, setExtra] = useState([]);      // منتجات إضافية من البحث المباشر
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [localCount, setLocalCount] = useState(PAGE_SIZE);
  const sentinel = useRef(null);
  const q = query.trim();

  // البحث المحلي: بيدوّر بأسماء المنتج باللغات الثلاث
  const localMatches = useMemo(() => {
    const needle = q.toLowerCase();
    return products.filter((p) =>
      (category === 'all' || p.category === category) &&
      (!needle || Object.values(p.names).some((n) => n.toLowerCase().includes(needle))));
  }, [products, category, q]);

  // كل ما تغيّر البحث أو القسم أو اللغة، بنبلّش من الأول
  useEffect(() => { setExtra([]); setPage(0); setHasMore(Boolean(API_URL)); setLocalCount(PAGE_SIZE); }, [q, category, lang]);

  const loadMore = useCallback(async () => {
    if (localCount < localMatches.length) { setLocalCount((c) => c + PAGE_SIZE); return; }
    if (!API_URL || loading || !hasMore) return;
    setLoading(true);
    try {
      const next = page + 1;
      const params = new URLSearchParams({ page: String(next), lang, cat: category });
      if (q) params.set('q', q);
      const res = await fetch(`${API_URL}/products?${params}`);
      if (!res.ok) throw new Error('api');
      const data = await res.json();
      const clean = sanitizeList(data.products);
      setExtra((prev) => {
        const seen = new Set([...products.map((p) => p.id), ...prev.map((p) => p.id)]);
        return [...prev, ...clean.filter((p) => !seen.has(p.id))];
      });
      setPage(next);
      setHasMore(Boolean(data.hasMore) && clean.length > 0);
    } catch {
      setHasMore(false);
    } finally {
      setLoading(false);
    }
  }, [localCount, localMatches.length, loading, hasMore, page, lang, category, q, products]);

  // تحميل تلقائي لما توصل لآخر الصفحة (تمرير بلا نهاية)
  useEffect(() => {
    const el = sentinel.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => { if (entries[0].isIntersecting) loadMore(); }, { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore]);

  const grid = [...localMatches.slice(0, localCount), ...extra];
  const reels = [...products.filter((p) => p.videos?.length), ...products.filter((p) => !p.videos?.length)].slice(0, 12);
  const deals = [...products].filter((p) => discountOf(p) > 0).sort((a, b) => discountOf(b) - discountOf(a)).slice(0, 12);
  const finished = !loading && (!API_URL || !hasMore) && localCount >= localMatches.length;

  return (
    <div className="py-4 space-y-5">
      {canInstall && !q && (
        <div className="mx-4 rounded-2xl bg-gradient-to-r from-amber-500/20 to-purple-500/20 border border-amber-500/40 p-3 flex items-center gap-3">
          <Smartphone className="w-6 h-6 text-amber-300 shrink-0" />
          <p className="flex-1 text-xs font-bold text-zinc-100">{t('install.title')}</p>
          <button onClick={install} className="px-3 py-1.5 rounded-xl bg-amber-400 text-black text-xs font-black">{t('install.button')}</button>
        </div>
      )}

      {!q && reels.length > 0 && (
        <section className="space-y-2">
          <SectionTitle icon={Film} color="text-purple-400">{t('home.videos')}</SectionTitle>
          <div className="flex gap-3 overflow-x-auto no-scrollbar px-4">
            {reels.map((p) => <ReelCard key={p.id} p={p} />)}
          </div>
        </section>
      )}

      {!q && deals.length > 0 && (
        <section className="space-y-2">
          <SectionTitle icon={Percent} color="text-rose-400">{t('home.deals')}</SectionTitle>
          <div className="flex gap-3 overflow-x-auto no-scrollbar px-4">
            {deals.map((p) => <DealCard key={p.id} p={p} />)}
          </div>
        </section>
      )}

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar px-4">
        {['all', ...CATEGORY_IDS].map((id) => (
          <button key={id} onClick={() => setCategory(id)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition ${category === id ? 'bg-amber-400 text-black border-amber-400' : 'bg-zinc-900 text-zinc-300 border-zinc-800'}`}>
            {t(`cat.${id}`)}
          </button>
        ))}
      </div>

      <section className="space-y-2">
        <SectionTitle icon={q ? Search : TrendingUp}>
          {q ? t('search.results', { n: fmtNum(grid.length) }) : t('home.forYou')}
        </SectionTitle>
        {!catalog ? (
          <p className="text-center text-sm text-zinc-400 py-10">{t('common.loading')}</p>
        ) : grid.length === 0 && !loading ? (
          <div className="mx-4 bg-zinc-900/60 border border-zinc-800 rounded-3xl p-8 text-center space-y-2">
            <Package className="w-10 h-10 text-zinc-600 mx-auto" />
            <p className="text-sm text-zinc-300">{q ? t('search.none') : t('store.emptyCategory')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 px-4">
            {grid.map((p) => <ProductCard key={p.id} p={p} />)}
          </div>
        )}
        <div ref={sentinel} className="h-8" />
        {loading && <p className="text-center text-xs text-zinc-400 flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />{t('home.loadingMore')}</p>}
        {finished && grid.length > 0 && <p className="text-center text-[11px] text-zinc-500">{t('home.end')}</p>}
      </section>
    </div>
  );
}

function MagicTab() {
  const { t, lang, dir, BackIcon, fmtNum, fmtPrice, fmtDate, catalog, products, isDemo, nameOf, category, setCategory, favorites, admin, setAdmin, setLang, toggleFavorite, buy, openProduct, go, fileRef, uploadedImage, message, setMessage, shownMessage, visible, setSelected, teamStatus, showToast, favItems, query, canInstall, install } = useApp();
    const [scanning, setScanning] = useState(false);
    const [unlocked, setUnlocked] = useState(false);
    return (
      <div className="p-4 md:p-6 space-y-5">
        <div className="text-center space-y-1.5">
          <h2 className="text-xl font-black text-white">{t('magic.title')}</h2>
          <p className="text-xs text-zinc-400">{t('magic.subtitle')}</p>
        </div>
        <div className="relative mx-auto max-w-sm rounded-3xl overflow-hidden border-2 border-amber-500/40 bg-zinc-950 aspect-[3/4] flex flex-col items-center justify-center p-6">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-purple-900/25 via-zinc-950 to-black" />
          {['top-5 left-5 border-t-2 border-l-2 rounded-tl-lg', 'top-5 right-5 border-t-2 border-r-2 rounded-tr-lg', 'bottom-5 left-5 border-b-2 border-l-2 rounded-bl-lg', 'bottom-5 right-5 border-b-2 border-r-2 rounded-br-lg']
            .map((c) => <div key={c} className={`absolute w-8 h-8 border-amber-400 ${c}`} />)}
          {scanning && <div className="absolute left-4 right-4 h-1 bg-gradient-to-r from-transparent via-amber-400 to-transparent shadow-[0_0_15px_#fbbf24] z-30 animate-scan" />}

          <div className="relative z-20" style={{ perspective: '800px' }}>
            <div className={`relative w-60 h-72 rounded-2xl p-3 bg-gradient-to-b from-amber-300 via-amber-500 to-amber-700 shadow-2xl preserve-3d ${unlocked ? 'ring-4 ring-purple-500/60' : ''}`}
              style={unlocked ? { animation: 'arRise 900ms cubic-bezier(.2,.8,.2,1) both' } : { transform: 'rotateX(62deg) translateY(40px) scale(.9)', transition: 'transform 700ms' }}>
              <div className="w-full h-full rounded-xl relative flex flex-col items-center justify-center text-center p-4 preserve-3d"
                style={{ background: unlocked ? 'linear-gradient(135deg, #4c1d95 0%, #be185d 50%, #d97706 100%)' : 'linear-gradient(135deg, #27272a 0%, #18181b 100%)' }}>
                {uploadedImage && !unlocked && <img src={uploadedImage} alt="" className="absolute inset-0 w-full h-full object-cover rounded-xl opacity-80" />}
                {!unlocked ? (
                  <div className="space-y-2 relative">
                    <span className="text-4xl block">🖼️</span>
                    <p className="text-sm font-bold text-zinc-100">{t('magic.static')}</p>
                    <p className="text-[11px] text-zinc-300">{t('magic.hint')}</p>
                  </div>
                ) : (
                  <div className="space-y-3 preserve-3d animate-popOut">
                    <div className="w-14 h-14 mx-auto rounded-full bg-white/20 flex items-center justify-center shadow-[0_0_25px_rgba(251,191,36,0.6)]">
                      <Volume2 className="w-7 h-7 text-amber-300" />
                    </div>
                    <span className="inline-block text-[10px] bg-black/50 text-amber-300 px-2.5 py-0.5 rounded-full font-bold">{t('magic.playing')}</span>
                    <p className="text-sm font-black text-white leading-snug">“{shownMessage}”</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="relative z-30 mt-6">
            {!unlocked ? (
              <button disabled={scanning}
                onClick={() => { setScanning(true); setTimeout(() => { setScanning(false); setUnlocked(true); }, 1600); }}
                className="px-6 py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-purple-500 text-black font-black text-xs flex items-center gap-2">
                <Scan className="w-4 h-4" /><span>{scanning ? t('magic.scanning') : t('magic.scan')}</span>
              </button>
            ) : (
              <button onClick={() => setUnlocked(false)}
                className="px-5 py-2.5 rounded-2xl bg-zinc-900/90 border border-zinc-700 text-zinc-200 font-bold text-xs flex items-center gap-1.5">
                <Pause className="w-3.5 h-3.5 text-amber-400" /><span>{t('magic.again')}</span>
              </button>
            )}
          </div>
        </div>
        <div className="max-w-sm mx-auto space-y-2">
          <button onClick={() => fileRef.current?.click()}
            className="w-full text-xs bg-amber-500/20 text-amber-300 border border-amber-500/40 px-3 py-2.5 rounded-xl font-bold flex items-center justify-center gap-1.5">
            <Upload className="w-3.5 h-3.5" /><span>{t('product.upload')}</span>
          </button>
          <textarea rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t('frame.messagePlaceholder')}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 text-xs text-zinc-200 outline-none focus:border-amber-400" />
        </div>
      </div>
    );
}

function AdvisorTab() {
  const { t, lang, dir, BackIcon, fmtNum, fmtPrice, fmtDate, catalog, products, isDemo, nameOf, category, setCategory, favorites, admin, setAdmin, setLang, toggleFavorite, buy, openProduct, go, fileRef, uploadedImage, message, setMessage, shownMessage, visible, setSelected, teamStatus, showToast, favItems, query, canInstall, install } = useApp();
    const [who, setWho] = useState('her');
    const [budget, setBudget] = useState(400);
    const map = { her: ['girls', 'frames', 'cameras', 'printers'], kids: ['cameras', 'printers', 'accessories'], photo: ['cameras', 'printers', 'accessories'], home: ['frames', 'printers'] };
    const results = products
      .filter((p) => map[who].includes(p.category) && p.price <= budget)
      .sort((a, b) => (b.sales || 0) - (a.sales || 0))
      .slice(0, 9);
    return (
      <div className="p-4 md:p-6 space-y-5">
        <div className="bg-gradient-to-r from-purple-950/60 to-zinc-900 border border-purple-500/30 rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-400/40 flex items-center justify-center shrink-0">
            <Wand2 className="w-5 h-5 text-purple-300" />
          </div>
          <div>
            <h2 className="text-sm font-black text-white">{t('advisor.title')}</h2>
            <p className="text-[11px] text-zinc-400">{t('advisor.subtitle')}</p>
          </div>
        </div>
        <div className="space-y-2">
          <p className="text-xs font-bold text-zinc-300">{t('advisor.forWho')}</p>
          <div className="grid grid-cols-2 gap-2">
            {['her', 'kids', 'photo', 'home'].map((k) => (
              <button key={k} onClick={() => setWho(k)}
                className={`py-2.5 rounded-xl text-xs font-bold border ${who === k ? 'bg-amber-400 text-black border-amber-400' : 'bg-zinc-900 text-zinc-300 border-zinc-800'}`}>
                {t(`advisor.${k}`)}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-zinc-300">
            <span>{t('advisor.budget')}</span>
            <span className="text-amber-400">{fmtPrice(budget)}</span>
          </div>
          <input type="range" min={50} max={1500} step={10} value={budget} onChange={(e) => setBudget(Number(e.target.value))}
            className="w-full accent-amber-400" />
        </div>
        <p className="text-sm font-black text-white">{t('advisor.results', { n: fmtNum(results.length) })}</p>
        {results.length === 0 ? (
          <p className="text-xs text-zinc-400 bg-zinc-900/60 border border-zinc-800 rounded-2xl p-4">{t('advisor.none')}</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {results.map((p) => <ProductCard key={p.id} p={p} />)}
          </div>
        )}
      </div>
    );
}

function FavoritesTab() {
  const { t, lang, dir, BackIcon, fmtNum, fmtPrice, fmtDate, catalog, products, isDemo, nameOf, category, setCategory, favorites, admin, setAdmin, setLang, toggleFavorite, buy, openProduct, go, fileRef, uploadedImage, message, setMessage, shownMessage, visible, setSelected, teamStatus, showToast, favItems, query, canInstall, install } = useApp();
    const list = favItems;
    return (
      <div className="p-4 md:p-6 space-y-5">
        <h2 className="text-xl font-black text-white flex items-center gap-2">
          <Heart className="w-5 h-5 text-rose-400" /><span>{t('fav.title')}</span>
        </h2>
        {list.length === 0 ? (
          <div className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-8 text-center space-y-3">
            <Gift className="w-12 h-12 text-zinc-600 mx-auto" />
            <p className="text-sm font-bold text-zinc-300">{t('fav.empty')}</p>
            <p className="text-xs text-zinc-500">{t('fav.emptyHint')}</p>
            <button onClick={() => go('store')} className="mt-2 px-5 py-2.5 rounded-xl bg-amber-400 text-black font-black text-xs">{t('fav.browse')}</button>
          </div>
        ) : (
          <div className="space-y-3">
            {list.map((p) => (
              <div key={p.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3 flex items-center gap-3">
                <button onClick={() => openProduct(p)} className="w-16 h-16 rounded-xl bg-white flex items-center justify-center shrink-0 overflow-hidden">
                  <ProductImage product={p} alt={nameOf(p)} className="w-14 h-14" />
                </button>
                <div className="flex-1 min-w-0 space-y-1">
                  <h3 className="text-xs font-extrabold text-white line-clamp-2">{nameOf(p)}</h3>
                  <span className="text-sm font-black text-amber-400">{fmtPrice(p.price, p.currency)}</span>
                </div>
                <div className="flex flex-col gap-1.5 shrink-0">
                  <button onClick={() => buy(p)} className="px-3 py-1.5 rounded-xl bg-amber-400 text-black text-[11px] font-black flex items-center gap-1">
                    {t('product.buy')} <ExternalLink className="w-3 h-3" />
                  </button>
                  <button onClick={() => toggleFavorite(p)} className="px-3 py-1.5 rounded-xl bg-zinc-800 text-zinc-300 text-[11px] font-bold flex items-center gap-1">
                    <Trash2 className="w-3 h-3" /> {t('fav.remove')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
}

function SettingsTab() {
  const { t, lang, dir, BackIcon, fmtNum, fmtPrice, fmtDate, catalog, products, isDemo, nameOf, category, setCategory, favorites, admin, setAdmin, setLang, toggleFavorite, buy, openProduct, go, fileRef, uploadedImage, message, setMessage, shownMessage, visible, setSelected, teamStatus, showToast, favItems, query, canInstall, install } = useApp();
    const [pin, setPin] = useState('');
    const [pinError, setPinError] = useState(false);
    const [lockUntil, setLockUntil] = useState(() => store.get('mm.pinLock', { tries: 0, until: 0 }).until);
    const locked = lockUntil > Date.now();
    const minutesLeft = Math.max(1, Math.ceil((lockUntil - Date.now()) / 60000));

    // فحص الرمز: بنقارن البصمة، ومع 5 محاولات غلط بيتقفل الدخول 15 دقيقة
    const tryPin = async (e) => {
      e.preventDefault();
      if (locked || !pin) return;
      const ok = (await sha256(pin)) === ADMIN_PIN_HASH;
      setPin('');
      if (ok) {
        store.set('mm.pinLock', { tries: 0, until: 0 });
        setPinError(false);
        setAdmin(true);
        showToast(t('toast.admin'));
        return;
      }
      const state = store.get('mm.pinLock', { tries: 0, until: 0 });
      const tries = (state.tries || 0) + 1;
      const until = tries >= MAX_PIN_TRIES ? Date.now() + LOCK_MINUTES * 60000 : 0;
      store.set('mm.pinLock', { tries: until ? 0 : tries, until });
      setLockUntil(until);
      setPinError(true);
    };

    return (
      <div className="p-4 md:p-6 space-y-5">
        <h2 className="text-xl font-black text-white flex items-center gap-2">
          <Settings className="w-5 h-5 text-amber-400" /><span>{t('settings.title')}</span>
        </h2>

        <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
          <p className="text-xs font-bold text-zinc-300 flex items-center gap-1.5"><Globe className="w-4 h-4 text-amber-400" />{t('settings.language')}</p>
          <div className="grid grid-cols-3 gap-2">
            {Object.entries(LANGS).map(([code, info]) => (
              <button key={code} onClick={() => setLang(code)} lang={code} dir={info.dir}
                className={`py-3 rounded-xl text-sm font-bold border flex items-center justify-center gap-1.5 ${lang === code ? 'bg-amber-400 text-black border-amber-400' : 'bg-zinc-950 text-zinc-300 border-zinc-800'}`}>
                {lang === code && <Check className="w-4 h-4" />}
                {info.name}
              </button>
            ))}
          </div>
        </section>

        <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
          <p className="text-xs font-bold text-zinc-300 flex items-center gap-1.5"><Lock className="w-4 h-4 text-emerald-400" />{t('settings.admin')}</p>
          {admin ? (
            <div className="space-y-2">
              <p className="text-xs text-emerald-400 font-bold">{t('settings.adminOn')}</p>
              <button onClick={() => go('team')} className="w-full py-2.5 rounded-xl bg-emerald-500 text-black font-black text-xs flex items-center justify-center gap-1.5">
                <Users className="w-4 h-4" />{t('settings.openTeam')}
              </button>
              <button onClick={() => setAdmin(false)} className="w-full py-2.5 rounded-xl bg-zinc-800 text-zinc-300 font-bold text-xs flex items-center justify-center gap-1.5">
                <LogOut className="w-4 h-4" />{t('settings.logout')}
              </button>
            </div>
          ) : (
            <form className="flex gap-2" onSubmit={tryPin}>
              <input type="password" inputMode="numeric" autoComplete="off" maxLength={32} disabled={locked} value={pin} onChange={(e) => setPin(e.target.value)} placeholder={t('settings.pin')} dir="ltr"
                className={`flex-1 bg-zinc-950 border rounded-xl px-3 py-2.5 text-sm text-white outline-none ${pinError ? 'border-rose-500' : 'border-zinc-700 focus:border-emerald-400'}`} />
              <button type="submit" disabled={locked} className="px-4 rounded-xl bg-emerald-500 disabled:opacity-40 text-black font-black text-xs">{t('settings.enter')}</button>
            </form>
          )}
          {locked && !admin && <p className="text-[11px] text-rose-400">{t('settings.locked', { n: fmtNum(minutesLeft) })}</p>}
          {pinError && !locked && !admin && <p className="text-[11px] text-rose-400">{t('settings.wrongPin')}</p>}
          {admin && ADMIN_PIN_HASH === DEFAULT_PIN_HASH && (
            <p className="text-[11px] text-amber-300 flex items-start gap-1.5"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />{t('settings.defaultPin')}</p>
          )}
        </section>

        <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
          <p className="text-xs font-bold text-zinc-300 flex items-center gap-1.5"><Smartphone className="w-4 h-4 text-amber-400" />{t('install.title')}</p>
          {canInstall ? (
            <button onClick={install} className="w-full py-2.5 rounded-xl bg-amber-400 text-black font-black text-xs flex items-center justify-center gap-1.5">
              <Download className="w-4 h-4" />{t('install.button')}
            </button>
          ) : (
            <p className="text-[11px] text-zinc-400 leading-relaxed">{t('install.hint')}</p>
          )}
        </section>

        <p className="text-[11px] text-zinc-500 text-center">{t('app.name')} • {t('settings.version')} {APP_VERSION}</p>
      </div>
    );
}

function TeamReports() {
  const { t, lang, dir, BackIcon, fmtNum, fmtPrice, fmtDate, catalog, products, isDemo, nameOf, category, setCategory, favorites, admin, setAdmin, setLang, toggleFavorite, buy, openProduct, go, fileRef, uploadedImage, message, setMessage, shownMessage, visible, setSelected, teamStatus, showToast, favItems, query, canInstall, install } = useApp();
    const s = teamStatus;
    const statusStyle = {
      done: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
      working: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
      waiting: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
      warning: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
      error: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
      idle: 'bg-zinc-800 text-zinc-300 border-zinc-700'
    };
    const avatar = { scout: '🔎', curator: '✅', linker: '🔗', translator: '🌍', director: '🎬', publisher: '🚀', accountant: '📊' };
    const logText = (entry) => {
      const key = entry.key === 'skipped' ? `log.skipped.${entry.params?.reason}` : `log.${entry.key}`;
      return t(key, entry.params);
    };
    if (!admin) return null;
    return (
      <div className="space-y-5">
        {!s ? (
          <p className="text-sm text-zinc-400">{t('team.noStatus')}</p>
        ) : (
          <>
            <div className={`rounded-2xl p-3 border text-xs font-bold flex items-center gap-2 ${s.mode === 'live' ? statusStyle.done : s.mode === 'error' ? statusStyle.error : statusStyle.waiting}`}>
              {s.mode === 'live' ? <Check className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
              {t(`team.mode.${s.mode}`)}
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                ['team.products', fmtNum(s.totals?.products || 0)],
                ['team.newProducts', fmtNum(s.totals?.newProducts || 0)],
                ['team.videos', fmtNum(s.totals?.videosMade || 0)],
                ['team.cost', `$${fmtNum(s.totals?.videoCostUsd || 0, 2)}`]
              ].map(([k, v]) => (
                <div key={k} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3">
                  <p className="text-[11px] text-zinc-400">{t(k)}</p>
                  <p className="text-xl font-black text-white">{v}</p>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-zinc-400">
              <p className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" />{t('team.lastRun')}: <span className="text-zinc-200">{fmtDate(s.lastRun)}</span></p>
              <p className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" />{t('team.nextRun')}: <span className="text-zinc-200">{fmtDate(s.nextRun)}</span></p>
            </div>
            <div className="space-y-3">
              {s.employees.map((e) => (
                <div key={e.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span className="text-2xl w-10 h-10 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center">{avatar[e.id] || '👤'}</span>
                      <div>
                        <p className="text-sm font-black text-white">{t(`emp.${e.id}.name`)}</p>
                        <p className="text-[11px] text-zinc-400">{t(`emp.${e.id}.role`)}</p>
                      </div>
                    </div>
                    <span className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusStyle[e.status] || statusStyle.idle}`}>{t(`status.${e.status}${FEMALE_EMPLOYEES.includes(e.id) ? '.f' : ''}`)}</span>
                  </div>
                  <p className="text-[11px] text-zinc-500">{t('team.processed', { n: fmtNum(e.processed || 0) })}</p>
                  <ul className="space-y-1">
                    {e.log.slice(-4).map((entry, i) => (
                      <li key={i} className={`text-[11px] rounded-lg px-2 py-1 ${entry.key === 'error' ? 'bg-rose-500/10 text-rose-300' : 'bg-zinc-950 text-zinc-300'}`}>
                        {logText(entry)}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    );
}


// =====================================================================
// مكتب الفريق: كل موظف على مكتبه، وشاشته وفقاعة كلامه بتوريك شو بيعمل
// =====================================================================
const RUN_ORDER = ['scout', 'curator', 'translator', 'linker', 'director', 'publisher', 'accountant'];
const LOOKS = {
  scout: { shirt: '#F59E0B', hair: '#1F1300', skin: '#E8B58A' },
  curator: { shirt: '#10B981', hair: '#3B1F0E', skin: '#F1C7A0' },
  linker: { shirt: '#3B82F6', hair: '#111111', skin: '#C98E64' },
  translator: { shirt: '#A855F7', hair: '#5A2D0C', skin: '#EBC09A' },
  director: { shirt: '#EF4444', hair: '#222222', skin: '#D9A074' },
  publisher: { shirt: '#EC4899', hair: '#1A0F08', skin: '#F3CFAE' },
  accountant: { shirt: '#64748B', hair: '#6B6B6B', skin: '#D6A27A' }
};

function DeskScene({ id, state, female }) {
  const look = LOOKS[id] || LOOKS.scout;
  const working = state === 'working';
  const screen = { working: '#0EA5E9', done: '#10B981', error: '#EF4444', warning: '#F97316', waiting: '#F59E0B', idle: '#3F3F46' }[state] || '#3F3F46';
  return (
    <svg viewBox="0 0 160 120" className="w-full h-auto" aria-hidden="true">
      {/* الشخص (ورا المكتب) */}
      <g className={working ? 'animate-bob' : ''}>
        {female && <path d="M58 40 Q58 18 80 18 Q102 18 102 40 L104 70 L56 70 Z" fill={look.hair} />}
        <rect x="62" y="58" width="36" height="34" rx="12" fill={look.shirt} />
        <circle cx="80" cy="42" r="15" fill={look.skin} />
        {female
          ? <path d="M65 38 Q66 24 80 24 Q94 24 95 38 Q88 30 80 31 Q72 30 65 38 Z" fill={look.hair} />
          : <path d="M65 40 Q64 25 80 25 Q96 25 95 40 Q92 31 80 32 Q68 31 65 40 Z" fill={look.hair} />}
        <circle cx="74.5" cy="43" r="1.6" fill="#1F2937" />
        <circle cx="85.5" cy="43" r="1.6" fill="#1F2937" />
        {state === 'error'
          ? <path d="M75 51 Q80 47 85 51" stroke="#1F2937" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          : <path d="M75 49 Q80 53 85 49" stroke="#1F2937" strokeWidth="1.6" fill="none" strokeLinecap="round" />}
      </g>
      {/* المكتب */}
      <rect x="10" y="86" width="140" height="10" rx="3" fill="#8B5E34" />
      <rect x="18" y="96" width="8" height="22" fill="#6B4423" />
      <rect x="134" y="96" width="8" height="22" fill="#6B4423" />
      {/* إيدين على الكيبورد */}
      <g className={working ? 'animate-type' : ''}>
        <ellipse cx="68" cy="84" rx="6" ry="3.5" fill={look.skin} />
        <ellipse cx="92" cy="84" rx="6" ry="3.5" fill={look.skin} />
      </g>
      <rect x="62" y="82" width="36" height="4" rx="1.5" fill="#27272A" />
      {/* الشاشة */}
      <rect x="104" y="50" width="42" height="30" rx="3" fill="#18181B" stroke="#3F3F46" strokeWidth="1.5" />
      <rect x="107" y="53" width="36" height="24" rx="1.5" fill={screen} opacity="0.9" />
      {working && (
        <g className="animate-screen">
          <rect x="110" y="57" width="22" height="2.5" rx="1" fill="white" opacity="0.9" />
          <rect x="110" y="62" width="28" height="2.5" rx="1" fill="white" opacity="0.7" />
          <rect x="110" y="67" width="16" height="2.5" rx="1" fill="white" opacity="0.8" />
          <rect x="110" y="72" width="25" height="2.5" rx="1" fill="white" opacity="0.6" />
        </g>
      )}
      {state === 'done' && <path d="M117 65 L123 71 L134 59" stroke="white" strokeWidth="3" fill="none" strokeLinecap="round" />}
      {state === 'error' && <text x="125" y="72" textAnchor="middle" fontSize="16" fontWeight="900" fill="white">!</text>}
      {(state === 'waiting' || state === 'idle') && <text x="125" y="70" textAnchor="middle" fontSize="11" fontWeight="900" fill="white">z z</text>}
      <rect x="122" y="80" width="6" height="6" fill="#3F3F46" />
      {/* كاسة القهوة */}
      <rect x="20" y="74" width="12" height="12" rx="2" fill="#F5F5F4" />
      <path d="M32 77 Q37 80 32 83" stroke="#F5F5F4" strokeWidth="2" fill="none" />
      {(state === 'waiting' || state === 'idle') && (
        <g className="animate-steam" opacity="0.7">
          <path d="M24 70 Q22 66 25 62" stroke="#A1A1AA" strokeWidth="1.5" fill="none" strokeLinecap="round" />
          <path d="M28 70 Q26 65 29 61" stroke="#A1A1AA" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        </g>
      )}
      {/* نبتة */}
      <rect x="40" y="78" width="9" height="8" rx="1.5" fill="#B45309" />
      <path d="M44.5 78 Q40 70 43 66 M44.5 78 Q48 70 47 65" stroke="#22C55E" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function OfficeView() {
  const { t, fmtDate, teamStatus } = useApp();
  const [demoStep, setDemoStep] = useState(-1);   // -1 = الحالة الحقيقية
  const [now, setNow] = useState(() => new Date());
  const playing = demoStep >= 0;

  useEffect(() => { const id = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(id); }, []);
  useEffect(() => {
    if (!playing) return;
    if (demoStep > RUN_ORDER.length) return;
    const id = setTimeout(() => setDemoStep((s) => s + 1), 2600);
    return () => clearTimeout(id);
  }, [demoStep, playing]);

  const real = Object.fromEntries((teamStatus?.employees || []).map((e) => [e.id, e]));
  const logText = (entry) => {
    if (!entry) return t('office.noNews');
    const key = entry.key === 'skipped' ? `log.skipped.${entry.params?.reason}` : `log.${entry.key}`;
    return t(key, entry.params);
  };
  const stateOf = (id) => {
    if (!playing) return real[id]?.status || 'idle';
    const i = RUN_ORDER.indexOf(id);
    if (i < demoStep) return 'done';
    if (i === demoStep) return 'working';
    return 'waiting';
  };
  const bubbleOf = (id) => {
    if (!playing) return logText(real[id]?.log?.[real[id].log.length - 1]);
    const i = RUN_ORDER.indexOf(id);
    if (i === demoStep) return t(`office.demo.${id}`);
    if (i < demoStep) return '✅';
    return '☕';
  };
  const hour = now.getHours();
  const night = hour < 6 || hour >= 19;
  const finished = playing && demoStep >= RUN_ORDER.length;

  return (
    <div className="space-y-4">
      {/* جدار المكتب: شباك وساعة ولوحة الشركة */}
      <div className="relative rounded-3xl overflow-hidden border border-zinc-800 bg-gradient-to-b from-[#2A2238] to-[#1A1625] p-4">
        <div className="flex items-center justify-between gap-3">
          <div className={`w-24 h-16 rounded-xl border-4 border-[#5B4636] relative overflow-hidden ${night ? 'bg-gradient-to-b from-indigo-950 to-indigo-800' : 'bg-gradient-to-b from-sky-400 to-sky-200'}`}>
            <div className="absolute inset-y-0 left-1/2 w-1 bg-[#5B4636]" />
            <div className={`absolute top-2 end-3 w-4 h-4 rounded-full ${night ? 'bg-zinc-100' : 'bg-amber-300'}`} />
          </div>
          <div className="text-center flex-1">
            <div className="inline-flex items-center gap-1.5 bg-black/40 border border-amber-500/40 rounded-xl px-3 py-1.5">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span className="text-sm font-black text-amber-300">{t('app.name')}</span>
            </div>
            <p className="text-[10px] text-zinc-400 mt-1">{t('office.subtitle')}</p>
          </div>
          <div className="w-14 h-14 rounded-full bg-zinc-100 border-4 border-[#5B4636] flex items-center justify-center">
            <span className="text-[11px] font-black text-zinc-900" dir="ltr">{now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${playing ? 'bg-purple-500/15 text-purple-300 border-purple-500/40' : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'}`}>
          {playing ? t('office.demoBadge') : t('office.real')}
        </span>
        <button
          onClick={() => setDemoStep(playing ? -1 : 0)}
          className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 ${playing ? 'bg-zinc-800 text-zinc-200' : 'bg-purple-500 text-white'}`}
        >
          {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {playing ? t('office.stop') : t('office.play')}
        </button>
      </div>

      {finished && (
        <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/40 p-3 text-xs font-bold text-emerald-300 text-center">{t('office.demo.done')}</div>
      )}

      {/* المكاتب بترتيب الشغل */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {RUN_ORDER.map((id, i) => {
          const state = stateOf(id);
          const female = FEMALE_EMPLOYEES.includes(id);
          return (
            <div key={id} className={`relative rounded-2xl border bg-gradient-to-b from-[#221C2E] to-[#15121C] p-2 pt-3 transition ${state === 'working' ? 'border-sky-400 shadow-[0_0_20px_rgba(56,189,248,0.25)]' : 'border-zinc-800'}`}>
              <span className="absolute top-2 start-2 w-5 h-5 rounded-full bg-black/50 text-[10px] font-black text-zinc-300 flex items-center justify-center">{i + 1}</span>
              <div className="mx-1 mb-1 min-h-[3.2rem] rounded-xl bg-white text-zinc-900 text-[10px] leading-snug font-semibold px-2 py-1.5 relative">
                <span className="line-clamp-3">{bubbleOf(id)}</span>
                <span className="absolute -bottom-1.5 start-1/2 w-3 h-3 bg-white rotate-45" />
              </div>
              <DeskScene id={id} state={state} female={female} />
              <div className="flex items-center justify-between gap-1 px-1">
                <div className="min-w-0">
                  <p className="text-xs font-black text-white truncate">{t(`emp.${id}.name`)}</p>
                  <p className="text-[9px] text-zinc-400 truncate">{t(`office.job.${id}`)}</p>
                </div>
                <span className={`shrink-0 w-2.5 h-2.5 rounded-full ${{ working: 'bg-sky-400 animate-pulse', done: 'bg-emerald-400', error: 'bg-rose-500', warning: 'bg-orange-400', waiting: 'bg-amber-400' }[state] || 'bg-zinc-500'}`} />
              </div>
            </div>
          );
        })}
        {/* مكتب المدير */}
        <div className="rounded-2xl border border-amber-500/40 bg-gradient-to-b from-[#2B2214] to-[#18130B] p-3 flex flex-col items-center justify-center text-center gap-1.5">
          <span className="text-3xl">👑</span>
          <p className="text-xs font-black text-amber-300">{t('office.boss')}</p>
          <p className="text-[10px] text-zinc-400">{t('team.nextRun')}</p>
          <p className="text-[10px] text-zinc-200">{teamStatus?.nextRun ? fmtDate(teamStatus.nextRun) : '—'}</p>
        </div>
      </div>
    </div>
  );
}

function TeamTab() {
  const { t, admin } = useApp();
  const [view, setView] = useState('office');
  if (!admin) return null;
  return (
    <div className="p-4 md:p-6 space-y-4">
      <div>
        <h2 className="text-xl font-black text-white flex items-center gap-2"><Users className="w-5 h-5 text-emerald-400" />{t('team.title')}</h2>
        <p className="text-xs text-zinc-400 mt-1">{t('team.subtitle')}</p>
      </div>
      <div className="grid grid-cols-2 gap-2 bg-zinc-900 border border-zinc-800 rounded-2xl p-1">
        {['office', 'reports'].map((v) => (
          <button key={v} onClick={() => setView(v)}
            className={`py-2 rounded-xl text-xs font-black ${view === v ? 'bg-amber-400 text-black' : 'text-zinc-400'}`}>
            {t(`office.tab.${v}`)}
          </button>
        ))}
      </div>
      {view === 'office' ? <OfficeView /> : <TeamReports />}
    </div>
  );
}

export default function App() {
  const [lang, setLang] = useState(detectLang);
  const dir = LANGS[lang].dir;
  const locale = LANGS[lang].locale;
  const t = useCallback((key, params) => translate(lang, key, params), [lang]);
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
  const fmtPrice = useCallback((n, currency = 'ILS') => {
    try { return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 2 }).format(n); }
    catch { return `${n} ${currency}`; }
  }, [locale]);
  const fmtDate = useCallback((iso) => {
    try { return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso)); }
    catch { return iso; }
  }, [locale]);

  // --- البيانات من الفريق ---
  const [catalog, setCatalog] = useState(null);
  const [teamStatus, setTeamStatus] = useState(null);
  useEffect(() => {
    fetch('./data/products.json', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setCatalog({ ...d, products: sanitizeList(d.products) }))
      .catch(() => setCatalog({ products: [] }));
    fetch('./data/team-status.json', { cache: 'no-store' }).then((r) => r.json()).then(setTeamStatus).catch(() => setTeamStatus(null));
  }, []);
  const products = catalog?.products || [];
  const isDemo = Boolean(catalog?.demo);
  const nameOf = (p) => p.names?.[lang] || p.names?.en || '';

  // --- الحالة ---
  const [tab, setTab] = useState('store');
  const [category, setCategory] = useState('all');
  const [selected, setSelected] = useState(null);
  // المفضلة بتنحفظ كمنتجات كاملة (عشان منتجات البحث المباشر كمان تضل محفوظة)
  const [favItems, setFavItems] = useState(() => sanitizeList(store.get('mm.favItems', [])));
  const favorites = useMemo(() => favItems.map((p) => p.id), [favItems]);
  const [admin, setAdminState] = useState(() => session.get('mm.admin'));
  const setAdmin = (on) => { session.set('mm.admin', on); setAdminState(on); };
  const [query, setQuery] = useState('');
  const [queryInput, setQueryInput] = useState('');
  const [installEvent, setInstallEvent] = useState(null);
  const [toast, setToast] = useState(null);
  const [uploadedImage, setUploadedImage] = useState(null);
  const [message, setMessage] = useState('');
  const fileRef = useRef(null);
  const toastTimer = useRef(null);

  useEffect(() => store.set('mm.favItems', favItems), [favItems]);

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
    showToast(t(has ? 'toast.removed' : 'toast.saved'));
    setFavItems((prev) => has ? prev.filter((x) => x.id !== product.id) : [...prev, product].slice(-200));
  };

  // الشراء: بنفحص الرابط مرة ثانية قبل ما نفتحه (بس AliExpress)
  const buy = (p) => {
    const safe = sanitizeProduct(p);
    if (safe) window.open(safe.link, '_blank', 'noopener,noreferrer');
  };
  const openProduct = (p) => { setSelected(p); window.scrollTo?.({ top: 0 }); };
  const go = (next) => { setSelected(null); setTab(next); window.scrollTo?.({ top: 0 }); };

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
  const ctx = { t, lang, dir, BackIcon, fmtNum, fmtPrice, fmtDate, catalog, products, isDemo, nameOf, category, setCategory, favorites, favItems, admin, setAdmin, setLang, toggleFavorite, buy, openProduct, go, fileRef, uploadedImage, message, setMessage, shownMessage, visible, setSelected, teamStatus, showToast, query, canInstall, install };

  const navItems = [
    { id: 'store', icon: Gift },
    { id: 'magic', icon: Scan },
    { id: 'advisor', icon: Wand2 },
    { id: 'favorites', icon: Heart, count: favorites.length },
    { id: 'settings', icon: Settings }
  ];

  return (
    <AppCtx.Provider value={ctx}>
    <div dir={dir} lang={lang} className={`min-h-screen bg-[#09090B] text-zinc-100 flex justify-center ${lang === 'he' ? 'font-[Heebo,Cairo,sans-serif]' : 'font-sans'}`}>
      <div className="w-full max-w-md md:max-w-2xl lg:max-w-5xl bg-[#0D0D12] min-h-screen border-x border-zinc-800/80 flex flex-col relative pb-24">
        {toast && (
          <div className="fixed top-20 inset-x-0 mx-auto z-50 bg-gradient-to-r from-amber-500 to-amber-600 text-black font-bold px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-2 text-sm animate-toast w-[90%] max-w-md justify-center">
            <Sparkles className="w-4 h-4 shrink-0" /><span>{toast}</span>
          </div>
        )}

        <header className="sticky top-0 z-40 bg-[#0D0D12]/95 backdrop-blur-xl border-b border-zinc-800/80 px-4 pt-3 pb-2.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <button className="flex items-center gap-2" onClick={() => { setQueryInput(''); go('store'); }}>
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 via-amber-500 to-purple-600 flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-black" />
              </div>
              <div className="text-start">
                <h1 className="text-base font-black bg-gradient-to-l from-amber-200 via-amber-400 to-purple-300 bg-clip-text text-transparent leading-tight">{t('app.name')}</h1>
                <p className="text-[10px] text-zinc-400">{t('app.tagline')}</p>
              </div>
            </button>
            {admin && (
              <button onClick={() => go('team')} className="px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 border bg-emerald-500/20 border-emerald-500 text-emerald-300">
                <Users className="w-3.5 h-3.5" /><span>{t('team.title')}</span>
              </button>
            )}
          </div>
          {/* شريط البحث */}
          <form role="search" onSubmit={(e) => { e.preventDefault(); setQuery(queryInput.trim().slice(0, 80)); go('store'); }}
            className="flex items-center gap-2 bg-zinc-900 border border-zinc-700 focus-within:border-amber-400 rounded-2xl px-3">
            <Search className="w-4 h-4 text-zinc-400 shrink-0" />
            <input
              type="search"
              value={queryInput}
              maxLength={80}
              onChange={(e) => setQueryInput(e.target.value)}
              onFocus={() => { if (selected || tab !== 'store') go('store'); }}
              placeholder={t('search.placeholder')}
              aria-label={t('search.placeholder')}
              enterKeyHint="search"
              className="flex-1 bg-transparent py-2.5 text-sm text-white outline-none placeholder:text-zinc-500 min-w-0"
            />
            {queryInput && (
              <button type="button" aria-label={t('search.clear')} onClick={() => { setQueryInput(''); setQuery(''); }} className="p-1 text-zinc-400">
                <X className="w-4 h-4" />
              </button>
            )}
          </form>
        </header>

        <input ref={fileRef} type="file" accept="image/*" onChange={onUpload} className="hidden" />

        <main className="flex-1">
          {selected ? <ProductDetail p={selected} /> : (
            <>
              {tab === 'store' && <StoreTab />}
              {tab === 'magic' && <MagicTab />}
              {tab === 'advisor' && <AdvisorTab />}
              {tab === 'favorites' && <FavoritesTab />}
              {tab === 'settings' && <SettingsTab />}
              {tab === 'team' && <TeamTab />}
            </>
          )}
        </main>

        <p className="px-4 py-3 text-center text-[10px] text-zinc-500">{t('disclosure')}</p>

        <nav className="fixed bottom-0 inset-x-0 mx-auto w-full max-w-md md:max-w-2xl lg:max-w-5xl bg-[#0D0D12]/95 backdrop-blur-xl border-t border-zinc-800/90 px-2 py-2 z-40">
          <div className="grid grid-cols-5 gap-1">
            {navItems.map(({ id, icon: Icon, count }) => {
              const active = !selected && tab === id;
              return (
                <button key={id} onClick={() => go(id)}
                  className={`relative flex flex-col items-center justify-center py-1.5 rounded-2xl transition ${active ? 'text-amber-400 bg-amber-500/10' : 'text-zinc-400'}`}>
                  <Icon className="w-5 h-5" />
                  <span className="text-[10px] font-bold mt-1 leading-tight text-center">{t(`nav.${id}`)}</span>
                  {count > 0 && (
                    <span className="absolute top-0.5 end-1/4 min-w-4 h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center">{fmtNum(count)}</span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
    </AppCtx.Provider>
  );
}
