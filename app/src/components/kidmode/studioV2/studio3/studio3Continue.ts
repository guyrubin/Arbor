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
import type { StudioActivityId } from "../studioCatalog";

export type Studio3ContinueKind = Exclude<StudioCreation["kind"], "bowl">;

/** The offered kinds, first match wins. */
export function studio3ContinueOrder(): readonly Studio3ContinueKind[] {
  return ["textile", "bottle", "corner", heroBandFlagOn() || studioNextFlagOn() ? "dance" : "melody"];
}

export function isStudio3ContinueKind(kind: StudioCreation["kind"], order: readonly Studio3ContinueKind[] = studio3ContinueOrder()): kind is Studio3ContinueKind {
  return (order as readonly string[]).includes(kind);
}

/** KS3-H-2: a one-shot hint that the game now opening was asked for by "Continue my creation",
 *  so it lands on its reopen control (no intro shot, no demo first). Set by the valley right
 *  before it opens the activity; taken once by StudioGame on mount. A hint for another activity,
 *  or one older than STUDIO3_RESUME_MS, is dropped. */
let resume: { id: StudioActivityId; at: number } | null = null;
export const STUDIO3_RESUME_MS = 10000;
export function markStudio3Resume(id: StudioActivityId): void { resume = { id, at: Date.now() }; }
export function takeStudio3Resume(id: StudioActivityId): boolean {
  const ok = peekStudio3Resume(id);
  resume = null;
  return ok;
}
/** Read the hint without spending it. A first render can be thrown away before it commits (the
 *  game's lazy chunk or a hook suspends, and React re-runs the state initializers on retry), so
 *  StudioGame reads with this while rendering and spends it with spendStudio3Resume once mounted. */
export function peekStudio3Resume(id: StudioActivityId): boolean {
  return !!resume && resume.id === id && Date.now() - resume.at < STUDIO3_RESUME_MS;
}
export function spendStudio3Resume(): void { resume = null; }
