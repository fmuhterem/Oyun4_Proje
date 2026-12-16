// Persistent save state + Google Play Billing (IAP) & D1-Protected AdMob service layer.
import { LANGS, setLang, getLang } from "./i18n.js";
import { IAP_PRODUCTS, signReceipt } from "./iap_config.js";
import { ADMOB_CONFIG, getAdUnitId } from "./admob_config.js";
import { analytics, ev, RC } from "./analytics.js";
export { IAP_PRODUCTS };

const KEY = "rocketblock_save_v1";
const LEGACY_KEY = "gumballfarm_save_legacy";
// Economy: ONLY Hammer & Refresh can be bought with Gold; Undo, Rotate & Dragon Fire are Rewarded Ad / IAP ONLY!
export const BOOSTER_PRICES = { hammer: 150, undo: 0, rotate: 0, refresh: 120, dragonFire: 0 };

export const DRAGON_SKINS = [
  { id: "ruby",     nameTr: "Yakut Ateş Ejderhası",      nameEn: "Ruby Fire Dragon",       descTr: "Klasik parlak ateş kırmızısı",        descEn: "Classic glossy fire ruby",        swatch: "#e6192e", goldCost: 0,    price: "FREE" },
  { id: "sapphire", nameTr: "Safir Buz Ejderhası",        nameEn: "Sapphire Ice Dragon",    descTr: "Parlak elektrik kobalt mavisi",       descEn: "Electric cobalt blue dragon",     swatch: "#0066ff", goldCost: 2500, price: "$1.99" },
  { id: "emerald",  nameTr: "Zümrüt Orman Ejderhası",     nameEn: "Emerald Forest Dragon",  descTr: "Canlı zümrüt yeşili + altın boynuz",  descEn: "Vivid emerald + golden horns",    swatch: "#00b84d", goldCost: 2500, price: "$1.99" },
  { id: "gold",     nameTr: "İmparatorluk Altın Ejderha", nameEn: "Imperial Gold Dragon",   descTr: "Saf 24 ayar metalik altın parlaklığı", descEn: "Pure 24K metallic gold sheen",    swatch: "#ffb800", goldCost: 3500, price: "$1.99" },
  { id: "cosmic",   nameTr: "Kozmik Galaksi Ejderhası",   nameEn: "Cosmic Galaxy Dragon",   descTr: "Kraliyet moru + yıldız ışıltısı",     descEn: "Royal violet + starlight shimmer",swatch: "#9d17eb", goldCost: 4000, price: "$1.99" }
];

