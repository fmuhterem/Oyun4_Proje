// Persistent save state + Economy Engine (economy.json) + Google Play Billing (IAP) & AdMob.
import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { LANGS, setLang, getLang } from "./i18n.js";
import { IAP_PRODUCTS, signReceipt } from "./iap_config.js";
import { ADMOB_CONFIG, getAdUnitId } from "./admob_config.js";
import { analytics, ev, RC } from "./analytics.js";
import { GAME_CONFIG } from "./game_config.js";
import ECONOMY from "./economy.json";
import BOARDS_DATA from "./boards.json";
export { IAP_PRODUCTS, ECONOMY };
export const BOARD_DEFS = BOARDS_DATA.boards || [];

export const BOOSTER_IDS = ["hammer", "undo", "rotate", "refresh", "dragonFire", "dragonClaw"];

export const DRAGON_SKINS = [
  { id: "ruby",     nameTr: "Yakut Ejderha",    nameEn: "Ruby Dragon",     swatch: "#e6192e", free: true },
  { id: "sapphire", nameTr: "Safir Buz",        nameEn: "Sapphire Ice",    swatch: "#0066ff", free: false },
  { id: "emerald",  nameTr: "Zümrüt Orman",     nameEn: "Emerald Forest",  swatch: "#00b84d", free: false },
  { id: "gold",     nameTr: "Altın Ejderha",    nameEn: "Golden Dragon",   swatch: "#ffb800", free: false },
  { id: "cosmic",   nameTr: "Kozmik Ejderha",   nameEn: "Cosmic Dragon",   swatch: "#9d17eb", free: false }
];

export const save = {
  unlockedLevel: 1,
  stars: {},
  claimedChests: {},
  gold: 200,
  boosters: { ...ECONOMY.boosterStartCharges },
  village: [],
  piggyFilled: false,
  piggyGold: 0,
  bestScore: 0,
  blockSkin: "classic",
  rentedBlockSkin: null,
  ownedBlockSkins: ["classic"],
  skinVouchers: 0,
  vip: false,
  starterBought: false,
  unlimitedUntil: 0,
  lastVipGiftDay: "",
  receipts: [],
  sound: true,
  music: true,
  sfxVol: 0.7,
  musicVol: 0.7,
  haptics: true,
  lives: 5,
  nextLifeAt: 0,
  lang: GAME_CONFIG.defaultLang || "tr",
  lastInterstitialAt: 0,
  levelsSinceAd: 0,
  endlessDeathsSinceAd: 0,
  adImmunityUntil: 0,
  rewardedShield: false,
  winStreak: 0,
  ownedSkins: ["ruby"],
  activeSkin: "ruby",
  rentedSkin: null,
  bgTheme: {
    selected: "ejderha_dagi_magarasi",
    owned: ["ejderha_dagi_magarasi", "varsayilan_acik_mavi"],
    bgAll: false,
    rent: {},
    _clockFloor: 0
  },
  sessionStartAt: 0,
  dragonPass: false,
  dragonPassClaims: [],
  wheelDay: "",
  noAds: false,
  boardTheme: { selected: "gold_classic", owned: ["gold_classic"], all: false },
  rent: { day: "", counts: {}, items: {} },
  consecLoss: { level: 0, count: 0 },
  gamesPlayed: 0,
  sessionsCount: 0,
  hasPurchased: false,
  // Economy daily tracking (anti-clock-rollback protected; ZERO gold booster purchases!)
  _clockFloor: 0,
  _econDay: "",
  dailyLoginDay: "",
  streakDay: 0,           // 0..6 index of last claimed day; soft-steps back by 1 if a day is missed
  streakLastClaimDay: "", // YYYY-MM-DD
  streakDoubleDay: "",    // YYYY-MM-DD (optional x2 via rewarded ad, max 1/day)
  wheelFreeDay: "",       // YYYY-MM-DD
  wheelAdSpinsToday: 0,
  lastGrandPrizeAt: 0,    // ms timestamp (max 1/week)
  adFreeUntil: 0,         // ms timestamp (24h no interstitial ads from Grand Prize)
  freeBoostersToday: {},  // per booster free daily cap (max 2/day from streak+wheel+combo)
  adBoosterCountsToday: {},
  dailyBonusDay: "",
  dailyChestDay: "",
  gameMode: "endless",
  evo: { stage: 0, xp: 0, totalLines: 0 },
  // Item 3: Local-only Dragon House name (NEVER sent over network!)
  dragonHouseName: "",
  // Item 5: Gold Cosmetic Sinks (ZERO boosters!)
  houseDecorOwned: [],
  houseDecorEquipped: [],
  dragonAccOwned: [],
  dragonAccEquipped: "none",
  fxPacksOwned: [],
  favoriteFx: [],
  profileFramesOwned: [],
  profileFrameEquipped: "none",
  badgesOwned: [],
  badgeEquipped: "none",
  // Item 6: Mystery Chest pity counter
  chestPity: 0,
  // Item 10: Map-free Levels Mode
  levelModeLevel: 1,
  levelsCompletedCount: 0,
  shareRewardDay: ""
};

export const EVO_STAGES = [
  { stage: 0, icon: "🥚", nameTr: "Ejderha Yumurtası", nameEn: "Dragon Egg",     needXp: 0,   nextXp: 30,  scale: 0.78, rewardGold: 0 },
  { stage: 1, icon: "🐣", nameTr: "Yavru Ejderha",     nameEn: "Baby Dragon",    needXp: 30,  nextXp: 100, scale: 0.66, rewardGold: 100 },
  { stage: 2, icon: "🦎", nameTr: "Genç Ejderha",      nameEn: "Young Dragon",   needXp: 100, nextXp: 240, scale: 0.82, rewardGold: 200 },
  { stage: 3, icon: "🐉", nameTr: "Alev Ejderhası",    nameEn: "Blaze Dragon",   needXp: 240, nextXp: 480, scale: 0.96, rewardGold: 350 },
  { stage: 4, icon: "👑", nameTr: "Kral Ejderha",      nameEn: "Emperor Dragon", needXp: 480, nextXp: 480, scale: 1.12, rewardGold: 600 }
];

export function ensureEvo(){
  if (!save.evo) save.evo = { stage: 0, xp: 0, totalLines: 0, bestStage: 0 };
  return save.evo;
}
// Evolution Mode ALWAYS starts each run as a Dragon Egg (stage 0) and evolves live during the run!
export function resetRunEvo(){
  const e = ensureEvo();
  e.bestStage = Math.max(e.bestStage || 0, e.stage || 0);
  e.stage = 0;
  e.xp = 0;
  persist();
  return e;
}
export function feedDragonEvo(linesCleared, isCombo = false){
  const e = ensureEvo();
  const prevStage = e.stage;
  const xpGained = linesCleared * 10 + (isCombo ? 8 : 0);
  e.xp += xpGained;
  e.totalLines += linesCleared;
  let leveledUp = false;
  while (e.stage < EVO_STAGES.length - 1 && e.xp >= EVO_STAGES[e.stage].nextXp) {
    e.stage++;
    leveledUp = true;
    e.bestStage = Math.max(e.bestStage || 0, e.stage);
    save.gold += EVO_STAGES[e.stage].rewardGold;
  }
  persist();
  return { leveledUp, prevStage, newStage: e.stage, xpGained, info: EVO_STAGES[e.stage] };
}
// Small honest reward for sharing score from Game Over (1x/day)
export function claimShareReward(){
  const today = secureLocalDay();
  if (save.shareRewardDay === today) return { ok: false, gold: 0, already: true };
  const g = ECONOMY.shareRewardGold || 25;
  save.shareRewardDay = today;
  save.gold += g;
  persist(true);
  return { ok: true, gold: g };
}

// ---------------- Item 1: Crash-Safe Persistent SaveManager ----------------
// Envelope: { v:schema, c:FNV1a(payload), p:"<json>" } stored under KEY (+ KEY_BAK previous-good copy).
// Native: Capacitor Preferences (survives localStorage wipes). Web/dev: localStorage fallback.
// First launch migrates legacy localStorage data into Preferences automatically.
const KEY = "drakoblock_save_v2";
const KEY_BAK = KEY + "_bak";
const LEGACY_KEY = "gumballfarm_save_legacy";
const LS_KEY = "drakoblock_save_v1";
const SCHEMA_VERSION = 2;
const _isNative = typeof window !== "undefined" && !!(Capacitor.isNativePlatform && Capacitor.isNativePlatform());

function _cksum(s){
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return ("0000000" + h.toString(16)).slice(-8);
}
function _pack(d){
  const p = JSON.stringify(d);
  return JSON.stringify({ v: SCHEMA_VERSION, c: _cksum(p), p });
}
function _unpack(raw){
  try{
    const e = JSON.parse(raw);
    if (!e || e.v !== SCHEMA_VERSION || typeof e.p !== "string") return null;
    if (_cksum(e.p) !== e.c) return null;
    const d = JSON.parse(e.p);
    return (d && typeof d === "object") ? d : null;
  }catch(_){ return null; }
}
async function _prefGet(k){
  if (_isNative){
    try{ const r = await Preferences.get({ key: k }); if (r && r.value != null) return r.value; }catch(_){}
  }
  try{ return localStorage.getItem(k); }catch(_){ return null; }
}
async function _prefSet(k, v){
  if (_isNative){
    try{ await Preferences.set({ key: k, value: v }); return; }catch(_){}
  }
  try{ localStorage.setItem(k, v); }catch(_){}
}
async function _prefRemove(k){
  if (_isNative){
    try{ await Preferences.remove({ key: k }); }catch(_){}
  }
  try{ localStorage.removeItem(k); }catch(_){}
}

let _persistTimer = null;
let _writeChain = Promise.resolve();
let _lastGoodRaw = null;
// Serialize once, checksum, then write PRIMARY + rotate BACKUP (previous good) —
// a kill mid-write can never lose the last good snapshot.
function flushPersist(){
  if (_persistTimer){ clearTimeout(_persistTimer); _persistTimer = null; }
  // Never run heavy JSON serialization + Android Preferences bridge mid-explosion!
  if (typeof window !== "undefined" && window.__vfxBusy && !document.hidden) {
    _persistTimer = setTimeout(flushPersist, 450);
    return;
  }
  save.lang = getLang();
  let raw = null;
  try{ raw = _pack(save); }catch(_){ return; }
  const prev = _lastGoodRaw, next = raw;
  _lastGoodRaw = next;
  _writeChain = _writeChain.then(async () => {
    try{
      if (prev != null) await _prefSet(KEY_BAK, prev);
      await _prefSet(KEY, next);
    }catch(_){}
  });
}
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", flushPersist);
  window.addEventListener("beforeunload", flushPersist);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushPersist(); });
}
export function persist(immediate = false){
  save.lang = getLang();
  if (immediate){ flushPersist(); return; }
  if (_persistTimer) clearTimeout(_persistTimer);
  _persistTimer = setTimeout(flushPersist, 1200); // 1.2s debounce — zero mid-play Android bridge hitches
}

