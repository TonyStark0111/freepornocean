import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getVideo, isSourceId, SOURCES } from "@/lib/kvs";
import { adBlockEnabled } from "@/lib/adblock";
import VideoGrid from "@/components/VideoGrid";
import HlsPlayer from "@/components/HlsPlayer";
import OwnPlayer from "@/components/OwnPlayer";

export const dynamic = "force-dynamic";
export const runtime = "edge";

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
  const usePlayer2 = searchParams.player === "2" && Boolean(v.altEmbedUrl);
  // SOURCE 01 defaults to FreepClone's own ad-free player (the embed's
  // start/pause ads cannot be removed); ?player=2 keeps the official
  // embed available as Player 2.
  const isFresh = v.source === "fresh" && Boolean(v.streams?.length);
  const useOwnPlayer = isFresh && searchParams.player !== "2";
  const rawPlayerSrc = usePlayer2 ? (v.altEmbedUrl as string) : v.embedUrl;
  // Only FreePornVideos embeds load through the ad-blocking player
  // proxy (/api/player): their file links work from any network, so
  // the cleaned player plays. FreePorn.GG and FreshPorno mint file
  // links that only work for whoever fetched the embed page, so
  // proxying them breaks playback ("video file not found") — they
  // load direct instead, still sandboxed against popups. upload18
  // (XVIDAPI) also loads direct and must NOT be sandboxed: its
  // player detects the sandbox and refuses to play.
  // PLAYER_ADBLOCK_ON_OFF=off bypasses the whole ad-blocking system:
  // every embed loads directly with no sandbox (pre-feature behaviour).
  const adBlock = adBlockEnabled();
  const proxied = adBlock && /freepornvideos\.xxx/.test(rawPlayerSrc);
  const playerSrc = proxied ? `/api/player?u=${encodeURIComponent(rawPlayerSrc)}` : rawPlayerSrc;
  const noSandbox = !adBlock || /upload18\.net/.test(rawPlayerSrc);
  return (
    <>
      {v.altEmbedUrl ? (
        <div className="pill-row player-switch">
          <Link
            href={`/watch/${v.source}/${params.slug}?player=1`}
            className={`pill${usePlayer2 ? "" : " active"}`}
          >
            Player 1 · SOURCE 02
          </Link>
          <Link
            href={`/watch/${v.source}/${params.slug}?player=2`}
            className={`pill${usePlayer2 ? " active" : ""}`}
          >
            Player 2 · SOURCE 02
          </Link>
        </div>
      ) : isFresh ? (
        <div className="pill-row player-switch">
          <Link
            href={`/watch/${v.source}/${params.slug}?player=1`}
            className={`pill${useOwnPlayer ? " active" : ""}`}
          >
            Player 1 · Own Player
          </Link>
          <Link
            href={`/watch/${v.source}/${params.slug}?player=2`}
            className={`pill${useOwnPlayer ? "" : " active"}`}
          >
            Player 2 · SOURCE 01
          </Link>
        </div>
      ) : null}
      {useOwnPlayer && v.streams ? (
        <OwnPlayer
          streams={v.streams}
          poster={v.thumb}
          title={v.title}
          embedHref={`/watch/${v.source}/${params.slug}?player=2`}
        />
      ) : v.source === "xhamster" && v.streams?.length ? (
        <HlsPlayer streams={v.streams} poster={v.thumb} title={v.title} />
      ) : (
        <div className="player-block">
          <div className="player-stage">
            <iframe
              className="player-iframe"
              src={playerSrc}
              title={v.title}
              allowFullScreen
              scrolling="no"
              referrerPolicy="origin"
              sandbox={noSandbox ? undefined : "allow-scripts allow-same-origin allow-presentation"}
            />
          </div>
        </div>
      )}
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
