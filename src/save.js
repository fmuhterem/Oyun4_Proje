// Persistent save state + Economy Engine (economy.json) + Google Play Billing (IAP) & AdMob.
import { LANGS, setLang, getLang } from "./i18n.js";
import { IAP_PRODUCTS, signReceipt } from "./iap_config.js";
import { ADMOB_CONFIG, getAdUnitId } from "./admob_config.js";
import { analytics, ev, RC } from "./analytics.js";
import { GAME_CONFIG } from "./game_config.js";
import ECONOMY from "./economy.json";
export { IAP_PRODUCTS, ECONOMY };

const KEY = "rocketblock_save_v1";
const LEGACY_KEY = "gumballfarm_save_legacy";
export const BOOSTER_IDS = ["hammer", "rotate", "refresh", "dragonFire", "dragonClaw"];
export const BOOSTER_PRICES = { hammer: 150, rotate: 150, refresh: 150, dragonFire: 150, dragonClaw: 150 };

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
  ownedBlockSkins: ["classic"],
  vip: false,
  starterBought: false,
  unlimitedUntil: 0,
  lastVipGiftDay: "",
  receipts: [],
  sound: true,
  music: true,
  sfxVol: 0.85,
  musicVol: 0.55,
  haptics: true,
  lives: 5,
  nextLifeAt: 0,
  lang: GAME_CONFIG.defaultLang || "tr",
  lastInterstitialAt: 0,
  levelsSinceAd: 0,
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
  consecLoss: { level: 0, count: 0 },
  gamesPlayed: 0,
  sessionsCount: 0,
  hasPurchased: false,
  // Economy daily tracking (anti-clock-rollback protected via _clockFloor + _econDay)
  _clockFloor: 0,
  _econDay: "",
  dailyLoginDay: "",
  goldBoosterBuysToday: 0,
  adBoosterCountsToday: {},
  dailyBonusDay: "",
  dailyChestDay: "",
  showHints: true,
  guideCounts: { hammer: 0, rotate: 0, refresh: 0, dragonFire: 0, dragonClaw: 0 },
  tutDone: false,
  gameMode: "endless",
  evo: { stage: 0, xp: 0, totalLines: 0 }
};

export const EVO_STAGES = [
  { stage: 0, icon: "🥚", nameTr: "Ejderha Yumurtası", nameEn: "Dragon Egg",     needXp: 0,   nextXp: 30,  scale: 0.78, rewardGold: 0 },
  { stage: 1, icon: "🐣", nameTr: "Yavru Ejderha",     nameEn: "Baby Dragon",    needXp: 30,  nextXp: 100, scale: 0.66, rewardGold: 100 },
  { stage: 2, icon: "🦎", nameTr: "Genç Ejderha",      nameEn: "Young Dragon",   needXp: 100, nextXp: 240, scale: 0.82, rewardGold: 200 },
  { stage: 3, icon: "🐉", nameTr: "Alev Ejderhası",    nameEn: "Blaze Dragon",   needXp: 240, nextXp: 480, scale: 0.96, rewardGold: 350 },
  { stage: 4, icon: "👑", nameTr: "Kral Ejderha",      nameEn: "Emperor Dragon", needXp: 480, nextXp: 480, scale: 1.12, rewardGold: 600 }
];

export function ensureEvo(){
  if (!save.evo) save.evo = { stage: 0, xp: 0, totalLines: 0 };
  return save.evo;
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
    save.gold += EVO_STAGES[e.stage].rewardGold;
  }
  persist();
  return { leveledUp, prevStage, newStage: e.stage, xpGained, info: EVO_STAGES[e.stage] };
}

