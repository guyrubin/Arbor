/** The Valley Lantern Run, improve (ROS proposal 2026-12-06 kids play depth §5: "a finite route
 *  with a genuine cause/effect choice, followed by a voluntary modification"; "do not map … to
 *  fake physical changes"). After the lantern arrives the child may change ONE thing and carry it
 *  again. Every change is a real course the existing racer already builds:
 *
 *   · the other road (theStraight ↔ gustAlley), only among the routes this child's age allows;
 *   · the other pinned pack seed (7 ↔ 42) on the same road, which really moves the course: on the
 *     straight it adds or removes the wool ball Rover bumps; in gust alley it reorders the winds.
 *
 *  The kind of change, and so its one-line description, is READ from the two built courses
 *  (buildCourse), never assumed; a pair that builds the same course is never offered. The held
 *  longCourse route never appears. No timer, no best time, nothing stored. */
import { buildCourse, type Course } from "../../games/makers/windupRace/windupRaceRules";
import { lanternReduce, lanternRoute, type LanternAction, type LanternRoute, type LanternRouteId, type LanternState } from "./lanternRules";

/** The pack's pinned seeds (valley-missions.research.json lantern-relay profiles): no other. */
export const LANTERN_PACK_SEEDS = [7, 42] as const;

export type LanternChange = "otherRoad" | "woolBall" | "clearRoad" | "newWinds";
export interface LanternCourseRef { route: LanternRouteId; seed: number }
export interface LanternImprove extends LanternCourseRef { change: LanternChange }

/** The course a route/seed pair drives on: the racer's own builder. */
export function lanternCourse(ref: LanternCourseRef): Course {
  return buildCourse(lanternRoute(ref.route).chapter, ref.seed);
}

/** The seed a state drives on: the improve choice's, else the route's pinned seed. */
export function lanternSeedOf(state: Pick<LanternState, "route"> & { seed?: number }): number {
  return state.seed ?? lanternRoute(state.route).seed;
}

const gustSigns = (c: Course) => c.gusts.map((g) => Math.sign(g.push)).join(",");

/** What really differs between two courses, or null when nothing a child could see does. */
export function lanternChangeBetween(from: Course, to: Course): LanternChange | null {
  if (from.id !== to.id) return "otherRoad";
  if (from.balls.length !== to.balls.length) return to.balls.length > from.balls.length ? "woolBall" : "clearRoad";
  if (gustSigns(from) !== gustSigns(to)) return "newWinds";
  return null;
}

/** The changes offered after an arrival (at most one per kind, the road's own pinned seed first
 *  for a new road), only on routes this child may drive. */
export function lanternImproveChoices(current: LanternCourseRef, routes: readonly LanternRoute[]): LanternImprove[] {
  const here = lanternCourse(current);
  const out: LanternImprove[] = [];
  const same = routes.filter((r) => r.id === current.route);
  const others = routes.filter((r) => r.id !== current.route);
  for (const r of [...same, ...others]) {
    if (r.review !== "candidate") continue;
    const seeds = [r.seed, ...LANTERN_PACK_SEEDS.filter((s) => s !== r.seed)];
    for (const seed of seeds) {
      if (r.id === current.route && seed === current.seed) continue;
      const change = lanternChangeBetween(here, lanternCourse({ route: r.id, seed }));
      if (change && !out.some((o) => o.change === change)) out.push({ route: r.id, seed, change });
    }
  }
  return out;
}

export type LanternRunAction = LanternAction | { type: "improve"; choice: LanternCourseRef };

/** arrival → bench → drive in one tap, with the chosen road and seed: both steps are the pack's
 *  graph; a choice that is not on offer here changes nothing. */
export function lanternApplyImprove(state: LanternState & { seed?: number }, choice: LanternCourseRef, routes: readonly LanternRoute[]): LanternState & { seed?: number } {
  if (state.stage !== "arrival") return state;
  const offered = lanternImproveChoices({ route: state.route, seed: lanternSeedOf(state) }, routes);
  if (!offered.some((o) => o.route === choice.route && o.seed === choice.seed)) return state;
  const bench = { ...lanternReduce(state, { type: "again" }, routes), route: choice.route, seed: choice.seed };
  return lanternReduce(bench, { type: "drive" }, routes);
}

/** The run's reducer: the mission's own steps plus the improve choice. */
export function lanternRunReduce(state: LanternState, action: LanternRunAction, routes: readonly LanternRoute[]): LanternState {
  return action.type === "improve" ? lanternApplyImprove(state, action.choice, routes) : lanternReduce(state, action, routes);
}

// ── Copy (EN / HE). Hebrew gender-free toward the child. One short line per change. ─────────
type Lang = "en" | "he";
export interface LanternImproveCopy {
  heading: string;
  /** The button's words; `otherRoad` names the road it goes to. */
  button: Record<Exclude<LanternChange, "otherRoad">, string> & { otherRoad: Record<"gentle" | "wind-explorer", string> };
  /** What changed, said on the drive strip and in the button's small line. */
  line: Record<Exclude<LanternChange, "otherRoad">, string> & { otherRoad: Record<"gentle" | "wind-explorer", string> };
}

const COPY: Record<Lang, LanternImproveCopy> = {
  en: {
    heading: "Change one thing and carry it again?",
    button: { otherRoad: { gentle: "Take the straight", "wind-explorer": "Take gust alley" }, woolBall: "Add a wool ball", clearRoad: "Clear the road", newWinds: "Change the winds" },
    line: {
      otherRoad: { gentle: "The straight: no wind, a calm road.", "wind-explorer": "Gust alley: the wind pushes Rover. Watch the flags." },
      woolBall: "A wool ball on the road: Rover bumps it and slows a little.",
      clearRoad: "No wool ball this time: the road is clear.",
      newWinds: "The winds swapped places: watch which way each flag blows.",
    },
  },
  he: {
    heading: "משנים דבר אחד ומביאים שוב?",
    button: { otherRoad: { gentle: "נוסעים בישורת", "wind-explorer": "נוסעים בשביל המשבים" }, woolBall: "מוסיפים כדור צמר", clearRoad: "מפנים את הדרך", newWinds: "משנים את הרוחות" },
    line: {
      otherRoad: { gentle: "הישורת: בלי רוח, דרך רגועה.", "wind-explorer": "שביל המשבים: הרוח דוחפת את רובר. מסתכלים על הדגלים." },
      woolBall: "כדור צמר על הדרך: רובר נתקל בו ומאט קצת.",
      clearRoad: "הפעם בלי כדור צמר: הדרך פנויה.",
      newWinds: "הרוחות החליפו מקומות: מסתכלים לאן כל דגל נושב.",
    },
  },
};

export function lanternImproveCopy(lang: Lang): LanternImproveCopy { return COPY[lang]; }

/** The button and the line for one choice. */
export function lanternImproveWords(lang: Lang, choice: LanternImprove): { button: string; line: string } {
  const c = COPY[lang];
  if (choice.change === "otherRoad") {
    const to = choice.route === "wind-explorer" ? "wind-explorer" : "gentle";
    return { button: c.button.otherRoad[to], line: c.line.otherRoad[to] };
  }
  return { button: c.button[choice.change], line: c.line[choice.change] };
}
