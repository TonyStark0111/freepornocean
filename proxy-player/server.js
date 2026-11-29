"use strict";
/*
 * FreepClone Player Proxy
 * -----------------------
 * A tiny zero-dependency Node server that plays KVS videos WITHOUT the
 * source site's embed branding:
 *
 *   1. It fetches the video's own watch page on the source site
 *      (server-side). That page contains the direct file URLs the site's
 *      own logo-free player uses.
 *   2. It streams the chosen file to the visitor, relaying Range headers
 *      both ways so seeking works. (The embed page's file links are kept
 *      as a fallback if a watch page ever stops exposing its files.)
 *
 * Run:  node server.js           (PORT and ALLOWED_ORIGIN via env)
 * API:  GET /qualities/:source/:id     -> {"qualities":[{"label":"480p","height":480},...]}
 *       GET /stream/:source/:id?q=720p     (Range supported, HEAD supported)
 * Sources: gg (FreePorn.GG catalogue, resolved via freepornvideos.xxx —
 *          same catalogue, same IDs), fresh (FreshPorno).
 */

const http = require("http");
const https = require("https");

const PORT = Number(process.env.PORT || 8080);
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const SOURCES = {
  gg: { origin: "https://www.freepornvideos.xxx" },
  fresh: { origin: "https://freshporno.org" },
};

// One keep-alive agent for all upstream traffic. If an HTTP(S)_PROXY env is
// configured, leave the agent unset so Node's built-in proxy handling is
// used instead.
const agent =
  process.env.HTTPS_PROXY || process.env.https_proxy
    ? undefined
    : new https.Agent({ keepAlive: true, maxSockets: 64 });

// --- Cookie jar (per host): the proxy behaves like a browser session ------

const jars = new Map(); // host -> Map(name -> value)

function jarCookiesFor(url) {
  const jar = jars.get(new URL(url).host);
  if (!jar || !jar.size) return {};
  return { Cookie: [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ") };
}

function storeCookies(url, setCookie) {
  if (!setCookie || !setCookie.length) return;
  const host = new URL(url).host;
  if (!jars.has(host)) jars.set(host, new Map());
  const jar = jars.get(host);
  for (const line of setCookie) {
    const pair = line.split(";")[0];
    const eq = pair.indexOf("=");
    if (eq > 0) jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
  }
}

// --- Upstream helpers ---------------------------------------------------------

function upstream(url, headers = {}, method = "GET") {
  return new Promise((resolve, reject) => {
    const req = https.request(
      url,
      {
        method,
        agent,
        headers: { "User-Agent": UA, ...jarCookiesFor(url), ...headers },
        timeout: 30_000,
      },
      (res) => {
        storeCookies(url, res.headers["set-cookie"]);
        resolve(res);
      },
    );
    req.on("timeout", () => req.destroy(new Error("upstream timeout")));
    req.on("error", reject);
    req.end();
  });
}

async function fetchText(url, headers = {}, depth = 0) {
  const res = await upstream(url, headers);
  if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && depth < 5) {
    res.resume();
    return fetchText(new URL(res.headers.location, url).href, headers, depth + 1);
  }
  if (res.statusCode !== 200) {
    res.resume();
    throw new Error(`upstream ${res.statusCode} for ${url}`);
  }
  const chunks = [];
  for await (const c of res) chunks.push(c);
  return Buffer.concat(chunks).toString("utf8");
}

// --- Resolving a video's files -------------------------------------------------

const resolveCache = new Map(); // `${source}:${id}` -> { at, entries }
const RESOLVE_TTL = 10 * 60_000;
const LOCATION_TTL = 5 * 60_000;

// Preferred path: the watch page's own file URLs. A video's files are named
// <id>.mp4 / <id>_<height>[mp].mp4; several signed variants can exist per
// quality (player, download, embed) — keep them all as candidates, player
// (non-download) variants first.
function parsePageEntries(html, source, id) {
  const byHeight = new Map();
  const re = /https:\/\/[^'"\s]+?\/get_file\/[^'"\s]+?\.mp4\/?(?:\?[^'"\s]*)?/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const url = m[0];
    const file = url.split("?")[0].replace(/\/$/, "").split("/").pop();
    if (!file.startsWith(`${id}.`) && !file.startsWith(`${id}_`)) continue;
    if (file.includes("_preview")) continue;
    const hm = file.match(/_(\d{3,4})[mp]\.mp4/);
    const height = hm ? Number(hm[1]) : 480;
    if (!byHeight.has(height)) byHeight.set(height, []);
    byHeight.get(height).push(url);
  }
  const entries = [];
  for (const [height, urls] of byHeight) {
    const candidates = [...new Set(urls)].sort(
      (a, b) => Number(a.includes("download=true")) - Number(b.includes("download=true")),
    );
    entries.push({
      label: height === 2160 ? "4k" : `${height}p`,
      height,
      kind: "file",
      candidates,
    });
  }
  return entries.sort((a, b) => a.height - b.height);
}

