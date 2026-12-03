/** Kids Studio 3.0 (Stream G, BP H6): which saved creations the valley's "Continue my creation"
 *  card may offer. Only a kind whose maker reopens the saved creation is offered, so Continue never
 *  lands on a blank maker:
 *   - textile: Stitch Garden ("open my cloth" when a textile is kept),
 *   - bottle: Bottle Lab ("open my bottle"),
 *   - corner: Calm Builder ("open my corner"),
 *   - melody or dance: the rhythm-garden activity loads Rhythm Garden (reopens a melody) or, with
 *     the Hero Band or Studio Next switch on, Hero Band (reopens a dance), the same switches as
 *     its loader (kidPrefetch STUDIO_ACTIVITY_LOADERS).
 *  Mend the Bowl keeps a bowl but never reopens one, so a bowl is never offered. */
import type { StudioCreation } from "../studioCreations";
import { heroBandFlagOn } from "../heroBandFlag";
import { studioNextFlagOn } from "../studioNextFlag";

export type Studio3ContinueKind = Exclude<StudioCreation["kind"], "bowl">;

/** The offered kinds, first match wins. */
export function studio3ContinueOrder(): readonly Studio3ContinueKind[] {
  return ["textile", "bottle", "corner", heroBandFlagOn() || studioNextFlagOn() ? "dance" : "melody"];
}

export function isStudio3ContinueKind(kind: StudioCreation["kind"], order: readonly Studio3ContinueKind[] = studio3ContinueOrder()): kind is Studio3ContinueKind {
  return (order as readonly string[]).includes(kind);
}
