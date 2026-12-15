# Clinical pilot expiry | 15 December 2026

**Decision for this candidate** — Treat the unsigned, time-limited clinical material as expired. The product pilot can continue on independently eligible surfaces. No reviewer acceptance or signed renewal was established for the affected material. This decision leaves review, privacy, artwork, native-device and release requirements open.

The owner confirmed pilot status and delegated the date reconciliation on 15 December. The 1 December decision record for B-GA-02 calls for unsigned sets to close on 3 December. The earlier release manifests define the precise instants. Dates below are exclusive upper bounds. At the instant shown, eligibility has already ended.

| Material | UTC | Israel | Pacific |
| --- | --- | --- | --- |
| Learn batch 4, 18 cards | 2 Dec 2026 22:00 | 3 Dec 00:00 IST | 2 Dec 14:00 PST |
| Hard moments and source activities | 3 Dec 2026 00:00 | 3 Dec 02:00 IST | 2 Dec 16:00 PST |
| Unsigned practices, programs and other features tied to the shared window | 3 Dec 2026 00:00 | 3 Dec 02:00 IST | 2 Dec 16:00 PST |

## How the dates diverged

- [a05b55f](https://github.com/guyrubin/Arbor/commit/a05b55f04fe1df6a1d55a41ff34111cfda403867) on 1 December replaced the two original offsets with one product beta deadline of 1 March 2027 00:00 Israel time, or 28 February 22:00 UTC and 14:00 PST. Applying a common midnight would also have silently added two hours to Learn.
- [b3fa00d](https://github.com/guyrubin/Arbor/commit/b3fa00d54db05015ef5cf8f0829afec55898f65a) on 6 December moved draft practices and programs alone through 31 August 2027, ending 1 September 00:00 IDT, or 31 August 21:00 UTC and 14:00 PDT. Both changes describe pilot availability. Neither supplies a clinical review record. The December shared limit on these later features is a conservative cap.
- The original review list names 25 hard moments. The shipped manifest also includes 20 toddler and school-age entries. All 45 follow the same release and withdrawal checks. The 20 separately sourced activities follow the shared limit.

## Enforcement and verification

[The policy](../../app/src/content/pilotWindow.ts) uses absolute instants in the application and API. There is no expiry environment variable, rolling default, or permission from a successful health response. The frozen manifests retain their identity and withdrawal lists. Each request must still satisfy the applicable time, digest, age, language and review checks. A malformed clock, missing or conflicting release date, or per-device opt-in cannot extend the window.

Check ordinary-family access in both languages at the last millisecond, at expiry and afterwards. Include bookmarked guides, cached Learn IDs, saved program weeks, start and resume, co-parent choices, AI context, and the unsigned plan, intake, hearing, shared object and lesson switches. Keep record history and independently eligible content available. Existing restricted owner and sandbox previews and per-language signed plan flags remain separate. No configuration or data migration is required.

The acceptance suite in [pilotWindow.test.ts](../../app/src/content/pilotWindow.test.ts) covers the two instants and independent access. [Direct ID and cache tests](../../app/src/content/knowledgeById.failClosed.test.ts) cover the same policy across entry points. Historical positive controls use explicit dates. A pre-expiry capture alone cannot establish present eligibility.

## Release hold and rollback

The broader B-GA-02 inventory also includes milestone and age-window language, AI explanations, the breathing pacer, Hebrew crisis text and streaming safety policy. A date gate on the above releases cannot establish review of those surfaces. Preserve emergency resources. Before reopening a set, record a qualified reviewer's accepted remit, exact version and digest, languages, signed date and review due date. Verify withdrawal, expiry and changed-content handling again.

Before promotion, verify the same tree across the API, web assets, generated guide pages and native clients, including cached sessions. Record the protected release target, confirm a rollback artifact that enforces the same closures, and verify a synthetic-only check and cleanup through the approved path. An older build containing the March or September deadlines can reopen expired material. Keep traffic held if a safe rollback is unavailable. Record build identifiers and pass/fail only. Never attach family records or recordings.