export function load(){
  try{
    const raw = localStorage.getItem(KEY) || localStorage.getItem(LEGACY_KEY);
    if(raw){ const d = JSON.parse(raw); Object.assign(save, d); }
  }catch(e){}
  // Default Turkish ("tr"), switchable to English ("en")
  setLang(save.lang && LANGS.includes(save.lang) ? save.lang : (GAME_CONFIG.defaultLang || "tr"));
  save.sessionStartAt = Date.now();
  save.sessionsCount = (save.sessionsCount || 0) + 1;
  if (!save.guideCounts) save.guideCounts = { hammer: 0, rotate: 0, refresh: 0, dragonFire: 0, dragonClaw: 0 };
  if (save.showHints === undefined) save.showHints = true;
  if (!save.boosters) save.boosters = { ...ECONOMY.boosterStartCharges };
  if (save.boosters.dragonClaw === undefined) save.boosters.dragonClaw = ECONOMY.boosterStartCharges.dragonClaw;
  if (!save.adBoosterCountsToday || typeof save.adBoosterCountsToday !== "object") save.adBoosterCountsToday = {};
  if (!save._dfireStartV2) {
    save._dfireStartV2 = true;
    save.boosters.dragonFire = Math.max(save.boosters.dragonFire || 0, 2);
  }
  syncEconomyDay();
  persist();
}
// Debounced async persistence: prevents synchronous localStorage disk I/O from stalling UI thread during active match/explosions!
let _persistTimer = null;
function flushPersist(){
  if (_persistTimer) { clearTimeout(_persistTimer); _persistTimer = null; }
  save.lang = getLang();
  try{ localStorage.setItem(KEY, JSON.stringify(save)); }catch(e){}
}
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", flushPersist);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushPersist(); });
}
export function persist(immediate = false){
  save.lang = getLang();
  if (immediate) { flushPersist(); return; }
  if (_persistTimer) clearTimeout(_persistTimer);
  _persistTimer = setTimeout(flushPersist, 900);
}
export function resetSave(){
  localStorage.removeItem(KEY); localStorage.removeItem(LEGACY_KEY);
  Object.assign(save, {
    unlockedLevel:1, stars:{}, claimedChests:{}, gold:200,
    boosters:{ ...ECONOMY.boosterStartCharges }, village:[], piggyFilled:false,
    piggyGold:0, vip:false, starterBought:false, unlimitedUntil:0, lastVipGiftDay:"",
    bestScore:0, blockSkin:"classic", ownedBlockSkins:["classic"],
    receipts:[], sound:true, music:true, sfxVol:0.85, musicVol:0.55, haptics:true, lives:5, nextLifeAt:0, lang:GAME_CONFIG.defaultLang || "tr",
    lastInterstitialAt:0, levelsSinceAd:0, adImmunityUntil:0, rewardedShield:false, winStreak:0,
    ownedSkins:["ruby"], activeSkin:"ruby", rentedSkin:null,
    bgTheme:{selected:"ejderha_dagi_magarasi",owned:["ejderha_dagi_magarasi","varsayilan_acik_mavi"],bgAll:false,rent:{},_clockFloor:0},
    dragonPass:false, dragonPassClaims:[], wheelDay:"", noAds:false, consecLoss:{level:0,count:0},
    _clockFloor:0, _econDay:"", dailyLoginDay:"", goldBoosterBuysToday:0, adBoosterCountsToday:{},
    dailyBonusDay:"", dailyChestDay:"", hasPurchased:false, gamesPlayed:0, sessionsCount:1, tutDone:false
  });
  setLang(GAME_CONFIG.defaultLang || "tr"); persist(true);
}
export function getActiveSkin(){
  if(save.rentedSkin) return save.rentedSkin;
  if(save.activeSkin) return save.activeSkin;
  return save.vip ? "gold" : "ruby";
}
export function isSkinOwned(id){
  if(id === "ruby") return true;
  if(id === "gold" && save.vip) return true;
  if(id === "crystal" && save.dragonPass && (save.dragonPassClaims||[]).includes(20)) return true;
  return Array.isArray(save.ownedSkins) && save.ownedSkins.includes(id);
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
  return true;
}
export function rentSkin(id){
  save.rentedSkin = id;
  persist();
}
export function clearRentedSkin(){
  if(save.rentedSkin){ save.rentedSkin = null; persist(); }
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
    save.goldBoosterBuysToday = 0;
    save.adBoosterCountsToday = {};
    persist();
  }
  return true;
}
export function canClaimDailyLogin(){
  if (isClockTampered()) return false;
  const today = secureLocalDay();
  return save.dailyLoginDay !== today && today > (save.dailyLoginDay || "");
}
export function claimDailyLoginReward(){
  if (isClockTampered()) return { ok: false, reason: "clock" };
  syncEconomyDay();
  const today = secureLocalDay();
  if (save.dailyLoginDay === today) return { ok: false, reason: "already" };
  save.dailyLoginDay = today;
  const grants = ECONOMY.dailyLoginBoosters || {};
  for (const k in grants) addBooster(k, grants[k]);
  persist(true);
  return { ok: true, grants };
}
// Escalating Gold Booster Cap: max 3/day TOTAL across all boosters -> 150 -> 300 -> 600
export function getGoldBoosterBuyState(){
  if (isClockTampered()) return { allowed: false, reason: "clock", used: save.goldBoosterBuysToday || 0, limit: ECONOMY.boosterGoldDailyTotalLimit, price: 0 };
  syncEconomyDay();
  const used = save.goldBoosterBuysToday || 0;
  const limit = ECONOMY.boosterGoldDailyTotalLimit || 3;
  const prices = ECONOMY.boosterGoldEscalatingPrices || [150, 300, 600];
  const price = prices[Math.min(used, prices.length - 1)];
  return { allowed: used < limit, reason: used < limit ? "" : "limit", used, limit, price };
}
export function buyBoosterWithGold(name){
  const st = getGoldBoosterBuyState();
  if (!st.allowed) return { ok: false, reason: st.reason, price: st.price };
  if (save.gold < st.price) return { ok: false, reason: "gold", price: st.price };
  save.gold -= st.price;
  save.goldBoosterBuysToday = (save.goldBoosterBuysToday || 0) + 1;
  addBooster(name, 1);
  persist(true);
  return { ok: true, price: st.price, remaining: st.limit - save.goldBoosterBuysToday };
}
// Rewarded Ad Cap per Booster Type: max 5/day per booster
export function getBoosterAdState(name){
  if (isClockTampered()) return { allowed: false, reason: "clock", used: 0, limit: ECONOMY.boosterAdDailyLimitPerType || 5 };
  syncEconomyDay();
  const used = (save.adBoosterCountsToday && save.adBoosterCountsToday[name]) || 0;
  const limit = ECONOMY.boosterAdDailyLimitPerType || 5;
  return { allowed: used < limit, reason: used < limit ? "" : "limit", used, limit };
}
export function recordBoosterAdUse(name){
  if (isClockTampered()) return false;
  syncEconomyDay();
  if (!save.adBoosterCountsToday) save.adBoosterCountsToday = {};
  save.adBoosterCountsToday[name] = (save.adBoosterCountsToday[name] || 0) + 1;
  persist();
  return true;
}
// Slow, balanced Run Gold calculation (~20..60 gold/run)
export function calcRunGold(scoreNow, linesNow, maxComboNow = 0){
  const cfg = ECONOMY.goldPerGame || { min: 20, max: 60, scoreDivisor: 140, perLine: 3, comboBonus: 4 };
  if (scoreNow <= 0 && linesNow <= 0) return 0;
  const raw = Math.floor(scoreNow / cfg.scoreDivisor) + linesNow * cfg.perLine + Math.max(0, maxComboNow - 1) * cfg.comboBonus;
  return Math.max(cfg.min, Math.min(cfg.max, cfg.min + Math.floor(raw * 0.45)));
}
// Gold Sinks: Dragon Feed (Evo XP) & Mystery Chest (Cosmetic / Evo / Random Booster)
export function buyDragonFeedWithGold(){
  const cost = ECONOMY.goldSinks?.dragonFeedCost || 120;
  const xp = ECONOMY.goldSinks?.dragonFeedXp || 30;
  if (save.gold < cost) return { ok: false, reason: "gold", cost };
  save.gold -= cost;
  const res = feedDragonEvo(Math.max(1, Math.round(xp / 10)), false);
  persist(true);
  return { ok: true, cost, xp, leveledUp: res.leveledUp, info: res.info };
}
export function openMysteryChestWithGold(){
  const cost = ECONOMY.goldSinks?.mysteryChestCost || 250;
  if (save.gold < cost) return { ok: false, reason: "gold", cost };
  save.gold -= cost;
  const r = Math.random();
  let reward;
  if (r < 0.55) {
    const b = BOOSTER_IDS[(Math.random() * BOOSTER_IDS.length) | 0];
    addBooster(b, 1);
    reward = { kind: "booster", id: b, count: 1 };
  } else if (r < 0.85) {
    const res = feedDragonEvo(4, true);
    reward = { kind: "evo", xp: res.xpGained, leveledUp: res.leveledUp };
  } else {
    const locked = ["neon", "sugar", "diamond", "gold", "lava"].filter(id => !isBlockSkinOwned(id));
    if (locked.length) {
      const sk = locked[(Math.random() * locked.length) | 0];
      unlockBlockSkin(sk);
      reward = { kind: "blockSkin", id: sk };
    } else {
      const b = BOOSTER_IDS[(Math.random() * BOOSTER_IDS.length) | 0];
      addBooster(b, 2);
      reward = { kind: "booster", id: b, count: 2 };
    }
  }
  persist(true);
  return { ok: true, cost, reward };
}
export function bgThemeOwned(id, access){
  if(!save.bgTheme) return false;
  if(access === "free") return true;
  if(save.bgTheme.bgAll) return true;
  return Array.isArray(save.bgTheme.owned) && save.bgTheme.owned.includes(id);
}
export function bgThemeRentInfo(id){
  const r = save.bgTheme && save.bgTheme.rent ? save.bgTheme.rent[id] : null;
  if(!r) return { active:false, hoursLeft:0, totalHours:0 };
  const end = r.start + r.hours * 3600_000;
  const now = nowSecure();
  return { active: now < end, hoursLeft: Math.max(0, (end - now) / 3600_000), totalHours: r.hours };
}
// +3h per rewarded ad, hard cap 24h accumulated per theme. Returns false when capped.
export function rentBgTheme(id, hoursToAdd = 3, capHours = 24){
  if(isClockTampered()) return false;
  if(!save.bgTheme) save.bgTheme = { selected:"ejderha_dagi_magarasi", owned:["ejderha_dagi_magarasi","varsayilan_acik_mavi"], bgAll:false, rent:{}, _clockFloor:0 };
  const now = nowSecure();
  const r = save.bgTheme.rent[id];
  const info = bgThemeRentInfo(id);
  if(info.active){
    const add = Math.min(hoursToAdd, capHours - info.totalHours);
    if(add <= 0) return false;
    // keep remaining time, append `add` hours, cap total accumulated at capHours
    r.start = now - info.hoursLeft * 3600_000;
    r.hours = Math.min(capHours, info.totalHours + add);
    persist();
    return true;
  }
  save.bgTheme.rent[id] = { start: now, hours: Math.min(capHours, hoursToAdd) };
  persist();
  return true;
}
export function ownBgTheme(id){
  if(!save.bgTheme) save.bgTheme = { selected:"ejderha_dagi_magarasi", owned:["ejderha_dagi_magarasi","varsayilan_acik_mavi"], bgAll:false, rent:{}, _clockFloor:0 };
  if(!Array.isArray(save.bgTheme.owned)) save.bgTheme.owned = ["ejderha_dagi_magarasi","varsayilan_acik_mavi"];
  if(!save.bgTheme.owned.includes(id)) save.bgTheme.owned.push(id);
  delete save.bgTheme.rent[id]; // owned beats rental
  persist();
}
export function selectBgTheme(id){
  if(!save.bgTheme) return false;
  save.bgTheme.selected = id; persist(); return true;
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
  if(!_bgMetaCache){ try{ _bgMetaCache = (JSON.parse(localStorage.getItem("rocketblock_themes_v1")||"{}")||{}).themes||[]; }catch(e){ _bgMetaCache=[]; } }
  return _bgMetaCache.find(t => t.id === id) || null;
}
export function setBgThemeMeta(themes){ _bgMetaCache = themes || []; }
// ---------- Block skins (6 voxel looks; gold or rewarded ad) ----------
export function getBlockSkin(){ return save.blockSkin || "classic"; }
export function isBlockSkinOwned(id){
  return id === "classic" || (Array.isArray(save.ownedBlockSkins) && save.ownedBlockSkins.includes(id));
}
export function unlockBlockSkin(id){
  if(!Array.isArray(save.ownedBlockSkins)) save.ownedBlockSkins = ["classic"];
  if(!save.ownedBlockSkins.includes(id)) save.ownedBlockSkins.push(id);
  save.blockSkin = id; persist();
}
export function selectBlockSkin(id){
  if(!isBlockSkinOwned(id)) return false;
  save.blockSkin = id; persist(); return true;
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
export function useBooster(b){ if((save.boosters[b]||0)>0){ save.boosters[b]--; persist(); return true; } return false; }
export function buyBooster(b){
  const p = BOOSTER_PRICES[b];
  if(save.gold>=p){ save.gold-=p; addBooster(b); return true; } return false;
}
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
  if(p.booster) addBooster(p.booster, p.n || 1);
  if(p.unlimitedMin){ const base = Math.max(Date.now(), save.unlimitedUntil || 0); save.unlimitedUntil = base + p.unlimitedMin * 60_000; }
  persist();
}

