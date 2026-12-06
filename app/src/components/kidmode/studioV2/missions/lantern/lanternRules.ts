/** The Valley Lantern Run (Kids Studio missions, pack `valley-missions-proof`, mission
 *  `lantern-relay`): help Pep carry a lantern to the workshop on the EXISTING Wind-up Racer.
 *  This is a typed transcription of the pack's stage graph and route profiles
 *  (../valley-missions.research.json, design data, never imported at runtime). Nothing here
 *  is a second engine: a route is one existing racer chapter on a pinned existing seed, and the
 *  arrival is that chapter's own flower (WindupRound `mission` adapter).
 *
 *  Product rules: no score, timer, streak or level; the child can leave at every stage; no
 *  record of any kind (session state only, the first proof keeps nothing). */
import { ageYearsOf, knownAgeMonthsOf, type AgedChild } from "../../../../../lib/age/forChild";
import { studioActivityFits, type StudioLanguage } from "../../studioCatalog";
import type { ChapterId, PlaceId } from "../../games/makers/windupRace/windupRaceRules";
import { missionsFlagOn } from "../missionsFlag";

export const LANTERN_MISSION_ID = "lantern-relay";
/** The one existing activity this mission plays (its age/language fit gates the entry). */
export const LANTERN_ACTIVITY = "windup-race";

export type LanternStage = "invite" | "bench" | "drive" | "retry" | "arrival" | "leave";
/** The pack's graph, exactly: every stage but `leave` can reach `leave` in one step. */
export const LANTERN_NEXT: Readonly<Record<LanternStage, readonly LanternStage[]>> = {
  invite: ["bench", "leave"],
  bench: ["drive", "leave"],
  drive: ["retry", "arrival", "leave"],
  retry: ["drive", "leave"],
  arrival: ["bench", "leave"],
  leave: [],
};

export type LanternRouteId = "gentle" | "wind-explorer" | "route-designer";
export interface LanternRoute {
  id: LanternRouteId;
  chapter: ChapterId;
  /** The pack's pinned seed: the course is the same every time this route is chosen. */
  seed: number;
  /** The pack's candidate ages (years). */
  ages: readonly number[];
  review: "candidate" | "held-age-review";
}
export const LANTERN_ROUTES: readonly LanternRoute[] = [
  { id: "gentle", chapter: "theStraight", seed: 7, ages: [5, 6], review: "candidate" },
  { id: "wind-explorer", chapter: "gustAlley", seed: 42, ages: [7, 8], review: "candidate" },
  // Held for 9-10 pending the older-age review: never offered by lanternRoutesFor.
  { id: "route-designer", chapter: "longCourse", seed: 42, ages: [9, 10], review: "held-age-review" },
];
/** The windy route opens from this age (the pack's older candidate profile). */
export const LANTERN_WIND_FROM_YEARS = 7;

export function lanternRoute(id: LanternRouteId): LanternRoute {
  return LANTERN_ROUTES.find((r) => r.id === id) ?? LANTERN_ROUTES[0];
}

/** The routes this child may pick, gentlest first. Always the straight; Gust alley only for a
 *  known age of seven or more; a held route never. An unknown age gets the gentle route. */
export function lanternRoutesFor(child: AgedChild | null | undefined, now?: Date): LanternRoute[] {
  const known = knownAgeMonthsOf(child, now) !== null;
  const years = known ? ageYearsOf(child, now) : null;
  return LANTERN_ROUTES.filter((r) => r.review === "candidate" && (r.id === "gentle" || (years !== null && years >= LANTERN_WIND_FROM_YEARS)));
}

/** The Toybox shows the lantern only with the missions switch on and only to a child the
 *  catalogue already offers the Wind-up Racer (age, language): no gate is widened. */
export function lanternEntryOffered(child: AgedChild | null | undefined, lang: StudioLanguage, now?: Date): boolean {
  return missionsFlagOn() && studioActivityFits(LANTERN_ACTIVITY, child, lang, now);
}

/** Where the lantern stands in the Toybox plate (% like a room spot: x centre, y foot line, h
 *  height): on the long shelf, clear of the jack-in-the-box (29) and the crank (52). */
export const LANTERN_SPOT = { x: 72, y: 18.6, h: 13 } as const;

export interface LanternState {
  stage: LanternStage;
  route: LanternRouteId;
  /** Where Rover rested on the way this time (session only, never stored): the read-back. */
  stops: PlaceId[];
  /** Each drive is a fresh racer round. */
  round: number;
  /** A pinned pack seed the child chose after an arrival (lanternImprove.ts); none: the route's own. */
  seed?: number;
}
export type LanternAction =
  | { type: "go" }          // invite -> bench
  | { type: "route"; route: LanternRouteId }
  | { type: "drive" }       // bench -> drive, retry -> drive
  | { type: "stop"; place: PlaceId } // drive -> retry (Rover came to rest short of the flower)
  | { type: "goal" }        // drive/retry -> arrival (the chapter's own flower)
  | { type: "again" }       // arrival -> bench
  | { type: "leave" };      // any -> leave

export function lanternStart(routes: readonly LanternRoute[]): LanternState {
  return { stage: "invite", route: routes[0]?.id ?? "gentle", stops: [], round: 0 };
}

const can = (from: LanternStage, to: LanternStage) => LANTERN_NEXT[from].includes(to);

/** One step of the mission. An action the graph does not allow from here changes nothing. */
export function lanternReduce(state: LanternState, action: LanternAction, routes: readonly LanternRoute[]): LanternState {
  const s = state.stage;
  switch (action.type) {
    case "leave": return can(s, "leave") ? { ...state, stage: "leave" } : state;
    case "go": return s === "invite" ? { ...state, stage: "bench" } : state;
    // A road picked on the bench drives on its own pinned seed (an improve seed is let go).
    case "route": return s === "bench" && routes.some((r) => r.id === action.route) ? { stage: state.stage, route: action.route, stops: state.stops, round: state.round } : state;
    case "drive":
      if (s === "bench") return { ...state, stage: "drive", stops: [], round: state.round + 1 };
      if (s === "retry") return { ...state, stage: "drive" }; // the same round: Rover goes on from where it rests
      return state;
    // The racer stays mounted on the retry strip, so a child who simply winds again is driving
    // again: a stop or the flower from `retry` is retry -> drive -> (retry | arrival), two legal steps.
    case "stop": return s === "drive" || s === "retry" ? { ...state, stage: "retry", stops: [...state.stops, action.place] } : state;
    case "goal": return s === "drive" || s === "retry" ? { ...state, stage: "arrival" } : state;
    case "again": return s === "arrival" ? { ...state, stage: "bench" } : state;
  }
}
