import type { AggDetail, AggVideo, Category, NamedLink, SourceId, StreamOption } from "./types";

// ---------------------------------------------------------------------------
// Live scraper for two KVS (Kernel Video Sharing) tube sites, plus
// XVIDAPI (the AVDB provider's worldwide feed — a MacCMS-style site whose
// pages carry upload18.cc posters and an upload18.net player iframe).
// XVIDAPI's Cloudflare lets scripts read only its homepage and detail
// pages; its pagination/category/search routes answer 403 to non-browser
// clients, so the xvid source is latest-only (page 1) with discovery via
// the related grid on each watch page. The player itself loads fine in
// visitors' browsers (verified in a real browser, 2026-11-29).
// No database and no API: catalogue + metadata are parsed from the sites'
// server-rendered HTML, and playback uses each site's official public
// embed (/embed/<id>), which is not domain-locked. Direct file links are
// IP-signed and rotate, so they are never copied.
// ---------------------------------------------------------------------------

export interface SourceDef {
  id: SourceId;
  name: string;
  base: string;
}

export const SOURCES: Record<SourceId, SourceDef> = {
  gg: { id: "gg", name: "FreePorn.GG", base: "https://www.freeporn.gg" },
  fresh: { id: "fresh", name: "FreshPorno", base: "https://freshporno.org" },
  xvid: { id: "xvid", name: "XVIDAPI", base: "https://xvidapi.com" },
  xhamster: { id: "xhamster", name: "xHamster", base: "https://xhamster.com" },
  porndos: { id: "porndos", name: "PornDos", base: "https://www.porndos.com" },
};
export const SOURCE_LIST: SourceDef[] = [SOURCES.gg, SOURCES.fresh, SOURCES.xvid, SOURCES.xhamster, SOURCES.porndos];

export type SortId = "latest" | "popular" | "top";
export const SORTS: { id: SortId; label: string }[] = [
  { id: "latest", label: "Latest" },
  { id: "popular", label: "Most Popular" },
  { id: "top", label: "Top Rated" },
];
export function isSortId(v: string | undefined): v is SortId {
  return v === "latest" || v === "popular" || v === "top";
}

// xHamster category pages have their own four-way sort: the base category
// URL is the Trending order, and Latest / Most Popular / Top Rated are
// path segments (/newest, /most-viewed, /best) that paginate by path too.
// Verified 2026-11-30: all four give different orderings, 46/page.
// (This comment also re-triggers the Netlify deploy, which missed the
// first push of the sort pills.)
export type XhCatSort = "trending" | "latest" | "popular" | "top";
export const XH_CAT_SORTS: { id: XhCatSort; label: string }[] = [
  { id: "trending", label: "Trending" },
  { id: "latest", label: "Latest" },
  { id: "popular", label: "Most Popular" },
  { id: "top", label: "Top Rated" },
];
export function isXhCatSort(v: string | undefined): v is XhCatSort {
  return v === "trending" || v === "latest" || v === "popular" || v === "top";
}
export function isSourceId(v: string): v is SourceId {
  return v === "gg" || v === "fresh" || v === "xvid" || v === "xhamster" || v === "porndos";
}

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

// Small in-memory cache so repeat views don't re-hit the source sites.
const cache = new Map<string, { at: number; text: string }>();
async function fetchText(url: string, ttlMs: number): Promise<string> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttlMs) return hit.text;
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml" },
    redirect: "follow",
    // Bypass Next.js's own fetch cache: this in-memory cache is the only
    // one we want — a Next-cached response would make every retry return
    // the identical page (and stale listings would never refresh).
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`fetch ${url} -> ${res.status}`);
  const text = await res.text();
  if (cache.size > 500) cache.clear();
  cache.set(url, { at: Date.now(), text });
  return text;
}

export function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}
function cleanText(s: string): string {
  return decodeEntities(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}
function first(html: string, re: RegExp): string | undefined {
  const m = html.match(re);
  return m ? m[1] : undefined;
}

// --- URL builders -----------------------------------------------------------

function listUrl(source: SourceId, sort: SortId, page: number): string {
  const { base } = SOURCES[source];
  if (source === "xvid") {
    // Listings now come from the provider API (see xvidApiList); this URL
    // builder is only a fallback and is not used for xvid anymore.
    return page <= 1 ? `${base}/` : `${base}/index-${page}/`;
  }
  if (source === "xhamster") {
    // xHamster paginates by path segment (/newest/2), not ?page=.
    const seg = sort === "popular" ? "most-viewed" : sort === "top" ? "best" : "newest";
    return page <= 1 ? `${base}/${seg}` : `${base}/${seg}/${page}`;
  }
  if (source === "gg") {
    const seg = sort === "popular" ? "most-popular" : sort === "top" ? "top-rated" : "latest-updates";
    return page <= 1 ? `${base}/${seg}/` : `${base}/${seg}/${page}/`;
  }
  if (sort === "latest") return page <= 1 ? `${base}/` : `${base}/${page}/`;
  const seg = sort === "popular" ? "most-popular" : "top-rated";
  return page <= 1 ? `${base}/${seg}/` : `${base}/${seg}/${page}/`;
}

function searchUrl(source: SourceId, q: string, page: number): string {
  const { base } = SOURCES[source];
  const enc = encodeURIComponent(q.trim());
  if (source === "xvid") return `${base}/search/?wd=${enc}`;
  if (source === "xhamster") {
    // xHamster search DOES server-render its results (46/page, with a
    // "searchResult" state block) and paginates with ?page= — unlike its
    // listings, which paginate by path. Verified 2026-11-30.
    return page <= 1 ? `${base}/search/${enc}` : `${base}/search/${enc}?page=${page}`;
  }
  if (source === "gg") {
    return page <= 1 ? `${base}/search/${enc}/relevance/` : `${base}/search/${enc}/relevance/${page}/`;
  }
  return page <= 1 ? `${base}/search/${enc}/` : `${base}/search/${enc}/${page}/`;
}

function categoryUrl(source: SourceId, slug: string, page: number): string {
  const { base } = SOURCES[source];
  if (source === "xvid") {
    return page <= 1 ? `${base}/category/${slug}/` : `${base}/category/${slug}/${page}/`;
  }
  if (source === "xhamster") {
    return page <= 1 ? `${base}/categories/${slug}` : `${base}/categories/${slug}/${page}`;
  }
  return page <= 1
    ? `${base}/categories/${slug}/`
    : `${base}/categories/${slug}/${page}/`;
}

// --- Card parsers -----------------------------------------------------------

function parseGgCards(html: string): AggVideo[] {
  const out: AggVideo[] = [];
  const seen = new Set<string>();
  for (const chunk of html.split('<div class="item">').slice(1)) {
    const block = chunk.slice(0, 4000);
    const href = first(block, /href="https:\/\/www\.freeporn\.gg\/videos\/([a-z0-9-]+)\/"/);
    if (!href || seen.has(href)) continue;
    const thumb = first(block, /(?:data-src|src)="(https:\/\/img\.freeporn\.gg[^"]+)"/);
    if (!thumb) continue;
    const id =
      first(block, /data-object_id="(\d+)"/) ||
      first(thumb, /\/(\d{6,})\//) ||
      "";
    const strong = first(block, /<strong class="title">([\s\S]*?)<\/strong>/);
    const titleAttr = first(block, /title="([^"]{3,})"/);
    const title = cleanText(strong || titleAttr || href.replace(/-/g, " "));
    const durRaw = first(block, /<span class="duration">([\s\S]*?)<\/span>/);
    const duration = durRaw ? cleanText(durRaw).replace(/^Full Video\s*/i, "") : undefined;
    seen.add(href);
    out.push({ source: "gg", id, slug: href, title, thumb, duration: duration || undefined });
    if (out.length >= 48) break;
  }
  return out;
}

