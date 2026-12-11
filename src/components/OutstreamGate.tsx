"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AD_PLACEHOLDERS,
  AD_VAST_COOLDOWN_HOURS,
  AD_VAST_FALLBACK_URL,
  AD_VAST_URL,
} from "@/lib/ads";

/**
 * JavEnglish-type outstream gate (ordered 2026-12-11): the player
 * spot first shows a VAST outstream ad with Visit/Skip, and a
 * "▶ Server 1" button below it. Tapping Server 1 (or Skip, or the
 * ad ending/failing) swaps in the real player in the same spot.
 * This is NOT an ad inside the own player — the own player itself
 * stays ad-free, per the user's order.
 *
 * Frequency-capped by cookie (default once per 3 hours, like
 * JavEnglish's vast_last_shown). No VAST URL configured, cooldown
 * active, ad error or no fill => the real player shows directly
 * with no gate and no Server button, so video is never blocked.
 */
const COOKIE = "vast_last_shown";
const SKIP_AFTER_SEC = 5;

type VastAd = {
  mediaUrl: string;
  clickUrl?: string;
  impressions: string[];
  clickTrackings: string[];
};

function cookieFresh(): boolean {
  const match = document.cookie.match(new RegExp(`(?:^|; )${COOKIE}=([^;]*)`));
  if (!match) return false;
  const shownAt = Number(match[1]);
  if (!shownAt) return false;
  return Date.now() - shownAt < AD_VAST_COOLDOWN_HOURS * 3600_000;
}

function markShown() {
  const maxAge = Math.max(1, Math.round(AD_VAST_COOLDOWN_HOURS * 3600));
  document.cookie = `${COOKIE}=${Date.now()}; max-age=${maxAge}; path=/; SameSite=Lax`;
}

async function loadVast(url: string, depth = 0): Promise<VastAd | null> {
  if (depth > 5) return null;
  const res = await fetch(url);
  if (!res.ok) return null;
  const xml = new DOMParser().parseFromString(await res.text(), "text/xml");
  if (xml.querySelector("parsererror")) return null;
  const wrapper = xml.querySelector("Wrapper VASTAdTagURI");
  if (wrapper?.textContent?.trim()) {
    return loadVast(wrapper.textContent.trim(), depth + 1);
  }
  const files = Array.from(xml.querySelectorAll("MediaFile"))
    .map((f) => ({
      url: f.textContent?.trim() || "",
      type: f.getAttribute("type") || "",
      width: Number(f.getAttribute("width") || 0),
    }))
    .filter((f) => f.url && /mp4/i.test(f.type || f.url))
    .sort((a, b) => Math.abs(a.width - 720) - Math.abs(b.width - 720));
  if (!files.length) return null;
  const texts = (sel: string) =>
    Array.from(xml.querySelectorAll(sel))
      .map((n) => n.textContent?.trim() || "")
      .filter(Boolean);
  return {
    mediaUrl: files[0].url,
    clickUrl: texts("ClickThrough")[0],
    impressions: texts("Impression"),
    clickTrackings: texts("ClickTracking"),
  };
}

function ping(urls: string[]) {
  urls.forEach((u) => {
    const img = new Image();
    img.src = u;
  });
}

export default function OutstreamGate({ children }: { children: ReactNode }) {
  const [stage, setStage] = useState<
    "checking" | "ad" | "placeholder" | "player"
  >("checking");
  const [ad, setAd] = useState<VastAd | null>(null);
  const [skipIn, setSkipIn] = useState(SKIP_AFTER_SEC);
  const videoRef = useRef<HTMLVideoElement>(null);
  const impressedRef = useRef(false);

  useEffect(() => {
    if (!AD_VAST_URL) {
      // Foundation mode: mark the outstream placement + Server button
      // flow with a placeholder, no real ad.
      setStage(AD_PLACEHOLDERS ? "placeholder" : "player");
      return;
    }
    if (cookieFresh()) {
      setStage("player");
      return;
    }
    let cancelled = false;
    loadVast(AD_VAST_URL)
      .catch(() => null)
      .then(async (loaded) => {
        if (!loaded && AD_VAST_FALLBACK_URL) {
          loaded = await loadVast(AD_VAST_FALLBACK_URL).catch(() => null);
        }
        return loaded;
      })
      .then((loaded) => {
        if (cancelled) return;
        if (!loaded) {
          setStage("player");
          return;
        }
        setAd(loaded);
        setStage("ad");
      })
      .catch(() => {
        if (!cancelled) setStage("player");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (stage !== "ad") return;
    const timer = window.setInterval(
      () => setSkipIn((s) => Math.max(0, s - 1)),
      1000
    );
    return () => window.clearInterval(timer);
  }, [stage]);

  function openPlayer() {
    if (stage === "ad") markShown();
    setStage("player");
  }

  if (stage === "player") return <>{children}</>;
  if (stage === "checking") {
    return (
      <div className="player-block">
        <div className="player-stage" />
      </div>
    );
  }
  if (stage === "placeholder") {
    return (
      <>
        <div className="player-block">
          <div className="player-stage ad-placeholder-stage">
            <div className="ad-placeholder ad-placeholder-fill">
              <span className="ad-placeholder-tag">Ad Placement</span>
              <span className="ad-placeholder-label">
                Outstream VAST Ad · player spot
              </span>
              <span className="ad-placeholder-note">
                Tap Server 1 below — the real player appears here
              </span>
            </div>
          </div>
        </div>
        <div className="server-row">
          <button type="button" className="server-btn" onClick={openPlayer}>
            ▶ Server 1
          </button>
        </div>
      </>
    );
  }
  return (
    <>
      <div className="player-block">
        <div className="player-stage">
          {ad ? (
            <video
              ref={videoRef}
              className="player-video"
              src={ad.mediaUrl}
              autoPlay
              muted
              playsInline
              controls
              onPlay={() => {
                if (!impressedRef.current) {
                  impressedRef.current = true;
                  ping(ad.impressions);
                }
              }}
              onEnded={openPlayer}
              onError={openPlayer}
            />
          ) : null}
          <span className="ad-badge">Ad</span>
          {ad?.clickUrl ? (
            <a
              className="vast-visit-btn"
              href={ad.clickUrl}
              target="_blank"
              rel="nofollow noopener noreferrer"
              onClick={() => ping(ad.clickTrackings)}
            >
              Visit
            </a>
          ) : null}
          <button
            type="button"
            className="vast-skip-btn"
            disabled={skipIn > 0}
            onClick={openPlayer}
          >
            {skipIn > 0 ? `Skip in ${skipIn}` : "Skip Ad ›"}
          </button>
        </div>
      </div>
      <div className="server-row">
        <button type="button" className="server-btn" onClick={openPlayer}>
          ▶ Server 1
        </button>
      </div>
    </>
  );
}
