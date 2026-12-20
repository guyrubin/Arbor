# Arbor — Production Deployment Runbook (GCP)

Production Arbor runs as two pieces:

| Piece | Service | Serves |
| :--- | :--- | :--- |
| API | Cloud Run `arbor-api` (europe-west4) | Express server (`dist/server.cjs`) under `/api/**` |
| Client | Firebase Hosting | Built SPA from `app/dist`, rewrites `/api/**` → Cloud Run |

> The Cloud Run container only runs the API. The browser bundle is served by
> Firebase Hosting (`firebase.json` → `hosting.public: app/dist`).

---

## 0. Prerequisites (one-time)

- `gcloud` CLI installed and authenticated: `gcloud auth login`
- `firebase-tools` installed and authenticated: `firebase login`
- A production GCP project (`<PROD_PROJECT_ID>`) with billing enabled.
- Enabled APIs: Cloud Build, Cloud Run, Artifact Registry, Vertex AI, Firestore,
  Firebase Hosting.
- Artifact Registry repo `arbor` in the deploy region:
  `gcloud artifacts repositories create arbor --repository-format=docker --location=europe-west4`
- Firestore database provisioned (Native mode) and `firestore.rules` /
  `firestore.indexes.json` deployed.
- The Cloud Run runtime service account granted: `roles/datastore.user`,
  `roles/aiplatform.user`, and Firebase Auth admin (for `verifyIdToken`).

## 1. Configuration invariants (enforced by `app/src/config/env.ts`)

Production **refuses to boot** unless all of the following hold:

- `MODEL_PROVIDER=vertex`
- `MEMORY_ADAPTER=firestore`
- `ENABLE_LOCAL_MEMORY_ADAPTER=false`
- `GCP_PROJECT_ID` and `FIREBASE_PROJECT_ID` are both set

`cloudbuild.prod.yaml` sets all of these (project ids default to `$PROJECT_ID`)
plus `REQUIRE_AUTH=true`. On Cloud Run the Admin SDK verifies ID tokens using the
service account's Application Default Credentials, so no service-account key
secrets are required.

With `ARBOR_ENV=prod` the API also fails closed without `REQUIRE_AUTH`: every
`/api` route except the pre-account `/waitlist` answers 401 to a caller with no
Firebase ID token, so a release that dropped the variable cannot open the API
(B-RESID-05; `src/server/anonymousApi.guard.test.ts` calls every route).

Production also enforces monetization by default: unknown users resolve to Free,
and Plus is granted only through `entitlements/{uid}` in Firestore or the
`ARBOR_PLUS_UIDS` / `ARBOR_PLUS_EMAILS` allowlists. The prod Cloud Build config
sets `ENFORCE_ENTITLEMENTS=true` and `FREE_COACH_MESSAGES_PER_DAY=10` explicitly.

## 2. Deploy the API (Cloud Run)

Normal releases use the `Arbor Deploy` workflow from `main`. Both push and manual
dispatch call the local Arbor CI and Arbor capture workflows at that commit.
The complete quality job and the four release cells must succeed before the
deploy job can authenticate. Branch and PR checks still run independently.

The zero-traffic tag must serve the shell, report the expected full SHA and
pass checkout checks. Chromium then drives the candidate image's bundled app
through a Family message review, a spoken Describe question, interruption and
typed reply, Kids Studio entry, room and parent exit. Its profiles, APIs and
speech are synthetic. It does not use Hosting credentials. To rehearse from
`app/` with a built, loopback mock server reporting the checked-out SHA, run
`node scripts/candidate-journeys.mjs http://127.0.0.1:4871 "$(git rev-parse HEAD)"`.

The production job builds Hosting and runs the existing production-account
smoke **once** against that recorded candidate revision before indexes or
traffic move. It uses production Auth, storage, billable models and voice.
Only authorize the job with the current release and synthetic spend approved.
Check that the production environment has a reviewer before relying on a pause.
An absent or changed tag, failed question, lost voice context or incomplete
erasure blocks promotion. Investigate uncertain cleanup before any rerun.
The synthetic account must be created by that run. Never supply a family
identity or commit accounts, transcripts, tokens or downloaded exports.