// PornDos cards: <div class="item" data-preview-src="/images/video/<id>.webm">
// wrapping a /video/<slug>_v<n>/ link, an <img data-src="/images/thumb/<id>.webp">
// with the title in alt, and a meta row whose clock span holds the duration.
function parseDosCards(html: string): AggVideo[] {
  const { base } = SOURCES.porndos;
  const out: AggVideo[] = [];
  const seen = new Set<string>();
  for (const chunk of html.split('<div class="item"').slice(1)) {
    const block = chunk.slice(0, 3000);
    const href = first(block, /href="https:\/\/www\.porndos\.com\/video\/([a-z0-9-]+_v\d+)\//);
    if (!href || seen.has(href)) continue;
    const thumbRel = first(block, /data-src="(\/images\/thumb\/\d+\.webp)"/);
    if (!thumbRel) continue;
    const id = first(block, /data-preview-src="\/images\/video\/(\d+)\.webm"/) || thumbRel.match(/(\d+)\.webp/)?.[1] || "";
    const title = cleanText(first(block, /alt="([^"]{3,})"/) || href.replace(/_v\d+$/, "").replace(/-/g, " "));
    const duration = first(block, /fa-clock<\/i>\s*([0-9]{1,2}:[0-9]{2}(?::[0-9]{2})?)/);
    seen.add(href);
    out.push({ source: "porndos", id, slug: href, title, thumb: base + thumbRel, duration });
    if (out.length >= 64) break;
  }
  return out;
}

function parseFreshCards(html: string): AggVideo[] {
  const out: AggVideo[] = [];
  const seen = new Set<string>();
  for (const chunk of html.split("page-content item").slice(1)) {
    const block = chunk.slice(0, 4000);
    const href = first(block, /href="https:\/\/freshporno\.org\/videos\/([a-z0-9-]+)\/"/);
    if (!href || seen.has(href)) continue;
    const thumb = first(block, /(?:data-original|src)="(https:\/\/freshporno\.org\/contents\/videos_screenshots\/[^"]+)"/);
    if (!thumb) continue;
    const id = first(thumb, /videos_screenshots\/\d+\/(\d+)\//) || "";
    const titleAttr = first(block, /title="([^"]{3,})"/);
    const title = cleanText(titleAttr || href.replace(/-/g, " "));
    const duration = first(block, /thumb-dur[^>]*>\s*([0-9]{1,2}:[0-9]{2}(?::[0-9]{2})?)/);
    seen.add(href);
    out.push({ source: "fresh", id, slug: href, title, thumb, duration });
    if (out.length >= 48) break;
  }
  return out;
}

function parseXvidCards(html: string): AggVideo[] {
  // Listing cards (.video-card) and detail-page related cards (.grid-card)
  // both anchor to /detail/<id>/ and carry the deterministic poster
  // https://upload18.cc/video/<id>/poster.jpg.
  const out: AggVideo[] = [];
  const seen = new Set<string>();
  const re = /href="\/detail\/(\d+)\/"/g;
  let m: RegExpExecArray | null;
  const starts: { id: string; at: number }[] = [];
  while ((m = re.exec(html)) !== null) {
    if (!seen.has(m[1])) {
      seen.add(m[1]);
      starts.push({ id: m[1], at: m.index });
    }
  }
  for (let i = 0; i < starts.length; i++) {
    const { id, at } = starts[i];
    const end = i + 1 < starts.length ? starts[i + 1].at : Math.min(html.length, at + 1500);
    const block = html.slice(Math.max(0, at - 200), end);
    const thumb =
      first(block, /(https:\/\/upload18\.cc\/video\/\d+\/poster\.jpg)/) ||
      `https://upload18.cc/video/${id}/poster.jpg`;
    const titleRaw =
      first(block, /<h3 class="video-title">([\s\S]*?)<\/h3>/) ||
      first(block, /<p class="grid-card-title">([\s\S]*?)<\/p>/) ||
      first(block, /alt="([^"]{3,})"/);
    const title = cleanText(titleRaw || `Video ${id}`);
    const duration = first(block, /video-duration">([0-9]{1,2}:[0-9]{2}(?::[0-9]{2})?)</);
    out.push({ source: "xvid", id, slug: id, title, thumb, duration });
    if (out.length >= 48) break;
  }
  return out;
}


// --- xHamster: cards live in a JSON state blob ("videoThumbProps") --------

interface XhThumb {
  id?: number;
  title?: string;
  duration?: number;
  views?: number;
  pageURL?: string;
  thumbURL?: string;
}

