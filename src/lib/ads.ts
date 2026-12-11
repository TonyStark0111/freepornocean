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
  `<script> (function(aww){ var d = document, s = d.createElement('script'), l = d.scripts[d.scripts.length - 1]; s.settings = aww || {}; s.src = "\/\/palebank.com\/b.XjVWsrd\/G\/lW0\/YcWecI\/Me_mM9\/uPZqUwlFkeP-TucT3vM\/j\/A\/5yN\/DhUat\/NSj\/YQ2\/N\/T\/Ib0AMgQy"; s.async = true; s.referrerPolicy = 'no-referrer-when-downgrade'; l.parentNode.insertBefore(s, l); })({}) </script>`;
export const AD_POPUNDER_HTML =
  process.env.NEXT_PUBLIC_AD_POPUNDER_HTML ||
  `<script> (function(qf){ var d = document, s = d.createElement('script'), l = d.scripts[d.scripts.length - 1]; s.settings = qf || {}; s.src = "\/\/palebank.com\/b.XFVls\/ddG\/ly0eYOWKcF\/je\/mN9\/u-ZoU\/lskWPITicP3CM\/jrAv5mNJDhUqt\/Ndj\/YI2bN_TYQz4TMvQa"; s.async = true; s.referrerPolicy = 'no-referrer-when-downgrade'; l.parentNode.insertBefore(s, l); })({}) </script>`;
/** MissAV-type bottom live-cam widget (StripCash style), below related. */
export const AD_BOTTOM_CAM_HTML =
  process.env.NEXT_PUBLIC_AD_BOTTOM_CAM_HTML || "";
/** FreePorn.GG-type bottom 2×2 banner grid, below related, above footer. */
export const AD_BOTTOM_GRID_HTML =
  process.env.NEXT_PUBLIC_AD_BOTTOM_GRID_HTML || "";
export const AD_VAST_URL =
  process.env.NEXT_PUBLIC_AD_VAST_URL ||
  "https://amusedstudent.com/dFm.FCzwdeGGN/vyZ/GtUl/We-mv9OurZRUblyk/P/T/cA3TMlTbg/4eMiTwMptmN/zicZx/Os";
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
