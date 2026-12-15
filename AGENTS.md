# Gumball Farm — 3D Match-3

Vite + Three.js + postprocessing + gsap + cannon-es mobile match-3 game.

## Commands
- Dev: `npm run dev` (vite)
- Build: `npm run build`
- Android: `npm run build && npx cap sync android` (requires Android SDK)

## Structure
- `src/main.js` — renderer, scenes, loop, UI wiring, input
- `src/board.js` — match-3 engine, specials, blockers, goals
- `src/world.js` — table, dragon, village, cannon-es particles
- `src/save.js` — persistence, boosters, piggy, AdMob/IAP (Capacitor + web fallback)
- `src/i18n.js` — 10 languages (en,tr,es,pt,de,fr,ko,ar native; ru,ja fall back to EN — font/IME source limitation, fill STR.ru/STR.ja)
- `src/audio.js` — WebAudio synth SFX

## Config needed before store release
- `capacitor.config.json` → real AdMob app IDs
- IAP runs on `cordova-plugin-purchase` (CdvPurchase.store) — direct Google Play Billing, no RevenueCat/third-party key needed
- Product IDs / prices live in `IAP_PRODUCTS` (src/iap_config.js)