function extractJsonArray(html: string, marker: string): unknown[] | null {
  const i = html.indexOf(marker);
  if (i < 0) return null;
  const start = html.indexOf("[", i);
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let j = start; j < html.length; j++) {
    const c = html[j];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === "[") depth++;
    else if (c === "]") {
      depth--;
      if (depth === 0) {
        try {
          const v = JSON.parse(html.slice(start, j + 1));
          return Array.isArray(v) ? v : null;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function fmtSeconds(total: number | undefined): string | undefined {
  if (!total || total <= 0) return undefined;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`
    : `${m}:${String(sec).padStart(2, "0")}`;
}

function parseXhCards(html: string): AggVideo[] {
  const arr = extractJsonArray(html, '"videoThumbProps"') as XhThumb[] | null;
  if (!arr) return [];
  const out: AggVideo[] = [];
  const seen = new Set<string>();
  for (const it of arr) {
    if (!it.pageURL || !it.thumbURL) continue;
    const slug = it.pageURL.split("/videos/")[1]?.replace(/\/$/, "");
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    out.push({
      source: "xhamster",
      id: it.id != null ? String(it.id) : slug,
      slug,
      title: cleanText(it.title || slug.replace(/-/g, " ")),
      thumb: it.thumbURL,
      duration: fmtSeconds(it.duration),
      views: it.views != null ? it.views.toLocaleString("en-US") : undefined,
    });
    if (out.length >= 48) break;
  }
  return out;
}

export function parseCards(html: string, source: SourceId): AggVideo[] {
  if (source === "gg") return parseGgCards(html);
  if (source === "xvid") return parseXvidCards(html);
  if (source === "xhamster") return parseXhCards(html);
  if (source === "porndos") return parseDosCards(html);
  return parseFreshCards(html);
}


// --- XVIDAPI provider API ---------------------------------------------------
// The site's HTML listing routes are bot-blocked, but its MacCMS-style
// provide API is open: /api.php/provide/vod/?ac=list with filters
// category=<slug> (underscore slug, e.g. big_ass), source_language=<code>
// and wd=<query>. Pages are fixed at 100 items; the UI shows 50 per page,
// so one API page feeds two UI pages. Posters are not in the API — they
// are the deterministic upload18.cc poster for each movie_code.

export const XVID_LANGUAGES: { code: string; name: string }[] = [
  { code: "en", name: "English" },
  { code: "es", name: "Spanish" },
  { code: "pt", name: "Portuguese" },
  { code: "fr", name: "French" },
  { code: "ja", name: "Japanese" },
  { code: "zh", name: "Chinese" },
  { code: "ru", name: "Russian" },
  { code: "hi", name: "Hindi" },
  { code: "de", name: "German" },
  { code: "ar", name: "Arabic" },
  { code: "it", name: "Italian" },
  { code: "ko", name: "Korean" },
  { code: "pl", name: "Polish" },
  { code: "id", name: "Indonesian" },
];
export function xvidLanguageName(code: string): string | undefined {
  return XVID_LANGUAGES.find((l) => l.code === code)?.name;
}

const XVID_UI_PAGE = 50;

interface XvidApiItem {
  name?: string;
  source_vod_name?: string;
  movie_code?: number | string;
  poster_url?: string | null;
}

async function xvidApiList(
  params: { category?: string; lang?: string; wd?: string },
  uiPage: number,
): Promise<ListResult> {
  const { base } = SOURCES.xvid;
  const p = Math.max(1, uiPage);
  const apiPage = Math.ceil(p / 2);
  const offset = (p % 2 === 1 ? 0 : XVID_UI_PAGE);
  const qs = new URLSearchParams({ ac: "list", pg: String(apiPage) });
  if (params.category) qs.set("category", params.category);
  if (params.lang) qs.set("source_language", params.lang);
  if (params.wd) qs.set("wd", params.wd);
  try {
    const text = await fetchText(`${base}/api.php/provide/vod/?${qs.toString()}`, 5 * 60_000);
    const data = JSON.parse(text) as {
      pagecount?: number;
      list?: XvidApiItem[];
    };
    const items = Array.isArray(data.list) ? data.list : [];
    const videos: AggVideo[] = [];
    for (const it of items.slice(offset, offset + XVID_UI_PAGE)) {
      const code = it.movie_code != null ? String(it.movie_code) : "";
      if (!code) continue;
      videos.push({
        source: "xvid",
        id: code,
        slug: code,
        title: cleanText(it.name || it.source_vod_name || `Video ${code}`),
        thumb: it.poster_url || `https://upload18.cc/video/${code}/poster.jpg`,
      });
    }
    const hasNext = offset + XVID_UI_PAGE < items.length || apiPage < (data.pagecount || apiPage);
    return { videos, hasNext };
  } catch {
    return { videos: [], hasNext: false };
  }
}

export function listXvidLanguage(code: string, page: number): Promise<ListResult> {
  return xvidApiList({ lang: code }, page);
}

// --- Public data functions ----------------------------------------------------

export interface ListResult {
  videos: AggVideo[];
  hasNext: boolean;
}

async function fetchList(url: string, source: SourceId, nextUrl?: string): Promise<ListResult> {
  try {
    const html = await fetchText(url, 5 * 60_000);
    const videos = parseCards(html, source);
    let linkedNext = false;
    if (nextUrl && source !== "xhamster") {
      const path = new URL(nextUrl).pathname;
      linkedNext = html.includes(`href="${nextUrl}"`) || html.includes(`href="${path}"`);
    }
    return { videos, hasNext: source === "xvid" ? false : linkedNext || videos.length >= 20 };
  } catch {
    return { videos: [], hasNext: false };
  }
}

export function listVideos(source: SourceId, sort: SortId, page: number): Promise<ListResult> {
  const p = Math.max(1, page);
  if (source === "xvid") return xvidApiList({}, p);
  if (source === "porndos") return dosListVideos(sort, p);
  return fetchList(listUrl(source, sort, p), source, listUrl(source, sort, p + 1));
}

async function searchXh(q: string, page: number): Promise<ListResult> {
  const url = searchUrl("xhamster", q, page);
  try {
    let html = await fetchText(url, 5 * 60_000);
    // Same intermittent ~34 KB shell as the video pages: bust and retry
    // once so a shell doesn't read as "no results".
    if (!html.includes("videoThumbProps") && html.length < 60_000) {
      cache.delete(url);
      html = await fetchText(url, 5 * 60_000);
    }
    const videos = parseXhCards(html);
    return { videos, hasNext: videos.length >= 20 };
  } catch {
    return { videos: [], hasNext: false };
  }
}