export async function load(){
  let data = null;
  const raw = await _prefGet(KEY);
  if (raw) data = _unpack(raw);
  if (!data){
    const bak = await _prefGet(KEY_BAK);
    if (bak) data = _unpack(bak);
  }
  if (!data){
    // First-run migration: legacy localStorage -> Preferences (native) or same keys (web)
    try{
      const lr = localStorage.getItem(LS_KEY) || localStorage.getItem(LEGACY_KEY);
      if (lr){
        const d = JSON.parse(lr);
        if (d && typeof d === "object"){
          data = d;
          const packed = _pack(d);
          await _prefSet(KEY, packed);
          await _prefSet(KEY_BAK, packed);
          _lastGoodRaw = packed;
        }
      }
    }catch(_){}
  }
  if (data) Object.assign(save, data);
  for (const [volumeKey, enabledKey] of [["sfxVol", "sound"], ["musicVol", "music"]]) {
    const volume = save[volumeKey];
    if (!Number.isFinite(volume) || volume < 0 || volume > 1 || (volume === 0 && save[enabledKey] !== false)) {
      save[volumeKey] = 0.7;
    }
  }
  // Defensive: a torn/corrupt mid-run snapshot must never brick the boot
  if (save.run && (!save.run.snap || !Array.isArray(save.run.snap.grid) || !Array.isArray(save.run.snap.tray))) save.run = null;
  if (!save.run) delete save.run;
  _lastGoodRaw = (await _prefGet(KEY)) || _lastGoodRaw;
  // Auto-detect device language if user has not explicitly chosen one yet (Item 4)
  setLang(save.lang && LANGS.includes(save.lang) ? save.lang : "");
  save.sessionStartAt = Date.now();
  save.sessionsCount = (save.sessionsCount || 0) + 1;
  if (!save.boosters) save.boosters = { ...ECONOMY.boosterStartCharges };
  for (const id of BOOSTER_IDS) {
    if (save.boosters[id] === undefined) save.boosters[id] = ECONOMY.boosterStartCharges[id] ?? 1;
  }
  if (!save.adBoosterCountsToday || typeof save.adBoosterCountsToday !== "object") save.adBoosterCountsToday = {};
  if (!save.freeBoostersToday || typeof save.freeBoostersToday !== "object") save.freeBoostersToday = {};
  if (typeof save.skinVouchers !== "number") save.skinVouchers = 0;
  if (typeof save.streakDay !== "number") save.streakDay = 0;
  if (typeof save.wheelAdSpinsToday !== "number") save.wheelAdSpinsToday = 0;
  syncEconomyDay();
  persist(true);
}
export function resetSave(){
  _prefRemove(KEY); _prefRemove(KEY_BAK); _prefRemove(LS_KEY); _prefRemove(LEGACY_KEY);
  _lastGoodRaw = null;
  Object.assign(save, {
    unlockedLevel:1, stars:{}, claimedChests:{}, gold:200,
    boosters:{ ...ECONOMY.boosterStartCharges }, village:[], piggyFilled:false,
    piggyGold:0, vip:false, starterBought:false, unlimitedUntil:0, lastVipGiftDay:"",
    bestScore:0, blockSkin:"classic", rentedBlockSkin:null, ownedBlockSkins:["classic"], skinVouchers:0,
    receipts:[], sound:true, music:true, sfxVol:0.7, musicVol:0.7, haptics:true, lives:5, nextLifeAt:0, lang:GAME_CONFIG.defaultLang || "tr",
    lastInterstitialAt:0, levelsSinceAd:0, endlessDeathsSinceAd:0, adImmunityUntil:0, rewardedShield:false, winStreak:0,
    ownedSkins:["ruby"], activeSkin:"ruby", rentedSkin:null,
    bgTheme:{selected:"ejderha_dagi_magarasi",owned:["ejderha_dagi_magarasi","varsayilan_acik_mavi"],bgAll:false,rent:{},_clockFloor:0},
    dragonPass:false, dragonPassClaims:[], wheelDay:"", noAds:false, consecLoss:{level:0,count:0},
    _clockFloor:0, _econDay:"", dailyLoginDay:"", streakDay:0, streakLastClaimDay:"", streakDoubleDay:"",
    wheelFreeDay:"", wheelAdSpinsToday:0, lastGrandPrizeAt:0, adFreeUntil:0, freeBoostersToday:{},
    adBoosterCountsToday:{},
    dailyBonusDay:"", dailyChestDay:"", hasPurchased:false, gamesPlayed:0, sessionsCount:1, run:null,
    featureEarnedToday: {},
    boardTheme:{selected:"gold_classic",owned:["gold_classic"],all:false}, rent:{day:"",counts:{},items:{}}
  });
  setLang(GAME_CONFIG.defaultLang || "tr"); persist(true);
}
export function getActiveSkin(){
  if(save.rentedSkin && rentInfo("dragon", save.rentedSkin).active) return save.rentedSkin;
  if(save.activeSkin && isSkinOwned(save.activeSkin)) return save.activeSkin;
  return save.vip ? "gold" : "ruby";
}
export function isSkinPermOwned(id){
  if(id === "ruby") return true;
  if(id === "gold" && save.vip) return true;
  if(id === "crystal" && save.dragonPass && (save.dragonPassClaims||[]).includes(20)) return true;
  return Array.isArray(save.ownedSkins) && save.ownedSkins.includes(id);
}
export function isSkinOwned(id){
  if(isSkinPermOwned(id)) return true;
  if(rentInfo("dragon", id).active) return true; // active timed rental counts as usable
  return false;
}
export function unlockSkin(id){
  if(!Array.isArray(save.ownedSkins)) save.ownedSkins = ["ruby"];
  if(!save.ownedSkins.includes(id)) save.ownedSkins.push(id);
  save.activeSkin = id;
  save.rentedSkin = null;
  persist();
}
export function selectSkin(id){
  if(!isSkinOwned(id)) return false;
  save.activeSkin = id;
  save.rentedSkin = null;
  persist();
  ev.skinSelected && ev.skinSelected(id, "dragon");
  return true;
}
export function rentSkin(id){
  const r = rentItem("dragon", id);
  if(!r.ok) return r;
  save.rentedSkin = id;
  persist();
  return r;
}
export function clearRentedSkin(){
  if(save.rentedSkin && !rentInfo("dragon", save.rentedSkin).active){ save.rentedSkin = null; persist(); }
}

