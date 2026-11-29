# FreepClone — KVS videos aggregator

A Next.js aggregator in the style of FreePorn.GG / FreshPorno. It hosts
**nothing**: the catalogue and metadata are scraped live from the two
source sites' server-rendered pages, thumbnails load from the sources'
own CDNs, and every video plays through the source site's official
public embed (`/embed/<id>`, not domain-locked). Direct file links are
IP-signed and rotate, so they are never copied.

## Sources

| Key    | Site          | Base                     |
| ------ | ------------- | ------------------------ |
| `gg`   | FreePorn.GG   | https://www.freeporn.gg  |
| `fresh`| FreshPorno    | https://freshporno.org   |

(freepornvideos.xxx and fullporn.to are mirrors of the same FreePorn.GG
catalogue, so one source covers all three.)

## Routes

- `/` — latest videos from both sources
- `/gg`, `/fresh` — browse one source (Latest / Most Popular / Top Rated pills, paginated)
- `/watch/<source>/<slug>` — embed player + metadata + related videos
- `/search?q=...` — both sources, with per-source tabs
- `/categories` — category index for both sources
- `/category/<source>/<slug>` — category listing
- `/dmca` — removal requests

## Run

```bash
npm install
npm run build
npm start        # or: npm run dev
```

No environment variables or database are required. Optional:
`NEXT_PUBLIC_SITE_NAME`, `NEXT_PUBLIC_SITE_URL`.

## Deploy (Netlify)

Build command `npm run build`, publish `.next`, Node 20 — see
`netlify.toml`. Zero env vars needed.