// Mirror of parseGgCards for freepornvideos.xxx pages: same KVS card
// markup, but hrefs are /videos/<id>/<slug>/ and thumbs live on
// img.freepornvideos.xxx. Cards keep source "gg" and the plain slug, so
// watch pages resolve exactly like normal GG cards.
function parseGgMirrorCards(html: string): AggVideo[] {
  const out: AggVideo[] = [];
  const seen = new Set<string>();
  for (const chunk of html.split('<div class="item">').slice(1)) {
    const block = chunk.slice(0, 4000);
    const href = first(block, /href="https:\/\/www\.freepornvideos\.xxx\/videos\/\d+\/([a-z0-9-]+)\//);
    if (!href || seen.has(href)) continue;
    const thumb = first(block, /(?:data-src|src)="(https:\/\/img\.freepornvideos\.xxx[^"]+)"/);
    if (!thumb) continue;
    const id = first(block, /data-object_id="(\d+)"/) || "";
    const strong = first(block, /<strong class="title">([\s\S]*?)<\/strong>/);
    const titleAttr = first(block, /title="([^"]{3,})"/);
    const title = cleanText(strong || titleAttr || href.replace(/-/g, " "));
    const durRaw = first(block, /<span class="duration">([\s\S]*?)<\/span>/);
    const duration = durRaw ? cleanText(durRaw).replace(/^Full Video\s*/i, "") : undefined;
    seen.add(href);
    out.push({ source: "gg", id, slug: href, title, thumb, duration: duration || undefined });
    if (out.length >= 48) break;
  }
  return out;
}

async function searchGg(q: string, page: number): Promise<ListResult> {
  const primary = await fetchList(searchUrl("gg", q, page), "gg", searchUrl("gg", q, page + 1));
  if (primary.videos.length) return primary;
  // freeporn.gg's Cloudflare treats its /search/ path strictly and can
  // refuse it to our server (seen live on Netlify 2026-11-30: GG search
  // empty while every other source worked, and the same code worked
  // locally). The sister site freepornvideos.xxx runs the same KVS
  // search over the same catalogue, so fall back to it — GG search
  // should never read as empty while the catalogue is up.
  const enc = encodeURIComponent(q.trim());
  const url =
    page <= 1
      ? `https://www.freepornvideos.xxx/search/${enc}/relevance/`
      : `https://www.freepornvideos.xxx/search/${enc}/relevance/${page}/`;
  try {
    const html = await fetchText(url, 5 * 60_000);
    const videos = parseGgMirrorCards(html);
    return videos.length ? { videos, hasNext: videos.length >= 20 } : primary;
  } catch {
    return primary;
  }
}

// --- PornDos -----------------------------------------------------------------
// A KVS site in the same family as PornZmo. Its listings are "list blocks"
// with fixed ids (videos_74 = latest, most-viewed_87, top-rated_52) that
// paginate as /<block>/<page>/, 24 cards per page; search and category
// pages serve 32 per page. The user asked for PornZmo-sized pages, so the
// UI shows 40 per page, windowed over the source pages (same trick as
// XVIDAPI's 50-over-100). Playback is the official /embed/<id>/, which is
// not domain-locked; the bare get_stream MP4s answer "error" (their token
// is generated by page JS), so no direct-file playback.

const DOS_LIST_IDS: Record<SortId, string> = {
  latest: "videos_74",
  popular: "most-viewed_87",
  top: "top-rated_52",
};
const DOS_UI_PER_PAGE = 40;

async function dosHtml(url: string): Promise<string> {
  try {
    return await fetchText(url, 5 * 60_000);
  } catch {
    return "";
  }
}

async function dosWindow(
  fetchPage: (p: number) => Promise<AggVideo[]>,
  srcPerPage: number,
  uiPage: number,
): Promise<ListResult> {
  const start = (uiPage - 1) * DOS_UI_PER_PAGE;
  const firstSrc = Math.floor(start / srcPerPage) + 1;
  const lastSrc = Math.floor((start + DOS_UI_PER_PAGE - 1) / srcPerPage) + 1;
  let items: AggVideo[] = [];
  for (let p = firstSrc; p <= lastSrc; p++) items = items.concat(await fetchPage(p));
  const offset = start - (firstSrc - 1) * srcPerPage;
  const videos = items.slice(offset, offset + DOS_UI_PER_PAGE);
  let hasNext = items.length > offset + DOS_UI_PER_PAGE;
  if (!hasNext && videos.length === DOS_UI_PER_PAGE && items.length === (lastSrc - firstSrc + 1) * srcPerPage) {
    const more = await fetchPage(lastSrc + 1);
    hasNext = more.length > 0;
  }
  return { videos, hasNext };
}

function dosListVideos(sort: SortId, page: number): Promise<ListResult> {
  const { base } = SOURCES.porndos;
  const block = DOS_LIST_IDS[sort];
  return dosWindow(
    async (p) => parseDosCards(await dosHtml(p <= 1 ? `${base}/${block}/` : `${base}/${block}/${p}/`)),
    24,
    page,
  );
}

function dosSearch(q: string, page: number): Promise<ListResult> {
  const { base } = SOURCES.porndos;
  const enc = encodeURIComponent(q.trim());
  return dosWindow(
    async (p) => parseDosCards(await dosHtml(p <= 1 ? `${base}/search/${enc}/` : `${base}/search/${enc}/${p}/`)),
    32,
    page,
  );
}

function prettifyDos(slug: string): string {
  return slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

async function dosNativeCategories(): Promise<Category[]> {
  const { base } = SOURCES.porndos;
  try {
    const html = await fetchText(`${base}/categories_84/`, 60 * 60_000);
    const out: Category[] = [];
    const seen = new Set<string>();
    const re = /href="https:\/\/www\.porndos\.com\/category\/([a-z0-9-]+)_c\d+\/"[^>]*>([\s\S]*?)<\/a>/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      if (seen.has(m[1])) continue;
      seen.add(m[1]);
      // The anchor wraps a thumb whose alt is the clean name; its text
      // also carries view/video counts, so prefer the alt.
      const name = /alt="([^"]{2,40})"/.exec(m[2])?.[1] || cleanText(m[2]);
      out.push({ slug: m[1], name: name && name.length <= 40 ? name : prettifyDos(m[1]) });
    }
    return out;
  } catch {
    return [];
  }
}

async function getDosCategories(): Promise<Category[]> {
  const out = await dosNativeCategories();
  const seen = new Set(out.map((c) => c.slug));
  try {
    // The user asked for PornZmo's bigger category set on the PornDos
    // page: merge in every PornZmo category PornDos lacks. Those have no
    // PornDos category page, so they open as PornDos search results for
    // the category's words (see dosCategory) — still PornDos videos.
    const html = await fetchText("https://www.pornozmo.com/categories/", 60 * 60_000);
    const re = /href="\/category\/([a-z0-9-]+)_c\d+\/"([^>]*)>([\s\S]*?)<\/a>/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      if (seen.has(m[1])) continue;
      seen.add(m[1]);
      const name =
        /title="([^"]{2,40})"/.exec(m[2])?.[1] ||
        /alt="([^"]{2,40})"/.exec(m[3])?.[1] ||
        cleanText(m[3]);
      out.push({ slug: m[1], name: name && name.length <= 40 ? name : prettifyDos(m[1]) });
    }
  } catch {
    // The native list alone is fine.
  }
  return out;
}