// ---------- Anti-Clock-Rollback + Daily Economy Reset (Item 4) ----------
function localDayKey(ms){
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
export function isClockTampered(){
  const floor = Math.max(save._clockFloor || 0, (save.bgTheme && save.bgTheme._clockFloor) || 0);
  // Allow up to 2 minutes of normal NTP drift; rollback > 2 min triggers anti-tamper guard!
  return floor > 0 && Date.now() < floor - 120_000;
}
export function nowSecure(){
  if(!save.bgTheme) save.bgTheme = { selected:"ejderha_dagi_magarasi", owned:["ejderha_dagi_magarasi","varsayilan_acik_mavi"], bgAll:false, rent:{}, _clockFloor:0 };
  const n = Date.now();
  const floor = Math.max(save._clockFloor || 0, save.bgTheme._clockFloor || 0);
  if(n > floor){
    save._clockFloor = n;
    save.bgTheme._clockFloor = n;
  }
  return Math.max(n, floor);
}
export function secureLocalDay(){
  return localDayKey(nowSecure());
}
export function syncEconomyDay(){
  if (isClockTampered()) return false;
  const today = secureLocalDay();
  if (save._econDay !== today && today > (save._econDay || "")) {
    save._econDay = today;
    save.adBoosterCountsToday = {};
    save.freeBoostersToday = {};
    save.featureEarnedToday = {};
    save.wheelAdSpinsToday = 0;
    persist();
  }
  return true;
}

// Item 4: idempotent grant — same key within dedupe window is rejected (double-callback / double-tap guard)
export function grantOnce(key){
  const w = (ECONOMY.rewardedAds && ECONOMY.rewardedAds.grantDedupeMs) || 10000;
  const now = Date.now();
  if (!Array.isArray(save._grantLog)) save._grantLog = [];
  save._grantLog = save._grantLog.filter(g => now - g.t < w);
  if (save._grantLog.some(g => g.k === key)) return false;
  save._grantLog.push({ k: key, t: now });
  return true;
}
// Shared daily counter across all free booster sources.
function dailyFeatureCapLeft(){
  const cap = (ECONOMY.rewardedAds && ECONOMY.rewardedAds.dailyFeatureCapAllSources) || 12;
  if (!save.featureEarnedToday) save.featureEarnedToday = {};
  const earned = Object.values(save.featureEarnedToday).reduce((sum, n) =>
    sum + (Number.isFinite(n) ? Math.max(0, n) : 0), 0);
  return Math.max(0, cap - earned);
}
function noteFeatureEarned(id, n){
  if (!save.featureEarnedToday) save.featureEarnedToday = {};
  save.featureEarnedToday[id] = (save.featureEarnedToday[id] || 0) + n;
}
// Per-booster and global daily free caps; overflow converts to the configured fallback gold.
export function addFreeBoosterCapped(boosterId, count = 1){
  syncEconomyDay();
  const cap = ECONOMY.freeDailyBoosterCapPerType || 2;
  if (!save.freeBoostersToday) save.freeBoostersToday = {};
  const used = save.freeBoostersToday[boosterId] || 0;
  const grant = Math.max(0, Math.min(count, cap - used, dailyFeatureCapLeft()));
  const overflow = count - grant;
  if (grant > 0) {
    save.freeBoostersToday[boosterId] = used + grant;
    noteFeatureEarned(boosterId, grant);
    addBooster(boosterId, grant);
  }
  let fallbackGold = 0;
  if (overflow > 0) {
    fallbackGold = overflow * (ECONOMY.wheel?.capFallbackGold || 60);
    addGold(fallbackGold);
  }
  persist();
  return { granted: grant, fallbackGold };
}

function dayDiff(fromDayStr, toDayStr){
  if (!fromDayStr || !toDayStr) return 0;
  const a = new Date(fromDayStr + "T00:00:00Z").getTime();
  const b = new Date(toDayStr + "T00:00:00Z").getTime();
  return Math.round((b - a) / 86_400_000);
}

// ---------- Item 2a: 7-Day Soft Streak (never resets to 0 on missed day — steps back by 1!) ----------
export function getDailyStreakState(){
  if (isClockTampered()) {
    return { ready: false, clockError: true, currentIdx: 0, claimedToday: false, canDoubleToday: false, rewards: ECONOMY.dailyStreakRewards || [] };
  }
  syncEconomyDay();
  const today = secureLocalDay();
  const rewards = ECONOMY.dailyStreakRewards || [];
  const last = save.streakLastClaimDay || "";
  const claimedToday = last === today;
  let nextIdx = save.streakDay || 0;
  if (!claimedToday && last) {
    const gap = dayDiff(last, today);
    if (gap === 1) {
      // Consecutive day -> advance (wraps 7 -> 0)
      nextIdx = ((save.streakDay || 0) + 1) % rewards.length;
    } else if (gap > 1) {
      // Soft streak: step back 1 day instead of harsh full reset!
      nextIdx = Math.max(0, (save.streakDay || 0) - 1);
    }
  }
  if (!last) nextIdx = 0;
  return {
    ready: !claimedToday,
    clockError: false,
    currentIdx: nextIdx,
    claimedToday,
    canDoubleToday: claimedToday && save.streakDoubleDay !== today,
    rewards
  };
}

function applyStreakRewardPayload(rew){
  const summary = { gold: 0, boosters: {}, vouchers: 0, fallbackGold: 0 };
  if (rew.gold) { addGold(rew.gold); summary.gold += rew.gold; }
  if (rew.boosters) {
    for (const k in rew.boosters) {
      const res = addFreeBoosterCapped(k, rew.boosters[k]);
      if (res.granted > 0) summary.boosters[k] = (summary.boosters[k] || 0) + res.granted;
      summary.fallbackGold += res.fallbackGold;
    }
  }
  if (rew.vouchers) {
    save.skinVouchers = (save.skinVouchers || 0) + rew.vouchers;
    summary.vouchers += rew.vouchers;
  }
  persist(true);
  return summary;
}

export function claimDailyStreak(){
  if (!grantOnce("streak-claim-" + secureLocalDay())) return { ok: false, reason: "dup" };
  const st = getDailyStreakState();
  if (st.clockError) return { ok: false, reason: "clock" };
  if (!st.ready) return { ok: false, reason: "already" };
  const rew = st.rewards[st.currentIdx];
  if (!rew) return { ok: false, reason: "empty" };
  save.streakDay = st.currentIdx;
  save.streakLastClaimDay = secureLocalDay();
  save.dailyLoginDay = save.streakLastClaimDay;
  const summary = applyStreakRewardPayload(rew);
  ev.dailyRewardClaimed(rew.day, false);
  return { ok: true, day: rew.day, reward: rew, summary };
}

export function doubleDailyStreakWithAd(){
  if (!grantOnce("streak-x2-" + secureLocalDay())) return { ok: false, reason: "dup" };
  const st = getDailyStreakState();
  if (st.clockError) return { ok: false, reason: "clock" };
  if (!st.canDoubleToday) return { ok: false, reason: "already" };
  const rew = st.rewards[save.streakDay || 0];
  if (!rew) return { ok: false, reason: "empty" };
  save.streakDoubleDay = secureLocalDay();
  const summary = applyStreakRewardPayload(rew);
  ev.dailyRewardClaimed(rew.day, true);
  return { ok: true, day: rew.day, reward: rew, summary };
}

// Backwards-compatible helpers (now backed by 7-day Streak + Wheel ready status!)
export function canClaimDailyLogin(){
  return getDailyStreakState().ready;
}
export function hasAnyDailyNotification(){
  return getDailyStreakState().ready || getWheelState().freeAvailable || hasAnyQuestNotification();
}
export function claimDailyLoginReward(){
  return claimDailyStreak();
}

// Re-ask POST_NOTIFICATIONS permission at most once every 3 days if the user denied it (Android 13+)
export function maybeAskNotificationPermission(){
  try{
    const N = (typeof window !== "undefined") ? window.AndroidNotify : null;
    if(!N || typeof N.hasPermission !== "function" || typeof N.requestPermission !== "function") return;
    if(N.hasPermission()) return;
    const KEY = "drakoblock_notif_ask_v1";
    const last = +(localStorage.getItem(KEY) || 0);
    if(Date.now() - last < 3 * 86400000) return;
    localStorage.setItem(KEY, String(Date.now()));
    N.requestPermission();
  }catch(_){}
}

// ---------- Daily Quests (D1/D7 retention driver: 3 rotating tasks/day + all-clear bonus) ----------
const DAILY_QUEST_DEFS = [
  { id: "clearLines",  icon: "🚀", metric: "lines",    target: 12,   gold: 60, nameKey: "questClearLines",  subKey: "questClearLinesSub" },
  { id: "playGames",   icon: "🎮", metric: "games",    target: 3,    gold: 45, nameKey: "questPlayGames",   subKey: "questPlayGamesSub" },
  { id: "useBoosters", icon: "⚡", metric: "boosters", target: 3,    gold: 55, nameKey: "questUseBoosters", subKey: "questUseBoostersSub" },
  { id: "reachScore",  icon: "🏆", metric: "score",    target: 3000, gold: 80, nameKey: "questReachScore",  subKey: "questReachScoreSub" },
  { id: "levelClears", icon: "🎯", metric: "levels",   target: 2,    gold: 75, nameKey: "questLevelClears", subKey: "questLevelClearsSub" }
];
const QUESTS_PER_DAY = 3;
const QUEST_ALL_BONUS_GOLD = 120;

function _questState(){
  syncEconomyDay();
  const today = secureLocalDay();
  if (!save.dailyQuests || save.dailyQuests.day !== today) {
    save.dailyQuests = { day: today, prog: {}, done: {}, claimed: {}, bonusClaimed: false };
  }
  const st = save.dailyQuests;
  if (!st.prog) st.prog = {};
  if (!st.done) st.done = {};
  if (!st.claimed) st.claimed = {};
  return st;
}
function _todaysQuests(){
  const st = _questState();
  const dayNum = parseInt(String(st.day).replace(/-/g, ""), 10) || 0;
  const start = dayNum % DAILY_QUEST_DEFS.length;
  const out = [];
  for (let i = 0; i < QUESTS_PER_DAY; i++) out.push(DAILY_QUEST_DEFS[(start + i) % DAILY_QUEST_DEFS.length]);
  return out;
}
export function getDailyQuests(){
  if (isClockTampered()) return { clockError: true, quests: [], doneCount: 0, allClaimed: false, bonusClaimed: false, bonusGold: QUEST_ALL_BONUS_GOLD };
  const st = _questState();
  const quests = _todaysQuests().map(d => {
    const prog = Math.min(d.target, st.prog[d.id] || 0);
    return { ...d, prog, done: !!st.done[d.id] || prog >= d.target, claimed: !!st.claimed[d.id] };
  });
  const doneCount = quests.filter(q => q.done).length;
  const allClaimed = quests.every(q => q.claimed);
  return { clockError: false, quests, doneCount, allClaimed, bonusClaimed: !!st.bonusClaimed, bonusGold: QUEST_ALL_BONUS_GOLD };
}
// Cumulative metrics (lines cleared, games finished, boosters used, levels cleared)
export function questProgress(metric, amount = 1){
  if (isClockTampered() || amount <= 0) return;
  const st = _questState();
  let changed = false;
  for (const d of _todaysQuests()) {
    if (d.metric !== metric || st.done[d.id] || st.claimed[d.id]) continue;
    st.prog[d.id] = Math.min(d.target, (st.prog[d.id] || 0) + amount);
    if (st.prog[d.id] >= d.target) st.done[d.id] = true;
    changed = true;
  }
  if (changed) persist();
}
// "Reach N score in a single run" — tracks the MAX, not cumulative
export function questScoreRun(score){
  if (isClockTampered() || !(score > 0)) return;
  const st = _questState();
  let changed = false;
  for (const d of _todaysQuests()) {
    if (d.metric !== "score" || st.done[d.id] || st.claimed[d.id]) continue;
    const cur = Math.min(d.target, Math.floor(score));
    if (cur > (st.prog[d.id] || 0)) { st.prog[d.id] = cur; changed = true; }
    if (cur >= d.target) st.done[d.id] = true;
  }
  if (changed) persist();
}
export function claimDailyQuest(questId){
  const st = _questState();
  const d = _todaysQuests().find(q => q.id === questId);
  if (!d) return { ok: false, reason: "unknown" };
  const prog = Math.min(d.target, st.prog[d.id] || 0);
  if (prog < d.target && !st.done[d.id]) return { ok: false, reason: "incomplete" };
  if (st.claimed[d.id]) return { ok: false, reason: "claimed" };
  st.done[d.id] = true;
  st.claimed[d.id] = true;
  addGold(d.gold);
  let bonus = 0;
  if (!st.bonusClaimed && _todaysQuests().every(q => st.claimed[q.id])) {
    st.bonusClaimed = true;
    bonus = QUEST_ALL_BONUS_GOLD;
    addGold(bonus);
  }
  persist();
  return { ok: true, gold: d.gold, bonus, quest: d };
}
export function hasAnyQuestNotification(){
  const q = getDailyQuests();
  return !q.clockError && q.quests.some(x => x.done && !x.claimed);
}

// ---------- Item 2b & 2c: 10-Slice Brick Prize Wheel + 24h Ad-Free Grand Prize (1/week cap + anti-tamper!) ----------
export function isAdFreeActive(){
  if (isClockTampered()) return false;
  const until = save.adFreeUntil || 0;
  return until > nowSecure();
}
export function getAdFreeRemaining(){
  if (!isAdFreeActive()) return { active: false, hours: 0, mins: 0, ms: 0 };
  const ms = Math.max(0, save.adFreeUntil - nowSecure());
  const totalMin = Math.ceil(ms / 60_000);
  return { active: true, hours: Math.floor(totalMin / 60), mins: totalMin % 60, ms };
}
export function getEffectiveWheelSlices(){
  const wcfg = ECONOMY.wheel || {};
  const slices = (wcfg.slices || []).map(s => ({ ...s }));
  const cdMs = (wcfg.grandPrizeCooldownDays || 7) * 86_400_000;
  const grandLocked = !isClockTampered() && save.lastGrandPrizeAt > 0 && (nowSecure() - save.lastGrandPrizeAt) < cdMs;
  let total = 0;
  for (const s of slices) {
    if (s.grand && grandLocked) s.effWeight = 0;
    else s.effWeight = s.weight;
    total += s.effWeight;
  }
  for (const s of slices) {
    s.probPct = total > 0 ? +(s.effWeight * 100 / total).toFixed(1) : 0;
  }
  return { slices, grandLocked, totalWeight: total };
}
export function getWheelState(){
  if (isClockTampered()) {
    return { clockError: true, freeAvailable: false, adSpinsLeft: 0, adSpinsUsed: 0, adMax: 2, nextFreeMs: 0 };
  }
  syncEconomyDay();
  const wcfg = ECONOMY.wheel || { freeSpinsPerDay: 1, adExtraSpinsPerDay: 2 };
  const today = secureLocalDay();
  const freeAvailable = save.wheelFreeDay !== today;
  const adUsed = save.wheelAdSpinsToday || 0;
  const adMax = wcfg.adExtraSpinsPerDay || 2;
  // Milliseconds until next local midnight
  const now = new Date(nowSecure());
  const nextMid = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0).getTime();
  return {
    clockError: false,
    freeAvailable,
    adSpinsLeft: Math.max(0, adMax - adUsed),
    adSpinsUsed: adUsed,
    adMax,
    nextFreeMs: Math.max(0, nextMid - nowSecure())
  };
}
export function spinWheel(isAdSpin = false){
  if (!grantOnce("wheel-" + (isAdSpin ? "ad" : "free") + "-" + Date.now())) return { ok: false, reason: "dup" };
  const st = getWheelState();
  if (st.clockError) return { ok: false, reason: "clock" };
  if (!isAdSpin && !st.freeAvailable) return { ok: false, reason: "no_free" };
  if (isAdSpin && st.adSpinsLeft <= 0) return { ok: false, reason: "ad_limit" };
  const { slices, totalWeight } = getEffectiveWheelSlices();
  if (!slices.length || totalWeight <= 0) return { ok: false, reason: "empty" };
  let r = Math.random() * totalWeight;
  let pickedIdx = 0;
  for (let i = 0; i < slices.length; i++) {
    r -= slices[i].effWeight;
    if (r <= 0 && slices[i].effWeight > 0) { pickedIdx = i; break; }
  }
  const sl = slices[pickedIdx];
  if (isAdSpin) {
    save.wheelAdSpinsToday = (save.wheelAdSpinsToday || 0) + 1;
    ev.wheelAdExtraSpin(save.wheelAdSpinsToday);
  } else {
    save.wheelFreeDay = secureLocalDay();
  }
  const result = { gold: 0, booster: null, granted: 0, fallbackGold: 0, vouchers: 0, adFreeHours: 0 };
  if (sl.gold) { addGold(sl.gold); result.gold = sl.gold; }
  if (sl.booster) {
    const cr = addFreeBoosterCapped(sl.booster, sl.count || 1);
    result.booster = sl.booster; result.granted = cr.granted; result.fallbackGold = cr.fallbackGold;
  }
  if (sl.boosterChoice && sl.boosterChoice.length) {
    const chosen = sl.boosterChoice[(Math.random() * sl.boosterChoice.length) | 0];
    const cr = addFreeBoosterCapped(chosen, sl.count || 1);
    result.booster = chosen; result.granted = cr.granted; result.fallbackGold = cr.fallbackGold;
  }
  if (sl.vouchers) {
    save.skinVouchers = (save.skinVouchers || 0) + sl.vouchers;
    result.vouchers = sl.vouchers;
  }
  if (sl.adFreeHours) {
    const now = nowSecure();
    save.lastGrandPrizeAt = now;
    save.adFreeUntil = Math.max(now, save.adFreeUntil || 0) + sl.adFreeHours * 3_600_000;
    result.adFreeHours = sl.adFreeHours;
    ev.wheelGrandPrizeWon();
  }
  ev.wheelSpun(sl.id, isAdSpin);
  persist(true);
  return { ok: true, index: pickedIdx, slice: sl, result };
}
// Rewarded Ad Cap per Booster Type: max 5/day per booster (Item 1: ZERO gold booster purchases!)
export function getBoosterAdState(name){
  if (isClockTampered()) return {
    allowed: false, reason: "clock", used: 0, limit: ECONOMY.boosterAdDailyLimitPerType || 5, globalLeft: 0
  };
  syncEconomyDay();
  const used = (save.adBoosterCountsToday && save.adBoosterCountsToday[name]) || 0;
  const limit = ECONOMY.boosterAdDailyLimitPerType || 5;
  const globalLeft = dailyFeatureCapLeft();
  const reason = used >= limit ? "limit" : globalLeft <= 0 ? "global_cap" : "";
  return { allowed: !reason, reason, used, limit, globalLeft };
}
export function recordBoosterAdUse(name){
  if (isClockTampered()) return false;
  syncEconomyDay();
  if (!save.adBoosterCountsToday) save.adBoosterCountsToday = {};
  save.adBoosterCountsToday[name] = (save.adBoosterCountsToday[name] || 0) + 1;
  persist();
  return true;
}
// Item 4: single rewarded ad = exactly +1 of that feature; shared daily cap across all sources
export function addFeatureViaAd(name){
  const st = getBoosterAdState(name);
  if (!st.allowed) {
    const reason = st.reason === "clock" ? "clock" : st.reason === "global_cap" ? "feature_cap" : "limit";
    return { ok: false, reason };
  }
  const n = (ECONOMY.rewardedAds && ECONOMY.rewardedAds.featureGrantCount) || 1;
  if (dailyFeatureCapLeft() < n) return { ok: false, reason: "feature_cap" };
  if (!recordBoosterAdUse(name)) return { ok: false, reason: "clock" };
  noteFeatureEarned(name, n);
  addBooster(name, n);
  return { ok: true, granted: n };
}
// Slow, balanced Run Gold calculation (~20..60 gold/run)
// ---------- Dragon Festival (Fri–Sun): 2x run gold — the "today is different" D7 hook ----------
export function isDragonFestivalDay(){
  if (isClockTampered()) return false;
  const d = new Date(secureLocalDay() + "T12:00:00");
  const w = d.getDay();
  return w === 5 || w === 6 || w === 0; // Fri, Sat, Sun (local day)
}
export function calcRunGold(scoreNow, linesNow, maxComboNow = 0){
  const cfg = ECONOMY.goldPerGame || { min: 20, max: 60, scoreDivisor: 140, perLine: 3, comboBonus: 4 };
  if (scoreNow <= 0 && linesNow <= 0) return 0;
  const raw = Math.floor(scoreNow / cfg.scoreDivisor) + linesNow * cfg.perLine + Math.max(0, maxComboNow - 1) * cfg.comboBonus;
  const base = Math.max(cfg.min, Math.min(cfg.max, cfg.min + Math.floor(raw * 0.45)));
  return isDragonFestivalDay() ? Math.min(cfg.max * 2, base * 2) : base;
}
// Gold Sinks ONLY: Dragon Feed (Evo XP), Cosmetic Block Skins, Mystery Chest (Evo XP / Block Skin — NEVER boosters with gold!)
export function buyDragonFeedWithGold(){
  const cost = ECONOMY.goldSinks?.dragonFeedCost || 120;
  const xp = ECONOMY.goldSinks?.dragonFeedXp || 30;
  if (save.gold < cost) return { ok: false, reason: "gold", cost };
  save.gold -= cost;
  const res = feedDragonEvo(Math.max(1, Math.round(xp / 10)), false);
  persist(true);
  return { ok: true, cost, xp, leveledUp: res.leveledUp, info: res.info };
}
// Item 6: Grant stacked TIMED reward from Mystery Chest (24-72h, stacks on repeat up to 168h; NEVER grants permanent IAP ownership!)
export function grantTimedReward(cat, id, hours){
  const st = _rentStore();
  const key = cat + ":" + id;
  const now = nowSecure();
  let it = st.items[key];
  if (!it) it = st.items[key] = { end: 0, capEnd: 0, adsDay: "", ads: 0 };
  const base = it.end > now ? it.end : now;
  const maxEnd = now + 168 * 3600_000;
  it.end = Math.min(maxEnd, base + hours * 3600_000);
  it.capEnd = Math.max(it.capEnd || 0, it.end);
  persist(true);
  return { end: it.end, hoursLeft: (it.end - now) / 3600_000 };
}

