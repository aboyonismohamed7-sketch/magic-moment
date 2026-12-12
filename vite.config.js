import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// سياسة أمان المحتوى (CSP): بتمنع أي سكربت غريب يشتغل بالتطبيق
// بتنضاف بس بالنسخة المنشورة (مش وقت التطوير)
const csp = (apiUrl) => {
  let api = '';
  try { api = apiUrl ? new URL(apiUrl).origin : ''; } catch { api = ''; }
  return [
    "default-src 'self'",
    // PayPal: فورم البطاقة جوا التطبيق (iframe آمن من PayPal — رقم البطاقة ما بيمرق عنا)
    "script-src 'self' https://www.paypal.com https://*.paypal.com https://*.paypalobjects.com",
    "frame-src https://*.paypal.com https://*.paypalobjects.com https://www.youtube-nocookie.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src https://fonts.gstatic.com",
    "img-src 'self' https: data: blob:",
    "media-src 'self' blob: https:",
    `connect-src 'self'${api ? ' ' + api : ''} https://*.paypal.com https://*.paypalobjects.com`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
    'upgrade-insecure-requests'
  ].join('; ');
};

const securityHeaders = () => ({
  name: 'security-headers',
  apply: 'build',
  transformIndexHtml(html) {
    const tags = [
      `<meta http-equiv="Content-Security-Policy" content="${csp(process.env.VITE_API_URL)}" />`,
      '<meta name="referrer" content="strict-origin-when-cross-origin" />'
    ].join('\n    ');
    return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    ${tags}`);
  }
});

// base './' عشان يشتغل على GitHub Pages تحت أي اسم مستودع
// تطبيقين منفصلين: المتجر (index.html) والمكتب (office/index.html)
export default defineConfig({
  plugins: [react(), securityHeaders()],
  base: './',
  build: {
    rollupOptions: {
      input: {
        store: 'index.html',
        office: 'office/index.html'
      }
    }
  }
});
