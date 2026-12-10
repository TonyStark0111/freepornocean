"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import type { StreamOption } from "@/lib/types";

/**
 * FreepClone's own MP4 player for SOURCE 01 (FreshPorno) and
 * SOURCE 02 (FreePorn.GG), built 2026-12-10 at the user's order: the
 * official embeds carry in-player ads that cannot be removed, so the
 * video file is streamed through /api/fresh-stream or /api/gg-stream
 * and played here instead — no ads, no logo. Quality choices are
 * visible tappable pills. embedHref is the Player 2 embed fallback
 * where one exists (Source 01); Source 02 has no embed player.
 */
export default function OwnPlayer({
  streams,
  poster,
  title,
  embedHref,
  embedLabel,
}: {
  streams: StreamOption[];
  poster?: string;
  title: string;
  embedHref?: string;
  embedLabel?: string;
}) {
  const defaultIdx = (() => {
    // 480p first: the stream proxies through our server, so the
    // smaller file starts much faster on mobile data. 720p/1080p
    // stay one tap away on the quality pills.
    const i480 = streams.findIndex((s) => s.label === "480p");
    return i480 >= 0 ? i480 : 0;
  })();
  const [sel, setSel] = useState(defaultIdx);
  const [failed, setFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const resumeRef = useRef<{ at: number; play: boolean } | null>(null);

  function switchQuality(i: number) {
    if (i === sel) return;
    const video = videoRef.current;
    if (video && video.currentTime > 0) {
      resumeRef.current = { at: video.currentTime, play: !video.paused && !video.ended };
    }
    setFailed(false);
    setSel(i);
  }

  function onLoadedMetadata() {
    const video = videoRef.current;
    const resume = resumeRef.current;
    if (!video || !resume) return;
    resumeRef.current = null;
    try {
      video.currentTime = resume.at;
    } catch {
      /* not seekable yet */
    }
    if (resume.play) video.play().catch(() => {});
  }

  return (
    <>
      <div className="player-block">
        <div className="player-stage">
          <video
            key={streams[sel].url}
            ref={videoRef}
            className="player-video"
            controls
            playsInline
            preload="metadata"
            poster={poster}
            title={title}
            src={streams[sel].url}
            onLoadedMetadata={onLoadedMetadata}
            onError={() => setFailed(true)}
          />
        </div>
      </div>
      <div className="pill-row player-switch">
        <span className="source-label">Quality:</span>
        {streams.map((s, i) => (
          <button
            key={s.label}
            type="button"
            className={`pill${i === sel ? " active" : ""}`}
            onClick={() => switchQuality(i)}
          >
            {s.label}
          </button>
        ))}
      </div>
      {failed ? (
        <p className="empty">
          This player could not load the video.{" "}
          {embedHref ? (
            <Link href={embedHref}>Try {embedLabel || "Player 2"}</Link>
          ) : (
            "Try another quality or reload the page."
          )}
        </p>
      ) : null}
    </>
  );
}
