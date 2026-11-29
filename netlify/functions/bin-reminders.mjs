import { createHash } from 'node:crypto';
import { getStore } from '@netlify/blobs';

const STORE_NAME = 'bin-reminders';
const PREFIX = 'subscriptions/';
const VALID_BINS = new Set(['grey', 'blue', 'green', 'brown']);
const MAX_COLLECTIONS = 500;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function validSubscription(value) {
  if (!value || typeof value !== 'object') return false;
  const { endpoint, keys } = value;
  if (typeof endpoint !== 'string' || endpoint.length > 4096 || !keys) return false;
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return false;

  // A subscription endpoint is later contacted by the push sender. Limit it to
  // the push services used by mainstream iPhone and Android browsers.
  const host = url.hostname.toLowerCase();
  const allowed = host === 'fcm.googleapis.com'
    || host === 'web.push.apple.com'
    || host.endsWith('.push.apple.com')
    || host === 'push.services.mozilla.com'
    || host.endsWith('.push.services.mozilla.com')
    || host === 'notify.windows.com'
    || host.endsWith('.notify.windows.com');
  return allowed
    && typeof keys.p256dh === 'string' && keys.p256dh.length >= 32 && keys.p256dh.length <= 256
    && typeof keys.auth === 'string' && keys.auth.length >= 16 && keys.auth.length <= 256;
}

function validCollections(value) {
  return Array.isArray(value)
    && value.length <= MAX_COLLECTIONS
    && value.every((item) => {
      if (!item || typeof item !== 'object' || !VALID_BINS.has(item.bin)) return false;
      if (typeof item.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.date)) return false;
      const parsed = new Date(`${item.date}T00:00:00Z`);
      return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === item.date;
    });
}

function keyFor(endpoint) {
  return `${PREFIX}${createHash('sha256').update(endpoint).digest('hex')}`;
}

async function handleSubscription(request) {
  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > 64_000) return json({ error: 'Request too large' }, 413);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'Invalid request' }, 400);
  if (JSON.stringify(body).length > 64_000) return json({ error: 'Request too large' }, 413);

  const subscription = body?.subscription;
  if (!validSubscription(subscription)) return json({ error: 'Invalid push subscription' }, 400);
  const endpoint = subscription.endpoint;
  const store = getStore(STORE_NAME, { region: 'eu-central-1' });
  const key = keyFor(endpoint);

  if (request.method === 'DELETE') {
    await store.delete(key);
    return json({ ok: true });
  }

  if (!validCollections(body.collections)) return json({ error: 'Invalid collection schedule' }, 400);
  const previous = await store.get(key, { type: 'json' });
  const record = {
    subscription: {
      endpoint,
      keys: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth },
    },
    collections: body.collections,
    lastSentFor: previous?.lastSentFor ?? null,
    updatedAt: new Date().toISOString(),
  };
  await store.set(key, JSON.stringify(record));
  return json({ ok: true });
}

export default async (request) => {
  if (request.method !== 'POST' && request.method !== 'DELETE') {
    return json({ error: 'Method not allowed' }, 405);
  }

  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return json({ error: 'Invalid origin' }, 403);

  try {
    return await handleSubscription(request);
  } catch (error) {
    console.error('[bin-reminders] subscription request failed', error);
    return json({ error: 'Could not save reminder settings' }, 500);
  }
};
