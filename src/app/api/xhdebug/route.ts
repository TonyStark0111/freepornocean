import { NextResponse } from "next/server";

export const runtime = "edge";
export const dynamic = "force-dynamic";

// TEMPORARY diagnostic (added 2026-12-10, remove after Source 4 fix):
// shows what each xHamster host actually returns to THIS server's
// network for a given video slug — status, final URL, page size, and
// whether the HLS template is present. No stream URLs are returned,
// only the template's host.
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const BASES = ["https://xhamster.com", "https://xhamster2.com", "https://xhamster.desi"];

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
      const plain = html.replace(/\\\//g, "/").replace(/\\u002[fF]/g, "/");
      const tpl = /(https:\/\/[^\s"'\\]+\.xhcdn\.com\/[^\s"'\\]+?\.m3u8)/.exec(plain)?.[1];
      const anyM3u8 = /([a-z0-9.-]+\.[a-z]{2,}\/[^\s"'\\]{0,60}?\.m3u8)/i.exec(plain)?.[1];
      out.push({
        base,
        status: res.status,
        finalUrl: res.url,
        length: html.length,
        hasTPL: plain.includes("_TPL_"),
        tplHost: tpl ? new URL(tpl).host : null,
        tplHasData: tpl ? tpl.includes("/data=") : null,
        anyM3u8Host: anyM3u8 ? anyM3u8.split("/")[0] : null,
        hasOgTitle: html.includes("og:title"),
        hasVideoModel: html.includes("videoModel"),
        hasThumbProps: html.includes("videoThumbProps"),
      });
    } catch (e) {
      out.push({ base, error: String(e).slice(0, 200) });
    }
  }
  return NextResponse.json({ slug, results: out });
}
