# Third-Party Licenses & Asset Attribution — EmberBrick 3D

This document lists all third-party libraries, plugins, fonts, audio, and visual assets used in **EmberBrick 3D**.

---

## 1. Runtime & Build Libraries (NPM / Android)

| Package | Version | License | Purpose |
| --- | --- | --- | --- |
| `three` | `^0.187.0` | MIT | 3D WebGL scene, geometry, materials & rendering |
| `gsap` | `^3.15.1` | Standard "No Charge" GSAP License *(review commercial terms if selling paid add-ons/templates; free for standard mobile games)* | UI/3D animation tweening |
| `postprocessing` | `^6.39.6` | Zlib | Optional desktop post-processing pipeline |
| `@capacitor/core` | `^9.2.0` | MIT | Web-to-Android bridge runtime |
| `@capacitor/android` | `^9.2.0` | MIT | Android native WebView host & FileProvider |
| `@capacitor/preferences` | `^7.0.4` | MIT | Local key-value save storage |
| `@capacitor/filesystem` | `^9.0.0` | MIT | Temporary Cache write for score share image |
| `@capacitor/share` | `^9.0.2` | MIT | Native Android Share Sheet integration |
| `@capacitor-community/admob` | `^9.0.1` | MIT | Google AdMob & UMP consent plugin |
| `@capacitor-firebase/analytics` | `^9.0.0` | MIT | Firebase Analytics Capacitor wrapper |
| `@capacitor-firebase/crashlytics` | `^9.0.0` | MIT | Firebase Crashlytics Capacitor wrapper |
| `@capacitor-firebase/remote-config` | `^9.0.0` | MIT | Firebase Remote Config Capacitor wrapper |
| `firebase` | `^13.5.0` | Apache-2.0 | Firebase JS SDK |
| `cordova-plugin-purchase` | `^13.20.1` | MIT | Direct Google Play Billing IAP integration |
| `@opentelemetry/api` | `^1.10.0` | Apache-2.0 | Telemetry API dependency |
| `vite` *(dev only)* | `^8.4.3` | MIT | Production bundler |
| `javascript-obfuscator` *(dev only)* | latest | BSD-2-Clause | Build-time JS obfuscation |

> **Note on GSAP:** GreenSock's Standard License (now free under Webflow for most commercial apps/games that do not charge end-users a fee to access a GSAP-powered tool/builder) should be verified against your specific monetization model before store release.

---

## 2. Audio & Sound Effects (`src/audio.js`)
- **100% Procedurally Synthesized via Web Audio API** (oscillators, filtered noise envelopes, synthesized chimes/explosions).
- **Zero third-party `.mp3`, `.wav`, or `.ogg` audio files** are bundled in the app.

---

## 3. 3D Models, Textures & Visual Assets
- **3D Blocks, Studs, Board, Dragon (`src/dragon_voxel.js`), Dragon House (`src/dragon_house.js`), Particle Atlas (`src/vfx_explosions.js`), Share Card (`src/share_card.js`)**:
  - 100% procedurally generated in code (analytic SDF voxelizer, `RoundedBoxGeometry`, HTML5 2D `<canvas>` textures).
  - Zero third-party `.glb`/`.gltf`/`.fbx` models are bundled or loaded at runtime.
- **App Icon (`public/app-icon.png`, Android mipmaps) & Local Notification Images (`android/app/src/main/res/drawable-nodpi/`)**:
  - Custom original artwork created for EmberBrick 3D; contains no third-party trademarks or logos.
- **Language Flag Icons (`src/flags.js`)**:
  - Original minimal geometric inline SVG shapes (public-domain national flag geometry).

---

## 4. Fonts
- Uses **device system fonts** (`system-ui`, `-apple-system`, `Segoe UI`, `Noto Sans Arabic`, `Noto Sans Devanagari`, `Noto Sans JP`, `Noto Sans KR`, `Noto Sans SC`, `sans-serif`) with optional fallback names (`Fredoka`, `Nunito`) if installed on the OS.
- **Zero third-party `.ttf`/`.woff2` font files** are bundled inside the APK.
