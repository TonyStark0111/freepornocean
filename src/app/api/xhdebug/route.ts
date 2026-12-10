import { NextResponse } from "next/server";

export const runtime = "edge";
export const dynamic = "force-dynamic";

// TEMPORARY diagnostic (added 2026-12-10, remove after Source 4 fix):
// xHamster serves full pages to this server's network but WITHOUT the
// HLS template it serves elsewhere. This inspects what stream-related
// data the page DOES carry: key presence counts and short snippets
// around the interesting keys. Snippets are truncated and any long
// token-like runs are masked.
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const BASES = ["https://xhamster.com", "https://xhamster2.com"];
const KEYS = [
  "videoModel",
  "m3u8",
  "hls",
  "manifest",
  "stream",
  "download",
  "embed",
  "xplayer",
  "initials",
  "sources",
  "cdn",
];

function mask(s: string): string {
  return s.replace(/[A-Za-z0-9+/=_-]{40,}/g, "<TOKEN>");
}
function snippet(html: string, key: string): string | null {
  const i = html.toLowerCase().indexOf(key.toLowerCase());
  if (i < 0) return null;
  return mask(html.slice(Math.max(0, i - 20), i + 300)).replace(/\s+/g, " ");
}

export async function GET(req: Request) {
  const slug = new URL(req.url).searchParams.get("slug") || "";
  if (!slug) return NextResponse.json({ error: "slug required" }, { status: 400 });
  const out: Record<string, unknown>[] = [];
  for (const base of BASES) {
    try {
      const res = await fetch(`${base}/videos/${slug}`, {
        headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml" },
        redirect: "follow",
      });
      const html = await res.text();
      const counts: Record<string, number> = {};
      for (const k of KEYS) counts[k] = html.toLowerCase().split(k.toLowerCase()).length - 1;
      const hosts = new Set<string>();
      const hostRe = /https?:\/\/([a-z0-9.-]+)/gi;
      let hm: RegExpExecArray | null;
      while ((hm = hostRe.exec(html)) !== null) {
        if (/cdn|xhcdn|static|img|thumb/i.test(hm[1])) hosts.add(hm[1]);
      }
      out.push({
        base,
        status: res.status,
        length: html.length,
        counts,
        mediaHosts: Array.from(hosts).slice(0, 20),
        snipVideoModel: snippet(html, "videoModel"),
        snipHls: snippet(html, "hls"),
        snipDownload: snippet(html, "download"),
      });
    } catch (e) {
      out.push({ base, error: String(e).slice(0, 200) });
    }
  }
  return NextResponse.json({ slug, results: out });
}