export function getMysteryChestOdds(){
  const cfg = ECONOMY.mysteryChest || { cost: 350, pityThreshold: 5, tiers: [] };
  const tiers = cfg.tiers || [];
  const totalW = tiers.reduce((s, x) => s + (x.weight || 0), 0) || 100;
  return {
    cost: cfg.cost || 350,
    pity: save.chestPity || 0,
    pityThreshold: cfg.pityThreshold || 5,
    tiers: tiers.map(x => ({ ...x, pct: +((x.weight / totalW) * 100).toFixed(1) }))
  };
}

const CHEST_BLOCK_POOL = ["diamond", "gold", "neon", "ice", "lava", "galaxy", "rune", "rainbow", "syncglow"];
const CHEST_DRAGON_POOL = ["sapphire", "emerald", "gold", "cosmic"];
const CHEST_BOARD_POOL = ["royal_velvet", "stone_keep", "ice_palace", "lava_core", "forest", "neon_arcade", "sky_glass"];

export function openMysteryChestWithGold(){
  const cfg = ECONOMY.mysteryChest || { cost: 350, pityThreshold: 5, tiers: [] };
  const cost = cfg.cost || 350;
  if (save.gold < cost) return { ok: false, reason: "gold", cost };
  save.gold -= cost;
  save.chestPity = (save.chestPity || 0) + 1;
  const hitPity = save.chestPity >= (cfg.pityThreshold || 5);
  const allTiers = cfg.tiers || [];
  const pool = hitPity ? allTiers.filter(x => x.rarity !== "common") : allTiers;
  const sumW = pool.reduce((s, x) => s + (x.weight || 1), 0);
  let r = Math.random() * sumW;
  let picked = pool[pool.length - 1];
  for (const t0 of pool) {
    r -= (t0.weight || 1);
    if (r <= 0) { picked = t0; break; }
  }
  if (picked.rarity !== "common") save.chestPity = 0;

  let reward;
  if (picked.id === "evo_xp") {
    const res = feedDragonEvo(Math.max(1, Math.round((picked.xp || 60) / 10)), true);
    reward = { kind: "evo", rarity: picked.rarity, xp: res.xpGained, leveledUp: res.leveledUp, hitPity };
  } else if (picked.id === "gold_refund") {
    const g = picked.gold || 180;
    save.gold += g;
    reward = { kind: "gold", rarity: picked.rarity, gold: g, hitPity };
  } else if (picked.cat === "block") {
    const id = CHEST_BLOCK_POOL[(Math.random() * CHEST_BLOCK_POOL.length) | 0];
    const gr = grantTimedReward("block", id, picked.hours || 24);
    reward = { kind: "timed", cat: "block", id, hours: picked.hours || 24, totalHours: Math.round(gr.hoursLeft), rarity: picked.rarity, hitPity };
  } else if (picked.cat === "bg") {
    const bgs = (_bgMetaCache || []).filter(x => x.erisim === "rent");
    const id = bgs.length ? bgs[(Math.random() * bgs.length) | 0].id : "gece_yildiz";
    const gr = grantTimedReward("bg", id, picked.hours || 24);
    reward = { kind: "timed", cat: "bg", id, hours: picked.hours || 24, totalHours: Math.round(gr.hoursLeft), rarity: picked.rarity, hitPity };
  } else if (picked.cat === "board") {
    const id = CHEST_BOARD_POOL[(Math.random() * CHEST_BOARD_POOL.length) | 0];
    const gr = grantTimedReward("board", id, picked.hours || 48);
    reward = { kind: "timed", cat: "board", id, hours: picked.hours || 48, totalHours: Math.round(gr.hoursLeft), rarity: picked.rarity, hitPity };
  } else {
    const id = CHEST_DRAGON_POOL[(Math.random() * CHEST_DRAGON_POOL.length) | 0];
    const gr = grantTimedReward("dragon", id, picked.hours || 72);
    reward = { kind: "timed", cat: "dragon", id, hours: picked.hours || 72, totalHours: Math.round(gr.hoursLeft), rarity: picked.rarity, hitPity };
  }
  persist(true);
  ev.chestOpen && ev.chestOpen(picked.id);
  return { ok: true, cost, reward, pity: save.chestPity, pityThreshold: cfg.pityThreshold || 5 };
}

// Item 5: Gold Cosmetic Shop Helpers (STRICTLY Cosmetic/Progression — NEVER Boosters!)
export function buyGoldCosmetic(category, id){
  const sinks = ECONOMY.goldSinks || {};
  const list = sinks[category] || [];
  const item = list.find(x => x.id === id);
  if (!item) return { ok: false, reason: "invalid" };
  const ownedKey = {
    houseDecor: "houseDecorOwned",
    dragonAccessories: "dragonAccOwned",
    fxPacks: "fxPacksOwned",
    profileFrames: "profileFramesOwned",
    badges: "badgesOwned"
  }[category];
  if (!ownedKey) return { ok: false, reason: "invalid" };
  if (!Array.isArray(save[ownedKey])) save[ownedKey] = [];
  if (save[ownedKey].includes(id)) return { ok: true, already: true };
  if (save.gold < item.price) return { ok: false, reason: "gold", price: item.price };
  save.gold -= item.price;
  save[ownedKey].push(id);
  // Auto-equip immediately upon purchase!
  toggleEquipGoldCosmetic(category, id, true);
  persist(true);
  return { ok: true, item };
}

