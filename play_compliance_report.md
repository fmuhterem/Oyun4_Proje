# Google Play & AdMob Compliance Audit Report — EmberBrick 3D

> **Disclaimer:** This document is a technical risk-reduction checklist, **not legal advice**. Before publishing to Google Play, review your final Play Console declarations, Privacy Policy, and AdMob settings with legal counsel if uncertain. Items requiring your manual verification or legal confirmation are marked **[MANUAL / VERIFY]**.

---

## 1. Audit Summary & Fixes Applied

| Area | Status | Findings & Actions Taken |
| --- | --- | --- |
| **Ads & AdMob Policy** | Fixed & Verified | Rewarded ads are strictly opt-in (user clicks clear `▶ Reklam` CTA). Right-edge Toast offer sits at thumb height away from HUD/tray/booster buttons, never wobbles, has a clear `✕` button, and never fires mid-drag. Interstitials NEVER show mid-game (only after Game Over / every 4th completed level). `src/admob_config.js` now separates test IDs from `src/admob_prod.json` (`useProductionIds: false` until release) and sets `tagForChildDirectedTreatment: false`, `tagForUnderAgeOfConsent: false`, `maxAdContentRating: "T"` (13+). UMP consent runs before AdMob init and sends `npa: true` (non-personalized ads) whenever consent is not explicitly obtained. |
| **In-App Purchases (Play Billing)** | Verified | All digital real-money items use `cordova-plugin-purchase` (`CdvPurchase.store` / Google Play Billing) with live localized prices (`iap.getPriceState`), zero fake discounts, zero countdown timers, honest badges (`En İyi Değer`, `Tek Seferlik`, `Sınırsız`), and working **Restore Purchases** (`iap.restore()`). Boosters are NEVER purchasable with gold. |
| **Random Rewards (Wheel & Chest)** | Verified | Both the **Mystery Chest** (`ECONOMY.mysteryChest.tiers` via `getMysteryChestOdds()`) and the **Daily Prize Wheel** (`ECONOMY.wheel.slices` via `getEffectiveWheelSlices()`) compute drop probabilities and UI percentage tables from the **exact same single source of truth** (`src/economy.json`). Mystery Chest is **gold-only** (zero real money), clearly displays timed durations (24–72h) and Pity counter (`N/5`). |
| **Trademarks & Copyright** | Audited & Cleaned | Scanned `src/`, `index.html`, `src/locales/*.json`, `package.json`, `strings.xml`. **0 trademarked terms** in user-facing UI, locales, app icons, or `strings.xml`. Cleaned `"Block Blast"` from `package.json` description. Remaining internal-only code comments referencing external games (e.g. `src/world.js`, `src/blocks.js`, legacy unused `src/board.js`) are **completely stripped from production APK** by Vite/esbuild + `javascript-obfuscator`. Created `THIRD_PARTY_LICENSES.md`. |
| **Privacy & Permissions** | Verified | `GAME_CONFIG.privacyPolicyUrl` (`https://emberbrick3d.com/privacy`) and `privacyContactEmail` configured; scrollable in-app Privacy Policy + browser open button + UMP Ad Preferences button implemented in Settings. `AndroidManifest.xml` has minimal permissions only (`INTERNET`, `ACCESS_NETWORK_STATE`, `AD_ID`, `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `VIBRATE` — zero storage/location/camera/contacts permissions). |
| **User-Generated Content (UGC)** | Verified | The only user text input is **Dragon House Name** (`max 14 chars`, local-only `save.dragonHouseName`). Verified zero network transmission (never sent to Firebase, analytics, or share card). Protected by `src/profanity.js` (TR/EN/universal filter + HTML tag stripping + canvas `fillText` rendering). |
| **Android Release & Security** | Hardened | `targetSdkVersion = 37` (exceeds Play's current API 35 minimum — **[VERIFY]** before Play upload that your chosen Android SDK 35/36/37 is accepted by Play Console), 64-bit (`arm64-v8a`, `armeabi-v7a`), R8 `minifyEnabled true` + `shrinkResources true`, AAB split config ready, release `signingConfigs` template added (`keystore.properties`). `WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)` disables WebView debugging in release. `window.__rb` and all `?debug`/`?demo`/`?benchclearfx` hooks are strictly guarded by `import.meta.env.DEV` (stripped from release). |
| **JS Code Protection** | Hardened *(Honest Scope)* | Added build-time `javascript-obfuscator` (RC4 string-array encoding, rotation/shuffle, hex identifier mangling, `sourcemap: false`, zero comments) in `vite.config.js` + Android R8 shrinking. **Honest technical note:** Because Android WebView executes JavaScript in V8 at runtime, no client-side JS obfuscation is 100% mathematically unbreakable against a determined reverse engineer with a rooted device; however, plaintext source code, variable names, strings, and comments are unreadable inside the APK. |

---

## 2. Manual Steps Remaining Before Play Store Release **[MANUAL / VERIFY]**

1. **Host Live Privacy Policy URL**: Publish your privacy policy at `https://emberbrick3d.com/privacy` (or update `GAME_CONFIG.privacyPolicyUrl` & `privacyContactEmail` in `src/game_config.js` to your live URL/email).
2. **Real AdMob App ID & Ad Units**:
   - Replace the test `APPLICATION_ID` (`ca-app-pub-3940256099942544~3347511713`) in `android/app/src/main/AndroidManifest.xml` AND `capacitor.config.json` with your live AdMob App ID (`ca-app-pub-1981864744211677~8530915374`).
   - Set `"useProductionIds": true` in `src/admob_prod.json` ONLY right before building the release AAB (never click live ads on test devices!).
   - In AdMob Console -> Privacy & Messaging -> create & publish your **GDPR (EEA/UK)** and **US States** UMP consent messages so `showConsentForm()` / `showPrivacyOptionsForm()` serve your real consent form.