async function dosCategoryCards(slug: string, srcPage: number): Promise<AggVideo[]> {
  const { base } = SOURCES.porndos;
  if (srcPage <= 1) return parseDosCards(await dosHtml(`${base}/category/${slug}/`));
  // Pages 2+ live under the canonical /category/<slug>_c<id>/<page>/ —
  // the id is read off page 1's own links.
  const html1 = await dosHtml(`${base}/category/${slug}/`);
  const id = html1.match(new RegExp(`/category/${slug}_c(\\d+)/`))?.[1];
  const url = id ? `${base}/category/${slug}_c${id}/${srcPage}/` : `${base}/category/${slug}/${srcPage}/`;
  return parseDosCards(await dosHtml(url));
}

async function dosCategory(slug: string, page: number): Promise<ListResult> {
  const native = new Set((await dosNativeCategories()).map((c) => c.slug));
  if (!native.has(slug)) return dosSearch(slug.replace(/-/g, " "), page);
  return dosWindow((p) => dosCategoryCards(slug, p), 32, page);
}

async function getDosVideo(slug: string): Promise<AggDetail | null> {
  const { base } = SOURCES.porndos;
  const sourceUrl = `${base}/video/${slug}/`;
  let html: string;
  try {
    html = await fetchText(sourceUrl, 30 * 60_000);
  } catch {
    return null;
  }
  const embedId = first(html, /\/embed\/(\d+)\//) || first(html, /get_stream\/(\d+)-/);
  if (!embedId) return null;
  const title = cleanText(
    first(html, /property="og:title" content="([^"]+)"/) ||
      first(html, /<h1[^>]*>([\s\S]*?)<\/h1>/) ||
      slug.replace(/_v\d+$/, "").replace(/-/g, " "),
  );
  const thumb = first(html, /property="og:image" content="([^"]+)"/) || "";
  const secs = Number(first(html, /property="video:duration" content="(\d+)"/) || 0);
  const duration = secs ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}` : undefined;
  const description = decodeEntities(first(html, /<meta name="description" content="([^"]*)"/) || "").trim() || undefined;
  const categories: NamedLink[] = [];
  const seenC = new Set<string>();
  const re = /href="https:\/\/www\.porndos\.com\/category\/([a-z0-9-]+)_c\d+\/"[^>]*>([\s\S]*?)<\/a>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    if (seenC.has(m[1])) continue;
    seenC.add(m[1]);
    categories.push({ slug: m[1], name: cleanText(m[2]) });
  }
  const related = parseDosCards(html).filter((v) => v.slug !== slug).slice(0, 12);
  return {
    source: "porndos",
    id: embedId,
    slug,
    title,
    thumb,
    duration,
    description,
    categories,
    tags: [],
    sites: [],
    models: [],
    embedUrl: `${base}/embed/${embedId}/`,
    sourceUrl,
    related,
  };
}

export function searchVideos(source: SourceId, q: string, page: number): Promise<ListResult> {
  if (!q.trim()) return Promise.resolve({ videos: [], hasNext: false });
  const p = Math.max(1, page);
  if (source === "xvid") return xvidApiList({ wd: q.trim() }, p);
  if (source === "xhamster") return searchXh(q, p);
  if (source === "porndos") return dosSearch(q, p);
  if (source === "gg") return searchGg(q, p);
  return fetchList(searchUrl(source, q, p), source, searchUrl(source, q, p + 1));
}

async function listCategoryXh(slug: string, page: number, sort: XhCatSort): Promise<ListResult> {
  const { base } = SOURCES.xhamster;
  const seg = sort === "latest" ? "/newest" : sort === "popular" ? "/most-viewed" : sort === "top" ? "/best" : "";
  const url = page <= 1 ? `${base}/categories/${slug}${seg}` : `${base}/categories/${slug}${seg}/${page}`;
  try {
    let html = await fetchText(url, 5 * 60_000);
    // Same intermittent shell as search: bust and retry once so a shell
    // doesn't read as an empty category (and sit in the cache for 5 min).
    if (!html.includes("videoThumbProps") && html.length < 60_000) {
      cache.delete(url);
      html = await fetchText(url, 5 * 60_000);
    }
    const videos = parseXhCards(html);
    return { videos, hasNext: videos.length >= 20 };
  } catch {
    return { videos: [], hasNext: false };
  }
}

export function listCategory(source: SourceId, slug: string, page: number, xhSort: XhCatSort = "trending"): Promise<ListResult> {
  const p = Math.max(1, page);
  if (source === "xvid") return xvidApiList({ category: slug }, p);
  if (source === "xhamster") return listCategoryXh(slug, p, xhSort);
  if (source === "porndos") return dosCategory(slug, p);
  return fetchList(categoryUrl(source, slug, p), source, categoryUrl(source, slug, p + 1));
}

export async function getCategories(source: SourceId): Promise<Category[]> {
  const { base } = SOURCES[source];
  if (source === "porndos") return getDosCategories();
  if (source === "xhamster") {
    try {
      const html = await fetchText(`${base}/categories`, 60 * 60_000);
      const out: Category[] = [];
      const seen = new Set<string>();
      const re = /"name":"([^"]{2,40})","thumb":"https:[^"]+","iconNamePhp":[^,]+,"iconColor":[^,]+,"url":"https:\/\/xhamster\.com\/categories\/([a-z0-9-]+)"/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(html)) !== null) {
        if (seen.has(m[2])) continue;
        seen.add(m[2]);
        out.push({ name: cleanText(m[1]), slug: m[2] });
        if (out.length >= 400) break;
      }
      if (out.length < 10) {
        // Fallback: slugs only, prettified.
        const re2 = /https:\/\/xhamster\.com\/categories\/([a-z0-9-]{2,40})/g;
        while ((m = re2.exec(html)) !== null) {
          if (seen.has(m[1])) continue;
          seen.add(m[1]);
          out.push({ name: m[1].replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()), slug: m[1] });
          if (out.length >= 400) break;
        }
      }
      return out;
    } catch {
      return [];
    }
  }
  if (source === "xvid") {
    // No /categories/ index is script-readable; the category list lives in
    // the homepage's browse drawer.
    try {
      const html = await fetchText(`${base}/`, 60 * 60_000);
      const out: Category[] = [];
      const seen = new Set<string>();
      const re = /<a href="\/category\/([a-z0-9_-]+)\/" class="site-drawer__link">([^<]+)<\/a>/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(html)) !== null) {
        if (seen.has(m[1])) continue;
        seen.add(m[1]);
        out.push({ slug: m[1], name: cleanText(m[2]) });
      }
      return out;
    } catch {
      return [];
    }
  }
  try {
    const html = await fetchText(`${base}/categories/`, 60 * 60_000);
    const out: Category[] = [];
    const seen = new Set<string>();
    const re = /<a[^>]+href="[^"]*\/categories\/([a-z0-9-]+)\/"[^>]*>([\s\S]*?)<\/a>/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      const slug = m[1];
      const name = cleanText(m[2]);
      if (!name || name.length > 40 || seen.has(slug)) continue;
      seen.add(slug);
      out.push({ name, slug });
    }
    return out;
  } catch {
    return [];
  }
}

function parseNamedLinks(html: string, kind: "categories" | "tags" | "models" | "sites" | "channels"): NamedLink[] {
  const out: NamedLink[] = [];
  const seen = new Set<string>();
  const re = new RegExp(`<a[^>]+href="[^"]*\\/${kind}\\/([a-z0-9-]+)\\/"[^>]*>([\\s\\S]*?)<\\/a>`, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const slug = m[1];
    const name = cleanText(m[2]);
    if (!name || name.length > 60 || seen.has(slug)) continue;
    seen.add(slug);
    out.push({ name, slug });
    if (out.length >= 30) break;
  }
  return out;
}

