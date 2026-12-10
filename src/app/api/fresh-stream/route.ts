// Own-player stream proxy for SOURCE 01 (FreshPorno), rebuilt
// 2026-12-10 at the user's order so Source 01 plays ad-free (the
// official embed carries a start ad and a pause ad that no setting
// can remove, and cleaning the embed breaks playback).
//
// How it works: FreshPorno's get_file links are signed for the network
// that fetched the video page, so the browser can never use them
// directly. This route therefore does both steps itself: it fetches
// the video page (which lists the direct file per quality, and sets
// session cookies), picks the requested quality, then fetches that
// file with the same cookies/referer and streams it back, relaying
// Range both ways so seeking works.
//
// First live test (2026-12-10) got "Upstream 404" from the file host:
// Cloudflare subrequests do not guarantee one egress IP, so the page
// fetch and file fetch can leave from different addresses and the
// signature check fails. The route therefore retries the whole
// page+file cycle several times (each cycle re-rolls the egress
// pairing), and caches the last working link+cookies in-isolate so
// follow-up range requests try the known-good pairing first.

export const runtime = "edge";
export const dynamic = "force-dynamic";

const UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
const MAX_ATTEMPTS = 8;

interface Candidate {
  height: number;
  url: string;
}

interface Session {
  candidates: Candidate[];
  cookie: string;
  pageUrl: string;
}

const goodCache = new Map<string, { at: number; session: Session }>();
const CACHE_MS = 5 * 60_000;

function decodeUrl(u: string): string {
  return u.replace(/&amp;/g, "&").replace(/\\\//g, "/");
}

function parseCandidates(html: string, id: string): Candidate[] {
  const byHeight = new Map<number, string>();
  // The video page's player config lists this video's own files as
  // flashvars: video_url (480p), video_alt_url (720p),
  // video_alt_url2 (1080p), each "function/0/https://…/get_file/…".
  // Only filenames belonging to this video id count — the page also
  // carries get_file links for related videos' previews.
  // Prefer the page's Download links (…/<id>_720p.mp4/?download=…):
  // live-verified 2026-12-10 that these answer 206 video/mp4 to a
  // server fetch, while the bare flashvars get_file URLs answer 404
  // outside the official player (referer/fetch-destination check).
  const ownFile = new RegExp(`/${id}(?:_(\\d+)p)?\\.mp4/(?:\\?|$)`);
  const downloadRe =
    /https?:\/\/[^\s"'\\]+get_file\/[^\s"'\\]+?\.mp4\/\?download=[^\s"'\\]+/g;
  let m: RegExpExecArray | null;
  while ((m = downloadRe.exec(html)) !== null) {
    const url = decodeUrl(m[0]);
    const own = ownFile.exec(url);
    if (!own) continue;
    const height = Number(own[1] || 480);
    if (!byHeight.has(height)) byHeight.set(height, url);
  }
  if (!byHeight.size) {
    const urlRe = /https?:\/\/[^\s"'\\]+get_file\/[^\s"'\\]+?\.mp4\/?/g;
    while ((m = urlRe.exec(html)) !== null) {
      const url = decodeUrl(m[0]);
      const own = ownFile.exec(url);
      if (!own) continue;
      const height = Number(own[1] || 480);
      if (!byHeight.has(height)) byHeight.set(height, url);
    }
  }
  return Array.from(byHeight.entries())
    .map(([height, url]) => ({ height, url }))
    .sort((a, b) => a.height - b.height);
}

function cookieHeader(res: Response): string {
  const anyHeaders = res.headers as Headers & {
    getSetCookie?: () => string[];
  };
  const raw =
    typeof anyHeaders.getSetCookie === "function"
      ? anyHeaders.getSetCookie()
      : [res.headers.get("set-cookie") || ""];
  return raw
    .map((c) => c.split(";")[0].trim())
    .filter(Boolean)
    .join("; ");
}

async function fetchSession(id: string): Promise<Session | null> {
  const res = await fetch(`https://freshporno.org/videos/${id}/x/`, {
    headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml" },
    redirect: "follow",
  });
  if (!res.ok) return null;
  const html = await res.text();
  const candidates = parseCandidates(html, id);
  if (!candidates.length) return null;
  return { candidates, cookie: cookieHeader(res), pageUrl: res.url };
}

function pick(candidates: Candidate[], q: number): Candidate | null {
  if (!candidates.length) return null;
  return (
    candidates.find((c) => c.height === q) ||
    [...candidates].reverse().find((c) => c.height < q) ||
    candidates[0]
  );
}

async function streamFile(
  req: Request,
  session: Session,
  candidate: Candidate,
): Promise<Response> {
  const headers: Record<string, string> = {
    "User-Agent": UA,
    Referer: session.pageUrl,
    Accept: "video/mp4,video/*,*/*",
    "Accept-Encoding": "identity",
  };
  if (session.cookie) headers.Cookie = session.cookie;
  // Always range upstream: a plain GET through the download redirect
  // fails (live-verified 2026-12-10), ranged requests answer 206.
  headers.Range = req.headers.get("range") || "bytes=0-";
  return fetch(candidate.url, { headers, redirect: "follow" });
}

async function handle(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const id = url.searchParams.get("id") || "";
  const q = Number(url.searchParams.get("q") || 720);
  if (!/^\d+$/.test(id)) return new Response("Bad id", { status: 400 });

  let lastStatus = 0;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let session: Session | null = null;
    if (attempt === 1) {
      const hit = goodCache.get(id);
      if (hit && Date.now() - hit.at < CACHE_MS) session = hit.session;
    }
    if (!session) session = await fetchSession(id);
    if (!session) continue;
    const candidate = pick(session.candidates, q);
    if (!candidate) continue;
    const upstream = await streamFile(req, session, candidate);
    lastStatus = upstream.status;
    if (upstream.ok || upstream.status === 206) {
      goodCache.set(id, { at: Date.now(), session });
      const out = new Headers();
      out.set("Content-Type", upstream.headers.get("content-type") || "video/mp4");
      for (const h of ["content-length", "content-range", "accept-ranges"]) {
        const v = upstream.headers.get(h);
        if (v) out.set(h, v);
      }
      if (!out.has("accept-ranges")) out.set("Accept-Ranges", "bytes");
      out.set("Cache-Control", "no-store");
      out.set("X-Stream-Attempts", String(attempt));
      return new Response(req.method === "HEAD" ? null : upstream.body, {
        status: upstream.status,
        headers: out,
      });
    }
    // Signature rejected (egress mismatch): drop any cached session
    // and re-roll with a fresh page fetch.
    goodCache.delete(id);
    try {
      await upstream.body?.cancel();
    } catch {
      /* already closed */
    }
  }
  return new Response(`Upstream ${lastStatus || "unreachable"}`, { status: 502 });
}

export async function GET(req: Request): Promise<Response> {
  try {
    return await handle(req);
  } catch {
    return new Response("Stream unavailable", { status: 502 });
  }
}

export async function HEAD(req: Request): Promise<Response> {
  try {
    return await handle(req);
  } catch {
    return new Response("Stream unavailable", { status: 502 });
  }
}
