import type { SavedHome } from '../types';
import { BINS } from '../lib/bins';
import { futureCollections } from '../lib/storage';
import { dayParts, daysUntil, longDate, relativeDay, shortDateTime, toIso, today } from '../lib/dates';
import { BinGlyph } from './BinGlyph';
import { NotificationSettings } from './NotificationSettings';

/** Collections listed under the headline one. */
const UPCOMING_COUNT = 6;

export type RefreshState = 'idle' | 'busy' | 'done' | 'failed';

interface Props {
  home: SavedHome;
  refresh: RefreshState;
  onRefresh: () => void;
  onEdit: () => void;
}

function RefreshIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M14 8a6 6 0 1 1-1.8-4.3M14 1.5V6H9.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function refreshLabel(state: RefreshState, fetchedAt: string): string {
  if (state === 'busy') return 'Checking…';
  if (state === 'done') return 'Up to date';
  if (state === 'failed') return "Couldn't refresh";
  const fetchedDay = toIso(new Date(fetchedAt));
  return fetchedDay === toIso(today())
    ? 'Checked today'
    : `Checked ${shortDateTime(fetchedAt)}`;
}

export function ScheduleScreen({ home, refresh, onRefresh, onEdit }: Props) {
  const upcoming = futureCollections(home);
  const next = upcoming[0];
  const rest = upcoming.slice(1, 1 + UPCOMING_COUNT);

  return (
    <div className="screen">
      <div className="addr">
        <div className="addr__text">
          <b>{home.name}</b>
          {home.detail}
        </div>
        <button className="linkbtn" type="button" onClick={onEdit}>
          Edit
        </button>
      </div>

      {next ? (
        <>
          <section className="next" data-bin={next.bin} aria-labelledby="next-heading">
            <p className="next__label" id="next-heading">
              Next collection
            </p>
            <div className="next__row">
              <BinGlyph bin={next.bin} size={46} />
              <div className="next__body">
                <p className="next__bin">{BINS[next.bin].name}</p>
                <p className="next__what">{BINS[next.bin].what}</p>
              </div>
            </div>
            <div className="next__when">
              <span className="next__date">{longDate(next.date)}</span>
              <span
                className={`countdown${daysUntil(next.date) <= 1 ? ' countdown--soon' : ''}`}
              >
                {relativeDay(daysUntil(next.date))}
              </span>
            </div>
          </section>

          {rest.length > 0 && (
            <section aria-labelledby="upcoming-heading">
              <h2 className="listhead" id="upcoming-heading">
                Then after that
              </h2>
              <div className="rows">
                {rest.map((c) => {
                  const { dow, num, mon } = dayParts(c.date);
                  return (
                    <div className="row" key={`${c.date}-${c.bin}`}>
                      <div className="row__day">
                        <span>{dow}</span>
                        <span className="dnum">{num}</span>
                        <span>{mon}</span>
                      </div>
                      <BinGlyph bin={c.bin} size={20} />
                      <div>
                        <div className="row__name">{BINS[c.bin].name}</div>
                        <div className="row__what">{BINS[c.bin].what}</div>
                      </div>
                      <div className="row__in">{relativeDay(daysUntil(c.date))}</div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      ) : (
        <div className="notice">
          <b>No collections left in the saved calendar</b>
          The council publishes a new one each year. Tap refresh below to pull it.
        </div>
      )}

      {refresh === 'failed' && (
        <div className="notice">
          <b>Showing your saved calendar</b>
          Couldn&rsquo;t reach the council just now. These dates were saved on{' '}
          {shortDateTime(home.fetchedAt)}.
        </div>
      )}

      <div className="foot">
        <NotificationSettings collections={home.collections} />
        <div className="foot__row">
          <span>Bins out by 7am</span>
          <button
            className={`refresh${refresh === 'busy' ? ' is-busy' : ''}`}
            type="button"
            onClick={onRefresh}
            disabled={refresh === 'busy'}
          >
            <RefreshIcon />
            <span>{refreshLabel(refresh, home.fetchedAt)}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
