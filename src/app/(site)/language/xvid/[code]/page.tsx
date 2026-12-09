import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listXvidLanguage, SOURCES, xvidLanguageName } from "@/lib/kvs";
import VideoGrid from "@/components/VideoGrid";
import Pager from "@/components/Pager";

export const dynamic = "force-dynamic";
export const runtime = "edge";

export async function generateMetadata({
  params,
}: {
  params: { code: string };
}): Promise<Metadata> {
  const name = xvidLanguageName(params.code);
  return { title: name ? `${name} Videos — ${SOURCES.xvid.name}` : "Language" };
}

export default async function XvidLanguagePage({
  params,
  searchParams,
}: {
  params: { code: string };
  searchParams: { page?: string };
}) {
  const name = xvidLanguageName(params.code);
  if (!name) notFound();
  const page = Math.max(1, Number(searchParams.page) || 1);
  const res = await listXvidLanguage(params.code, page);
  return (
    <>
      <h1 className="page-title">{name} Videos</h1>
      <p className="page-sub">on {SOURCES.xvid.name}</p>
      {res.videos.length ? (
        <VideoGrid videos={res.videos} />
      ) : (
        <p className="empty">No videos found in this language right now.</p>
      )}
      <Pager page={page} hasNext={res.hasNext} basePath={`/language/xvid/${params.code}`} />
    </>
  );
}
