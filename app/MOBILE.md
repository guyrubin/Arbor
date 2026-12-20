# Arbor mobile (iOS + Google Play)

Arbor ships to the App Store and Google Play as a [Capacitor](https://capacitorjs.com)
wrapper around the existing React/Vite web app. One codebase, two native shells.

- **Web frontend** → built to `dist/` (same as web hosting).
- **Native shells** → `ios/` (Xcode project) and `android/` (Android Studio / Gradle project).
- The native webview loads the bundled `dist/` and calls the **remote** Arbor API.

## How the native app talks to the backend

The webview origin is `capacitor://localhost` (iOS) / `https://localhost` (Android),
so the web app's relative `/api/*` calls are rewritten to an absolute base:

- `src/lib/runtime.ts` installs a `fetch` shim that re-points `/api/*` at `API_BASE`.
- `API_BASE` = `VITE_API_BASE` (build-time override) → else the prod hosting origin
  (`https://arborparentingapp.com`) when running natively → else `""` (web, same-origin).
- The backend allows the native origins in CORS automatically (`src/config/env.ts`
  always includes `capacitor://localhost` and `https://localhost`). **This needs a
  backend redeploy to take effect** (Cloud Run `arbor-api`), see below.

## One-time setup

1. **Bundle id.** `capacitor.config.ts` uses the placeholder `com.arborparenting.app`. Set it
   to the id you register in App Store Connect / Google Play **before first submission**
   (it can't change once a listing exists), then re-run `npx cap sync`.
2. **Backend CORS redeploy** so native calls are accepted:
   `gcloud builds submit --config cloudbuild.prod.yaml --project arborprd-westeu`
   (run from `PPPPtherapy-/PPPPtherapy-/`). The native origins are baked into `env.ts`,
   so no env var change is required.

## Build & run (every change)

```bash
# From app/ in a clean checkout, compile only. No signed-in backend.
export VITE_API_BASE=https://arbor-offline.invalid
node scripts/ios-share-offline.mjs
ARBOR_NATIVE_BUILD=1 MODEL_PROVIDER=mock npm run build
npx cap sync                 # copies dist/ + plugins into ios/ and android/
                             # (H05: the on-device note reader is web only; a native build and the
                             #  capacitor:copy:after hook keep dist/assets/ocr out of both apps, ADR 0008)

npx cap open android         # opens Android Studio  (works on Windows/macOS/Linux)
npx cap open ios             # opens Xcode           (macOS only)
```

- **Android:** in Android Studio, Build → Generate Signed App Bundle (`.aab`) → upload to
  the Play Console. First time: create a signing key and the Play app listing.
- **iOS:** in Xcode (on a Mac), set the Team/signing, then Product → Archive →
  Distribute App → App Store Connect. Requires an Apple Developer account.

> iOS **building** requires macOS + Xcode. The `ios/` project is fully generated and
> committed, so it builds as-is on any Mac — no extra scaffolding needed.

## App icon & splash

Source art lives in `assets/` as PNG (B-DESIGN-07, Guy 9 Oct: the brand mark on white is the icon):
`icon-only.png` (1024, the mark at 64 % on white, from `brand-mark-master.png`, a faithful 2x master of
`public/brand/arbor-mark-transparent.png`), `icon-foreground.png` (transparent, the mark inside the
adaptive-icon safe circle), `icon-background.png` (white), `splash.png` (the mark on the app paper
`#eef2ef`, so the launch has no colour jump) and `splash-dark.png` (the icon tile on `#141d18`).
Regenerate all platform sizes after editing:

```bash
npx @capacitor/assets generate   --iconBackgroundColor '#ffffff' --iconBackgroundColorDark '#141d18'   --splashBackgroundColor '#eef2ef' --splashBackgroundColorDark '#141d18'
```

The tool's PWA output (`public/assets/icons/` and its `manifest.webmanifest` edit) is NOT used: write
`icons/icon-{48..512}.webp` as PNG data from `assets/icon-only.png`, then run
`node scripts/generate-web-icons.mjs` (`public/icons/*.png`, maskable, apple-touch). The in-app
`ui/ArborMark` renders `public/brand/arbor-mark-{128,256}.webp`.

## Cloud CI builds (no local Android Studio / Mac needed)

Two GitHub Actions workflows build the native apps in the cloud:

- **`.github/workflows/android.yml`** (Linux runner) → debug APK + release AAB, uploaded as the `arbor-android` artifact. Runs on push to `app/**` and on demand (Actions tab → "Android build" → Run workflow).
- **`.github/workflows/ios.yml`** (macOS runner) → unsigned Xcode archive (full compile verification), uploaded as `arbor-ios-archive`.

Both build the web bundle, `npx cap sync`, then the native build. The Firebase `VITE_*` values in the workflows are the public web client config (already in the shipped bundle), not secrets.

### To produce SIGNED, submittable binaries, add repo secrets:
- **Android (Google Play):** `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` (generate an upload key with `keytool -genkey -v -keystore upload.keystore -alias arbor -keyalg RSA -keysize 2048 -validity 10000`, then base64 it). Play App Signing manages the app signing key after upload.
- **iOS (Apple App Store / TestFlight):** the `ios.yml` workflow runs **Fastlane** (`app/ios/App/fastlane/Fastfile`) which, from **just an App Store Connect API key**, creates the distribution certificate + provisioning profile, builds a **signed `.ipa`**, and uploads it to **TestFlight** — no Mac, no manual cert export. Add three repo **secrets** and (optionally) one **variable**:
  - `ASC_KEY_ID` — the App Store Connect API key id.
  - `ASC_ISSUER_ID` — the API key issuer id.
  - `ASC_KEY_CONTENT` — the `.p8` key, base64-encoded.
  - repo **variable** `IOS_BUNDLE_ID` — your registered bundle id (must match `capacitor.config.ts`; defaults to `com.arborparenting.app`).

  **One-time Apple setup you do (account actions I can't):** enroll in the **Apple Developer Program** ($99/yr) → in **App Store Connect → Users and Access → Integrations**, create an **API key** (App Manager role) and download the `.p8` → create the **app record** (with the bundle id above). Once the secrets are set, every push (or a manual "iOS build" run) ships a new TestFlight build; promote to the App Store from App Store Connect. Until the secrets exist, the workflow still does an unsigned compile so the project stays verified green.

## Native in-app purchases (STORE-2)

Native builds sell subscriptions through **StoreKit / Play Billing via the
RevenueCat Capacitor SDK** — the web checkout and Stripe portal are unreachable
inside the binaries (Apple 3.1.1 / Play Payments; enforced by
`src/lib/storeCheckoutGuard.test.ts` + `scripts/native-checkout-scan.mjs` in CI).
All purchase surfaces route through `useCheckout` → `src/lib/checkoutActions.ts`
(the ONE platform gate) → `src/lib/nativeBilling.ts`.

To enable purchases in native builds, set repo **variables** (public,
publishable keys — not secrets): `RC_API_KEY_IOS`, `RC_API_KEY_ANDROID`
(RevenueCat project `arbor` → platform apps). While unset, purchase CTAs show
the neutral "checkout isn't live yet" copy. The store products must carry the
same four package ids as the web offering: `plus_monthly`, `plus_annual`,
`family_monthly`, `family_annual` (offering `default`). Native purchase events
land on the SAME RevenueCat webhook → `entitlements/{uid}`; the RC App User ID
is kept equal to the Firebase uid by `syncNativeBillingUser` (AuthContext).
Restore Purchases (Apple-required) renders on native only, in the Settings plan
panel and the paywall footer.

## Native runtime config

- `capacitor.config.ts` — app id/name, splash, status bar (dark icons on the light
  "Soft Daylight" canvas), background colors.
- `src/lib/native.ts` — runtime status bar / keyboard / splash-hide, gated to native
  only (dynamic imports, no-op on web). Adds `is-native` / `is-ios` / `is-android`
  classes + `data-platform` to `<html>` for any platform-specific CSS.
- **Native-polish layer:** safe-area `env(safe-area-inset-*)` rules (scoped to
  `.is-native` / `.is-ios` in `src/index.css`), a light `selectionHaptic()` on tab/
  section taps (`@capacitor/haptics`), and an `@capacitor/app` `backButton` listener
  (Android back → previous tab via hash history, exit at root; iOS edge-swipe-back
  left unblocked) together make the chrome native-grade. All no-ops on web.

## Keep to Arbor, voice keeps and app links (H26, H30, B-RESID-02)

The URL entry points for the PWA, Android and voice shortcuts are `arbor://keep[/plan|/voice]?text=…`, or the same path on `https://arborparentingapp.com/keep…`. `src/lib/keepInbound.ts` parses it and holds the words in the tab; `components/keep/KeepInboundGate.tsx` opens them for a parent only (never in Kid Mode, and only when the way in is switched on in Settings › On your phone). A share opens as editable text in Family › Inbox. **Find the dates** sends the reviewed text for extraction. The parent selects dates and confirms with **Keep**. `/voice` opens the "Keep in Arbor" sheet (CAP-Device 1): the words as heard, in pencil, Keep or Another area. `/plan` goes to the family plan.

| Way in | Where it is |
|---|---|
| Web / installed PWA share sheet | `public/manifest.webmanifest` `share_target` → `GET /keep?title&text&url` (Android Chrome shows "Arbor" in the share sheet once the PWA is installed) |
| Android share sheet | `AndroidManifest.xml` `ACTION_SEND text/plain` filter; `MainActivity.java` rewrites it to `arbor://keep?text=…` (Capacitor reports only VIEW intents as `appUrlOpen`) |
| Google Assistant | `res/xml/shortcuts.xml` App Action `actions.intent.CREATE_THING` → `arbor://keep/voice{?text}`. Needs the release uploaded to Play and the App Actions test tool to try before review |
| Siri / Shortcuts | `ios/App/App/AppDelegate.swift`: `KeepInArborIntent`, `AddToFamilyPlanIntent`, `ArborAppShortcuts` (iOS 16+, AppIntents weak-linked so iOS 15 still launches). English phrases only; Hebrew phrases need an `AppShortcuts.xcstrings` added to the App target in Xcode |
| Product-domain links | Android `autoVerify` filter on `/`, `/app`, `/keep*`; iOS `applinks:arborparentingapp.com` in `App.entitlements` (kept when the build sets `IOS_ASSOCIATED_DOMAINS=true`). The association files come from the API (`src/server/appLinks.ts`, rewritten in `firebase.json`) once `APPLE_TEAM_ID` and `ANDROID_APP_CERT_SHA256` are set on the service (`docs/architecture/environment-variables.md`) |

Try it without a store build: `adb shell am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT "Trip forms back by Wednesday" com.arborparenting.app`, `adb shell am start -a android.intent.action.VIEW -d "arbor://keep/voice?text=he%20jumped"`, or on iOS Simulator `xcrun simctl openurl booted "arbor://keep/voice?text=he%20jumped"`. On the web, open `/keep?text=…`.

### iOS Share Extension (H26)

The App scheme embeds the iOS 15+ `KeepToArbor.appex` target. Use [Apple App Groups](https://developer.apple.com/documentation/xcode/configuring-app-groups) for the handoff. The extension hands control back to the source app. The parent opens Arbor themselves. [Apple DTS guidance](https://developer.apple.com/forums/thread/114485) explains the extension boundary.

**Before enabling the signed build**

1. An authorized Apple administrator registers the extension ID `com.arborparenting.app.KeepToArbor`. Give only it and `com.arborparenting.app` membership in `group.com.arborparenting.app.keep`. Keep widgets in their separate group.
2. In Xcode, merge the group from `ios/App/App/KeepToArbor.entitlements` into the App target's effective entitlements, retaining any Apple sign-in and associated-domain keys after native-auth preparation. Select `ios/App/KeepToArbor/KeepToArbor.entitlements` for the extension. The two matching group declarations are supplied as source. They do not change existing signing settings, capabilities, profiles or accounts. Until the two targets have group access the handoff is unavailable. Obtain matching profiles for **both** IDs and check the final entitlements in both signed products before any approved distribution. Current Fastlane only requests the host profile.
3. Record the B-GA-23 Q8 privacy decision for messages shared into Arbor. Separately, B-RESID-02 still requires `APPLE_TEAM_ID`, `ANDROID_APP_CERT_SHA256` and verification of both app links. Share intake does not depend on universal links.

**What moves between apps**

One plain-text message or HTTP(S) link of up to 4,000 UTF-16 units is eligible. Photos, files and multiple items stay in the source app. The extension asks the parent to prepare the draft and return to Arbor. No URL transports its content. A recent signed-in parent session with sharing enabled is required before import. Sign in and share again if there is no active session. The extension checks the same random ticket before and after loading. A different pending item cannot be overwritten.

The shared container holds one file in a backup-excluded cache under complete file protection. Access expires in 30 minutes. Stale bytes are removed on next access or cache eviction. Sign-out, account replacement, sharing disable, Kid Mode and any child erase revoke the handoff. The WebKit handler accepts only the main frame on the bundled Capacitor origin. The JS draft stays in memory. Opening an eligible review or explicitly dismissing it acknowledges the matching ID. An interrupted delivery can resume before acknowledgement. The parent edits the text in Family Inbox and explicitly asks to find dates. A separate Keep action saves their selection.

**Unsigned checks**

Run from `app/` with Swift 6.2 and the lockfile dependencies. The [pull request check](../.github/workflows/ios-share-check.yml) also runs an unsigned iOS Simulator build and inspects the embedded product and both localizations. No called workflow signs or uploads it.

```sh
swiftc -swift-version 5 -parse-as-library ios/App/KeepToArbor/KeepHandoff.swift ios/Tests/KeepHandoffTests.swift -o "$TMPDIR/KeepHandoffTests"
"$TMPDIR/KeepHandoffTests"
npm test -- src/lib/iosShare.test.ts src/lib/keepInbound.test.ts src/components/layout/PhoneSettingsSection.test.tsx src/components/familyPlan/NotePhotoButton.test.tsx src/lib/childData.eraseReceipt.test.ts
```

**Signed test boundary**

The release workflow points at production Firebase. The default native API origin is production too. A compile-only build uses an invalid API origin and no Firebase. It cannot supply signed-in proof. Before any separately authorized isolated device test, compare the effective `VITE_API_BASE` with the approved non-production API origin and all resolved `VITE_FIREBASE_*` fields with the approved test project. Check `GoogleService-Info.plist` in the built App for its project, app and bundle IDs if native Firebase is present. Verify the installed build and its network destinations in a restricted test environment with production blocked. Stop if either target is missing, points to production, or cannot be confirmed. Use synthetic fixtures and no paid calls.

**Physical iPhone checklist** (EN and HE, large text and VoiceOver)

- Share a synthetic school message and then a web link. Confirm the sheet returns to the source app. Open Arbor cold and warm, edit in Family Inbox, and dismiss without any AI request or saved date. A link stays text. Check the localized switch under Settings › On your phone.
- Cancel during load, try an unsupported file and photo, submit a duplicate and try a second message before reviewing the first. Kill the app before delivery and reopen. Only the first eligible draft should appear. A completed review must not reopen.
- Try sharing signed out, with sharing off, and in Kid Mode. Switch A to B during a pending share, then back to A. No cross-account or child access. Verify expiry, device-lock recovery, erase and failed-purge retry. Verify no message in logs, analytics, URLs or Web Storage.
- In airplane mode confirm local staging with a recent eligible session, or a recoverable prompt. An unavailable or unverified family cannot request extraction. H05 photo OCR remains web-only. On iOS verify the picker is absent and typing or paste remains available when the parent scope is ready. Test microphone denial and Hebrew speech separately.
- Record build SHA, device/OS, locale, status and failure category only. Store the receipt privately without message text, identifiers or screenshots.

## Lock screen and widgets (H27, H28)

Two surfaces outside the app, both **off until the parent turns them on** in
Settings › On your phone, and showing **no child's name unless chosen** (D2):

- **H27 Live bedtime card**, 19:30–21:00: tonight's night of the plan book or
  the bedtime routine's steps, a countdown to the family's bedtime when one is
  set (Settings › Kid Mode), and Arbor's one question with answers in place.
- **H28 Widgets** (small and medium): tonight's one-tap question and the newest
  leaf. Answering does not open Arbor; the tap waits on the phone and Arbor
  applies it through its own seams the next time Now opens, only if it still
  answers the question Now holds.

The web app builds one JSON snapshot (`src/lib/phoneSnapshot.ts`, pure and
tested) and hands it to Arbor's own native plugin `ArborPhone`
(`src/lib/phoneSurfaces.ts`, inert on the web; Web/PWA has neither surface).
The native copy is the registered sink `device:phoneSurfaces`; the child's
erase and turning both switches off clear it.

### Android (built by android.yml as is)

`android/app/src/main/java/com/arborparenting/app/phone/`: `ArborPhonePlugin`
(registered in `MainActivity`), `PhoneStore` (app-private SharedPreferences
`arbor_phone`), `TonightNotifier` (the "Tonight" channel: ongoing, silent,
posted by an inexact alarm at 19:30, timed out at 21:00, answers as
notification actions), `PhoneAnswerReceiver`, `TonightWidgetMedium` /
`TonightWidgetSmall` + `TonightWidgets` (layouts `arbor_widget_*.xml`). The
manifest adds the receivers and `POST_NOTIFICATIONS`, asked only when the
parent turns the lock-screen card on. Known limit: after a reboot the 19:30
alarm returns when Arbor next opens.

### iOS (one-time Xcode setup; until then ios.yml builds the app without them)

The sources live in `ios/ArborWidgets/`, outside the App target, so the
current project and `ios.yml` are unchanged until these steps are done on a
Mac (Xcode 26):

1. **Apple Developer portal:** create the App Group `group.com.arborparenting.app`;
   enable it on the App ID `com.arborparenting.app`; create the App ID
   `com.arborparenting.app.widgets` with the same App Group. Fastlane `match`/
   the ASC API key then needs a profile for the extension's bundle id too
   (`ios/App/fastlane/Fastfile`: add it to the signing identifiers).
2. Open `ios/App/App.xcodeproj`. **File › New › Target… › Widget Extension**;
   Product Name `ArborWidgets`; bundle id `com.arborparenting.app.widgets`;
   tick **Include Live Activity**, untick Include Configuration App Intent;
   Embed in Application `App`. Delete the template's generated Swift files and
   its Info.plist, keep the target.
3. Drag `ios/ArborWidgets/Extension/` into the `ArborWidgets` group
   (**Create groups**, target membership `ArborWidgets` only). Set the
   target's **Info.plist File** to `../ArborWidgets/Extension/Info.plist`,
   **Code Signing Entitlements** to `../ArborWidgets/Extension/ArborWidgets.entitlements`,
   **iOS Deployment Target** to 16.2, **Swift Language Version** to 5.
4. Drag `ios/ArborWidgets/Shared/` into the project with target membership
   **both** `App` and `ArborWidgets` (the snapshot model, the App Group store,
   the Live Activity attributes, the answer intent, the refresh).
5. For the optional widget setup, drag `ios/ArborWidgets/App/` (`ArborPhonePlugin.swift`,
   `ArborBridgeViewController.swift`) into the `App` group, target `App` only.
6. `App/Base.lproj/Main.storyboard`: select the Bridge View Controller and set
   **Custom Class** to the existing KeepBridgeViewController, Module App. Register the optional ArborPhone plugin alongside the Keep handler in capacitorDidLoad. Retain the dedicated Keep group when adding widget entitlements.
7. App target › **Signing & Capabilities**: add **App Groups** →
   `group.com.arborparenting.app` (Xcode writes it to `App/App.entitlements`;
   `scripts/native-auth-ios.sh` keeps attaching that file).
   `App/Info.plist`: add `NSSupportsLiveActivities` = YES.
8. Build the `App` scheme for a device, turn both switches on in Settings ›
   On your phone, add the widget, and check at 19:30 that the card appears,
   an answer in place says "Kept", and Arbor applies it on the next open.
   Then commit the project changes; `ios.yml` archives the extension with the
   app (unsigned builds need no extra profile).

Known iOS limits: an app cannot start a Live Activity from the background
without push-to-start, so the card starts when Arbor is open or brought to the
foreground inside 19:30–21:00 (and is marked stale at 21:00, ended on the next
open); interactive answers need iOS 17 (on iOS 16 the widget shows the
question and opens Arbor when tapped).

## Phone alerts (H29)

Family-plan asks, answers and reminders reach the phone as push. The server half is done and shared by every platform: one account record per adult (`server/pushTokens.ts`, `pushTokenIndex/{uid}`), the FCM sender (`server/phoneAlertSender.ts`, firebase-admin messaging) and the job Cloud Scheduler calls every 15 minutes (`server/phoneAlertsJob.ts`, `infra/scheduler-phone-alerts.yaml`). Quiet hours (Gentle reminders), two a day and no child's name are decided on the server (`lib/phoneAlerts.ts`), so a native phone gets exactly what the web gets.

**Web / installed PWA: live** once `VITE_FIREBASE_VAPID_KEY` is in the deploy build (Firebase console › Cloud Messaging › Web Push certificates, public key) and the FCM API is enabled. The PWA registers `public/firebase-messaging-sw.js` at its own scope (it never replaces `sw.js`). iOS Safari delivers Web Push only to a PWA added to the Home Screen (iOS 16.4+).

**Native shells: not yet.** `@capacitor/push-notifications` is not a dependency and a WebView cannot hold a Web Push subscription, so inside the iOS/Android app the alert line says "Phone alerts come with the next update of the Arbor app" (`lib/push.ts` `pushSupport()` → `native-pending`). To switch them on:

1. Add the plugin (`npm i @capacitor/push-notifications`, then `npx cap sync`); for one FCM token on both platforms use `@capacitor-firebase/messaging` instead (the repo already uses `@capacitor-firebase/authentication`).
2. **Android:** `android/app/google-services.json` from the Firebase console (package `com.arborparenting.app`; it is public config but stays out of Git if the team prefers, injected in `android.yml`), the `com.google.gms.google-services` Gradle plugin, and `POST_NOTIFICATIONS` (Android 13+, requested from the "Allow on this phone" tap only). A notification channel `family-plan` (default importance).
3. **iOS:** the Push Notifications capability and `aps-environment` entitlement in `ios/App/App/App.entitlements`, Background Modes › Remote notifications, an APNs auth key (.p8) uploaded to Firebase › Cloud Messaging, and `GoogleService-Info.plist`. `AppDelegate.swift` forwards `didRegisterForRemoteNotificationsWithDeviceToken` / `didFailToRegister…` to the Capacitor bridge (the plugin README's two methods).
4. **Code:** in `lib/push.ts`, when `isNativePlatform`, request permission and read the FCM token through the plugin, then call the same `POST /api/push/register` with `platform: "ios" | "android"`. The server already sends native tokens a notification block with the same name-free words (`server/phoneAlertSender.ts`); a tap opens `/#/family-plan`. Then `pushSupport()` returns `"ok"` on native.
