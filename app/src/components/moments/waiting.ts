/**
 * AB-Child-D "Waiting for you" / B-Portrait-D "From your words · waiting" —
 * the one filing queue both pages share: moments in the parent's own words
 * that are not filed in any area yet, newest first, each with the area Arbor's
 * word list thinks it sounds like (lib/areas/momentOffer areaGuess: no model
 * call, nothing leaves the device). Nothing is filed until the parent taps
 * Keep; "Not this" is remembered on this device with the area offers
 * (`arbor.areaOffer.<childId>`, swept by the child's erase).
 *
 * The milestone half of "Arbor thinks" waits for CAPS-08: the queue names the
 * area only. Pure.
 */
import type { BehaviorLog } from "../../types";
import type { DomainId } from "../../lib/domains/registry";
import { areaGuess } from "../../lib/areas/momentOffer";
import { parentWords } from "../../lib/recordCounts";

export interface WaitingMoment {
  log: BehaviorLog;
  words: string;
  guess: DomainId;
}

/** How far back the queue reaches: older unfiled moments stay in the journal as written. */
export const WAITING_DAYS = 14;

export function waitingMoments(logs: readonly BehaviorLog[], dismissed: ReadonlySet<string>, now: Date, days = WAITING_DAYS): WaitingMoment[] {
  const from = now.getTime() - days * 86_400_000;
  const out: WaitingMoment[] = [];
  for (const log of [...logs].sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1))) {
    if (log.shelf || log.milestoneId || log.behaviorType !== "Moment" || dismissed.has(log.id)) continue;
    const at = Date.parse(log.timestamp);
    if (!Number.isFinite(at) || at < from || at > now.getTime()) continue;
    const words = parentWords(log);
    if (!words) continue;
    const guess = areaGuess(words);
    if (guess) out.push({ log, words, guess });
  }
  return out;
}
