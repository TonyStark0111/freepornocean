# Deploying Freepclone on Cloudflare Pages

Freepclone deploys to Cloudflare Pages with @cloudflare/next-on-pages
(the same setup as the Xreels and XJAV projects). The config lives in
`wrangler.toml`, in Pages shape only: name `freepclone`,
`pages_build_output_dir` `.vercel/output/static`, compatibility
date `2024-11-01`, `nodejs_compat` flag. It must never contain
Worker keys (`main`, `workers_dev`) — Pages rejects those.

The Netlify deploy is unaffected: the plain build is just
`next build`, and `netlify.toml` is unchanged.

Measured bundle (`npm run pages:build`, 2026-12-10 after the
SOURCE 02 own player): `.vercel/output/static` is ~3.5 MiB total
(3,410,971 bytes), of which the `_worker.js` functions bundle is
~1.9 MiB (1,941,538 bytes) — comfortably under the Pages limits.
All 15 routes are edge functions.

## One-time setup (Cloudflare dashboard)

1. Workers & Pages → Create → Pages → Connect to Git → pick the
   Freepclone repo, production branch `main`.
2. Build command: `npm run pages:build` · Build output directory:
   `.vercel/output/static`.
3. Environment variable: `NODE_VERSION` = `20`. No other env vars
   are needed — the site has no database and no API keys.
4. Settings → Functions: set Compatibility flags to `nodejs_compat`
   and Compatibility date to `2024-11-01` for BOTH Production and
   Preview. (The same values are in wrangler.toml; setting them in
   the dashboard too keeps Pages from complaining.)

## Local commands

- `npm run pages:build` — build the Pages bundle into
  .vercel/output/static
- `npm run pages:dev` — serve that bundle locally in the Workers
  runtime (wrangler pages dev)
- `npm run build` — plain `next build` (Netlify / local Node)

## After deploying: check every source live

Some sources may block Cloudflare's shared egress IPs (xHamster
bot-blocked them on Xreels, and RedGIFs rate-limited them), so
after the first Pages deploy, check each source live on the
pages.dev address — home feed, GG, FreshPorno, XVIDAPI and
xHamster listings, a watch page per source, search and categories
— before treating the deploy as done.
A source that works on Netlify may return empty or blocked pages
from Cloudflare egress until checked.
