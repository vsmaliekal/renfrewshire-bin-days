export type BinId = 'grey' | 'blue' | 'green' | 'brown';

export interface Address {
  uprn: string;
  /** Full label as the council presents it, e.g. "12, High Street, Paisley, PA1 1AB" */
  label: string;
}

export interface Collection {
  /** ISO date, YYYY-MM-DD, in local terms — these are all-day events. */
  date: string;
  bin: BinId;
}

export interface Schedule {
  /** Collection round, e.g. "STMon1". Null if the page didn't expose one. */
  roundCode: string | null;
  /** Council path to the .ics, which carries a build timestamp and changes. */
  icsPath: string;
  collections: Collection[];
}

export interface SavedHome {
  version: 1;
  uprn: string;
  /** Short display line, e.g. "12 High Street" */
  name: string;
  /** Remainder of the address, e.g. "Paisley, PA1 1AB" */
  detail: string;
  postcode: string;
  roundCode: string | null;
  icsPath: string;
  collections: Collection[];
  /** ISO timestamp of the last successful fetch from the council. */
  fetchedAt: string;
}
