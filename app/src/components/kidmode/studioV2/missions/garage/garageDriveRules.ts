/** Chaos Garage → the big track (Kids Studio wave 4; ROS proposal 2026-12-06 §5 "Critical
 *  implementation correction" and "functional part tuning"). The parts a child picks in the
 *  existing Chaos Garage now drive the REAL Wind-up Racer: one existing chapter on a pinned seed
 *  (the Lantern Run's WindupVisit adapter), with the build turned into a small, typed, bounded
 *  RoverTune that scales the racer's own quantities. No second engine, no faked motion:
 *
 *   wheels  small  → the racer's own wheels
 *           big    → rolling friction × 0.85 (they roll easy)
 *           bouncy → keep all their speed on landing (the racer keeps 0.96), but squish on the
 *                    floor: rolling × 1.1 (the one trade-off a 7–8 year old is told about)
 *   spring  the garage's three winds become how tight the spring is: energy per click × 1 (the racer's own) / 1.1 / 1.2
 *   add-on  wing   → floats: air gravity × 0.72; catches every gust more: wind × 1.25
 *           bumper → heavy: the wind moves it less (× 0.7), and it rolls a little less (× 1.06)
 *           flag   → light: rolling × 0.92
 *
 *  Every build still reaches the flower (garageDriveRules.test.ts walks all 27 on both courses).
 *  Ages 5–8 only: 5–6 drive the gentle straight and get two concrete changes to try; 7–8 drive
 *  gust alley, get three, and hear one trade-off. Nothing is scored, timed or stored: the build
 *  lives in the garage's own session draft and this state lives in the component. */
import { ageYearsOf, knownAgeMonthsOf, type AgedChild } from "../../../../../lib/age/forChild";
import { boundedTune, type ChapterId, type RoverTune, type RunEventKind } from "../../games/makers/windupRace/windupRaceRules";
import type { GarageAddon, GarageBuild, GarageWheels, GarageWinds } from "../../studio3/garageRules";
import { studioActivityFits, type StudioLanguage } from "../../studioCatalog";
import { missionsFlagOn } from "../missionsFlag";

/** The one existing activity the big track plays (its age/language fit gates the door). */
export const GARAGE_DRIVE_ACTIVITY = "windup-race";
export const GARAGE_DRIVE_MIN_YEARS = 5;
export const GARAGE_DRIVE_MAX_YEARS = 8;
/** From this age the child drives the windy course and hears one trade-off. */
export const GARAGE_DRIVE_OLDER_FROM = 7;

/** The garage's door to the big track: missions switch on, a known age of five to eight, and the
 *  catalogue already offers this child the Wind-up Racer (age, language). No gate is widened. */
export function garageDriveOffered(child: AgedChild | null | undefined, lang: StudioLanguage, now?: Date): boolean {
  if (!missionsFlagOn() || knownAgeMonthsOf(child, now) === null) return false;
  const years = ageYearsOf(child, now);
  return years >= GARAGE_DRIVE_MIN_YEARS && years <= GARAGE_DRIVE_MAX_YEARS && studioActivityFits(GARAGE_DRIVE_ACTIVITY, child, lang, now);
}

export function garageDriveOlder(child: AgedChild | null | undefined, now?: Date): boolean {
  return knownAgeMonthsOf(child, now) !== null && ageYearsOf(child, now) >= GARAGE_DRIVE_OLDER_FROM;
}

/** The existing chapter and pinned seed each age drives (the Lantern Run's two candidate roads). */
export interface GarageCourseRef { chapter: ChapterId; seed: number }
export const GARAGE_DRIVE_COURSES: Readonly<Record<"gentle" | "windy", GarageCourseRef>> = {
  gentle: { chapter: "theStraight", seed: 7 },
  windy: { chapter: "gustAlley", seed: 42 },
};
export function garageDriveCourse(older: boolean): GarageCourseRef {
  return older ? GARAGE_DRIVE_COURSES.windy : GARAGE_DRIVE_COURSES.gentle;
}

/* ---------- parts → the racer's physics ---------- */

export const WHEEL_TUNE: Readonly<Record<GarageWheels, Partial<RoverTune>>> = {
  small: {},
  big: { rolling: 0.85 },
  bouncy: { rolling: 1.1, landing: 1 },
};
export const SPRING_TUNE: Readonly<Record<GarageWinds, number>> = { 1: 1, 2: 1.1, 3: 1.2 };
export const ADDON_TUNE: Readonly<Record<GarageAddon, Partial<RoverTune>>> = {
  wing: { float: 0.72, wind: 1.25 },
  bumper: { wind: 0.7, rolling: 1.06 },
  flag: { rolling: 0.92 },
};

/** A build's tune: wheels × add-on on the rolling, the spring from the winds, held in bounds. */
export function garageTune(build: GarageBuild): RoverTune {
  const wheels = WHEEL_TUNE[build.wheels] ?? {}, addon = ADDON_TUNE[build.addon] ?? {};
  return boundedTune({ ...wheels, ...addon, rolling: (wheels.rolling ?? 1) * (addon.rolling ?? 1), spring: SPRING_TUNE[build.winds] ?? 1 });
}

/* ---------- what the parts did (words for the child) ---------- */

/** One honest line each: a line is said only when its part really acted on this drive. */
export type GaragePartEffect =
  | "wingFly" | "bouncyLand" | "bumperWind" | "bigWheels" | "springTight" | "springSoft" | "flagLight" | "bouncySquish";
/** The trade-off a 7–8 year old may hear (one at most). */
export type GarageTradeOff = "wingWind" | "bumperHeavy" | "bouncySquish";

export interface GarageDriveSummary { effects: GaragePartEffect[]; tradeOff: GarageTradeOff | null }