export function toggleEquipGoldCosmetic(category, id, forceOn = false){
  if (category === "houseDecor") {
    if (!Array.isArray(save.houseDecorEquipped)) save.houseDecorEquipped = [];
    const has = save.houseDecorEquipped.includes(id);
    if (has && !forceOn) {
      save.houseDecorEquipped = save.houseDecorEquipped.filter(x => x !== id);
    } else if (!has) {
      // Sign frames are mutually exclusive
      if (id === "sign_gold" || id === "sign_diamond") {
        save.houseDecorEquipped = save.houseDecorEquipped.filter(x => x !== "sign_gold" && x !== "sign_diamond");
      }
      save.houseDecorEquipped.push(id);
    }
  } else if (category === "dragonAccessories") {
    save.dragonAccEquipped = (!forceOn && save.dragonAccEquipped === id) ? "none" : id;
  } else if (category === "profileFrames") {
    save.profileFrameEquipped = (!forceOn && save.profileFrameEquipped === id) ? "none" : id;
  } else if (category === "badges") {
    save.badgeEquipped = (!forceOn && save.badgeEquipped === id) ? "none" : id;
  }
  persist(true);
  return true;
}

const ALL_FX_IDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
export function getUnlockedFxIds(){ return ALL_FX_IDS; }
export function toggleFavoriteFx(){ return false; }
export function getActiveFxPool(){ return ALL_FX_IDS; }

// Item 10: Map-Free Levels Mode — win condition is CLEARED LINES, not score.
// (Score targets were trivially beaten: a single row rocket ≈ 2.6k pts > early level targets!)
export function getLevelTargetLines(level = save.levelModeLevel || 1){
  const lv = Math.max(1, Math.floor(level));
  // L1 ≈ 7 lines (~1-2 min of play), smooth ramp ~+45% early then steady linear growth.
  return Math.round(5 + lv * 1.4 + Math.pow(lv, 1.35) * 0.7);
}

export function completeLevelModeStage(){
  const cur = Math.max(1, save.levelModeLevel || 1);
  const bonusGold = Math.min(80, 25 + cur * 3);
  save.gold += bonusGold;
  save.levelModeLevel = cur + 1;
  save.levelsCompletedCount = (save.levelsCompletedCount || 0) + 1;
  const every = ECONOMY.levelMode?.interstitialEvery || 4;
  const shouldShowInterstitial = (save.levelsCompletedCount % every === 0);
  persist(true);
  return { clearedLevel: cur, nextLevel: save.levelModeLevel, completedCount: save.levelsCompletedCount, bonusGold, shouldShowInterstitial };
}
export function bgThemeOwned(id, access){
  if(!save.bgTheme) return false;
  if(access === "free") return true;
  if(save.bgTheme.bgAll) return true;
  return Array.isArray(save.bgTheme.owned) && save.bgTheme.owned.includes(id);
}
export function selectBgTheme(id){
  if(!save.bgTheme) return false;
  save.bgTheme.selected = id; persist();
  ev.skinSelected && ev.skinSelected(id, "bg");
  return true;
}
// Which theme may actually be shown right now (falls back to free Royal Violet default; existing saved choice preserved!)
export function activeBgThemeId(){
  const sel = save.bgTheme && save.bgTheme.selected ? save.bgTheme.selected : "ejderha_dagi_magarasi";
  const t = bgThemeMeta(sel);
  if(!t || t.erisim === "free" || bgThemeOwned(sel, t.erisim)) return sel;
  const ri = bgThemeRentInfo(sel);
  if(ri.active) return sel;
  return "ejderha_dagi_magarasi";
}
let _bgMetaCache = null;
export function bgThemeMeta(id){
  if(!_bgMetaCache){ try{ _bgMetaCache = (JSON.parse(localStorage.getItem("drakoblock_themes_v1")||"{}")||{}).themes||[]; }catch(e){ _bgMetaCache=[]; } }
  return _bgMetaCache.find(t => t.id === id) || null;
}
export function setBgThemeMeta(themes){ _bgMetaCache = themes || []; }

// ---------- Unified Timed Rental (Item 1): +1h per rewarded ad, stackable, 24h cap/product, 8 ads/day/product ----------
// save.rent = { day, counts:{}, items:{ "cat:id": {end, capEnd, adsDay, ads} } }
// End times use nowSecure() (persisted clock floor) -> wall-clock rollback invalidates rentals.
function _rentStore(){
  if(!save.rent || typeof save.rent !== "object") save.rent = { day:"", counts:{}, items:{} };
  if(!save.rent.items || typeof save.rent.items !== "object") save.rent.items = {};
  if(!save.rent.counts || typeof save.rent.counts !== "object") save.rent.counts = {};
  return save.rent;
}
function _rentCfg(){ return ECONOMY.rent || { hoursPerAd: 1, capHours: 24, dailyAdLimit: 8 }; }
export function rentInfo(cat, id){
  const cfg = _rentCfg();
  const it = _rentStore().items[cat + ":" + id];
  if(!it || !it.end) return { active:false, hoursLeft:0, end:0, adsLeft:cfg.dailyAdLimit };
  const now = nowSecure();
  const day = secureLocalDay();
  const ads = it.adsDay === day ? (it.ads || 0) : 0;
  return { active: now < it.end, hoursLeft: Math.max(0, (it.end - now) / 3600_000), end: it.end, adsLeft: Math.max(0, cfg.dailyAdLimit - ads) };
}
// +1h stacked on remaining time; hard cap = first-rent + capHours; per-product daily ad limit.
// Returns { ok, reason } — reason: "clock" | "daily" | "cap".
export function rentItem(cat, id){
  if(isClockTampered()) return { ok:false, reason:"clock" };
  const cfg = _rentCfg(), st = _rentStore();
  const key = cat + ":" + id, day = secureLocalDay(), now = nowSecure();
  let it = st.items[key];
  if(!it) it = st.items[key] = { end:0, capEnd:0, adsDay:"", ads:0 };
  if(it.adsDay !== day){ it.adsDay = day; it.ads = 0; }
  if((it.ads || 0) >= cfg.dailyAdLimit) return { ok:false, reason:"daily" };
  const active = it.end > now;
  if(!active || it.capEnd <= now){
    it.capEnd = now + cfg.capHours * 3600_000;
    if(!active) it.end = now;
  }
  const roomH = Math.max(0, (it.capEnd - now) / 3600_000);
  const addH = Math.min(cfg.hoursPerAd, roomH);
  if(addH <= 0) return { ok:false, reason:"cap" };
  it.end = Math.min((active ? it.end : now) + addH * 3600_000, it.capEnd);
  it.ads = (it.ads || 0) + 1;
  persist();
  return { ok:true, hoursLeft:(it.end - now)/3600_000 };
}
export function rentUsedToday(cat, id){
  const it = _rentStore().items[cat + ":" + id];
  if(!it || it.adsDay !== secureLocalDay()) return 0;
  return it.ads || 0;
}
// Legacy bg-theme rental bridge (old save.bgTheme.rent {start,hours} still readable)
export function bgThemeRentInfo(id){
  const nw = rentInfo("bg", id);
  if(nw.end) return { active:nw.active, hoursLeft:nw.hoursLeft, totalHours:nw.hoursLeft, adsLeft:nw.adsLeft };
  const r = save.bgTheme && save.bgTheme.rent ? save.bgTheme.rent[id] : null;
  if(!r) return { active:false, hoursLeft:0, totalHours:0, adsLeft:_rentCfg().dailyAdLimit };
  const end = r.start + r.hours * 3600_000;
  const now = nowSecure();
  return { active: now < end, hoursLeft: Math.max(0, (end - now) / 3600_000), totalHours: r.hours, adsLeft:_rentCfg().dailyAdLimit };
}
// +1h per rewarded ad (was +3h), stackable, 24h cap, 8/day — delegates to unified store.
export function rentBgTheme(id){
  return rentItem("bg", id);
}
export function ownBgTheme(id){
  if(!save.bgTheme) save.bgTheme = { selected:"ejderha_dagi_magarasi", owned:["ejderha_dagi_magarasi","varsayilan_acik_mavi"], bgAll:false, rent:{}, _clockFloor:0 };
  if(!Array.isArray(save.bgTheme.owned)) save.bgTheme.owned = ["ejderha_dagi_magarasi","varsayilan_acik_mavi"];
  if(!save.bgTheme.owned.includes(id)) save.bgTheme.owned.push(id);
  delete save.bgTheme.rent[id]; // owned beats rental
  const st = _rentStore(); delete st.items["bg:" + id];
  persist();
}
// ---------- Board themes (8 designs: 1 free + 7 rent/IAP, boards.json) ----------
export function boardThemeOwned(id, erisim){
  if(!save.boardTheme) return false;
  if(erisim === "free") return true;
  if(save.boardTheme.all) return true;
  return Array.isArray(save.boardTheme.owned) && save.boardTheme.owned.includes(id);
}
export function boardThemeRentInfo(id){ return rentInfo("board", id); }
export function rentBoardTheme(id){ return rentItem("board", id); }
export function ownBoardTheme(id){
  if(!save.boardTheme) save.boardTheme = { selected:"gold_classic", owned:["gold_classic"], all:false };
  if(!Array.isArray(save.boardTheme.owned)) save.boardTheme.owned = ["gold_classic"];
  if(!save.boardTheme.owned.includes(id)) save.boardTheme.owned.push(id);
  const st = _rentStore(); delete st.items["board:" + id];
  persist();
}
export function selectBoardTheme(id){
  if(!save.boardTheme) return false;
  save.boardTheme.selected = id; persist();
  ev.skinSelected && ev.skinSelected(id, "board");
  return true;
}
export function activeBoardThemeId(){
  const sel = save.boardTheme && save.boardTheme.selected ? save.boardTheme.selected : "gold_classic";
  const b = BOARD_DEFS.find(x => x.id === sel);
  if(!b || b.erisim === "free" || boardThemeOwned(sel, b.erisim)) return sel;
  if(boardThemeRentInfo(sel).active) return sel;
  return "gold_classic";
}
// ---------- Block skins (10 distinct skins: free, gold, ad-rental + Play Billing IAP + vouchers!) ----------
export function blockSkinRentActive(id){ return rentInfo("block", id).active; }
export function getBlockSkin(){
  const r = save.rentedBlockSkin;
  if(r && rentInfo("block", r).active) return r;
  if(save.blockSkin && isBlockSkinOwned(save.blockSkin)) return save.blockSkin;
  return "classic";
}
export function isBlockSkinPermOwned(id){
  if(id === "classic") return true;
  return Array.isArray(save.ownedBlockSkins) && save.ownedBlockSkins.includes(id);
}
export function isBlockSkinOwned(id){
  if(isBlockSkinPermOwned(id)) return true;
  if(rentInfo("block", id).active) return true; // active timed rental counts as usable
  return false;
}
export function unlockBlockSkin(id){
  if(!Array.isArray(save.ownedBlockSkins)) save.ownedBlockSkins = ["classic"];
  if(!save.ownedBlockSkins.includes(id)) save.ownedBlockSkins.push(id);
  save.blockSkin = id;
  save.rentedBlockSkin = null;
  persist();
}
export function selectBlockSkin(id){
  if(!isBlockSkinOwned(id)) return false;
  save.blockSkin = id;
  save.rentedBlockSkin = null;
  persist();
  ev.skinSelected && ev.skinSelected(id, "block");
  return true;
}
export function rentBlockSkin(id){
  const r = rentItem("block", id);
  if(!r.ok) return r;
  save.rentedBlockSkin = id;
  persist();
  return r;
}
export function clearRentedBlockSkin(){
  if(save.rentedBlockSkin && !rentInfo("block", save.rentedBlockSkin).active){ save.rentedBlockSkin = null; persist(); }
}
export function unlockBlockSkinWithVouchers(id){
  const cost = ECONOMY.goldSinks?.voucherUnlockCost || 3;
  if ((save.skinVouchers || 0) < cost) return { ok: false, reason: "vouchers", cost };
  save.skinVouchers -= cost;
  unlockBlockSkin(id);
  persist(true);
  return { ok: true, cost };
}
const LIFE_MS = 20 * 60 * 1000;
export function tickLives(){
  if(save.unlimitedUntil > Date.now()){ save.lives = 5; save.nextLifeAt = 0; return; }
  if(save.lives == null) save.lives = 5;
  if(save.lives >= 5){ save.lives = 5; save.nextLifeAt = 0; return; }
  if(!save.nextLifeAt) save.nextLifeAt = Date.now() + LIFE_MS;
  while(save.lives < 5 && Date.now() >= save.nextLifeAt){
    save.lives++;
    save.nextLifeAt = save.lives < 5 ? save.nextLifeAt + LIFE_MS : 0;
  }
  persist();
}
export function loseLife(){
  tickLives();
  if(save.unlimitedUntil > Date.now()) return;
  if(save.lives > 0){
    save.lives--;
    if(!save.nextLifeAt) save.nextLifeAt = Date.now() + LIFE_MS;
    persist();
  }
}
export function getLivesInfo(){
  tickLives();
  if(save.unlimitedUntil > Date.now()) return { lives: "∞", timer: "VIP" };
  if(save.lives >= 5) return { lives: 5, timer: "MAX" };
  const rem = Math.max(0, Math.ceil((save.nextLifeAt - Date.now()) / 1000));
  const m = Math.floor(rem / 60), s = rem % 60;
  return { lives: save.lives, timer: `${m}:${s < 10 ? "0" : ""}${s}` };
}
export function addGold(n){ save.gold = Math.max(0, save.gold + n); persist(); }
export function addStars(lv, n){
  save.stars[lv] = Math.max(save.stars[lv]||0, n);
  if(lv >= save.unlockedLevel) save.unlockedLevel = Math.min(5000, lv + 1);
  persist();
}
export function totalStars(){ return Object.values(save.stars).reduce((a,b)=>a+b,0); }
export function addBooster(b,n=1){ save.boosters[b]=(save.boosters[b]||0)+n; persist(); }
export function useBooster(b){ if((save.boosters[b]||0)>0){ save.boosters[b]--; questProgress("boosters", 1); persist(); return true; } ev.powerupEmptyOpen && ev.powerupEmptyOpen(b); return false; }
export function fillPiggy(n){
  if(save.piggyFilled) return;
  save.piggyGold = Math.min(3000, save.piggyGold + n);
  if(save.piggyGold>=3000) save.piggyFilled = true;
  persist();
}
export function smashPiggy(){
  if(!save.piggyFilled) return 0;
  save.piggyFilled=false; save.piggyGold=0; save.gold+=3000; persist(); return 3000;
}
export function claimSagaChest(lv){
  if(save.claimedChests[lv] || lv > save.unlockedLevel) return null;
  save.claimedChests[lv] = true;
  const gold = 200 + (lv % 50 === 0 ? 300 : 0);
  const bKeys = ["hammer","hline","vline","shuffle"];
  const b = bKeys[(lv / 10) % bKeys.length | 0];
  save.gold += gold;
  save.boosters[b] = (save.boosters[b]||0) + 1;
  persist();
  return { gold, booster: b };
}
export function claimDailyVipGift(){
  if(!save.vip) return 0;
  const today = new Date().toISOString().slice(0,10);
  if(save.lastVipGiftDay === today) return 0;
  save.lastVipGiftDay = today;
  const amt = IAP_PRODUCTS.vip.dailyGiftGold || 300;
  save.gold += amt;
  persist();
  return amt;
}

