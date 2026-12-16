// Lightweight crisp inline SVG flags for all 13 supported languages (< 6 KB total, zero broken emojis!)
// Representation choices:
// - en: United States (US)
// - ar: Saudi Arabia (SA) — widely recognized pan-Arabic script emblem
const svg = (inner) => `<svg viewBox="0 0 24 16" width="20" height="14" aria-hidden="true" style="border-radius:3px;flex-shrink:0;box-shadow:0 1px 2px rgba(0,0,0,.35)">${inner}</svg>`;

export const FLAG_SVG = {
  "en": svg(`<rect width="24" height="16" fill="#B22234"/><path d="M0 2.5h24M0 5.5h24M0 8.5h24M0 11.5h24M0 14.5h24" stroke="#fff" stroke-width="1.3"/><rect width="10.5" height="8.6" fill="#3C3B6E"/><g fill="#fff"><circle cx="2.2" cy="2" r=".7"/><circle cx="5.2" cy="2" r=".7"/><circle cx="8.2" cy="2" r=".7"/><circle cx="3.7" cy="4.3" r=".7"/><circle cx="6.7" cy="4.3" r=".7"/><circle cx="2.2" cy="6.6" r=".7"/><circle cx="5.2" cy="6.6" r=".7"/><circle cx="8.2" cy="6.6" r=".7"/></g>`),
  "tr": svg(`<rect width="24" height="16" fill="#E30A17"/><circle cx="10" cy="8" r="4.4" fill="#fff"/><circle cx="11.2" cy="8" r="3.5" fill="#E30A17"/><polygon points="15.8,8 13.7,8.7 15,7 15,9 13.7,7.3" fill="#fff"/>`),
  "es": svg(`<rect width="24" height="16" fill="#AA151B"/><rect y="4" width="24" height="8" fill="#F1BF00"/><rect x="5" y="5.8" width="2.8" height="4.4" rx=".8" fill="#AA151B"/>`),
  "pt-BR": svg(`<rect width="24" height="16" fill="#009C3B"/><polygon points="12,2 21.5,8 12,14 2.5,8" fill="#FFDF00"/><circle cx="12" cy="8" r="3.4" fill="#002776"/><path d="M8.8 7.5q3.2-1.2 6.4.8" stroke="#fff" stroke-width=".85" fill="none"/>`),
  "ru": svg(`<rect width="24" height="5.4" fill="#fff"/><rect y="5.3" width="24" height="5.4" fill="#0039A6"/><rect y="10.6" width="24" height="5.4" fill="#D52B1E"/>`),
  "de": svg(`<rect width="24" height="5.4" fill="#111"/><rect y="5.3" width="24" height="5.4" fill="#DD0000"/><rect y="10.6" width="24" height="5.4" fill="#FFCE00"/>`),
  "fr": svg(`<rect width="8" height="16" fill="#002395"/><rect x="8" width="8" height="16" fill="#fff"/><rect x="16" width="8" height="16" fill="#ED2939"/>`),
  "ar": svg(`<rect width="24" height="16" fill="#006C35"/><path d="M5 6.4h14M6.5 8.8h11" stroke="#fff" stroke-width="1.35" stroke-linecap="round"/><path d="M7 11.8h10" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/><circle cx="17.8" cy="11.8" r=".8" fill="#fff"/>`),
  "hi": svg(`<rect width="24" height="5.4" fill="#FF9933"/><rect y="5.3" width="24" height="5.4" fill="#fff"/><rect y="10.6" width="24" height="5.4" fill="#138808"/><circle cx="12" cy="8" r="2" fill="none" stroke="#000080" stroke-width=".9"/>`),
  "id": svg(`<rect width="24" height="8" fill="#CE1126"/><rect y="8" width="24" height="8" fill="#fff"/>`),
  "ja": svg(`<rect width="24" height="16" fill="#fff"/><circle cx="12" cy="8" r="4.5" fill="#BC002D"/>`),
  "ko": svg(`<rect width="24" height="16" fill="#fff"/><circle cx="12" cy="8" r="4" fill="#CD2E3A"/><path d="M8 8a4 4 0 0 0 8 0 2 2 0 0 1-4 0 2 2 0 0 0-4 0z" fill="#0047A0"/><g stroke="#111" stroke-width=".9"><path d="M3.5 3.5l2 2M4.8 2.2l2 2M18.5 3.5l-2 2M19.8 4.8l-2 2M3.5 12.5l2-2M4.8 13.8l2-2M18.5 12.5l-2-2M19.8 11.2l-2-2"/></g>`),
  "zh-CN": svg(`<rect width="24" height="16" fill="#DE2910"/><polygon points="5,3 5.7,5.2 8,5.2 6.1,6.5 6.8,8.7 5,7.3 3.2,8.7 3.9,6.5 2,5.2 4.3,5.2" fill="#FFDE00"/><g fill="#FFDE00"><circle cx="10" cy="3.2" r=".75"/><circle cx="11.4" cy="5.2" r=".75"/><circle cx="11.4" cy="7.5" r=".75"/><circle cx="10" cy="9.4" r=".75"/></g>`)
};