/** What the build's parts did, read from what really happened on the drive (the racer's own
 *  events). Air, landings and gusts only count when they occurred; rolling and the spring act
 *  on every run. 5–6 hear two lines at most, 7–8 three plus one trade-off. */
export function garageDriveSummary(build: GarageBuild, seen: ReadonlySet<RunEventKind>, older: boolean): GarageDriveSummary {
  const effects: GaragePartEffect[] = [];
  if (build.addon === "wing" && seen.has("air")) effects.push("wingFly");
  if (build.wheels === "bouncy" && seen.has("land")) effects.push("bouncyLand");
  if (build.addon === "bumper" && seen.has("gust")) effects.push("bumperWind");
  if (build.wheels === "big") effects.push("bigWheels");
  if (build.winds === 3) effects.push("springTight");
  if (build.winds === 1) effects.push("springSoft");
  if (build.addon === "flag") effects.push("flagLight");
  if (build.wheels === "bouncy" && !seen.has("land")) effects.push("bouncySquish");
  let tradeOff: GarageTradeOff | null = null;
  if (older) {
    if (build.addon === "wing" && seen.has("gust")) tradeOff = "wingWind";
    else if (build.addon === "bumper") tradeOff = "bumperHeavy";
    else if (build.wheels === "bouncy" && seen.has("land")) tradeOff = "bouncySquish";
  }
  return { effects: effects.slice(0, older ? 3 : 2), tradeOff };
}

/** The line shown on the track the moment a part acts (null: nothing of the build's acted). */
export type GarageLiveLine = "wingUp" | "bouncyBoing" | "bumperCalm" | "wingGust" | "steep";
export function garageLiveLine(build: GarageBuild, kind: RunEventKind): GarageLiveLine | null {
  if (kind === "air" && build.addon === "wing") return "wingUp";
  if (kind === "land" && build.wheels === "bouncy") return "bouncyBoing";
  if (kind === "gust" && build.addon === "bumper") return "bumperCalm";
  if (kind === "gust" && build.addon === "wing") return "wingGust";
  // Rover slid back down the ramp: a soft spring or a few clicks is not enough to climb from rest.
  if (kind === "rollback") return "steep";
  return null;
}

/* ---------- improve: change ONE part ---------- */

export type GaragePart = "wheels" | "spring" | "addon";
export interface GarageImprove { part: GaragePart; build: GarageBuild }

const NEXT_WHEELS: Record<GarageWheels, GarageWheels> = { small: "big", big: "bouncy", bouncy: "small" };
const NEXT_ADDON: Record<GarageAddon, GarageAddon> = { wing: "bumper", bumper: "flag", flag: "wing" };

/** The one-part changes offered after an arrival. 5–6: two concrete ones (bigger wheels or the
 *  small ones back; a tighter spring or a softer one). 7–8: one per part, the add-on included. */
export function garageImproveChoices(build: GarageBuild, older: boolean): GarageImprove[] {
  const wheels: GarageWheels = older ? NEXT_WHEELS[build.wheels] : build.wheels === "big" ? "small" : "big";
  const winds: GarageWinds = build.winds === 3 ? 1 : 3;
  const out: GarageImprove[] = [
    { part: "wheels", build: { ...build, wheels } },
    { part: "spring", build: { ...build, winds } },
  ];
  if (older) out.push({ part: "addon", build: { ...build, addon: NEXT_ADDON[build.addon] } });
  return out;
}

/** Which part differs between two builds (exactly one), or null. */
export function garageChangedPart(from: GarageBuild, to: GarageBuild): GaragePart | null {
  const diff: GaragePart[] = [];
  if (from.wheels !== to.wheels) diff.push("wheels");
  if (from.winds !== to.winds) diff.push("spring");
  if (from.addon !== to.addon) diff.push("addon");
  return diff.length === 1 ? diff[0] : null;
}

/* ---------- the stages ---------- */

export type GarageDriveStage = "drive" | "rest" | "arrival" | "leave";
/** Every stage but `leave` reaches `leave` in one step. */
export const GARAGE_DRIVE_NEXT: Readonly<Record<GarageDriveStage, readonly GarageDriveStage[]>> = {
  drive: ["rest", "arrival", "leave"],
  rest: ["drive", "arrival", "leave"],
  arrival: ["drive", "leave"],
  leave: [],
};
export interface GarageDriveState {
  stage: GarageDriveStage;
  build: GarageBuild;
  /** Each drive is a fresh racer round (Rover back at the start line). */
  round: number;
  /** The part changed for this drive (improve), shown in the opening line. */
  changed: GaragePart | null;
}
export type GarageDriveAction =
  | { type: "stop" } | { type: "wind" } | { type: "goal" }
  | { type: "again" } | { type: "improve"; build: GarageBuild }
  | { type: "leave" };

export function garageDriveStart(build: GarageBuild): GarageDriveState {
  return { stage: "drive", build, round: 1, changed: null };
}

export function garageDriveReduce(state: GarageDriveState, action: GarageDriveAction): GarageDriveState {
  const s = state.stage;
  switch (action.type) {
    case "leave": return s === "leave" ? state : { ...state, stage: "leave" };
    case "stop": return s === "drive" || s === "rest" ? { ...state, stage: "rest" } : state;
    // The racer stays mounted while Rover rests: winding again goes on from where it stopped.
    case "wind": return s === "rest" ? { ...state, stage: "drive" } : state;
    case "goal": return s === "drive" || s === "rest" ? { ...state, stage: "arrival" } : state;
    case "again": return s === "arrival" ? { ...state, stage: "drive", round: state.round + 1, changed: null } : state;
    case "improve": {
      const part = garageChangedPart(state.build, action.build);
      return s === "arrival" && part ? { stage: "drive", build: action.build, round: state.round + 1, changed: part } : state;
    }
  }
}
