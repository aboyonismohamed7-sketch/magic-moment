import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';

// حماية من وضع التطبيق جوّا موقع ثاني مزيّف (clickjacking)
if (window.top !== window.self) {
  try { window.top.location.href = window.location.href; } catch { document.body.textContent = ''; }
  throw new Error('framed');
}

// الخطوط (عربي + عبري) بتنزل بالخلفية، فالتطبيق بيفتح فوراً بخط التلفون وما بيستنّاها
{
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&family=Heebo:wght@400;600;700;800;900&display=swap';
  document.head.appendChild(l);
}

// رجوع من تصريح علي إكسبريس (?code=...&state=lumi-ae): صفحة صغيرة لصاحب المتجر بس، بتعرض الكود لينسخه
function AeCodeScreen({ code }) {
  const [copied, setCopied] = React.useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setCopied(true); } catch { setCopied(false); }
  };
  const runUrl = 'https://github.com/aboyonismohamed7-sketch/magic-moment/actions/workflows/ae-authorize.yml';
  return (
    <div dir="rtl" lang="ar" className="min-h-screen bg-orange-50 flex items-center justify-center p-5">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl p-5 space-y-4 text-center">
        <img src="./icons/logo.svg" alt="" className="w-16 h-16 mx-auto rounded-2xl" />
        <h1 className="text-xl font-black text-zinc-900">تم التصريح من علي إكسبريس ✅</h1>
        <p className="text-sm text-zinc-600">انسخ الكود، وبعدين افتح GitHub واكبس Run workflow والصقه هناك. الكود بيخلص بعد شوي، فاعملها هلأ.</p>
        <div dir="ltr" className="font-mono text-sm break-all bg-zinc-100 rounded-xl p-3 select-all">{code}</div>
        <button onClick={copy} className="w-full py-3 rounded-xl bg-orange-700 text-white font-black">{copied ? 'انتسخ ✓' : '١. انسخ الكود'}</button>
        <a href={runUrl} target="_blank" rel="noopener noreferrer" className="block w-full py-3 rounded-xl bg-zinc-900 text-white font-black">٢. افتح GitHub</a>
        <a href="./" className="block text-xs text-zinc-500 underline">رجوع للمتجر</a>
      </div>
    </div>
  );
}

const ae = new URLSearchParams(window.location.search);
const aeCode = ae.get('state') === 'lumi-ae' ? (ae.get('code') || '').trim() : '';
createRoot(document.getElementById('root')).render(/^[\w.-]{6,200}$/.test(aeCode) ? <AeCodeScreen code={aeCode} /> : <App />);

// تسجيل خدمة العمل (تثبيت التطبيق + عمل بدون نت) بالنسخة المنشورة فقط
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then((r) => { setTimeout(() => r.active?.postMessage('trim'), 15000); }).catch(() => {});
  });
}
