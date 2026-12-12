// =====================================================================
// صفحة الطلبيات بالمكتب (البيع المباشر)
// الطلبيات محفوظة على سيرفر Cloudflare، وبتنفتح برمز الطلبيات (ORDERS_ADMIN_TOKEN)
// الرمز بيضل بالذاكرة بس، وبينطلب من جديد كل ما تفتح المكتب
// =====================================================================
import React, { useState, useEffect } from 'react';
import { Package, Lock, ExternalLink, RefreshCw, Truck, Check, X, PauseCircle, PlayCircle, Mail, Undo2, AlertTriangle } from 'lucide-react';

const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const STATUS_COLORS = {
  pending: 'bg-zinc-700 text-zinc-200', paid: 'bg-amber-500 text-black', ordered: 'bg-sky-500 text-black',
  shipped: 'bg-indigo-500 text-white', delivered: 'bg-emerald-500 text-black', cancelled: 'bg-rose-600 text-white', refunded: 'bg-rose-800 text-white'
};
const NEXT = { paid: 'ordered', ordered: 'shipped', shipped: 'delivered' };
const safeLink = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && /(^|\.)aliexpress\.(com|us|ru)$/.test(x.hostname) ? x.href : ''; } catch { return ''; } };

// رمز المكتب → رمز الطلبيات (نفس الاشتقاق اللي على السيرفر، PBKDF2 بطيء عن قصد ضد التخمين)
export async function tokenFromPin(v) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(v), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode('lumi-orders-v2'), iterations: 300000, hash: 'SHA-256' }, key, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// 🔔 رنّة على التلفون لكل طلبية جديدة (تطبيق ntfy المجاني)
function NotifyCard({ t, api }) {
  const [topic, setTopic] = React.useState('');
  const [open, setOpen] = React.useState(false);
  const [sent, setSent] = React.useState('');
  React.useEffect(() => { api('/admin/notify').then((d) => setTopic(String(d.topic || ''))).catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!topic) return null;
  const link = `https://ntfy.sh/${topic}`;
  const test = async () => { setSent('...'); try { const d = await api('/admin/notify', { method: 'POST', body: '{}' }); setSent(d.sent ? 'ok' : 'fail'); } catch { setSent('fail'); } };
  return (
    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-2" data-notify>
      <button onClick={() => setOpen((x) => !x)} className="w-full flex items-center gap-2 text-start">
        <span className="text-lg">🔔</span>
        <span className="flex-1 text-sm font-black text-amber-100">{t('notify.title')}</span>
        <span className="text-xs text-amber-300">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="space-y-2 text-xs text-amber-50">
          <p>{t('notify.why')}</p>
          <ol className="list-decimal ps-5 space-y-1">
            <li>{t('notify.s1')}</li>
            <li>{t('notify.s2')}</li>
            <li>{t('notify.s3')}</li>
          </ol>
          <div className="rounded-xl bg-black/40 px-3 py-2 font-mono text-[11px] text-amber-200 break-all select-all" dir="ltr">{topic}</div>
          <div className="flex gap-2">
            <a href={link} target="_blank" rel="noopener noreferrer" className="flex-1 text-center py-2 rounded-xl bg-amber-400 text-black font-black">{t('notify.subscribe')}</a>
            <button onClick={() => navigator.clipboard?.writeText(topic)} className="px-3 py-2 rounded-xl border border-amber-400/50 font-black">{t('notify.copy')}</button>
            <button onClick={test} className="px-3 py-2 rounded-xl border border-amber-400/50 font-black">{t('notify.test')}</button>
          </div>
          {sent === 'ok' && <p className="text-emerald-300 font-bold">{t('notify.sent')}</p>}
          {sent === 'fail' && <p className="text-rose-300 font-bold">{t('notify.failed')}</p>}
        </div>
      )}
    </div>
  );
}

