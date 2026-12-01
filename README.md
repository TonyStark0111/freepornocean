# FreepClone — multi-source video aggregator

A Next.js aggregator in the style of FreePorn.GG / FreshPorno. It hosts
**nothing**: catalogues and metadata are scraped live from the source
sites (with a short in-memory cache), thumbnails load from the sources'
own CDNs, and videos play through the sources' official embeds or —
for xHamster — a built-in player fed by its direct HLS streams. No
database, no API keys.

## Sources

| Key       | Site        | URL |
| --------- | ----------- | --- |
| `gg`      | FreePorn.GG | https://www.freeporn.gg — one source covers the same catalogue and video IDs on all three mirrors: https://www.freepornvideos.xxx and https://fullporn.to |
| `fresh`   | FreshPorno  | https://freshporno.org |
| `xvid`    | XVIDAPI     | https://xvidapi.com — ~6.6M videos via its open data API; 64 categories, 14 languages |
| `xhamster`| xHamster    | https://xhamster.com — listings, search and 387 categories scraped from its server-rendered pages |
| `kai`     | PornKai     | https://pornkai.com — a search-engine aggregator over other tubes (XVideos, TXXX, Pornhub, xHamster, PornL, Upornia); every listing is a single-page /videos?q= result set of 120 videos, and its categories are those q terms |

## Playback

- **FreePorn.GG** — two players, switchable with pills on the watch
  page: *Player 1 · FreePornVideos* (default) and *Player 2 ·
  FreePorn.GG*, both official KVS embeds of the same video.
- **FreshPorno** — official KVS embed.
- **XVIDAPI** — the upload18.net embed.
- **xHamster** — FreepClone's own player (hls.js): xHamster's embeds
  never actually play, so the watch page plays the direct HLS stream
  printed on the video page instead, with quality pills (144p–1080p,
  default 480p).
- **PornKai** — the origin tube's official embed, taken from the
  video's /view page (XVideos, TXXX, Pornhub, PornL, Upornia).
  xHamster-origin videos are the exception: their partner embed only
  clicks out to xHamster, so they play in FreepClone's own player
  instead, through the same direct-HLS pipeline as the xHamster
  source.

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
| Player 1 · FreePornVideos | **Full** — proxied + cleaned (its file links work from any network) |
| Player 2 · FreePorn.GG | Popups only — its `get_file` links work only for the network that fetched the embed page, so proxying breaks playback ("video file not found"); it loads direct, still sandboxed |
| FreshPorno | Popups only — same file-link binding as FreePorn.GG; loads direct, still sandboxed (its pre-roll remains) |
| PornKai | Popups only — origin embeds load direct, still sandboxed (xHamster-origin videos use the own player, no ads) |
| XVIDAPI (upload18) | None — the player detects sandboxing and refuses to play, so it loads direct with no sandbox |
| xHamster | Not needed — own player, no ads |

### On/off switch

The whole system is controlled by one environment variable:

```
PLAYER_ADBLOCK_ON_OFF
```

- unset, `on`, `true`, `1` → **ON** (default)
- `off`, `false`, `0`, `no` → **OFF**: every embed loads directly
  with no proxy and no sandbox, exactly as before the feature existed

Set it in the Netlify dashboard (Site settings → Environment
variables) and redeploy for the change to take effect.

## Features

- Home page with the latest videos from every source
- Per-source browse pages with Latest / Most Popular / Top Rated
  pills and pagination
- Channels & Networks chip rows on the FreePorn.GG and FreshPorno
  pages (GG: 20 channels, 14 networks; Fresh: 373 channels, 2
  networks), with their own listing pages
- Categories for every source; xHamster category pages add Trending /
  Latest / Most Popular / Top Rated sort pills
- XVIDAPI language browsing (14 languages)
- Search across all sources with per-source tabs; FreePorn.GG search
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

## Deploy (Netlify)

Build command `npm run build`, publish `.next`, Node 20 — see
`netlify.toml`.