3. **Google Play Console Store Link**: Once your store listing URL exists, fill `GAME_CONFIG.STORE_URL` in `src/game_config.js`.
4. **Google Play Billing SKUs**: Create all product IDs defined in `src/iap_config.js` in Play Console -> Monetize -> In-app products (matching exact consumable vs non-consumable types).
5. **Release Keystore & Signed AAB**:
   - Create `android/keystore.properties` (keep out of git!) with `storeFile`, `storePassword`, `keyAlias`, `keyPassword`.
   - Build release AAB: `npm run build && npx cap sync android && cd android && .\gradlew.bat bundleRelease --no-daemon`.
6. **Verify `targetSdkVersion` (`android/variables.gradle`)**: Currently `compileSdkVersion = 37` / `targetSdkVersion = 37`. **[VERIFY]** If Play Console rejects preview SDK 37 at upload time, pin both to `35` or `36` (the latest stable Play-accepted API level).
7. **Remove Legacy Unused `src/board.js`**: `src/board.js` is not imported by the bundle (already tree-shaken out of APK), but delete it from git if you want a 100% clean repo.
8. **Optional Firebase `google-services.json`**: If enabling Firebase Analytics/Crashlytics in production, place your real `android/app/google-services.json` before building release (keep private/verified in Data Safety).

---

## 3. Google Play Console — Data Safety Form Draft **[VERIFY]**

- **Does your app collect or share any of the required user data types?** -> **Yes**
- **Is all of the user data collected by your app encrypted in transit?** -> **Yes** (HTTPS/TLS via Google AdMob, Google Play Billing, Firebase SDKs)
- **Do you provide a way for users to request that their data is deleted?** -> **Yes** (Privacy Policy URL + contact email; local game save can also be wiped via Settings -> Reset)
- **Data Types Collected / Shared**:
  1. **Device or other IDs (Advertising ID / AD_ID)**
     - Collected & Shared (Google AdMob SDK)
     - Purposes: Advertising or marketing, Analytics, Fraud prevention & security
     - Optional / Consent-gated in EEA/UK via UMP
  2. **Financial info -> Purchase history**
     - Collected (Google Play Billing / `cordova-plugin-purchase` receipts)
     - Purposes: App functionality (unlocking/restoring owned items), Fraud prevention
  3. **App info and performance -> Crash logs & Diagnostics** *(if Firebase Crashlytics enabled)*
     - Collected (Firebase Crashlytics / Analytics)
     - Purposes: Analytics, App functionality / stability
  4. **App activity -> App interactions** *(if Firebase Analytics enabled)*
     - Collected (gameplay events: session start, line clear, offer shown/accepted)
     - Purposes: Analytics
- **NOT Collected**: Name, Email, Phone, Precise Location, Photos/Videos, Contacts, Health, Messages, User-entered Dragon House Name (stays 100% on-device).

---

## 4. Google Play Console — Content Rating (IARC) & Target Audience Draft **[VERIFY]**

- **Target Age Group**: **13–15, 16–17, 18+** (Do **NOT** select under-13 / Families unless you switch AdMob to child-directed mode and remove personalized ads & UMP adult flows).
- **Appeal to Children**: Verify store listing graphics/copy accurately target general puzzle players (13+) so Play does not flag unintentional child appeal.
- **IARC Questionnaire**:
  - Category: **Game**
  - Violence / Gore / Fear / Sexual Content / Profanity / Drugs / Gambling: **No** (Cartoon brick popping & stylized fantasy dragon flame; Mystery Chest uses free earned gold only, no real-money gambling or cash-out).
  - User-to-user interaction / chat / sharing personal info: **No** (House name is local-only; Share button shares a static local score image via Android OS share sheet with no in-app social network).
  - Digital Purchases: **Yes** (In-app purchases via Google Play Billing).
  - Ads: **Yes** (AdMob rewarded & interstitial ads).
  - Expected Rating: **PEGI 3 / Everyone (E)** with *In-Game Purchases* & *Contains Ads* disclosures.
