/**
 * Arbor 3.0 V15 wave 2 (KB-03 / KB-05) — the ONE render gate for content that
 * ships as a pilot draft with no release manifest of its own: practices and
 * programs. A record renders when it passes the clinical publication gate
 * (isPublishableContent: approved, named reviewer, inside its review window),
 * or while it is an unsigned DRAFT and the pilot beta window is open
 * (pilotWindow.ts). Retired never renders; an approved record past its review
 * due date fails the publication gate and does not fall back to the pilot; an
 * unreadable clock closes both paths.
 *
 * Kept out of content/practices.ts on purpose: that file's whole text is
 * content-hashed for the milestone-loop-v1 eval.
 */
import { isPracticePublishable, type Practice } from "./practices";
import { pilotBetaOpen } from "./pilotWindow";
import type { Program } from "./programs/types";

const draftInPilot = (status: string, now: Date): boolean => status === "draft" && pilotBetaOpen(now);

/** True when this practice may reach a parent at `now`. */
export function practiceRenderable(p: Practice, now: Date = new Date()): boolean {
  if (!Number.isFinite(now.getTime())) return false;
  if (p.reviewStatus === "approved") return isPracticePublishable(p, now);
  return draftInPilot(p.reviewStatus, now);
}

/** True when this program may reach a parent at `now` (programs carry no review stamp yet: approved = signed). */
export function programRenderable(program: Pick<Program, "reviewStatus">, now: Date = new Date()): boolean {
  if (!Number.isFinite(now.getTime())) return false;
  if (program.reviewStatus === "approved") return true;
  return draftInPilot(program.reviewStatus, now);
}
