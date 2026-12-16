// 📊 Central Firebase Analytics / Crashlytics / Remote Config bridge.
// Publisher-grade (Rollic / Lion / Voodoo) telemetry. Every call is wrapped in
// try/catch: on web, or on Android without google-services.json, everything
// silently no-ops and the game keeps running untouched.
import { Capacitor } from "@capacitor/core";
import { FirebaseAnalytics } from "@capacitor-firebase/analytics";
import { FirebaseCrashlytics } from "@capacitor-firebase/crashlytics";
import { FirebaseRemoteConfig } from "@capacitor-firebase/remote-config";

const native = typeof window !== "undefined" && Capacitor.isNativePlatform && Capacitor.isNativePlatform();
// Debug builds NEVER send telemetry (keeps test data out of production dashboards) — console-only.
const IS_DEV = typeof import.meta !== "undefined" && import.meta.env && import.meta.env.DEV;
const COLLECTION_ENABLED = !IS_DEV;
// Events worth an immediate native send (DebugView-friendly funnel checkpoints)
const FLUSH_NOW_EVENTS = new Set([
  "game_start", "game_over", "new_record",
  "level_start", "level_complete", "level_fail",
  "rewarded_ad_started", "rewarded_ad_completed", "interstitial_shown",
  "iap_open", "iap_completed", "daily_reward_claimed", "wheel_spin", "chest_open",
  "quest_claimed"
]);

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
  _analyticsAllowed: true, // Google Consent Mode: analytics_storage — false in EEA after opt-out
  _lastCrashSig: "", _lastCrashAt: 0,

  // Map UMP result -> Firebase Consent Mode (analytics_storage, ad_storage, ad_user_data, ad_personalization)
  async applyUmpConsent(info){
    if(!native || !info) return;
    const canAds = info.canRequestAds !== false;
    const personalize = !!(info.status === "OBTAINED" || info.status === "NOT_REQUIRED") && canAds;
    this._analyticsAllowed = canAds; // no analytics collection when UMP says ads/consent fully denied
    const g = "GRANTED", d = "DENIED";
    await safe(()=>FirebaseAnalytics.setConsent({
      analyticsStorage: canAds ? g : d,
      adStorage: canAds ? g : d,
      adUserData: canAds ? g : d,
      adPersonalization: personalize ? g : d
    }));
  },

  // Uncaught JS errors -> Crashlytics non-fatals (deduped, no PII)
  _reportJsError(msg){
    const m = String(msg || "unknown").slice(0, 300);
    const now = Date.now();
    if(m === this._lastCrashSig && now - this._lastCrashAt < 60000) return;
    this._lastCrashSig = m; this._lastCrashAt = now;
    this.crash("js:" + m);
  },

  async init(){
    if(!COLLECTION_ENABLED){ this.ready = true; return; } // debug builds: console-only telemetry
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
      // Uncaught JS errors/rejections -> Crashlytics (index.html also buffers them in window.__errs)
      window.addEventListener("error", e => this._reportJsError(e && (e.message || (e.error && e.error.message))));
      window.addEventListener("unhandledrejection", e => this._reportJsError("rej:" + (e && e.reason && (e.reason.message || e.reason))));
      // Drain any errors captured before analytics init
      const errs = Array.isArray(window.__errs) ? window.__errs.splice(0) : [];
      errs.slice(0, 10).forEach(m => this._reportJsError(m));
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
    if(!native || !COLLECTION_ENABLED || !this._analyticsAllowed) return;
    this._queue.push({ name, params: clean });
    if (this._queue.length >= 20) this._flushQueue();
    // Funnel-critical events flush immediately so Firebase DebugView shows them in seconds,
    // not after the 60s batch window (everything else stays batched for battery).
    else if (FLUSH_NOW_EVENTS.has(name)) this._flushQueue();
    else this._scheduleFlush(60000);
  },
  flush(){ this._flushQueue(); },
  screen(name){ if(native && COLLECTION_ENABLED) safe(()=>FirebaseAnalytics.setCurrentScreen({ screenName: name })); },
  crash(msg){ if(native && COLLECTION_ENABLED) safe(()=>FirebaseCrashlytics.recordException({ message: String(msg) })); },
  breadcrumb(msg){ if(native && COLLECTION_ENABLED) safe(()=>FirebaseCrashlytics.log({ message: String(msg) })); },
  setUser(id){ if(native && COLLECTION_ENABLED) safe(()=>FirebaseCrashlytics.setUserId({ userId: String(id) })); }
};

