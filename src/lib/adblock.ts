// Master switch for the ad-blocking player system (the /api/player
// cleaning proxy + the sandbox cage on watch pages), controlled by
// the PLAYER_ADBLOCK_ON_OFF environment variable:
//
//   unset, "on", "true", "1"  -> system ON (default)
//   "off", "false", "0", "no" -> system OFF: every embed loads
//                                directly with no sandbox, exactly
//                                as it did before the feature existed.
//
// Set it in the Netlify dashboard (Site settings -> Environment
// variables) and redeploy for the change to take effect.
export function adBlockEnabled(): boolean {
  return !/^(0|false|off|no)$/i.test((process.env.PLAYER_ADBLOCK_ON_OFF || "").trim());
}
