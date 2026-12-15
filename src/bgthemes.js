// Data-driven background theme system.
// themes.json -> assets/backgrounds/<id>/*.webp (2-3 static layers, cover-fit, NO animation).
// Only the ACTIVE theme's images are ever fetched. Missing/invalid files fall back to
// a generated placeholder gradient so the game always has a valid backdrop.
import {
  save, persist, selectBgTheme, activeBgThemeId, bgThemeOwned, bgThemeRentInfo,
  setBgThemeMeta, bgThemeMeta, nowSecure
} from "./save.js";

const DEFAULT_THEMES = [
  { id:"varsayilan_acik_mavi", ad:"Varsayılan Açık Mavi", adEn:"Default Sky Blue", onizleme:"#8ecbff", erisim:"free",
    katmanlar:[{ dosya:null, derinlik:0, gradient:"radial-gradient(ellipse 70% 52% at 50% 44%, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0) 70%), linear-gradient(180deg,#dcf2ff 0%,#b7ddff 40%,#93c8f7 75%,#7fb0ef 100%)" }] },
  { id:"ejderha_dagi_magarasi", ad:"Ejderha Dağı Mağarası", adEn:"Dragon Mountain Cave", onizleme:"#3b2a55", erisim:"rent", kiraSureMs:10800000, kiraLimitMs:86400000, iapProductId:"com.rocketblock.bg_dragon_cave",
    katmanlar:[{dosya:"sky.webp",derinlik:0},{dosya:"mid.webp",derinlik:1},{dosya:"fg.webp",derinlik:2}] },
  { id:"zumrut_ova", ad:"Zümrüt Ova", adEn:"Emerald Meadow", onizleme:"#7ed491", erisim:"rent", kiraSureMs:10800000, kiraLimitMs:86400000, iapProductId:"com.rocketblock.bg_emerald_meadow",
    katmanlar:[{dosya:"sky.webp",derinlik:0},{dosya:"mid.webp",derinlik:1},{dosya:"fg.webp",derinlik:2}] },
  { id:"volkan_kalbi", ad:"Volkan Kalbi", adEn:"Volcano Heart", onizleme:"#ff7a4d", erisim:"rent", kiraSureMs:10800000, kiraLimitMs:86400000, iapProductId:"com.rocketblock.bg_volcano_heart",
    katmanlar:[{dosya:"sky.webp",derinlik:0},{dosya:"mid.webp",derinlik:1},{dosya:"fg.webp",derinlik:2}] },
  { id:"karli_zirve", ad:"Kararlı Zirve", adEn:"Snowy Summit", onizleme:"#cfe8ff", erisim:"rent", kiraSureMs:10800000, kiraLimitMs:86400000, iapProductId:"com.rocketblock.bg_snowy_summit",
    katmanlar:[{dosya:"sky.webp",derinlik:0},{dosya:"mid.webp",derinlik:1},{dosya:"fg.webp",derinlik:2}] },
  { id:"bulut_adalari", ad:"Bulut Adaları", adEn:"Cloud Isles", onizleme:"#ffd9ec", erisim:"rent", kiraSureMs:10800000, kiraLimitMs:86400000, iapProductId:"com.rocketblock.bg_cloud_isles",
    katmanlar:[{dosya:"sky.webp",derinlik:0},{dosya:"mid.webp",derinlik:1},{dosya:"fg.webp",derinlik:2}] }
];

let themes = DEFAULT_THEMES;
let bundleData = null;
let ready = false;
const imgState = new Map(); // url -> "loading"|"ok"|"fail"
let appliedId = null;
let stackA = null, stackB = null, front = 0;
let previewBackup = null;
let previewTimer = null;
// Optional 3D diorama renderer hook (src/themelib.js). When registered, theme
// visuals are applied to the WebGL scene instead of the CSS layer stacks.
let applyHook = null;
export function setBgApplyHook(fn){ applyHook = typeof fn === "function" ? fn : null; }

function themeById(id){ return themes.find(t => t.id === id) || themes[0]; }
export function listBgThemes(){ return themes; }
export function getBgTheme(id){ return themeById(id); }

function layerUrl(themeId, file){ return `assets/backgrounds/${themeId}/${file}`; }

// Deterministic soft placeholder gradient per theme+depth (used until WebP arrives / on 404)
function placeholderGradient(theme, depth){
  const hex = theme.onizleme || "#8ecbff";
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const mix = (f, target) => Math.round(r + (target - r) * f) + "," + Math.round(g + (target - g) * f) + "," + Math.round(b + (target - b) * f);
  // depth 0 = lightest (sky), depth 2 = deepest (foreground haze)
  const stops = depth === 0
    ? [`rgba(${mix(0.55,255)},0.95) 0%`, `rgba(${mix(0.15,255)},0.95) 55%`, `rgba(${mix(0,255)},0.95) 100%`]
    : depth === 1
    ? [`rgba(${mix(0.35,255)},0.55) 0%`, `rgba(${mix(0.1,180)},0.5) 60%`, `rgba(${mix(0,120)},0.45) 100%`]
    : [`rgba(${mix(0.15,255)},0.35) 0%`, `rgba(${mix(0,140)},0.4) 100%`];
  return `linear-gradient(180deg,${stops.join(",")})`;
}

function ensureStacks(){
  const fx = document.getElementById("bgFX");
  if(!fx) return false;
  if(!stackA){
    stackA = document.createElement("div"); stackA.className = "bg-stack"; stackA.id = "bgStackA";
    stackB = document.createElement("div"); stackB.className = "bg-stack"; stackB.id = "bgStackB";
    fx.appendChild(stackA); fx.appendChild(stackB);
  }
  return true;
}

