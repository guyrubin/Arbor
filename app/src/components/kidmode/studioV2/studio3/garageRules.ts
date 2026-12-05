/** Chaos Garage (KS-03/04): the deterministic rule that turns a build into a run. Pure; no
 *  randomness, no clock, no score. Every part is a visible cause a five-year-old can predict
 *  on the second try. Port target: windupRaceRules (Wind-up Racer stays the physics authority
 *  in its own game; this adapter only decides which authored run plays). */
export type GarageWheels = "big" | "small" | "bouncy";
export type GarageAddon = "wing" | "bumper" | "flag";
export type GarageWinds = 1 | 2 | 3;
export interface GarageBuild { wheels: GarageWheels; winds: GarageWinds; addon: GarageAddon }
export type GarageOutcome = "short" | "boing" | "jump" | "splash" | "loop";

export const GARAGE_WHEELS: readonly GarageWheels[] = ["big", "small", "bouncy"];
export const GARAGE_ADDONS: readonly GarageAddon[] = ["wing", "bumper", "flag"];
/** Ages 3–5 build with two add-ons and no mission line. */
export const GARAGE_ADDONS_YOUNG: readonly GarageAddon[] = ["wing", "bumper"];
export const GARAGE_START: GarageBuild = { wheels: "small", winds: 1, addon: "wing" };

/** Big wheels add one step of power; the wind-up gives one to three. */
export function garagePower(build: GarageBuild): number {
  return build.winds + (build.wheels === "big" ? 1 : 0);
}

export function garageOutcome(build: GarageBuild): GarageOutcome {
  if (build.wheels === "bouncy" && build.winds === 3 && build.addon === "wing") return "loop";
  const power = garagePower(build);
  if (power < 2) return "short";
  if (build.addon === "bumper") return "boing";
  if (build.addon === "wing") return "jump";
  return power >= 3 ? "jump" : "splash";
}

/** Did the rover cross the water? (The 5–8 mission; never a score.) */
export function garageMissionDone(outcome: GarageOutcome): boolean {
  return outcome === "jump" || outcome === "loop";
}

/** How long each authored run plays, in ms (reduced motion skips straight to the result). */
export const GARAGE_RUN_MS: Record<GarageOutcome, number> = { short: 1700, boing: 2000, jump: 2500, splash: 2300, loop: 3500 };

export function nextWinds(winds: GarageWinds): GarageWinds {
  return winds === 3 ? 1 : ((winds + 1) as GarageWinds);
}

/** KS-09 "Unsaved builds stay recoverable": the build on the bench is kept on this device for the
 *  sitting (sessionStorage, one per child), so a goodbye, a reload or a trip to another room does not
 *  lose it. A toy choice only (wheels, winds, add-on), never synced; the key carries the child id as
 *  its own dot segment, so erasing the child removes it (lib/childLocalState, pinned in its test). */
const draftKey = (childId: string) => `arbor.kids.garageDraft.${childId}`;
export function readGarageDraft(childId: string): GarageBuild | null {
  try {
    const raw = typeof sessionStorage === "undefined" ? null : sessionStorage.getItem(draftKey(childId));
    const v = raw ? JSON.parse(raw) as GarageBuild : null;
    return v && GARAGE_WHEELS.includes(v.wheels) && [1, 2, 3].includes(v.winds) && GARAGE_ADDONS.includes(v.addon) ? v : null;
  } catch { return null; }
}
export function writeGarageDraft(childId: string, build: GarageBuild): void {
  try { if (typeof sessionStorage !== "undefined") sessionStorage.setItem(draftKey(childId), JSON.stringify(build)); } catch { /* storage unavailable: the build lives for this view */ }
}
