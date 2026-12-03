# ADR 0006: Child voice for the clip coach only

## Status

Accepted, 2 Dec 2026. Decision of record by Guy Rubin, product owner and controller: "Approve child_voice for the clip coach, ship it."

## Context

On 24 Nov 2026 the EU Vertex Gemini processor (no training, retention 0, EU regions in `cloudbuild.prod.yaml`) was approved for child-audience text, child images and image generation, and explicitly not for child voice (DPIA §13.1, `docs/architecture/ai-caller-inventory.md`). Three guards held that line: the provider policy (`app/src/ai/capabilities`), the caller-inventory gap lock and the crisis-screen lock (`app/src/ai/callerInventory.test.ts`).

Arbor 2.0 H18 (CAP-Speech, "Your turns, played back") coaches the parent's turns from a 2-minute play clip. Turns and waits can be counted on the phone, but the words heard, the parent's added words and question runs, and one coaching line need the clip transcribed. The clip carries the child's voice.

## Decision

The approval lifts the 24 Nov "not child voice" rule for exactly one purpose:

- **What:** the parent-initiated 2-minute play clip in Care › Speech, sent when the parent taps "Get coaching" (`POST /api/speech/clip-coach`).
- **Who processes it:** the existing EU Vertex Gemini processor, through the model router, on the no-training path the app already uses (retention 0). Capability `clip_coach`, audience `parent`, data classes `child_voice` and `child_profile`.
- **How it is scoped in code:** the `vertex_gemini` candidate lists `child_voice` with a data-class scope (`child_voice` → `clip_coach`). `selectProvider` rejects `child_voice` under every other capability, so child ASR (`speech_recognition`), Live, read-aloud, vision and text keep failing closed. Claude, the AI Studio key, the fixtures and a non-EU location do not gain it. Pinned by `app/src/ai/childEligibility.test.ts` with negative controls.
- **What comes back:** the words heard as speaker turns, counts worked out from the transcript (waits, added words, question runs, the child's distinct words; counts only, never a grade), and one line about the parent's turns.
- **Safeguards:** auth, child ownership, `voice_processing` consent, the paywall, the hourly AI cap and a daily clip meter; at most 3 MB and 2 minutes. D7: the audio stays in the request's memory for the one call and is never stored or logged; only the transcript and counts return, and they stay in pencil on the phone until the parent keeps them (`talkClips`, exported and erased with the child's data; revoking voice consent deletes them). The crisis screen runs on the transcript before anything returns. A coaching line that describes, grades or labels the child fails closed (422), and the shared output screen runs on the line. The on-device turn count stays as the offline fallback.

Nothing else changes. Whisper and Soapbox stay off and undeclared; the child ASR rows stay rejected.

## Consequences

A new caller row (`api POST /speech/clip-coach`, `eligible`) joins the inventory; the gap lock stays 4 and the crisis-screen lock does not move. The prompt is versioned (`clip_coach` 1.0.0 in `app/src/ai/prompts.ts`) with the deterministic suite `evals/clip-coach-v1.eval.json`; a live tier on synthetic audio is still owed (G-EVAL: turn counting). The DPIA and records of processing should carry this scope at their next review.

## Alternatives

On-device only (the 2 Dec morning build): no words, so no added words, question runs or transcript. A child-ASR vendor (Soapbox, Whisper): a new subprocessor and licence (B-KID-164), not approved. Admitting `child_voice` on the candidate without a scope: rejected, because it would silently admit child voice for every capability on that processor.

## Open ops evidence (2 Dec 2026, privacy review)

"Retention 0" for the Vertex project is declared in `candidates.ts` but is not yet evidenced. By default, Vertex may cache Gemini inputs in memory for up to 24 hours, and abuse-monitoring prompt logging applies unless the project has an exemption. Before the parent copy may say the recording is not kept by the processor, record evidence here and in DPIA §13.2 that (a) data caching is disabled for the production project and (b) the abuse-logging exemption is in place. Until then, the parent copy says only what Arbor controls: Arbor never keeps the recording, and it is never used to train models.
