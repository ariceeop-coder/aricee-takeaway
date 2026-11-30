import { Coupon } from './pricing.ts';

// Looks up a promo code and checks its usage limits. Dates, outlet and minimum order are checked in pricing.ts.
export async function loadCoupon(db: any, rawCode: string, phone: string | null): Promise<Coupon | null> {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) return null;
  const { data: c } = await db.from('coupons').select('*').eq('code', code).maybeSingle();
  if (!c || !c.active) throw new Error('This coupon code is not valid');
  const live = (q: any) => q.eq('coupon_code', code).not('status', 'in', '(cancelled,expired)');
  if (c.max_uses != null) {
    const { count } = await live(db.from('orders').select('id', { count: 'exact', head: true }));
    if ((count ?? 0) >= c.max_uses) throw new Error('This coupon has been fully used');
  }
  if (c.per_phone_limit != null && phone) {
    const { count } = await live(db.from('orders').select('id', { count: 'exact', head: true })).eq('customer_phone', phone);
    if ((count ?? 0) >= c.per_phone_limit) throw new Error('You have already used this coupon' + (c.per_phone_limit > 1 ? ' the maximum number of times' : ''));
  }
  return c as Coupon;
}
