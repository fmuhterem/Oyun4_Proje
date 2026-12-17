// Ad IDs are selected by the native Android build type; web development uses Google's test units.
const IS_DEV = import.meta.env.DEV;
const DEV_TEST_IDS = IS_DEV
  ? {
      interstitial: "ca-app-pub-3940256099942544/1033173712",
      rewarded: "ca-app-pub-3940256099942544/5224354917"
    }
  : {};

function getNativeAdConfig(){
  if (typeof window === "undefined") return null;
  const bridge = window.AndroidAdMobConfig;
  if (!bridge) return null;
  try {
    return {
      testMode: bridge.isTestMode(),
      appIdAndroid: bridge.getAppId(),
      interstitialAndroid: bridge.getInterstitialId(),
      rewardedAndroid: bridge.getRewardedId(),
      testDeviceId: bridge.getTestDeviceId()
    };
  } catch (error) {
    console.warn("[AdMob] Native build configuration is unavailable:", error);
    return null;
  }
}

function isTestBuild(){
  const native = getNativeAdConfig();
  return IS_DEV || !!(native && native.testMode);
}

export const ADMOB_CONFIG = {
  get useTestIds(){ return isTestBuild(); },
  tagForChildDirectedTreatment: false,
  tagForUnderAgeOfConsent: false,
  maxAdContentRating: "T",
  get test(){
    const native = getNativeAdConfig();
    return native && native.testMode
      ? { interstitial: native.interstitialAndroid, rewarded: native.rewardedAndroid }
      : DEV_TEST_IDS;
  },
  get live(){
    const native = getNativeAdConfig();
    return native && !native.testMode
      ? {
          appIdAndroid: native.appIdAndroid,
          interstitialAndroid: native.interstitialAndroid,
          rewardedAndroid: native.rewardedAndroid
        }
      : { appIdAndroid: "", interstitialAndroid: "", rewardedAndroid: "" };
  },
  get consent(){
    const native = getNativeAdConfig();
    const testMode = IS_DEV || !!(native && native.testMode);
    const testDeviceId = native && native.testMode ? native.testDeviceId : "";
    return {
      debugGeography: testMode ? 1 : 0,
      testDeviceIds: testDeviceId ? [testDeviceId] : []
    };
  },
  minLevelForInterstitial: 7,
  firstSessionGraceMs: 90_000,
  interstitialLevelGap: 3,
  interstitialCooldownMs: 65_000,
  rewardedImmunityMs: 150_000
};

export function getAdUnitId(kind){
  const native = getNativeAdConfig();
  if (native) return kind === "rewarded" ? native.rewardedAndroid : native.interstitialAndroid;
  return IS_DEV ? DEV_TEST_IDS[kind] || "" : "";
}