// ---------- D1-Protected AdMob Service (Capacitor + graceful web fallback) ----------
export const ads = {
  _ready: false,
  _cap(){ return typeof window!=="undefined" && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AdMob; },
  async init(){
    const c = this._cap();
    if(c){
      // GDPR/UMP consent must run before MobileAds init; never block gameplay on failure
      try{
        const info = await c.requestConsentInfo({});
        this._consent = info || null;
        if(info && info.status === "REQUIRED" && info.isConsentFormAvailable){
          try{ await c.showConsentForm(); }catch(_){}
        }
      }catch(e){ this._consent = null; }
      try{ await c.initialize({ initializeForTesting: ADMOB_CONFIG.useTestIds }); this._ready=true; }
      catch(e){ try{ await c.initialize({ initializeForTesting:false }); }catch(_){} }
    }
    this._ready = true;
    // Proactively preload both Rewarded & Interstitial ads in the background so tapping any AD button opens INSTANTLY (0ms wait)!
    this.preloadRewarded();
    this.preloadInterstitial();
  },
  async openPrivacyOptions(){
    const c = this._cap();
    if (c) {
      try {
        if (c.showPrivacyOptionsForm) { await c.showPrivacyOptionsForm(); return true; }
        if (c.showConsentForm) { await c.showConsentForm(); return true; }
      } catch (_) {}
    }
    return false;
  },
  // Ethical Interstitial Rules (Item 6d):
  // - NEVER during gameplay (only called after Game Over!)
  // - NEVER for VIP, noAds, or ANY paying user (hasPurchased)
  // - NEVER in first 3 sessions OR first 10 minutes of current session (600,000ms)
  // - NEVER if player just broke their personal record
  // - At most once every 3 games AND >= 3 minutes (180,000ms) between interstitials!
  shouldShowInterstitial(brokeRecord = false){
    const ic = ECONOMY.interstitial || { minSessions: 4, minPlayMs: 600000, gamesBetween: 3, cooldownMs: 180000 };
    if(save.vip || save.noAds || save.hasPurchased || brokeRecord) return false;
    if((save.sessionsCount || 1) < ic.minSessions) return false;
    const now = nowSecure();
    if(save.sessionStartAt && (now - save.sessionStartAt) < ic.minPlayMs) return false;
    if(now < save.adImmunityUntil) return false;
    if(now - (save.lastInterstitialAt || 0) < ic.cooldownMs) return false;
    return (save.levelsSinceAd || 0) >= ic.gamesBetween;
  },
  isRewardedReady(){
    const c = this._cap();
    if(!c) return true; // web/debug simulation always ready
    return !!this._rewardedReady;
  },
  _interstitialReady: false,
  async preloadInterstitial(){
    const c = this._cap(); if(!c || this._interstitialReady) return;
    try{ await c.prepareInterstitial({ adId: getAdUnitId("interstitial") }); this._interstitialReady = true; }catch(e){}
  },
  markLevelPlayed(){ save.levelsSinceAd++; persist(); },
  async showInterstitial(level = save.unlockedLevel){
    if(!this.shouldShowInterstitial(level)) return false;
    const c = this._cap();
    const adId = getAdUnitId("interstitial");
    if(c){
      window.__adOpen = true;
      try{
        if(!this._interstitialReady) await c.prepareInterstitial({ adId });
        this._interstitialReady = false;
        await c.showInterstitial();
      }catch(e){ this._interstitialReady = false; return false; }
      finally { window.__adOpen = false; }
    } else {
      await new Promise(r=>setTimeout(r,450)); // quick web demo simulation
    }
    save.lastInterstitialAt = Date.now();
    save.levelsSinceAd = 0;
    persist();
    ev.interstitialShown(level);
    return true;
  },
  _rewardedReady: false,
  _rewardedLoading: false,
  async preloadRewarded(){
    const c = this._cap();
    if(!c || this._rewardedReady || this._rewardedLoading) return;
    this._rewardedLoading = true;
    try{
      await c.prepareRewardVideoAd({ adId: getAdUnitId("rewarded") });
      this._rewardedReady = true;
    }catch(e){ this._rewardedReady = false; }
    this._rewardedLoading = false;
  },
  async showRewarded(placement = "unknown"){
    const c = this._cap();
    const adId = getAdUnitId("rewarded");
    let ok = false;
    if(c){
      // Completely pause WebGL rendering while AdMob video plays so the ad NEVER freezes!
      window.__adOpen = true;
      try{
        if(!this._rewardedReady){
          await c.prepareRewardVideoAd({ adId });
        }
        this._rewardedReady = false;
        // Wait until the rewarded ad is BOTH rewarded AND completely DISMISSED so animations (e.g. Dragon Fire) start at the EXACT moment the game resumes!
        let earned = false, resolved = false;
        const listeners = [];
        const cleanup = () => { listeners.forEach(h => { try{ h && h.remove && h.remove(); }catch(_){} }); };
        const waitDismiss = new Promise(resolve => {
          const done = () => { if(!resolved){ resolved = true; cleanup(); resolve(); } };
          try{
            const l1 = c.addListener && c.addListener("onRewardedVideoAdRewarded", () => { earned = true; });
            const l2 = c.addListener && c.addListener("onRewardedVideoAdDismissed", () => { done(); });
            const l3 = c.addListener && c.addListener("onRewardedVideoAdFailedToShow", () => { done(); });
            Promise.resolve(l1).then(h => listeners.push(h));
            Promise.resolve(l2).then(h => listeners.push(h));
            Promise.resolve(l3).then(h => listeners.push(h));
          }catch(_){}
          // Safety fallback in case plugin resolves showRewardVideoAd after dismiss without firing listener
          c.showRewardVideoAd().then(() => { earned = true; setTimeout(done, 180); }).catch(() => done());
        });
        await waitDismiss;
        ok = earned;
        // Immediately preload the next rewarded ad in the background for instant future taps!
        setTimeout(() => this.preloadRewarded(), 300);
      }catch(e){ ok = false; this._rewardedReady = false; setTimeout(() => this.preloadRewarded(), 1500); }
      finally { window.__adOpen = false; }
    } else {
      await new Promise(r=>setTimeout(r,650)); // web demo simulation
      ok = true;
    }
    if(ok){
      ev.rewardedAd(placement);
      // Grant 2.5 minutes of forced-interstitial immunity as a thank-you!
      save.adImmunityUntil = Date.now() + ADMOB_CONFIG.rewardedImmunityMs;
      persist();
    }
    return ok;
  }
};

