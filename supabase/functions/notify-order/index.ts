import { CORS, withCors, json } from '../_shared/net.ts';
import { admin } from '../_shared/db.ts';
import { sendPush } from '../_shared/push.ts';

// Staff only: tells the customer "your order is ready" on every phone that allowed notifications for this order.
Deno.serve(withCors(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const db = admin();
    const { data: u, error: ue } = await db.auth.getUser(token);
    if (ue || !u?.user) return json({ error: 'Staff login required' }, 401);
    const { order_id } = await req.json();
    const { data: order } = await db.from('orders').select('id, order_no, brand, status').eq('id', String(order_id)).maybeSingle();
    if (!order) return json({ error: 'Order not found' }, 404);
    const { data: prof } = await db.from('profiles').select('role, outlet').eq('id', u.user.id).maybeSingle();
    if (!prof || !(prof.role === 'owner' || prof.outlet === (order.brand || 'Aricee'))) return json({ error: 'Not allowed for this outlet' }, 403);
    if (order.status !== 'ready') return json({ error: 'Order is not marked ready' }, 400);
    const { data: subs } = await db.from('push_subs').select('endpoint, p256dh, auth').eq('order_id', order.id);
    let sent = 0;
    for (const s of subs || []) {
      if (await sendPush(db, s, { title: 'Your order is ready!', body: 'Order #' + order.order_no + ' is ready for pickup at Aricee ' + (order.brand === 'Harlur' ? 'Harlur' : 'Electronic City') + '.', tag: 'order-' + order.id, url: order.brand === 'Harlur' ? '/harlur/' : '/ecity/' })) sent++;
    }
    return json({ ok: true, sent, devices: (subs || []).length });
  } catch (e) {
    return json({ error: (e as Error).message || 'Something went wrong' }, 400);
  }
}));