export const save = {
  unlockedLevel: 1,
  stars: {},          // level -> 1..3
  claimedChests: {},  // milestone (10,20,...) -> true
  gold: 250,
  boosters: { hammer: 2, undo: 2, rotate: 2, refresh: 2, dragonFire: 2 },
  village: [],        // built structure ids
  piggyFilled: false,
  piggyGold: 0,       // 0..3000 progress from play
  bestScore: 0,       // endless mode high score
  blockSkin: "classic",
  ownedBlockSkins: ["classic"],
  vip: false,
  starterBought: false,
  unlimitedUntil: 0,  // ms timestamp for Unlimited Energy & Weekend Feast
  lastVipGiftDay: "", // YYYY-MM-DD
  receipts: [],       // signed local purchase records
  sound: true,
  music: true,
  haptics: true,
  lives: 5,
  nextLifeAt: 0,      // timestamp ms when next life refills (20 min per life)
  lang: "en",
  lastInterstitialAt: 0,
  levelsSinceAd: 0,
  adImmunityUntil: 0, // 2.5 min immunity after voluntary rewarded ad
  rewardedShield: false,
  winStreak: 0,       // Royal Match Dragon Streak (0..3): 1=Rocket, 2=+Bomb, 3=+Super Rainbow
  ownedSkins: ["ruby"],
  activeSkin: "ruby",
  rentedSkin: null,   // temporary 1-level rented skin via Rewarded Ad
  bgTheme: {                       // background theme system (Default: Royal Violet; existing saved selections preserved!)
    selected: "ejderha_dagi_magarasi",
    owned: ["ejderha_dagi_magarasi", "varsayilan_acik_mavi"],
    bgAll: false,
    rent: {},
    _clockFloor: 0
  },
  sessionStartAt: 0,  // ms timestamp — first 90s of session is ad-free
  dragonPass: false,          // $4.99 season pass ownership
  dragonPassClaims: [],       // claimed tier numbers 1..20
  wheelDay: "",               // YYYY-MM-DD of last free wheel spin
  noAds: false,               // mega pack: no forced ads (rewarded still allowed)
  consecLoss: { level: 0, count: 0 }, // consecutive losses on same level (rescue shield trigger)
  gamesPlayed: 0,
  tutDone: false,
  gameMode: "endless",        // "endless" (main) | "evo" (Dragon Evolution Mode)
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
  setLang(save.lang && LANGS.includes(save.lang) ? save.lang : "en");
  save.sessionStartAt = Date.now(); // fresh session — D1 grace window starts now
  // Ensure every player starts with at least 2 Dragon Fire charges!
  if (!save._dfireStartV2) {
    save._dfireStartV2 = true;
    save.boosters.dragonFire = Math.max(save.boosters.dragonFire || 0, 2);
    persist();
  }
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
    unlockedLevel:1, stars:{}, claimedChests:{}, gold:250,
    boosters:{hammer:2,undo:2,rotate:2,refresh:2,dragonFire:2}, village:[], piggyFilled:false,
    piggyGold:0, vip:false, starterBought:false, unlimitedUntil:0, lastVipGiftDay:"",
    bestScore:0, blockSkin:"classic", ownedBlockSkins:["classic"],
    receipts:[], sound:true, music:true, haptics:true, lives:5, nextLifeAt:0, lang:"en", lastInterstitialAt:0,
    levelsSinceAd:0, adImmunityUntil:0, rewardedShield:false, winStreak:0,
    ownedSkins:["ruby"], activeSkin:"ruby", rentedSkin:null,
    bgTheme:{selected:"ejderha_dagi_magarasi",owned:["ejderha_dagi_magarasi","varsayilan_acik_mavi"],bgAll:false,rent:{},_clockFloor:0},
    dragonPass:false, dragonPassClaims:[], wheelDay:"", noAds:false, consecLoss:{level:0,count:0}
  });
  setLang("en"); persist();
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

