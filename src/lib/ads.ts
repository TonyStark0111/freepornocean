/**
 * JavEnglish-type ad stack (ordered 2026-12-11): top banner, native
 * strips above/below the player, sticky floating ad, optional
 * popunder script, and a VAST outstream gate with a Server button
 * before the real player. NO ads inside the own player.
 *
 * Every slot is configured by a Netlify environment variable holding
 * the ad network's tag (HTML/script snippet) or VAST URL. Empty =
 * that slot is completely hidden and the site behaves exactly as
 * before, so nothing shows until the user pastes real zone tags for
 * freepclone-vaoh.netlify.app and redeploys.
 */
export const AD_BANNER_HTML = process.env.NEXT_PUBLIC_AD_BANNER_HTML || "";
export const AD_NATIVE_ABOVE_HTML =
  process.env.NEXT_PUBLIC_AD_NATIVE_ABOVE_HTML || "";
export const AD_NATIVE_BELOW_HTML =
  process.env.NEXT_PUBLIC_AD_NATIVE_BELOW_HTML || "";
export const AD_STICKY_HTML =
  process.env.NEXT_PUBLIC_AD_STICKY_HTML ||
  `<script> (function(aww){ var d = document, s = d.createElement('script'), l = d.scripts[d.scripts.length - 1]; s.settings = aww || {}; s.src = "\/\/sickice.com\/b\/X\/V.s\/dPGilE0ZYlW\/cU\/sefmJ9Ju\/ZEUbljkTPoTTcW3OMETUgL4EM\/j\/ETt_NAzEcuxdOhDPgAyWNYQO"; s.async = true; s.referrerPolicy = 'no-referrer-when-downgrade'; l.parentNode.insertBefore(s, l); })({}) </script>`;
export const AD_POPUNDER_HTML =
  process.env.NEXT_PUBLIC_AD_POPUNDER_HTML ||
  `<script> (function(qf){ var d = document, s = d.createElement('script'), l = d.scripts[d.scripts.length - 1]; s.settings = qf || {}; s.src = "\/\/amusedstudent.com\/cbDD9-6.bc2k5alQSbWsQI9bNSzNc\/xCOQDJgFzfNNyj0\/3iNnz\/Ev4jOcDFQQxn"; s.async = true; s.referrerPolicy = 'no-referrer-when-downgrade'; l.parentNode.insertBefore(s, l); })({}) </script>`;
/** MissAV-type bottom live-cam widget (StripCash style), below related. */
export const AD_BOTTOM_CAM_HTML =
  process.env.NEXT_PUBLIC_AD_BOTTOM_CAM_HTML || "";
/** FreePorn.GG-type bottom 2×2 banner grid, below related, above footer. */
export const AD_BOTTOM_GRID_HTML =
  process.env.NEXT_PUBLIC_AD_BOTTOM_GRID_HTML || "";
export const AD_VAST_URL =
  process.env.NEXT_PUBLIC_AD_VAST_URL ||
  "https://amusedstudent.com/ddmWFMz.d/GWNQvrZ/GTUA/_e_mX9/u/ZAUAlWk/PyTJcI3gMgTMgD4JM/T/MuthNQzPcMxUOX";
/**
 * Fallback VAST (freepclone-vaoh.netlify.app zone 7718541, same owner):
 * pages.dev VAST zone 7718813 approved but returns 404 no-fill since
 * 2026-12-11; gate tries primary first, then this, so outstream +
 * Server 1 section shows. Remove once pages.dev zone fills.
 */
export const AD_VAST_FALLBACK_URL =
  process.env.NEXT_PUBLIC_AD_VAST_FALLBACK_URL ||
  "https://amusedstudent.com/dUmTFLz.dkGEN/v/ZjGPUX/QeXmM9Su/Z/UElJklPIT-cL3OMmTCgT1rNNDvEYtCNazGc/xgORDrUW0pN/Qt";
/** Hours between outstream gate shows per visitor (JavEnglish type). */
export const AD_VAST_COOLDOWN_HOURS = Number(
  process.env.NEXT_PUBLIC_AD_VAST_COOLDOWN_HOURS || "3"
);
/**
 * Foundation mode (ordered 2026-12-11): with no ad tags configured,
 * every placement is marked with a visible placeholder box so the
 * layout can be reviewed. No real ads. Set
 * NEXT_PUBLIC_AD_PLACEHOLDERS=off in Netlify to hide the markers
 * (slots with real tags always show the tag instead).
 */
export const AD_PLACEHOLDERS = !/^(off|false|0|no)$/i.test(
  process.env.NEXT_PUBLIC_AD_PLACEHOLDERS || "off"
);