// ---------- Dragon Pass ($4.99 season track, 20 tiers driven by earned stars) ----------
export const DRAGON_PASS = {
  tiers: 20,
  pointsForTier(i){ return i * 15; },          // tier i needs i*15 total star-points (tier20 = 300)
  totalPoints(){ return totalStars(); },
  freeReward(i){ return { gold: 50 + i * 15 }; },
  passReward(i){
    if(i === 10) return { unlimitedHrs: 2 };
    if(i === 15) return { booster:"dragonFire", n:3 };
    if(i === 20) return { skin:"crystal" };
    if(i % 3 === 0) return { booster:"dragonFire", n:1 };
    if(i % 3 === 1) return { booster:"hammer", n:2 };
    return { booster:"shuffle", n:2 };
  },
  claimed(i){ return (save.dragonPassClaims||[]).includes(i); },
  canClaim(i){
    if(this.claimed(i)) return false;
    if(this.totalPoints() < this.pointsForTier(i)) return false;
    if(!save.dragonPass && i > 0) return false; // paid tiers need the pass (tier rewards are all pass-side; free side always claimable via claimFreeTier)
    return true;
  },
  // Free track: small gold, always claimable once points reached
  canClaimFree(i){ return !this.claimed(i) && this.totalPoints() >= this.pointsForTier(i); },
  claimTier(i){
    if(this.claimed(i) || this.totalPoints() < this.pointsForTier(i)) return null;
    const rew = save.dragonPass ? this.passReward(i) : this.freeReward(i);
    this._applyPassReward(rew);
    if(!Array.isArray(save.dragonPassClaims)) save.dragonPassClaims = [];
    save.dragonPassClaims.push(i);
    persist();
    return rew;
  },
  _applyPassReward(r){
    if(!r) return;
    if(r.gold) addGold(r.gold);
    if(r.booster) addBooster(r.booster, r.n || 1);
    if(r.unlimitedHrs){ const base = Math.max(Date.now(), save.unlimitedUntil || 0); save.unlimitedUntil = base + r.unlimitedHrs * 3600_000; }
    if(r.skin === "crystal" && !save.ownedSkins.includes("crystal")){ save.ownedSkins.push("crystal"); }
    persist();
  }
};

// ---------- Daily Dragon Wheel ----------
export const WHEEL_PRIZES = [
  { gold: 300 }, { gold: 600 }, { booster: "dragonFire", n: 1 }, { booster: "hammer", n: 2 },
  { booster: "shuffle", n: 1 }, { gold: 150 }, { unlimitedMin: 15 }, { booster: "dragonFire", n: 2 }
];
export function wheelFreeAvailable(){
  return save.wheelDay !== new Date().toISOString().slice(0,10);
}
export function markWheelFreeUsed(){
  save.wheelDay = new Date().toISOString().slice(0,10); persist();
}
export function applyWheelPrize(p){
  if(!p) return;
  if(p.gold) addGold(p.gold);
  if(p.booster) addFreeBoosterCapped(p.booster, p.n || 1);
  if(p.unlimitedMin){ const base = Math.max(Date.now(), save.unlimitedUntil || 0); save.unlimitedUntil = base + p.unlimitedMin * 60_000; }
  persist();
}

