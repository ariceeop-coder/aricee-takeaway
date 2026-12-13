import { CORS, withCors, json } from '../_shared/net.ts';
import { admin } from '../_shared/db.ts';
import { vapid } from '../_shared/push.ts';

// Customer page: (1) asks for the public push key, (2) saves a customer's notification permission for ONE order.
Deno.serve(withCors(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const body = await req.json();
    const db = admin();
    if (body.action === 'key') return json({ key: (await vapid(db)).publicKey });
    const orderId = String(body.order_id || '');
    const sub = body.subscription || {};
    const endpoint = String(sub.endpoint || ''), p256dh = String(sub.keys?.p256dh || ''), auth = String(sub.keys?.auth || '');
    if (!/^[0-9a-f-]{36}$/i.test(orderId) || !endpoint.startsWith('https://') || endpoint.length > 600 || !p256dh || !auth || p256dh.length > 200 || auth.length > 100) return json({ error: 'Invalid request' }, 400);
    const { data: order } = await db.from('orders').select('id, status, created_at').eq('id', orderId).maybeSingle();
    if (!order || Date.now() - new Date(order.created_at).getTime() > 24 * 3600 * 1000 || ['cancelled', 'expired', 'billed'].includes(order.status)) return json({ error: 'Order not found' }, 404);
    const { count } = await db.from('push_subs').select('id', { count: 'exact', head: true }).eq('order_id', orderId);
    if ((count ?? 0) >= 5) return json({ error: 'Too many devices for this order' }, 429);
    const { error } = await db.from('push_subs').upsert({ order_id: orderId, endpoint, p256dh, auth }, { onConflict: 'endpoint' });
    if (error) throw new Error('Could not save');
    return json({ ok: true });
  } catch (e) {
    return json({ error: (e as Error).message || 'Something went wrong' }, 400);
  }
}));
