// Centralized AdMob configuration with D1 retention protection & rewarded immunity.
export const ADMOB_CONFIG = {
  // Development safety: ALWAYS keep useTestIds=true during dev/testing (never click live ads!)
  useTestIds: true,
  test: {
    interstitial: "ca-app-pub-3940256099942544/1033173712",
    rewarded:     "ca-app-pub-3940256099942544/5224354917"
  },
  live: {
    appIdAndroid:        "ca-app-pub-1981864744211677~8530915374",
    interstitialAndroid: "ca-app-pub-1981864744211677/8858218435",
    rewardedAndroid:     "ca-app-pub-1981864744211677/5142334703"
  },
  // D1-protected smart ad pacing
  minLevelForInterstitial: 7,       // Levels 1..6: ZERO forced interstitial ads
  firstSessionGraceMs: 90_000,      // first 90 seconds of a session: no forced interstitial
  interstitialLevelGap: 3,          // Show at most once every 2-3 levels
  interstitialCooldownMs: 65_000,   // Minimum 65s between forced interstitials
  rewardedImmunityMs: 150_000       // 2.5 minutes immunity after voluntarily watching a rewarded ad
};

export function getAdUnitId(kind){
  if (ADMOB_CONFIG.useTestIds) return ADMOB_CONFIG.test[kind];
  return kind === "rewarded" ? ADMOB_CONFIG.live.rewardedAndroid : ADMOB_CONFIG.live.interstitialAndroid;
}
