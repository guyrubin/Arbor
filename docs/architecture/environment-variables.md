# Arbor Environment Variables

## Current state

Local development reads `.env` through `dotenv`.

## Target state

Production config is explicit and fail-closed.

## Required variables

| Variable | Purpose |
|---|---|
| `NODE_ENV` | Node runtime mode |
| `ARBOR_ENV` | `local`, `dev`, `stage`, or `prod` |
| `GCP_PROJECT_ID` | GCP project for Vertex and Cloud Run |
| `GCP_REGION` | Default GCP region |
| `VERTEX_LOCATION` | Vertex AI location |
| `VERTEX_MODEL_CHAT` | Coach route model |
| `VERTEX_MODEL_STORY` | Story route model |
| `VERTEX_MODEL_ANALYSIS` | Analysis route model |
| `FIREBASE_PROJECT_ID` | Firebase project |
| `FIRESTORE_DATABASE_ID` | Firestore database id |
| `ENABLE_LOCAL_MEMORY_ADAPTER` | Local JSON adapter guard |
| `ENABLE_HIGH_RISK_REVIEW_QUEUE` | High-risk review feature flag |

## Operations alerts and voice allowance (optional, default off)

| Variable | Purpose |
|---|---|
| `OPS_ALERT_OWNER` | B-AIOPS-03: the named human on every incident (`off` → "unassigned") |
| `OPS_ALERT_WEBHOOK_URL` | B-AIOPS-03 (secret): https webhook that receives each incident as `{ "text": … }`; `off` → structured log only |
| `ARBOR_PROGRAM_SCRIPT_IN_COACH` | B-PROG-04: `true` → an on-shelf /chat or /voice answer opens with the active program week's coach script, verbatim; default off (dark until B-GA-02 and the coach-core-v1 / voice-loop-v1 live runs) |
| `ARBOR_PROMPT_CANDIDATES` | B-AIOPS-04: comma list of dark prompt candidates an eval run renders (none open; `app/src/ai/promptCandidates.ts`); unset = every default prompt. Eval-only: refused when `ARBOR_ENV=prod`, never set by `cloudbuild.prod.yaml`; `arbor-ai-evaluate.yml` input `prompt_candidates` |
| `AI_PREPAY_LEDGER` | B-AIOPS-03: JSON `{"credit","currency","since","perLiveMinute"}` for the readable AI Studio balance and its 20 % alarm; `off` → no balance |
| `LIVE_FREE_MINUTES_PER_DAY` / `LIVE_PAID_MINUTES_PER_DAY` | B-AIOPS-02: family daily voice allowance (defaults 3 / 20) |
| `LIVE_RESERVATION_MINUTES` | B-AIOPS-02: Live token slice, capped at 5 |
| `LIVE_RECONCILE_CREDIT` | B-AIOPS-02: `observed` opts into expiry credit; default charges the full slice |
| `RIGHT_NOW_FREE_AFTER_TRIAL` | H01 / D3: Right-now answers free after the BD-53 trial. **On by default since Release 2 (2 Dec 2026); `false` is the kill switch** (any other value, or unset, keeps it on). The governed entry is the hard-moment door on the Line and in Talk: "Talk it through" on a catalogue card sends that card's governed seed (`content/hardMomentSurface.ts` `buildHardMomentSeedPrompt`) as the opening turn of a fresh conversation (`app/src/components/coach/answerModel.ts` `RIGHT_NOW_ENTRY_POINT = "governed-seed"`). Once the trial has ended with nothing paid, `/api/chat` (never `/api/council`) still answers a conversation the server recognises as a governed hard moment (`safety/seededEscalation.ts` `seededCard`), capped by `RIGHT_NOW_FREE_PER_DAY` and marked `X-Arbor-Answer-Kind: right_now`; everything else answers 402 `trial_ended`. The crisis deferral is always on |
| `RIGHT_NOW_FREE_PER_DAY` | H01 / D3: the cap on those answers per account per UTC day (default 6), counted on the `right_now_daily` meter (`server/aiQuota.ts`); past it, the usual 402 |

Runbook: `docs/ops/incident-alerts.md`.

## Client sign-in (build time, optional, default off)

| Variable | Purpose |
|---|---|
| `VITE_AUTH_APPLE_ENABLED` | B-GA-19: `true` offers "Continue with Apple" on the login screen (`app/src/lib/nativeSignIn.ts`, `appleSignInOffered`). Set it only once the `apple.com` provider is enabled in Firebase Authentication and the Apple developer account (Services ID, key). On the web it uses the Firebase popup (redirect when blocked); in a native shell it is offered on iOS only, and only when the binary ships the native `FirebaseAuthentication` plugin. Unset or any other value: no Apple button. Vite inlines it at build time, so a change needs a rebuild. |

