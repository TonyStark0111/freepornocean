# FreepClone — multi-source video aggregator

A Next.js aggregator in the style of FreePorn.GG / FreshPorno. It hosts
**nothing**: catalogues and metadata are scraped live from the source
sites (with a short in-memory cache), thumbnails load from the sources'
own CDNs, and videos play through the sources' official embeds or —
for SOURCE 01 (FreshPorno) and SOURCE 04 (xHamster) — FreepClone's own
built-in players (see Playback). No database, no API keys.

## Sources

> **⚠️ Source display names — read this first (renamed 2026-12-09).**
> On the website itself, visitors only ever see the sources as
> **SOURCE 01, SOURCE 02, SOURCE 03 and SOURCE 04** — in the header
> nav, page titles, section headings, the badge on every video card,
> search tabs, and the watch-page source chip. The real site names
> below are **maintainer-only** information, kept in this README (and
> in the internal source keys and URLs in `src/lib/kvs.ts`) so the
> old ↔ new mapping is never confused:
>
> | Display name (what visitors see) | Old name (real site) | Internal key |
> | -------------------------------- | -------------------- | ------------ |
> | **SOURCE 01** | FreshPorno  | `fresh`    |
> | **SOURCE 02** | FreePorn.GG | `gg`       |
> | **SOURCE 03** | XVIDAPI     | `xvid`     |
> | **SOURCE 04** | xHamster    | `xhamster` |
>
> Only the display names changed. Internal keys, routes (`/gg`,
> `/fresh`, `/xvid`, `/xhamster`) and the real source URLs are
> unchanged — the scrapers depend on them.

| Key       | Display name | Real site   | URL |
| --------- | ------------ | ----------- | --- |
| `fresh`   | SOURCE 01    | FreshPorno  | https://freshporno.org |
| `gg`      | SOURCE 02    | FreePorn.GG | https://www.freeporn.gg — one source covers the same catalogue and video IDs on all three mirrors: https://www.freepornvideos.xxx and https://fullporn.to |
| `xvid`    | SOURCE 03    | XVIDAPI     | https://xvidapi.com — ~6.6M videos via its open data API; 64 categories, 14 languages |
| `xhamster`| SOURCE 04    | xHamster    | https://xhamster.com — listings, search and 387 categories scraped from its server-rendered pages |

## Playback

- **SOURCE 02 (FreePorn.GG)** — two players, switchable with pills on
  the watch page: *Player 1 · SOURCE 02* (default, the FreePornVideos
  mirror embed) and *Player 2 ·
  SOURCE 02*, both official KVS embeds of the same video.
- **SOURCE 01 (FreshPorno)** — two players, switchable with pills on
  the watch page: *Player 1 · Own Player* (default, rebuilt
  2026-12-10) and *Player 2 · SOURCE 01* (the official KVS embed).
  The embed carries a start ad and a pause ad that no setting can
  remove, and cleaning it breaks playback, so Player 1 plays the
  video file in FreepClone's own player instead — no ads, no logo —
  with quality pills (480p / 720p / 1080p where available, default
  480p so it starts fast on mobile data). The file is streamed
  through `/api/fresh-stream` (see below), so first play can take a
  few seconds to buffer.
- **SOURCE 03 (XVIDAPI)** — the upload18.net embed.
- **SOURCE 04 (xHamster)** — FreepClone's own player (hls.js): xHamster's embeds
  never actually play, so the watch page plays the direct HLS stream
  printed on the video page instead, with quality pills (144p–1080p,
  default 480p).

## Ad-blocking player system

Watch pages do not load the FreePornVideos embed directly. They load
it through `/api/player`, a server route that fetches the embed page
and cleans it before the browser sees it:

- KVS player config: "quality" slots that are really click-traps (a
  page URL flagged `*_redirect`, e.g. the fake 4K/720p entries) are
  removed and the real file slots re-sequenced; advertising config
  (`adv_*`, `*_vast`, popunder keys) is emptied; the logo's
  click-through link is blanked.
- Ad-network `<script>` tags and meta-refresh redirects are stripped.
- An injected guard script disables popups (`window.open`), refuses
  fetch/XHR/beacon requests to known ad networks, and removes ad
  scripts/iframes the player injects later.
- The watch-page iframe is also sandboxed (no popups, no top
  navigation) as an outer cage.
- Video files are never proxied — they stream directly from the
  source CDN. If a source ever blocks the server-side fetch, the
  route redirects to the original embed, so playback falls back to
  the uncleaned player instead of breaking.

