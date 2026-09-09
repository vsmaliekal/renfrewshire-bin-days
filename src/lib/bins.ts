import type { BinId } from '../types';

interface BinMeta {
  name: string;
  /** What the council says goes in it. */
  what: string;
}

export const BINS: Record<BinId, BinMeta> = {
  grey: { name: 'Grey bin', what: 'General waste' },
  blue: { name: 'Blue bin', what: 'Paper & cardboard' },
  green: { name: 'Green bin', what: 'Plastics, cans & glass' },
  brown: { name: 'Brown bin', what: 'Garden & food waste' },
};

const ORDER: BinId[] = ['grey', 'blue', 'green', 'brown'];

/** Pull a bin colour out of a calendar SUMMARY like "Grey bin collection". */
export function binFromSummary(summary: string): BinId | null {
  const s = summary.toLowerCase();
  for (const id of ORDER) {
    if (s.includes(id)) return id;
  }
  if (s.includes('gray')) return 'grey';
  return null;
}