After promotion check the public timestamp, API and worker against the same
build. Inspect both non-blocking browser results too. Record signed-in iPhone
and native Hebrew acceptance separately. A synthetic desktop or touch browser
cannot certify device audio, production authorization or household isolation.

For a diagnostic manual candidate build, use a clean checkout of the intended
commit and supply both its short tag and full 40-character SHA below. `_REVISION`
has no default; omitting it fails Cloud Build validation. This command creates a
zero-traffic candidate, not a complete production release. Use the normal workflow
for promotion and the matching Hosting build.

```bash
gcloud builds submit \
  --config cloudbuild.prod.yaml \
  --substitutions=_REGION=europe-west4,_TAG=<short-sha>,_REVISION=<full-commit-sha> \
  --project <PROD_PROJECT_ID>
```

Set the Gemini/Vertex and any extra secrets via Cloud Run (or Secret Manager) —
e.g. `GEMINI_API_KEY` is **not** used in prod (Vertex is the provider).

## 3. Build + deploy the client (Firebase Hosting)

The browser Firebase config is compiled into the bundle at build time, so the
`VITE_FIREBASE_*` vars **must be present when `npm run build` runs**:

```bash
cd app
VITE_HAS_GEMINI_API=true \
VITE_FIREBASE_API_KEY=... \
VITE_FIREBASE_AUTH_DOMAIN=<PROD_PROJECT_ID>.firebaseapp.com \
VITE_FIREBASE_PROJECT_ID=<PROD_PROJECT_ID> \
VITE_FIREBASE_STORAGE_BUCKET=<PROD_PROJECT_ID>.appspot.com \
VITE_FIREBASE_APP_ID=... \
  npm run build
cd ..
firebase deploy --only hosting,firestore --project <PROD_PROJECT_ID>
```

> If `VITE_FIREBASE_*` are omitted, the client runs in open **sandbox mode** (no
> login gate) — fine for demos, not for production.

> **OWN-1 legacy claim and the `children.id` index.** `FamilyService.legacyClaim`
> queries the `children` collection group by `id` (a field override in
> `firestore.indexes.json`). Arbor Deploy requests the index build
> (`firebase deploy --only firestore:indexes`) before it shifts traffic, but
> index builds are asynchronous and the workflow does not wait for them. On the
> release that first adds the override the query fails until the index has
> built: every legacy owner's claim answers `lookup-failed`, and
> `/onboarding/family-child`, export and erase 403 for that child. Account
> deletion by such an owner keeps the child's profile, fails the child-data
> class and keeps the sign-in (nothing is lost; the parent retries). The app
> retries the claim on the next load. To avoid the window entirely, deploy the
> indexes by hand first and wait for them to show Enabled before merging.
>
> **Inventory of unclaimed legacy children** (before a manual migration): the
> server's warn line is per instance and resets on restart, so count with a
> one-off Admin SDK query instead: `children` where `familyId == "default-family"`
> (plus docs with no `familyId`), and `collectionGroup("memoryEvents")` hits whose
> parent `children/{id}` doc is missing. Expect the last count to be zero.
> Ids in the server-only `legacyShared` collection are ids two accounts could
> claim; the claim stays refused for them even after one of the two accounts
> is deleted. A manual migration of such an id decides which household each
> ledger fact belongs to, then removes its `legacyShared/{id}` record.

## 4. Post-deploy verification

- `curl https://<hosting-domain>/api/health` (or the chat route) returns 200.
- Loading the site shows the **LoginScreen** (Firebase configured → auth-gated).
- A signed-in request to `/api/chat` succeeds; an unauthenticated one returns 401
  (because `REQUIRE_AUTH=true`).
- Firestore shows `/users/{uid}/children/...` after first sign-in.

## 5. Rollback

**Clinical expiry and privacy.** The 14 December build predates expiry enforcement.
Do not restore it or its service worker. Require a recovery build with the same
expired content exclusions, child-specific erase retries and household isolation.
Test the API and guides with synthetic records, including stale clients, before
switching traffic. Keep restrictive rules active even when promotion fails.
The automated rollout applies indexes, then rules, then API traffic and Hosting.
If the rules step fails, stop before the traffic switch. If Hosting fails, keep
the safe API revision and retry only the verified Hosting release after checking
the live version and account cleanup. Never repeat an uncertain deletion.
Use the commands below only for a verified recovery build.

