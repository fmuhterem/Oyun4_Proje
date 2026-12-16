// 📊 Central Firebase Analytics / Crashlytics / Remote Config bridge.
// Publisher-grade (Rollic / Lion / Voodoo) telemetry. Every call is wrapped in
// try/catch: on web, or on Android without google-services.json, everything
// silently no-ops and the game keeps running untouched.
import { Capacitor } from "@capacitor/core";
import { FirebaseAnalytics } from "@capacitor-firebase/analytics";
import { FirebaseCrashlytics } from "@capacitor-firebase/crashlytics";
import { FirebaseRemoteConfig } from "@capacitor-firebase/remote-config";

const native = typeof window !== "undefined" && Capacitor.isNativePlatform && Capacitor.isNativePlatform();

// ---------- Remote Config ----------
export const RC = {
  interstitialStartLevel: 7,   // levels 1..N-1 never show forced interstitials
  interstitialCooldownSec: 65, // minimum seconds between forced interstitials
  extraMovesCount: 5           // rescue / continue bonus moves
};
const RC_DEFAULTS = {
  interstitial_start_level: RC.interstitialStartLevel,
  interstitial_cooldown_sec: RC.interstitialCooldownSec,
  extra_moves_count: RC.extraMovesCount
};

async function safe(fn){ try{ return await fn(); }catch(e){ return null; } }

export const analytics = {
  ready: false,

  async init(){
    // 1) Remote Config: defaults → fetch → activate → pull into RC
    await safe(()=>FirebaseRemoteConfig.setSettings({ fetchTimeoutInSeconds: 10, minimumFetchIntervalInSeconds: 3600 }));
    await safe(()=>FirebaseRemoteConfig.setDefaults(RC_DEFAULTS));
    await safe(()=>FirebaseRemoteConfig.fetchAndActivate());
    const num = async (key, fallback) => {
      const r = await safe(()=>FirebaseRemoteConfig.getNumber({ key }));
      return (r && typeof r.value === "number" && r.value > 0) ? r.value : fallback;
    };
    RC.interstitialStartLevel  = await num("interstitial_start_level",  RC.interstitialStartLevel);
    RC.interstitialCooldownSec = await num("interstitial_cooldown_sec", RC.interstitialCooldownSec);
    RC.extraMovesCount         = await num("extra_moves_count",         RC.extraMovesCount);
    this.ready = true;
    if (typeof window !== "undefined") {
      window.addEventListener("pagehide", () => this.flush());
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") this.flush(); });
    }

    // 2) Crashlytics: custom keys + a boot breadcrumb
    await safe(()=>FirebaseCrashlytics.setUserId({ userId: "player" }));
    await safe(()=>FirebaseCrashlytics.log({ message: "boot: analytics ready" }));
  },

  // ---------- custom events (publisher-required funnel + local debug ring buffer) ----------
  // Item 8: batched native sends — queue up to 60s / 20 events, exponential backoff on failure, skip when offline
  _localLog: [],
  _queue: [],
  _queueTimer: null,
  _flushFails: 0,
  _scheduleFlush(ms){
    if (this._queueTimer) return;
    this._queueTimer = setTimeout(() => { this._queueTimer = null; this._flushQueue(); }, ms);
  },
  async _flushQueue(){
    if (this._queueTimer) { clearTimeout(this._queueTimer); this._queueTimer = null; }
    if (!native || !this._queue.length) { this._queue = []; return; }
    if (typeof navigator !== "undefined" && navigator.onLine === false) { this._scheduleFlush(30000); return; }
    const batch = this._queue.splice(0);
    let fail = 0;
    for (const e of batch) {
      const r = await safe(() => FirebaseAnalytics.logEvent({ name: e.name, params: e.params }));
      if (r === null) fail++;
    }
    this._flushFails = fail ? this._flushFails + 1 : 0;
    if (fail) this._scheduleFlush(Math.min(300000, 30000 * Math.pow(2, this._flushFails - 1)));
  },
  log(name, params = {}){
    const clean = {};
    for(const k in params){
      const v = params[k];
      if(typeof v === "number" || typeof v === "string" || typeof v === "boolean") clean[k] = v;
    }
    this._localLog.push({ ts: Date.now(), name, params: clean });
    if(this._localLog.length > 100) this._localLog.shift();
    if(typeof window !== "undefined") window.__analyticsLog = this._localLog;
    console.log(`[ANALYTICS] ${name}`, clean);
    if(!native) return;
    this._queue.push({ name, params: clean });
    if (this._queue.length >= 20) this._flushQueue();
    else this._scheduleFlush(60000);
  },
  flush(){ this._flushQueue(); },
  screen(name){ if(native) safe(()=>FirebaseAnalytics.setCurrentScreen({ screenName: name })); },
  crash(msg){ if(native) safe(()=>FirebaseCrashlytics.recordException({ message: String(msg) })); },
  breadcrumb(msg){ if(native) safe(()=>FirebaseCrashlytics.log({ message: String(msg) })); },
  setUser(id){ if(native) safe(()=>FirebaseCrashlytics.setUserId({ userId: String(id) })); }
};

