import { CORS, withCors, json } from '../_shared/net.ts';
import { couponDiscount, OUTLETS } from '../_shared/pricing.ts';
import { loadCoupon, throttleCouponTries } from '../_shared/coupons.ts';
import { admin } from '../_shared/db.ts';

// Lets the customer page check a promo code before ordering. The real check is repeated when the order is placed.
Deno.serve(withCors(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const body = await req.json();
    const brand = String(body.brand || '');
    if (!(brand in OUTLETS)) return json({ error: 'Unknown outlet' }, 400);
    let phone = String(body.phone || '').replace(/[^0-9]/g, '');
    if (phone.length === 12 && phone.startsWith('91')) phone = phone.slice(2);
    if (phone.length === 11 && phone.startsWith('0')) phone = phone.slice(1);
    const db = admin();
    await throttleCouponTries(db, req);
    const c = await loadCoupon(db, String(body.code || ''), /^[6-9][0-9]{9}$/.test(phone) ? phone : null);
    if (!c) return json({ error: 'Enter a coupon code' }, 400);
    const subtotal = Math.max(0, Number(body.subtotal) || 0);
    couponDiscount(c, brand, Math.max(subtotal, Number(c.min_order || 0)));   // throws when the code is not usable at this outlet or date
    return json({ ok: true, code: c.code, kind: c.kind, value: Number(c.value), min_order: Number(c.min_order || 0) });
  } catch (e) {
    return json({ error: (e as Error).message || 'This coupon code is not valid' }, 400);
  }
}));