function buildStack(theme){
  const stack = document.createElement("div");
  stack.className = "bg-stack-inner";
  // Base safe-area wash so notched edges never show raw theme edges
  const base = document.createElement("div");
  base.className = "bg-layer bg-base";
  base.style.background = theme.katmanlar[0]?.gradient || placeholderGradient(theme, 0);
  stack.appendChild(base);
  for(const L of (theme.katmanlar || [])){
    const d = document.createElement("div");
    d.className = "bg-layer" + (L.derinlik ? " fg" : "");
    const ph = placeholderGradient(theme, L.derinlik || 0);
    if(L.dosya){
      const url = layerUrl(theme.id, L.dosya);
      const st = imgState.get(url);
      d.dataset.url = url;
      if(st === "ok"){
        d.style.background = `url("${url}") center 42% / cover no-repeat, ${ph}`;
      } else if(st === "fail"){
        d.style.background = ph;
      } else {
        // still loading: placeholder now; the <img> onload patches this layer in place (no re-apply/flicker)
        d.style.background = ph;
        preloadImage(theme.id, L.dosya);
      }
    } else {
      d.style.background = L.gradient || ph;
    }
    stack.appendChild(d);
  }
  return stack;
}

function preloadImage(themeId, file){
  const url = layerUrl(themeId, file);
  if(imgState.has(url)) return;
  imgState.set(url, "loading");
  const im = new Image();
  im.onload = () => {
    imgState.set(url, "ok");
    // Patch any visible layer still showing the placeholder — zero re-layout, zero flicker
    const fx = document.getElementById("bgFX");
    if(fx) fx.querySelectorAll(".bg-layer[data-url]").forEach(el => {
      if(el.dataset.url === url){
        el.style.backgroundImage = `url("${url}")`;
        el.style.backgroundSize = "cover";
        el.style.backgroundPosition = "center 42%";
        el.style.backgroundRepeat = "no-repeat";
      }
    });
  };
  im.onerror = () => { imgState.set(url, "fail"); };
  im.src = url;
}

// Composite CSS for the shop preview swatch: real layers if loaded, else placeholders
export function bgThemePreviewCss(id){
  const theme = themeById(id);
  const parts = [];
  for(const L of (theme.katmanlar || [])){
    if(L.dosya){
      const url = layerUrl(theme.id, L.dosya);
      if(imgState.get(url) === "ok") parts.push(`url("${url}") center / cover no-repeat`);
    } else if(L.gradient){ parts.push(L.gradient); }
    else parts.push(placeholderGradient(theme, L.derinlik || 0));
  }
  if(!parts.length) parts.push(placeholderGradient(theme, 0));
  return parts.join(", ");
}

function swapStacks(theme, instant){
  if(!ensureStacks()) return;
  const back = front === 0 ? stackB : stackA;
  const fore = front === 0 ? stackA : stackB;
  fore.innerHTML = "";
  fore.appendChild(buildStack(theme));
  fore.style.transition = "opacity .25s ease";
  fore.style.opacity = "1";
  back.style.transition = "opacity .25s ease";
  back.style.opacity = "0";
  front = 1 - front;
  setTimeout(() => { if(back !== (front === 0 ? stackB : stackA)) back.innerHTML = ""; }, 320);
  appliedId = theme.id;
}

export function applyBgTheme(id, instant = false){
  const theme = themeById(id);
  if(applyHook){
    appliedId = theme.id;
    try{ applyHook(theme.id); }catch(e){ console.warn("[bg3d] apply failed", e); }
    return;
  }
  for(const L of (theme.katmanlar || [])) if(L.dosya) preloadImage(theme.id, L.dosya);
  swapStacks(theme, instant);
}

export function applyActiveTheme(instant = false){
  applyBgTheme(activeBgThemeId(), instant);
}

// Shop "Dene" trial: temporarily show a theme, auto-revert after ms
export function previewBgTheme(id, ms = 14000){
  if(previewBackup === null) previewBackup = appliedId || activeBgThemeId();
  applyBgTheme(id);
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => { previewBgThemeEnd(); }, ms);
}
export function previewBgThemeEnd(){
  if(previewBackup === null) return;
  const back = previewBackup; previewBackup = null;
  clearTimeout(previewTimer); previewTimer = null;
  applyBgTheme(back);
}
export function isPreviewing(){ return previewBackup !== null; }

// Called once at boot (and again after themes.json arrives)
export async function initBgThemes(){
  try{
    const r = await fetch("assets/themes.json", { cache: "no-cache" });
    if(r.ok){
      const j = await r.json();
      if(j && Array.isArray(j.themes) && j.themes.length){
        themes = j.themes;
        bundleData = j.bundle || null;
      }
    }
  }catch(e){}
  setBgThemeMeta(themes);
  ready = true;
  applyActiveTheme(true);
}
export function appliedBgId(){ return appliedId; }
export function bgThemesReady(){ return ready; }
export function getBgBundle(){ return bundleData; }

// Re-validate rental/ownership; returns true if the visible theme had to change.
// In-game expiry is deferred to afterPlacement (never mid-drag/mid-move visuals).
export function bgThemeStillValid(){
  const id = appliedId || activeBgThemeId();
  const t = bgThemeMeta(id);
  if(!t) return true;
  if(t.erisim === "free") return true;
  if(bgThemeOwned(id, t.erisim)) return true;
  return bgThemeRentInfo(id).active;
}
export { selectBgTheme };
export function tickBgTheme(){
  const want = activeBgThemeId();
  if(want !== appliedId) applyActiveTheme();
}
export { nowSecure };