// ---------- Background themes (data-driven, free/rent/IAP) ----------
// Anti-rollback clock: _clockFloor only ever moves forward; if the user sets the
// device clock back, effective "now" stays at the floor so rentals can't be extended.
export function nowSecure(){
  if(!save.bgTheme) save.bgTheme = { selected:"ejderha_dagi_magarasi", owned:["ejderha_dagi_magarasi","varsayilan_acik_mavi"], bgAll:false, rent:{}, _clockFloor:0 };
  const n = Date.now();
  if(n > (save.bgTheme._clockFloor || 0)) save.bgTheme._clockFloor = n;
  return Math.max(n, save.bgTheme._clockFloor || 0);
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
  // D1-protected smart interstitial gating:
  // - Never for VIP players
  // - Never on levels 1..6, never in the first 90s of a session
  // - Never during 2.5 min rewarded-ad immunity window
  // - At most once every 2-3 levels AND >= 65s apart
  shouldShowInterstitial(level){
    if(save.vip) return false;
    if(level < (RC.interstitialStartLevel || ADMOB_CONFIG.minLevelForInterstitial)) return false;
    const now = Date.now();
    if(save.vip || save.noAds) return false;
    if(save.sessionStartAt && now - save.sessionStartAt < (ADMOB_CONFIG.firstSessionGraceMs || 0)) return false;
    if(now < save.adImmunityUntil) return false;
    if(now - save.lastInterstitialAt < Math.max(90000, (RC.interstitialCooldownSec || ADMOB_CONFIG.interstitialCooldownMs/1000) * 1000)) return false;
    return save.levelsSinceAd >= Math.max(3, ADMOB_CONFIG.interstitialLevelGap || 3);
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

// ---------- Google Play Billing IAP Bridge (cordova-plugin-purchase, no middleman) ----------
export const iap = {
  _store(){ return typeof window!=="undefined" && window.CdvPurchase && window.CdvPurchase.store; },
  _storeReady: false,
  _isNonConsumable(p){ return !!IAP_PRODUCTS[p]?.nonConsumable; },
  async _ensureStore(){
    const C = window.CdvPurchase;
    if(!C || !C.store || this._storeReady) return !!this._store();
    try{
      C.store.register(Object.keys(IAP_PRODUCTS).map(k => ({
        id: IAP_PRODUCTS[k].sku,
        platform: C.Platform.GOOGLE_PLAY,
        type: this._isNonConsumable(k) ? C.ProductType.NON_CONSUMABLE : C.ProductType.CONSUMABLE
      })));
      const errs = await C.store.initialize([C.Platform.GOOGLE_PLAY]);
      if(errs && errs.length) return false;
      await C.store.update();
      this._storeReady = true;
      return true;
    }catch(e){ return false; }
  },
  productId(p){ return IAP_PRODUCTS[p]?.sku || `com.rocketblock.${p}`; },
  _recordReceipt(p, token){
    const sku = this.productId(p), ts = Date.now();
    const sig = signReceipt(sku, ts, token);
    save.receipts.push({ sku, p, ts, sig });
    if(save.receipts.length > 50) save.receipts.shift();
    persist();
  },
  grant(p, token="local"){
    const def = IAP_PRODUCTS[p]; if(!def) return false;
    if(def.oneTime && p==="starter" && save.starterBought) return false;
    if(def.gold) addGold(def.gold);
    if(def.boosters) for(const k in def.boosters) addBooster(k, def.boosters[k]);
    if(def.vip){ save.vip = true; }
    if(p==="starter"){ save.starterBought = true; }
    if(p==="dragon_pass"){ save.dragonPass = true; }
    if(def.unlimitedEnergyHrs){
      const base = Math.max(Date.now(), save.unlimitedUntil || 0);
      save.unlimitedUntil = base + def.unlimitedEnergyHrs * 3600_000;
    }
    if(p==="piggy"){ save.piggyFilled = false; save.piggyGold = 0; }
    if(def.noAds){ save.noAds = true; }
    if(def.bgTheme){ ownBgTheme(def.bgTheme); }
    if(def.bgBundle){ if(save.bgTheme) save.bgTheme.bgAll = true; persist(); }
    this._recordReceipt(p, token);
    persist();
    ev.iapSuccess(IAP_PRODUCTS[p]?.sku, IAP_PRODUCTS[p]?.price);
    return true;
  },
  async buy(p){
    const def = IAP_PRODUCTS[p]; if(!def) return false;
    ev.iapAttempt(def.sku, def.price);
    // 1) Native Google Play Billing via cordova-plugin-purchase (no third-party service)
    if(await this._ensureStore()){
      const C = window.CdvPurchase;
      try{
        const product = C.store.get(def.sku, C.Platform.GOOGLE_PLAY);
        const offer = product && product.getOffer();
        if(!offer) return false;
        return await new Promise(res => {
          let settled = false;
          const finish = ok => { if(settled) return; settled = true; clearTimeout(timer); try{ C.store.off(onTx); }catch(_){} res(ok); };
          const timer = setTimeout(() => finish(false), 180000);
          const onTx = tx => {
            const ids = (tx.products || []).map(x => x.id || x);
            if(!ids.includes(def.sku)) return;
            if(tx.state === C.TransactionState.APPROVED){
              this.grant(p, tx.transactionId || tx.id || tx.purchaseToken || "play");
              if(tx.finish) tx.finish().catch(()=>{});
              finish(true);
            } else if(tx.state === C.TransactionState.CANCELLED){
              finish(false);
            }
          };
          C.store.when().approved(onTx);
          C.store.when().finished(onTx);
          C.store.order(offer).then(err => { if(err) finish(false); });
        });
      }catch(e){ return false; }
    }
    // 2) Web sandbox fallback (signs local receipt so shop flow is fully testable)
    return this.grant(p, "web_sandbox");
  },
  async restore(){
    if(await this._ensureStore()){
      try{
        const C = window.CdvPurchase;
        await C.store.restorePurchases();
        await C.store.update();
        for(const p of Object.keys(IAP_PRODUCTS)){
          if(this._isNonConsumable(p) && C.store.owned(IAP_PRODUCTS[p].sku)) this.grant(p, "restore");
        }
        persist();
        return true;
      }catch(e){ return false; }
    }
    // Local receipt check
    if(save.receipts.some(r => r.p === "vip")){ save.vip = true; persist(); }
    for(const r of save.receipts||[]){ const d = IAP_PRODUCTS[r.p]; if(d && d.bgTheme) ownBgTheme(d.bgTheme); if(d && d.bgBundle && save.bgTheme) save.bgTheme.bgAll = true; }
    persist();
    return true;
  }
};
