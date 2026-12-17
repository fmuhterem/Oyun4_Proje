# Drakoblock — Google Play Release Audit

**Audit date:** 2026-12-17
**Scope:** local source, merged Android manifests, and Android build outputs. This is a technical checklist, not legal advice or a completed Play Console submission.

## Build result

- `npm run build`: passed. Vite produces an ES module entry (`type="module"`), not an IIFE.
- `npx cap sync android`: passed.
- Android `assembleDebug`, `assembleRelease`, and `bundleRelease`: passed with Android Studio JDK 21. Release was built with the local signing configuration, without `-PunsignedRelease=true`.
- Final outputs:
  - Debug APK: `android/app/build/outputs/apk/debug/app-debug.apk` — 41,772,530 bytes.
  - Signed release APK: `android/app/build/outputs/apk/release/app-release.apk` — 9,994,523 bytes.
  - Signed release AAB: `android/app/build/outputs/bundle/release/app-release.aab` — 12,540,946 bytes.
- `apksigner verify` passed for the APK; `jarsigner -verify` passed for the AAB. The signing certificate SHA-256 fingerprint is `cec8b718df95c8b1e5bdbee6eb5c6b671242a242644c6e1f1d95949cc749105d`. Confirm this matches the upload certificate configured in Play Console before uploading, especially if this application ID has already been registered.
- Release minification and resource shrinking are enabled (`minifyEnabled true`, `shrinkResources true`); `minifyReleaseWithR8` ran successfully. The AAB contains the R8 mapping metadata.
- Non-blocking Gradle warnings remain for the experimental `android.overridePathCheck` option and `flatDir` repositories.

## Android and Play checks