Before promotion, record the live API revision and traffic percentages, the
Firebase Hosting site, release and version identifiers, the full commit SHA and
the matching stamped service worker artifact. Check that the previous Hosting
release is still retained. A failed preflight leaves the old traffic allocation
in place. Check the actual serving state before any recovery action.

If authorized to roll back after a traffic change, restore the recorded
[Cloud Run allocation](https://docs.cloud.google.com/run/docs/rollouts-rollbacks-traffic-migration).
For a single previous revision that served 100%, use the recorded values below.
If the previous release split traffic, restore those exact percentages.

```bash
gcloud run services update-traffic arbor-api \
  --region europe-west4 --project "${PROD_PROJECT_ID:?missing project}" \
  --to-revisions="${PREV_REVISION:?missing revision}=100"
```

If Hosting also changed, open the recorded site in the Firebase console.
In **Release history**, match the previous release and version identifiers,
then select **Roll back** on that entry. Verify that the new release serves
the recorded version. [Firebase Hosting rollback guide](https://firebase.google.com/docs/hosting/manage-hosting-resources#rollback)

Use the retained artifact to verify the restored app entries, timestamp,
service worker and API identity. Run from the repository root.

```bash
node app/scripts/verify-live-release.mjs "${HOSTING_ORIGIN:?missing Hosting URL}" \
  "${API_ORIGIN:?missing API URL}" "${PREV_SHA:?missing commit}" \
  "${PREV_WORKER_FILE:?missing worker artifact}"
```

Recheck the affected journey, including a previously open tab. Review Firestore
rules, indexes, account writes and any pending synthetic erasure separately.
Neither a traffic change nor a Hosting rollback reverses those operations.

## 6. Checkout environment and recovery

`BILLING_WEB_PURCHASE_LINK` is bound from Secret Manager
`arbor-billing-web-purchase-link:latest`. A RevenueCat token is opaque: a link
without `/sandbox/` can still open a test-only checkout and reject real cards.
Never derive a production link by editing a sandbox URL.

Copy the **Production** URL from RevenueCat's Purchase Link share dialog for
Arbor's live billing configuration. If Production is unavailable, the project
owner must select or connect a Stripe account with live-mode access first.
Keep the existing Plus packages, prices, currencies, and entitlement mapping.
Store only the base link, without a customer's uid or email, as a new version
of the existing secret, then run the normal candidate and promotion workflow.
Existing Cloud Run instances do not reload environment secrets in place.

The checkout route and `/api/health` inspect RevenueCat's public hosted-client
configuration, with a bounded cached lookup that sends no customer data. The
provider's public SDK key identifies the environment; neither the key nor the
link is returned by health. The hosted-client endpoint is isolated in
`checkoutConfiguration.ts` because it is not a versioned management API.
Missing, changed, or unavailable metadata reports `unverified` and refuses a
new production checkout with HTTP 503; the rest of Arbor remains available.
Production promotion requires `checkoutMode: "live"`. Legacy Stripe fallback
links without provider verification also remain `unverified`.

After deployment, open both Plus cadences from a non-comped account and verify
the intended currency and price and the absence of the sandbox banner. A live
checkout page is not proof of a completed payment: confirm any owner-authorized
transaction through the production webhook, entitlement, and unlocked account.
Sandbox web events must continue to be ignored in production.

Once the purchase-return code is deployed, set the web Purchase Link's successful
checkout action to redirect to
`https://arborparentingapp.com/?billing=success#/overview`. The default provider
success page does not start Arbor's confirmation poll. Canceled or failed
checkout must not use the success URL. Native purchases remain in StoreKit or
Play Billing and do not use this web return path.

The return query only starts verification. Arbor uses the current authenticated
Firebase account, discards the provider's `app_user_id` query metadata, and waits
for a store-backed web subscription. App trials, unbilled complimentary access,
beta, native subscriptions, and client fallbacks do not confirm a web purchase.
A comp list still keeps that account internal. When the same account has a live
web subscription, the entitlement keeps the comp plan and reports the webhook's
provider and period, so the return can finish. Each
entitlement read has a four-second bound; the activation poll has a separate
15-second deadline. An unconfirmed purchase keeps an explicit Retry action,
which starts another bounded poll without opening a new checkout or charging.
