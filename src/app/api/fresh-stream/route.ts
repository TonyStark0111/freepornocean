// Own-player stream proxy for SOURCE 01 (FreshPorno), rebuilt
// 2026-12-10 at the user's order so Source 01 plays ad-free (the
// official embed carries a start ad and a pause ad that no setting
// can remove, and cleaning the embed breaks playback).
//
// How it works: FreshPorno's get_file links are signed for the network
// that fetched the video page, so the browser can never use them
// directly. This route therefore does both steps in one request: it
// fetches the video page (which lists the direct file per quality),
// picks the requested quality, then fetches that file itself and
// streams it back, relaying Range both ways so seeking works. The
// page fetch and the file fetch leave from the same server network,
// which is what the signature checks.
//
// Candidates are cached in-isolate for 30s to avoid refetching the
// page on every range request; if a cached link is rejected
// (403/410), the page is refetched once and the file retried.

export const runtime = "edge";
export const dynamic = "force-dynamic";

const UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";

interface Candidate {
  height: number;
  url: string;
}

const cache = new Map<string, { at: number; candidates: Candidate[] }>();
const CACHE_MS = 30_000;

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
  const ownFile = new RegExp(`/${id}(?:_(\\d+)p)?\\.mp4/?$`);
  const urlRe = /https?:\/\/[^\s"'\\]+get_file\/[^\s"'\\]+?\.mp4\/?/g;
  let m: RegExpExecArray | null;
  while ((m = urlRe.exec(html)) !== null) {
    const url = decodeUrl(m[0]);
    const own = ownFile.exec(url);
    if (!own) continue;
    const height = Number(own[1] || 480);
    if (!byHeight.has(height)) byHeight.set(height, url);
  }
  return Array.from(byHeight.entries())
    .map(([height, url]) => ({ height, url }))
    .sort((a, b) => a.height - b.height);
}

async function fetchCandidates(id: string, fresh: boolean): Promise<Candidate[]> {
  const hit = cache.get(id);
  if (!fresh && hit && Date.now() - hit.at < CACHE_MS) return hit.candidates;
  const pageUrl = `https://freshporno.org/videos/${id}/x/`;
  const res = await fetch(pageUrl, {
    headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml" },
    redirect: "follow",
  });
  if (!res.ok) return [];
  const html = await res.text();
  const candidates = parseCandidates(html, id);
  if (candidates.length) cache.set(id, { at: Date.now(), candidates });
  return candidates;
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
  candidate: Candidate,
  id: string,
): Promise<Response> {
  const headers: Record<string, string> = {
    "User-Agent": UA,
    Referer: `https://freshporno.org/videos/${id}/x/`,
    Accept: "video/mp4,video/*,*/*",
    "Accept-Encoding": "identity",
  };
  const range = req.headers.get("range");
  if (range) headers.Range = range;
  return fetch(candidate.url, { headers, redirect: "follow" });
}

async function handle(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const id = url.searchParams.get("id") || "";
  const q = Number(url.searchParams.get("q") || 720);
  if (!/^\d+$/.test(id)) return new Response("Bad id", { status: 400 });

  let candidates = await fetchCandidates(id, false);
  let candidate = pick(candidates, q);
  if (!candidate) return new Response("No stream found", { status: 502 });

  let upstream = await streamFile(req, candidate, id);
  if (upstream.status === 403 || upstream.status === 410 || upstream.status === 404) {
    // Signed link rejected (stale cache / different egress): refetch
    // the page for a fresh signature and retry once.
    candidates = await fetchCandidates(id, true);
    candidate = pick(candidates, q);
    if (candidate) upstream = await streamFile(req, candidate, id);
  }
  if (!upstream.ok && upstream.status !== 206) {
    return new Response(`Upstream ${upstream.status}`, { status: 502 });
  }

  const out = new Headers();
  out.set("Content-Type", upstream.headers.get("content-type") || "video/mp4");
  for (const h of ["content-length", "content-range", "accept-ranges"]) {
    const v = upstream.headers.get(h);
    if (v) out.set(h, v);
  }
  if (!out.has("accept-ranges")) out.set("Accept-Ranges", "bytes");
  out.set("Cache-Control", "no-store");
  return new Response(req.method === "HEAD" ? null : upstream.body, {
    status: upstream.status,
    headers: out,
  });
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
