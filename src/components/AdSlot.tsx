"use client";

import { useEffect, useRef, useState } from "react";
import { AD_PLACEHOLDERS } from "@/lib/ads";

/**
 * One JavEnglish-type ad placement (banner / native strip / sticky /
 * popunder script). Foundation mode: with no network tag configured
 * it renders a marked placeholder box naming the placement, so the
 * page/section layout is visible with NO real ad. Once the tag env
 * var is set, the tag renders instead. Scripts inside the tag are
 * re-created so they actually execute (innerHTML scripts don't).
 */
export default function AdSlot({
  html,
  className,
  label,
  closable = false,
}: {
  html: string;
  className: string;
  label?: string;
  closable?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || !html || closed) return;
    el.innerHTML = html;
    el.querySelectorAll("script").forEach((old) => {
      const script = document.createElement("script");
      Array.from(old.attributes).forEach((attr) =>
        script.setAttribute(attr.name, attr.value)
      );
      script.textContent = old.textContent;
      old.replaceWith(script);
    });
  }, [html, closed]);

  if (closed) return null;
  if (!html) {
    if (!AD_PLACEHOLDERS || !label) return null;
    return (
      <div className={className}>
        {closable ? (
          <button
            type="button"
            className="ad-close"
            aria-label="Close ad placement marker"
            onClick={() => setClosed(true)}
          >
            ×
          </button>
        ) : null}
        <div className="ad-placeholder">
          <span className="ad-placeholder-tag">Ad Placement</span>
          <span className="ad-placeholder-label">{label}</span>
        </div>
      </div>
    );
  }
  return (
    <div className={className}>
      {closable ? (
        <button
          type="button"
          className="ad-close"
          aria-label="Close ad"
          onClick={() => setClosed(true)}
        >
          ×
        </button>
      ) : null}
      <div ref={ref} className="ad-slot-inner" />
    </div>
  );
}
