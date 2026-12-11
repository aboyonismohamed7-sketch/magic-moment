// =====================================================================
// مكتب الطلبيات الأوتوماتيكي (بيشتغل كل نص ساعة على Cloudflare)
// paid    → بيفتح الطلبية بعلي إكسبريس → ordered (بتستنى دفعك بعلي إكسبريس)
// ordered → بيتابع: دفعت؟ انشحنت؟ → shipped + رقم التتبع → delivered
// =====================================================================
import { placeSupplierOrder, supplierOrderStatus, lookupProduct } from './supplier.js';
import { hasCJ, placeCJOrder, cjOrderStatus, cjBalance, usdToIls } from './cj.js';

const MAX_TRIES = 6;
const DAY = 86_400_000;
export const BIG_ORDER = 1500;   // ₪ — طلبية أكبر من هيك بتستنى موافقتك
const PRICE_JUMP = 0.15;         // سعر المورد طلع أكثر من 15%؟ بتستنى موافقتك
const MIN_NET = 3;               // أقل ربح مقبول وقت الشراء (بعد عمولة PayPal)

// زر الإيقاف: صاحب المتجر بيقدر يوقّف الطلب الأوتوماتيكي من المكتب
export const deskPaused = async (env) => (await env.ORDERS.get('desk:paused')) === '1';

// فحص الربح قبل الشراء: السعر عند علي إكسبريس هلأ مقابل اللي انحسب وقت الدفع
async function priceCheck(env, order, aeItems) {
  let now = 0; let then = 0;
  for (const it of aeItems) {
    let p;
    try { p = await lookupProduct(env, String(it.id), order.customer?.country || 'IL'); }
    catch { return { ok: true }; } // علي إكسبريس مش راد هلأ: ما منوقّف الطلبية بسبب خلل عندهم
    if (!p) return { ok: true };
    const sku = (p.skus || []).find((k) => String(k.id) === String(it.sku)) || (p.skus || [])[0];
    if (!sku) return { ok: false, reason: 'gone' };            // المنتج انشال أو خلص
    if (sku.stock !== undefined && sku.stock < it.qty) return { ok: false, reason: 'stock' };
    now += sku.price * it.qty; then += (Number(it.cost) || sku.price) * it.qty;
  }
  const revenue = aeItems.reduce((x, i) => x + i.unit * i.qty, 0) - (order.discount || 0) * (aeItems.length / Math.max(1, order.items.length));
  const net = revenue * (1 - 0.044) - 1.2 - now;
  if (then > 0 && now > then * (1 + PRICE_JUMP)) return { ok: false, reason: 'price', now: Number(now.toFixed(2)), then: Number(then.toFixed(2)), net: Number(net.toFixed(2)) };
  if (net < MIN_NET) return { ok: false, reason: 'loss', now: Number(now.toFixed(2)), then: Number(then.toFixed(2)), net: Number(net.toFixed(2)) };
  return { ok: true };
}

async function save(env, order) {
  order.updatedAt = new Date().toISOString();
  await env.ORDERS.put(`order:${order.number}`, JSON.stringify(order));
  if (!['paid', 'ordered', 'shipped'].includes(order.status)) await env.ORDERS.delete(`open:${order.number}`);
}

// فتح طلبية وحدة عند المورّد (بنستعملها كمان لحظة ما الزبون يدفع)
export async function placeNow(env, order) {
  const aeItems = order.items.filter((i) => i.source !== 'cj');
  const cjItems = order.items.filter((i) => i.source === 'cj');
  const aeDone = !aeItems.length || order.aeOrders?.length;
  const cjDone = !cjItems.length || order.cjOrder?.id;
  if (order.status !== 'paid' || (aeDone && cjDone) || (order.aeTries || 0) >= MAX_TRIES) return order;
  // طلبية موقوفة (احتيال محتمل، مبلغ كبير، سعر طلع) بتستنى موافقتك — ما منشتري
  if (order.hold && !order.approved) return order;
  if (await deskPaused(env)) { if (order.hold !== 'paused') { order.hold = 'paused'; await save(env, order); } return order; }
  if (order.hold === 'paused') { delete order.hold; }
  if (!aeDone && !order.approved) {
    const check = await priceCheck(env, order, aeItems).catch(() => ({ ok: true }));
    if (!check.ok) { order.hold = check.reason; order.holdInfo = check; await save(env, order); return order; }
  }
  const errors = [];
  // علي إكسبريس: بتنفتح وبتستنى كبسة دفع منك
  if (!aeDone) {
    try { order.aeOrders = await placeSupplierOrder(env, { ...order, items: aeItems }); order.aePaid = false; }
    catch (err) { errors.push(`AliExpress: ${String(err.message || err).slice(0, 120)}`); }
  }
  // CJ: بتنفتح وبتندفع لحالها من رصيدك عندهم.
  // إذا المحفظة ما فيها كفاية: الطلبية بتستنى (بدون ما تنحسب محاولة فاشلة)، والمكتب بيقلّك قدّيش تشحن.
  // أول ما تشحن، الموظف بيكمّلها لحالو بالدورة الجاية (كل نص ساعة)
  if (!cjDone && hasCJ(env)) {
    const rate = await usdToIls().catch(() => 3.75);
    const need = Number((cjItems.reduce((x, i) => x + (Number(i.cost) || 0) * i.qty, 0) / rate * 1.1 + 1).toFixed(2));
    const bal = await cjBalance(env, { fresh: Boolean(order.cjWait) }).catch(() => ({ ok: false, amount: 0 }));
    if (bal.ok && bal.amount < need) {
      order.cjWait = { need, have: Number((bal.amount || 0).toFixed(2)), since: order.cjWait?.since || new Date().toISOString() };
    } else {
      try { order.cjOrder = await placeCJOrder(env, order, cjItems); delete order.cjWait; }
      catch (err) { errors.push(`CJ: ${String(err.message || err).slice(0, 120)}`); }
    }
  }
  const allPlaced = (!aeItems.length || order.aeOrders?.length) && (!cjItems.length || order.cjOrder?.id);
  if (allPlaced) { order.status = 'ordered'; order.orderedAt = new Date().toISOString(); order.aeError = ''; }
  else if (errors.length) { order.aeTries = (order.aeTries || 0) + 1; order.aeError = errors.join(' | ').slice(0, 240); }
  else order.aeError = '';
  await save(env, order);
  return order;
}

