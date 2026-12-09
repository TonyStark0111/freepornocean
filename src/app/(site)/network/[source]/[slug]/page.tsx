import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SOURCES, SORTS, isSortId, getNetworks, getNetworkSites, listNetwork } from "@/lib/kvs";
import type { SourceId } from "@/lib/types";
import VideoGrid from "@/components/VideoGrid";
import Pager from "@/components/Pager";

export const dynamic = "force-dynamic";
export const runtime = "edge";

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
  return { title: `${prettify(params.slug)} — Network` };
}

export default async function NetworkPage({
  params,
  searchParams,
}: {
  params: { source: string; slug: string };
  searchParams: { page?: string; sort?: string };
}) {
  if (!isSource(params.source)) notFound();
  const source = params.source;
  const page = Math.max(1, Number(searchParams.page) || 1);
  const sort = isSortId(searchParams.sort) ? searchParams.sort : "latest";
  const [res, networks, memberSites] = await Promise.all([
    listNetwork(source, params.slug, page, sort),
    page === 1 ? getNetworks(source) : Promise.resolve([]),
    source === "gg" ? getNetworkSites(params.slug) : Promise.resolve([]),
  ]);
  const name = networks.find((n) => n.slug === params.slug)?.name || prettify(params.slug);
  return (
    <>
      <h1 className="page-title">{name}</h1>
      <p className="page-sub">Network on {SOURCES[source].name}</p>
      {memberSites.length ? (
        <section className="prov-section">
          <h2 className="prov-title">Sites in this network</h2>
          <div className="chip-row">
            {memberSites.map((site) => (
              <Link key={site.slug} href={`/channel/gg/${site.slug}`} className="chip-link">
                {site.name}
              </Link>
            ))}
          </div>
        </section>
      ) : null}
      {source === "gg" ? (
        <div className="pill-row">
          {SORTS.map((s) => (
            <Link
              key={s.id}
              href={`/network/${source}/${params.slug}?sort=${s.id}`}
              className={`pill${s.id === sort ? " active" : ""}`}
            >
              {s.label}
            </Link>
          ))}
        </div>
      ) : null}
      {res.videos.length ? (
        <VideoGrid videos={res.videos} />
      ) : (
        <p className="empty">No videos found for this network right now.</p>
      )}
      <Pager page={page} hasNext={res.hasNext} basePath={`/network/${source}/${params.slug}?sort=${sort}`} />
    </>
  );
}
