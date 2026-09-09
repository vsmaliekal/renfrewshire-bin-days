import type { Collection } from '../types';
import { binFromSummary } from './bins';

/**
 * Undo RFC 5545 line folding: a CRLF followed by a space or tab is a
 * continuation of the previous line, not a new one.
 */
function unfold(text: string): string[] {
  return text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
}

/** DTSTART can be `DTSTART:20260913T060000Z` or `DTSTART;VALUE=DATE:20260913`. */
function readDate(value: string): string | null {
  const m = /(\d{4})(\d{2})(\d{2})/.exec(value);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/**
 * Parse the council's waste calendar into dated collections, sorted ascending.
 * Events whose summary names no known bin colour are skipped rather than
 * guessed at — a new bin type should show up as missing, not as the wrong one.
 */
export function parseIcs(text: string): Collection[] {
  const out: Collection[] = [];
  let date: string | null = null;
  let summary: string | null = null;
  let inEvent = false;

  for (const line of unfold(text)) {
    if (line.startsWith('BEGIN:VEVENT')) {
      inEvent = true;
      date = null;
      summary = null;
      continue;
    }
    if (line.startsWith('END:VEVENT')) {
      if (inEvent && date && summary) {
        const bin = binFromSummary(summary);
        if (bin) out.push({ date, bin });
      }
      inEvent = false;
      continue;
    }
    if (!inEvent) continue;

    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const name = line.slice(0, colon).split(';')[0]?.toUpperCase();
    const value = line.slice(colon + 1).trim();

    if (name === 'DTSTART') date = readDate(value);
    else if (name === 'SUMMARY') summary = value;
  }

  out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return dedupe(out);
}

function dedupe(items: Collection[]): Collection[] {
  const seen = new Set<string>();
  return items.filter((c) => {
    const key = `${c.date}|${c.bin}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
