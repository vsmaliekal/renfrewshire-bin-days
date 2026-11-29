import { useEffect, useRef, useState } from 'react';
import type { Collection } from '../types';
import {
  disableBinReminders,
  enableBinReminders,
  pushIsConfigured,
  pushIsSupported,
  updateBinReminderSchedule,
} from '../lib/notifications';

type State = 'checking' | 'off' | 'on' | 'busy' | 'denied' | 'error' | 'unsupported' | 'unconfigured';

interface Props {
  collections: Collection[];
}

export function NotificationSettings({ collections }: Props) {
  const [state, setState] = useState<State>('checking');
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);
  const [message, setMessage] = useState('');
  const lastSync = useRef('');
  const scheduleKey = JSON.stringify(collections);
  const enabled = subscription !== null;
  const toggleDisabled = state === 'checking'
    || state === 'busy'
    || state === 'denied'
    || state === 'unsupported'
    || state === 'unconfigured';

  useEffect(() => {
    let cancelled = false;
    async function restore() {
      if (!pushIsSupported()) {
        setState('unsupported');
        return;
      }
      if (!pushIsConfigured()) {
        setState('unconfigured');
        return;
      }
      try {
        const registration = await navigator.serviceWorker.ready;
        const existing = await registration.pushManager.getSubscription();
        if (cancelled) return;
        if (!existing) {
          setState(Notification.permission === 'denied' ? 'denied' : 'off');
          return;
        }
        await updateBinReminderSchedule(existing, collections);
        if (cancelled) return;
        lastSync.current = scheduleKey;
        setSubscription(existing);
        setState('on');
      } catch {
        if (!cancelled) {
          setMessage('Could not connect to the reminder service. Try again when online.');
          setState('error');
        }
      }
    }
    void restore();
    return () => { cancelled = true; };
    // Restore once when this schedule screen mounts. Later schedule changes are
    // synchronized by the separate effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!subscription || state !== 'on' || lastSync.current === scheduleKey) return;
    let cancelled = false;
    void updateBinReminderSchedule(subscription, collections)
      .then(() => { if (!cancelled) lastSync.current = scheduleKey; })
      .catch(() => {
        if (!cancelled) {
          setMessage('Could not update the reminder schedule. Open the app again when online.');
          setState('error');
        }
      });
    return () => { cancelled = true; };
  }, [collections, scheduleKey, state, subscription]);

  async function enable() {
    setMessage('');
    setState('busy');
    try {
      const enabled = await enableBinReminders(collections);
      lastSync.current = scheduleKey;
      setSubscription(enabled);
      setState('on');
    } catch (error) {
      const reason = error instanceof Error ? error.message : '';
      if (reason === 'permission-denied') {
        setMessage('Allow notifications for this app in your iPhone or browser settings, then try again.');
        setState('denied');
      } else if (reason === 'permission-dismissed') {
        setMessage('No permission was granted. Tap enable to try again.');
        setState('off');
      } else {
        setMessage('Could not enable reminders. Check your connection and try again.');
        setState('error');
      }
    }
  }

  async function disable() {
    if (!subscription) return;
    setMessage('');
    setState('busy');
    try {
      await disableBinReminders(subscription);
      setSubscription(null);
      lastSync.current = '';
      setState('off');
    } catch {
      setMessage('Could not turn reminders off. Try again when online.');
      setState('error');
    }
  }

  return (
    <section className="reminders" aria-labelledby="reminders-heading">
      <div className="reminders__heading">
        <div className="reminders__copy">
          <h2 id="reminders-heading">Bin reminders</h2>
          <p>Get reminders at 8pm the day before and 9am on collection day.</p>
        </div>
        <button
          className={`reminders__toggle${enabled ? ' is-on' : ''}`}
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label={enabled ? 'Turn off bin reminders' : 'Turn on bin reminders'}
          disabled={toggleDisabled}
          onClick={() => { if (enabled) void disable(); else void enable(); }}
        >
          <span className="reminders__toggle-thumb" />
        </button>
      </div>

      {state === 'denied' && <p className="reminders__note">Notifications are blocked in device or browser settings.</p>}
      {state === 'unsupported' && <p className="reminders__note">Push reminders need a supported browser. On iPhone, open the app from its Home Screen icon.</p>}
      {state === 'unconfigured' && <p className="reminders__note">Push reminders are not configured for this deployment.</p>}
      {state === 'error' && <p className="reminders__note" role="status">{message}</p>}
      {state === 'denied' && message && <p className="reminders__note" role="status">{message}</p>}
      {state === 'off' && message && <p className="reminders__note" role="status">{message}</p>}
      {state === 'off' && <p className="reminders__privacy">Your push subscription and collection dates are stored in Europe to send reminders. Your address is not sent.</p>}
    </section>
  );
}
