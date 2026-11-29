import Link from "next/link";
import type { AggVideo } from "@/lib/types";
import { watchHref } from "@/lib/types";
import { SOURCES } from "@/lib/kvs";

export function VideoCard({ video }: { video: AggVideo }) {
  const href = watchHref(video);
  return (
    <article className="card">
      <Link href={href} className="card-thumb">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={video.thumb} alt={video.title} loading="lazy" referrerPolicy="no-referrer" />
        <span className="source-badge">{SOURCES[video.source].name}</span>
        {video.duration ? <span className="duration-badge">{video.duration}</span> : null}
      </Link>
      <h3 className="card-title">
        <Link href={href}>{video.title}</Link>
      </h3>
      <div className="card-meta">{video.views ? <span>{video.views} views</span> : null}</div>
    </article>
  );
}

export default function VideoGrid({ videos }: { videos: AggVideo[] }) {
  if (!videos.length) return <p className="empty">No videos found.</p>;
  return (
    <div className="grid">
      {videos.map((v) => (
        <VideoCard key={`${v.source}-${v.slug}`} video={v} />
      ))}
    </div>
  );
}
