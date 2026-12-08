# Mission editorial pipeline

Level 1 of the Kids Studio AI-native dimension ("Editorial Studio", ROS proposal 2026-12-06 kids play depth §6). A person or an offline AI drafting step writes a mission. Deterministic tooling checks it, and people review and approve it. The approved pack is then copied by hand into typed static TS. No AI can publish, and children's reading and play make no model calls.

Tooling only: no child UI imports this folder (`missionsZeroCall.guard.test.ts` pins that).

## Flow

1. **Author or draft.** Copy `mission-draft.template.json`, or add a mission to `../valley-missions.research.json`. An AI draft is made offline, outside the app and never from a child's session. Set `provenance.drafter` to `ai-offline` or `ai-assisted`, and fill in `tool` and `promptRef`. `provenance.author` is the accountable human editor; while none is named, say so (`"pending: …"`), never invent one. A mission drafted apart from the rest of its pack (for example written as code first and transcribed back, like `valley-band` and `bottle-post`) carries its own `provenance`, checked the same way. Only use IDs that already exist: rooms, catalogue activities, racer chapters, creation kinds, cast, and art keys from `lib/studio3Art` (`cast:bebe`, `room:story`, `toy:ball`, `sprite:book`, `stage:plate`, `garage:wheels.big`, …). New art is an asset request to the orchestrator, not a pack edit.
2. **Validate.** From `app/`, run `npm run missions:validate` (the shipped pack plus the template) or `npm run missions:validate -- --pack <file.json>` (repeat `--pack`; add `--json` for machine output). Fix every `✗` line. The CLI prints the pack's **content hash**, which is what reviewers sign.
3. **Review.** A pack in `"status": "in-review"` needs provenance. The editorial, native Hebrew and rights reviewers each add `review.<kind> = { "by": "<person or role>", "date": "YYYY-MM-DD", "packHash": "<hash>" }`. A model name is rejected as a signer. Editing the content after a sign-off changes the hash and voids the approval (`approval-stale`).
4. **Approve.** Use `"status": "approved"` only with all three sign-offs on the current hash. Only an approved pack may set `"releaseReady": true`. `"runtimeImport"` is always `false`.
5. **Ship as static code.** Copy the approved mission by hand into a typed module under `studioV2/missions/<slug>/`, following the pattern in `lantern/lanternRules.ts`, `festival/festivalRules.ts` and `mystery/mysteryMission.ts`. Add its row to `BINDINGS` in `missionPackDrift.test.ts`. From then on, the pack and the code cannot drift apart.

## What the validator rejects (each has its own code)

| Area | Rule (code) |
|---|---|
| Exposure | `runtimeImport` is not false (`runtime-exposure`); release-ready but not approved (`release-not-approved`); approved without three human sign-offs on the current hash (`approval-incomplete`, `ai-signoff`, `approval-stale`); missing provenance or an unnamed AI tool (`provenance`) |
| Graph | duplicate IDs (`dup-id`); an edge to no stage (`dangling-edge`); a stage without an immediate terminal in `next` (`missing-exit`); a stage unreachable from the first (`unreachable`); no reachable `authored-finish` (`no-finish`); an unknown stage type (`stage-type`) |
| Registries | an unknown room, activity, chapter, creation kind, cast member or art key (`unknown-*`); an activity outside its room (`activity-room`) |
| Ages | an active profile with age 9 or over (`older-not-held`) or under 5 (`active-out-of-band`); age 5 offered in a room the young-room rule closes, such as Trail (`young-room`) |
| Copy | EN/HE parity (`en-missing`, `he-missing`); length (`text-length`); Hebrew that genders the child, checked with the shared pattern `lib/kidHebrewGenderFree.ts` that the kid-mode guard also uses (`he-gendered`); digits in Hebrew (`he-digit`); score or pressure words (`pressure-word`) |
| Books | no reading proof (`reading-missing`); a reader mode missing, bedtime included (`bedtime-missing`, `reading-mode-missing`); no true `ending` beat, or `optional-play` before it (`book-ending-missing`, `play-before-ending`) |

## Files

`missionPackSchema.ts` (types and limits) · `missionRegistries.ts` (the real registries) · `missionPackValidator.ts` (pure checks) · `missionPackHash.ts` (the hash reviewers sign) · `../../../../../../scripts/missions-validate.mts` (CLI) · tests beside them. `npm test` runs the validator on the shipped pack and the template, the negative controls, the drift guard and the zero-call guard. CI also runs `npm run missions:validate`.
