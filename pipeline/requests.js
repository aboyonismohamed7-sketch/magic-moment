// =====================================================================
// طلبات صاحب المتجر للفريق (من صفحة الدردشة بتطبيق المكتب)
// الطلب بيوصل كـ GitHub Issue عنوانه بيبلّش بـ [طلب للفريق]
// حماية: بنقبل بس الطلبات اللي فتحها صاحب المستودع نفسه، لأنه المستودع عام وأي حدا بيقدر يفتح Issue
// =====================================================================
const { GITHUB_TOKEN, GITHUB_REPOSITORY } = process.env;
const API = 'https://api.github.com';
export const REQUEST_PREFIX = '[طلب للفريق]';
const MAX_REQUESTS = 5;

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

// الطلب بيحمل علامة مخفية: <!-- team:search=... -->
export function parseRequest(body) {
  const m = String(body || '').match(/<!--\s*team:search=([^>]{1,120}?)\s*-->/);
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
