import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Building2, FileText, BarChart3, Settings, Play, Pause, Lock, LogOut, Globe, Check, Clock,
  AlertTriangle, Smartphone, Download, ExternalLink, Sparkles, Crown, MessageCircle, Send, Package, Clapperboard, Copy, ShoppingBag, Wallet } from 'lucide-react';
import { LANGS } from '../i18n.js';
import Orders, { CjPanel, StorefrontPanel, tokenFromPin, ReviewsPanel } from './Orders.jsx';
// المكتب ثلاثي الأبعاد بينزل بس لما تفتحه (مكتبة three كبيرة)
const Office3D = React.lazy(() => import('./Office3D.jsx'));
// المكتب إلك إنت، فبيضل بالعربي والعبري والإنجليزي
const OFFICE_LANGS = ['ar', 'he', 'en'];
import { openData } from '../shared/vault.js';
import { STAFF, DEPARTMENTS, translateOffice } from './strings.js';

// =====================================================================
// تطبيق المكتب: منفصل عن المتجر، بس لصاحب المتجر
// =====================================================================
// تقارير المكتب مشفّرة بملف office.enc — الرمز هو مفتاح فك التشفير (مش موجود بالتطبيق أبداً)
const VAULT_URL = '../data/office.enc';
// المكتب صار على عنوان منفصل، فرابط المتجر لازم يكون كامل (مش "../")
const STORE_URL = import.meta.env.VITE_STORE_URL || 'https://aboyonismohamed7-sketch.github.io/magic-moment/';
const loadVault = () => fetch(VAULT_URL, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const MAX_TRIES = 5;
const LOCK_MINUTES = 15;
// العرض كله بياخد حوالي نص دقيقة مهما كبر الفريق
const DEMO_STEP_MS = Math.max(150, Math.round(30000 / STAFF.length));

const store = {
  get(k, f) { try { const v = localStorage.getItem(k); return v == null ? f : JSON.parse(v); } catch { return f; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* تجاهل */ } }
};
const session = {
  get(k) { try { return sessionStorage.getItem(k) === '1'; } catch { return false; } },
  set(k, on) { try { on ? sessionStorage.setItem(k, '1') : sessionStorage.removeItem(k); } catch { /* تجاهل */ } }
};
const detectLang = () => {
  const saved = store.get('mmo.lang', null);
  if (saved && LANGS[saved]) return saved;
  const nav = navigator.language || 'ar';
  return nav.startsWith('he') || nav.startsWith('iw') ? 'he' : nav.startsWith('en') ? 'en' : 'ar';
};

// ترجمة قيم داخل الرسائل (نوع المشكلة، الصفحة، اللغة)
const localParams = (t, params = {}) => ({
  ...params,
  ...(params.type ? { type: t(`dtype.${params.type}`) } : {}),
  ...(params.page ? { page: t(`page.${params.page}`) } : {}),
  ...(params.id && t(`season.${params.id}`) !== `season.${params.id}` ? { name: t(`season.${params.id}`) } : {}),
  ...(params.cat && t(`cat.${params.cat}`) !== `cat.${params.cat}` ? { cat: t(`cat.${params.cat}`) } : {}),
  ...(params.what ? { what: t(`psy.what.${params.what}`) } : {}),
  ...(params.lang && LANGS[params.lang] ? { lang: LANGS[params.lang].name } : {})
});

const STATUS_DOT = { working: 'bg-sky-400 animate-pulse', done: 'bg-emerald-400', error: 'bg-rose-500', warning: 'bg-orange-400', waiting: 'bg-amber-400', idle: 'bg-zinc-500' };
const STATUS_CHIP = {
  done: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  working: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  waiting: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  warning: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
  error: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  idle: 'bg-zinc-800 text-zinc-300 border-zinc-700'
};

// --- رسمة المكتب لكل موظف ---
function DeskScene({ look, state, female, boss }) {
  const working = state === 'working';
  const screen = { working: '#0EA5E9', done: '#10B981', error: '#EF4444', warning: '#F97316', waiting: '#F59E0B', idle: '#3F3F46' }[state] || '#3F3F46';
  return (
    <svg viewBox="0 0 160 120" className="w-full h-auto" aria-hidden="true">
      <g className={working ? 'animate-bob' : ''}>
        {female && <path d="M58 40 Q58 18 80 18 Q102 18 102 40 L104 70 L56 70 Z" fill={look.hair} />}
        <rect x="62" y="58" width="36" height="34" rx="12" fill={look.shirt} />
        {boss && <path d="M76 60 L80 72 L84 60 Z" fill="#7F1D1D" />}
        <circle cx="80" cy="42" r="15" fill={look.skin} />
        {female
          ? <path d="M65 38 Q66 24 80 24 Q94 24 95 38 Q88 30 80 31 Q72 30 65 38 Z" fill={look.hair} />
          : <path d="M65 40 Q64 25 80 25 Q96 25 95 40 Q92 31 80 32 Q68 31 65 40 Z" fill={look.hair} />}
        {boss && <path d="M70 22 L74 14 L80 20 L86 14 L90 22 Z" fill="#FBBF24" />}
        <circle cx="74.5" cy="43" r="1.6" fill="#1F2937" />
        <circle cx="85.5" cy="43" r="1.6" fill="#1F2937" />
        {state === 'error'
          ? <path d="M75 51 Q80 47 85 51" stroke="#1F2937" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          : <path d="M75 49 Q80 53 85 49" stroke="#1F2937" strokeWidth="1.6" fill="none" strokeLinecap="round" />}
      </g>
      <rect x="10" y="86" width="140" height="10" rx="3" fill="#8B5E34" />
      <rect x="18" y="96" width="8" height="22" fill="#6B4423" />
      <rect x="134" y="96" width="8" height="22" fill="#6B4423" />
      <g className={working ? 'animate-type' : ''}>
        <ellipse cx="68" cy="84" rx="6" ry="3.5" fill={look.skin} />
        <ellipse cx="92" cy="84" rx="6" ry="3.5" fill={look.skin} />
      </g>
      <rect x="62" y="82" width="36" height="4" rx="1.5" fill="#27272A" />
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
      <rect x="20" y="74" width="12" height="12" rx="2" fill="#F5F5F4" />
      <path d="M32 77 Q37 80 32 83" stroke="#F5F5F4" strokeWidth="2" fill="none" />
      {(state === 'waiting' || state === 'idle') && (
        <g className="animate-steam" opacity="0.7">
          <path d="M24 70 Q22 66 25 62" stroke="#A1A1AA" strokeWidth="1.5" fill="none" strokeLinecap="round" />
          <path d="M28 70 Q26 65 29 61" stroke="#A1A1AA" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        </g>
      )}
      <rect x="40" y="78" width="9" height="8" rx="1.5" fill="#B45309" />
      <path d="M44.5 78 Q40 70 43 66 M44.5 78 Q48 70 47 65" stroke="#22C55E" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    </svg>
  );
}

// --- شاشة الدخول: الرمز بيفك تشفير التقارير ---
function Gate({ t, onEnter, lang, setLang }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [noData, setNoData] = useState(false);
  const [lockUntil, setLockUntil] = useState(() => store.get('mmo.lock', { tries: 0, until: 0 }).until);
  const locked = lockUntil > Date.now();
  const minutes = Math.max(1, Math.ceil((lockUntil - Date.now()) / 60000));

  const submit = async (e) => {
    e.preventDefault();
    if (locked || !pin || busy) return;
    setBusy(true);
    const box = await loadVault();
    if (!box) { setNoData(true); setBusy(false); return; }
    try {
      const data = await openData(box, pin);
      store.set('mmo.lock', { tries: 0, until: 0 });
      onEnter(pin, data);
    } catch {
      const st = store.get('mmo.lock', { tries: 0, until: 0 });
      const tries = (st.tries || 0) + 1;
      const until = tries >= MAX_TRIES ? Date.now() + LOCK_MINUTES * 60000 : 0;
      store.set('mmo.lock', { tries: until ? 0 : tries, until });
      setLockUntil(until);
      setError(true);
    }
    setPin('');
    setBusy(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-5 text-center">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-emerald-400 to-sky-600 flex items-center justify-center">
          <Building2 className="w-8 h-8 text-black" />
        </div>
        <div>
          <h1 className="text-xl font-black text-white">{t('app.name')}</h1>
          <p className="text-xs text-zinc-400 mt-1">{t('gate.subtitle')}</p>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <input type="password" inputMode="numeric" autoComplete="off" maxLength={64} disabled={locked || busy} value={pin} dir="ltr"
            onChange={(e) => setPin(e.target.value)} placeholder={t('gate.pin')} aria-label={t('gate.pin')}
            className={`w-full text-center tracking-[0.4em] bg-zinc-900 border rounded-2xl px-4 py-3 text-lg text-white outline-none ${error ? 'border-rose-500' : 'border-zinc-700 focus:border-emerald-400'}`} />
          <button type="submit" disabled={locked || busy} className="w-full py-3 rounded-2xl bg-emerald-500 disabled:opacity-40 text-black font-black flex items-center justify-center gap-2">
            <Lock className="w-4 h-4" />{busy ? t('gate.unlocking') : t('gate.enter')}
          </button>
        </form>
        {locked && <p className="text-xs text-rose-400">{t('gate.locked', { n: minutes })}</p>}
        {error && !locked && <p className="text-xs text-rose-400">{t('gate.wrong')}</p>}
        {noData && <p className="text-xs text-amber-300">{t('gate.noData')}</p>}
        <p className="text-[11px] text-zinc-500">{t('gate.secure')}</p>
        <div className="flex justify-center gap-2">
          {Object.entries(LANGS).map(([code, info]) => (
            <button key={code} onClick={() => setLang(code)} className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${lang === code ? 'bg-zinc-100 text-black border-zinc-100' : 'border-zinc-700 text-zinc-300'}`}>{info.name}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

// --- المكتب ---
function OfficeFloor({ t, status, fmtDate, earnings }) {
  const [demoStep, setDemoStep] = useState(-1);
  const [now, setNow] = useState(() => new Date());
  const playing = demoStep >= 0;
  const real = useMemo(() => Object.fromEntries((status?.employees || []).map((e) => [e.id, e])), [status]);

  useEffect(() => { const id = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(id); }, []);
  useEffect(() => {
    if (!playing || demoStep > STAFF.length) return;
    const id = setTimeout(() => setDemoStep((s) => s + 1), DEMO_STEP_MS);
    return () => clearTimeout(id);
  }, [demoStep, playing]);

  const logText = (entry, female) => {
    if (!entry) return t('office.noNews');
    let key = entry.key === 'skipped' ? `log.skipped.${entry.params?.reason}` : `log.${entry.key}`;
    if (female && t(`${key}.f`) !== `${key}.f`) key = `${key}.f`;
    return t(key, localParams(t, entry.params));
  };
  const stateOf = (id, i) => {
    if (!playing) return real[id]?.status || 'idle';
    if (i < demoStep) return 'done';
    if (i === demoStep) return 'working';
    return 'waiting';
  };
  const bubbleOf = (m, i) => {
    if (!playing) return logText(real[m.id]?.log?.[real[m.id].log.length - 1], m.female);
    if (i === demoStep) return t(`demo.${m.id}`);
    return i < demoStep ? '✅' : '☕';
  };
  const night = now.getHours() < 6 || now.getHours() >= 19;
  const finished = playing && demoStep >= STAFF.length;
  const [openDepts, setOpenDepts] = useState({});
  const totals = status?.totals || {};

  return (
    <div className="space-y-5">
      {/* الجدار: شباك، لوحة الشركة، ساعة */}
      <div className="rounded-3xl overflow-hidden border border-zinc-800 bg-gradient-to-b from-[#1E2A2A] to-[#121A1C] p-4">
        <div className="flex items-center justify-between gap-3">
          <div className={`w-24 h-16 rounded-xl border-4 border-[#4B3B2E] relative overflow-hidden ${night ? 'bg-gradient-to-b from-indigo-950 to-indigo-800' : 'bg-gradient-to-b from-sky-400 to-sky-200'}`}>
            <div className="absolute inset-y-0 left-1/2 w-1 bg-[#4B3B2E]" />
            <div className={`absolute top-2 end-3 w-4 h-4 rounded-full ${night ? 'bg-zinc-100' : 'bg-amber-300'}`} />
          </div>
          <div className="text-center flex-1">
            <div className="inline-flex items-center gap-1.5 bg-black/40 border border-emerald-500/40 rounded-xl px-3 py-1.5">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span className="text-sm font-black text-emerald-300">{t('office.staffCount', { n: STAFF.length })}</span>
            </div>
            <p className="text-[10px] text-zinc-400 mt-1">{t('office.open')}</p>
          </div>
          <div className="w-14 h-14 rounded-full bg-zinc-100 border-4 border-[#4B3B2E] flex items-center justify-center">
            <span className="text-[11px] font-black text-zinc-900" dir="ltr">{now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
        </div>
      </div>

      {/* الحالة العامة */}
      {status && (
        <div className={`rounded-2xl p-3 border text-xs font-bold flex items-center gap-2 ${status.mode === 'live' ? STATUS_CHIP.done : status.mode === 'error' ? STATUS_CHIP.error : STATUS_CHIP.waiting}`}>
          {status.mode === 'live' ? <Check className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {t(`mode.${status.mode}`)}
        </div>
      )}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
        {[['sum.products', totals.products ?? 0], ['sum.new', totals.newProducts ?? 0], ['sum.videos', totals.videosMade ?? 0], ['sum.cost', `$${Number(totals.videoCostUsd || 0).toFixed(2)}`], ['sum.health', totals.health != null ? `${totals.health}%` : '—']].map(([k, v]) => (
          <div key={k} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3">
            <p className="text-[10px] text-zinc-400">{t(k)}</p>
            <p className="text-lg font-black text-white" dir="ltr">{v}</p>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="bg-gradient-to-br from-emerald-900/60 to-zinc-900 border border-emerald-500/40 rounded-2xl p-3">
          <p className="text-[10px] text-emerald-300">{t('sum.earnings')}</p>
          <p className="text-lg font-black text-white" dir="ltr">{earnings?.days30 ? `$${Number(earnings.days30.amount).toFixed(2)}` : '—'}</p>
          {earnings?.days30 && <p className="text-[10px] text-zinc-400">{t('sum.orders', { n: earnings.days30.orders })}</p>}
        </div>
        <div className="bg-gradient-to-br from-rose-900/50 to-zinc-900 border border-rose-500/40 rounded-2xl p-3">
          <p className="text-[10px] text-rose-300">{t('sum.season')}</p>
          <p className="text-sm font-black text-white">{totals.season ? t(`season.${totals.season.id}`) : '—'}</p>
          {totals.season && <p className="text-[10px] text-zinc-400" dir="ltr">{totals.season.date}</p>}
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] text-zinc-400">
        <p className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" />{t('team.lastRun')}: <span className="text-zinc-200">{status?.lastRun ? fmtDate(status.lastRun) : '—'}</span></p>
        <p className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" />{t('team.nextRun')}: <span className="text-zinc-200">{status?.nextRun ? fmtDate(status.nextRun) : '—'}</span></p>
      </div>

      <div className="flex items-center justify-between gap-2 sticky top-[57px] z-20 bg-[#0B1012]/95 backdrop-blur py-2">
        <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${playing ? 'bg-purple-500/15 text-purple-300 border-purple-500/40' : STATUS_CHIP.done}`}>
          {playing ? t('office.demoBadge') : t('office.real')}
        </span>
        <button onClick={() => setDemoStep(playing ? -1 : 0)}
          className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 ${playing ? 'bg-zinc-800 text-zinc-200' : 'bg-purple-500 text-white'}`}>
          {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {playing ? t('office.stop') : t('office.play')}
        </button>
      </div>
      {finished && <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/40 p-3 text-xs font-bold text-emerald-300 text-center">{t('office.demo.done')}</div>}

      {/* الأقسام */}
      {DEPARTMENTS.map((dept) => {
        const all = STAFF.map((m, i) => ({ ...m, i })).filter((m) => m.dept === dept);
        // الأقسام الكبيرة بتبيّن أول 8 وبتنفتح بكبسة
        const big = all.length > 12;
        const members = big && !openDepts[dept] ? all.slice(0, 8) : all;
        return (
          <section key={dept} className="rounded-3xl border border-zinc-800 bg-gradient-to-b from-[#171C22] to-[#0F1316] p-3 space-y-3">
            <h2 className="text-sm font-black text-white flex items-center gap-2 px-1">
              {dept === 'management' ? <Crown className="w-4 h-4 text-amber-400" /> : <Building2 className="w-4 h-4 text-emerald-400" />}
              {t(`dept.${dept}`)}
              <span className="text-[10px] font-bold text-zinc-500">({all.length})</span>
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {members.map((m) => {
                const state = stateOf(m.id, m.i);
                return (
                  <div key={m.id} className={`relative rounded-2xl border bg-gradient-to-b from-[#221C2E] to-[#15121C] p-2 pt-3 transition ${state === 'working' ? 'border-sky-400 shadow-[0_0_20px_rgba(56,189,248,0.25)]' : 'border-zinc-800'}`}>
                    <span className="absolute top-2 start-2 w-5 h-5 rounded-full bg-black/50 text-[10px] font-black text-zinc-300 flex items-center justify-center">{m.i + 1}</span>
                    <div className="mx-1 mb-1 min-h-[3.2rem] rounded-xl bg-white text-zinc-900 text-[10px] leading-snug font-semibold px-2 py-1.5 relative">
                      <span className="line-clamp-3">{bubbleOf(m, m.i)}</span>
                      <span className="absolute -bottom-1.5 start-1/2 w-3 h-3 bg-white rotate-45" />
                    </div>
                    <DeskScene look={m.look} state={state} female={m.female} boss={m.id === 'manager'} />
                    <div className="flex items-center justify-between gap-1 px-1">
                      <div className="min-w-0">
                        <p className="text-xs font-black text-white truncate">{t(`emp.${m.id}.name`)}</p>
                        <p className="text-[9px] text-zinc-400 truncate">{t(`emp.${m.id}.job`)}</p>
                      </div>
                      <span className={`shrink-0 w-2.5 h-2.5 rounded-full ${STATUS_DOT[state] || STATUS_DOT.idle}`} />
                    </div>
                  </div>
                );
              })}
            </div>
            {big && (
              <button onClick={() => setOpenDepts((o) => ({ ...o, [dept]: !o[dept] }))}
                className="w-full py-2 rounded-xl border border-zinc-700 text-xs font-bold text-emerald-300">
                {openDepts[dept] ? t('office.showLess') : t('office.showAll', { n: all.length })}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}

// --- التقارير ---
function Reports({ t, status }) {
  if (!status) return <p className="text-sm text-zinc-400">{t('team.noStatus')}</p>;
  const byId = Object.fromEntries(status.employees.map((e) => [e.id, e]));
  return (
    <div className="space-y-3">
      {STAFF.map((m, i) => {
        const e = byId[m.id] || { status: 'idle', processed: 0, log: [] };
        const logText = (entry) => {
          let key = entry.key === 'skipped' ? `log.skipped.${entry.params?.reason}` : `log.${entry.key}`;
          if (m.female && t(`${key}.f`) !== `${key}.f`) key = `${key}.f`;
          return t(key, localParams(t, entry.params));
        };
        return (
          <div key={m.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-xl text-white text-sm font-black flex items-center justify-center shrink-0" style={{ background: m.look.shirt }}>{i + 1}</span>
                <div>
                  <p className="text-sm font-black text-white">{t(`emp.${m.id}.name`)} <span className="text-[11px] font-bold text-zinc-400">• {t(`emp.${m.id}.job`)}</span></p>
                  <p className="text-[11px] text-zinc-400">{t(`emp.${m.id}.role`)}</p>
                </div>
              </div>
              <span className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full border ${STATUS_CHIP[e.status] || STATUS_CHIP.idle}`}>{t(`status.${e.status}${m.female ? '.f' : ''}`)}</span>
            </div>
            <p className="text-[11px] text-zinc-500">{t('team.processed', { n: e.processed || 0 })}</p>
            <ul className="space-y-1">
              {e.log.slice(-4).map((entry, k) => (
                <li key={k} className={`text-[11px] rounded-lg px-2 py-1 ${entry.key === 'error' ? 'bg-rose-500/10 text-rose-300' : 'bg-zinc-950 text-zinc-300'}`}>{logText(entry)}</li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

// --- الإحصائيات (من أرشيف سارة) ---
function Stats({ t, history, locale }) {
  const days = history?.days || [];
  if (!days.length) return <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 text-center text-sm text-zinc-400">{t('stats.empty')}</div>;
  const recent = days.slice(-14);
  const series = [['stats.products', 'products', 'bg-amber-400'], ['stats.commission', 'commission', 'bg-emerald-400'], ['stats.videos', 'videos', 'bg-purple-400']];
  return (
    <div className="space-y-4">
      <h2 className="text-sm font-black text-white">{t('stats.title')}</h2>
      {series.map(([label, key, color]) => {
        const max = Math.max(1, ...recent.map((d) => d[key] || 0));
        return (
          <div key={key} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-2">
            <p className="text-xs font-bold text-zinc-300">{t(label)}</p>
            <div className="flex items-end gap-1 h-28" dir="ltr">
              {recent.map((d) => (
                <div key={d.date} className="flex-1 flex flex-col items-center gap-1">
                  <span className="text-[8px] text-zinc-400">{d[key] || 0}</span>
                  <div className={`w-full rounded-t ${color}`} style={{ height: `${Math.max(3, ((d[key] || 0) / max) * 80)}px` }} />
                  <span className="text-[8px] text-zinc-500">{new Date(d.date).toLocaleDateString(locale, { day: 'numeric', month: 'numeric' })}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// --- الإعدادات ---
// =====================================================================
// صفحة علي إكسبريس: أي حساب مربوط، للمتى، وكيف تدفع للطلبيات
// =====================================================================
export function AePanel({ t, status, fmtDate }) {
  const me = (status?.employees || []).find((e) => e.id === 'aeLink');
  const info = [...(me?.log || [])].reverse().find((l) => l.key === 'ae.link')?.params || null;
  const now = Date.now();
  const state = !info ? 'pending' : !(info.refreshUntil > now) ? 'notLinked' : info.refreshUntil < now + 3 * 86_400_000 ? 'expiring' : 'connected';
  const tone = { connected: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30', expiring: 'text-amber-300 bg-amber-500/10 border-amber-500/30', notLinked: 'text-rose-300 bg-rose-500/10 border-rose-500/30', pending: 'text-sky-300 bg-sky-500/10 border-sky-500/30' }[state];
  const when = (ms) => (ms ? fmtDate(new Date(ms).toISOString()) : '—');
  return (
    <div className="space-y-4">
      <div className="rounded-3xl bg-gradient-to-br from-orange-600/25 to-red-600/10 border border-orange-500/30 p-4">
        <h2 className="text-lg font-black text-white flex items-center gap-2"><Package className="w-5 h-5 text-orange-400" />{t('ae.title')}</h2>
        <p className="text-xs text-zinc-300 mt-1">{t('ae.sub')}</p>
        <span className={`inline-flex items-center gap-1.5 mt-3 px-3 py-1 rounded-full border text-xs font-black ${tone}`}>
          {state === 'connected' ? <Check className="w-3.5 h-3.5" /> : state === 'pending' ? <Clock className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}{t(`ae.${state}`)}
        </span>
      </div>
      {/* تجديد الربط بكبستين: 1) موافقة عند علي إكسبريس 2) نسخ الكود وتشغيله بـGitHub (صفحة لومي بتوجّهك) */}
      {(state === 'notLinked' || state === 'expiring') && import.meta.env.VITE_API_URL && (
        <div className="rounded-2xl bg-rose-500/10 border border-rose-500/40 p-4 space-y-2" data-ae-relink>
          <p className="text-sm font-black text-rose-100">{t('ae.relinkTitle')}</p>
          <ol className="list-decimal ps-5 text-xs text-rose-50 space-y-1"><li>{t('ae.relink1')}</li><li>{t('ae.relink2')}</li><li>{t('ae.relink3')}</li></ol>
          <a href={`${import.meta.env.VITE_API_URL}/ae/authorize`} target="_blank" rel="noopener noreferrer" className="block text-center py-3 rounded-xl bg-orange-500 text-black font-black text-sm">{t('ae.relinkBtn')}</a>
        </div>
      )}
      <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 space-y-3 text-sm">
        <div><p className="text-[11px] text-zinc-400">{t('ae.account')}</p><p className="font-black text-white break-all" dir="ltr">{info?.account || <span className="text-zinc-400 font-bold" dir="auto">{t('ae.accountSoon')}</span>}</p></div>
        {info?.nick && <div><p className="text-[11px] text-zinc-400">{t('ae.nick')}</p><p className="font-bold text-zinc-200" dir="ltr">{info.nick}</p></div>}
        <div><p className="text-[11px] text-zinc-400">{t('ae.validUntil')}</p><p className="font-bold text-zinc-200">{when(info?.refreshUntil)}</p><p className="text-[11px] text-emerald-300 mt-0.5">{t('ae.autoRenew')}</p></div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <a href="https://www.aliexpress.com/p/order/index.html" target="_blank" rel="noopener noreferrer" className="rounded-2xl bg-orange-500 text-black p-3 text-xs font-black flex items-center gap-2"><ExternalLink className="w-4 h-4 shrink-0" />{t('ae.orders')}</a>
        <a href="https://www.aliexpress.com/" target="_blank" rel="noopener noreferrer" className="rounded-2xl bg-zinc-800 text-zinc-100 p-3 text-xs font-black flex items-center gap-2"><ExternalLink className="w-4 h-4 shrink-0" />{t('ae.open')}</a>
      </div>
      <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 space-y-2">
        <p className="text-sm font-black text-white">{t('ae.cardTitle')}</p>
        {['ae.card1', 'ae.card2', 'ae.card3'].map((k, i) => (
          <p key={k} className="text-xs text-zinc-300 flex gap-2"><span className="w-5 h-5 shrink-0 rounded-full bg-orange-500/20 text-orange-300 text-[11px] font-black flex items-center justify-center">{i + 1}</span><span dir="auto">{t(k)}</span></p>
        ))}
      </div>
      {(state === 'notLinked' || state === 'expiring') && <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-2xl p-3">{t('ae.reauth')}</p>}
    </div>
  );
}

// =====================================================================
// استوديو السوشيال: منشورات اليوم (ريلز + كاروسيل + كابشن) ورابط الكتالوج
// =====================================================================
const SOCIAL_BASE = '../social/';
// 📸 اطلب من البائع: صور وفيديو حقيقي لأكثر المنتجات مبيعاً (علي إكسبريس ما بيسمح يتبعتلهم أوتوماتيك — إنت بتبعت الرسالة الجاهزة من شات البائع)
const SELLER_MSG = 'Hello! I sell this product in my online store in Israel and my customers love it. Could you please send me real photos and a short video of it (unboxing or in use)? It will help us sell many more of your item. Thank you so much!\n\n您好！我在以色列的网店销售这款产品，顾客很喜欢。能否请您发给我这款产品的实拍照片和一段短视频（开箱或使用中）？这会帮助我们卖出更多您的产品。非常感谢！';
function SellerAsk({ t, products, lang }) {
  const top = [...products].filter((p) => /^\d{6,}$/.test(String(p.id))).sort((a, b) => (b.sales || 0) - (a.sales || 0)).slice(0, 8);
  if (!top.length) return null;
  return (
    <div className="rounded-2xl border border-sky-500/30 bg-sky-500/10 p-3 space-y-2" data-seller-ask>
      <p className="text-sm font-black text-sky-100">📸 {t('sa.title')}</p>
      <p className="text-xs text-sky-50/80">{t('sa.why')}</p>
      <div className="flex items-center justify-between"><span className="text-xs font-bold text-zinc-300">{t('sa.msg')}</span><CopyBtn t={t} text={SELLER_MSG} /></div>
      {top.map((p) => (
        <a key={p.id} href={`https://www.aliexpress.com/item/${p.id}.html`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-xl bg-black/30 p-2">
          {p.images?.[0] && <img src={p.images[0]} alt="" className="w-10 h-10 rounded-lg object-cover" loading="lazy" />}
          <span className="flex-1 min-w-0 text-[11px] text-zinc-200 truncate" dir="auto">{p.names?.[lang] || p.names?.en}</span>
          <span className="text-[10px] text-sky-300 shrink-0">{t('sa.open')} ↗</span>
        </a>
      ))}
    </div>
  );
}

function CopyBtn({ t, text }) {
  const [ok, setOk] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1600); } catch { /* تجاهل */ } };
  return <button onClick={copy} className="shrink-0 px-3 py-1.5 rounded-xl bg-emerald-500 text-black text-xs font-black flex items-center gap-1"><Copy className="w-3.5 h-3.5" />{ok ? t('social.copied') : t('social.copy')}</button>;
}
export function SocialKit({ t, locale }) {
  const [plan, setPlan] = useState(undefined);
  useEffect(() => { fetch(`${SOCIAL_BASE}plan.json`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then(setPlan).catch(() => setPlan(null)); }, []);
  const feedUrl = useMemo(() => new URL(`${SOCIAL_BASE}feed.csv`, location.href).href, []);
  const localTime = (hhmm) => {
    try { const [h, m] = String(hhmm).split(':').map(Number); const d = new Date(); d.setUTCHours(h, m, 0, 0); return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(d); } catch { return hhmm; }
  };
  const posts = Array.isArray(plan?.posts) ? plan.posts : [];
  const [lib, setLib] = useState(null);
  const [view, setView] = useState('today'); // today | library
  const [openSet, setOpenSet] = useState('');
  useEffect(() => { fetch(`${SOCIAL_BASE}library.json`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d) => setLib(Array.isArray(d?.sets) ? d.sets : [])).catch(() => setLib([])); }, []);
  const safeUrl = (u) => (/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/releases\/download\//.test(String(u)) ? u : '');
  const libReels = (lib || []).reduce((x, st) => x + st.posts.filter((p) => p.type === 'reel').length, 0);
  const libSlides = (lib || []).reduce((x, st) => x + st.posts.filter((p) => p.type !== 'reel').length, 0);
  if (view === 'library') {
    return (
      <div className="space-y-4" data-social-library>
        <div className="flex gap-2"><button onClick={() => setView('today')} className="flex-1 py-2 rounded-xl bg-zinc-800 text-zinc-200 text-xs font-black">{t('social.today')}</button><button className="flex-1 py-2 rounded-xl bg-rose-500 text-white text-xs font-black">📚 {t('social.library')} ({(lib || []).length})</button></div>
        <p className="text-xs text-zinc-400">{t('social.libraryWhy', { reels: libReels, slides: libSlides })}</p>
        {(lib || []).map((st) => (
          <div key={st.id} className="rounded-2xl bg-zinc-900 border border-zinc-800">
            <button onClick={() => setOpenSet(openSet === st.id ? '' : st.id)} className="w-full p-3 flex items-center justify-between text-start">
              <span className="text-sm font-black text-white">{st.date} · {t('social.slot', { n: (st.slot ?? 0) + 1 })}</span>
              <span className="text-xs text-zinc-400">{t('social.setCount', { n: st.posts.length })} {openSet === st.id ? '▲' : '▼'}</span>
            </button>
            {openSet === st.id && st.posts.map((post, i) => (
              <div key={i} className="border-t border-zinc-800 p-3 space-y-2">
                <p className="text-xs font-black text-white">{post.type === 'reel' ? t('social.reel') : t('social.carousel')}</p>
                {post.type === 'reel' ? <video src={safeUrl(post.urls[0])} controls playsInline preload="none" className="w-full max-w-[240px] mx-auto rounded-xl bg-black aspect-[9/16]" />
                  : <div className="flex gap-2 overflow-x-auto">{post.urls.map((u) => <img key={u} src={safeUrl(u)} alt="" className="h-48 rounded-xl" loading="lazy" />)}</div>}
                <div className="flex items-center justify-between"><span className="text-xs font-bold text-zinc-300">{t('social.caption')}</span><CopyBtn t={t} text={post.caption} /></div>
                <pre className="whitespace-pre-wrap text-[12px] text-zinc-200 bg-black/40 rounded-xl p-2.5 font-sans" dir="ltr">{post.caption}</pre>
                <div className="flex flex-wrap gap-2">{post.urls.map((u, k) => <a key={u} href={safeUrl(u)} download className="px-3 py-1.5 rounded-xl bg-zinc-800 text-zinc-100 text-xs font-bold flex items-center gap-1"><Download className="w-3.5 h-3.5" />{t('social.download')} <span dir="ltr">{post.files[k]}</span></a>)}</div>
              </div>
            ))}
          </div>
        ))}
        {lib && !lib.length && <p className="text-sm text-zinc-400 text-center py-6">{t('social.libraryEmpty')}</p>}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <div className="flex gap-2"><button className="flex-1 py-2 rounded-xl bg-rose-500 text-white text-xs font-black">{t('social.today')}</button><button onClick={() => setView('library')} className="flex-1 py-2 rounded-xl bg-zinc-800 text-zinc-200 text-xs font-black" data-open-library>📚 {t('social.library')} ({(lib || []).length})</button></div>
      <div className="rounded-3xl bg-gradient-to-br from-rose-500/20 to-orange-500/10 border border-rose-500/30 p-4">
        <h2 className="text-lg font-black text-white flex items-center gap-2"><Clapperboard className="w-5 h-5 text-rose-400" />{t('social.title')}</h2>
        <p className="text-xs text-zinc-300 mt-1">{t('social.sub')}</p>
        {plan?.date && <p className="text-[11px] text-zinc-400 mt-1">{plan.date} · {t('social.products', { count: plan.products || 0 })}</p>}
      </div>
      {plan?.bioLink && (
        <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-3 space-y-2">
          <p className="text-xs font-bold text-zinc-300">{t('social.bio')}</p>
          <div className="flex items-center gap-2"><code className="flex-1 truncate text-[11px] text-emerald-300" dir="ltr">{plan.bioLink}</code><CopyBtn t={t} text={plan.bioLink} /></div>
          <p className="text-xs font-bold text-zinc-300 pt-1">{t('social.feed')}</p>
          <div className="flex items-center gap-2"><code className="flex-1 truncate text-[11px] text-emerald-300" dir="ltr">{feedUrl}</code><CopyBtn t={t} text={feedUrl} /></div>
          <p className="text-[11px] text-zinc-400">{t('social.how')}</p>
        </div>
      )}
      {plan === undefined ? null : !posts.length ? <p className="text-sm text-zinc-400 text-center py-6">{t('social.none')}</p> : posts.map((post, i) => (
        <div key={i} className="rounded-2xl bg-zinc-900 border border-zinc-800 overflow-hidden">
          <div className="px-3 pt-3 flex items-center justify-between text-xs">
            <span className="font-black text-white">{post.type === 'reel' ? t('social.reel') : t('social.carousel')} · <span className="text-zinc-400" dir="ltr">{(post.platforms || []).join(' + ')}</span></span>
            <span className="text-amber-300 font-bold flex items-center gap-1"><Clock className="w-3.5 h-3.5" />{t('social.postAt', { time: localTime(post.postAtUtc) })}</span>
          </div>
          <div className="p-3">
            {post.type === 'reel' ? (
              <video src={`${SOCIAL_BASE}${post.files[0]}#t=1.5`} controls playsInline preload="metadata" className="w-full max-w-[260px] mx-auto rounded-xl bg-black aspect-[9/16]" />
            ) : (
              <div className="flex gap-2 overflow-x-auto">{post.files.map((f) => <img key={f} src={`${SOCIAL_BASE}${f}`} alt="" className="h-56 rounded-xl" loading="lazy" />)}</div>
            )}
          </div>
          <div className="px-3 pb-3 space-y-2">
            <div className="flex items-center justify-between"><span className="text-xs font-bold text-zinc-300">{t('social.caption')}</span><CopyBtn t={t} text={post.caption} /></div>
            <pre className="whitespace-pre-wrap text-[12px] text-zinc-200 bg-black/40 rounded-xl p-2.5 font-sans" dir="ltr">{post.caption}</pre>
            <div className="flex flex-wrap gap-2">{post.files.map((f) => (
              <a key={f} href={`${SOCIAL_BASE}${f}`} download className="px-3 py-1.5 rounded-xl bg-zinc-800 text-zinc-100 text-xs font-bold flex items-center gap-1"><Download className="w-3.5 h-3.5" />{t('social.download')} <span dir="ltr">{f}</span></a>
            ))}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

function OfficeSettings({ t, lang, setLang, logout, canInstall, install }) {
  return (
    <div className="space-y-4">
      <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
        <p className="text-xs font-bold text-zinc-300 flex items-center gap-1.5"><Globe className="w-4 h-4 text-emerald-400" />{t('settings.language')}</p>
        <div className="grid grid-cols-3 gap-2">
          {Object.entries(LANGS).map(([code, info]) => (
            <button key={code} onClick={() => setLang(code)} lang={code} dir={info.dir}
              className={`py-3 rounded-xl text-sm font-bold border flex items-center justify-center gap-1.5 ${lang === code ? 'bg-emerald-400 text-black border-emerald-400' : 'bg-zinc-950 text-zinc-300 border-zinc-800'}`}>
              {lang === code && <Check className="w-4 h-4" />}{info.name}
            </button>
          ))}
        </div>
      </section>
      <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
        <p className="text-xs font-bold text-zinc-300 flex items-center gap-1.5"><Smartphone className="w-4 h-4 text-emerald-400" />{t('install.title')}</p>
        {canInstall
          ? <button onClick={install} className="w-full py-2.5 rounded-xl bg-emerald-500 text-black font-black text-xs flex items-center justify-center gap-1.5"><Download className="w-4 h-4" />{t('install.button')}</button>
          : <p className="text-[11px] text-zinc-400 leading-relaxed">{t('install.hint')}</p>}
      </section>
      <a href={STORE_URL} target="_blank" rel="noopener noreferrer" className="w-full py-3 rounded-2xl bg-zinc-900 border border-zinc-700 text-zinc-200 font-bold text-sm flex items-center justify-center gap-2">
        <ExternalLink className="w-4 h-4" />{t('settings.openStore')}
      </a>
      <button onClick={logout} className="w-full py-3 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-300 font-bold text-sm flex items-center justify-center gap-2">
        <LogOut className="w-4 h-4" />{t('settings.logout')}
      </button>
    </div>
  );
}

// --- الدردشة مع الفريق: الأجوبة من تقارير الفريق الحقيقية (مش ذكاء اصطناعي) ---
const REPO = import.meta.env.VITE_REPO || 'aboyonismohamed7-sketch/magic-moment';
const REQUEST_PREFIX = '[طلب للفريق]';
const INTENTS = [
  ['search', /^(?:ابحث|ابحثي|دوّر|دور|فتّش|فتش|חפש|חפשי|search)(?:\s+(?:عن|על|for))?\s+(.{2,60})$/i],
  ['products', /كم منتج|عدد المنتجات|كم المنتجات|כמה מוצרים|how many products|products count/i],
  ['best', /الأكثر مبيع|اكثر مبيع|أكثر مبيع|רב.?המכר|best.?sell|top seller/i],
  ['deals', /تنزيل|خصم|عروض|מבצע|הנח|deal|discount|sale/i],
  ['commission', /عمول|ربح|أرباح|ارباح|עמל|רווח|commission|profit|earn/i],
  ['design', /تصميم|ديكور|الشكل|עיצוב|design|decor|look/i],
  ['videos', /فيديو|סרטו|וידאו|video/i],
  ['problems', /مشاكل|مشكلة|خطأ|أخطاء|اخطاء|בעי|שגיא|problem|error|issue/i],
  ['shift', /دوام|متى|משמרת|מתי|shift|when|next/i],
  ['team', /فريق|موظف|مين|צוות|עובד|team|employee|staff|who/i],
  ['hello', /مرحب|اهلا|أهلا|هاي|السلام|صباح|مساء|שלום|היי|בוקר|^hi\b|hello|hey/i]
];

function answer(text, { t, status, products, fmtDate, fmtMoney, lang, earnings }) {
  const msg = text.trim();
  const [intent, match] = INTENTS.map(([name, re]) => [name, msg.match(re)]).find(([, m]) => m) || ['unknown', null];
  const byId = Object.fromEntries((status?.employees || []).map((e) => [e.id, e]));
  const nameOf = (p) => p.names?.[lang] || p.names?.en || '';
  const demo = status?.mode === 'demo';
  switch (intent) {
    case 'search': {
      const q = match[1].replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
      return { from: 'scout', text: t('chat.a.search', { q }), request: q };
    }
    case 'products':
      return { from: 'publisher', text: `${t('chat.a.products', { n: products.length })}${demo ? ` ${t('chat.a.demoNote')}` : ''}` };
    case 'best': {
      const top = [...products].sort((a, b) => (b.sales || 0) - (a.sales || 0))[0];
      return top ? { from: 'scout', text: t('chat.a.best', { name: nameOf(top), sales: top.sales || 0 }) } : { from: 'scout', text: t('chat.a.waiting') };
    }
    case 'deals': {
      const off = (p) => (p.originalPrice > p.price && p.price > 0 ? Math.round((1 - p.price / p.originalPrice) * 100) : 0);
      const top = [...products].sort((a, b) => off(b) - off(a))[0];
      return { from: 'dealHunter', text: top && off(top) ? t('chat.a.deals', { name: nameOf(top), n: off(top) }) : t('chat.a.noDeals') };
    }
    case 'commission': {
      if (earnings?.days30) return { from: 'profitAccountant', text: t('chat.a.earnings', { orders: earnings.days30.orders, amount: `$${Number(earnings.days30.amount).toFixed(2)}` }) };
      const sum = products.reduce((s, p) => s + (p.price || 0) * (p.commissionRate || 0), 0);
      return { from: 'accountant', text: `${t('chat.a.commission', { amount: fmtMoney(sum) })}${demo ? ` ${t('chat.a.demoNote')}` : ''}` };
    }
    case 'design': {
      const d = byId.designer;
      if (!d || !d.log?.length) return { from: 'designer', text: t('chat.a.designNotYet') };
      const issues = d.log.find((l) => l.key === 'designIssues');
      return { from: 'designer', text: issues ? t('chat.a.designIssues', { n: issues.params.count }) : t('chat.a.designOk') };
    }
    case 'videos': {
      const made = status?.totals?.videosMade || 0;
      const off = byId.director?.log?.some((l) => l.key === 'skipped' || l.key === 'waitingKeys');
      return { from: 'director', text: made ? t('chat.a.videosMade', { n: made }) : off || demo ? t('chat.a.videosOff') : t('chat.a.videosMade', { n: 0 }) };
    }
    case 'problems': {
      if (demo) return { from: 'manager', text: t('chat.a.waiting') };
      const errors = (status?.employees || []).flatMap((e) => e.log.filter((l) => l.key === 'error'));
      return { from: 'manager', text: errors.length ? t('chat.a.errors', { n: errors.length, msg: errors[errors.length - 1].params?.message || '' }) : t('chat.a.ok') };
    }
    case 'shift':
      return { from: 'manager', text: t('chat.a.shift', { date: status?.nextRun ? fmtDate(status.nextRun) : '—', last: status?.lastRun ? fmtDate(status.lastRun) : '—' }) };
    case 'team':
      return { from: 'manager', text: t('chat.a.team', { n: STAFF.length }) };
    case 'hello':
      return { from: 'manager', text: t('chat.a.hello') };
    default:
      return { from: 'manager', text: t('chat.a.unknown') };
  }
}

const requestUrl = (q) => {
  const title = `${REQUEST_PREFIX} ابحث عن: ${q}`;
  const body = `طلب بحث من تطبيق المكتب: ${q}\n\n<!-- team:search=${q} -->`;
  return `https://github.com/${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
};

// --- نموذج إضافة منتج: بيفتح طلب على GitHub والفريق بيضيفه للمتجر خلال دقيقتين ---
const ADD_CATS = ['cameras', 'printers', 'frames', 'girls', 'accessories'];
const isAliLink = (u) => { try { const { protocol, hostname } = new URL(u.trim()); return protocol === 'https:' && /(^|\.)aliexpress\.(com|us|ru)$/.test(hostname); } catch { return false; } };
const toBase64 = (str) => { const bytes = new TextEncoder().encode(str); let bin = ''; bytes.forEach((b) => { bin += String.fromCharCode(b); }); return btoa(bin); };

function AddProduct({ t }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ link: '', name: '', price: '', originalPrice: '', image: '', category: 'cameras' });
  const [error, setError] = useState('');
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const field = 'w-full bg-zinc-950 border border-zinc-700 focus:border-emerald-400 rounded-xl px-3 py-2.5 text-sm text-white outline-none';

  const submit = (e) => {
    e.preventDefault();
    const price = parseFloat(f.price);
    if (!isAliLink(f.link)) return setError(t('add.errLink'));
    if (!f.name.trim()) return setError(t('add.errName'));
    if (!(price > 0)) return setError(t('add.errPrice'));
    setError('');
    const data = { link: f.link.trim(), name: f.name.trim().slice(0, 150), price, originalPrice: parseFloat(f.originalPrice) || 0, image: f.image.trim(), category: f.category };
    const title = `${REQUEST_PREFIX} أضف منتج: ${data.name.slice(0, 60)}`;
    const body = `طلب إضافة منتج من تطبيق المكتب: ${data.name}\n\n<!-- team:add=${toBase64(JSON.stringify(data))} -->`;
    window.open(`https://github.com/${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`, '_blank', 'noopener,noreferrer');
    setF({ link: '', name: '', price: '', originalPrice: '', image: '', category: f.category });
  };

  return (
    <div className="bg-gradient-to-b from-emerald-950/50 to-zinc-900 border border-emerald-500/40 rounded-2xl p-3 space-y-3">
      <button onClick={() => setOpen((o) => !o)} className="w-full text-start text-sm font-black text-emerald-300">{t('add.title')}</button>
      {open && (
        <form onSubmit={submit} className="space-y-2.5">
          <p className="text-[11px] text-zinc-400 leading-relaxed">{t('add.help')}</p>
          <input dir="ltr" value={f.link} onChange={set('link')} placeholder={t('add.link')} aria-label={t('add.link')} className={field} />
          <input value={f.name} onChange={set('name')} maxLength={150} placeholder={t('add.name')} aria-label={t('add.name')} className={field} />
          <div className="grid grid-cols-2 gap-2">
            <input type="number" inputMode="decimal" step="0.01" min="0" value={f.price} onChange={set('price')} placeholder={t('add.price')} aria-label={t('add.price')} className={field} />
            <input type="number" inputMode="decimal" step="0.01" min="0" value={f.originalPrice} onChange={set('originalPrice')} placeholder={t('add.originalPrice')} aria-label={t('add.originalPrice')} className={field} />
          </div>
          <input dir="ltr" value={f.image} onChange={set('image')} placeholder={t('add.image')} aria-label={t('add.image')} className={field} />
          <p className="text-[10px] text-zinc-500">{t('add.imageHelp')}</p>
          <label className="block text-[11px] text-zinc-400">{t('add.category')}
            <select value={f.category} onChange={set('category')} className={`${field} mt-1`}>
              {ADD_CATS.map((c) => <option key={c} value={c}>{t(`cat.${c}`)}</option>)}
            </select>
          </label>
          {f.image.startsWith('https://') && (
            <div className="flex items-center gap-3 bg-white rounded-xl p-2">
              <img src={f.image} alt={t('add.preview')} referrerPolicy="no-referrer" className="w-16 h-16 object-contain" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-zinc-900 line-clamp-2">{f.name || t('add.name')}</p>
                {f.price && <p className="text-sm font-black text-amber-600" dir="ltr">₪{f.price}</p>}
              </div>
            </div>
          )}
          {error && <p className="text-xs text-rose-400">{error}</p>}
          <button type="submit" className="w-full py-3 rounded-xl bg-emerald-500 text-black font-black text-sm flex items-center justify-center gap-2">
            <ExternalLink className="w-4 h-4" />{t('add.send')}
          </button>
          <p className="text-[10px] text-zinc-400">{t('add.after')}</p>
        </form>
      )}
    </div>
  );
}

// ملخّص المكتب للعقل الذكي (أرقام وحالات بس — بدون أي معلومة عن زباين)
function brainContext({ t, status, products, lang, earnings }) {
  const emps = status?.employees || [];
  const nameOf = (p) => p.names?.en || p.names?.[lang] || '';
  const cats = {}; for (const p of products) cats[p.category] = (cats[p.category] || 0) + 1;
  const top = [...products].sort((a, b) => (b.sales || 0) - (a.sales || 0)).slice(0, 6).map((p) => `${nameOf(p).slice(0, 50)} (₪${p.price}, ${p.sales} sold)`);
  const lineOf = (e) => { const l = e.log?.[e.log.length - 1]; if (!l) return ''; const key = `log.${l.key}`; const v = t(key, localParams(t, l.params)); return v === key ? l.key : v; };
  const bad = emps.filter((e) => ['warning', 'error'].includes(e.status)).slice(0, 15).map((e) => `${t(`emp.${e.id}.name`)} (${e.id}, ${e.status}): ${lineOf(e)}`);
  const ae = [...(emps.find((e) => e.id === 'aeLink')?.log || [])].reverse().find((l) => l.key === 'ae.link')?.params;
  return [
    `Team report time: ${status?.generatedAt || '-'}; mode ${status?.mode || '-'}; employees in report: ${emps.length} (done ${emps.filter((e) => e.status === 'done').length}, warnings ${emps.filter((e) => e.status === 'warning').length}, errors ${emps.filter((e) => e.status === 'error').length}).`,
    `Catalog: ${products.length} products; by category ${JSON.stringify(cats)}.`,
    `Best sellers: ${top.join('; ') || '-'}.`,
    `Employees with warnings/errors: ${bad.join(' | ') || 'none'}.`,
    `Affiliate earnings (30 days): ${earnings?.days30 ? `${earnings.days30.orders} orders, $${earnings.days30.amount}` : 'n/a'}.`,
    `AliExpress link: ${ae?.refreshUntil ? `valid until ${new Date(ae.refreshUntil).toISOString().slice(0, 16)}` : 'unknown'}.`,
    `Upcoming season: ${status?.totals?.season ? `${status.totals.season.id} in ${status.totals.season.days} days` : 'none soon'}.`
  ].join('\n');
}

function Chat({ t, status, products, fmtDate, fmtMoney, lang, earnings, pin = '' }) {
  const [messages, setMessages] = useState(() => store.get('mmo.chat', []));
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [token, setToken] = useState('');
  const endRef = React.useRef(null);
  useEffect(() => { store.set('mmo.chat', messages.slice(-60)); endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages, thinking]);
  useEffect(() => { if (pin && import.meta.env.VITE_API_URL) tokenFromPin(pin).then(setToken).catch(() => {}); }, [pin]);

  const send = async (text) => {
    const clean = String(text || '').trim().slice(0, 1500);
    if (!clean || thinking) return;
    const rule = answer(clean.slice(0, 300), { t, status, products, fmtDate, fmtMoney, lang, earnings });
    setInput('');
    // "ابحث عن..." بيضل طلب للفريق؛ كل إشي ثاني بيروح للعقل الذكي
    if (rule.request || !token) { setMessages((m) => [...m, { me: true, text: clean }, { from: rule.from, text: rule.text, request: rule.request }]); return; }
    const next = [...messages, { me: true, text: clean }];
    setMessages(next); setThinking(true);
    try {
      const history = next.slice(-12).map((m) => ({ role: m.me ? 'user' : 'assistant', content: m.text }));
      const res = await fetch(`${import.meta.env.VITE_API_URL.replace(/\/$/, '')}/admin/brain`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: history, context: brainContext({ t, status, products, lang, earnings }) }) });
      const d = await res.json().catch(() => ({}));
      if (!d.reply) throw new Error(d.error || 'x');
      setMessages((m) => [...m, { from: 'brain', text: String(d.reply).slice(0, 4000) }]);
    } catch (e) {
      const why = e?.message === 'quota' ? t('brain.quota') : t('brain.fail');
      setMessages((m) => [...m, { from: rule.from, text: rule.text === t('chat.a.unknown') ? why : rule.text }]);
    } finally { setThinking(false); }
  };
  const look = (id) => STAFF.find((m) => m.id === id)?.look || STAFF[0].look;
  const requests = status?.requests || [];

  return (
    <div className="space-y-3">
      <AddProduct t={t} />

      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3">
        <h2 className="text-sm font-black text-white">{t('chat.title')}</h2>
        <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">{t('chat.note')}</p>
      </div>

      {requests.length > 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3 space-y-1.5">
          <p className="text-xs font-bold text-zinc-300">{t('chat.requests')}</p>
          {requests.map((r) => (
            <p key={r.number} className="text-[11px] text-zinc-300">
              #{r.number} · {r.status === 'added' ? t('chat.req.added', { q: r.query }) : r.status === 'done' ? t('chat.req.done', { q: r.query, n: r.found }) : t('chat.req.pending', { q: r.query })}
            </p>
          ))}
        </div>
      )}

      <div className="space-y-3 min-h-[200px]">
        {messages.length === 0 && (
          <div className="flex items-end gap-2">
            <span className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-xs font-black text-white" style={{ background: look('manager').shirt }}>{t('emp.manager.name').slice(0, 1)}</span>
            <div className="bg-zinc-800 rounded-2xl rounded-es-sm px-3 py-2 max-w-[80%]">
              <p className="text-[10px] font-bold text-emerald-300">{t('emp.manager.name')} · {t('emp.manager.job')}</p>
              <p className="text-sm text-zinc-100 leading-relaxed">{t('chat.a.hello')}</p>
            </div>
          </div>
        )}
        {messages.map((m, i) => m.me ? (
          <div key={i} className="flex justify-end">
            <div className="bg-emerald-500 text-black rounded-2xl rounded-ee-sm px-3 py-2 max-w-[80%] text-sm font-semibold whitespace-pre-wrap break-words">{m.text}</div>
          </div>
        ) : (
          <div key={i} className="flex items-end gap-2">
            {m.from === 'brain' ? <span className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-base bg-gradient-to-br from-fuchsia-500 to-indigo-600">🧠</span>
              : <span className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-xs font-black text-white" style={{ background: look(m.from).shirt }}>{t(`emp.${m.from}.name`).slice(0, 1)}</span>}
            <div className={`rounded-2xl rounded-es-sm px-3 py-2 max-w-[85%] space-y-2 ${m.from === 'brain' ? 'bg-indigo-950/70 border border-indigo-500/30' : 'bg-zinc-800'}`}>
              <p className="text-[10px] font-bold text-emerald-300">{m.from === 'brain' ? t('brain.name') : `${t(`emp.${m.from}.name`)} · ${t(`emp.${m.from}.job`)}`}</p>
              <p className="text-sm text-zinc-100 leading-relaxed whitespace-pre-wrap" dir="auto">{m.text}</p>
              {m.request && (
                <div className="space-y-1">
                  <a href={requestUrl(m.request)} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 text-black text-xs font-black">
                    <ExternalLink className="w-3.5 h-3.5" />{t('chat.sendRequest')}
                  </a>
                  <p className="text-[10px] text-zinc-400">{t('chat.requestHint')}</p>
                </div>
              )}
            </div>
          </div>
        ))}
        {thinking && <p className="text-xs text-indigo-300 flex items-center gap-2"><span className="animate-pulse">🧠</span>{t('brain.thinking')}</p>}
        <div ref={endRef} />
      </div>

      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
          <button key={n} onClick={() => send(t(`chat.s${n}`))}
            className="shrink-0 text-[11px] font-bold px-3 py-1.5 rounded-full bg-zinc-900 border border-zinc-700 text-zinc-200">{t(`chat.s${n}`)}</button>
        ))}
      </div>

      <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex gap-2 sticky bottom-20">
        <input value={input} onChange={(e) => setInput(e.target.value)} maxLength={1500} placeholder={t('chat.placeholder')} aria-label={t('chat.placeholder')}
          className="flex-1 min-w-0 bg-zinc-900 border border-zinc-700 focus:border-emerald-400 rounded-2xl px-4 py-3 text-sm text-white outline-none" />
        <button type="submit" aria-label={t('chat.send')} className="px-4 rounded-2xl bg-emerald-500 text-black font-black flex items-center justify-center">
          <Send className="w-4 h-4 rtl:-scale-x-100" />
        </button>
      </form>
      {messages.length > 0 && (
        <button onClick={() => setMessages([])} className="text-[11px] text-zinc-500 underline">{t('chat.clear')}</button>
      )}
    </div>
  );
}

export default function OfficeApp() {
  const [lang, setLangState] = useState(detectLang);
  const setLang = (l) => { setLangState(l); store.set('mmo.lang', l); };
  const { dir, locale } = LANGS[lang];
  const t = useCallback((key, params) => translateOffice(lang, key, params), [lang]);
  // الرمز بيضل بالذاكرة بس (مش محفوظ بأي مكان)، وبيروح لما تسكّر الصفحة
  const pinRef = React.useRef('');
  const [authed, setAuthed] = useState(false);
  const [tab, setTab] = useState('office');
  const [status, setStatus] = useState(null);
  const [history, setHistory] = useState(null);
  const [brains, setBrains] = useState(null);
  const [view3d, setView3d] = useState(() => store.get('office.view3d', !navigator.webdriver)); // فحوصات الموظفين الآلية بتفتح القائمة (الـ3D تقيل على متصفحهم)
  useEffect(() => store.set('office.view3d', view3d), [view3d]);
  const [earnings, setEarnings] = useState(null);
  const [products, setProducts] = useState([]);
  const [installEvent, setInstallEvent] = useState(null);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    document.title = t('app.name');
  }, [lang, dir, t]);

  // البيانات بتتحدث كل دقيقة لحالها
  useEffect(() => {
    if (!authed) return undefined;
    const load = () => {
      loadVault().then(async (box) => {
        if (!box || !pinRef.current) return;
        try { applyData(await openData(box, pinRef.current)); } catch { /* الرمز تغيّر: بيضل اللي معنا */ }
      });
      fetch('../data/products.json', { cache: 'no-store' }).then((r) => r.json()).then((d) => setProducts(Array.isArray(d.products) ? d.products : [])).catch(() => setProducts([]));
    };
    load();
    const id = setInterval(load, 5 * 60_000);
    return () => clearInterval(id);
  }, [authed]);

  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); setInstallEvent(e); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  const fmtMoney = (n) => { try { return new Intl.NumberFormat(locale, { style: 'currency', currency: 'ILS' }).format(n); } catch { return `${n.toFixed(2)} ILS`; } };
  const fmtDate = (iso) => { try { return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso)); } catch { return iso; } };
  function applyData(data) {
    setStatus(data?.status || null);
    setHistory(data?.history || null);
    setBrains(data?.brains || null);
    setEarnings(data?.earnings || null);
  }
  const enter = (pin, data) => { pinRef.current = pin; applyData(data); setAuthed(true); };
  const logout = () => { pinRef.current = ''; applyData(null); setAuthed(false); };
  const install = async () => { if (!installEvent) return; installEvent.prompt(); try { await installEvent.userChoice; } catch { /* تجاهل */ } setInstallEvent(null); };

  const font = lang === 'he' ? 'font-[Heebo,Cairo,sans-serif]' : 'font-sans';
  if (!authed) {
    return <div dir={dir} lang={lang} className={`bg-[#0B1012] text-zinc-100 ${font}`}><Gate t={t} onEnter={enter} lang={lang} setLang={setLang} /></div>;
  }

  const tabs = [['office', Building2], ['orders', Package], ['ae', ShoppingBag], ['cj', Wallet], ['social', Clapperboard], ['chat', MessageCircle], ['reports', FileText], ['stats', BarChart3], ['settings', Settings]];
  return (
    <div dir={dir} lang={lang} className={`min-h-screen bg-[#0B1012] text-zinc-100 flex justify-center ${font}`}>
      <div className="w-full max-w-md md:max-w-3xl lg:max-w-6xl min-h-screen border-x border-zinc-800/80 pb-24">
        <header className="sticky top-0 z-30 bg-[#0B1012]/95 backdrop-blur-xl border-b border-zinc-800 px-4 py-3 flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-sky-600 flex items-center justify-center"><Building2 className="w-5 h-5 text-black" /></div>
          <div>
            <h1 className="text-base font-black text-white leading-tight">{t('app.name')}</h1>
            <p className="text-[10px] text-zinc-400">{t('app.tagline')}</p>
          </div>
          <a href={STORE_URL} target="_blank" rel="noopener noreferrer" data-open-store className="ms-auto px-3 py-2 rounded-xl bg-orange-500 text-black text-xs font-black flex items-center gap-1.5"><ShoppingBag className="w-4 h-4" />{t('settings.openStore')}</a>
        </header>
        <main className="p-4">
          {tab === 'office' && (
            <>
              <div className="flex gap-1.5 mb-2" data-viewtoggle>
                <button onClick={() => setView3d(true)} className={`flex-1 py-2 rounded-xl text-xs font-black border ${view3d ? 'bg-emerald-500 text-zinc-950 border-emerald-400' : 'border-zinc-700 text-zinc-300'}`}>🏢 {t('o3d.view3d')}</button>
                <button onClick={() => setView3d(false)} className={`flex-1 py-2 rounded-xl text-xs font-black border ${!view3d ? 'bg-emerald-500 text-zinc-950 border-emerald-400' : 'border-zinc-700 text-zinc-300'}`}>📋 {t('o3d.viewList')}</button>
              </div>
              {view3d
                ? <React.Suspense fallback={<p className="text-sm text-zinc-400 p-6 text-center">{t('o3d.loading')}</p>}><Office3D t={t} status={status} brains={brains} lang={lang} /></React.Suspense>
                : <OfficeFloor t={t} status={status} fmtDate={fmtDate} earnings={earnings} />}
            </>
          )}
          {tab === 'orders' && <><Orders t={t} fmtDate={fmtDate} locale={locale} pin={pinRef.current} /><ReviewsPanel t={t} pin={pinRef.current} /></>}
          {tab === 'social' && <div className="space-y-4"><StorefrontPanel t={t} pin={pinRef.current} /><SellerAsk t={t} products={products} lang={lang} /><SocialKit t={t} locale={locale} /></div>}
          {tab === 'ae' && <AePanel t={t} status={status} fmtDate={fmtDate} />}
          {tab === 'cj' && <CjPanel t={t} fmtDate={fmtDate} locale={locale} pin={pinRef.current} />}
          {tab === 'chat' && <Chat t={t} status={status} products={products} fmtDate={fmtDate} fmtMoney={fmtMoney} lang={lang} earnings={earnings} pin={pinRef.current} />}
          {tab === 'reports' && <Reports t={t} status={status} />}
          {tab === 'stats' && <Stats t={t} history={history} locale={locale} />}
          {tab === 'settings' && <OfficeSettings t={t} lang={lang} setLang={setLang} logout={logout} canInstall={Boolean(installEvent)} install={install} />}
        </main>
        <nav className="fixed bottom-0 inset-x-0 mx-auto w-full max-w-md md:max-w-3xl lg:max-w-6xl bg-[#0B1012]/95 backdrop-blur-xl border-t border-zinc-800 px-2 py-2 z-30">
          <div className="flex gap-1 overflow-x-auto no-scrollbar">
            {tabs.map(([id, Icon]) => (
              <button key={id} onClick={() => { setTab(id); window.scrollTo({ top: 0 }); }}
                className={`shrink-0 min-w-[64px] flex-1 flex flex-col items-center py-1.5 px-1 rounded-2xl ${tab === id ? 'text-emerald-400 bg-emerald-500/10' : 'text-zinc-400'}`}>
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-bold mt-1">{t(`tab.${id}`)}</span>
              </button>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}
