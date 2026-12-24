/** Draft practices and programs are clinical content. Their former longer
 * display window is not evidence of a renewed clinical permission.
 * Keep signed and retired entries on their existing publication paths. */
import { PILOT_ORIGINAL_EXPIRY, pilotBetaOpen } from "./pilotWindow";
import { isPracticePublishable, PRACTICES, type Practice } from "./practices";
import type { Program } from "./programs/types";

export const PRACTICE_PILOT_UNTIL = PILOT_ORIGINAL_EXPIRY;
export const practicePilotOpen = pilotBetaOpen;

const draftInPilot = (status: string, now: Date): boolean => status === "draft" && practicePilotOpen(now);

/** True when this practice may reach a parent at `now`. */
export function practiceRenderable(p: Practice, now: Date = new Date()): boolean {
  if (!Number.isFinite(now.getTime())) return false;
  if (p.reviewStatus === "approved") return isPracticePublishable(p, now);
  return draftInPilot(p.reviewStatus, now);
}

/** Re-evaluate at the point of use, including on long-lived servers. */
export function renderablePractices(now: Date = new Date()): Practice[] {
  return PRACTICES.filter(p => practiceRenderable(p, now));
}

/** True when this program may reach a parent at `now` (programs carry no review stamp yet: approved = signed). */
export function programRenderable(program: Pick<Program, "reviewStatus">, now: Date = new Date()): boolean {
  if (!Number.isFinite(now.getTime())) return false;
  if (program.reviewStatus === "approved") return true;
  return draftInPilot(program.reviewStatus, now);
}
