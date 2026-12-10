import { NextResponse } from "next/server";

export const runtime = "edge";
export const dynamic = "force-dynamic";

// TEMPORARY diagnostic v3 (2026-12-10, remove after Source 4 fix):
// xHamster withholds its HLS template from this server's network on
// the paths tried so far. This tests alternate xHamster paths/hosts
// and a full-browser header set from THIS network, reporting only
// status, page size, and whether an HLS template is present.
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const BROWSER_HEADERS: Record<string, string> = {
  "User-Agent": UA,
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  "sec-ch-ua": '"Chromium";v="124", "Google Chrome";v="124", "Not-A.Brand";v="99"',
  "sec-ch-ua-mobile": "?0",
  "sec-ch-ua-platform": '"Windows"',
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none",
  "Upgrade-Insecure-Requests": "1",
};

export async function GET(req: Request) {
  const slug = new URL(req.url).searchParams.get("slug") || "";
  if (!slug) return NextResponse.json({ error: "slug required" }, { status: 400 });
  const code = slug.split("-").pop() || slug;
  const cases: { name: string; url: string; headers: Record<string, string> }[] = [
    { name: "control-46desi", url: `https://xhamster46.desi/videos/${slug}`, headers: { "User-Agent": UA, Accept: "text/html" } },
    { name: "mobile-host", url: `https://m.xhamster.com/videos/${slug}`, headers: { "User-Agent": UA, Accept: "text/html" } },
    { name: "www-host", url: `https://www.xhamster.com/videos/${slug}`, headers: { "User-Agent": UA, Accept: "text/html" } },
    { name: "com-browser-headers", url: `https://xhamster.com/videos/${slug}`, headers: BROWSER_HEADERS },
    { name: "46desi-browser-headers", url: `https://xhamster46.desi/videos/${slug}`, headers: BROWSER_HEADERS },
    { name: "embed-page", url: `https://xhamster.com/embed/${code}`, headers: { "User-Agent": UA, Accept: "text/html" } },
    { name: "xembed", url: `https://xhamster.com/xembed.php?video=${code}`, headers: { "User-Agent": UA, Accept: "text/html" } },
  ];
  const out: Record<string, unknown>[] = [];
  for (const c of cases) {
    try {
      const res = await fetch(c.url, { headers: c.headers, redirect: "follow" });
      const html = await res.text();
      const plain = html.replace(/\\\//g, "/").replace(/\\u002[fF]/g, "/");
      out.push({
        name: c.name,
        status: res.status,
        length: html.length,
        hasTPL: plain.includes("_TPL_"),
        hasM3u8: plain.includes(".m3u8"),
        hasVideoModel: html.includes("videoModel"),
      });
    } catch (e) {
      out.push({ name: c.name, error: String(e).slice(0, 160) });
    }
  }
  return NextResponse.json({ slug, results: out });
}
