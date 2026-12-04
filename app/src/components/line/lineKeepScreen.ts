/**
 * S2 · B-ASKJB-49 (critic S2-C1-01) — the crisis screen on the Arbor Line's own Keep.
 *
 * The capture sheet's words reach the server's crisis screen through /api/extract-log, which
 * answers 409 and shows the helplines. The Line's in-bar Keep writes the parent's words
 * directly, so it runs the SAME screen first, on the device: screenForImmediateEscalation,
 * the one input screen /extract-log, /chat and /voice call, with the same `message` field.
 * Words that need a person now are never offered for keeping in the bar and never written by
 * it: the Line drops the suggestion, keeps the words in the draft, and the helplines wait above
 * the bar (lineCrisis, in the request's language). Pure: no React, no network, no storage.
 */
import { screenForImmediateEscalation, type EscalationMatch } from "../../safety/escalation";

export function lineKeepScreen(words: string): EscalationMatch | null {
  const message = words.trim();
  return message ? screenForImmediateEscalation({ message }) : null;
}