// ---------- convenience event helpers ----------
export const ev = {
  levelStart(level, diff, skin){
    analytics.log("level_start", { level, difficulty: diff || "normal", dragon_skin: skin || "ruby" });
  },
  levelComplete(level, movesLeft, durationSec, stars, streak){
    analytics.log("level_complete", { level, moves_left: movesLeft, duration_sec: Math.round(durationSec || 0), stars, dragon_streak: streak || 0 });
  },
  levelFail(level, goalsLeft, reason){
    analytics.log("level_fail", { level, goals_left: goalsLeft ?? 0, reason: reason || "out_of_moves" });
  },
  boosterUsed(name, source){
    analytics.log("booster_used", { booster: name, source: source || "inventory" });
  },
  rewardedAd(placement){
    analytics.log("ad_rewarded_watched", { placement: placement || "unknown" });
  },
  interstitialShown(level){
    analytics.log("ad_interstitial_shown", { level });
  },
  iapAttempt(sku, price){
    analytics.log("iap_started", { sku, price: price || "" });
  },
  iapSuccess(sku, price){
    analytics.log("iap_completed", { sku, price: price || "" });
  },
  iapCancel(sku, reason = "cancelled"){
    analytics.log("iap_cancelled", { sku, reason });
  },
  offerShown(offerId, context = ""){
    analytics.log("offer_shown", { offer_id: offerId, context });
  },
  offerAccepted(offerId, method = "ad"){
    analytics.log("offer_accepted", { offer_id: offerId, method });
  },
  offerDeclined(offerId, reason = "user"){
    analytics.log("offer_declined", { offer_id: offerId, reason });
  },
  sessionQuitDifficulty(score, fillRatio, linesCleared){
    analytics.log("session_quit_difficulty", { score, fill_pct: Math.round((fillRatio || 0) * 100), lines: linesCleared || 0 });
  },
  memoryStart(level){
    analytics.log("memory_mode_start", { level });
  },
  memoryComplete(level, pairs, movesLeft){
    analytics.log("memory_mode_complete", { level, pairs, moves_left: movesLeft });
  },
  gameStart(){
    analytics.log("game_start", {});
  },
  lineClearRocket(lines, combo, score){
    analytics.log("line_clear_rocket", { lines, combo: combo || 1, score });
  },
  gameOver(score, best){
    analytics.log("game_over", { score, best });
  },
  dailyRewardClaimed(day, doubled = false){
    analytics.log("daily_reward_claimed", { day, doubled: !!doubled });
  },
  wheelSpun(sliceId, isAdSpin = false){
    analytics.log("wheel_spun", { slice_id: sliceId, is_ad_spin: !!isAdSpin });
  },
  wheelAdExtraSpin(adSpinsUsed){
    analytics.log("wheel_ad_extra_spin", { ad_spins_used: adSpinsUsed });
  },
  wheelGrandPrizeWon(){
    analytics.log("wheel_grand_prize_won", { reward: "24h_adfree" });
  }
};