export default function Orders({ t, fmtDate, locale, pin = '' }) {
  const [token, setToken] = useState('');
  const [input, setInput] = useState('');
  const [orders, setOrders] = useState(null);
  const [state, setState] = useState('idle');
  const [tracking, setTracking] = useState({});
  const [showUnpaid, setShowUnpaid] = useState(false);
  const [desk, setDesk] = useState(null);       // زر إيقاف الطلب الأوتوماتيكي
  const [messages, setMessages] = useState(null);
  const [refund, setRefund] = useState({});     // {number: {amount, confirm}}
  const api = (path, opts = {}) => fetch(`${API_URL}${path}`, { ...opts, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(opts.headers || {}) } }).then((r) => r.json().then((d) => (r.ok ? d : Promise.reject(d))));
  useEffect(() => {
    if (!token) return;
    api('/admin/desk').then((d) => setDesk(Boolean(d.paused))).catch(() => {});
    api('/admin/messages').then((d) => setMessages(d.messages || [])).catch(() => setMessages([]));
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const togglePause = async () => { try { const d = await api('/admin/desk', { method: 'POST', body: JSON.stringify({ paused: !desk }) }); setDesk(Boolean(d.paused)); } catch { setState('error'); } };
  const markMsg = async (id, done) => { try { await api('/admin/message', { method: 'POST', body: JSON.stringify({ id, done }) }); setMessages((l) => l.map((m) => (m.id === id ? { ...m, done } : m))); } catch { setState('error'); } };
  const doRefund = async (o) => {
    const r = refund[o.number] || {};
    if (!r.confirm) { setRefund((x) => ({ ...x, [o.number]: { ...r, confirm: true } })); return; }
    setState('saving');
    try {
      const d = await api('/admin/refund', { method: 'POST', body: JSON.stringify({ number: o.number, amount: r.amount ? Number(r.amount) : 'all' }) });
      setOrders((list) => list.map((x) => (x.number === o.number ? d.order : x)));
      setRefund((x) => ({ ...x, [o.number]: {} }));
      setState('idle');
    } catch (e) { setRefund((x) => ({ ...x, [o.number]: { ...r, confirm: false, error: e?.error || 'error' } })); setState('idle'); }
  };
  const money = (n) => { try { return new Intl.NumberFormat(locale, { style: 'currency', currency: 'ILS' }).format(n); } catch { return `${n} ILS`; } };

  const load = async (tok = token) => {
    setState('loading');
    try {
      const res = await fetch(`${API_URL}/admin/orders`, { headers: { Authorization: `Bearer ${tok}` } });
      if (res.status === 401) { setToken(''); setState('denied'); return; }
      if (res.status === 429) { setToken(''); setState('locked'); return; }
      if (!res.ok) throw new Error('x');
      setOrders((await res.json()).orders || []);
      setToken(tok);
      setState('idle');
    } catch { setState('error'); }
  };
  const update = async (number, patch) => {
    setState('saving');
    try {
      const res = await fetch(`${API_URL}/admin/order`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ number, ...patch }) });
      if (!res.ok) throw new Error('x');
      const { order } = await res.json();
      setOrders((list) => list.map((o) => (o.number === number ? order : o)));
      setState('idle');
    } catch { setState('error'); }
  };

  // دخلت المكتب برمزك؟ الطلبيات بتنفتح لحالها بنفس الرمز (بدون ما تكتبه مرة ثانية)
  const [auto, setAuto] = useState(Boolean(pin && API_URL));
  useEffect(() => {
    if (!pin || !API_URL || token) { setAuto(false); return; }
    let live = true;
    tokenFromPin(pin).then((tok) => live && load(tok)).finally(() => live && setAuto(false));
    return () => { live = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!API_URL) {
    return (
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 text-center space-y-2">
        <Package className="w-10 h-10 text-zinc-500 mx-auto" />
        <p className="text-sm font-bold text-zinc-200">{t('orders.off')}</p>
        <p className="text-xs text-zinc-400 leading-relaxed">{t('orders.offHint')}</p>
      </div>
    );
  }

  if (!token && (auto || (state === 'loading' && !input))) {
    return <p className="text-sm text-zinc-400 text-center py-10">…</p>;
  }

  if (!token) {
    return (
      <form onSubmit={async (e) => {
        e.preventDefault();
        const v = input.trim();
        // رمز المكتب العادي (ADMIN_PIN) بيتحوّل لرمز الطلبيات، أو رمز طلبيات خاص إذا انحط
        if (!v) return;
        setState('loading');
        if (v.length >= 40 && /^[\w-]+$/.test(v)) load(v);
        else load(await tokenFromPin(v));
      }} className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-3">
        <p className="text-sm font-black text-white flex items-center gap-2"><Lock className="w-4 h-4 text-emerald-400" />{t('orders.locked')}</p>
        <input type="password" value={input} onChange={(e) => setInput(e.target.value)} autoComplete="off" placeholder={t('orders.token')}
          className="w-full bg-black/40 border border-zinc-700 rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-400" dir="ltr" />
        {state === 'denied' && <p className="text-xs text-rose-400">{t('orders.denied')}</p>}
        {state === 'locked' && <p className="text-xs text-rose-400">{t('orders.lockedOut')}</p>}
        {state === 'error' && <p className="text-xs text-rose-400">{t('orders.error')}</p>}
        <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-500 text-black font-black text-sm">{state === 'loading' ? '...' : t('orders.open')}</button>
      </form>
    );
  }

  // الطلبيات اللي ما اندفعت (زبون فتح الدفع وما كمّل، أو فحص تلقائي) مخفية إلا إذا طلبتها
  const all = orders || [];
  const unpaid = all.filter((o) => o.status === 'pending');
  const list = showUnpaid ? all : all.filter((o) => o.status !== 'pending');
  const active = list.filter((o) => ['paid', 'ordered', 'shipped'].includes(o.status));
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-black text-white flex items-center gap-2"><Package className="w-5 h-5 text-emerald-400" />{t('orders.title')} ({list.length})</h2>
        <button onClick={() => load()} className="p-2 rounded-xl border border-zinc-700 text-zinc-300" aria-label={t('orders.refresh')}><RefreshCw className={`w-4 h-4 ${state === 'loading' ? 'animate-spin' : ''}`} /></button>
      </div>
      <p className="text-xs text-zinc-400">{t('orders.active', { n: active.length })}</p>
      <NotifyCard t={t} api={api} />
      {/* زر الإيقاف: الموظف ما بيشتري ولا طلبية لحد ما ترجّعه */}
      {desk !== null && (
        <button onClick={togglePause} className={`w-full rounded-2xl p-3 text-xs font-black flex items-center gap-2 border ${desk ? 'bg-rose-500/15 border-rose-500/40 text-rose-200' : 'bg-zinc-900 border-zinc-700 text-zinc-300'}`}>
          {desk ? <PlayCircle className="w-5 h-5 text-emerald-300" /> : <PauseCircle className="w-5 h-5 text-amber-300" />}
          <span className="flex-1 text-start">{desk ? t('orders.paused') : t('orders.running')}</span>
          <span className="px-2.5 py-1 rounded-full bg-white/10">{desk ? t('orders.resume') : t('orders.pause')}</span>
        </button>
      )}
      {all.filter((o) => o.hold && !o.approved && o.status === 'paid').length > 0 && <p className="text-xs font-black text-amber-300 flex gap-1.5"><AlertTriangle className="w-4 h-4" />{t('orders.heldCount', { n: all.filter((o) => o.hold && !o.approved && o.status === 'paid').length })}</p>}
      {all.filter((o) => o.status === 'paid' && o.cjWait).length > 0 && <p className="text-xs font-black text-sky-300 flex gap-1.5"><AlertTriangle className="w-4 h-4" />{t('orders.cjWaitCount', { n: all.filter((o) => o.status === 'paid' && o.cjWait).length })}</p>}
      {all.filter((o) => o.late).length > 0 && <p className="text-xs font-black text-rose-300 flex gap-1.5"><AlertTriangle className="w-4 h-4" />{t('orders.lateCount', { n: all.filter((o) => o.late).length })}</p>}
      {/* رسائل الزباين */}
      {messages && messages.length > 0 && (
        <details className="rounded-2xl border border-sky-500/30 bg-sky-500/10 p-3" open={messages.some((m) => !m.done)}>
          <summary className="cursor-pointer text-xs font-black text-sky-200 flex items-center gap-2"><Mail className="w-4 h-4" />{t('orders.messages', { n: messages.filter((m) => !m.done).length })}</summary>
          <div className="mt-2 space-y-2">
            {messages.map((m) => (
              <div key={m.id} className={`rounded-xl p-2.5 text-xs space-y-1 ${m.done ? 'bg-black/20 text-zinc-500' : 'bg-black/40 text-zinc-200'}`}>
                <p className="font-black">{t(`orders.msgKind.${m.kind}`)}{m.order ? <> · <bdi dir="ltr">{m.order}</bdi></> : null}</p>
                <p><bdi dir="ltr">{m.email}</bdi></p>
                <p className="text-[11px] text-zinc-400">{fmtDate(m.at)}{m.name ? ` · ${m.name}` : ''}</p>
                <p className="whitespace-pre-wrap" dir="auto">{m.message}</p>
                <div className="flex gap-2 pt-1">
                  <a href={`mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(`Lumi ${m.order || ''}`.trim())}`} className="px-2.5 py-1 rounded-lg bg-sky-500 text-black font-black">{t('orders.reply')}</a>
                  <button onClick={() => markMsg(m.id, !m.done)} className="px-2.5 py-1 rounded-lg border border-zinc-600 font-bold">{m.done ? t('orders.undone') : t('orders.done')}</button>
                </div>
              </div>
            ))}
          </div>
        </details>
      )}
      {state === 'error' && <p className="text-xs text-rose-400">{t('orders.error')}</p>}
      {unpaid.length > 0 && (
        <button onClick={() => setShowUnpaid((v) => !v)} className="w-full py-2 rounded-xl border border-zinc-700 text-xs font-bold text-zinc-300">
          {showUnpaid ? t('orders.hideUnpaid') : t('orders.showUnpaid', { n: unpaid.length })}
        </button>
      )}
      {list.length === 0 && <p className="text-sm text-zinc-400 text-center py-8">{t('orders.none')}</p>}
      {list.map((o) => (
        <article key={o.number} className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black text-white" dir="ltr">{o.number}</span>
            <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${STATUS_COLORS[o.status] || STATUS_COLORS.pending}`}>{t(`orders.status.${o.status}`)}</span>
          </div>
          <p className="text-[11px] text-zinc-400">{fmtDate(o.createdAt)} · {money(o.total)}</p>
          <div className="rounded-xl bg-black/30 p-2.5 text-xs text-zinc-200 space-y-0.5">
            <p className="font-bold">{o.customer?.name}</p>
            <p dir="ltr" className="text-start">{o.customer?.phone} · {o.customer?.email}</p>
            <p>{[o.customer?.address, o.customer?.city, o.customer?.zip, o.customer?.country].filter(Boolean).join(', ')}</p>
            {o.customer?.notes && <p className="text-zinc-400">📝 {o.customer.notes}</p>}
          </div>
          <ul className="space-y-1">
            {(o.items || []).map((i) => (
              <li key={`${i.id}-${i.sku || ''}`} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-zinc-300 line-clamp-2">×{i.qty} {i.name}{i.option && <span className="text-amber-200"> · {i.option}</span>}</span>
                {safeLink(i.supplierLink) && (
                  <a href={safeLink(i.supplierLink)} target="_blank" rel="noopener noreferrer" className="shrink-0 text-emerald-300 flex items-center gap-1 font-bold">{t('orders.supplier')} <ExternalLink className="w-3 h-3" /></a>
                )}
              </li>
            ))}
          </ul>
          {o.aeOrders?.length > 0 && !o.aePaid && (
            <a href="https://www.aliexpress.com/p/order/index.html" target="_blank" rel="noopener noreferrer"
              className="block rounded-xl bg-amber-400 text-black text-xs font-black p-2.5 text-center">
              💳 {t('orders.payAe')} <span dir="ltr">#{o.aeOrders.join(', #')}</span>
            </a>
          )}
          {o.aeOrders?.length > 0 && o.aePaid && <p className="text-[11px] text-sky-300">✅ {t('orders.aePaid')} <span dir="ltr">#{o.aeOrders.join(', #')}</span></p>}
          {/* موقوفة بتستنى موافقتك */}
          {o.status === 'paid' && o.hold && !o.approved && (
            <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 p-2.5 space-y-2 text-xs text-amber-100">
              <p className="font-black flex gap-1.5"><AlertTriangle className="w-4 h-4 shrink-0" />{t(`orders.hold.${o.hold}`, { now: o.holdInfo?.now ?? '', then: o.holdInfo?.then ?? '', net: o.holdInfo?.net ?? '' })}</p>
              {o.hold !== 'paused' && <button onClick={() => update(o.number, { approve: true })} className="w-full py-2 rounded-xl bg-amber-400 text-black font-black">{t('orders.approve')}</button>}
            </div>
          )}
          {o.status === 'paid' && o.cjWait && <p className="text-[11px] font-black text-sky-300">💳 {t('orders.cjWait', { need: o.cjWait.need, have: o.cjWait.have })}</p>}
          {o.late && <p className="text-[11px] font-black text-rose-300">⏰ {t(`orders.late.${o.late}`)}</p>}
          {(o.refunds || []).length > 0 && <p className="text-[11px] text-zinc-400">↩️ {t('orders.refunded', { amount: money(o.refunds.reduce((x, r) => x + r.amount, 0)) })}</p>}
          {o.cjOrder?.id && <p className="text-[11px] text-sky-300">🤖 CJ #{o.cjOrder.id} · {o.cjOrder.status || '…'}{o.cjOrder.status === 'UNPAID' ? ' — اشحن رصيد CJ (Wallet)' : ''}</p>}
          {o.status === 'paid' && o.aeError && <p className="text-[11px] text-rose-300">⚠️ {t('orders.aeError')}: <span dir="ltr">{o.aeError}</span></p>}
          <p className="text-[11px] text-emerald-300">{t('orders.profit', { amount: money((o.items || []).reduce((s, i) => s + (i.unit - i.cost) * i.qty, 0)) })}</p>
          {['ordered', 'shipped'].includes(o.status) && (
            <div className="flex gap-2">
              <input value={tracking[o.number] ?? o.tracking ?? ''} onChange={(e) => setTracking((x) => ({ ...x, [o.number]: e.target.value.slice(0, 60) }))} placeholder={t('orders.tracking')} dir="ltr"
                className="flex-1 bg-black/40 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white outline-none focus:border-emerald-400" />
              <button onClick={() => update(o.number, { tracking: tracking[o.number] ?? o.tracking ?? '' })} className="px-3 rounded-xl border border-zinc-600 text-xs font-bold text-zinc-200"><Truck className="w-4 h-4" /></button>
            </div>
          )}
          {/* استرداد مصاري للزبون (PayPal) */}
          {o.captureId && o.status !== 'refunded' && (
            <div className="rounded-xl border border-zinc-700 p-2 space-y-1.5">
              <div className="flex gap-2">
                <input value={refund[o.number]?.amount || ''} onChange={(e) => setRefund((x) => ({ ...x, [o.number]: { amount: e.target.value.replace(/[^\d.]/g, '').slice(0, 8) } }))} inputMode="decimal" placeholder={t('orders.refundAll')}
                  className="flex-1 bg-black/40 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white outline-none" dir="ltr" />
                <button onClick={() => doRefund(o)} className={`px-3 rounded-xl text-xs font-black flex items-center gap-1 ${refund[o.number]?.confirm ? 'bg-rose-500 text-white' : 'border border-rose-500/60 text-rose-300'}`}>
                  <Undo2 className="w-4 h-4" />{refund[o.number]?.confirm ? t('orders.refundConfirm', { amount: refund[o.number]?.amount ? money(Number(refund[o.number].amount)) : t('orders.all') }) : t('orders.refund')}
                </button>
              </div>
              {refund[o.number]?.error && <p className="text-[11px] text-rose-300">{t('orders.refundError')} <span dir="ltr">({refund[o.number].error})</span></p>}
            </div>
          )}
          <div className="flex gap-2">
            {NEXT[o.status] && (
              <button onClick={() => update(o.number, { status: NEXT[o.status] })} className="flex-1 py-2 rounded-xl bg-emerald-500 text-black text-xs font-black flex items-center justify-center gap-1">
                <Check className="w-4 h-4" />{t(`orders.next.${o.status}`)}
              </button>
            )}
            {['pending', 'paid'].includes(o.status) && (
              <button onClick={() => update(o.number, { status: 'cancelled' })} className="px-3 py-2 rounded-xl border border-rose-500/60 text-rose-300 text-xs font-bold flex items-center gap-1">
                <X className="w-4 h-4" />{t('orders.cancel')}
              </button>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}

// =====================================================================
// صفحة CJ: رصيد المحفظة، الطلبيات اللي بتستنى رصيد، وزر "شحنت — اطلب هلأ"
// (زي صفحة علي إكسبريس: إنت بتشحن المحفظة بموقع CJ، والموظف بيكمّل لحالو)
// =====================================================================
const CJ_SITE = 'https://www.cjdropshipping.com/';
export function CjPanel({ t, fmtDate, locale, pin = '' }) {
  const [token, setToken] = useState('');
  const [bal, setBal] = useState(null);
  const [orders, setOrders] = useState(null);
  const [state, setState] = useState('idle');
  const [result, setResult] = useState(null);
  const api = (tok, path, opts = {}) => fetch(`${API_URL}${path}`, { ...opts, headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' } }).then((r) => r.json().then((d) => (r.ok ? d : Promise.reject(d))));
  const load = async (tok = token, fresh = false) => {
    if (!tok) return;
    setState('loading');
    try {
      const [b, o] = await Promise.all([api(tok, `/admin/cj-balance${fresh ? '?fresh=1' : ''}`), api(tok, '/admin/orders')]);
      setBal(b); setOrders((o.orders || []).filter((x) => (x.items || []).some((i) => i.source === 'cj')));
      setState('idle');
    } catch { setState('error'); }
  };
  useEffect(() => {
    if (!pin || !API_URL) return;
    let live = true;
    tokenFromPin(pin).then((tok) => { if (live) { setToken(tok); load(tok, true); } });
    return () => { live = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const retry = async () => {
    setState('loading'); setResult(null);
    try { const d = await api(token, '/admin/cj-retry', { method: 'POST', body: '{}' }); setResult(d); await load(token, true); } catch { setState('error'); }
  };
  const usd = (n) => { try { return new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' }).format(n || 0); } catch { return `$${n}`; } };
  const list = orders || [];
  const waiting = list.filter((o) => o.status === 'paid' && o.cjWait);
  const needAll = waiting.reduce((x, o) => x + (Number(o.cjWait.need) || 0), 0);
  const have = Number(bal?.amount || 0);
  const topUp = Math.max(0, Math.ceil((needAll - have) * 100) / 100);
  const low = bal && have < 5;
  if (!API_URL || !pin) return <p className="text-sm text-zinc-400 p-4">{t('orders.off')}</p>;
  return (
    <div className="space-y-4" data-cj>
      <div className="rounded-3xl bg-gradient-to-br from-sky-600/25 to-indigo-600/10 border border-sky-500/30 p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black text-white flex items-center gap-2"><Package className="w-5 h-5 text-sky-400" />{t('cj.title')}</h2>
          <button onClick={() => load(token, true)} className="p-2 rounded-xl border border-zinc-700 text-zinc-300" aria-label={t('orders.refresh')}><RefreshCw className={`w-4 h-4 ${state === 'loading' ? 'animate-spin' : ''}`} /></button>
        </div>
        <p className="text-xs text-zinc-300 mt-1">{t('cj.sub')}</p>
        {bal && !bal.connected && <p className="mt-3 text-xs font-black text-rose-300">{t('cj.notConnected')}</p>}
        {bal?.connected && (
          <div className="mt-3 flex items-end gap-3">
            <div><p className="text-[11px] text-zinc-400">{t('cj.balance')}</p><p className={`text-3xl font-black ${low ? 'text-amber-300' : 'text-emerald-300'}`} dir="ltr">{usd(have)}</p></div>
            {bal.stale && <span className="text-[10px] text-zinc-500 mb-1">{t('cj.stale')}</span>}
          </div>
        )}
      </div>
      {state === 'error' && <p className="text-xs text-rose-300">{t('orders.error')}</p>}
      {waiting.length > 0 ? (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/40 p-4 space-y-2">
          <p className="text-sm font-black text-amber-100 flex gap-2"><AlertTriangle className="w-4 h-4 shrink-0" />{t('cj.waiting', { n: waiting.length })}</p>
          {topUp > 0 && <p className="text-xs text-amber-50">{t('cj.topUpBy', { amount: usd(topUp) })}</p>}
        </div>
      ) : bal?.connected && <p className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs font-black text-emerald-200 flex gap-2"><Check className="w-4 h-4" />{low ? t('cj.lowNoWait') : t('cj.allGood')}</p>}
      <div className="grid grid-cols-2 gap-2">
        <a href={CJ_SITE} target="_blank" rel="noopener noreferrer" className="rounded-2xl bg-sky-500 text-black p-3 text-xs font-black flex items-center gap-2"><ExternalLink className="w-4 h-4 shrink-0" />{t('cj.openWallet')}</a>
        <button onClick={retry} disabled={!token || state === 'loading'} className="rounded-2xl bg-emerald-500 text-black p-3 text-xs font-black flex items-center gap-2 disabled:opacity-50"><Check className="w-4 h-4 shrink-0" />{t('cj.retry')}</button>
      </div>
      {result && <p className="text-xs font-bold text-emerald-300">{t('cj.retryDone', { placed: result.placed, waiting: result.waiting })}</p>}
      <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 space-y-2">
        <p className="text-sm font-black text-white">{t('cj.howTitle')}</p>
        {['cj.how1', 'cj.how2', 'cj.how3', 'cj.how4'].map((k, i) => (
          <p key={k} className="text-xs text-zinc-300 flex gap-2"><span className="w-5 h-5 shrink-0 rounded-full bg-sky-500/20 text-sky-300 text-[11px] font-black flex items-center justify-center">{i + 1}</span><span dir="auto">{t(k)}</span></p>
        ))}
      </div>
      <div className="space-y-2">
        <p className="text-sm font-black text-white">{t('cj.orders', { n: list.length })}</p>
        {orders && !list.length && <p className="text-xs text-zinc-500">{t('cj.none')}</p>}
        {list.slice(0, 50).map((o) => (
          <div key={o.number} className="rounded-2xl bg-zinc-900 border border-zinc-800 p-3 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2">
              <bdi dir="ltr" className="font-black text-white">{o.number}</bdi>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${STATUS_COLORS[o.status] || 'bg-zinc-700'}`}>{t(`orders.status.${o.status}`)}</span>
            </div>
            <p className="text-zinc-400">{fmtDate(o.paidAt || o.createdAt)}</p>
            {(o.items || []).filter((i) => i.source === 'cj').map((i, n) => <p key={n} className="text-zinc-300 truncate" dir="auto">{i.qty}× {i.name}</p>)}
            {o.status === 'paid' && o.cjWait && <p className="font-black text-amber-300">💳 {t('orders.cjWait', { need: o.cjWait.need, have: o.cjWait.have })}</p>}
            {o.cjOrder?.id && <p className="text-sky-300">CJ: <bdi dir="ltr">{o.cjOrder.id}</bdi>{o.cjOrder.status ? ` · ${o.cjOrder.status}` : ''}</p>}
            {o.cjOrder?.tracking && <p className="text-emerald-300 flex gap-1"><Truck className="w-3.5 h-3.5" /><bdi dir="ltr">{o.cjOrder.tracking}</bdi></p>}
          </div>
        ))}
      </div>
    </div>
  );
}

