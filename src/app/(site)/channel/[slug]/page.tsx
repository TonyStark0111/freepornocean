import type { Metadata } from "next";
import { getChannels, listChannel } from "@/lib/kvs";
import VideoGrid from "@/components/VideoGrid";
import Pager from "@/components/Pager";

export const dynamic = "force-dynamic";

function prettify(slug: string): string {
  return slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  return { title: `${prettify(params.slug)} — Channel` };
}

export default async function ChannelPage({
  params,
  searchParams,
}: {
  params: { slug: string };
  searchParams: { page?: string };
}) {
  const page = Math.max(1, Number(searchParams.page) || 1);
  const [res, channels] = await Promise.all([
    listChannel(params.slug, page),
    page === 1 ? getChannels() : Promise.resolve([]),
  ]);
  const name = channels.find((c) => c.slug === params.slug)?.name || prettify(params.slug);
  return (
    <>
      <h1 className="page-title">{name}</h1>
      <p className="page-sub">Channel on FreePorn.GG</p>
      {res.videos.length ? (
        <VideoGrid videos={res.videos} />
      ) : (
        <p className="empty">No videos found for this channel right now.</p>
      )}
      <Pager page={page} hasNext={res.hasNext} basePath={`/channel/${params.slug}`} />
    </>
  );
}
