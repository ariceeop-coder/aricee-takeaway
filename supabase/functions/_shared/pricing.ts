// Opening hours, offers and server-side price calculation.
import { X, xFor } from './extras.ts';

/* ---------- India time ---------- */
export function istHour(now: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' }).format(now));
}
export function isOpen(now: Date = new Date()): boolean {
  const h = istHour(now);
  return h >= X.hours.open && h < X.hours.close;
}

/* ---------- offers (settings come from the owner page, table outlet_settings) ---------- */
const HH_CATEGORIES = ['Lite Bites', 'Indus Wraps'];
export type Settings = { happy_hour_enabled: boolean; hh_start: number; hh_end: number; hh_pct: number; gst_enabled?: boolean; gst_pct?: number };
export const DEFAULT_SETTINGS: Record<string, Settings> = {
  Aricee: { happy_hour_enabled: true, hh_start: 16, hh_end: 19, hh_pct: 50 },
  Harlur: { happy_hour_enabled: false, hh_start: 16, hh_end: 19, hh_pct: 50 },
};
// GST is added on top of the discounted subtotal and split equally into CGST and SGST (same formula on the phone and billing screens).
export function gstSplit(net: number, pct: number) { const half = Math.round(net * pct / 2) / 100; return { cgst: half, sgst: half, gst: Math.round(half * 2 * 100) / 100 }; }
export function happyHourOn(s: Settings, now: Date = new Date()): boolean {
  const h = istHour(now); return !!s.happy_hour_enabled && h >= s.hh_start && h < s.hh_end;
}

/* ---------- promo codes (table coupons) ---------- */
export type Coupon = { code: string; kind: 'percent' | 'flat'; value: number; outlets: string[]; starts_at: string | null; ends_at: string | null; max_uses: number | null; per_phone_limit: number | null; min_order: number; active: boolean };
export function couponDiscount(c: Coupon, brand: string, subtotal: number, now: Date = new Date()): number {
  if (!c || !c.active) throw new Error('This coupon code is not valid');
  if (!c.outlets.includes(brand)) throw new Error('This coupon code is not valid at this outlet');
  if (c.starts_at && now < new Date(c.starts_at)) throw new Error('This coupon is not active yet');
  if (c.ends_at && now > new Date(c.ends_at)) throw new Error('This coupon has expired');
  if (subtotal < Number(c.min_order || 0)) throw new Error('This coupon needs an order of at least Rs ' + Number(c.min_order));
  const v = Number(c.value);
  const d = c.kind === 'percent' ? Math.round(subtotal * v) / 100 : Math.min(v, subtotal);
  return Math.round(d * 100) / 100;
}

/* ---------- price calculation (the server never trusts prices sent by the phone) ---------- */
export const OUTLETS: Record<string, number> = { Aricee: 0, Harlur: 10 };   // Harlur charges Rs 10 more per item

export type MenuRow = { id: string; category: string; name: string; price: number; hidden_outlets?: string[] | null; outlets?: string[] | null };
export type Line = { id: string; qty: number; mods?: string[] };

export function priceOrder(brand: string, lines: Line[], menuRows: MenuRow[], now: Date = new Date(), settings: Settings = DEFAULT_SETTINGS[brand], coupon: Coupon | null = null) {
  if (!(brand in OUTLETS)) throw new Error('Unknown outlet');
  const add = OUTLETS[brand];
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > 40) throw new Error('Your cart is empty or too large');
  const byId = new Map<string, MenuRow>();
  menuRows.forEach((m) => byId.set(m.id, { ...m, price: Number(m.price) }));
  const hh = happyHourOn(settings, now);
  const pct = Number(settings.hh_pct) || 50;
  const tag = ' (Happy Hour -' + pct + '%)';
  let total = 0; let totalQty = 0;
  const XO = xFor(brand);
  const items = lines.map((l) => {
    const item = byId.get(String(l.id));
    if (!item || !(item.price > 0)) throw new Error('An item in your cart is no longer available');
    if (item.outlets && !item.outlets.includes(brand)) throw new Error('An item in your cart is no longer available');
    if ((item.hidden_outlets || []).includes(brand)) throw new Error(item.name + ' is sold out right now');
    const qty = Number(l.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) throw new Error('Invalid quantity');
    totalQty += qty; if (totalQty > 60) throw new Error('Too many items in one order');
    const groupKeys: string[] = (XO.itemGroups[item.id] || []).filter((k: string) => XO.groups[k]).sort((a: string, b: string) => Number(a === 'extras') - Number(b === 'extras'));
    const chosen = Array.isArray(l.mods) ? l.mods.map(String) : [];
    if (new Set(chosen).size !== chosen.length) throw new Error('Invalid options');
    const modLabels: string[] = []; let extra = 0; const used = new Set<string>();
    for (const key of groupKeys) {
      const g = XO.groups[key];
      const picks = g.options.filter((o: any) => chosen.includes(o.id));
      if (g.type !== 'multi' && picks.length > 1) throw new Error('Please choose only one option for ' + g.title);
      if (g.max && picks.length > g.max) throw new Error('Please choose at most ' + g.max + ' for ' + g.title.replace(/^Choose your /, ''));
      if (g.required && picks.length === 0) throw new Error('Please choose: ' + g.title.replace(/^Choose your /, ''));
      for (const o of picks) {
        used.add(o.id);
        const p = Number(o.price) || 0; extra += p;
        const gname = g.title.replace(/^Choose your /, '').replace(/^./, (c: string) => c.toUpperCase());
        modLabels.push(gname + ': ' + o.name + (p ? ' (+' + p + ')' : ''));
      }
    }
    if (chosen.some((id) => !used.has(id))) throw new Error('Invalid options');
    const base = item.price + add;
    const onHH = hh && HH_CATEGORIES.includes(item.category);
    const unit = Math.round(((onHH ? Math.round(base * (100 - pct)) / 100 : base) + extra) * 100) / 100;
    total += unit * qty;
    return { name: item.name + (onHH ? tag : ''), price: unit, qty, mods: modLabels };
  });
  const subtotal = Math.round(total * 100) / 100;
  const discount = coupon ? couponDiscount(coupon, brand, subtotal, now) : 0;
  const net = Math.round((subtotal - discount) * 100) / 100;
  const gst = settings.gst_enabled ? gstSplit(net, Number(settings.gst_pct) || 0).gst : 0;
  const grand = Math.round((net + gst) * 100) / 100;
  return { items, subtotal, discount, coupon: coupon ? coupon.code : null, gst, total: grand, paise: Math.round(grand * 100) };
}
