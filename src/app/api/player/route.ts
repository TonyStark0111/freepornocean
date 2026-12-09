import { NextRequest, NextResponse } from "next/server";
import { adBlockEnabled } from "@/lib/adblock";

// ---------------------------------------------------------------------------
// Ad-blocking player proxy.
//
// Watch pages point their player iframe at this route instead of the
// source's embed URL. The route fetches the embed page server-side and
// cleans it before the browser sees it:
//
//  1. Player-config sanitising (KVS embeds): quality slots that are
//     really click-traps — a page URL flagged *_redirect, which opens
//     the source site when picked — are removed and the remaining real
//     file slots are re-sequenced; advertising config keys (adv_*,
//     *_vast, popunder, ads_*) are emptied; the logo's click-through
//     link is blanked (the logo itself stays).
//  2. Ad scripts and meta-refresh redirects are stripped from the HTML.
//  3. A guard script is injected first in <head>: window.open is
//     disabled (popunders), fetch/XHR/sendBeacon requests to known ad
//     networks are refused, and a DOM observer removes ad scripts and
//     iframes injected later by the player.
//  4. The watch page's iframe is also sandboxed (no popups, no top
//     navigation) as an outer cage.
//
// The video files themselves are never proxied — they stream directly
// from the source CDN. If the source refuses the server-side fetch
// (bot wall, error), the route answers with a redirect to the original
// embed URL, so playback falls back to exactly today's behaviour.
// ---------------------------------------------------------------------------

export const dynamic = "force-dynamic";
export const runtime = "edge";

const ALLOWED_HOSTS = new Set([
  "www.freeporn.gg",
  "freeporn.gg",
  "www.freepornvideos.xxx",
  "freepornvideos.xxx",
  "freshporno.org",
  "www.freshporno.org",
  "upload18.net",
  "www.upload18.net",
]);

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const AD_HOST_PATTERN =
  "lzrtrz|exoclick|exosrv|popcash|popads|propeller|trafficjunky|juicyads|clickadu|hilltopads|adcash|adsterra|monetag|onclickalgo|tsyndicate|adskeeper|mgid|galaksion|evadav|a-ads\\.com|coinzilla|realsrv|smartpop|adserve|go2cloud|syndication";
const AD_HOST_RE = new RegExp(AD_HOST_PATTERN, "i");

const GUARD_SCRIPT = `<script>(function(){var BAD=new RegExp("${AD_HOST_PATTERN}","i");window.open=function(){return null};if(navigator.sendBeacon){var sb=navigator.sendBeacon.bind(navigator);navigator.sendBeacon=function(u){return BAD.test(String(u))?true:sb.apply(null,arguments)}}if(window.fetch){var of=window.fetch;window.fetch=function(u){var s=String((u&&u.url)||u);if(BAD.test(s))return Promise.reject(new TypeError("blocked"));return of.apply(this,arguments)}}var oo=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u){if(BAD.test(String(u)))u="about:blank";return oo.apply(this,arguments)};new MutationObserver(function(ms){for(var i=0;i<ms.length;i++){var an=ms[i].addedNodes;for(var j=0;j<an.length;j++){var n=an[j];if(n.nodeType!==1)continue;if((n.tagName==="SCRIPT"||n.tagName==="IFRAME")&&BAD.test(n.src||""))n.remove()}}}).observe(document.documentElement,{childList:true,subtree:true});})();</script>`;

