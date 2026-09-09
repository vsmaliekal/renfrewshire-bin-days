import type { Address, Schedule } from '../types';
import { parseIcs } from './ics';

/**
 * Everything is requested from our own origin under /council/*, which is
 * proxied to www.renfrewshire.gov.uk. See vite.config.ts (dev),
 * docker/nginx.conf (NAS), netlify.toml and vercel.json (hosted).
 */
const BASE = '/council';
const SECTION = '/bins-and-recycling/bin-collection/bin-collection-calendar/check-your-bin-collection-day';

export class CouncilUnavailableError extends Error {
  constructor() {
    super("Couldn't reach the council website.");
    this.name = 'CouncilUnavailableError';
  }
}

export class NoAddressesError extends Error {
  constructor(public postcode: string) {
    super(`No addresses found for ${postcode}.`);
    this.name = 'NoAddressesError';
  }
}

export class NoCalendarError extends Error {
  constructor() {
    super('The council does not publish a collection calendar for this address.');
    this.name = 'NoCalendarError';
  }
}

/** "pa11ab" / "pa1 1ab" -> "PA1 1AB". Leaves anything unrecognisable alone. */
export function normalisePostcode(input: string): string {
  const bare = input.toUpperCase().replace(/\s+/g, '');
  if (bare.length < 5 || bare.length > 7) return input.trim().toUpperCase();
  return `${bare.slice(0, bare.length - 3)} ${bare.slice(-3)}`;
}

export function looksLikePostcode(input: string): boolean {
  return /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i.test(input.trim());
}

/** Thrown internally when the council redirects rather than answering. */
class RedirectedError extends Error {
  constructor() {
    super('The council redirected the request.');
    this.name = 'RedirectedError';
  }
}

async function getText(url: string, redirect: RequestRedirect = 'follow'): Promise<string> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Accept: 'text/html,text/calendar,*/*' },
      redirect,
    });
  } catch (err) {
    // Network-level failure: offline, DNS, or a redirect the browser refused to
    // follow across origins. The user sees one message either way, but the
    // console needs to distinguish this from a proxy that answered badly.
    console.warn('[council] request failed before a response arrived', url, err);
    throw new CouncilUnavailableError();
  }
  // With redirect: 'manual' a 3xx arrives as an opaque response that cannot be
  // read. That is the point — we only need to know that a redirect happened.
  if (res.type === 'opaqueredirect') throw new RedirectedError();

  if (!res.ok) {
    // Reached something, but not the council: usually the proxy is misconfigured
    // or the host is gating the request (a 401 login page, say).
    console.warn(
      `[council] proxy answered ${res.status} ${res.statusText} for ${url}` +
        (res.redirected ? ` (redirected to ${res.url})` : ''),
    );
    throw new CouncilUnavailableError();
  }
  return res.text();
}

function parseHtml(html: string): Document {
  // A DOMParser document never runs scripts, but browsers still act on
  // <link rel="preload">, and the council's relative asset paths would resolve
  // against our origin and fire pointless requests. Nothing we read lives in a
  // <link>, so drop them before parsing.
  const inert = html.replace(/<link\b[^>]*>/gi, '');
  return new DOMParser().parseFromString(inert, 'text/html');
}

/**
 * Step 1 — postcode to addresses. The council renders the results as a plain
 * <select>, one <option> per property, valued by UPRN.
 */
export async function findAddresses(postcode: string): Promise<Address[]> {
  const pc = normalisePostcode(postcode);

  // An unrecognised postcode makes the council redirect back to its own search
  // page. Proxies disagree about that Location header — nginx can be told to
  // keep it relative, but Netlify and Vercel pass the council's absolute URL
  // through, and the browser then refuses to follow it cross-origin. Declining
  // to follow it at all makes every host behave the same: a redirect here only
  // ever means the postcode matched nothing.
  let html: string;
  try {
    html = await getText(
      `${BASE}${SECTION}/find?postcode=${encodeURIComponent(pc)}`,
      'manual',
    );
  } catch (err) {
    if (err instanceof RedirectedError) throw new NoAddressesError(pc);
    throw err;
  }

  const doc = parseHtml(html);

  const addresses: Address[] = [];
  for (const option of Array.from(doc.querySelectorAll('option'))) {
    const uprn = option.getAttribute('value')?.trim();
    const label = option.textContent?.replace(/\s+/g, ' ').trim();
    // The placeholder option carries an empty value; real ones are numeric UPRNs.
    if (!uprn || !/^\d+$/.test(uprn) || !label) continue;
    addresses.push({ uprn, label });
  }

  if (addresses.length === 0) throw new NoAddressesError(pc);
  return addresses;
}

/**
 * Step 2 and 3 — UPRN to a round code and 12+ months of dates. The view page
 * links a static .ics whose path carries a build timestamp, so it is read from
 * the page every time rather than assembled from the round code.
 */
export async function fetchSchedule(uprn: string): Promise<Schedule> {
  const html = await getText(`${BASE}${SECTION}/view/${encodeURIComponent(uprn)}`);
  const doc = parseHtml(html);

  const link = Array.from(doc.querySelectorAll('a[href]'))
    .map((a) => a.getAttribute('href') ?? '')
    .find((href) => href.toLowerCase().endsWith('.ics'));

  // Commercial premises and shared-bin properties reach a real page that simply
  // has no calendar on it. That is a state to show, not a failure to retry.
  if (!link) throw new NoCalendarError();

  const icsPath = link.startsWith('http') ? new URL(link).pathname : link;
  const ics = await getText(`${BASE}${icsPath}`);
  const collections = parseIcs(ics);

  if (collections.length === 0) throw new NoCalendarError();

  return {
    roundCode: /BinCalendar_([A-Za-z0-9]+)_/.exec(icsPath)?.[1] ?? null,
    icsPath,
    collections,
  };
}

/**
 * Split a council address label into a bold first line and a quieter second.
 * "12, High Street, Paisley, PA1 1AB" -> "12 High Street" + "Paisley, PA1 1AB"
 */
export function splitLabel(label: string): { name: string; detail: string } {
  const parts = label.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length <= 1) return { name: label, detail: '' };
  if (parts.length === 2) return { name: parts[0] ?? label, detail: parts[1] ?? '' };

  const head = parts.slice(0, -2);
  const detail = parts.slice(-2).join(', ');
  // A leading bare house number reads better joined by a space than a comma.
  const name = head.length > 1 && /^\d+[A-Za-z]?$/.test(head[0] ?? '')
    ? `${head[0]} ${head.slice(1).join(', ')}`
    : head.join(', ');

  return { name, detail };
}
