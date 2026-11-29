import { getStore } from '@netlify/blobs';
import webpush from 'web-push';

const TIME_ZONE = 'Europe/London';
const STORE_NAME = 'bin-reminders';
const PREFIX = 'subscriptions/';
const BIN_NAMES = {
  grey: 'Grey bin',
  blue: 'Blue bin',
  green: 'Green bin',
  brown: 'Brown bin',
};

function dateParts(date) {
  return Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date).filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]),
  );
}

function dateAfter(isoDate, days) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function reminderFor(collections, targetDate, isCollectionDay) {
  const bins = [...new Set(collections
    .filter((collection) => collection.date === targetDate)
    .map((collection) => BIN_NAMES[collection.bin])
    .filter(Boolean))];
  if (!bins.length) return null;
  const binColours = bins.map((bin) => bin.replace(/ bin$/, ''));
  const list = binColours.length === 1
    ? binColours[0]
    : `${binColours.slice(0, -1).join(', ')} and ${binColours.at(-1)}`;
  return {
    title: `${list} Bin collection${bins.length === 1 ? '' : 's'} ${isCollectionDay ? 'today' : 'tomorrow'}`,
    body: isCollectionDay ? 'Remember to put the bins out today.' : 'Put the bins out by 7 am.',
    date: targetDate,
    kind: isCollectionDay ? 'collection-day' : 'previous-day',
    url: '/',
  };
}

export default async () => {
  const now = dateParts(new Date());
  const isCollectionDay = now.hour === '09';
  if (!isCollectionDay && now.hour !== '20') {
    return new Response('Outside the UK reminder hours', { status: 200 });
  }

  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) {
    console.error('[bin-reminders] VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT must be configured');
    return new Response('Push is not configured', { status: 500 });
  }
  webpush.setVapidDetails(subject, publicKey, privateKey);

  const todayInUk = `${now.year}-${now.month}-${now.day}`;
  const targetDate = isCollectionDay ? todayInUk : dateAfter(todayInUk, 1);
  const sentField = isCollectionDay ? 'lastSentCollectionDayFor' : 'lastSentPreviousDayFor';
  const store = getStore(STORE_NAME, { region: 'eu-central-1' });
  const { blobs } = await store.list({ prefix: PREFIX });
  let sent = 0;
  let removed = 0;

  // Bound concurrency so a collection day with many subscribers fits inside
  // Netlify's scheduled-function execution window.
  for (let offset = 0; offset < blobs.length; offset += 20) {
    const batch = blobs.slice(offset, offset + 20);
    await Promise.all(batch.map(async (blob) => {
      try {
        const record = await store.get(blob.key, { type: 'json' });
        const alreadySent = record?.[sentField] === targetDate
          || (!isCollectionDay && record?.lastSentFor === targetDate);
        if (!record?.subscription || !Array.isArray(record.collections) || alreadySent) return;
        const notification = reminderFor(record.collections, targetDate, isCollectionDay);
        if (!notification) return;

        await webpush.sendNotification(record.subscription, JSON.stringify(notification), {
          TTL: 12 * 60 * 60,
          urgency: 'normal',
        });
        const sentRecord = { ...record, [sentField]: targetDate };
        if (!isCollectionDay) sentRecord.lastSentFor = targetDate;
        await store.set(blob.key, JSON.stringify(sentRecord));
        sent += 1;
      } catch (error) {
        const statusCode = error?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await store.delete(blob.key);
          removed += 1;
        } else {
          console.error(`[bin-reminders] push failed for ${blob.key}`, error);
        }
      }
    }));
  }

  console.log(`[bin-reminders] ${targetDate} (${isCollectionDay ? 'collection day' : 'previous day'}): sent ${sent}, removed ${removed} expired subscriptions`);
  return new Response('Reminder run complete', { status: 200 });
};
