# Arbor — App Store & Google Play submission pack

A passing build can be unsigned and use synthetic Firebase configuration. Check the exact release run and both consoles before recording a submission. For current listings, reviewer instructions and unresolved checks see sections 3–5.

---

## 0. Status at a glance

| Piece | State |
| :-- | :-- |
| Web app + backend (prod) | ✅ Live, auto-deploys `main` → `arborparentingapp.com` + Cloud Run `arbor-api` |
| Android release AAB | ✅ Builds green (`.github/workflows/android.yml`) |
| iOS archive (compile) | ✅ Builds green on Xcode 26 / macos-26 (`.github/workflows/ios.yml`) |
| iOS signed IPA → TestFlight | ⛔ Needs Apple secrets (below) |
| Android signed AAB | ⛔ Needs upload-keystore secrets (below) |
| Privacy Policy / Terms URLs | ✅ `https://arborparentingapp.com/privacy.html` · `/terms.html` |
| App icons + splash | ✅ Both platforms |
| Bundle id | ✅ `com.arborparenting.app` (consistent across iOS/Android/Capacitor) |
| Version | Check CI build numbers in each signed artifact |

**Bundle id: `com.arborparenting.app`** — ratified 2026-08-27, tied to the owned
domain, and wired through `capacitor.config.ts`, the iOS workflow default, and this
checklist. Registration must be checked in each console, and the string in the repo
is still changeable up to that moment: to change it, edit `capacitor.config.ts`,
re-run `npx cap sync`, and update the `IOS_BUNDLE_ID` repo variable.

Registering it **is** the one-way door — a bundle id cannot change once a listing
exists. Read the value out of `capacitor.config.ts` at registration time rather than
trusting any prose (this file previously told an account owner to permanently
register a placeholder).

---

## 1. Apple App Store — owner steps

1. Check membership first. If inactive, **enrol** in the Apple Developer Program — https://developer.apple.com/programs/ ($99/yr).
2. In **App Store Connect → Users and Access → Integrations → App Store Connect API**,
   create an **API key** with **App Manager** role and download the `.p8` (you only get
   it once).
3. If the record is absent, **App Store Connect → Apps → +** → create the app record with bundle id
   `com.arborparenting.app`, primary language English, name **Arbor**.
4. Add these repo **secrets** (GitHub → repo → Settings → Secrets and variables → Actions):
   - `ASC_KEY_ID` — the API key's Key ID
   - `ASC_ISSUER_ID` — the Issuer ID (top of the API keys page)
   - `ASC_KEY_CONTENT` — the `.p8` file **base64-encoded**
     (`base64 -i AuthKey_XXXX.p8 | pbcopy` on a Mac, or `certutil -encode` on Windows)
   - (optional var) `IOS_BUNDLE_ID` — only if you registered something other than `com.arborparenting.app`
5. Push to `main` (or Actions → "iOS build" → Run workflow). Fastlane builds a **signed
   IPA** and uploads it to **TestFlight** — no Mac needed. Promote to the App Store from
   App Store Connect once the build finishes processing.

## 2. Google Play — owner steps

