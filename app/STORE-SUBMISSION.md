# Arbor Family — App Store & Google Play submission pack

Arbor Family is an AI companion that brings family planning, personalized parenting guidance and creative play together as children grow.

Everything needed to publish Arbor 1.0. The engineering is done and **both native
apps build green in CI**; the remaining items are account actions only the account
owner can perform (enrolment, API keys, signing keys). Hand this doc to whoever
owns the Apple/Google accounts.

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
| Version | 1.0 (build 1) both platforms |

**Bundle id: `com.arborparenting.app`** — ratified 2026-08-27, tied to the owned
domain, and wired through `capacitor.config.ts`, the iOS workflow default, and this
checklist. It is **not yet registered on either store**, and the string in the repo
is still changeable up to that moment: to change it, edit `capacitor.config.ts`,
re-run `npx cap sync`, and update the `IOS_BUNDLE_ID` repo variable.

Registering it **is** the one-way door — a bundle id cannot change once a listing
exists. Read the value out of `capacitor.config.ts` at registration time rather than
trusting any prose (this file previously told an account owner to permanently
register a placeholder).

---

## 1. Apple App Store — owner steps

1. **Enrol** in the Apple Developer Program — https://developer.apple.com/programs/ ($99/yr).
2. In **App Store Connect → Users and Access → Integrations → App Store Connect API**,
   create an **API key** with **App Manager** role and download the `.p8` (you only get
   it once).
3. **App Store Connect → Apps → +** → create the app record with bundle id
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

1. Create a **Play Console** account — https://play.google.com/console ($25 one-time).
2. **Create app** → name **Arbor**, default language English, app (not game), free/paid.
3. Generate an **upload keystore** (one command, keep the file + passwords safe):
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

## 3. Store listing copy for review

Use the public name Arbor. The family descriptor is separate from the retired Family plan. Bebe & GobGob is separate entertainment IP. The listing makes no claim to character rights or child likeness generation.

**App name:** Arbor
**Apple subtitle (≤30)** Family plans, guidance & play

**Google Play short description (≤80)** Plan family life, get parenting guidance and explore stories and games together.

**Promo text (Apple, ≤170)** Your AI family companion brings daily plans, parenting guidance and creative play together. Plan a big day, find words to talk about it and share a story.

**Full description**

> Arbor is an AI family companion for parents. Plan the day, find the words for tricky moments and make time for creative play.
>
> Tomorrow is the first school trip. Check the departure time, ask your child what they want to know about the bus and read a story together before bed.
>
> • Family Assistant — Review dates from school messages and decide who takes care of each task.
> • Parenting — Describe a situation and get a practical suggestion and words to try. You choose what to save and share.
> • Kids Studio — Open a separate space for stories, games and creative activities. Private parent notes stay in the adult space.
>
> One parent manages the Arbor Plus subscription, which includes Kids Studio. The app is available in English and Hebrew.
>
> Arbor offers general parenting support. It does not diagnose or treat conditions or replace professional advice.

**Keywords (Apple, ≤100 chars):** parenting,family,calendar,routines,school,stories,games,activities,children,bedtime

**Support URL:** https://arborparentingapp.com   **Marketing URL:** same
**Privacy Policy URL:** https://arborparentingapp.com/privacy.html

**Screenshots (you must provide):** 6.7" iPhone + 5.5" iPhone + 12.9" iPad (Apple);
phone + 7"/10" tablet (Play). Capture a synthetic school message, a parenting example and a Kids Studio activity. Use only store-cleared art.
*(Screenshots are the one asset CI can't generate — take them from the running app.)*

> **The listing text above is already wired for automation.** The same copy lives in
> `ios/App/fastlane/metadata/en-US/` (Apple `deliver`) and
> `android/fastlane/metadata/android/en-US/` (Play `supply`). Once your secrets exist:
> - iOS: `bundle exec fastlane release` builds the IPA and uploads the binary **plus**
>   all listing text (name, subtitle, description, keywords, privacy URL, release notes)
>   to App Store Connect — no manual pasting. It does **not** auto-submit; you add
>   screenshots and press Submit in App Store Connect.
> - Android: `fastlane supply` (with a Play service-account JSON) uploads the AAB +
>   title/short/full description + changelog. Or just paste the same text in the console.
> Only **screenshots** remain a manual asset.

---

## 4. Data-safety / privacy labels (pre-filled answers)

Both stores make you declare data practices. Use these (consistent with `/privacy.html`):

| Question | Answer |
| :-- | :-- |
| Collects personal data? | Yes — email (account), child name/age (user content), optional photo/audio for features |
| Sold to third parties? | **No** |
| Shared with third parties? | Only processors (Google Cloud/Firebase, Google AI) + professionals the user explicitly authorises |
| Used for third-party advertising? | **No** |
| Used for tracking (Apple ATT)? | **No** — no cross-app tracking, no IDFA |
| Data encrypted in transit? | Yes (HTTPS) |
| User can request deletion? | Yes — in-app export/erase + email |
| Children's data / target age | Parent-operated; child info managed by the adult. **Do not** mislabel as child-directed unless you opt into the kids programmes below. |

### Kids categories — decision needed
- **Apple "Kids" category** and **Google "Designed for Families"** impose strict rules
  (no third-party analytics/ads that collect PII, COPPA compliance). Arbor is built
  **for parents about their children**, so the safe default is to list it under
  **Education / Lifestyle / Parenting — NOT the Kids category** and set the age rating
  to the standard adult-facing tier. This avoids the strictest review path while staying
  honest. Revisit "Designed for Families" later if you want child-directed distribution.

---

## 5. Pre-submit checklist
- [ ] Apple + Google accounts created; app records made with id `com.arborparenting.app`
- [ ] Secrets added (Apple ×3, Android ×4); workflows run → TestFlight build + signed AAB
- [ ] Screenshots captured and uploaded
- [ ] Listing copy + privacy URL + data-safety form filled (sections 3–4)
- [ ] Age rating questionnaire completed; category = Education/Parenting (not Kids)
- [ ] Submit for review

Full build mechanics live in `app/MOBILE.md`.
