// Web Push helpers. The VAPID key pair is created once inside the database (table push_config, server-only) so the private key is never in code, chat or the website.
import webpush from 'npm:web-push@3.6.7';

export async function vapid(db: any): Promise<{ publicKey: string; privateKey: string }> {
  const { data } = await db.from('push_config').select('public_key, private_key').eq('id', 1).maybeSingle();
  if (data) return { publicKey: data.public_key, privateKey: data.private_key };
  const k = webpush.generateVAPIDKeys();
  const { error } = await db.from('push_config').insert({ id: 1, public_key: k.publicKey, private_key: k.privateKey });
  if (error) {   // another request created it first
    const { data: again } = await db.from('push_config').select('public_key, private_key').eq('id', 1).maybeSingle();
    if (again) return { publicKey: again.public_key, privateKey: again.private_key };
    throw new Error('Push is not available right now');
  }
  return { publicKey: k.publicKey, privateKey: k.privateKey };
}

export async function sendPush(db: any, sub: { endpoint: string; p256dh: string; auth: string }, payload: unknown): Promise<boolean> {
  const k = await vapid(db);
  webpush.setVapidDetails('https://takeaway.aricee.in', k.publicKey, k.privateKey);
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload), { TTL: 60 * 60 });
    return true;
  } catch (e: any) {
    if (e && (e.statusCode === 404 || e.statusCode === 410)) await db.from('push_subs').delete().eq('endpoint', sub.endpoint);   // customer turned it off
    return false;
  }
}
