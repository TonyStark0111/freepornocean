# FreepClone Player Proxy

A tiny zero-dependency Node server that powers FreepClone's **Logo-Free
Player**. The source sites stamp their logo over videos only inside their
embeds; their own pages play the same files cleanly. This proxy fetches a
video's own watch page on the source site, reads the direct file URLs from
it, and streams the file to the visitor — relaying `Range` headers both
ways, so seeking works and no logo ever appears.

Every logo-free view streams **through this server**, so its bandwidth is
the running cost. It cannot run on Netlify (functions are short-lived and
not built for streaming whole movies) — it needs a small always-on VPS.

## Run it

Requires Node.js 18+. No `npm install` needed (zero dependencies).

```sh
node server.js            # listens on PORT (default 8080)
```

Environment variables:

| Variable         | Default | Purpose                                             |
| ---------------- | ------- | --------------------------------------------------- |
| `PORT`           | `8080`  | Port to listen on                                   |
| `ALLOWED_ORIGIN` | `*`     | CORS origin — set to your FreepClone site address   |

Quick check once running:

```sh
curl https://player.example.com/qualities/gg/93823395
# {"qualities":[{"label":"480p","height":480},{"label":"720p","height":720},{"label":"4k","height":2160}]}
```

## Keep it running (systemd)

```ini
# /etc/systemd/system/freepclone-player.service
[Unit]
Description=FreepClone player proxy
After=network.target

[Service]
WorkingDirectory=/opt/freepclone/proxy-player
ExecStart=/usr/bin/node server.js
Environment=PORT=8080
Environment=ALLOWED_ORIGIN=https://YOUR-SITE.netlify.app
Restart=always
User=nobody

[Install]
WantedBy=multi-user.target
```

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now freepclone-player
```

## Put HTTPS in front (required)

FreepClone is served over HTTPS, and browsers refuse to load an
`http://` video into an `https://` page — so the proxy needs its own
HTTPS address. The easiest way is Caddy (automatic certificates) on a
subdomain such as `player.example.com`:

```
# /etc/caddy/Caddyfile
player.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

```sh
sudo systemctl restart caddy
```

## Connect FreepClone to it

In the Netlify dashboard for the FreepClone site, add one environment
variable and redeploy:

```
NEXT_PUBLIC_PROXY_BASE=https://player.example.com
```

The watch pages then show a **Logo-Free Player** option (selected by
default) next to Player 1 / Player 2, with quality pills (480p / 720p /
4K) under the video. If the variable is removed — or the proxy is down —
the embed players keep working as before.

## API

| Route                        | What it does                                   |
| ---------------------------- | ---------------------------------------------- |
| `GET /`                      | Health check ("FreepClone player proxy…")      |
| `GET /qualities/:src/:id`    | Quality list for a video (`gg` or `fresh`)     |
| `GET /stream/:src/:id?q=720p` | Streams the file; `Range`/seek supported      |
