"use client";

import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import type { StreamOption } from "@/lib/types";

/**
 * Native HLS player (FreepClone's own) for sources whose official embed
 * does not actually play — currently xHamster, whose "embed" is a
 * click-out poster. Quality choices are visible tappable pills.
 */
export default function HlsPlayer({
  streams,
  poster,
  title,
}: {
  streams: StreamOption[];
  poster?: string;
  title: string;
}) {
  const defaultIdx = (() => {
    const i480 = streams.findIndex((s) => s.label === "480p");
    if (i480 >= 0) return i480;
    let best = streams.length - 1;
    streams.forEach((s, i) => {
      if (parseInt(s.label) <= 720) best = i;
    });
    return best;
  })();
  const [sel, setSel] = useState(defaultIdx);
  const [failed, setFailed] = useState(false);
  // Some videos are published AV1-only (every quality is a .av1.
  // stream); many devices/browsers can't decode AV1 via MSE, so a
  // fatal load error on one of those gets its own honest message.
  const av1 = streams.some((s) => s.url.includes(".av1."));
  const videoRef = useRef<HTMLVideoElement>(null);
  const firstRef = useRef(true);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const url = streams[sel].url;
    const isFirst = firstRef.current;
    firstRef.current = false;
    const resumeAt = isFirst ? 0 : video.currentTime;
    const resumePlay = !isFirst && !video.paused && !video.ended;
    setFailed(false);

    let hls: Hls | null = null;
    if (Hls.isSupported()) {
      hls = new Hls();
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) setFailed(true);
      });
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = url;
    } else {
      setFailed(true);
    }

    let onMeta: (() => void) | null = null;
    if (resumeAt > 0) {
      onMeta = () => {
        try {
          video.currentTime = resumeAt;
        } catch {
          /* stream not seekable yet */
        }
        if (resumePlay) video.play().catch(() => {});
      };
      video.addEventListener("loadedmetadata", onMeta, { once: true });
    }
    return () => {
      if (onMeta) video.removeEventListener("loadedmetadata", onMeta);
      if (hls) hls.destroy();
    };
  }, [sel, streams]);

  return (
    <>
      <div className="player-block">
        <div className="player-stage">
          <video
            ref={videoRef}
            className="player-video"
            controls
            playsInline
            poster={poster}
            title={title}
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
            onClick={() => setSel(i)}
          >
            {s.label}
          </button>
        ))}
      </div>
      {failed ? (
        <p className="empty">
          {av1
            ? "This stream could not be loaded — this video is only available in AV1, which this device or browser can't decode."
            : "This stream could not be loaded. Try another quality."}
        </p>
      ) : null}
    </>
  );
}