// =====================================================================
// واجهة المتجر: بث مباشر بالتطبيق
// =====================================================================
export function StorefrontPanel({ t, pin = '' }) {
  const [token, setToken] = useState('');
  const [sf, setSf] = useState(null);
  const [live, setLive] = useState({ url: '', title: '', items: '' });
  const [msg, setMsg] = useState('');
  const api = (path, body) => fetch(`${API_URL}${path}`, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json().then((d) => (r.ok ? d : Promise.reject(d))));
  useEffect(() => { if (pin && API_URL) tokenFromPin(pin).then(setToken); }, [pin]);
  useEffect(() => {
    if (!token) return;
    api('/admin/storefront').then((d) => { setSf(d); if (d.live?.on) setLive({ url: d.live.url, title: d.live.title || '', items: (d.live.items || []).join(', ') }); }).catch(() => setSf({}));
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!API_URL || !pin) return null;
  const save = async (body) => { setMsg('...'); try { const d = await api('/admin/storefront', body); setSf(d); setMsg(t('sf.saved')); } catch { setMsg(t('orders.error')); } };
  const items = live.items.split(/[\s,]+/).map((x) => (x.match(/(\d{8,20}|cj-[\w-]+)/) || [])[1]).filter(Boolean);
  return (
    <div className="space-y-3" data-storefront>
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 space-y-2">
        <p className="text-sm font-black text-rose-100">🔴 {t('sf.liveTitle')} {sf?.live?.on && <span className="ms-1 px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px]">{t('sf.liveOn')}</span>}</p>
        <p className="text-xs text-rose-50/80">{t('sf.liveWhy')}</p>
        <input value={live.url} onChange={(e) => setLive((l) => ({ ...l, url: e.target.value.slice(0, 300) }))} dir="ltr" placeholder="https://youtube.com/live/..." className="w-full rounded-xl bg-black/40 border border-rose-500/30 px-3 py-2 text-sm text-white outline-none" />
        <input value={live.title} onChange={(e) => setLive((l) => ({ ...l, title: e.target.value.slice(0, 80) }))} dir="auto" placeholder={t('sf.liveTitlePh')} className="w-full rounded-xl bg-black/40 border border-rose-500/30 px-3 py-2 text-sm text-white outline-none" />
        <textarea value={live.items} onChange={(e) => setLive((l) => ({ ...l, items: e.target.value.slice(0, 2000) }))} rows={2} dir="ltr" placeholder={t('sf.liveItemsPh')} className="w-full rounded-xl bg-black/40 border border-rose-500/30 px-3 py-2 text-xs text-white outline-none" />
        <p className="text-[11px] text-rose-200">{t('sf.liveCount', { n: items.length })}</p>
        <div className="flex gap-2">
          <button onClick={() => save({ live: { on: true, url: live.url, title: live.title, items } })} disabled={!token || !/^https:\/\//.test(live.url)} className="flex-1 py-2 rounded-xl bg-rose-500 text-white text-xs font-black disabled:opacity-50">{t('sf.liveStart')}</button>
          <button onClick={() => save({ live: { on: false } })} disabled={!token || !sf?.live?.on} className="px-3 py-2 rounded-xl border border-rose-400/50 text-rose-100 text-xs font-black disabled:opacity-40">{t('sf.liveStop')}</button>
        </div>
      </div>
      {msg && <p className="text-xs font-bold text-emerald-300">{msg}</p>}
    </div>
  );
}

// =====================================================================
// تقييمات الزباين: كل تقييم (مع صورة) بيستنى موافقتك قبل ما يبيّن بصفحة المنتج
// =====================================================================
export function ReviewsPanel({ t, pin = '' }) {
  const [token, setToken] = useState('');
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState('');
  const api = (path, body) => fetch(`${API_URL}${path}`, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json().then((d) => (r.ok ? d : Promise.reject(d))));
  useEffect(() => { if (pin && API_URL) tokenFromPin(pin).then(setToken); }, [pin]);
  const load = () => api('/admin/reviews').then((d) => setList(Array.isArray(d.reviews) ? d.reviews : [])).catch(() => setList([]));
  useEffect(() => { if (token) load(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!API_URL || !pin) return null;
  const decide = async (id, approve) => { setBusy(id); try { await api('/admin/reviews', { id, approve }); setList((l) => l.filter((r) => r.id !== id)); } catch { /* */ } finally { setBusy(''); } };
  return (
    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-3 mt-4" data-reviews-panel>
      <p className="text-sm font-black text-amber-100">⭐ {t('rvo.title')} {list?.length ? <span className="ms-1 px-2 py-0.5 rounded-full bg-amber-500 text-black text-[10px]">{list.length}</span> : null}</p>
      <p className="text-xs text-amber-50/80">{t('rvo.why')}</p>
      {list && !list.length && <p className="text-xs text-zinc-400">{t('rvo.none')}</p>}
      {(list || []).map((r) => (
        <div key={r.id} className="rounded-xl bg-black/40 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs"><span className="text-amber-300">{'★'.repeat(r.stars || 5)}</span><bdi dir="ltr" className="text-zinc-400">{r.number}</bdi></div>
          <p className="text-[11px] text-zinc-400 truncate" dir="auto">{r.product}</p>
          {r.text && <p className="text-sm text-zinc-100" dir="auto">{r.text}</p>}
          {/^data:image\/jpeg;base64,/.test(r.photo || '') && <img src={r.photo} alt="" className="w-40 h-40 object-cover rounded-xl" />}
          <div className="flex gap-2">
            <button onClick={() => decide(r.id, true)} disabled={busy === r.id} className="flex-1 py-2 rounded-xl bg-emerald-500 text-black text-xs font-black disabled:opacity-50">{t('rvo.approve')}</button>
            <button onClick={() => decide(r.id, false)} disabled={busy === r.id} className="px-3 py-2 rounded-xl border border-rose-400/50 text-rose-200 text-xs font-black disabled:opacity-50">{t('rvo.reject')}</button>
          </div>
        </div>
      ))}
    </div>
  );
}
