# Google Play Data Safety — working draft

This draft reflects the current Android code paths. Confirm it against the final SDK versions, Google Play Console questions, and your Play/AdMob/Firebase account settings before submission.

| Play Console data type | Data processed | Purpose | Collected / shared | Encrypted in transit |
| --- | --- | --- | --- | --- |
| Device or other IDs | Android Advertising ID and identifiers used by Google SDKs | Advertising, ad measurement, fraud prevention, analytics | Yes. AdMob and Firebase receive data for their services. | Yes — Google SDK network traffic uses encrypted connections. |
| App activity — app interactions | Gameplay events such as game start/end, mode, score, level, session duration, ad interactions, and settings/language events | Analytics, app improvement, advertising measurement | Yes. Firebase Analytics receives the configured events; AdMob receives ad interaction data. | Yes. |
| Purchases | Google Play transaction processing; app analytics events include product ID and displayed price. The app keeps a local entitlement marker; purchase tokens are not sent to a developer-operated server. | Process purchases, grant/restore entitlements, measure purchase funnel | Yes. Google Play Billing processes transactions; Firebase Analytics receives purchase-event metadata. No app-operated purchase server is present. | Yes for Google service traffic. |
| App info and performance — crash logs and diagnostics | Crash reports, JavaScript exception messages, stack/diagnostic data, device model, OS/app version and related app information | App functionality, analytics, stability and crash fixing | Yes. Firebase Crashlytics receives diagnostic data; Firebase services may receive app/device information. | Yes. |
| App info and performance — other app information | App/device information used by Firebase Remote Config and SDK operation | App configuration and service operation | Yes, to Firebase services. | Yes. |

## Not transmitted by the app

The Dragon House sign name, local game progress, settings, and inventory are stored in app-local storage. The Android manifest and backup rules disable cloud backup and device-transfer backup. These values are not sent to the developer's server or to Google SDKs. The app does not request or transmit contacts, photos, precise location, or the player's email address. A static Crashlytics label (`player`) is not an account identifier.

Local data can be reset in the app or removed by clearing app storage/uninstalling. Service-side data requests can be sent to the contact address in `src/game_config.js`; because the game has no account, Google may not be able to associate every event with a specific player. The app's ad consent flow uses Google UMP where required; rewarded ads are optional.

## Console checks to complete

- Declare the app as intended for ages **13+**; do not select an under-13 / Families audience.
- Confirm Google's own data disclosures and retention settings for the exact AdMob, Billing, Analytics, Crashlytics, and Remote Config SDK versions used at release.
- Confirm whether the Play Console asks to classify the purchase-event metadata as **Purchases** and declare the service-provider sharing as shown above.
- Verify the final manifest and release bundle after every SDK or plugin update.
