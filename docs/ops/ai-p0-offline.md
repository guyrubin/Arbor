# Companion and household budget checks

## Reproduce offline

Run from `app/` with the lockfile dependencies installed. The HTTP tests use loopback Express, synthetic households, a mock coach and a stubbed token issuer. The last command clears the live-judge switches for that process only.

```sh
npm test -- --maxWorkers=2 \
  src/routes/companionLoopEval.test.ts src/routes/citedSources.test.ts \
  src/eval/acceptanceLiveTier.test.ts src/eval/acceptance.test.ts \
  src/server/liveBudget.test.ts src/routes/liveBudgetRoute.test.ts \
  src/server/monthlyFamilyBudget.test.ts src/lib/aiErrorCopy.test.ts src/lib/apiVoiceStatus.test.ts \
  src/server/liveRenewalQuota.test.ts src/server/liveUsage.test.ts \
  src/routes/liveToken.policy.test.ts src/routes/liveGate.test.ts src/routes/liveTurn.test.ts \
  src/routes/voiceLoopEval.test.ts src/routes/voiceCadence.test.ts src/routes/voiceSafety.test.ts \
  src/components/tabs/voiceProviderNoticeGate.test.ts src/lib/geminiLiveClient.renewal.test.ts
env -u ANTHROPIC_API_KEY -u ARBOR_EVAL_LIVE -u GOOGLE_APPLICATION_CREDENTIALS node --import tsx scripts/acceptance-eval.mts
```

## B-AI-11

All eight scenario objects in [#130](https://github.com/guyrubin/Arbor/pull/130) at `69213b71` match [the current suite](../../evals/companion-loop-v1.eval.json) at `ed3214df`. The older branch predates the current chat, voice and focus prompts. Keep the current harness and compare its four versioned prompt fingerprints and two route IDs with the registry and pinned defaults. The operator gate also fails if the suite, a required case or a required pin disappears.

The English and Hebrew streaming fixtures supply duplicate and unknown citation IDs alongside a genuine one. Only the intersection of actual retrieval and citations can appear as source cards. The tests accept the suggestion through the parent control, check the voice handoff and verify that a follow-up with no citations shows no cards.

Expect `PENDING` for live companion orchestration. Deterministic output cannot measure real citation quality. B-AIOPS-12 quota confirmation and separate authorization are needed before a live run can record the actual resolved model IDs, fingerprints and citation results. No live results row is produced here.

## B-AIOPS-02

Only tests inject [MonthlyFamilyBudget](../../app/src/server/monthlyFamilyBudget.ts) through `LiveBudgetStore`. The application continues to select the daily policy. The single-process ledger serializes holds by server-resolved family and UTC month. One shared backend is required across the test clients. Queued reservations read the UTC month after acquiring the household. An interrupted transaction rolls back its changes, and a caller cannot change a committed hold through a retained reference. All prices and money ceilings are synthetic integer millionths of a US dollar. No monetary defaults are supplied.

| Test boundary | Result required |
| --- | --- |
| Live | Free has zero realtime minutes. Plus has 60 and Family has 150. A renewal covers its entire usable lifetime, including overlap. A token ends by month reset. |
| Browser speech | Paid turns reserve time and money from the same household. Free browser turns require a funded cost bound. Only timely server completion can release unused speaking time. |
| Failure | Missing policy, unpriced work and storage failure block issuance. A client close, ambiguous mint, crash or lost receipt leaves the full hold. A final server cost can reconcile money once after expiry in the issuing month. An overrun blocks new spend in that month. |
| Access | A non-retryable `live_resting` blocks voice. Typed chat and crisis resources stay available in English and Hebrew. |

Production activation still requires proven durable operation, approved ceilings, enforceable duration and cost bounds including retries, and B-AIOPS-01 final billed usage across every paid path. The synthetic reconciliation method has no HTTP endpoint or billing connector. The current API and English and Hebrew resting messages assume a daily reset. They need reset-aware copy and device verification before any monthly rollout.

## B-AIOPS-02 and BD-53 • isolated Firestore rehearsal

Only tests construct the Firestore adapter. Production continues to use the daily policy. No paid service is needed for these checks. From the repository root with Java 21, the app lockfile installed and a loopback emulator available, run

```sh
npx --yes firebase-tools@15.38.1 emulators:exec --project demo-arbor-monthly --only firestore \
  "cd app && npm test -- --maxWorkers=1 src/server/firestoreMonthlyLedger.test.ts src/server/monthlyFamilyBudget.test.ts src/server/monthlyTrialBudget.test.ts src/routes/liveBudgetRoute.test.ts src/server/liveBudget.test.ts"
```

Without FIRESTORE_EMULATOR_HOST the emulator cases skip. Tests reject non-loopback hosts. They exercise the Express token and voice paths with test identities, synthetic rates and stubbed providers. A separate test constructs two database clients.

The trusted policy must identify a paid household explicitly with `trial: null`, or supply its verified, stable trial start, exclusive end and maximum voice milliseconds. No trial rate is assumed. Live and fallback share the voice cap. A trial lasts at most 14 days and a UTC rollover restores monthly money without restoring trial minutes. A server job may provide a stable operation ID. Replays in the issuing or following UTC month are refused before another provider call. The existing HTTP handlers do not yet issue stable job IDs for transport retries.

The Firestore adapter reserves in one transaction per family and UTC month. It retains the preceding month for trial continuity and replay checks. It uses a bounded, versioned ledger in server-only aiQuota documents with pseudonymous family, owner and operation keys. An 800 KiB encoded limit fails closed. The expireAt timestamp requests cleanup at the start of the second following month. It does not configure TTL. A damaged ledger or an unavailable store blocks issuance. Do not enable this adapter until server identity and trial authority, price and timeout bounds, final billed reconciliation, throughput, capacity, erasure, retention and TTL have been reviewed. Current daily resting copy and client scheduling also require review before activation.
