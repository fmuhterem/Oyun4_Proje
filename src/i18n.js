// 13-Language Localization System (locales/<code >.json) with Auto-Detect, RTL (ar), Intl & EN fallback.
import en from "./locales/en.json";
import tr from "./locales/tr.json";
import es from "./locales/es.json";
import ptBR from "./locales/pt-BR.json";
import ru from "./locales/ru.json";
import de from "./locales/de.json";
import fr from "./locales/fr.json";
import ar from "./locales/ar.json";
import hi from "./locales/hi.json";
import id from "./locales/id.json";
import ja from "./locales/ja.json";
import ko from "./locales/ko.json";
import zhCN from "./locales/zh-CN.json";

export const LOCALE_META = [
  { code: "en",    label: "English",         rtl: false },
  { code: "tr",    label: "Türkçe",          rtl: false },
  { code: "es",    label: "Español",         rtl: false },
  { code: "pt-BR", label: "Português (BR)",  rtl: false },
  { code: "ru",    label: "Русский",         rtl: false },
  { code: "de",    label: "Deutsch",         rtl: false },
  { code: "fr",    label: "Français",        rtl: false },
  { code: "ar",    label: "العربية",         rtl: true  },
  { code: "hi",    label: "हिन्दी",           rtl: false },
  { code: "id",    label: "Bahasa Indonesia",rtl: false },
  { code: "ja",    label: "日本語",           rtl: false },
  { code: "ko",    label: "한국어",           rtl: false },
  { code: "zh-CN", label: "简体中文",         rtl: false }
];

const DICTS = { en, tr, es, "pt-BR": ptBR, ru, de, fr, ar, hi, id, ja, ko, "zh-CN": zhCN };
export const LANGS = LOCALE_META.map(m => m.code);

export function detectDeviceLang(){
  try {
    const rawList = (typeof navigator !== "undefined" && (navigator.languages?.length ? navigator.languages : [navigator.language])) || [];
    for (const raw of rawList) {
      if (!raw) continue;
      const norm = String(raw).replace("_", "-");
      if (DICTS[norm]) return norm;
      const low = norm.toLowerCase();
      if (low.startsWith("pt")) return "pt-BR";
      if (low.startsWith("zh")) return "zh-CN";
      const base = low.split("-")[0];
      if (DICTS[base]) return base;
    }
  } catch (_) {}
  return "en";
}

let cur = detectDeviceLang();
let _numFmt = null;

function applyDocumentDir(){
  if (typeof document === "undefined") return;
  const meta = LOCALE_META.find(m => m.code === cur);
  const isRtl = !!(meta && meta.rtl);
  document.documentElement.lang = cur;
  document.documentElement.dir = isRtl ? "rtl" : "ltr";
}

export function setLang(l){
  if (l && DICTS[l]) cur = l;
  else if (!l) cur = detectDeviceLang();
  else cur = "en";
  try { _numFmt = new Intl.NumberFormat(cur); } catch (_) { _numFmt = null; }
  applyDocumentDir();
}
export function getLang(){ return cur; }
export function isRTL(){ return cur === "ar"; }
export function fmtNum(n){
  const v = Number(n) || 0;
  try { return _numFmt ? _numFmt.format(v) : String(v); } catch (_) { return String(v); }
}
export function t(key, vars){
  const localized = DICTS[cur] && DICTS[cur][key];
  const english = DICTS.en && DICTS.en[key];
  let s = typeof localized === "string" && localized.trim()
    ? localized
    : typeof english === "string" && english.trim() && english !== key
      ? english
      : String(key || "").replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase()) || "Unavailable";
  if (vars) for (const k in vars) s = s.replace(`{${k}}`, vars[k]);
  return s;
}
export function getChatPairs(){ return []; }

applyDocumentDir();