async function getXvidVideo(slug: string): Promise<AggDetail | null> {
  const { base } = SOURCES.xvid;
  const sourceUrl = `${base}/detail/${slug}/`;
  let html: string;
  try {
    html = await fetchText(sourceUrl, 30 * 60_000);
  } catch {
    return null;
  }
  const title = cleanText(first(html, /<h1[^>]*>([\s\S]*?)<\/h1>/) || "");
  if (!title) return null;
  const thumb =
    first(html, /<meta property="og:image" content="([^"]+)"/) ||
    `https://upload18.cc/video/${slug}/poster.jpg`;
  const description = decodeEntities(
    first(html, /<meta name="description" content="([^"]*)"/) || "",
  ).trim();
  // The site's JSON-LD writes duration as "PT18:31S" (a clock string in an
  // ISO wrapper); also accept the standard PT1H2M3S form.
  let duration: string | undefined;
  const clock = first(html, /"duration":\s*"PT([0-9]{1,2}:[0-9]{2}(?::[0-9]{2})?)S"/);
  if (clock) {
    duration = clock;
  } else {
    const isoM = html.match(/"duration":\s*"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?"/);
    if (isoM) {
      const [h, mi, sec] = [Number(isoM[1] || 0), Number(isoM[2] || 0), Number(isoM[3] || 0)];
      duration = h > 0 ? `${h}:${String(mi).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${mi}:${String(sec).padStart(2, "0")}`;
    }
  }
  const embedUrl =
    first(html, /<iframe[^>]+src="(https:\/\/upload18\.net\/play\/[^"]+)"/) ||
    `https://upload18.net/play/index/xvidapi-${slug}`;
  const related = parseXvidCards(html)
    .filter((v) => v.slug !== slug)
    .slice(0, 24);
  return {
    source: "xvid",
    id: slug,
    slug,
    title,
    thumb,
    duration,
    description: description || undefined,
    // No categories/tags/models for xvid: its category and search routes
    // are bot-blocked, so links to them would land on empty pages.
    categories: [],
    tags: [],
    sites: [],
    models: [],
    embedUrl,
    sourceUrl,
    related,
  };
}

// Pull the per-quality HLS streams out of an xHamster video page. The page
// prints a template URL with a _TPL_ placeholder; the multi= list in the
// same URL names the available quality labels. The template sits on
// whichever xhcdn host the CDN assigns (video-nss, video-nss-a, video-nss-b,
// video-am, video7, …) — a survey on 2026-11-29 found ~60% of videos are NOT
// on plain video-nss, so match any *.xhcdn.com host, on a copy of the page
// with JSON-escaped slashes normalised.
function xhStreamsFromHtml(html: string): { tpl: string; streams: StreamOption[] } | null {
  const plainHtml = html.replace(/\\\//g, "/").replace(/\\u002[fF]/g, "/");
  const tplRaw = first(plainHtml, /(https:\/\/[^\s"'\\]+\.xhcdn\.com\/[^\s"'\\]+?\.m3u8)/);
  if (!tplRaw || !tplRaw.includes("_TPL_")) return null;
  const multi = /multi=([^/]+)/.exec(tplRaw)?.[1] ?? "";
  const seenQ = new Set<string>();
  const opts: StreamOption[] = [];
  for (const part of multi.split(",")) {
    const label = part.split(":")[1]?.trim();
    if (!label || !/^\d+p$/.test(label) || seenQ.has(label)) continue;
    seenQ.add(label);
    opts.push({ label, url: tplRaw.replace("_TPL_", label) });
  }
  opts.sort((a, b) => parseInt(a.label) - parseInt(b.label));
  return opts.length ? { tpl: tplRaw, streams: opts } : null;
}

async function xhPlaylistOk(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA }, cache: "no-store" });
    if (!res.ok) return false;
    const text = await res.text();
    return text.startsWith("#EXTM3U");
  } catch {
    return false;
  }
}