// ---------- Google Play Billing 7+ IAP Bridge (cordova-plugin-purchase, direct Play Billing) ----------
// NOTE FOR STORE RELEASE:
// - Play Billing SKUs live in src/iap_config.js (matched to Play Console products).
// - In Debug / sideloaded builds where Play Console has not published SKUs yet (offer === null),
//   DEBUG_SANDBOX_FALLBACK enables local test purchases with full ownership persistence & UI refresh.
//   Set DEBUG_SANDBOX_FALLBACK = false for final signed Play Store production release!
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
        console.log("[IAP] tx approved:", tx.transactionId, tx.products?.map(x => x.id));
        if(tx.verify) tx.verify();
      }).verified(tx => {
        console.log("[IAP] tx verified -> finishing/acknowledging:", tx.transactionId);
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
  productId(p){ return IAP_PRODUCTS[p]?.sku || `com.rocketblock.${p}`; },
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
        if(!this._initDone) return { text: "...", ready: false, live: false };
      }
    }catch(_){}
    if (DEBUG_SANDBOX_FALLBACK && this._initDone) {
      return { text: IAP_PRODUCTS[p]?.debugPrice || "...", ready: !!IAP_PRODUCTS[p]?.debugPrice, live: false };
    }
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
    console.log(`[IAP] granting product=${p} sku=${def.sku} token=${token}`);
    save.hasPurchased = true;
    if(def.gold) addGold(def.gold);
    if(def.boosters) for(const k in def.boosters) addBooster(k, def.boosters[k]);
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
    // Local signed receipt restore fallback
    for(const r of save.receipts || []){
      const d = IAP_PRODUCTS[r.p];
      if(!d) continue;
      if(d.vip) save.vip = true;
      if(d.noAds) save.noAds = true;
      if(d.bgTheme) ownBgTheme(d.bgTheme);
      if(d.bgBundle && save.bgTheme) save.bgTheme.bgAll = true;
      if(r.p === "starter") save.starterBought = true;
    }
    persist(true);
    return true;
  }
};
