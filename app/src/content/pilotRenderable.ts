/**
 * Arbor 3.0 V15 wave 2 (KB-03 / KB-05) — the ONE render gate for content that
 * ships as a pilot draft with no release manifest of its own: practices and
 * programs. A record renders when it passes the clinical publication gate
 * (isPublishableContent: approved, named reviewer, inside its review window),
 * or while it is an unsigned DRAFT and the practice/program pilot window is
 * open (PRACTICE_PILOT_UNTIL below — no longer pilotWindow.ts's
 * PILOT_BETA_UNTIL, which still governs Learn and hard-moment pilot cards). Retired never renders; an approved record past its review
 * due date fails the publication gate and does not fall back to the pilot; an
 * unreadable clock closes both paths.
 *
 * Kept out of content/practices.ts on purpose: that file's whole text is
 * content-hashed for the milestone-loop-v1 eval.
 */
import { isPracticePublishable, type Practice } from "./practices";
import type { Program } from "./programs/types";

/**
 * Owner decision, Guy, 6 Dec 2026: the pilot window for DRAFT practices and
 * programs ONLY is extended to the end of 31 Aug 2027, Israel time. Same
 * convention as PILOT_BETA_UNTIL (pilotWindow.ts): the first instant AFTER the
 * window, as Israel local midnight with its offset — 1 Sep 2027 is in IDT
 * (+03:00), so this is 2027-08-31T21:00:00.000Z. Learn and hard-moment pilot
 * cards keep PILOT_BETA_UNTIL (1 Mar 2027). Signing a practice or program, or
 * withdrawing it (retired), still works inside this window.
 */
export const PRACTICE_PILOT_UNTIL = "2027-09-01T00:00:00.000+03:00";

/** True while the practice/program pilot window is open; an unreadable clock keeps it closed. */
export function practicePilotOpen(now: Date = new Date()): boolean {
  const t = now.getTime();
  return Number.isFinite(t) && t < Date.parse(PRACTICE_PILOT_UNTIL);
}

const draftInPilot = (status: string, now: Date): boolean => status === "draft" && practicePilotOpen(now);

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
