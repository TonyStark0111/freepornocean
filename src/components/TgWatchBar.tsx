"use client";

import { useEffect, useRef, useState } from "react";
import { tgWebApp, waitForTg, type TgWebApp } from "./TelegramSetup";

/**
 * "Fullscreen" bar for the watch page, rendered ONLY inside Telegram
 * (everywhere else it returns null and the site is unchanged).
 *
 * Telegram's WebView ignores the player's own fullscreen button, so
 * this uses the Mini App bridge instead: requestFullscreen() puts
 * the whole mini app fullscreen, the .tg-theater class pins the
 * player stage over the full viewport, and once the phone is rotated
 * to landscape the orientation is locked there (TelegramSetup's
 * viewport listener does the locking). In portrait a hint asks the
 * viewer to rotate. While theater mode is on, this bar floats over
 * the player's corner as the Exit button.
 */
export default function TgWatchBar() {
  const [wa, setWa] = useState<TgWebApp | null>(null);
  const [fs, setFs] = useState(false);
  const [theater, setTheater] = useState(false);
  const [hint, setHint] = useState(false);
  const waRef = useRef<TgWebApp | null>(null);

  useEffect(() => {
    const stop = waitForTg((found) => {
      if (!found) return;
      waRef.current = found;
      setWa(found);
      setFs(Boolean(found.isFullscreen));
      const onFs = () => {
        setFs(Boolean(found.isFullscreen));
        if (!found.isFullscreen) {
          setHint(false);
          setTheater(false);
        }
      };
      const onViewport = () => {
        if (window.innerWidth > window.innerHeight) setHint(false);
      };
      found.onEvent?.("fullscreenChanged", onFs);
      found.onEvent?.("viewportChanged", onViewport);
    });
    return stop;
  }, []);

  if (!wa) return null;

  const enter = () => {
    const app = waRef.current ?? tgWebApp();
    document.documentElement.classList.add("tg-theater");
    setTheater(true);
    if (!app) return;
    try {
      app.expand();
      app.requestFullscreen?.();
    } catch {
      /* bridge refused — theater mode alone still fills the view */
    }
    if (window.innerWidth > window.innerHeight) {
      try {
        app.lockOrientation?.();
      } catch {
        /* ignore */
      }
      setHint(false);
    } else {
      setHint(true);
    }
  };

  const exit = () => {
    const app = waRef.current ?? tgWebApp();
    document.documentElement.classList.remove("tg-theater");
    setTheater(false);
    setHint(false);
    if (!app) return;
    try {
      if (app.isOrientationLocked) app.unlockOrientation?.();
      if (app.isFullscreen) app.exitFullscreen?.();
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="pill-row tg-watchbar">
      {fs || theater ? (
        <button type="button" className="pill active" onClick={exit}>
          ✕ Exit fullscreen
        </button>
      ) : (
        <button type="button" className="pill" onClick={enter}>
          ⛶ Fullscreen — rotate phone for landscape
        </button>
      )}
      {hint ? <span className="tg-hint">Rotate your phone ↻ for landscape</span> : null}
    </div>
  );
}
