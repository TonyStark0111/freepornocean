import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SOURCES, getChannels, listChannel } from "@/lib/kvs";
import type { SourceId } from "@/lib/types";
import VideoGrid from "@/components/VideoGrid";
import Pager from "@/components/Pager";

export const dynamic = "force-dynamic";

function isSource(x: string): x is SourceId {
  return x === "gg" || x === "fresh";
}

function prettify(slug: string): string {
  return slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export async function generateMetadata({
  params,
}: {
  params: { source: string; slug: string };
}): Promise<Metadata> {
  return { title: `${prettify(params.slug)} — Channel` };
}

export default async function ChannelPage({
  params,
  searchParams,
}: {
  params: { source: string; slug: string };
  searchParams: { page?: string };
}) {
  if (!isSource(params.source)) notFound();
  const source = params.source;
  const page = Math.max(1, Number(searchParams.page) || 1);
  const [res, channels] = await Promise.all([
    listChannel(source, params.slug, page),
    page === 1 ? getChannels(source) : Promise.resolve([]),
  ]);
  const name = channels.find((c) => c.slug === params.slug)?.name || prettify(params.slug);
  return (
    <>
      <h1 className="page-title">{name}</h1>
      <p className="page-sub">Channel on {SOURCES[source].name}</p>
      {res.videos.length ? (
        <VideoGrid videos={res.videos} />
      ) : (
        <p className="empty">No videos found for this channel right now.</p>
      )}
      <Pager page={page} hasNext={res.hasNext} basePath={`/channel/${source}/${params.slug}`} />
    </>
  );
}
