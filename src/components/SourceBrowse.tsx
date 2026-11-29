import Link from "next/link";
import { listVideos, SORTS, isSortId, SOURCES } from "@/lib/kvs";
import type { SourceId } from "@/lib/types";
import VideoGrid from "./VideoGrid";
import Pager from "./Pager";

export default async function SourceBrowse({
  source,
  searchParams,
}: {
  source: SourceId;
  searchParams: { sort?: string; page?: string };
}) {
  const sort = isSortId(searchParams.sort) ? searchParams.sort : "latest";
  const page = Math.max(1, Number(searchParams.page) || 1);
  const def = SOURCES[source];
  const res = await listVideos(source, sort, page);
  return (
    <>
      <h1 className="page-title">{def.name}</h1>
      <div className="pill-row">
        {SORTS.map((s) => (
          <Link
            key={s.id}
            href={`/${source}?sort=${s.id}`}
            className={`pill${s.id === sort ? " active" : ""}`}
          >
            {s.label}
          </Link>
        ))}
      </div>
      {res.videos.length ? (
        <VideoGrid videos={res.videos} />
      ) : (
        <p className="empty">This source is unreachable right now — try again in a moment.</p>
      )}
      <Pager page={page} hasNext={res.hasNext} basePath={`/${source}?sort=${sort}`} />
    </>
  );
}