## App links: product-domain links open the app (B-RESID-02 / H26, optional)

Set on the Cloud Run service (`cloudbuild.prod.yaml` uses `--update-env-vars`, so a value set on the service stays). `app/src/server/appLinks.ts` serves the two association files that `firebase.json` rewrites to the service; each answers 404 until its value is set.

| Variable | Purpose |
|---|---|
| `APPLE_TEAM_ID` | The Apple developer Team ID (10 characters). Serves `/.well-known/apple-app-site-association` for `<TEAM>.<IOS_BUNDLE_ID>` on `/`, `/app`, `/keep*`. The App ID also needs the Associated Domains capability and the build `IOS_ASSOCIATED_DOMAINS=true` (`app/scripts/native-auth-ios.sh`). |
| `ANDROID_APP_CERT_SHA256` | The Play **app-signing** certificate SHA-256 (Play Console › App integrity), `AA:BB:…`, comma-separated for more than one (e.g. the upload key for sideloaded test builds). Serves `/.well-known/assetlinks.json`; Android verifies the `autoVerify` App Links filter in `AndroidManifest.xml` against it. |
| `IOS_BUNDLE_ID` / `ANDROID_PACKAGE_NAME` | Default `com.arborparenting.app`. |

## Phone alerts (H29, Release 3)

| Variable | Purpose |
|---|---|
| `VITE_FIREBASE_VAPID_KEY` | Build time, public: the Web Push certificate key pair's public key (Firebase console › Project settings › Cloud Messaging › Web configuration). Without it the PWA cannot subscribe and every alert surface says alerts cannot reach this phone (`app/src/lib/push.ts`). Set as the repo variable `VITE_FIREBASE_VAPID_KEY` (`arbor-deploy.yml`). |
| `PHONE_ALERTS_SENDER` | Server. Unset: the FCM sender is on whenever `MEMORY_ADAPTER=firestore` (firebase-admin messaging with the Cloud Run service account; the Firebase Cloud Messaging API must be enabled). `off`: no-op sender, `/push/status` reports `sender: "none"` (`app/src/server/phoneAlertSender.ts`). |
| `ARBOR_PHONE_ALERTS_JOB_AUDIENCE` | Server. The OIDC audience Cloud Scheduler signs for `POST /api/jobs/phone-alerts` (default `<APP_URL>/api/jobs/phone-alerts`); the caller must be `ARBOR_JOB_SA`. See `infra/scheduler-phone-alerts.yaml`. |

## M1 acceptance gates

- `ARBOR_ENV=prod` rejects local memory.
- `ARBOR_ENV=prod` rejects non-Vertex model provider.
- Local dev mode remains explicit.

## Live voice residency exception (B-GA-06, 28 Oct 2026)

`LIVE_GLOBAL_EXCEPTION_UNTIL` (alias `LIVE_RESIDENCY_EXCEPTION_UNTIL`) is the last day, inclusive and in UTC, on which production may mint Live voice tokens on Google's global endpoint. Every other AI route stays EU-only in production.

- **Scope.** Decision G-V1 (Guy, 8 Oct 2026): production is the Israel-only pilot, so the exception runs to Gate A. It widens only the parent realtime-audio route (`app/src/ai/liveResidency.ts`). A child-audience request is never served by the global path. Any non-Israel market needs the EU path first (B-AIOPS-05).
- **Expiry.** 2027-03-31. The code default (`LIVE_GLOBAL_EXCEPTION_UNTIL` in `app/src/ai/liveResidency.ts`), the screen's fallback (`app/src/lib/liveResidency.ts`) and the production env value are the same day. Before 28 Oct the code default was still 2026-10-31.
- **Fallback.** From 2027-04-01 00:00 UTC, `decideLive` answers `policy_denied`, `/live/availability` reports unavailable, `/live/token` answers 503, and the browser keeps the EU speech-to-text → text → speech loop. The data-use panel stops printing a date. Setting `off`, an empty value or a malformed date removes the exception at once (fail closed). Turning on `LIVE_VERTEX_EU` puts the EU path first, and it remains available after the expiry.
- **Evidence.** `app/src/ai/liveResidency.test.ts` covers the shared day, the last instant, the first instant after it, the scope and the fail-closed values, and checks the prod env value against the code default. `app/src/routes/liveToken.policy.test.ts` runs the same rules through the real router.
