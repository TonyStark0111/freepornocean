import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getVideo, isSourceId, SOURCES } from "@/lib/kvs";
import VideoGrid from "@/components/VideoGrid";
import ProxyPlayer from "@/components/ProxyPlayer";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: { source: string; slug: string };
}): Promise<Metadata> {
  if (!isSourceId(params.source)) return { title: "Video" };
  const v = await getVideo(params.source, decodeURIComponent(params.slug));
  return { title: v ? v.title : "Video", description: v?.description };
}

export default async function WatchPage({
  params,
  searchParams,
}: {
  params: { source: string; slug: string };
  searchParams: { player?: string };
}) {
  if (!isSourceId(params.source)) notFound();
  const v = await getVideo(params.source, decodeURIComponent(params.slug));
  if (!v) notFound();
  const def = SOURCES[v.source];

  // Player choices. The logo-free proxy player only exists when the proxy
  // is deployed and NEXT_PUBLIC_PROXY_BASE points at it.
  const proxyBase = process.env.NEXT_PUBLIC_PROXY_BASE || "";
  const players: { key: string; label: string }[] = [];
  if (proxyBase) players.push({ key: "proxy", label: "Logo-Free Player" });
  if (v.source === "gg") {
    players.push({ key: "1", label: "Player 1 · FreePornVideos" });
    players.push({ key: "2", label: "Player 2 · FreePorn.GG" });
  } else {
    players.push({ key: "1", label: `Player 1 · ${def.name}` });
  }
  const selected = players.some((pl) => pl.key === searchParams.player)
    ? (searchParams.player as string)
    : players[0].key;
  const embedSrc = selected === "2" && v.altEmbedUrl ? v.altEmbedUrl : v.embedUrl;
  return (
    <>
      {players.length > 1 ? (
        <div className="pill-row player-switch">
          {players.map((pl) => (
            <Link
              key={pl.key}
              href={`/watch/${v.source}/${params.slug}?player=${pl.key}`}
              className={`pill${pl.key === selected ? " active" : ""}`}
            >
              {pl.label}
            </Link>
          ))}
        </div>
      ) : null}
      <div className="player-block">
        {selected === "proxy" ? (
          <ProxyPlayer
            proxyBase={proxyBase}
            source={v.source}
            videoId={v.id}
            poster={v.thumb}
            title={v.title}
          />
        ) : (
          <div className="player-stage">
            <iframe
              className="player-iframe"
              src={embedSrc}
              title={v.title}
              allowFullScreen
              scrolling="no"
              referrerPolicy="origin"
            />
          </div>
        )}
      </div>
      <h1 className="video-title">{v.title}</h1>
      <div className="chips">
        <span className="chip">{def.name}</span>
        {v.duration ? <span className="chip">{v.duration}</span> : null}
        {v.views ? <span className="chip">{v.views} views</span> : null}
      </div>
      <div className="info-block">
        {v.sites.length ? (
          <p className="info-row">
            <span className="info-label">Channel:</span>
            {v.sites.map((site, i) => (
              <span key={site.slug}>
                {i > 0 ? ", " : ""}
                <Link href={`/channel/${v.source}/${site.slug}`}>{site.name}</Link>
              </span>
            ))}
          </p>
        ) : null}
        {v.models.length ? (
          <p className="info-row">
            <span className="info-label">Models:</span>
            {v.models.map((m, i) => (
              <span key={m.slug}>
                {i > 0 ? ", " : ""}
                <Link href={`/search?q=${encodeURIComponent(m.name)}&src=${v.source}`}>{m.name}</Link>
              </span>
            ))}
          </p>
        ) : null}
        {v.categories.length ? (
          <p className="info-row">
            <span className="info-label">Categories:</span>
            {v.categories.map((c, i) => (
              <span key={c.slug}>
                {i > 0 ? ", " : ""}
                <Link href={`/category/${v.source}/${c.slug}`}>{c.name}</Link>
              </span>
            ))}
          </p>
        ) : null}
        {v.tags.length ? (
          <p className="info-row">
            <span className="info-label">Tags:</span>
            {v.tags.map((t, i) => (
              <span key={t.slug}>
                {i > 0 ? ", " : ""}
                <Link href={`/search?q=${encodeURIComponent(t.name)}&src=${v.source}`}>{t.name}</Link>
              </span>
            ))}
          </p>
        ) : null}
        {v.description ? <p className="description">{v.description}</p> : null}
        <p className="info-row">
          <span className="info-label">Source:</span>
          <a href={v.sourceUrl} target="_blank" rel="noopener noreferrer">
            Watch on {def.name} ↗
          </a>
        </p>
      </div>
      {v.related.length ? (
        <>
          <h2 className="section-title">Related Videos</h2>
          <VideoGrid videos={v.related} />
        </>
      ) : null}
    </>
  );
}