// Fallback: the embed page's player config (direct links + redirect slots).
function parseEmbedEntries(html) {
  const entries = [];
  const re = /(video_url|video_alt_url\d*):\s*'([^']+)'/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const key = m[1];
    let url = m[2];
    const text = (html.match(new RegExp(`${key}_text:\\s*'([^']+)'`)) || [])[1] || "";
    const redirect = (html.match(new RegExp(`${key}_redirect:\\s*'([^']+)'`)) || [])[1] === "1";
    if (url.startsWith("function/0/")) url = url.slice("function/0/".length);
    if (!/^https:\/\//.test(url)) continue;
    const label = text.toLowerCase().replace(/\s+/g, "");
    const height = label.includes("4k") ? 2160 : Number.parseInt(label, 10) || 0;
    if (!height || entries.some((e) => e.height === height)) continue;
    entries.push({
      label: label || `${height}p`,
      height,
      kind: url.includes("/get_file/") && !redirect ? "file" : "redirect",
      candidates: [url],
      resolved: null,
      resolvedAt: 0,
    });
  }
  return entries.sort((a, b) => a.height - b.height);
}

async function resolveEntries(source, id, bust = false) {
  const key = `${source}:${id}`;
  const hit = resolveCache.get(key);
  if (!bust && hit && Date.now() - hit.at < RESOLVE_TTL) return hit.entries;
  const { origin } = SOURCES[source];
  let entries = [];
  try {
    const page = await fetchText(`${origin}/videos/${id}/x/`, { Referer: `${origin}/` });
    entries = parsePageEntries(page, source, id);
  } catch {
    entries = [];
  }
  if (!entries.length) {
    const embed = await fetchText(`${origin}/embed/${id}`, { Referer: `${origin}/` });
    entries = parseEmbedEntries(embed);
  }
  if (!entries.length) throw new Error(`no file entries for ${key}`);
  resolveCache.set(key, { at: Date.now(), entries });
  return entries;
}

async function resolveLocation(source, entry) {
  const first = entry.candidates[0];
  if (entry.kind === "file") return first;
  if (entry.resolved && Date.now() - entry.resolvedAt < LOCATION_TTL) return entry.resolved;
  const res = await upstream(first, { Referer: `${SOURCES[source].origin}/` });
  let location = first;
  if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
    location = new URL(res.headers.location, first).href;
  }
  res.resume();
  entry.resolved = location;
  entry.resolvedAt = Date.now();
  return location;
}

function pickEntry(entries, q) {
  if (q) {
    const want = String(q).toLowerCase();
    const exact = entries.find((e) => e.label === want || String(e.height) === want.replace("p", ""));
    if (exact) return exact;
  }
  return (
    entries.find((e) => e.height === 720) ||
    [...entries].reverse().find((e) => e.height <= 1080) ||
    entries[entries.length - 1]
  );
}

// --- Streaming -------------------------------------------------------------------

