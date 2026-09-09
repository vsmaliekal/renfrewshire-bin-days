# Renfrewshire Bin Days

Bin collection days for a Renfrewshire address, on one screen. Enter your
postcode once; every visit after that opens straight on your schedule.

- No account, no sign-in, no database.
- Your address is the only thing stored, and it stays in your browser.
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
| NAS / Docker | `docker/nginx.conf` | `proxy_pass` |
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

## Deploying to a NAS

```bash
docker compose up -d --build     # http://<nas>:8080
```

One container: a Node stage builds the app, and the image that ships is nginx
plus static files. Nothing to back up — the only state lives in your browser.

## Deploying to a QNAP NAS (Container Station)

Container Station cannot run a Docker build, so the image is built by GitHub
Actions and published to the GitHub Container Registry on every push to `main`.
The NAS only ever pulls.

**Registry access.** The package inherits the repository's visibility, so it
is public and the NAS can pull it without credentials. If you ever make the
repo private, add a registry login on the NAS using a personal access token
with `read:packages`.

**Deploy.** In Container Station, choose *Applications* → *Create*, paste the
contents of [`docker-compose.nas.yml`](docker-compose.nas.yml), and create it.
The app is then on `http://<nas>:8180`.

That file keeps a `version: '3'` key which modern Docker Compose considers
obsolete and warns about. Container Station requires it and rejects the file
without one, so leave it in place.

Port 8180 is deliberate: QNAP's own QTS admin interface occupies 8080, so the
port used for local development would collide.

**Updating.** Push to `main`, wait for the workflow, then hit *Recreate* in
Container Station to pull the new image.

If you would rather not use a registry at all, build for the NAS architecture
and import the tarball through Container Station's *Images* → *Import*:

```bash
docker buildx build --platform linux/amd64 -t renfrewshire-bin-days:latest --load .
docker save renfrewshire-bin-days:latest | gzip > renfrewshire-bin-days.tar.gz
```

Use `linux/arm64` instead if your model is ARM-based; Container Station shows
the architecture under *System* information.

## Deploying publicly

Netlify and Vercel both work from a clean checkout with the config already in
this repo; point them at the repo and accept `npm run build` / `dist`.
Cloudflare Pages needs the proxy written as a small Pages Function instead of a
config line. **GitHub Pages cannot host this** — it is static-only and cannot
proxy, so the council calls would fail.

## Mobile

The app ships a manifest and a service worker, so it installs to the home
screen on iOS and Android and opens offline. For real App Store and Play Store
builds, [Capacitor](https://capacitorjs.com) wraps this same bundle — no second
codebase. Native shells are not subject to CORS, so a Capacitor build can call
the council directly and drop the proxy entirely.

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