- **SDK:** merged release manifest has `minSdk 26`, `targetSdk 37` (Android 17 / platform API 37). Google Play’s published mobile minimum is API 36 from 2026-08-31; target 37 meets it. See [Google Play target API requirements](https://developer.android.com/google/play/requirements/target-sdk).
- **Orientation:** release APK is portrait-locked. No code accessing `Settings.System`, `Settings.Global`, or `WRITE_SETTINGS` was found; fullscreen handling only changes the app window’s system-bar visibility.
- **WebView debugging:** release APK is not marked debuggable. `MainActivity` enables WebView debugging only when the installed application has `FLAG_DEBUGGABLE`.
- **AdMob variants:** debug BuildConfig uses Google’s test app/unit IDs and a test-device ID; release BuildConfig uses the production values in `src/admob_prod.json`, with test mode false and no test-device ID. Production JavaScript contains no test ad IDs or debug/benchmark hooks. The standard Google test interstitial/rewarded unit-ID strings are still present inside the Google Mobile Ads SDK DEX in both variants; they are SDK constants, not the IDs selected by the release bridge. Release DEX does not contain the test app ID or test-device ID.
- **`import.meta`:** production contains no `import.meta.env`. Vite emits a native ES module; its module-preload runtime may use `import.meta.resolve`/`import.meta.url`, which remain valid in that format. There is no IIFE substitution problem.
- **Merged release permissions:** the app declares `INTERNET`, `ACCESS_NETWORK_STATE`, and `AD_ID`; notifications/haptics and purchases also require `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `VIBRATE`, and Play Billing’s `com.android.vending.BILLING`. SDK manifests add `WAKE_LOCK` (Firebase Analytics), `READ_BASIC_PHONE_STATE` and the three `ACCESS_ADSERVICES_*` permissions (Google Mobile Ads), `BIND_GET_INSTALL_REFERRER_SERVICE` (Google measurement), and `FOREGROUND_SERVICE` (AndroidX WorkManager). Android also merges an app-scoped signature permission for non-exported dynamic receivers. These SDK-added permissions should be included in the final Play/Data Safety review. No storage, location, camera, or contacts permissions are present.
- **Backups:** Android cloud backup and device-transfer backup are disabled so the Dragon House name remains on this device. This also means other local progress is not restored from Android backup.

## AAB size inventory

Largest entries by **uncompressed** size (the AAB itself is 12,540,946 bytes):

| Bytes | AAB entry |
| ---: | --- |
| 44,576,692 | `BUNDLE-METADATA/com.android.tools.build.obfuscation/proguard.map` |
| 8,133,328 | `base/dex/classes.dex` |
| 1,970,110 | `base/assets/public/assets/index-DmrbsD3f.js` |
| 1,499,465 | `base/root/META-INF/webview-native-ui-engine/native-ui-png/Rust-standard-library.html` |
| 1,451,424 | `base/lib/arm64-v8a/libnative_ui_png.so` |
| 1,353,910 | `base/assets/public/app-icon.png` |
| 1,073,880 | `base/lib/armeabi-v7a/libnative_ui_png.so` |
| 799,639 | `base/root/META-INF/webview-native-ui-engine/native-ui-png/Android-NDK-NOTICE.toolchain` |
| 516,438 | `base/root/META-INF/webview-native-ui-engine/native-ui-png/Android-NDK-NOTICE` |
| 515,434 | `base/assets/public/plugins/cordova-plugin-purchase/www/store.js` |

The large `proguard.map` is bundle metadata for deobfuscation, not a normal app asset delivered in an installed APK. The production web build now cleans `dist` before each build; consecutive builds were verified to retain only the current assets rather than stale hashed bundles.

## Privacy and Data Safety

- Bilingual mobile-friendly policy: [`docs/privacy.html`](docs/privacy.html).
- Play Console working draft: [`data_safety.md`](data_safety.md).
- The policy covers AdMob advertising ID/ad interactions and device/app information; Play Billing transactions; Firebase Analytics events and app/device data; Crashlytics reports and diagnostics; local-only Dragon House name; deletion/contact; and age 13+.
- Purchase tokens are not sent to a developer-operated server. The app now also avoids writing transaction IDs or purchase tokens to its own console logs.
- The game already exposes a localized privacy summary from Settings. The full bilingual policy is in [`docs/privacy.html`](docs/privacy.html), but its configured URL (`https://fmuhterem.github.io/Oyun4_Proje/privacy.html`) currently returns HTTP 404. There is no Git remote configured, so Pages could not be published from this workspace. The public policy URL is a release blocker; publish the `docs/` page over HTTPS and verify it before submitting to Play.

## Libraries, assets, unused candidates, and marks

- Library and asset inventory: [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md). No font files are bundled; audio is synthesized in code; board/dragon/house graphics are procedural.
- `src/board.js` has no imports; `public/assets/audio/sounds.json` has no code references. Direct npm dependencies `firebase` and `@opentelemetry/api` are not imported from `src/`; the separately listed Capacitor Firebase plugins are used.
- The code, UI/locales, and Android resource text were scanned for the requested competitor/brick-brand names; no matching user-facing text or logo text remains. The publisher reports AI generation for the notification JPGs, but there are no generator, prompt, or license records to independently confirm commercial rights. The code-generated icon and notification images have a prominent studded toy-block look; no wordmarks were visible, but AI generation does not clear possible trade-dress risk. See [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md); confirm provider terms and obtain legal review or replace/rework these assets before release.

## Remaining release tasks

- Publish and verify the HTTPS privacy policy URL; it currently returns 404.
- Complete the Play Console Data Safety form from the draft, the content-rating questionnaire, target-audience declaration (13+), and ads declaration. These are account-side submissions and cannot be completed from the repository.
- Add and review the store listing (screenshots, feature graphic, title and descriptions, support contact, and other required Console fields). Listing assets and Console metadata are not available in this repository, so their presence and correctness are unverified.
- Confirm each IAP product and production AdMob unit ID is configured and active in the matching Play/AdMob accounts.
- Run Play internal/closed testing and test on supported physical devices. For personal developer accounts created after 13 November 2023, Google currently requires at least 12 testers to remain opted in to a closed test continuously for 14 days before applying for production access: [testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465).
- Confirm the signing certificate fingerprint above matches the Play Console upload key, and complete any account, identity, tax, pricing, and country-availability requirements in Play Console.
