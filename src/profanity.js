// Local-only Dragon House name sanitizer & extensible profanity filter (TR / EN / universal).
// Names are NEVER transmitted over the network; stored strictly on-device.

const BLOCKED_ROOTS = [
  // Turkish
  "amk","aq","amq","orospu","oruspu","piç","pic","sik","siktir","sikerim","yarrak","yarak",
  "göt","gotveren","ibne","pezevenk","kahpe","şerefsiz","serefsiz","puşt","pust","oç","oc",
  "ananı","anani","amına","amina","mal","gerizekalı","gerizekali","salak","aptal","fahişe","fahise",
  "bok","yavşak","yavsak","dalyarak","kaltak","sürtük","surtuk","haysiyetsiz","çüş",
  // English & universal
  "fuck","fucker","fucking","fuk","fck","shit","sh1t","bitch","btch","asshole","bastard",
  "dick","cock","pussy","cunt","slut","whore","nigger","nigga","faggot","fag","retard",
  "porn","sex","nazi","hitler","rape","kill","suicide","penis","vagina","boob","tits",
  "puta","mierda","cabron","pendejo","merde","putain","scheisse","arschloch","blyat","suka","cyka"
];

const LEET_MAP = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i" };

export function normalizeForFilter(str){
  const lower = String(str || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[013457@$!]/g, ch => LEET_MAP[ch] || ch)
    .replace(/[^a-zçğıöşü\u0600-\u06ff\u0900-\u097f\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af\u0400-\u04ff]/g, "");
  return lower.replace(/(.)\1{2,}/g, "$1$1");
}

export function isHouseNameBlocked(raw){
  const norm = normalizeForFilter(raw);
  if (!norm) return false;
  for (let i = 0; i < BLOCKED_ROOTS.length; i++) {
    const w = BLOCKED_ROOTS[i];
    if (w.length <= 2) {
      if (norm === w) return true;
    } else if (norm.includes(w)) {
      return true;
    }
  }
  return false;
}

export function sanitizeHouseName(raw, fallback = "Ejderha Evi", maxLen = 14){
  // Strip HTML tags, angle brackets, control chars, collapse whitespace
  const cleaned = String(raw || "")
    .replace(/<[^>]*>/g, "")
    .replace(/[<>`"'\\]/g, "")
    .replace(/[\x00-\x1f\x7f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return { ok: true, value: fallback, empty: true };
  // Grapheme-safe slice (keeps surrogate pairs intact)
  const chars = Array.from(cleaned).slice(0, maxLen).join("").trim();
  if (!chars) return { ok: true, value: fallback, empty: true };
  if (isHouseNameBlocked(chars)) {
    return { ok: false, value: fallback, rejected: true };
  }
  return { ok: true, value: chars, empty: false };
}
