import type { Metadata } from "next";
import { getNetworks, listNetwork } from "@/lib/kvs";
import VideoGrid from "@/components/VideoGrid";
import Pager from "@/components/Pager";

export const dynamic = "force-dynamic";

function prettify(slug: string): string {
  return slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  return { title: `${prettify(params.slug)} — Network` };
}

export default async function NetworkPage({
  params,
  searchParams,
}: {
  params: { slug: string };
  searchParams: { page?: string };
}) {
  const page = Math.max(1, Number(searchParams.page) || 1);
  const [res, networks] = await Promise.all([
    listNetwork(params.slug, page),
    page === 1 ? getNetworks() : Promise.resolve([]),
  ]);
  const name = networks.find((n) => n.slug === params.slug)?.name || prettify(params.slug);
  return (
    <>
      <h1 className="page-title">{name}</h1>
      <p className="page-sub">Network on FreePorn.GG</p>
      {res.videos.length ? (
        <VideoGrid videos={res.videos} />
      ) : (
        <p className="empty">No videos found for this network right now.</p>
      )}
      <Pager page={page} hasNext={res.hasNext} basePath={`/network/${params.slug}`} />
    </>
  );
}
