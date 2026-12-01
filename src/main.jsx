import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';

// حماية من وضع التطبيق جوّا موقع ثاني مزيّف (clickjacking)
if (window.top !== window.self) {
  try { window.top.location.href = window.location.href; } catch { document.body.textContent = ''; }
  throw new Error('framed');
}

createRoot(document.getElementById('root')).render(<App />);

// تسجيل خدمة العمل (تثبيت التطبيق + عمل بدون نت) بالنسخة المنشورة فقط
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
