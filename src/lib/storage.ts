import type { SavedHome } from '../types';
import { toIso, today } from './dates';

const KEY = 'renfrewshire-bin-days.home.v1';

/** Re-check the council if the saved calendar is older than this. */
const MAX_AGE_DAYS = 30;
/** ...or if it is running this low on collections still to come. */
const MIN_REMAINING = 4;

/**
 * localStorage can throw outright in private windows or with site data
 * blocked, so every access is guarded and a failure just means "no saved home".
 */
export function loadHome(): SavedHome | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedHome;
    if (parsed?.version !== 1 || !parsed.uprn || !Array.isArray(parsed.collections)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveHome(home: SavedHome): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(home));
  } catch {
    // Storage unavailable — the app still works for this session.
  }
}

export function clearHome(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to do.
  }
}

export function futureCollections(home: SavedHome) {
  const iso = toIso(today());
  return home.collections.filter((c) => c.date >= iso);
}

/** Drives the quiet background refresh, so the footer control is rarely needed. */
export function isStale(home: SavedHome): boolean {
  if (futureCollections(home).length < MIN_REMAINING) return true;
  const fetched = new Date(home.fetchedAt).getTime();
  if (Number.isNaN(fetched)) return true;
  return Date.now() - fetched > MAX_AGE_DAYS * 86_400_000;
}
