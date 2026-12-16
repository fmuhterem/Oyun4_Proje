// Centralized AdMob configuration with strict Debug/Release separation, UMP/NPA & 13+ content policy flags.
import PROD_IDS from "./admob_prod.json";

const IS_DEV = typeof import.meta !== "undefined" && import.meta.env && import.meta.env.DEV;
// Test IDs are ALWAYS enforced in DEV builds, or until `useProductionIds: true` is flipped in src/admob_prod.json for Play Store release!
const USE_TEST_IDS = IS_DEV || !PROD_IDS.useProductionIds;

export const ADMOB_CONFIG = {
  useTestIds: USE_TEST_IDS,
  // Google Play / AdMob 13+ target audience (NOT child-directed)
  tagForChildDirectedTreatment: false,
  tagForUnderAgeOfConsent: false,
  maxAdContentRating: "T",
  test: {
    interstitial: "ca-app-pub-3940256099942544/1033173712",
    rewarded:     "ca-app-pub-3940256099942544/5224354917"
  },
  live: {
    appIdAndroid:        PROD_IDS.androidAppId,
    interstitialAndroid: PROD_IDS.interstitialAndroid,
    rewardedAndroid:     PROD_IDS.rewardedAndroid
  },
  consent: {
    // UMP debug geography: EEA simulation ON while test IDs are in use (auto-disabled for production IDs)
    debugGeography: USE_TEST_IDS ? 1 : 0, // AdmobConsentDebugGeography.EEA
    // Hashed test-device IDs (from logcat "Use RequestConfiguration.Builder.setTestDeviceIds..."):
    testDeviceIds: ["B3B6D538E94DDC659EDF0AE4F6369769"] // Huawei P30 Lite (MAR-LX1A)
  },
  minLevelForInterstitial: 7,
  firstSessionGraceMs: 90_000,
  interstitialLevelGap: 3,
  interstitialCooldownMs: 65_000,
  rewardedImmunityMs: 150_000
};

export function getAdUnitId(kind){
  if (ADMOB_CONFIG.useTestIds) return ADMOB_CONFIG.test[kind];
  return kind === "rewarded" ? ADMOB_CONFIG.live.rewardedAndroid : ADMOB_CONFIG.live.interstitialAndroid;
}
