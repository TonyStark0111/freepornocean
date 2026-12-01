"use client";

import { useEffect } from "react";

/**
 * Telegram Mini App support.
 *
 * The site doubles as a Telegram Mini App (its URL is pasted into a
 * bot via BotFather). Inside Telegram, the normal browser fullscreen
 * controls do not work: the WebView ignores the video/iframe
 * fullscreen buttons, and even Telegram's own fullscreen mode leaves
 * the player as a small 16:9 box in a portrait page. Telegram's
 * Bot API 8.0 bridge is the only way to get a real landscape player:
 * requestFullscreen() + lockOrientation().
 *
 * This component (mounted once in the site layout) initialises the
 * bridge, expands the mini app out of the compact half-height mode,
 * and manages the orientation lock. The watch page's TgWatchBar
 * renders the actual button. Outside Telegram everything here is
 * inert — the bridge object is only "real" when launched from the
 * app (non-empty initData / a known platform).
 */

export type TgWebApp = {
  initData?: string;
  platform?: string;
  isFullscreen?: boolean;
  isOrientationLocked?: boolean;
  ready: () => void;
  expand: () => void;
  requestFullscreen?: () => void;
  exitFullscreen?: () => void;
  lockOrientation?: () => void;
  unlockOrientation?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  onEvent?: (event: string, cb: () => void) => void;
  offEvent?: (event: string, cb: () => void) => void;
};

export function tgWebApp(): TgWebApp | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { Telegram?: { WebApp?: TgWebApp } };
  const wa = w.Telegram?.WebApp;
  if (!wa) return null;
  const launched = Boolean(wa.initData) || Boolean(wa.platform && wa.platform !== "unknown");
  return launched ? wa : null;
}

/** Wait briefly for telegram-web-app.js to define the bridge. */
export function waitForTg(cb: (wa: TgWebApp | null) => void): () => void {
  let tries = 0;
  let stopped = false;
  const tick = () => {
    if (stopped) return;
    const wa = tgWebApp();
    if (wa || tries >= 15) {
      cb(wa);
      return;
    }
    tries += 1;
    timer = setTimeout(tick, 120);
  };
  let timer = setTimeout(tick, 0);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}

export default function TelegramSetup() {
  useEffect(() => {
    const stop = waitForTg((wa) => {
      if (!wa) return;
      try {
        wa.ready();
        wa.expand();
        wa.setHeaderColor?.("#121212");
        wa.setBackgroundColor?.("#121212");
      } catch {
        /* older client — ignore */
      }
      const onFullscreenChanged = () => {
        if (!wa.isFullscreen) {
          document.documentElement.classList.remove("tg-theater");
          if (wa.isOrientationLocked) {
            try {
              wa.unlockOrientation?.();
            } catch {
              /* ignore */
            }
          }
        }
      };
      const onViewportChanged = () => {
        // Once the mini app is fullscreen AND the phone has been
        // rotated to landscape, hold it there. lockOrientation()
        // locks whatever the current mode is, so it must only be
        // called after the landscape viewport is in place.
        if (
          wa.isFullscreen &&
          !wa.isOrientationLocked &&
          window.innerWidth > window.innerHeight
        ) {
          try {
            wa.lockOrientation?.();
          } catch {
            /* ignore */
          }
        }
      };
      wa.onEvent?.("fullscreenChanged", onFullscreenChanged);
      wa.onEvent?.("viewportChanged", onViewportChanged);
    });
    return stop;
  }, []);
  return null;
}
