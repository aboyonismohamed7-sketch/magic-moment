import React from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import OfficeApp from './OfficeApp.jsx';

createRoot(document.getElementById('root')).render(<OfficeApp />);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./office-sw.js', { scope: './' }).catch(() => {}); });
}