function stripAdMarkup(html: string): string {
  return html
    .replace(/<script[^>]+src=["'][^"']*["'][^>]*>\s*<\/script>/gi, (tag) => (AD_HOST_RE.test(tag) ? "" : tag))
    .replace(/<meta[^>]+http-equiv=["']?refresh["']?[^>]*>/gi, "");
}

const SLOT_KEYS = ["video_url", "video_alt_url", "video_alt_url2", "video_alt_url3", "video_alt_url4"];

function sanitizeFlashvars(html: string): string {
  const blockRe = /var flashvars = \{([\s\S]*?)\};/;
  const m = html.match(blockRe);
  if (!m) return html;
  const entryRe = /'?(\w+)'?\s*:\s*'((?:[^'\\]|\\.)*)'/g;
  const entries: [string, string][] = [];
  let e: RegExpExecArray | null;
  while ((e = entryRe.exec(m[1])) !== null) entries.push([e[1], e[2]]);
  if (!entries.length) return html;
  // Only rewrite when the block consists solely of quoted key/value
  // pairs — anything else (nested objects, unquoted values) is left
  // exactly as the source sent it.
  if (m[1].replace(entryRe, "").replace(/[,\s]/g, "")) return html;

  const get = (k: string) => entries.find(([key]) => key === k)?.[1];
  const isMedia = (u?: string) =>
    Boolean(u && (/get_file|get_stream/i.test(u) || /\.(mp4|m3u8|webm)(\?|#|$)/i.test(u)));

  const slots = SLOT_KEYS.map((k) => ({
    key: k,
    url: get(k),
    text: get(`${k}_text`),
    hd: get(`${k}_hd`),
    redirect: get(`${k}_redirect`) === "1",
  })).filter((s) => s.url !== undefined);
  const kept = slots.filter((s) => isMedia(s.url) && !s.redirect);

  let out = entries;
  let changed = false;

  if (kept.length >= 1 && kept.length < slots.length) {
    changed = true;
    const slotKeySet = new Set<string>();
    for (const k of SLOT_KEYS) {
      slotKeySet.add(k);
      slotKeySet.add(`${k}_text`);
      slotKeySet.add(`${k}_hd`);
      slotKeySet.add(`${k}_redirect`);
    }
    const insertAt = entries.findIndex(([k]) => slotKeySet.has(k));
    out = entries.filter(([k]) => !slotKeySet.has(k));
    const rebuilt: [string, string][] = [];
    kept.forEach((s, i) => {
      const name = i === 0 ? "video_url" : `video_alt_url${i === 1 ? "" : i}`;
      rebuilt.push([name, s.url as string]);
      if (s.text) rebuilt.push([`${name}_text`, s.text]);
      if (s.hd) rebuilt.push([`${name}_hd`, s.hd]);
    });
    out.splice(insertAt < 0 ? out.length : insertAt, 0, ...rebuilt);
    const oldDefaultKey = SLOT_KEYS[(Number(get("default_slot") || "1") || 1) - 1];
    const newIdx = kept.findIndex((s) => s.key === oldDefaultKey);
    const di = out.findIndex(([k]) => k === "default_slot");
    if (di >= 0) out[di] = ["default_slot", String(newIdx >= 0 ? newIdx + 1 : 1)];
  }

  out = out.map(([k, v]) => {
    if (/^(adv_|vast_|popunder|ads_)|_vast$/i.test(k)) {
      changed = true;
      return [k, ""] as [string, string];
    }
    if (k === "mlogo_link" && v) {
      changed = true;
      return [k, ""] as [string, string];
    }
    return [k, v] as [string, string];
  });

  if (!changed) return html;
  const body = out
    .map(([k, v]) => `${k}: '${v.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`)
    .join(", ");
  return html.replace(blockRe, `var flashvars = { ${body} };`);
}

export async function GET(req: NextRequest) {
  const u = req.nextUrl.searchParams.get("u") || "";
  let target: URL;
  try {
    target = new URL(u);
  } catch {
    return NextResponse.json({ error: "bad url" }, { status: 400 });
  }
  if (target.protocol !== "https:" || !ALLOWED_HOSTS.has(target.hostname)) {
    return NextResponse.json({ error: "host not allowed" }, { status: 403 });
  }
  // PLAYER_ADBLOCK_ON_OFF=off: pass straight through to the original embed.
  if (!adBlockEnabled()) {
    return NextResponse.redirect(target, 302);
  }

  let html: string;
  try {
    const res = await fetch(target, {
      headers: { "User-Agent": UA, Referer: `${target.origin}/`, Accept: "text/html" },
      redirect: "follow",
      next: { revalidate: 0 },
    });
    html = await res.text();
    if (!res.ok || html.length < 400 || !/<html|kt_player|flashvars|player/i.test(html)) {
      return NextResponse.redirect(target, 302);
    }
  } catch {
    return NextResponse.redirect(target, 302);
  }

  let out = stripAdMarkup(html);
  out = sanitizeFlashvars(out);
  const inject = `<base href="${target.origin}/">${GUARD_SCRIPT}`;
  if (/<head[^>]*>/i.test(out)) {
    out = out.replace(/<head[^>]*>/i, (h) => h + inject);
  } else {
    out = inject + out;
  }
  return new NextResponse(out, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, max-age=120",
      "X-Robots-Tag": "noindex",
    },
  });
}