// ---------- D1-Protected AdMob Service (Capacitor + graceful web fallback) ----------
export const ads = {
  _ready: false,
  _canPersonalize: false,
  _cap(){ return typeof window!=="undefined" && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AdMob; },
  _canRequestAds: true, // UMP canRequestAds gate — NO ad request until consent resolves true
  _adsBlocked(){ return !!(this._cap() && this._canRequestAds === false); },
  _consentOpts(){
    const o = { tagForUnderAgeOfConsent: ADMOB_CONFIG.tagForUnderAgeOfConsent };
    const cc = ADMOB_CONFIG.consent || {};
    if (cc.testDeviceIds && cc.testDeviceIds.length) o.testDeviceIdentifiers = cc.testDeviceIds;
    // EEA debug geography overrides are development-only.
    const eeaOverride = import.meta.env.DEV && (() => { try {
      if (typeof location !== "undefined" && /[?&]eea=1\b/.test(location.search)) return true;
      if (typeof localStorage !== "undefined" && localStorage.getItem("admob_eea") === "1") return true;
    } catch(_){} return false; })();
    const geo = cc.debugGeography || (eeaOverride ? 1 : 0);
    if (geo) o.debugGeography = geo;
    return o;
  },
  async _refreshConsent(){
    const c = this._cap(); if(!c || typeof c.requestConsentInfo !== "function") return null;
    try{
      const opts = this._consentOpts();
      let info = await c.requestConsentInfo(opts);
      this._consent = info || null;
      if(info && info.status === "REQUIRED" && info.isConsentFormAvailable && typeof c.showConsentForm === "function"){
        try{ const fi = await c.showConsentForm(); if(fi){ this._consent = fi; info = fi; } }catch(_){}
        try{ info = await c.requestConsentInfo(opts); this._consent = info; }catch(_){}
      }
      // Fail-OPEN on UMP errors/missing config: a thrown requestConsentInfo (e.g. AdMob has no
      // GDPR message configured yet) must NOT block ads — only an explicit canRequestAds=false gates them.
      if (info) {
        this._canRequestAds = info.canRequestAds !== false;
        this._canPersonalize = !!(info.status === "OBTAINED" || info.status === "NOT_REQUIRED");
        analytics.applyUmpConsent && analytics.applyUmpConsent(info); // Google Consent Mode sync
      }
      console.log(`[UMP] status=${info && info.status} canRequestAds=${this._canRequestAds} personalize=${this._canPersonalize} privacyOpts=${info && info.privacyOptionsRequirementStatus}`);
      return info;
    }catch(e){ console.log("[UMP] consent error (fail-open):", e && e.message); return null; }
  },
  async init(){
    const c = this._cap();
    if(c){
      // GDPR/UK/TR UMP consent MUST run before ANY ad request; refreshed on every app start!
      await this._refreshConsent();
      const initOpts = {
        initializeForTesting: ADMOB_CONFIG.useTestIds,
        testingDevices: ADMOB_CONFIG.consent.testDeviceIds.length
          ? ADMOB_CONFIG.consent.testDeviceIds
          : undefined,
        tagForChildDirectedTreatment: ADMOB_CONFIG.tagForChildDirectedTreatment,
        tagForUnderAgeOfConsent: ADMOB_CONFIG.tagForUnderAgeOfConsent,
        maxAdContentRating: ADMOB_CONFIG.maxAdContentRating
      };
      try{ await c.initialize(initOpts); this._ready=true; }
      catch(e){ try{ await c.initialize({ initializeForTesting: ADMOB_CONFIG.useTestIds }); }catch(_){} }
    }
    this._ready = true;
    if (this._adsBlocked()) { console.log("[AD] all ad requests blocked: UMP canRequestAds=false"); return; }
    // Proactively preload both Rewarded & Interstitial ads in the background so tapping any AD button opens INSTANTLY!
    this.preloadRewarded();
    this.preloadInterstitial();
  },
  async openPrivacyOptions(){
    const c = this._cap();
    if (c) {
      try {
        // Refresh consent info first so UMP knows whether privacy options form is required/available
        let info = this._consent;
        try { info = await c.requestConsentInfo(this._consentOpts()); this._consent = info; } catch (_) {}
        if (typeof c.showPrivacyOptionsForm === "function") {
          await c.showPrivacyOptionsForm();
          await this._refreshConsent(); // re-gate ads after user changes preferences
          if (!this._adsBlocked()) { this.preloadRewarded(); this.preloadInterstitial(); }
          return { ok: true, mode: "ump", reason: "shown" };
        }
        if (typeof c.showConsentForm === "function" && info && info.isConsentFormAvailable) {
          await c.showConsentForm();
          await this._refreshConsent();
          if (!this._adsBlocked()) { this.preloadRewarded(); this.preloadInterstitial(); }
          return { ok: true, mode: "ump", reason: "consent_form_shown" };
        }
        return { ok: false, mode: "fallback", reason: "ump_form_not_required_or_unavailable" };
      } catch (e) {
        return { ok: false, mode: "fallback", reason: String(e && e.message || "ump_error") };
      }
    }
    return { ok: false, mode: "fallback", reason: "non_native_web" };
  },
  // Player-Friendly Endless Interstitial Rules:
  // Show 1 interstitial every 2nd true no-moves death in Endless/Evo mode (never back-to-back, never after rewarded ad immunity, never if VIP/NoAds/AdFree!)
  shouldShowInterstitial(brokeRecord = false){
    const ic = ECONOMY.interstitial || { endlessDeathsBetween: 2, cooldownMs: 90000 };
    if(save.vip || save.noAds || brokeRecord) return false;
    if(isAdFreeActive()) return false; // 24h Ad-Free Grand Prize blocks interstitials (rewarded ads stay active!)
    const now = nowSecure();
    if(now < save.adImmunityUntil) return false;
    if(now - (save.lastInterstitialAt || 0) < (ic.cooldownMs || 90000)) return false;
    const deathsNeeded = ic.endlessDeathsBetween || 2;
    return (save.endlessDeathsSinceAd || 0) >= deathsNeeded;
  },
  _interstitialReady: false,
  async preloadInterstitial(){
    const c = this._cap(); if(!c || this._interstitialReady || this._adsBlocked()) return;
    try{ await c.prepareInterstitial({ adId: getAdUnitId("interstitial"), npa: !this._canPersonalize }); this._interstitialReady = true; }catch(e){}
  },
  markLevelPlayed(){ save.levelsSinceAd++; persist(); },
  markEndlessDeath(){ save.endlessDeathsSinceAd = (save.endlessDeathsSinceAd || 0) + 1; persist(); },
  async showLevelInterstitial(completedCount){
    if (this._adsBlocked()) return false;
    const every = ECONOMY.levelMode?.interstitialEvery || 4;
    if (completedCount <= 0 || completedCount % every !== 0) return false;
    if (save.vip || save.noAds || isAdFreeActive()) return false;
    const c = this._cap();
    const adId = getAdUnitId("interstitial");
    if (c) {
      window.__adOpen = true;
      try {
        if (!this._interstitialReady) await c.prepareInterstitial({ adId, npa: !this._canPersonalize });
        this._interstitialReady = false;
        await c.showInterstitial();
      } catch (e) { this._interstitialReady = false; return false; }
      finally { window.__adOpen = false; }
    } else {
      await new Promise(r => setTimeout(r, 320));
    }
    save.lastInterstitialAt = Date.now();
    persist();
    ev.interstitialShown(completedCount);
    return true;
  },
  async showInterstitial(level = save.unlockedLevel){
    if (this._adsBlocked()) return false;
    if(!this.shouldShowInterstitial(level)) return false;
    const c = this._cap();
    const adId = getAdUnitId("interstitial");
    if(c){
      window.__adOpen = true;
      try{
        if(!this._interstitialReady) await c.prepareInterstitial({ adId, npa: !this._canPersonalize });
        this._interstitialReady = false;
        await c.showInterstitial();
      }catch(e){ this._interstitialReady = false; return false; }
      finally { window.__adOpen = false; }
    } else {
      await new Promise(r=>setTimeout(r,450)); // quick web demo simulation
    }
    save.lastInterstitialAt = Date.now();
    save.levelsSinceAd = 0;
    save.endlessDeathsSinceAd = 0;
    this.preloadInterstitial();
    persist();
    ev.interstitialShown(level);
    return true;
  },
  // ---- Item 3: Robust rewarded-ad state machine ----
  // States: idle | loading | ready | showing | error. Single in-flight load, event-driven
  // reload on dismiss/fail, exponential backoff (2/4/8/16/32/60s) on load failures.
  _rewardedState: "idle",
  _rewardedFailCount: 0,
  _rewardedLoadTimer: null,
  _rewardedLoadingPromise: null,
  _rewardedListenersBound: false,
  _emitAdState(){ try{ window.dispatchEvent(new CustomEvent("rb:adstate")); }catch(_){} },
  rewardedStatus(){ if (this._adsBlocked()) return "none"; return this._cap() ? this._rewardedState : "ready"; }, // web fallback: always ready
  rewardedFailCount(){ return this._rewardedFailCount || 0; },
  isRewardedReady(){ return this.rewardedStatus() === "ready"; },
  _nextRewardedBackoff(){ const b=[2000,4000,8000,16000,32000,60000]; return b[Math.min(Math.max(0,this._rewardedFailCount-1),b.length-1)]; },
  _scheduleRewardedReload(ms){
    if(!this._cap()) return;
    clearTimeout(this._rewardedLoadTimer);
    this._rewardedLoadTimer = setTimeout(() => { this._rewardedLoadTimer = null; this.preloadRewarded(); }, ms);
  },
  _onRewardedLoadFail(){
    if(this._rewardedState === "showing") return;
    this._rewardedState = "error";
    this._rewardedFailCount++;
    this._emitAdState();
    this._scheduleRewardedReload(this._nextRewardedBackoff());
  },
  async _bindRewardedListeners(){
    if(this._rewardedListenersBound) return;
    this._rewardedListenersBound = true;
    const c = this._cap(); if(!c || !c.addListener) return;
    try{
      c.addListener("onRewardedVideoAdLoaded", () => {
        if(this._rewardedState !== "showing"){ this._rewardedState = "ready"; this._rewardedFailCount = 0; this._emitAdState(); }
      });
      c.addListener("onRewardedVideoAdFailedToLoad", () => this._onRewardedLoadFail());
      c.addListener("onRewardedVideoAdDismissed", () => {
        if(this._rewardedState === "showing"){ this._rewardedState = "idle"; this._scheduleRewardedReload(300); this._emitAdState(); }
      });
      c.addListener("onRewardedVideoAdFailedToShow", () => {
        if(this._rewardedState === "showing"){ this._rewardedState = "idle"; this._scheduleRewardedReload(300); this._emitAdState(); }
      });
    }catch(_){}
  },
  async preloadRewarded(){
    const c = this._cap();
    if(!c || this._adsBlocked()) return;
    // Item 8: no pointless ad requests while offline — retry quietly in 30s
    if(typeof navigator !== "undefined" && navigator.onLine === false){
      this._scheduleRewardedReload(30000);
      return;
    }
    if(this._rewardedLoadingPromise) return this._rewardedLoadingPromise; // single in-flight
    if(this._rewardedState === "ready" || this._rewardedState === "showing") return;
    this._bindRewardedListeners();
    this._rewardedState = "loading";
    this._emitAdState();
    this._rewardedLoadingPromise = (async () => {
      try{
        await c.prepareRewardVideoAd({ adId: getAdUnitId("rewarded"), npa: !this._canPersonalize });
        if(this._rewardedState === "loading"){ this._rewardedState = "ready"; this._rewardedFailCount = 0; }
      }catch(e){
        if(this._rewardedState !== "showing") this._onRewardedLoadFail();
      }finally{
        this._rewardedLoadingPromise = null;
        this._emitAdState();
      }
    })();
    return this._rewardedLoadingPromise;
  },
  async showRewarded(placement = "unknown"){
    if (this._adsBlocked()) return false;
    const c = this._cap();
    const adId = getAdUnitId("rewarded");
    let ok = false;
    if(c){
      // Completely pause WebGL rendering while AdMob video plays so the ad NEVER freezes!
      window.__adOpen = true;
      try{
        this._bindRewardedListeners();
        // Wait for any in-flight load, then ensure an ad is ready (inline prepare as last resort)
        if(this._rewardedLoadingPromise) await this._rewardedLoadingPromise.catch(()=>{});
        if(this._rewardedState !== "ready"){
          this._rewardedState = "loading";
          try{ await c.prepareRewardVideoAd({ adId, npa: !this._canPersonalize }); this._rewardedState = "ready"; this._rewardedFailCount = 0; }
          catch(e){ this._onRewardedLoadFail(); throw e; }
        }
        this._rewardedState = "showing";
        this._emitAdState();
        ev.rewardedAdStarted && ev.rewardedAdStarted(placement);
        // Wait until the rewarded ad is BOTH rewarded AND completely DISMISSED (player back in game!)
        // CRITICAL: showRewardVideoAd() resolves when reward is granted (while the end-card is STILL on screen!),
        // so we MUST NOT resolve early there — wait for onRewardedVideoAdDismissed (or WebView visibility return)!
        let earned = false, resolved = false, sawHidden = false;
        let visFallbackTimer = null, safetyTimer = null;
        const listeners = [];
        const onVis = () => {
          if (document.hidden) { sawHidden = true; return; }
          if (sawHidden && earned && !resolved) {
            // Activity just returned to foreground after ad closed — give Dismissed listener 320ms to fire first
            clearTimeout(visFallbackTimer);
            visFallbackTimer = setTimeout(done, 320);
          }
        };
        const cleanup = () => {
          clearTimeout(visFallbackTimer);
          clearTimeout(safetyTimer);
          document.removeEventListener("visibilitychange", onVis);
          window.removeEventListener("focus", onVis);
          listeners.forEach(h => { try{ h && h.remove && h.remove(); }catch(_){} });
        };
        const done = () => { if(!resolved){ resolved = true; cleanup(); _resolveWait(); } };
        let _resolveWait = () => {};
        const waitDismiss = new Promise(resolve => {
          _resolveWait = resolve;
          document.addEventListener("visibilitychange", onVis);
          window.addEventListener("focus", onVis);
          safetyTimer = setTimeout(done, 90000);
          try{
            const l1 = c.addListener && c.addListener("onRewardedVideoAdReward", () => { earned = true; });
            const l2 = c.addListener && c.addListener("onRewardedVideoAdDismissed", () => { done(); });
            const l3 = c.addListener && c.addListener("onRewardedVideoAdFailedToShow", () => { done(); });
            Promise.resolve(l1).then(h => listeners.push(h));
            Promise.resolve(l2).then(h => listeners.push(h));
            Promise.resolve(l3).then(h => listeners.push(h));
          }catch(_){}
          // DO NOT call done() inside .then() — AdMob fires reward while ad end-card is STILL visible!
          c.showRewardVideoAd().then(() => {
            earned = true;
            // If WebView already came back visible (some OEMs skip Dismissed event), resolve cleanly after a short beat
            if (sawHidden && !document.hidden) {
              clearTimeout(visFallbackTimer);
              visFallbackTimer = setTimeout(done, 320);
            }
          }).catch(() => done());
        });
        await waitDismiss;
        // Also ensure WebView is genuinely foreground-visible before returning control to caller animations
        if (typeof document !== "undefined" && document.hidden) {
          await new Promise(res => {
            const onBack = () => { if (!document.hidden) { document.removeEventListener("visibilitychange", onBack); res(); } };
            document.addEventListener("visibilitychange", onBack);
            setTimeout(() => { document.removeEventListener("visibilitychange", onBack); res(); }, 3000);
          });
        }
        ok = earned;
        // Immediately queue the next rewarded ad (dismiss listener also schedules one — deduped by state)
        this._scheduleRewardedReload(300);
      }catch(e){ ok = false; if(this._rewardedState !== "showing"){ this._onRewardedLoadFail(); } this._rewardedState = "idle"; }
      finally { window.__adOpen = false; this._emitAdState(); }
    } else {
      await new Promise(r=>setTimeout(r,650)); // web demo simulation
      ok = true;
    }
    if(ok){
      ev.rewardedAdCompleted && ev.rewardedAdCompleted(placement);
      // rent_started: placements like bg_theme_rent_<id> / dragon_skin_rent / board_theme_rent_<id> / block_skin_rent_<id>
      const rm = /^(bg_theme|board_theme|block_skin|dragon_skin)_rent_?(.*)$/.exec(placement || "");
      if (rm) ev.rentStarted && ev.rentStarted(rm[1].replace(/_theme|_skin/, ""), rm[2] || placement);
      // Grant 2.5 minutes of forced-interstitial immunity as a thank-you!
      save.adImmunityUntil = Date.now() + ADMOB_CONFIG.rewardedImmunityMs;
      persist();
    }
    return ok;
  }
};

