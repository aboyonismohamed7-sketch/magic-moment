// =====================================================================
// طلبات صاحب المتجر للفريق (من صفحة الدردشة بتطبيق المكتب)
// الطلب بيوصل كـ GitHub Issue عنوانه بيبلّش بـ [طلب للفريق]
// حماية: بنقبل بس الطلبات اللي فتحها صاحب المستودع نفسه، لأنه المستودع عام وأي حدا بيقدر يفتح Issue
// =====================================================================
import { CATEGORY_IDS } from '../src/shared/categories.js';

const { GITHUB_TOKEN, GITHUB_REPOSITORY } = process.env;
const API = 'https://api.github.com';
export const REQUEST_PREFIX = '[طلب للفريق]';
const MAX_REQUESTS = 20;

export const canUseIssues = () => Boolean(GITHUB_TOKEN && GITHUB_REPOSITORY);

async function gh(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.body ? { 'Content-Type': 'application/json' } : {})
    }
  });
  if (!res.ok) throw new Error(`github ${res.status}`);
  return res.status === 204 ? null : res.json();
}

// تنظيف كلمة البحث: حروف (أي لغة) وأرقام ومسافات وشرطة بس
export const cleanQuery = (q) => String(q || '')
  .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, 60);

const CATS = new Set(CATEGORY_IDS);
const isHttps = (u) => { try { return new URL(u).protocol === 'https:'; } catch { return false; } };
const isAliLink = (u) => {
  try { const { protocol, hostname } = new URL(u); return protocol === 'https:' && /(^|\.)aliexpress\.(com|us|ru)$/.test(hostname); } catch { return false; }
};
const num = (v) => { const n = parseFloat(String(v ?? '').replace(/[^0-9.]/g, '')); return Number.isFinite(n) ? Math.min(n, 1e6) : 0; };
const text = (v, max) => String(v ?? '').replace(/[<>\u0000-\u001F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

// منتج بيضيفه صاحب المتجر بإيده — بنفحص كل خانة
export function cleanManualProduct(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const link = String(raw.link || '').trim();
  const image = String(raw.image || '').trim();
  const name = text(raw.name, 150);
  const price = num(raw.price);
  if (!isAliLink(link) || !name || price <= 0) return null;
  return {
    link,
    image: isHttps(image) ? image : '',
    name,
    price,
    originalPrice: num(raw.originalPrice) > price ? num(raw.originalPrice) : 0,
    category: CATS.has(raw.category) ? raw.category : 'accessories'
  };
}

// الطلب بيحمل علامة مخفية:
//   بحث:  <!-- team:search=... -->
//   إضافة منتج: <!-- team:add=BASE64(JSON) -->
export function parseRequest(body) {
  const b = String(body || '');
  const add = b.match(/<!--\s*team:add=([A-Za-z0-9+/=]{10,6000})\s*-->/);
  if (add) {
    try {
      const product = cleanManualProduct(JSON.parse(Buffer.from(add[1], 'base64').toString('utf8')));
      return product ? { type: 'add', product } : null;
    } catch { return null; }
  }
  const m = b.match(/<!--\s*team:search=([^>]{1,120}?)\s*-->/);
  const query = m ? cleanQuery(m[1]) : '';
  return query.length >= 2 ? { type: 'search', query } : null;
}

export async function loadRequests() {
  if (!canUseIssues()) return [];
  const issues = await gh(`/repos/${GITHUB_REPOSITORY}/issues?state=open&per_page=30`);
  return issues
    .filter((i) => !i.pull_request && String(i.title || '').startsWith(REQUEST_PREFIX) && i.author_association === 'OWNER')
    .map((i) => ({ number: i.number, ...parseRequest(i.body) }))
    .filter((r) => r.type)
    .slice(0, MAX_REQUESTS);
}

export async function replyAndClose(number, text) {
  if (!canUseIssues()) return;
  await gh(`/repos/${GITHUB_REPOSITORY}/issues/${number}/comments`, { method: 'POST', body: JSON.stringify({ body: text }) });
  await gh(`/repos/${GITHUB_REPOSITORY}/issues/${number}`, { method: 'PATCH', body: JSON.stringify({ state: 'closed', state_reason: 'completed' }) });
}

export async function openIssue(title, body) {
  if (!canUseIssues()) return null;
  const issue = await gh(`/repos/${GITHUB_REPOSITORY}/issues`, { method: 'POST', body: JSON.stringify({ title, body }) });
  return issue?.number || null;
}

export async function hasOpenIssue(prefix) {
  if (!canUseIssues()) return false;
  const issues = await gh(`/repos/${GITHUB_REPOSITORY}/issues?state=open&per_page=30`);
  return issues.some((i) => String(i.title || '').startsWith(prefix));
}
