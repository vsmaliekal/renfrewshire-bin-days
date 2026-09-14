import { useCallback, useEffect, useRef, useState } from 'react';
import type { Address, SavedHome } from './types';
import {
  CouncilUnavailableError,
  NoAddressesError,
  NoCalendarError,
  fetchSchedule,
  findAddresses,
  normalisePostcode,
  splitLabel,
} from './lib/council';
import { clearHome, isStale, loadHome, saveHome } from './lib/storage';
import { PostcodeScreen } from './components/PostcodeScreen';
import { AddressScreen } from './components/AddressScreen';
import { ScheduleScreen, type RefreshState } from './components/ScheduleScreen';

type View =
  | { name: 'loading' }
  | { name: 'postcode' }
  | { name: 'address'; postcode: string; addresses: Address[] }
  | { name: 'nocalendar'; address: Address }
  | { name: 'schedule' };

export function App() {
  const [view, setView] = useState<View>({ name: 'loading' });
  const [home, setHome] = useState<SavedHome | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState<RefreshState>('idle');
  const refreshTimer = useRef<number | undefined>(undefined);

  const runRefresh = useCallback(async (target: SavedHome, quiet: boolean) => {
    if (!quiet) setRefresh('busy');
    try {
      const schedule = await fetchSchedule(target.uprn);
      const updated: SavedHome = {
        ...target,
        roundCode: schedule.roundCode,
        icsPath: schedule.icsPath,
        collections: schedule.collections,
        fetchedAt: new Date().toISOString(),
      };
      saveHome(updated);
      setHome(updated);
      if (!quiet) {
        setRefresh('done');
        window.clearTimeout(refreshTimer.current);
        refreshTimer.current = window.setTimeout(() => setRefresh('idle'), 2500);
      }
    } catch {
      // A failed refresh never discards good saved data — the schedule stays up.
      if (!quiet) setRefresh('failed');
    }
  }, []);

  // Restore the saved home on open, then quietly top up the calendar if it has
  // aged out or is running low. The footer control is the manual override.
  useEffect(() => {
    const saved = loadHome();
    if (saved) {
      setHome(saved);
      setView({ name: 'schedule' });
      if (isStale(saved)) void runRefresh(saved, true);
    } else {
      setView({ name: 'postcode' });
    }
    return () => window.clearTimeout(refreshTimer.current);
  }, [runRefresh]);

  async function onPostcode(input: string) {
    const postcode = normalisePostcode(input);
    setBusy(true);
    setError(null);
    try {
      const addresses = await findAddresses(postcode);
      setView({ name: 'address', postcode, addresses });
    } catch (err) {
      if (err instanceof NoAddressesError) setError(`No addresses found for ${postcode}`);
      else if (err instanceof CouncilUnavailableError) setError("Couldn't reach the council website");
      else setError('Something went wrong looking that up');
    } finally {
      setBusy(false);
    }
  }

  async function onPickAddress(address: Address) {
    setBusy(true);
    try {
      const schedule = await fetchSchedule(address.uprn);
      const { name, detail } = splitLabel(address.label);
      const saved: SavedHome = {
        version: 1,
        uprn: address.uprn,
        name,
        detail,
        postcode: view.name === 'address' ? view.postcode : '',
        roundCode: schedule.roundCode,
        icsPath: schedule.icsPath,
        collections: schedule.collections,
        fetchedAt: new Date().toISOString(),
      };
      saveHome(saved);
      setHome(saved);
      setRefresh('idle');
      setView({ name: 'schedule' });
    } catch (err) {
      if (err instanceof NoCalendarError) setView({ name: 'nocalendar', address });
      else setError("Couldn't load that calendar. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  function onEdit() {
    clearHome();
    setHome(null);
    setError(null);
    setView({ name: 'postcode' });
  }

  const postcodeLabel = home?.postcode ?? (view.name === 'address' ? view.postcode : '');

  return (
    <div className="app">
      <header className="appbar">
        <h1>Renfrewshire Bin Days</h1>
        {postcodeLabel && <span className="appbar__pc">{postcodeLabel}</span>}
      </header>

      {view.name === 'loading' && <div className="center">Loading</div>}

      {view.name === 'postcode' && (
        <PostcodeScreen busy={busy} error={error} onSubmit={onPostcode} />
      )}

      {view.name === 'address' && (
        <AddressScreen
          postcode={view.postcode}
          addresses={view.addresses}
          busy={busy}
          onPick={onPickAddress}
          onBack={() => {
            setError(null);
            setView({ name: 'postcode' });
          }}
        />
      )}

      {view.name === 'nocalendar' && (
        <div className="screen">
          <div className="addr">
            <div className="addr__text">
              <b>{splitLabel(view.address.label).name}</b>
              {splitLabel(view.address.label).detail}
            </div>
          </div>
          <div className="notice">
            <b>No collection calendar for this address</b>
            The council doesn&rsquo;t publish a schedule for this property &mdash; usually
            commercial premises or a block with shared bins. Try a different address, or contact
            the council.
          </div>
          <button className="btn" type="button" onClick={() => setView({ name: 'postcode' })}>
            Choose another address
          </button>
        </div>
      )}

      {view.name === 'schedule' && home && (
        <ScheduleScreen
          home={home}
          refresh={refresh}
          onRefresh={() => void runRefresh(home, false)}
          onEdit={onEdit}
        />
      )}

      <footer className="credit">
        <p>
          Developed by{' '}
          <a
            className="credit__name"
            href="https://github.com/vsmaliekal/renfrewshire-bin-days"
            target="_blank"
            rel="noopener noreferrer"
          >
            Varghese Maliekal
          </a>
        </p>
        <p>Not affiliated with Renfrewshire Council</p>
      </footer>
    </div>
  );
}
