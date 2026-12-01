// Shared helpers for the payment functions (CORS, signatures, Razorpay calls).
// Websites allowed to call these functions. The first one is the main site; the old GitHub address stays allowed so old links/QR codes keep working.
export const ALLOWED_ORIGINS = ['https://takeaway.aricee.in', 'https://ariceeop-coder.github.io'];
export const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': ALLOWED_ORIGINS[0],
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

// Wraps a handler so every response carries the caller's origin when it is on the allowed list.
export function withCors(h: (req: Request) => Promise<Response> | Response) {
  return async (req: Request): Promise<Response> => {
    const res = await h(req);
    const o = req.headers.get('origin') || '';
    const headers = new Headers(res.headers);
    headers.set('Access-Control-Allow-Origin', ALLOWED_ORIGINS.includes(o) ? o : ALLOWED_ORIGINS[0]);
    headers.append('Vary', 'Origin');
    return new Response(res.body, { status: res.status, headers });
  };
}

/* ---------- signatures ---------- */
const enc = new TextEncoder();
export async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
  return Array.from(sig).map((b) => b.toString(16).padStart(2, '0')).join('');
}
export function safeEqual(a: string, b: string): boolean {   // constant-time comparison
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/* ---------- Razorpay REST (secret key only ever lives in Supabase secrets) ---------- */
export async function razorpay(path: string, body: unknown): Promise<any> {
  const id = Deno.env.get('RAZORPAY_KEY_ID'), secret = Deno.env.get('RAZORPAY_KEY_SECRET');
  if (!id || !secret) throw new Error('Payments are not set up yet');
  const res = await fetch('https://api.razorpay.com/v1' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + btoa(id + ':' + secret) },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('Razorpay: ' + (data?.error?.description || res.status));
  return data;
}
