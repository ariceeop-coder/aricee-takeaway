import { CORS, withCors, json, razorpay } from '../_shared/net.ts';
import { isOpen, priceOrder, OUTLETS, DEFAULT_SETTINGS } from '../_shared/pricing.ts';
import { loadCoupon, throttleCouponTries } from '../_shared/coupons.ts';
import { admin } from '../_shared/db.ts';

Deno.serve(withCors(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const body = await req.json();
    const customerName = String(body.name || '').replace(/[\u0000-\u001f<>]/g, '').trim();
    if (customerName.length < 2 || customerName.length > 40) return json({ error: 'Please enter your name' }, 400);
    let phone = String(body.phone || '').replace(/[^0-9]/g, '');
    if (phone.length === 12 && phone.startsWith('91')) phone = phone.slice(2);
    if (phone.length === 11 && phone.startsWith('0')) phone = phone.slice(1);
    if (!/^[6-9][0-9]{9}$/.test(phone)) return json({ error: 'Please enter a valid 10-digit mobile number' }, 400);
    const brand = String(body.brand || ''); const method = 'online';   // pay-at-counter orders were removed: every web order is paid online first
    if (!(brand in OUTLETS)) return json({ error: 'Unknown outlet' }, 400);
    if (!isOpen()) return json({ error: 'We are closed right now. Orders open daily from 11 AM to 11 PM.' }, 403);

    const db = admin();
    // the edge network sets cf-connecting-ip itself, so a visitor cannot fake it (x-forwarded-for can be spoofed)
    const xff = (req.headers.get('x-forwarded-for') || '').split(',').map((x) => x.trim()).filter(Boolean);
    const ip = (req.headers.get('cf-connecting-ip') || xff[xff.length - 1] || '').slice(0, 64) || null;
    // unpaid online orders older than 30 minutes are expired (a late payment is flagged by the webhook)
    await db.from('orders').update({ status: 'expired' }).eq('status', 'awaiting_payment').lt('created_at', new Date(Date.now() - 30 * 60 * 1000).toISOString());
    // per-device limit: at most 6 orders from one network address in 10 minutes
    if (ip) {
      const { count: mine } = await db.from('orders').select('id', { count: 'exact', head: true }).eq('client_ip', ip).gte('created_at', new Date(Date.now() - 10 * 60 * 1000).toISOString());
      if ((mine ?? 0) >= 6) return json({ error: 'Too many orders from this device. Please wait a few minutes or order at the counter.' }, 429);
    }
    // one phone number cannot flood the queue either
    const { count: byPhone } = await db.from('orders').select('id', { count: 'exact', head: true }).eq('customer_phone', phone).gte('created_at', new Date(Date.now() - 10 * 60 * 1000).toISOString());
    if ((byPhone ?? 0) >= 4) return json({ error: 'Too many orders with this number. Please wait a few minutes.' }, 429);
    // simple abuse guard: too many unpaid online orders created in the last 5 minutes
    const since = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    const { count } = await db.from('orders').select('id', { count: 'exact', head: true }).eq('status', 'awaiting_payment').gte('created_at', since);
    if ((count ?? 0) > 80) return json({ error: 'Too many requests right now, please try again in a minute.' }, 429);

    const { data: st } = await db.from('outlet_settings').select('*').eq('brand', brand).maybeSingle();
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    if ((st as any)?.closed_date && String((st as any).closed_date) === today) return json({ error: 'We are closed today. Ordering opens again tomorrow.' }, 403);
    if (String(body.coupon || '').trim()) await throttleCouponTries(db, req);
    const coupon = await loadCoupon(db, String(body.coupon || ''), phone);
    const { data: menu, error: me } = await db.from('menu_items').select('id, category, name, price, brand, hidden_outlets, outlets');
    if (me) throw new Error('Menu unavailable');
    const rows = (menu || []).filter((m: any) => (m.brand || 'Aricee') === 'Aricee');
    const priced = priceOrder(brand, body.items, rows as any, new Date(), (st as any) || DEFAULT_SETTINGS[brand], coupon);
    if (priced.paise < 100) return json({ error: 'Order total is too small' }, 400);

    const note = typeof body.note === 'string' ? body.note.slice(0, 200) : null;
    const { data: order, error: oe } = await db.from('orders').insert({
      brand, items: priced.items, subtotal: priced.subtotal, discount_amt: priced.discount, gst_amt: priced.gst, coupon_code: priced.coupon, coupon_type: coupon ? coupon.kind : null, coupon_value: coupon ? coupon.value : null, total: priced.total,
      customer_name: customerName, customer_phone: phone,
      status: method === 'online' ? 'awaiting_payment' : 'pending',
      payment_method: method, payment_status: 'unpaid', customer_note: note, client_ip: ip,
    }).select('id, order_no').single();
    if (oe || !order) throw new Error('Could not save your order');

    if (method === 'counter') return json({ order_id: order.id, order_no: order.order_no, method, total: priced.total, discount: priced.discount, gst: priced.gst });

    try {
      const rp = await razorpay('/orders', {
        amount: priced.paise, currency: 'INR', receipt: order.id,
        notes: { outlet: brand, order_id: order.id },
      });
      await db.from('orders').update({ razorpay_order_id: rp.id }).eq('id', order.id);
      return json({
        order_id: order.id, method, total: priced.total, discount: priced.discount, amount: priced.paise,
        razorpay_order_id: rp.id, key_id: Deno.env.get('RAZORPAY_KEY_ID'),
      });
    } catch (e) {
      await db.from('orders').delete().eq('id', order.id);   // never leave a half-created order behind
      throw e;
    }
  } catch (e) {
    return json({ error: (e as Error).message || 'Something went wrong' }, 400);
  }
}));