Coverage is deliberately per-player, because the sources' file links
behave differently:

| Player | Ad blocking |
| ------ | ----------- |
| Player 1 · SOURCE 02 (FreePornVideos embed) | **Full** — proxied + cleaned (its file links work from any network) |
| Player 2 · SOURCE 02 (FreePorn.GG) | Popups only — its `get_file` links work only for the network that fetched the embed page, so proxying breaks playback ("video file not found"); it loads direct, still sandboxed |
| Player 1 · Own Player (SOURCE 01) | **Full** — own player, no ads at all (start/pause ads gone); file streamed via `/api/fresh-stream` |
| Player 2 · SOURCE 01 (FreshPorno embed) | Popups only — loads direct, still sandboxed; its start and pause ads remain |
| SOURCE 03 — XVIDAPI (upload18) | None — the player detects sandboxing and refuses to play, so it loads direct with no sandbox |
| SOURCE 04 (xHamster) | Not needed — own player, no ads |

### On/off switch

The whole system is controlled by one environment variable:

```
PLAYER_ADBLOCK_ON_OFF
```

- unset, `on`, `true`, `1` → **ON** (default)
- `off`, `false`, `0`, `no` → **OFF**: every embed loads directly
  with no proxy and no sandbox, exactly as before the feature existed

Set it in the hosting dashboard (Cloudflare Pages → Settings →
Environment variables, or Netlify → Site settings → Environment
variables) and redeploy for the change to take effect. Note the
switch only controls the embed cleaning/sandbox above — SOURCE 01's
Own Player is ad-free either way, so setting it `on` never removed
the FreshPorno embed's start/pause ads; Player 1 exists for that.

### SOURCE 01 own-player stream (`/api/fresh-stream`)

FreshPorno's bare `get_file` URLs answer 404 outside its official
player (referer/fetch-destination check), even to a server fetch
carrying the page's cookies. The video page's **Download links**
(`…/<id>_720p.mp4/?download=…`) do answer server fetches, so
`/api/fresh-stream?id=<video-id>&q=<height>` fetches the video page,
picks the requested quality's download link, and streams the file
back relaying `Range` both ways (seeking works; plain non-range
requests are converted to `bytes=0-` upstream, which the download
redirect requires). The last working page session is cached
in-isolate for 5 minutes. All SOURCE 01 viewing bandwidth passes
through this route.

## Features

- Home page with the latest videos from every source
- Per-source browse pages with Latest / Most Popular / Top Rated
  pills and pagination
- Channels & Networks chip rows on the SOURCE 02 (FreePorn.GG) and
  SOURCE 01 (FreshPorno) pages (GG: 20 channels, 14 networks; Fresh:
  373 channels, 2 networks), with their own listing pages
- Categories for every source; SOURCE 04 (xHamster) category pages add
  Trending / Latest / Most Popular / Top Rated sort pills
- SOURCE 03 (XVIDAPI) language browsing (14 languages)
- Search across all sources with per-source tabs; SOURCE 02 (FreePorn.GG) search
  automatically falls back to the freepornvideos.xxx mirror when the
  main site returns nothing
- Age gate and a DMCA page

## Routes

- `/` — latest from all sources
- `/gg`, `/fresh`, `/xvid`, `/xhamster`, `/pb` — browse one source
- `/watch/<source>/<slug>` — player + metadata + related videos
- `/search?q=...` — all sources, per-source tabs
- `/categories`, `/category/<source>/<slug>`
- `/channel/<source>/<slug>`, `/network/<source>/<slug>`
- `/language/xvid/<code>`
- `/api/player?u=<embed-url>` — the ad-blocking player proxy
- `/api/fresh-stream?id=<video-id>&q=<height>` — SOURCE 01 own-player
  stream proxy (480 / 720 / 1080)
- `/dmca` — removal requests

## Run

```bash
npm install
npm run build
npm start        # or: npm run dev
```

No environment variables or database are required. Optional:
`NEXT_PUBLIC_SITE_NAME`, `NEXT_PUBLIC_SITE_URL`,
`PLAYER_ADBLOCK_ON_OFF` (see above).

## Deploy

Live on **Cloudflare Pages**: https://freepclone.pages.dev
(build `npm run pages:build`, output `.vercel/output/static`,
`nodejs_compat` — see `CLOUDFLARE.md`). Pushing to `main` redeploys.

Netlify also works: build command `npm run build`, publish `.next`,
Node 20 — see `netlify.toml`.
