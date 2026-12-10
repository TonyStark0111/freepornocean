// Master switch for the embed sandbox cage on watch pages (no popups,
// no top navigation), controlled by the PLAYER_ADBLOCK_ON_OFF
// environment variable:
//
//   unset, "on", "true", "1"  -> sandbox ON (default)
//   "off", "false", "0", "no" -> sandbox OFF: every embed loads
//                                directly with no sandbox, exactly
//                                as it did before the feature existed.
//
// Set it in the hosting dashboard (Cloudflare Pages or Netlify
// environment variables) and redeploy for the change to take effect.
export function adBlockEnabled(): boolean {
  return !/^(0|false|off|no)$/i.test((process.env.PLAYER_ADBLOCK_ON_OFF || "").trim());
}