// ---------- convenience event helpers (snake_case names per analytics spec) ----------
export const ev = {
  gameStart(mode){ analytics.log("game_start", { mode: mode || "endless" }); },
  gameOver(mode, score, best, lines, durationSec, moves, isRecord){
    analytics.log("game_over", { mode: mode || "endless", score, lines: lines || 0, duration_sec: Math.round(durationSec || 0), moves: moves || 0 });
    if (isRecord) analytics.log("new_record", { mode: mode || "endless", score });
  },
  levelStart(level){ analytics.log("level_start", { level }); },
  levelComplete(level, stars, moves){ analytics.log("level_complete", { level, stars: stars || 0, moves: moves || 0 }); },
  levelFail(level, moves, reason){ analytics.log("level_fail", { level, moves: moves || 0, reason: reason || "out_of_moves" }); },
  powerupUse(type, source){ analytics.log("powerup_use", { type, source: source || "inventory" }); },
  powerupEmptyOpen(type){ analytics.log("powerup_empty_open", { type }); },
  boosterUsed(name, source){ this.powerupUse(name, source); }, // legacy alias
  adOfferShown(placement){ analytics.log("ad_offer_shown", { placement: placement || "unknown" }); },
  adOfferAccepted(placement, method){ analytics.log("ad_offer_accepted", { placement: placement || "unknown", method: method || "ad" }); },
  adOfferDeclined(placement, reason){ analytics.log("ad_offer_declined", { placement: placement || "unknown", reason: reason || "user" }); },
  offerShown(offerId, context = ""){ this.adOfferShown(offerId + (context ? ":" + context : "")); }, // legacy alias
  offerAccepted(offerId, method = "ad"){ this.adOfferAccepted(offerId, method); },
  offerDeclined(offerId, reason = "user"){ this.adOfferDeclined(offerId, reason); },
  rewardedAdStarted(placement){ analytics.log("rewarded_ad_started", { placement: placement || "unknown" }); },
  rewardedAdCompleted(placement){ analytics.log("rewarded_ad_completed", { placement: placement || "unknown" }); },
  rewardedAd(placement){ this.rewardedAdCompleted(placement); }, // legacy alias
  interstitialShown(){ analytics.log("interstitial_shown", {}); },
  iapOpen(){ analytics.log("iap_open", {}); },
  iapStarted(productId, price){ analytics.log("iap_started", { product_id: productId, price: price || "" }); },
  iapCompleted(productId, price){ analytics.log("iap_completed", { product_id: productId, price: price || "" }); },
  iapCancelled(productId, reason = "cancelled"){ analytics.log("iap_cancelled", { product_id: productId, reason }); },
  iapAttempt(sku, price){ this.iapStarted(sku, price); },
  iapSuccess(sku, price){ this.iapCompleted(sku, price); },
  iapCancel(sku, reason = "cancelled"){ this.iapCancelled(sku, reason); },
  rentStarted(itemType, itemId){ analytics.log("rent_started", { item_type: itemType || "unknown", item_id: itemId || "" }); },
  skinSelected(skinId, kind){ analytics.log("skin_selected", { skin_id: skinId || "", kind: kind || "unknown" }); },
  dailyRewardClaimed(day, doubled = false){ analytics.log("daily_reward_claimed", { day, doubled: !!doubled }); },
  questClaimed(questId, gold, allDone = false){ analytics.log("quest_claimed", { quest_id: questId || "", gold: gold || 0, all_done: !!allDone }); },
  wheelSpin(rewardType, isAdSpin = false){ analytics.log("wheel_spin", { reward_type: rewardType || "unknown", is_ad_spin: !!isAdSpin }); },
  wheelSpun(sliceId, isAdSpin = false){ this.wheelSpin(sliceId, isAdSpin); }, // legacy alias
  wheelAdExtraSpin(adSpinsUsed){ analytics.log("wheel_spin", { reward_type: "ad_extra_spin", ad_spins_used: adSpinsUsed || 0 }); },
  wheelGrandPrizeWon(){ analytics.log("wheel_spin", { reward_type: "adfree24", grand: true }); },
  chestOpen(tier){ analytics.log("chest_open", { tier: tier || "unknown" }); },
  tutorialComplete(){ analytics.log("tutorial_complete", {}); },
  shareTap(){ analytics.log("share_tap", {}); },
  languageChange(lang){ analytics.log("language_change", { lang: lang || "" }); },
  quitPoint(score, fillPct, sessionSec){
    analytics.log("quit_point", { score: score || 0, fill_pct: Math.round((fillPct || 0) * 100), session_sec: Math.round(sessionSec || 0) });
  },
  sessionQuitDifficulty(score, fillRatio, linesCleared){
    this.quitPoint(score, fillRatio, 0);
    analytics.log("session_quit_difficulty", { score, fill_pct: Math.round((fillRatio || 0) * 100), lines: linesCleared || 0 });
  },
  memoryStart(level){ analytics.log("memory_mode_start", { level }); },
  memoryComplete(level, pairs, movesLeft){ analytics.log("memory_mode_complete", { level, pairs, moves_left: movesLeft }); },
  lineClearRocket(lines, combo, score){ analytics.log("line_clear_rocket", { lines, combo: combo || 1, score }); }
};