async function getXhVideo(slug: string): Promise<AggDetail | null> {
  const { base } = SOURCES.xhamster;
  const sourceUrl = `${base}/videos/${slug}`;
  // Fetch the page and pull the HLS stream template off it. xHamster's CDN
  // assigns each page fetch a random stream host, and not all assignments
  // are usable:
  //  - a ~34 KB JS shell with no video data (rate limiting), or
  //  - an IP-bound template (the key=…/data=<ip> form, seen via video7):
  //    its key only works from the fetching server's IP, so the viewer's
  //    phone always gets "Wrong key". Host-swapping the URL does not work
  //    (verified 2026-11-29), but a refetch usually lands on a portable
  //    host (video-nss*, video-am) whose hash+expiry token plays from any
  //    network.
  // So: retry with a fresh page (cache busted) up to 4 times, keep the
  // best candidate, and never let an IP-bound template beat a portable
  // one. A server-side playlist check accepts a candidate early, but a
  // failed check never discards a portable candidate — the check runs
  // from this server's network, the viewer may still succeed.
  let html = "";
  let portable: StreamOption[] | undefined;
  let bound: StreamOption[] | undefined;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt > 0) cache.delete(sourceUrl);
    try {
      html = await fetchText(sourceUrl, 30 * 60_000);
    } catch {
      return null;
    }
    const found = xhStreamsFromHtml(html);
    if (!found) {
      // No template: a shell page is worth a retry; a full page without a
      // template is not (the embed fallback below is all we have).
      if (html.length >= 60_000 || html.includes("videoModel")) break;
      continue;
    }
    if (found.tpl.includes("/data=")) {
      bound = bound ?? found.streams; // IP-bound key — keep only as last resort
      continue;
    }
    portable = found.streams;
    const check = found.streams.find((s) => s.label === "480p") ?? found.streams[found.streams.length - 1];
    if (await xhPlaylistOk(check.url)) break; // verified — accept at once
  }
  const streams = portable ?? bound;
  // The embed code is the trailing segment of the watch slug (the whole
  // segment for code-only URLs); xHamster embeds are a public program and
  // are not domain-locked (verified with a foreign referer, 2026-11-29).
  const code = slug.split("-").pop() || slug;
  const title = cleanText(
    first(html, /<meta property="og:title" content="([^"]+)"/) || slug.replace(/-/g, " "),
  );
  const thumb = first(html, /<meta property="og:image" content="([^"]+)"/) || "";
  let description: string | undefined;
  const descRaw = first(html, /"description":"((?:[^"\\]|\\.)*)"/);
  if (descRaw) {
    try {
      description = JSON.parse(`"${descRaw}"`) as string;
    } catch {
      description = decodeEntities(descRaw);
    }
  }
  if (!description) {
    description = decodeEntities(first(html, /<meta name="description" content="([^"]*)"/) || "").trim() || undefined;
  }
  const durSec = first(html, /"duration":(\d+)/);
  const viewsRaw = first(html, /"views":(\d+)/);
  const cats: NamedLink[] = [];
  const seenCat = new Set<string>();
  const catRe = /href="https:\/\/xhamster\.com\/categories\/([a-z0-9-]+)"/g;
  let cm: RegExpExecArray | null;
  while ((cm = catRe.exec(html)) !== null) {
    if (seenCat.has(cm[1])) continue;
    seenCat.add(cm[1]);
    cats.push({ slug: cm[1], name: cm[1].replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) });
    if (cats.length >= 12) break;
  }
  const related = parseXhCards(html)
    .filter((v) => v.slug !== slug)
    .slice(0, 24);
  // Streams were extracted in the fetch loop above. (xHamster's own embed
  // is a click-out referral poster — browser-verified 2026-11-29: every
  // Play click opens the xHamster page in a new tab — so it stays only as
  // the last-resort fallback when no stream template can be found.)
  return {
    source: "xhamster",
    id: code,
    slug,
    title,
    thumb,
    duration: fmtSeconds(durSec ? Number(durSec) : undefined),
    views: viewsRaw ? Number(viewsRaw).toLocaleString("en-US") : undefined,
    description,
    categories: cats,
    streams,
    // Tags/models aren't parsed from xHamster pages — leave them off.
    tags: [],
    sites: [],
    models: [],
    embedUrl: `https://xhamster.com/embed/${code}`,
    sourceUrl,
    related,
  };
}

export async function getVideo(source: SourceId, slug: string): Promise<AggDetail | null> {
  if (source === "xvid") return getXvidVideo(slug);
  if (source === "xhamster") return getXhVideo(slug);
  if (source === "porndos") return getDosVideo(slug);
  const { base } = SOURCES[source];
  const sourceUrl = `${base}/videos/${slug}/`;
  let html: string;
  try {
    html = await fetchText(sourceUrl, 30 * 60_000);
  } catch {
    return null;
  }
  const embedId = first(html, /\/embed\/(\d+)/);
  if (!embedId) return null;
  const h1 = first(html, /<h1[^>]*>([\s\S]*?)<\/h1>/);
  const title = cleanText(h1 || slug.replace(/-/g, " "));
  const thumb =
    first(html, /<meta property="og:image" content="([^"]+)"/) ||
    parseCards(html, source).find((v) => v.slug === slug)?.thumb ||
    "";
  const description = decodeEntities(
    first(html, /<meta name="description" content="([^"]*)"/) ||
      first(html, /<meta property="og:description" content="([^"]*)"/) ||
      "",
  ).trim();
  let duration: string | undefined;
  const iso = first(html, /itemprop="duration"[^>]*content="PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?"/);
  if (iso !== undefined) {
    const parts = (html.match(/itemprop="duration"[^>]*content="PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?"/) || []).slice(1);
    const [h, mi, s] = [Number(parts[0] || 0), Number(parts[1] || 0), Number(parts[2] || 0)];
    duration = h > 0 ? `${h}:${String(mi).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${mi}:${String(s).padStart(2, "0")}`;
  } else {
    duration = first(html, /[Dd]uration:[\s\S]{0,120}?([0-9]{1,2}:[0-9]{2}(?::[0-9]{2})?)/);
  }
  const views = first(html, /([\d,]{2,})\s*views/i);
  const related = parseCards(html, source).filter((v) => v.slug !== slug).slice(0, 12);
  return {
    source,
    id: embedId,
    slug,
    title,
    thumb,
    duration,
    views,
    description: description || undefined,
    categories: parseNamedLinks(html, "categories"),
    tags: parseNamedLinks(html, "tags"),
    sites: source === "gg" ? parseNamedLinks(html, "sites") : parseNamedLinks(html, "channels"),
    models: parseNamedLinks(html, "models"),
    // The FREEPORN.GG watch pages deliberately play through the sister
    // site's player (freepornvideos.xxx) — same catalogue, same video IDs,
    // embed not domain-locked (user's choice, 2026-11-29). FreshPorno keeps
    // its own embed.
    embedUrl:
      source === "gg" ? `https://www.freepornvideos.xxx/embed/${embedId}` : `${base}/embed/${embedId}`,
    // GG watch pages offer a Player 1 / Player 2 switch: Player 1 is the
    // freepornvideos.xxx player above, Player 2 is freeporn.gg's own embed.
    altEmbedUrl: source === "gg" ? `${base}/embed/${embedId}` : undefined,
    sourceUrl,
    related,
  };
}

// --- Channels & Networks, per source ----------------------------------------
// FreePorn.GG: channels are its KVS "sites" (/sites/<slug>/, no /channels/
// engine page) and networks are /networks/<slug>/ (no index page — the names
// come from the sites__item strip carried on gg pages).
// FreshPorno: channels are real KVS channels (/channels/<slug>/, 370+ of
// them, with logos + counts); it has no separate networks section — the
// networks are simply the channels whose name ends in "Network".