// One candidate attempt: returns the upstream response if it looks like a
// video (200/206), otherwise null (after draining it).
async function tryCandidate(source, fileUrl, req) {
  const headers = { Referer: `${SOURCES[source].origin}/` };
  if (req.headers.range) headers.Range = req.headers.range;
  let url = fileUrl;
  let up = await upstream(url, headers, req.method === "HEAD" ? "HEAD" : "GET");
  // KVS get_file links often 302 to the storage host: follow, keeping Range.
  for (let hop = 0; hop < 5 && up.statusCode >= 300 && up.statusCode < 400 && up.headers.location; hop++) {
    url = new URL(up.headers.location, url).href;
    up.resume();
    up = await upstream(url, headers, req.method === "HEAD" ? "HEAD" : "GET");
  }
  const type = up.headers["content-type"] || "";
  if ((up.statusCode === 200 || up.statusCode === 206) && /video|octet-stream/.test(type)) return up;
  up.resume();
  return null;
}

async function streamVideo(req, res, source, id, q) {
  for (let round = 0; round < 2; round++) {
    const entries = await resolveEntries(source, id, round > 0);
    const entry = pickEntry(entries, q);
    const urls =
      entry.kind === "redirect" ? [await resolveLocation(source, entry)] : entry.candidates;
    for (const fileUrl of urls) {
      const up = await tryCandidate(source, fileUrl, req);
      if (!up) continue;
      const out = { "Accept-Ranges": "bytes", "Access-Control-Allow-Origin": ALLOWED_ORIGIN };
      for (const h of ["content-type", "content-length", "content-range"]) {
        if (up.headers[h]) out[h] = up.headers[h];
      }
      res.writeHead(up.statusCode, out);
      if (req.method === "HEAD") {
        up.resume();
        res.end();
        return;
      }
      req.on("close", () => up.destroy());
      up.on("error", () => res.destroy());
      up.pipe(res);
      return;
    }
    // All candidates denied: loop once more with a fresh resolve.
    if (entry.kind === "redirect") entry.resolved = null;
  }
  res.writeHead(502, { "Content-Type": "application/json", "Access-Control-Allow-Origin": ALLOWED_ORIGIN });
  res.end(JSON.stringify({ error: "all file candidates were denied upstream" }));
}

// --- HTTP server -------------------------------------------------------------------

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
        "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
        "Access-Control-Allow-Headers": "Range",
        "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges",
      });
      res.end();
      return;
    }
    if (url.pathname === "/" || url.pathname === "/health") {
      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end("FreepClone player proxy is running");
      return;
    }
    const parts = url.pathname.split("/").filter(Boolean);
    const [route, source, id] = parts;
    if (!SOURCES[source] || !/^\d+$/.test(id || "")) {
      res.writeHead(404, { "Content-Type": "application/json", "Access-Control-Allow-Origin": ALLOWED_ORIGIN });
      res.end(JSON.stringify({ error: "unknown source or id" }));
      return;
    }
    if (route === "qualities" && req.method === "GET") {
      const entries = await resolveEntries(source, id);
      res.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": ALLOWED_ORIGIN });
      res.end(JSON.stringify({ qualities: entries.map((e) => ({ label: e.label, height: e.height })) }));
      return;
    }
    if (route === "stream" && (req.method === "GET" || req.method === "HEAD")) {
      await streamVideo(req, res, source, id, url.searchParams.get("q"));
      return;
    }
    res.writeHead(404, { "Content-Type": "application/json", "Access-Control-Allow-Origin": ALLOWED_ORIGIN });
    res.end(JSON.stringify({ error: "not found" }));
  } catch (err) {
    if (!res.headersSent) {
      res.writeHead(502, { "Content-Type": "application/json", "Access-Control-Allow-Origin": ALLOWED_ORIGIN });
    }
    res.end(JSON.stringify({ error: String(err && err.message ? err.message : err) }));
  }
});

server.listen(PORT, () => {
  console.log(`FreepClone player proxy listening on :${PORT}`);
});
