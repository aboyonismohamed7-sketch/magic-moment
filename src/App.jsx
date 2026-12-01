import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Sparkles, Gift, Heart, Star, Upload, Scan, Wand2, Settings, ChevronRight, ChevronLeft,
  ExternalLink, ShieldCheck, Volume2, Pause, Lock, Users, Check, Globe, LogOut, Clock,
  TrendingUp, Package, Film, AlertTriangle, Loader2, Trash2, Search, X, Play, Percent,
  ShoppingCart, Smartphone, Download, Zap, LayoutGrid, Camera, Printer, Gem, Image as ImageIcon, Share2, RefreshCw
} from 'lucide-react';
import { LANGS, translate } from './i18n.js';
import { sanitizeList, sanitizeProduct, sanitizeSeason } from './security.js';

// =====================================================================
// إعدادات عامة
// =====================================================================
const APP_VERSION = '3.3.0';
// رابط خدمة البحث المباشر (اختياري). بدونه التطبيق بيشتغل بالمنتجات اللي جابها الفريق
const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const PAGE_SIZE = 20;
const MAX_UPLOAD_MB = 10;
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
  const { t, lang, fmtNum, fmtPrice, isDemo, nameOf, favorites, toggleFavorite, buy, fileRef, uploadedImage, message, setMessage, shownMessage, setSelected, BackIcon, inBox, toggleBox } = useApp();
    const [imgIndex, setImgIndex] = useState(0);
    const [trying, setTrying] = useState(false);
    const boxed = inBox(p);
    const [videoIndex, setVideoIndex] = useState(0);
    const off = discountOf(p);
    const fav = favorites.includes(p.id);
    const hasImages = p.images?.length > 0;

    return (
      <div className="p-4 md:p-6 space-y-5 animate-fadeIn">
        <button onClick={() => setSelected(null)} className="flex items-center gap-1.5 text-sm text-zinc-500 hover:text-teal-600 font-semibold">
          <BackIcon className="w-4 h-4" />
          <span>{t('product.back')}</span>
        </button>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            {/* الصور الحقيقية */}
            <div className="rounded-3xl bg-white p-3 flex items-center justify-center min-h-[280px] relative">
              <ProductImage product={p} index={imgIndex} alt={nameOf(p)} className="w-full h-72" />
              {(isDemo || p.demo) && (
                <span className="absolute top-3 start-3 text-[10px] font-bold bg-white text-teal-600 px-2 py-0.5 rounded-full">{t('product.demo')}</span>
              )}
            </div>
            {hasImages ? (
              <div className="flex gap-2 overflow-x-auto no-scrollbar">
                {p.images.map((src, i) => (
                  <button key={src} onClick={() => setImgIndex(i)}
                    className={`shrink-0 w-16 h-16 rounded-xl bg-white p-1 border-2 ${i === imgIndex ? 'border-teal-600' : 'border-transparent'}`}>
                    <img src={src} alt="" referrerPolicy="no-referrer" className="w-full h-full object-contain" />
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-zinc-500">{t('product.noPhotos')}</p>
            )}

            {/* الفيديوهات الخيالية */}
            <div className="bg-gradient-to-r from-teal-50 to-orange-50 border border-teal-200 rounded-2xl p-3 space-y-3">
              <div className="flex gap-2">
                {[0, 1].map((i) => (
                  <button key={i} onClick={() => setVideoIndex(i)}
                    className={`flex-1 text-xs font-bold py-2 rounded-xl border flex items-center justify-center gap-1.5 ${videoIndex === i ? 'bg-teal-600 border-teal-600 text-white' : 'border-zinc-200 text-zinc-500'}`}>
                    <Film className="w-3.5 h-3.5" />
                    {t(i === 0 ? 'product.video1' : 'product.video2')}
                  </button>
                ))}
              </div>
              {p.videos?.[videoIndex] ? (
                <>
                  <video key={p.videos[videoIndex]} src={`./${p.videos[videoIndex]}`} autoPlay muted loop playsInline controls
                    className="w-full rounded-xl bg-black aspect-video object-cover" />
                  <p className="text-[10px] text-teal-700">{t('product.aiNote')}</p>
                </>
              ) : (
                <div className="aspect-video rounded-xl bg-white/70 flex flex-col items-center justify-center gap-2 text-zinc-500">
                  <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
                  <span className="text-xs">{t('product.noVideo')}</span>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-bold text-teal-600">{t(`cat.${p.category}`)}</span>
                <Stars product={p} t={t} fmtNum={fmtNum} />
              </div>
              <h2 className="text-xl md:text-2xl font-black text-zinc-900 leading-snug">{nameOf(p)}</h2>
              {p.tagline?.[lang] && <p className="text-xs font-bold text-teal-600 mt-1.5">{p.tagline[lang]}</p>}
              {(p.trending || p.priceDrop > 0) && (
                <div className="flex gap-1.5 mt-2">
                  {p.trending && <span className="text-[10px] font-black bg-teal-600 text-white px-2 py-0.5 rounded-full">{t('product.trending')}</span>}
                  {p.priceDrop > 0 && <span className="text-[10px] font-black bg-emerald-400 text-black px-2 py-0.5 rounded-full">{t('product.priceDrop', { n: fmtNum(p.priceDrop) })}</span>}
                </div>
              )}
              {p.sales > 0 && <p className="text-xs text-zinc-500 mt-1">{t('product.sold', { n: fmtNum(p.sales) })}</p>}
            </div>

            <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-1">
              <div className="flex items-end gap-3 flex-wrap">
                <span className="text-3xl font-black text-teal-600">{fmtPrice(p.price, p.currency)}</span>
                {off > 0 && (
                  <>
                    <span className="text-sm text-zinc-500 line-through">{fmtPrice(p.originalPrice, p.currency)}</span>
                    <span className="text-xs font-black bg-rose-500 text-white px-2 py-0.5 rounded-full">{t('product.discount', { n: fmtNum(off) })}</span>
                  </>
                )}
              </div>
              <p className="text-[11px] text-zinc-500">{t('product.priceNote')}</p>
            </div>

            <button onClick={() => buy(p)}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-orange-600 to-rose-600 text-white font-black text-base shadow-lg shadow-orange-500/20 flex items-center justify-center gap-2 active:scale-[0.98] transition">
              <ExternalLink className="w-5 h-5" />
              <span>{t('product.buyOn')}</span>
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => toggleBox(p)}
                className={`py-3 rounded-2xl font-black text-sm flex items-center justify-center gap-1.5 border ${boxed ? 'bg-orange-50 border-orange-300 text-orange-700' : 'bg-white border-orange-300 text-orange-600'}`}>
                {boxed ? <Check className="w-4 h-4" /> : <Gift className="w-4 h-4" />}
                <span className="text-xs">{t(boxed ? 'box.inBox' : 'box.add')}</span>
              </button>
              <button onClick={() => setTrying(true)} disabled={!p.images?.length}
                className="py-3 rounded-2xl bg-white border border-teal-300 text-teal-700 font-black text-xs flex items-center justify-center gap-1.5 disabled:opacity-40">
                <Camera className="w-4 h-4" /><span>{t('try.button')}</span>
              </button>
            </div>
            {trying && <TryCamera p={p} onClose={() => setTrying(false)} />}
            <button onClick={() => toggleFavorite(p)}
              className="w-full py-3 rounded-2xl bg-white border border-zinc-300 hover:border-teal-300 text-zinc-800 font-bold text-sm flex items-center justify-center gap-2">
              <Heart className={`w-4 h-4 ${fav ? 'fill-rose-500 text-rose-500' : 'text-rose-400'}`} />
              <span>{t(fav ? 'product.saved' : 'product.save')}</span>
            </button>

            <div className="flex items-start gap-2 text-[11px] text-zinc-500 bg-zinc-50 border border-zinc-200 rounded-xl p-3">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{t('product.secure')}</span>
            </div>

            {/* معاينة الصورة داخل برواز ثلاثي الأبعاد */}
            {(p.category === 'frames' || p.category === 'cameras' || p.category === 'printers') && (
              <div className="bg-white border border-zinc-200 rounded-3xl p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-teal-600">{t('product.preview3d')}</span>
                  <button onClick={() => fileRef.current?.click()}
                    className="text-xs bg-teal-50 text-teal-600 border border-teal-200 px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5">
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
                        <p className="font-black text-zinc-900 text-sm drop-shadow">{t('frame.memory')}</p>
                      </div>}
                  back={<div className="space-y-2">
                    <Lock className="w-5 h-5 text-teal-600 mx-auto" />
                    <p className="text-[11px] text-amber-200/80 font-bold">{t('frame.message')}</p>
                    <p className="text-xs text-amber-100 leading-relaxed">{shownMessage}</p>
                  </div>}
                />
                <textarea rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t('frame.messagePlaceholder')}
                  className="w-full bg-zinc-50 border border-zinc-200 rounded-xl p-2.5 text-xs text-zinc-800 outline-none focus:border-teal-600" />
              </div>
            )}
          </div>
        </div>
      </div>
    );
}

function ProductCard({ p }) {
  const { t, fmtNum, fmtPrice, favorites, toggleFavorite, openProduct, nameOf, inBox, toggleBox } = useApp();
  const off = discountOf(p);
  const fav = favorites.includes(p.id);
  const boxed = inBox(p);
  return (
    <div
      onClick={() => openProduct(p)}
      className="h-full bg-white rounded-xl overflow-hidden flex flex-col cursor-pointer shadow-[0_1px_3px_rgba(0,0,0,.06)] active:scale-[0.99] transition"
    >
      <div className="relative aspect-square bg-white flex items-center justify-center">
        <ProductImage product={p} alt={nameOf(p)} className="w-full h-full !rounded-none" />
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
            {p.trending && <span className="text-[9.5px] font-bold text-teal-700 border border-teal-300 px-1 rounded">{t('product.trending')}</span>}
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
            onClick={(e) => { e.stopPropagation(); toggleBox(p); }}
            className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition ${boxed ? 'bg-gradient-to-r from-orange-600 to-rose-600 text-white' : 'border border-orange-300 text-orange-600 bg-orange-50'}`}
          >
            {boxed ? <Check className="w-4 h-4" /> : <Gift className="w-4 h-4" />}
          </button>
        </div>
        <div className="flex items-center gap-1.5 text-[10.5px] text-zinc-500">
          <Stars product={p} t={t} fmtNum={fmtNum} />
          {p.sales > 0 && <span className="truncate">{t('product.sold', { n: fmtNum(p.sales) })}</span>}
        </div>
      </div>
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

function DealCard({ p }) {
  const { fmtNum, fmtPrice, openProduct, nameOf } = useApp();
  return (
    <button onClick={() => openProduct(p)} className="shrink-0 w-[104px] text-start">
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
  all: { icon: LayoutGrid, bg: 'bg-teal-100', fg: 'text-teal-700' },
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
    <Panel title={t('sets.title')} icon={Gift} color="text-teal-700">
      <div className="flex gap-2.5 overflow-x-auto no-scrollbar">
        {sets.map((set) => (
          <div key={set.id} className="shrink-0 w-44 rounded-2xl bg-gradient-to-br from-teal-50 to-orange-50 border border-teal-100 p-2.5 space-y-2">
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
const WHEEL_COLORS = ['#0F766E', '#EA580C', '#14B8A6', '#E11D48', '#0D9488', '#F59E0B', '#115E59', '#DB2777'];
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
    <section className="bg-white rounded-2xl p-4 space-y-3 border border-teal-100">
      <h3 className="text-sm font-black text-zinc-900 flex items-center gap-1.5"><Clock className="w-4 h-4 text-teal-600" />{t('remind.title')}</h3>
      <p className="text-[11px] text-zinc-500 leading-relaxed">{t('remind.hint')}</p>
      <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder={t('remind.name')}
        className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-2.5 text-sm text-zinc-900 outline-none focus:border-teal-500" />
      <label className="flex items-center gap-2 text-xs text-zinc-600">
        <span className="shrink-0">{t('remind.date')}</span>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)}
          className="flex-1 bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-2 text-sm text-zinc-900 outline-none focus:border-teal-500" />
      </label>
      <button onClick={add} disabled={!ok} className="w-full py-2.5 rounded-xl bg-gradient-to-r from-orange-600 to-rose-600 text-white font-black text-xs disabled:opacity-40">
        📅 {t('remind.add')}
      </button>
    </section>
  );
}

function StoreTab() {
  const { fmtDate, t, fmtNum, catalog, products, category, setCategory, query, lang, canInstall, install } = useApp();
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
    return [...products].sort((a, b) => Number(b.season) - Number(a.season)).filter((p) =>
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
  const flagged = products.filter((p) => p.deal);
  const deals = (flagged.length ? flagged : products.filter((p) => discountOf(p) > 0))
    .sort((a, b) => discountOf(b) - discountOf(a)).slice(0, 12);
  const finished = !loading && (!API_URL || !hasMore) && localCount >= localMatches.length;

  return (
    <div className="py-3 space-y-3">
      {canInstall && !q && (
        <div className="mx-3 rounded-2xl bg-white p-3 flex items-center gap-3 shadow-[0_1px_3px_rgba(0,0,0,.05)]">
          <Smartphone className="w-6 h-6 text-teal-600 shrink-0" />
          <p className="flex-1 text-xs font-bold text-zinc-800">{t('install.title')}</p>
          <button onClick={install} className="px-3 py-1.5 rounded-full bg-gradient-to-r from-orange-600 to-rose-600 text-white text-xs font-black">{t('install.button')}</button>
        </div>
      )}

      {!q && catalog?.season && (
        <div className="mx-3 rounded-2xl bg-gradient-to-r from-orange-400 via-rose-400 to-pink-400 p-4 flex items-center justify-between gap-3 text-white shadow-md">
          <div>
            <p className="text-base font-black">{t(`season.${catalog.season.id}`)}</p>
            <p className="text-[11px] text-white/85">{t('season.pick')}</p>
          </div>
          <span className="text-[11px] font-bold bg-white/20 rounded-full px-2.5 py-1 shrink-0">{new Intl.DateTimeFormat(LANGS[lang].locale, { day: 'numeric', month: 'long' }).format(new Date(`${catalog.season.date}T12:00:00Z`))}</span>
        </div>
      )}

      {!q && (
        <Panel>
          <div className="flex gap-3 overflow-x-auto no-scrollbar">
            {['all', ...CATEGORY_IDS].map((id) => {
              const look = CATEGORY_LOOK[id];
              const active = category === id;
              return (
                <button key={id} onClick={() => setCategory(id)} className="shrink-0 w-[68px] flex flex-col items-center gap-1">
                  <span className={`w-12 h-12 rounded-full flex items-center justify-center ${look.bg} ${active ? 'ring-2 ring-teal-600 ring-offset-2' : ''}`}>
                    <look.icon className={`w-5 h-5 ${look.fg}`} />
                  </span>
                  <span className={`text-[10.5px] leading-tight text-center line-clamp-2 ${active ? 'font-black text-teal-700' : 'text-zinc-700'}`}>{t(`cat.${id}`)}</span>
                </button>
              );
            })}
          </div>
        </Panel>
      )}

      {!q && deals.length > 0 && (
        <Panel title={t('home.flash')} icon={Zap} color="text-rose-600"
          extra={<span className="flex items-center gap-1.5 text-[11px] text-zinc-500">{t('home.endsIn')}<Countdown /></span>}>
          <div className="flex gap-2.5 overflow-x-auto no-scrollbar">
            {deals.map((p) => <DealCard key={p.id} p={p} />)}
          </div>
        </Panel>
      )}

      {!q && <LuckyWheel />}
      {!q && <GiftSets />}

      {!q && reels.length > 0 && (
        <Panel title={t('home.videos')} icon={Film} color="text-teal-700">
          <div className="flex gap-2.5 overflow-x-auto no-scrollbar">
            {reels.map((p) => <ReelCard key={p.id} p={p} />)}
          </div>
        </Panel>
      )}

      {q && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar px-3">
          {['all', ...CATEGORY_IDS].map((id) => (
            <button key={id} onClick={() => setCategory(id)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border ${category === id ? 'bg-teal-600 text-white border-teal-600' : 'bg-white text-zinc-700 border-zinc-200'}`}>
              {t(`cat.${id}`)}
            </button>
          ))}
        </div>
      )}

      <section className="space-y-2.5">
        <h2 className="flex items-center justify-center gap-2 text-[15px] font-black text-zinc-900 px-3">
          <span className="h-px w-8 bg-zinc-300" />
          {q ? t('search.results', { n: fmtNum(grid.length) }) : (category === 'all' ? t('home.moreToLove') : t(`cat.${category}`))}
          <span className="h-px w-8 bg-zinc-300" />
        </h2>
        {!catalog ? (
          <p className="text-center text-sm text-zinc-500 py-10">{t('common.loading')}</p>
        ) : grid.length === 0 && !loading ? (
          <div className="mx-3 bg-white rounded-2xl p-8 text-center space-y-2">
            <Package className="w-10 h-10 text-zinc-300 mx-auto" />
            <p className="text-sm text-zinc-600">{q ? t('search.none') : t('store.emptyCategory')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 px-3">
            {grid.map((p) => <ProductCard key={p.id} p={p} />)}
          </div>
        )}
        <div ref={sentinel} className="h-8" />
        {loading && <p className="text-center text-xs text-zinc-500 flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />{t('home.loadingMore')}</p>}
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

function GiftBoxTab() {
  const { t, fmtNum, fmtPrice, boxItems, removeFromBox, clearBox, buy, openProduct, nameOf, go } = useApp();
  const total = boxItems.reduce((sum, p) => sum + (p.price || 0), 0);
  const currency = boxItems[0]?.currency || 'ILS';

  const share = () => {
    const lines = boxItems.map((p) => `🎁 ${nameOf(p)} - ${fmtPrice(p.price, p.currency)}\n${p.link}`);
    const text = `${t('box.shareText')}\n\n${lines.join('\n\n')}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="p-3 space-y-3 animate-fadeIn">
      <div className="text-center space-y-0.5 pt-1">
        <h2 className="text-xl font-black text-zinc-900 flex items-center justify-center gap-2"><Gift className="w-5 h-5 text-orange-500" />{t('box.title')}</h2>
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
          <div className="relative aspect-square max-w-md mx-auto rounded-3xl overflow-hidden bg-gradient-to-br from-teal-50 via-orange-50 to-amber-50 border border-teal-200">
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

          <div className="bg-white rounded-2xl p-3 flex items-center justify-between">
            <span className="text-sm font-bold text-zinc-700">{t('box.total')} · {t('box.items', { n: fmtNum(boxItems.length) })}</span>
            <span className="text-xl font-black text-rose-600">{fmtPrice(total, currency)}</span>
          </div>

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
                  <p className="text-sm font-black text-rose-600">{fmtPrice(p.price, p.currency)}</p>
                </div>
                <button onClick={() => buy(p)} className="px-3 py-1.5 rounded-full bg-gradient-to-r from-orange-600 to-rose-600 text-white text-[11px] font-black flex items-center gap-1 shrink-0">
                  {t('product.buy')} <ExternalLink className="w-3 h-3" />
                </button>
                <button onClick={() => removeFromBox(p)} aria-label={t('fav.remove')} className="p-1.5 text-zinc-400 shrink-0"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
          <button onClick={clearBox} className="w-full py-2 text-xs font-bold text-zinc-500">{t('box.clear')}</button>
        </>
      )}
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

function MagicTab() {
  const { t, lang, dir, BackIcon, fmtNum, fmtPrice, fmtDate, catalog, products, isDemo, nameOf, category, setCategory, favorites, setLang, toggleFavorite, buy, openProduct, go, fileRef, uploadedImage, message, setMessage, shownMessage, visible, setSelected, showToast, favItems, query, canInstall, install } = useApp();
    const [scanning, setScanning] = useState(false);
    const [unlocked, setUnlocked] = useState(false);
    return (
      <div className="p-4 md:p-6 space-y-5">
        <div className="text-center space-y-1.5">
          <h2 className="text-xl font-black text-zinc-900">{t('magic.title')}</h2>
          <p className="text-xs text-zinc-500">{t('magic.subtitle')}</p>
        </div>
        <div className="relative mx-auto max-w-sm rounded-3xl overflow-hidden border-2 border-amber-500/40 bg-zinc-950 aspect-[3/4] flex flex-col items-center justify-center p-6">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-purple-900/25 via-zinc-950 to-black" />
          {['top-5 left-5 border-t-2 border-l-2 rounded-tl-lg', 'top-5 right-5 border-t-2 border-r-2 rounded-tr-lg', 'bottom-5 left-5 border-b-2 border-l-2 rounded-bl-lg', 'bottom-5 right-5 border-b-2 border-r-2 rounded-br-lg']
            .map((c) => <div key={c} className={`absolute w-8 h-8 border-amber-400 ${c}`} />)}
          {scanning && <div className="absolute left-4 right-4 h-1 bg-gradient-to-r from-transparent via-amber-400 to-transparent shadow-[0_0_15px_#fbbf24] z-30 animate-scan" />}

          <div className="relative z-20" style={{ perspective: '800px' }}>
            <div className={`relative w-60 h-72 rounded-2xl p-3 bg-gradient-to-b from-amber-300 via-amber-500 to-amber-700 shadow-2xl preserve-3d ${unlocked ? 'ring-4 ring-teal-500/60' : ''}`}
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
            className="w-full text-xs bg-teal-50 text-teal-700 border border-teal-200 px-3 py-2.5 rounded-xl font-bold flex items-center justify-center gap-1.5">
            <Upload className="w-3.5 h-3.5" /><span>{t('product.upload')}</span>
          </button>
          <textarea rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t('frame.messagePlaceholder')}
            className="w-full bg-white border border-zinc-200 rounded-xl p-2.5 text-xs text-zinc-800 outline-none focus:border-teal-500" />
        </div>
      </div>
    );
}

function AdvisorTab() {
  const { t, lang, dir, BackIcon, fmtNum, fmtPrice, fmtDate, catalog, products, isDemo, nameOf, category, setCategory, favorites, setLang, toggleFavorite, buy, openProduct, go, fileRef, uploadedImage, message, setMessage, shownMessage, visible, setSelected, showToast, favItems, query, canInstall, install } = useApp();
    const [who, setWho] = useState('her');
    const [budget, setBudget] = useState(400);
    const map = { her: ['girls', 'frames', 'cameras', 'printers'], kids: ['cameras', 'printers', 'accessories'], photo: ['cameras', 'printers', 'accessories'], home: ['frames', 'printers'] };
    const results = products
      .filter((p) => map[who].includes(p.category) && p.price <= budget)
      .sort((a, b) => (b.sales || 0) - (a.sales || 0))
      .slice(0, 9);
    return (
      <div className="p-4 md:p-6 space-y-5">
        <div className="bg-gradient-to-r from-teal-50 to-orange-50 border border-teal-200 rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white border border-teal-200 flex items-center justify-center shrink-0">
            <Wand2 className="w-5 h-5 text-teal-600" />
          </div>
          <div>
            <h2 className="text-sm font-black text-zinc-900">{t('advisor.title')}</h2>
            <p className="text-[11px] text-zinc-500">{t('advisor.subtitle')}</p>
          </div>
        </div>
        <div className="space-y-2">
          <p className="text-xs font-bold text-zinc-700">{t('advisor.forWho')}</p>
          <div className="grid grid-cols-2 gap-2">
            {['her', 'kids', 'photo', 'home'].map((k) => (
              <button key={k} onClick={() => setWho(k)}
                className={`py-2.5 rounded-xl text-xs font-bold border ${who === k ? 'bg-teal-600 text-white border-teal-600' : 'bg-white text-zinc-700 border-zinc-200'}`}>
                {t(`advisor.${k}`)}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-zinc-700">
            <span>{t('advisor.budget')}</span>
            <span className="text-teal-600">{fmtPrice(budget)}</span>
          </div>
          <input type="range" min={50} max={1500} step={10} value={budget} onChange={(e) => setBudget(Number(e.target.value))}
            className="w-full accent-teal-600" />
        </div>
        <p className="text-sm font-black text-zinc-900">{t('advisor.results', { n: fmtNum(results.length) })}</p>
        {results.length === 0 ? (
          <p className="text-xs text-zinc-500 bg-white border border-zinc-200 rounded-2xl p-4">{t('advisor.none')}</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {results.map((p) => <ProductCard key={p.id} p={p} />)}
          </div>
        )}
        <OccasionReminder />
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
            <button onClick={() => go('store')} className="mt-2 px-5 py-2.5 rounded-xl bg-teal-600 text-white font-black text-xs">{t('fav.browse')}</button>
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
                  <button onClick={() => buy(p)} className="px-3 py-1.5 rounded-xl bg-teal-600 text-white text-[11px] font-black flex items-center gap-1">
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
      </div>
    );
}

function SettingsTab() {
  const { t, lang, dir, BackIcon, fmtNum, fmtPrice, fmtDate, catalog, products, isDemo, nameOf, category, setCategory, favorites, setLang, toggleFavorite, buy, openProduct, go, fileRef, uploadedImage, message, setMessage, shownMessage, visible, setSelected, showToast, favItems, query, canInstall, install } = useApp();
    return (
      <div className="p-4 md:p-6 space-y-5">
        <h2 className="text-xl font-black text-zinc-900 flex items-center gap-2">
          <Settings className="w-5 h-5 text-teal-600" /><span>{t('settings.title')}</span>
        </h2>

        <section className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3">
          <p className="text-xs font-bold text-zinc-700 flex items-center gap-1.5"><Globe className="w-4 h-4 text-teal-600" />{t('settings.language')}</p>
          <div className="grid grid-cols-3 gap-2">
            {Object.entries(LANGS).map(([code, info]) => (
              <button key={code} onClick={() => setLang(code)} lang={code} dir={info.dir}
                className={`py-3 rounded-xl text-sm font-bold border flex items-center justify-center gap-1.5 ${lang === code ? 'bg-teal-600 text-white border-teal-600' : 'bg-zinc-50 text-zinc-700 border-zinc-200'}`}>
                {lang === code && <Check className="w-4 h-4" />}
                {info.name}
              </button>
            ))}
          </div>
        </section>

        <section className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3">
          <p className="text-xs font-bold text-zinc-700 flex items-center gap-1.5"><Smartphone className="w-4 h-4 text-teal-600" />{t('install.title')}</p>
          {canInstall ? (
            <button onClick={install} className="w-full py-2.5 rounded-xl bg-teal-600 text-white font-black text-xs flex items-center justify-center gap-1.5">
              <Download className="w-4 h-4" />{t('install.button')}
            </button>
          ) : (
            <p className="text-[11px] text-zinc-500 leading-relaxed">{t('install.hint')}</p>
          )}
        </section>

        <p className="text-[11px] text-zinc-500 text-center">{t('app.name')} • {t('settings.version')} {APP_VERSION}</p>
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
  useEffect(() => {
    fetch('./data/products.json', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setCatalog({ demo: Boolean(d.demo), season: sanitizeSeason(d.season), products: sanitizeList(d.products) }))
      .catch(() => setCatalog({ products: [] }));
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
  const [query, setQuery] = useState('');
  const [queryInput, setQueryInput] = useState('');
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
    setBoxItems((prev) => [...prev, safe]);
    showToast(t('box.added'));
  };
  const clearBox = () => setBoxItems([]);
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
  const ctx = { t, lang, dir, BackIcon, fmtNum, fmtPrice, fmtDate, catalog, products, isDemo, nameOf, category, setCategory, favorites, favItems, setLang, toggleFavorite, buy, openProduct, go, fileRef, uploadedImage, message, setMessage, shownMessage, visible, setSelected, showToast, query, canInstall, install, boxItems, inBox, toggleBox, removeFromBox, clearBox, addManyToBox };

  const navItems = [
    { id: 'store', icon: Gift },
    { id: 'magic', icon: Scan },
    { id: 'advisor', icon: Wand2 },
    { id: 'favorites', icon: Heart, count: favorites.length },
    { id: 'settings', icon: Settings }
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

        <header className="sticky top-0 z-40 bg-gradient-to-r from-teal-700 via-teal-600 to-emerald-500 px-3 pt-3 pb-3 space-y-2.5 shadow-md">
          <div className="flex items-center justify-between gap-2">
            <button className="flex items-center gap-2" onClick={() => { setQueryInput(''); go('store'); }}>
              <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shadow">
                <Sparkles className="w-5 h-5 text-teal-600" />
              </div>
              <div className="text-start">
                <h1 className="text-base font-black text-white leading-tight">{t('app.name')}</h1>
                <p className="text-[10px] text-white/80">{t('app.tagline')}</p>
              </div>
            </button>
            <button onClick={() => go('favorites')} aria-label={t('nav.favorites')} className="relative p-2 text-white">
              <Heart className="w-6 h-6" />
              {favorites.length > 0 && (
                <span className="absolute top-0.5 end-0.5 min-w-4 h-4 px-1 rounded-full bg-white text-rose-600 text-[10px] font-black flex items-center justify-center">{fmtNum(favorites.length)}</span>
              )}
            </button>
          </div>
          {/* شريط البحث */}
          <form role="search" onSubmit={(e) => { e.preventDefault(); setQuery(queryInput.trim().slice(0, 80)); go('store'); }}
            className="flex items-center gap-1 bg-white rounded-full p-1 ps-3.5 shadow">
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
              className="flex-1 bg-transparent py-1.5 text-sm text-zinc-900 outline-none placeholder:text-zinc-400 min-w-0"
            />
            {queryInput && (
              <button type="button" aria-label={t('search.clear')} onClick={() => { setQueryInput(''); setQuery(''); }} className="p-1 text-zinc-400">
                <X className="w-4 h-4" />
              </button>
            )}
            <button type="submit" className="shrink-0 rounded-full bg-gradient-to-r from-orange-600 to-rose-600 text-white text-xs font-black px-4 py-2">
              {t('search.button')}
            </button>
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
              {tab === 'box' && <GiftBoxTab />}
            </>
          )}
        </main>

        <p className="px-4 pt-3 text-center text-[10px] text-zinc-400">{t('disclosure')}</p>
        <p className="px-4 pb-3 pt-1 text-center text-[10px] text-zinc-500 space-x-3 rtl:space-x-reverse">
          <a href="./about.html" className="underline">{t('footer.about')}</a>
          <a href="./privacy.html" className="underline">{t('footer.privacy')}</a>
        </p>

        {boxItems.length > 0 && tab !== 'box' && (
          <button onClick={() => go('box')}
            className="fixed bottom-[72px] inset-x-0 mx-auto z-40 w-[92%] max-w-sm rounded-full bg-gradient-to-r from-orange-600 to-rose-600 text-white shadow-xl shadow-orange-500/30 ps-2 pe-4 py-2 flex items-center gap-2 animate-popIn">
            <span className="flex -space-x-2 rtl:space-x-reverse">
              {boxItems.slice(-3).map((p) => (
                <span key={p.id} className="w-8 h-8 rounded-full bg-white border-2 border-white overflow-hidden"><ProductImage product={p} alt="" className="w-full h-full" /></span>
              ))}
            </span>
            <span className="flex-1 text-start text-sm font-black">{t('box.open', { n: fmtNum(boxItems.length) })}</span>
            <span className="text-sm font-black" dir="ltr">{fmtPrice(boxItems.reduce((s, p) => s + (p.price || 0), 0), boxItems[0]?.currency)}</span>
          </button>
        )}

        <nav className="fixed bottom-0 inset-x-0 mx-auto w-full max-w-md md:max-w-2xl lg:max-w-5xl bg-white/95 backdrop-blur-xl border-t border-zinc-200 px-2 py-2 z-40">
          <div className="grid grid-cols-5 gap-1">
            {navItems.map(({ id, icon: Icon, count }) => {
              const active = !selected && tab === id;
              return (
                <button key={id} onClick={() => go(id)}
                  className={`relative flex flex-col items-center justify-center py-1.5 rounded-2xl transition ${active ? 'text-teal-700' : 'text-zinc-500'}`}>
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
