# Renfrewshire Bin Days

Bin collection days for a Renfrewshire address, on one screen. Enter your
postcode once; every visit after that opens straight on your schedule.

- No account, no sign-in, no database.
- Your address stays in your browser. If you opt into reminders, the push
  subscription and collection dates are stored by the Netlify backend.
- The calendar covers 14 months, so the app works offline once set up.

## Quick start

```bash
npm install
npm run dev          # http://localhost:5173
```

## Why there is a proxy

The council publishes no API and sends no CORS headers, so a browser cannot
call `renfrewshire.gov.uk` directly — every request would be blocked. The app
therefore talks to `/council/*` on its own origin, which is forwarded to the
council. Four files do that same job in four environments:

| Environment | File | Mechanism |
|---|---|---|
| Dev | `vite.config.ts` | Vite `server.proxy` |
| Docker | `docker/nginx.conf` | `proxy_pass` |
| Netlify | `netlify.toml` | `200` redirect |
| Vercel | `vercel.json` | `rewrites` |

There is no server-side state in any of them. They only relay.

## How the data is found

The council's own pages are three plain GETs underneath, with no session or
CSRF token. `src/lib/council.ts` walks them in order:

1. **Postcode → addresses.** `/…/find?postcode=PA1+1AB` returns a page whose
   `<option>` list is one entry per property, valued by UPRN.
2. **UPRN → collection round.** `/…/view/{uprn}` links a static `.ics`, e.g.
   `BinCalendar_STMon1_2027.ics`. `STMon1` is the round.
3. **Round → dates.** That `.ics` holds ~85 events over 14 months, festive
   changes included. `src/lib/ics.ts` parses it.

The `.ics` path contains a build timestamp that changes when the council
regenerates its calendars, so it is always read from the page rather than
constructed from the round code.

## Refreshing

Collection rounds change rarely, so refresh is a status line in the footer
rather than a button. It also runs on its own when the saved calendar is more
than 30 days old or is down to its last few collections. A failed refresh never
discards good saved data — the schedule stays up and the app says it is showing
saved dates.

## Deploying via docker

```bash
docker compose up -d --build     # http://localhost:8080
```

One container: a Node stage builds the app, and the image that ships is nginx
plus static files. Nothing to back up — the only state lives in your browser.

## Deploying publicly

Netlify and Vercel both work from a clean checkout with the config already in
this repo; point them at the repo and accept `npm run build` / `dist`.
Cloudflare Pages needs the proxy written as a small Pages Function instead of a
config line. **GitHub Pages cannot host this** — it is static-only and cannot
proxy, so the council calls would fail.

## Bin reminders

The schedule screen can send push notifications at **8pm UK time on the day
before a collection** and at **9am UK time on collection day**. The previous-day
reminder names the bin and says to put it out by 7 am; the collection-day
reminder names the bin and says to remember to put the bins out today. It works
with supported iPhone Home Screen web apps
(iOS/iPadOS 16.4 or later) and current Android browsers that support web push.
On iPhone, open the site in Safari, add it to the Home Screen, launch that
installed app, then enable reminders from the schedule screen.

Reminders use Netlify Functions, a Netlify Scheduled Function, and Netlify
Blobs. The scheduled function checks hourly in UTC and sends only when the UK
local time is 8pm or 9am, so both reminders follow British Summer Time. The server
stores the push subscription and collection dates needed to send reminders in
Netlify Blobs' European region; it does not receive the saved address or UPRN.
Turning reminders off removes that subscription record.

To enable push on the Netlify deployment:

1. Generate one VAPID key pair with `npx web-push generate-vapid-keys --json`.
   Keep the private key secret and reuse this pair for future deploys.
2. In the Netlify site's production environment variables, set
   `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT`. Set the subject
   to a valid contact URI, such as your real `mailto:` address or your site's
   HTTPS URL.
3. Also set `VITE_VAPID_PUBLIC_KEY` to the same public key. This value is
   included in the client bundle and is not secret.
4. Trigger a production deploy so the client bundle receives the public key.

Push is implemented for Netlify. The Docker and Vercel configurations currently
do not include the reminder API or scheduled sender. Netlify's Free plan
includes scheduled functions, functions, and Blobs, but the current credit
based Free plan has a shared monthly usage cap. It will not charge beyond that
cap; Netlify may pause the site's projects until the next billing cycle if the
account reaches it. The reminder workload itself is small, but site-wide usage
also counts.


## Layout

```
src/lib/council.ts   fetch + parse the council's pages
src/lib/ics.ts       iCalendar parser
src/lib/storage.ts   localStorage + staleness policy
src/lib/dates.ts     formatting ("in 4 days", "Sunday 13 September")
src/lib/bins.ts      bin colours and what goes in them
src/components/      three screens and the bin glyph
scripts/make-icons.py  regenerates public/icon-*.png
```

## Notes

- Bin colours are fixed by the council (grey general waste, blue paper and
  card, green plastics/cans/glass, brown garden and food), so they carry
  meaning in the UI and are never used as a decorative accent.
- The council's `robots.txt` places no restriction on the pages this reads.
  Requests are made one at a time, only when you set an address or refresh.

## Licence and attribution

Source code is MIT licensed — see [LICENSE](LICENSE).

Collection data comes from Renfrewshire Council and remains theirs. This is an
unofficial, independent app with no affiliation to or endorsement by
Renfrewshire Council. If this app and the council's own page ever disagree,
the council is right.