1. Sign in to the existing [Play Console](https://play.google.com/console) and confirm the publisher. A signup screen is not proof no other account exists.
2. Only if absent, **Create app** → name **Arbor**, default language English, app (not game), free/paid.
3. Reuse the registered upload key for existing apps. For a new app only, generate an **upload keystore** (one command, keep the file + passwords safe):
   ```
   keytool -genkey -v -keystore upload.keystore -alias arbor \
     -keyalg RSA -keysize 2048 -validity 10000
   ```
4. Add repo **secrets**:
   - `ANDROID_KEYSTORE_BASE64` — `base64 upload.keystore`
   - `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (=`arbor`), `ANDROID_KEY_PASSWORD`
5. Run the **Android build** workflow → download the **`arbor-android` AAB** artifact →
   upload to Play Console (Production or Internal testing). Enrol in **Play App Signing**
   when prompted (Google manages the final signing key; your upload key just signs uploads).

---

## 3. Listing sources and review notes

Use the tracked Fastlane text under [Apple](ios/App/fastlane/metadata/) and [Play](android/fastlane/metadata/android/). Apple uses en-US and he. Play uses en-US and iw-IL. Match the Play changelog to the actual version code before upload. Apple release notes are for updates. Check name availability, seller, pricing and approved territories in each console before saving. Never default to worldwide distribution.

Support: https://arborparentingapp.com/support.html  
Account removal: https://arborparentingapp.com/support.html#delete-account (verify the anchor after deployment)  
Privacy: https://arborparentingapp.com/privacy.html  
Terms: https://arborparentingapp.com/terms.html

### Reviewer notes for both stores

Arbor provides general parenting support. An adult manages the family profile. Use the supplied review account and its fictional family. Open Family Assistant and ask “What could I say when my child wants another story at bedtime?” Review the suggestion. Open the child profile to review observations. In Kids Studio open a story, then start a game and try replay. English and Hebrew are available. No real child photo or recording is needed for this walkthrough.

Before pasting these notes, rehearse them against both signed builds. Provide a persistent synthetic account with full access in the private App Review and Play App Access fields. Test on a clean device without staff-only invitations or expiring codes. Keep credentials and contact details out of Git.

### Screenshot capture order

Capture actual release UI in both languages with fictional data and no system notifications. Use the same family and avatar throughout. Check RTL navigation, clipping and asset loading. Never substitute web sweep output for native evidence.

| Frame | What the reviewer should see |
| --- | --- |
| 01 | Family Assistant with a short bedtime prompt and useful response |
| 02 | Child profile with a saved observation and its date |
| 03 | Kids Studio with visible story and play choices |
| 04 | A story open on a legible illustrated page |
| 05 | A game in progress with instructions or feedback |

Apple targets iPhone and iPad. Capture 1320 × 2868 and 2064 × 2752 portraits. Play phone target 1080 × 1920 plus supported tablet layouts. Supply a 512 × 512 Play icon and 1024 × 500 feature graphic. Check the [Apple specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications) and [Play asset guide](https://support.google.com/googleplay/android-developer/answer/9866151) at upload.

## 4. Privacy and audience review

These are review inputs, not final declarations. Reconcile each with network traffic, processor agreements, retention and SDK settings on the signed build.

| Surface | Verify before completing both forms |
| --- | --- |
| Sign-in and family | Email, user identifiers, profile names and age bands, household membership, linking to identity, deletion |
| Observations and AI | Free text, generated content, milestones, possible sensitive health information, processor access and consent before transmission |
| Camera, photos and microphone | Compare iOS voice chat and speech permission copy with the privacy page covering speech practice only. Check photo processing, optionality, retention and revocation. |
| Billing | Check purchase history, subscription state and RevenueCat user identifiers. Confirm disclosures cover active processors. |
| Diagnostics and notifications | Inspect crash reports, device identifiers, push tokens, SDK defaults, tracking, encryption and sharing. |
| Audience | Review actual use of games, stories and avatars alongside parent management. Complete age and content questionnaires from observed behavior. Do not infer adult-only targeting from account ownership. |

## 5. Submission evidence

- [ ] Confirm active Apple team, Play owner, agreements, package availability and territory selections.
- [ ] Verify support and privacy mailboxes receive test messages. Exercise in-app and web deletion on a disposable account and document retained data.
- [ ] Configure real Firebase files and native sign-in per [MOBILE.md](MOBILE.md). Verify Apple sign-in configuration and test both cold starts.
- [ ] Verify signed IPA processing in TestFlight and signed AAB in internal testing. Run the reviewer flow on each platform.
- [ ] If offering subscriptions, verify default offering plus_monthly, plus_annual, family_monthly and family_annual, prices, purchase, cancellation and restore. Resolve unavailable purchase buttons before review.
- [ ] Upload verified screenshots, graphics, metadata and reviewer access. Confirm audience, privacy, AI reporting, ratings and encryption answers.
- [ ] Record each console's review status, version, build number and timestamp. A TestFlight upload or internal release alone is not review submission.