// ---------- Google Play Billing 7+ IAP Bridge (cordova-plugin-purchase, direct Play Billing) ----------
// Play Billing prices and purchases are never replaced with local sandbox values.
// TESTING ONLY: sandbox grants local purchases when Play Billing has no offer (unpublished app).
// MUST be false before Play Store release — real users must never get free IAP.
const DEBUG_SANDBOX_FALLBACK = true;

export const iap = {
  _store(){ return typeof window !== "undefined" && window.CdvPurchase && window.CdvPurchase.store; },
  _storeReady: false,
  _initDone: false,
  _lastError: "",
  _isNonConsumable(p){ return !!IAP_PRODUCTS[p]?.nonConsumable; },
  async init(){
    await this._ensureStore();
    this._initDone = true;
    return this._storeReady;
  },
  async _ensureStore(){
    const C = typeof window !== "undefined" && window.CdvPurchase;
    if(!C || !C.store){
      this._initDone = true;
      console.log("[IAP] CdvPurchase.store not found (web/browser mode)");
      return false;
    }
    if(this._storeReady) return true;
    try{
      const items = Object.keys(IAP_PRODUCTS).map(k => ({
        id: IAP_PRODUCTS[k].sku,
        platform: C.Platform.GOOGLE_PLAY,
        type: this._isNonConsumable(k) ? C.ProductType.NON_CONSUMABLE : C.ProductType.CONSUMABLE
      }));
      console.log(`[IAP] Registering ${items.length} Google Play Billing SKUs...`);
      C.store.register(items);
      C.store.when().approved(tx => {
        console.log("[IAP] tx approved:", tx.products?.map(x => x.id));
        if(tx.verify) tx.verify();
      }).verified(tx => {
        console.log("[IAP] tx approved -> finishing/acknowledging:", tx.products?.map(x => x.id));
        if(tx.finish) tx.finish();
      });
      const errs = await C.store.initialize([C.Platform.GOOGLE_PLAY]);
      this._initDone = true;
      if(errs && errs.length){
        console.warn("[IAP] store.initialize returned errors:", errs);
        return false;
      }
      await C.store.update();
      this._storeReady = true;
      console.log("[IAP] Google Play Billing initialized & products updated!");
      return true;
    }catch(e){
      this._initDone = true;
      console.warn("[IAP] _ensureStore exception:", e);
      return false;
    }
  },
  productId(p){ return IAP_PRODUCTS[p]?.sku || `com.drakoblock.${p}`; },
  // Item 3: Honest Play Billing live price state!
  // Returns { text, ready }. While Play Billing has not loaded prices yet -> { text: "...", ready: false }.
  // Never hardcodes "$" in UI!
  getPriceState(p){
    try{
      const C = typeof window !== "undefined" && window.CdvPurchase;
      const sku = this.productId(p);
      if(C && C.store){
        const prod = C.store.get(sku, C.Platform.GOOGLE_PLAY);
        const offer = prod && prod.getOffer && prod.getOffer();
        const phase = offer && offer.pricingPhase;
        if(phase && phase.price) return { text: phase.price, ready: true, live: true };
      }
    }catch(_){}
    if (DEBUG_SANDBOX_FALLBACK) return { text: "TEST", ready: true, sandbox: true };
    return { text: "...", ready: false, live: false };
  },
  getLocalPrice(p){ return this.getPriceState(p).text; },
  isPriceReady(p){ return this.getPriceState(p).ready; },
  _recordReceipt(p, token){
    const sku = this.productId(p), ts = Date.now();
    const sig = signReceipt(sku, ts, token);
    save.receipts.push({ sku, p, ts, sig });
    if(save.receipts.length > 50) save.receipts.shift();
    persist(true);
  },
  grant(p, token = "local"){
    const def = IAP_PRODUCTS[p];
    if(!def){ console.warn("[IAP] grant unknown product:", p); return false; }
    if(def.oneTime && p === "starter" && save.starterBought){
      console.log("[IAP] starter already owned");
      return false;
    }
    console.log(`[IAP] granting product=${p} sku=${def.sku}`);
    save.hasPurchased = true;
    if(def.gold) addGold(def.gold);
    if(def.boosters) for(const k in def.boosters) addBooster(k, def.boosters[k]);
    if(def.vouchers) save.skinVouchers = (save.skinVouchers || 0) + def.vouchers;
    if(def.evoXp) { const e = ensureEvo(); e.xp = (e.xp || 0) + def.evoXp; }
    if(def.vip){ save.vip = true; save.noAds = true; }
    if(p === "starter"){ save.starterBought = true; }
    if(p === "dragon_pass"){ save.dragonPass = true; }
    if(def.unlimitedEnergyHrs){
      const base = Math.max(Date.now(), save.unlimitedUntil || 0);
      save.unlimitedUntil = base + def.unlimitedEnergyHrs * 3600_000;
    }
    if(p === "piggy"){ save.piggyFilled = false; save.piggyGold = 0; }
    if(def.noAds){ save.noAds = true; }
    if(def.bgTheme){ ownBgTheme(def.bgTheme); }
    if(def.bgBundle){ if(save.bgTheme) save.bgTheme.bgAll = true; }
    if(def.boardTheme){ ownBoardTheme(def.boardTheme); }
    if(def.boardsBundle){ if(save.boardTheme) save.boardTheme.all = true; persist(); }
    this._recordReceipt(p, token);
    ev.iapSuccess(def.sku, this.getLocalPrice(p));
    return true;
  },
  async buy(p){
    this._lastError = "";
    const def = IAP_PRODUCTS[p];
    if(!def){
      this._lastError = "Ürün bulunamadı (" + p + ")";
      console.error("[IAP] buy failed: unknown key", p);
      return false;
    }
    const priceLbl = this.getLocalPrice(p);
    console.log(`[IAP] buy() start key=${p} sku=${def.sku} price=${priceLbl}`);
    ev.iapAttempt(def.sku, priceLbl);

    // 1) Try native Google Play Billing via cordova-plugin-purchase
    const storeOk = await this._ensureStore();
    if(storeOk){
      const C = window.CdvPurchase;
      try{
        const product = C.store.get(def.sku, C.Platform.GOOGLE_PLAY);
        const offer = product && product.getOffer && product.getOffer();
        console.log(`[IAP] Play product lookup sku=${def.sku} found=${!!product} hasOffer=${!!offer}`);
        if(offer){
          return await new Promise(res => {
            let settled = false;
            const finish = (ok, errMsg = "") => {
              if(settled) return;
              settled = true; clearTimeout(timer);
              this._lastError = errMsg;
              try{ C.store.off(onTx); }catch(_){}
              if(!ok) ev.iapCancel(def.sku, errMsg || "cancelled");
              res(ok);
            };
            const timer = setTimeout(() => finish(false, "Satın alma zaman aşımına uğradı"), 180000);
            const onTx = tx => {
              const ids = (tx.products || []).map(x => x.id || x);
              if(!ids.includes(def.sku)) return;
              console.log(`[IAP] tx event sku=${def.sku} state=${tx.state}`);
              if(tx.state === C.TransactionState.APPROVED || tx.state === C.TransactionState.FINISHED){
                this.grant(p, tx.transactionId || tx.id || tx.purchaseToken || "play");
                if(tx.finish) tx.finish().catch(() => {});
                finish(true);
              } else if(tx.state === C.TransactionState.CANCELLED){
                finish(false, "Satın alma iptal edildi");
              }
            };
            C.store.when().approved(onTx);
            C.store.when().finished(onTx);
            C.store.order(offer).then(err => {
              if(err){
                console.warn("[IAP] store.order error:", err);
                finish(false, err.message || "Google Play satın alma hatası");
              }
            });
          });
        } else {
          console.warn(`[IAP] SKU ${def.sku} has no active Play Console offer (debug/unpublished APK)`);
          if(!DEBUG_SANDBOX_FALLBACK){
            this._lastError = "Ürün Google Play'de henüz yayınlanmadı";
            ev.iapCancel(def.sku, "no_offer");
            return false;
          }
        }
      }catch(e){
        console.error("[IAP] Play Billing exception:", e);
        if(!DEBUG_SANDBOX_FALLBACK){
          this._lastError = "Ödeme hatası: " + (e.message || e);
          ev.iapCancel(def.sku, "exception");
          return false;
        }
      }
    }

    // 2) Debug / Sandbox test purchase fallback (persists ownership cleanly so shop can be tested on device!)
    if(DEBUG_SANDBOX_FALLBACK){
      console.log(`[IAP] Debug sandbox test purchase SUCCESS for ${p} (${def.sku})`);
      return this.grant(p, "debug_test_purchase");
    }
    this._lastError = "Google Play mağazasına bağlanılamadı";
    ev.iapCancel(def.sku, "store_unavailable");
    return false;
  },
  async restore(){
    console.log("[IAP] restore() start");
    if(await this._ensureStore()){
      try{
        const C = window.CdvPurchase;
        await C.store.restorePurchases();
        await C.store.update();
        let restoredCount = 0;
        for(const p of Object.keys(IAP_PRODUCTS)){
          if(this._isNonConsumable(p) && C.store.owned(IAP_PRODUCTS[p].sku)){
            this.grant(p, "restore");
            restoredCount++;
          }
        }
        console.log(`[IAP] restore() complete, Play restored=${restoredCount}`);
        persist(true);
        return true;
      }catch(e){ console.warn("[IAP] restore error:", e); }
    }
    // Local purchase-marker restore fallback
    for(const r of save.receipts || []){
      const d = IAP_PRODUCTS[r.p];
      if(!d) continue;
      if(d.vip) save.vip = true;
      if(d.noAds) save.noAds = true;
      if(d.bgTheme) ownBgTheme(d.bgTheme);
      if(d.bgBundle && save.bgTheme) save.bgTheme.bgAll = true;
      if(d.boardTheme) ownBoardTheme(d.boardTheme);
      if(d.boardsBundle && save.boardTheme) save.boardTheme.all = true;
      if(r.p === "starter") save.starterBought = true;
    }
    persist(true);
    return true;
  }
};
