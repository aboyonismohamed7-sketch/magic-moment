// =====================================================================
// مكتب الطلبيات الأوتوماتيكي (بيشتغل كل نص ساعة على Cloudflare)
// paid    → بيفتح الطلبية بعلي إكسبريس → ordered (بتستنى دفعك بعلي إكسبريس)
// ordered → بيتابع: دفعت؟ انشحنت؟ → shipped + رقم التتبع → delivered
// =====================================================================
import { placeSupplierOrder, supplierOrderStatus } from './supplier.js';
import { hasCJ, placeCJOrder, cjOrderStatus } from './cj.js';

const MAX_TRIES = 6;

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
  const errors = [];
  // علي إكسبريس: بتنفتح وبتستنى كبسة دفع منك
  if (!aeDone) {
    try { order.aeOrders = await placeSupplierOrder(env, { ...order, items: aeItems }); order.aePaid = false; }
    catch (err) { errors.push(`AliExpress: ${String(err.message || err).slice(0, 120)}`); }
  }
  // CJ: بتنفتح وبتندفع لحالها من رصيدك عندهم
  if (!cjDone && hasCJ(env)) {
    try { order.cjOrder = await placeCJOrder(env, order, cjItems); }
    catch (err) { errors.push(`CJ: ${String(err.message || err).slice(0, 120)}`); }
  }
  const allPlaced = (!aeItems.length || order.aeOrders?.length) && (!cjItems.length || order.cjOrder?.id);
  if (allPlaced) { order.status = 'ordered'; order.orderedAt = new Date().toISOString(); order.aeError = ''; }
  else { order.aeTries = (order.aeTries || 0) + 1; order.aeError = errors.join(' | ').slice(0, 240); }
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
    if (order.status === 'paid') await placeNow(env, order);
    else if (order.status === 'ordered' || order.status === 'shipped') await follow(env, order);
  }
}
