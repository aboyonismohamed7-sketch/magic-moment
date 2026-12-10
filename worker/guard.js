// =====================================================================
// حماية من الإساءة: عدّادات بالكاش (ما بتستهلك حد الكتابة اليومي بالـ KV)
// الـ KV محجوز للطلبيات الحقيقية بس — هيك ما حدا بيقدر "يعبّيه" ويوقّف البيع
// =====================================================================
const keyOf = (name) => new Request(`https://guard.local/${encodeURIComponent(name)}`);

// بيرجّع كم مرة صار هالإشي بالفترة، وبيزيد واحد
export async function bump(name, ttlSeconds) {
  const k = keyOf(name);
  const hit = await caches.default.match(k);
  const n = (hit ? parseInt(await hit.text(), 10) || 0 : 0) + 1;
  await caches.default.put(k, new Response(String(n), { headers: { 'Cache-Control': `public, max-age=${ttlSeconds}` } }));
  return n;
}

export async function peek(name) {
  const hit = await caches.default.match(keyOf(name));
  return hit ? parseInt(await hit.text(), 10) || 0 : 0;
}

export async function remember(name, value, ttlSeconds) {
  await caches.default.put(keyOf(name), new Response(JSON.stringify(value), { headers: { 'Cache-Control': `public, max-age=${ttlSeconds}` } }));
}

export async function recall(name) {
  const hit = await caches.default.match(keyOf(name));
  return hit ? hit.json().catch(() => null) : null;
}

export const hourKey = () => new Date().toISOString().slice(0, 13);
export const dayKey = () => new Date().toISOString().slice(0, 10);
