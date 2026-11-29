"use client";
import { useEffect, useRef, useState } from "react";
import type { SourceId } from "@/lib/types";

interface Quality {
  label: string;
  height: number;
}

// FreepClone's own logo-free player: streams the video file through the
// player proxy (see proxy-player/) instead of the source's branded embed.
// Quality choices are visible tappable pills, like everywhere else here.
export default function ProxyPlayer({
  proxyBase,
  source,
  videoId,
  poster,
  title,
}: {
  proxyBase: string;
  source: SourceId;
  videoId: string;
  poster?: string;
  title: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const resumeRef = useRef<{ t: number; playing: boolean }>({ t: 0, playing: false });
  const [qualities, setQualities] = useState<Quality[]>([]);
  const [quality, setQuality] = useState<string>("720p");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch(`${proxyBase}/qualities/${source}/${videoId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: { qualities: Quality[] }) => {
        if (!alive) return;
        const list = data.qualities || [];
        if (!list.length) throw new Error("no qualities");
        setQualities(list);
        setQuality((cur) => {
          if (list.some((x) => x.label === cur)) return cur;
          const def =
            list.find((x) => x.height === 720) ||
            [...list].reverse().find((x) => x.height <= 1080) ||
            list[list.length - 1];
          return def.label;
        });
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [proxyBase, source, videoId]);

  const switchTo = (label: string) => {
    const v = videoRef.current;
    if (v) resumeRef.current = { t: v.currentTime || 0, playing: !v.paused };
    setQuality(label);
  };

  if (failed) {
    return (
      <div className="player-stage">
        <p className="empty player-fallback-note">
          The logo-free player is unreachable right now — please use Player 1 or Player 2 above.
        </p>
      </div>
    );
  }

  const src = quality ? `${proxyBase}/stream/${source}/${videoId}?q=${encodeURIComponent(quality)}` : "";

  return (
    <>
      <div className="player-stage">
        {src ? (
          <video
            ref={videoRef}
            className="player-video"
            src={src}
            poster={poster}
            title={title}
            controls
            playsInline
            preload="metadata"
            onLoadedMetadata={() => {
              const v = videoRef.current;
              if (!v) return;
              if (resumeRef.current.t > 0) v.currentTime = resumeRef.current.t;
              if (resumeRef.current.playing) void v.play().catch(() => {});
            }}
          />
        ) : null}
      </div>
      {qualities.length > 1 ? (
        <div className="pill-row quality-row">
          <span className="quality-label">Quality:</span>
          {qualities.map((x) => (
            <button
              key={x.label}
              type="button"
              onClick={() => switchTo(x.label)}
              className={`pill${x.label === quality ? " active" : ""}`}
            >
              {x.label === "4k" ? "4K" : x.label}
            </button>
          ))}
        </div>
      ) : null}
    </>
  );
}
