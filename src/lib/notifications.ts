import type { Collection } from '../types';

const ENDPOINT = '/.netlify/functions/bin-reminders';

export function pushIsSupported(): boolean {
  return typeof window !== 'undefined'
    && 'Notification' in window
    && 'serviceWorker' in navigator
    && 'PushManager' in window;
}

export function pushIsConfigured(): boolean {
  return Boolean(import.meta.env.VITE_VAPID_PUBLIC_KEY);
}

function applicationServerKey(value: string): ArrayBuffer {
  const padding = '='.repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return buffer;
}

async function saveSubscription(subscription: PushSubscription, collections: Collection[]) {
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ subscription: subscription.toJSON(), collections }),
  });
  if (!response.ok) throw new Error('Could not save reminder settings');
}

/** Call from a user gesture: iOS requires permission to be requested on tap. */
export async function enableBinReminders(collections: Collection[]): Promise<PushSubscription> {
  if (!pushIsSupported()) throw new Error('Push notifications are not supported by this browser');
  const publicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY;
  if (!publicKey) throw new Error('Push notifications are not configured for this site');

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error(permission === 'denied' ? 'permission-denied' : 'permission-dismissed');

  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  const subscription = existing ?? await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: applicationServerKey(publicKey),
  });
  await saveSubscription(subscription, collections);
  return subscription;
}

export async function updateBinReminderSchedule(subscription: PushSubscription, collections: Collection[]) {
  await saveSubscription(subscription, collections);
}

export async function disableBinReminders(subscription: PushSubscription) {
  const response = await fetch(ENDPOINT, {
    method: 'DELETE',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ subscription: subscription.toJSON() }),
  });
  if (!response.ok) throw new Error('Could not remove reminder settings');
  await subscription.unsubscribe();
}
