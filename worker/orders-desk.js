// =====================================================================
// مكتب الطلبيات الأوتوماتيكي (بيشتغل كل نص ساعة على Cloudflare)
// paid    → بيفتح الطلبية بعلي إكسبريس → ordered (بتستنى دفعك بعلي إكسبريس)
// ordered → بيتابع: دفعت؟ انشحنت؟ → shipped + رقم التتبع → delivered
// =====================================================================
import { placeSupplierOrder, supplierOrderStatus } from './supplier.js';

const MAX_TRIES = 6;

async function save(env, order) {
  order.updatedAt = new Date().toISOString();
  await env.ORDERS.put(`order:${order.number}`, JSON.stringify(order));
}

// فتح طلبية وحدة عند المورّد (بنستعملها كمان لحظة ما الزبون يدفع)
export async function placeNow(env, order) {
  if (order.status !== 'paid' || order.aeOrders?.length || (order.aeTries || 0) >= MAX_TRIES) return order;
  try {
    order.aeOrders = await placeSupplierOrder(env, order);
    order.status = 'ordered';
    order.aePaid = false;
    order.aeError = '';
    order.orderedAt = new Date().toISOString();
  } catch (err) {
    order.aeTries = (order.aeTries || 0) + 1;
    order.aeError = String(err.message || err).slice(0, 160);
  }
  await save(env, order);
  return order;
}

async function follow(env, order) {
  let changed = false;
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
  const keys = await env.ORDERS.list({ prefix: 'order:', limit: 300 });
  for (const k of keys.keys) {
    const order = JSON.parse(await env.ORDERS.get(k.name) || 'null');
    if (!order) continue;
    if (order.status === 'paid') await placeNow(env, order);
    else if (order.status === 'ordered' || order.status === 'shipped') await follow(env, order);
  }
}