export interface Channel {
  name: string;
  slug: string;
  count?: string;
  logo?: string;
}

const JUNK_SITE_SLUGS = new Set(["title-az", "title-za", "top-rated", "total-videos"]);

async function ggChannels(): Promise<Channel[]> {
  const { base } = SOURCES.gg;
  try {
    const html = await fetchText(`${base}/sites/`, 60 * 60_000);
    const out: Channel[] = [];
    const seen = new Set<string>();
    // Featured blocks first: "<h2>NAME</h2> ... See All N Videos" (has counts).
    const re =
      /<div class="headline">\s*<h2>([^<]+)<\/h2>\s*<a class="more" href="https:\/\/www\.freeporn\.gg\/sites\/([a-z0-9-]+)\/">\s*<span>See All ([\d,]+) Videos<\/span>/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      if (seen.has(m[2])) continue;
      seen.add(m[2]);
      out.push({ name: cleanText(m[1]), slug: m[2], count: m[3] });
    }
    // Then the plain A-Z list on the same page (no counts there).
    const re2 = /<a[^>]+href="https:\/\/www\.freeporn\.gg\/sites\/([a-z0-9-]+)\/"[^>]*>([^<]+)<\/a>/g;
    while ((m = re2.exec(html)) !== null) {
      const slug = m[1];
      const name = cleanText(m[2]);
      if (!name || name.length > 40 || seen.has(slug) || JUNK_SITE_SLUGS.has(slug)) continue;
      seen.add(slug);
      out.push({ name, slug });
    }
    return out;
  } catch {
    return [];
  }
}

async function freshChannels(): Promise<Channel[]> {
  const { base } = SOURCES.fresh;
  try {
    const html = await fetchText(`${base}/channels/`, 60 * 60_000);
    const out: Channel[] = [];
    const seen = new Set<string>();
    for (const block of html.split('<div class="page-content item">').slice(1)) {
      const link = block.match(/<a[^>]+title="([^"]+)"[^>]+href="https:\/\/freshporno\.org\/channels\/([a-z0-9-]+)\/"|<a[^>]+href="https:\/\/freshporno\.org\/channels\/([a-z0-9-]+)\/"[^>]+title="([^"]+)"/);
      if (!link) continue;
      const name = cleanText(link[1] || link[4] || "");
      const slug = link[2] || link[3];
      if (!slug || seen.has(slug)) continue;
      seen.add(slug);
      const logo = block.match(/data-original="(https:\/\/freshporno\.org\/contents\/content_sources\/[^"]+)"/)?.[1];
      const count = block.match(/all-videos">(?:<i[^>]*><\/i>)?\s*([\d,]+)\s*Videos/)?.[1];
      out.push({ name: name || slug, slug, count, logo });
    }
    return out;
  } catch {
    return [];
  }
}

export function getChannels(source: SourceId): Promise<Channel[]> {
  if (source === "xvid" || source === "xhamster" || source === "porndos") return Promise.resolve([]);
  return source === "gg" ? ggChannels() : freshChannels();
}

export async function getNetworks(source: SourceId): Promise<NamedLink[]> {
  if (source === "xvid" || source === "xhamster" || source === "porndos") return [];
  if (source === "fresh") {
    const channels = await freshChannels();
    return channels
      .filter((c) => /network/i.test(c.name))
      .map((c) => ({ slug: c.slug, name: c.name }));
  }
  const { base } = SOURCES.gg;
  try {
    const html = await fetchText(`${base}/sites/`, 60 * 60_000);
    const out: NamedLink[] = [];
    const seen = new Set<string>();
    const re = /<a class="sites__item" href="https:\/\/www\.freeporn\.gg\/networks\/([a-z0-9-]+)\/">([^<]+)<\/a>/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      if (seen.has(m[1])) continue;
      seen.add(m[1]);
      out.push({ slug: m[1], name: cleanText(m[2]) });
    }
    return out;
  } catch {
    return [];
  }
}

function sectionUrl(
  source: SourceId,
  section: "channel" | "network",
  slug: string,
  page: number,
  sort: SortId = "latest",
): string {
  const { base } = SOURCES[source];
  const tail = page <= 1 ? "" : `${page}/`;
  if (source === "gg") {
    // gg sites & networks support KVS sort segments. NOTE: the bare network
    // URL is NOT latest — freeporn.gg serves Most Popular order there; the
    // real latest is the latest-updates/ segment (verified by video order).
    const seg = sort === "popular" ? "most-popular/" : sort === "top" ? "top-rated/" : "latest-updates/";
    const root = section === "channel" ? `${base}/sites/${slug}/` : `${base}/networks/${slug}/`;
    return `${root}${seg}${tail}`;
  }
  // FreshPorno: channels and networks both live under /channels/<slug>/,
  // and its channel pages have no sort variants (they 404) — latest only.
  return `${base}/channels/${slug}/${tail}`;
}

export function listChannel(source: SourceId, slug: string, page: number, sort: SortId = "latest"): Promise<ListResult> {
  const p = Math.max(1, page);
  return fetchList(sectionUrl(source, "channel", slug, p, sort), source, sectionUrl(source, "channel", slug, p + 1, sort));
}

export function listNetwork(source: SourceId, slug: string, page: number, sort: SortId = "latest"): Promise<ListResult> {
  const p = Math.max(1, page);
  return fetchList(sectionUrl(source, "network", slug, p, sort), source, sectionUrl(source, "network", slug, p + 1, sort));
}

// Member sites of a gg network: the network page carries a tags-related
// strip — "All Network Videos" plus one chip per site in the network
// (e.g. Reality Kings -> 8th Street Latinas, Milf Hunter, RK Prime...).
// Many of these sites never appear in the /sites/ index. FreshPorno
// networks are plain channels, so they have no member sites.
export async function getNetworkSites(slug: string): Promise<NamedLink[]> {
  const { base } = SOURCES.gg;
  try {
    const html = await fetchText(`${base}/networks/${slug}/`, 30 * 60_000);
    const start = html.indexOf("tags-related");
    if (start < 0) return [];
    const end = html.indexOf("</div>", start);
    const block = html.slice(start, end > start ? end : start + 20_000);
    const out: NamedLink[] = [];
    const seen = new Set<string>();
    const re = /<a class="tags__item" href="https:\/\/www\.freeporn\.gg\/sites\/([a-z0-9-]+)\/" title="([^"]+)">/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(block)) !== null) {
      if (seen.has(m[1])) continue;
      seen.add(m[1]);
      out.push({ slug: m[1], name: cleanText(m[2]) });
    }
    return out;
  } catch {
    return [];
  }
}