async function follow(env, order) {
  let changed = false;
  // CJ: الدفع أوتوماتيك، بس منتابع الشحن
  if (order.cjOrder?.id) {
    try {
      const { status, tracking } = await cjOrderStatus(env, order.cjOrder.id);
      if (status && order.cjOrder.status !== status) { order.cjOrder.status = status; changed = true; }
      if (tracking && order.cjOrder.tracking !== tracking) {
        order.cjOrder.tracking = tracking;
        if (!order.tracking) order.tracking = tracking;
        changed = true;
      }
      if (tracking && order.status === 'ordered' && !(order.aeOrders || []).length) { order.status = 'shipped'; order.shippedAt = new Date().toISOString(); changed = true; }
      if (status === 'DELIVERED' && order.status === 'shipped' && !(order.aeOrders || []).length) { order.status = 'delivered'; changed = true; }
    } catch { /* المرة الجاية */ }
  }
  for (const id of order.aeOrders || []) {
    try {
      const { status, tracking } = await supplierOrderStatus(env, id);
      if (!status) continue;
      if (status !== 'PLACE_ORDER_SUCCESS' && !order.aePaid) { order.aePaid = true; changed = true; }
      if (tracking && order.tracking !== tracking) { order.tracking = tracking; changed = true; }
      if (tracking && order.status === 'ordered') { order.status = 'shipped'; order.shippedAt = new Date().toISOString(); changed = true; }
      if (status === 'FINISH' && order.status === 'shipped') { order.status = 'delivered'; changed = true; }
      if (order.aeState !== status) { order.aeState = status; changed = true; }
    } catch { /* المرة الجاية */ }
  }
  // متأخرة: انطلبت وما انشحنت 10 أيام، أو انشحنت وما وصلت 35 يوم → تنبيه بالمكتب
  const since = (iso) => (iso ? Date.now() - Date.parse(iso) : 0);
  const late = order.status === 'ordered' && since(order.orderedAt) > 10 * DAY ? 'noShip'
    : order.status === 'shipped' && since(order.shippedAt) > 35 * DAY ? 'slow' : '';
  if ((order.late || '') !== late) { order.late = late; changed = true; }
  if (changed) await save(env, order);
}

export async function runOrderDesk(env) {
  if (!env.ORDERS || !env.ALIEXPRESS_APP_KEY) return;
  // بس الطلبيات المفتوحة (مش كل الأرشيف) — سريع ورخيص حتى مع آلاف الطلبيات
  let cursor;
  const open = [];
  for (let i = 0; i < 5; i++) {
    const page = await env.ORDERS.list({ prefix: 'open:', limit: 1000, cursor });
    open.push(...page.keys.map((k) => k.name.slice(5)));
    if (page.list_complete) break;
    cursor = page.cursor;
  }
  for (const number of open.slice(0, 200)) {
    const order = JSON.parse(await env.ORDERS.get(`order:${number}`) || 'null');
    if (!order) { await env.ORDERS.delete(`open:${number}`); continue; }
    if (!['paid', 'ordered', 'shipped'].includes(order.status)) { await env.ORDERS.delete(`open:${number}`); continue; }
    if (order.status === 'paid') { if (!order.hold || order.hold === 'paused' || order.approved) await placeNow(env, order); }
    else if (order.status === 'ordered' || order.status === 'shipped') await follow(env, order);
  }
}
