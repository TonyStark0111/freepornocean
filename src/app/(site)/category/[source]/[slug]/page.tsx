import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCategories, isSourceId, isXhCatSort, listCategory, SOURCES, XH_CAT_SORTS } from "@/lib/kvs";
import VideoGrid from "@/components/VideoGrid";
import Pager from "@/components/Pager";

export const dynamic = "force-dynamic";
export const runtime = "edge";

function prettify(slug: string): string {
  return slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export async function generateMetadata({
  params,
}: {
  params: { source: string; slug: string };
}): Promise<Metadata> {
  return { title: isSourceId(params.source) ? `${prettify(params.slug)} — ${SOURCES[params.source].name}` : "Category" };
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: { source: string; slug: string };
  searchParams: { page?: string; sort?: string };
}) {
  if (!isSourceId(params.source)) notFound();
  const source = params.source;
  const page = Math.max(1, Number(searchParams.page) || 1);
  const xhSort = source === "xhamster" && isXhCatSort(searchParams.sort) ? searchParams.sort : "trending";
  const [res, cats] = await Promise.all([
    listCategory(source, params.slug, page, xhSort),
    page === 1 ? getCategories(source) : Promise.resolve([]),
  ]);
  const name = cats.find((c) => c.slug === params.slug)?.name || prettify(params.slug);
  return (
    <>
      <h1 className="page-title">{name}</h1>
      <p className="page-sub">on {SOURCES[source].name}</p>
      {source === "xhamster" ? (
        <div className="pill-row">
          {XH_CAT_SORTS.map((s) => (
            <Link
              key={s.id}
              href={`/category/xhamster/${params.slug}?sort=${s.id}`}
              className={`pill${s.id === xhSort ? " active" : ""}`}
            >
              {s.label}
            </Link>
          ))}
        </div>
      ) : null}
      {res.videos.length ? (
        <VideoGrid videos={res.videos} />
      ) : (
        <p className="empty">No videos found in this category right now.</p>
      )}
      <Pager
        page={page}
        hasNext={res.hasNext}
        basePath={source === "xhamster" ? `/category/${source}/${params.slug}?sort=${xhSort}` : `/category/${source}/${params.slug}`}
      />
    </>
  );
}
