import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCategories, isSourceId, listCategory, SOURCES } from "@/lib/kvs";
import VideoGrid from "@/components/VideoGrid";
import Pager from "@/components/Pager";

export const dynamic = "force-dynamic";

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
  searchParams: { page?: string };
}) {
  if (!isSourceId(params.source)) notFound();
  const source = params.source;
  const page = Math.max(1, Number(searchParams.page) || 1);
  const [res, cats] = await Promise.all([
    listCategory(source, params.slug, page),
    page === 1 ? getCategories(source) : Promise.resolve([]),
  ]);
  const name = cats.find((c) => c.slug === params.slug)?.name || prettify(params.slug);
  return (
    <>
      <h1 className="page-title">{name}</h1>
      <p className="page-sub">on {SOURCES[source].name}</p>
      {res.videos.length ? (
        <VideoGrid videos={res.videos} />
      ) : (
        <p className="empty">No videos found in this category right now.</p>
      )}
      <Pager page={page} hasNext={res.hasNext} basePath={`/category/${source}/${params.slug}`} />
    </>
  );
}
