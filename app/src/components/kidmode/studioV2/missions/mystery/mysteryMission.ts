/** Valley Missions, third proof: "The Mystery of the Missing Sign" (missions pack `trail-mystery`,
 *  valley-missions.research.json; ROS proposal 2026-12-06 kids play depth §5).
 *
 *  A typed transcription of the pack's mission, never a runtime import of the JSON: the stage
 *  graph (invite → look → choose → puzzle | delivery → finish → leave), the two age profiles the
 *  pack lets through (six; seven–eight; the nine–ten "explorer" profile stays held), the EN/HE copy
 *  and the transition rule. The two routes launch EXISTING activities by their stable catalogue
 *  ids (`puzzle`, `river-rescue`); kidPrefetch picks the current Studio Next adapter (Oops Button,
 *  Rover Delivery). Nothing here scores, counts, times or records a child: the story moves on
 *  whatever happened inside the game, and every stage can leave. mysteryMission.test.ts keeps this
 *  file in step with the pack (ids, `next` lists, titles, stage copy). */
import { knownAgeMonthsOf, type AgedChild } from "../../../../../lib/age/forChild";
import { studioActivityFits, type StudioActivityId, type StudioLanguage } from "../../studioCatalog";

export const MYSTERY_MISSION_ID = "trail-mystery";
export const MYSTERY_ROOM = "trail" as const;

export type MysteryStageId = "invite" | "look" | "choose" | "puzzle" | "delivery" | "finish" | "leave";
export type MysteryRoute = "puzzle" | "delivery";

/** The pack's graph, verbatim: each stage and the stages it may go to. */
export const MYSTERY_STAGES: Readonly<Record<MysteryStageId, readonly MysteryStageId[]>> = {
  invite: ["look", "leave"],
  look: ["choose", "leave"],
  choose: ["puzzle", "delivery", "leave"],
  puzzle: ["delivery", "finish", "leave"],
  delivery: ["puzzle", "finish", "leave"],
  finish: ["choose", "leave"],
  leave: [],
};

/** Each route's stable activity id (the pack's `activityId`). */
export const MYSTERY_ROUTE_ACTIVITY: Readonly<Record<MysteryRoute, StudioActivityId>> = { puzzle: "puzzle", delivery: "river-rescue" };
export const MYSTERY_ROUTES: readonly MysteryRoute[] = ["puzzle", "delivery"];

/** The pack's profiles. `explorer-mystery` (ages 9–10) is held for age review and never resolves. */
export type MysteryProfileId = "six-year-trail" | "two-route-mystery";
export interface MysteryProfile {
  id: MysteryProfileId;
  /** Clue spots the look stage lights (the first ones of MYSTERY_CLUES). */
  clues: number;
  /** "one-step": one route, then the ending. "two-route": the child picks, and may try the other. */
  path: "one-step" | "two-route";
}
export const MYSTERY_PROFILES: Readonly<Record<MysteryProfileId, MysteryProfile>> = {
  "six-year-trail": { id: "six-year-trail", clues: 2, path: "one-step" },
  "two-route-mystery": { id: "two-route-mystery", clues: 3, path: "two-route" },
};

/** The trail spots (studio3Rooms STUDIO3_ROOMS.trail keys) the look stage lights, in order: the
 *  first two sit in the middle of the plate, in view on a phone's first look. */
export const MYSTERY_CLUES = ["crate", "path", "bush"] as const;
export type MysteryClue = (typeof MYSTERY_CLUES)[number];

/** The profile for this child, or null: no known age (never guessed), under six (the trail room
 *  is not a young room; the pack has no age-5 trail entry), or nine and over (held). */
export function mysteryProfileFor(child: AgedChild | null | undefined, now?: Date): MysteryProfile | null {
  const months = knownAgeMonthsOf(child, now);
  if (typeof months !== "number") return null;
  const years = Math.floor(months / 12);
  if (years === 6) return MYSTERY_PROFILES["six-year-trail"];
  if (years === 7 || years === 8) return MYSTERY_PROFILES["two-route-mystery"];
  return null;
}

/** The routes whose activity the catalogue offers this child (age, language): the existing gate,
 *  never bypassed. A route that does not fit is left out, never shown locked. */
export function mysteryRoutesFor(child: AgedChild | null | undefined, lang: StudioLanguage, now?: Date): MysteryRoute[] {
  return MYSTERY_ROUTES.filter((r) => studioActivityFits(MYSTERY_ROUTE_ACTIVITY[r], child, lang, now));
}

/** What the mission may offer this child: null when it is not offered at all. */
export interface MysteryOffer { profile: MysteryProfile; routes: MysteryRoute[] }
export function mysteryOffer(child: AgedChild | null | undefined, lang: StudioLanguage, now?: Date): MysteryOffer | null {
  const profile = mysteryProfileFor(child, now);
  if (!profile) return null;
  const routes = mysteryRoutesFor(child, lang, now);
  return routes.length ? { profile, routes } : null;
}

/** The routes the choose stage shows: both (two-route), or the one simple path (one-step). */
export function mysteryChoices(offer: MysteryOffer): MysteryRoute[] {
  return offer.profile.path === "one-step" ? offer.routes.slice(0, 1) : offer.routes;
}

/** Where a stage may go for this child: the pack's `next`, narrowed to the routes on offer and,
 *  for the one-step path, with no second route after the first. `leave` is always there. */
export function mysteryNextFor(stage: MysteryStageId, offer: MysteryOffer): MysteryStageId[] {
  const choices = mysteryChoices(offer);
  return MYSTERY_STAGES[stage].filter((to) => {
    if (to === "puzzle" || to === "delivery") {
      if (!offer.routes.includes(to)) return false;
      if (stage === "choose") return choices.includes(to);
      return offer.profile.path === "two-route";
    }
    return true;
  });
}

/** Session-local mission state. No score, no result, no timing of play: the stage, the clues
 *  looked at (the story's own objects), the routes already taken (so "try the other path" can be
 *  offered), and when the state was last touched (an old trip is forgotten). */
export interface MysteryState {
  childId: string;
  stage: Exclude<MysteryStageId, "leave">;
  clues: readonly MysteryClue[];
  taken: readonly MysteryRoute[];
  at: number;
}

export function mysteryStart(childId: string, at: number): MysteryState {
  return { childId, stage: "invite", clues: [], taken: [], at };
}

/** Move to `to` when the graph allows it for this child; otherwise the state is unchanged.
 *  `leave` ends the trip (null). */
export function mysteryGo(state: MysteryState, to: MysteryStageId, offer: MysteryOffer, at: number): MysteryState | null {
  if (!mysteryNextFor(state.stage, offer).includes(to)) return state;
  if (to === "leave") return null;
  const taken = (to === "puzzle" || to === "delivery") && !state.taken.includes(to) ? [...state.taken, to] : state.taken;
  return { ...state, stage: to, taken, at };
}

/** A clue looked at (only on the look stage, only this profile's clues, once each). */
export function mysteryLook(state: MysteryState, clue: MysteryClue, offer: MysteryOffer, at: number): MysteryState {
  if (state.stage !== "look" || state.clues.includes(clue) || !MYSTERY_CLUES.slice(0, offer.profile.clues).includes(clue)) return state;
  return { ...state, clues: [...state.clues, clue], at };
}

/** The look stage's Next shows once this profile's clues are all looked at (Skip is there before). */
export function mysteryCluesDone(state: MysteryState, offer: MysteryOffer): boolean {
  return state.clues.length >= offer.profile.clues;
}

/** A trip untouched this long is forgotten (a child who went home and came back later starts fresh). */
export const MYSTERY_FORGET_MS = 30 * 60 * 1000;

// ── Copy (EN / HE). Short, spoken, no score words; kid Hebrew stays gender-free. ─────────────

type Lang = "en" | "he";
export interface MysteryCopy {
  title: string;
  /** The trail's spot that opens the mission. */
  entry: string;
  speaker: string;
  close: string;
  notNow: string;
  invite: string;
  lookGo: string;
  look: string;
  clues: Record<MysteryClue, string>;
  cluesDone: string;
  next: string;
  skip: string;
  choose: string;
  chooseOne: string;
  routeLabel: Record<MysteryRoute, (title: string) => string>;
  back: Record<MysteryRoute, string>;
  hang: string;
  finish: string;
  signSays: string;
  /** The sign's words: the trail's own name (studio3Copy rooms.trail.title). */
  sign: string;
  hearSign: string;
  again: string;
  done: string;
}

export const MYSTERY_COPY: Readonly<Record<Lang, MysteryCopy>> = {
  en: {
    title: "The Mystery of the Missing Sign",
    entry: "A mystery!",
    speaker: "Pep",
    close: "Leave the mystery",
    notNow: "Not now",
    invite: "The trail sign is out of place. Shall we look for clues?",
    lookGo: "Look for clues",
    look: "Tap the shining spots to look for clues.",
    clues: {
      crate: "A loose rope on the crate. The sign was tied here!",
      path: "Leaves blown along the path. The wind came this way!",
      bush: "A bit of wood in the bush. The sign is near!",
    },
    cluesDone: "The wind blew the sign away! Let's bring it back.",
    next: "Follow the clues",
    skip: "Skip",
    choose: "Try the puzzle first, or follow the delivery path.",
    chooseOne: "Let's try this path to bring the sign back.",
    routeLabel: { puzzle: () => "Solve the flower puzzle", delivery: () => "Help Rover deliver" },
    back: {
      puzzle: "Back from the puzzle. Now let’s take the sign home.",
      delivery: "Back from Rover’s delivery. Now the sign can go home.",
    },
    hang: "Hang the sign back up",
    finish: "The sign is back. Which part would you like to play again?",
    signSays: "The sign says:",
    sign: "Mystery Trail",
    hearSign: "Read the sign",
    again: "Play again",
    done: "All done",
  },
  he: {
    title: "תעלומת השלט שנעלם",
    entry: "תעלומה!",
    speaker: "פפ",
    close: "יוצאים מהתעלומה",
    notNow: "לא עכשיו",
    invite: "השלט של השביל זז ממקומו. נחפש רמזים?",
    lookGo: "מחפשים רמזים",
    look: "נוגעים במקומות הנוצצים ומחפשים רמזים.",
    clues: {
      crate: "חבל רופף על הארגז. השלט היה קשור כאן!",
      path: "עלים עפו לאורך השביל. הרוח עברה כאן!",
      bush: "חתיכת עץ בתוך השיח. השלט קרוב!",
    },
    cluesDone: "הרוח העיפה את השלט! בואו נחזיר אותו.",
    next: "הולכים בעקבות הרמזים",
    skip: "מדלגים",
    choose: "ננסה קודם את החידה, או נלך בדרך המשלוח.",
    chooseOne: "ננסה את הדרך הזאת ונחזיר את השלט.",
    routeLabel: { puzzle: () => "פותרים את חידת הפרח", delivery: () => "עוזרים לרובר במשלוח" },
    back: {
      puzzle: "חזרנו מהחידה. עכשיו נחזיר את השלט הביתה.",
      delivery: "חזרנו מהמשלוח של רובר. עכשיו השלט יכול לחזור הביתה.",
    },
    hang: "מחזירים את השלט למקום",
    finish: "השלט חזר למקום. במה נרצה לשחק שוב?",
    signSays: "על השלט כתוב:",
    sign: "שביל התעלומה",
    hearSign: "קוראים את השלט",
    again: "משחקים שוב",
    done: "סיימנו",
  },
};

export function mysteryCopy(lang: StudioLanguage): MysteryCopy {
  return MYSTERY_COPY[lang === "he" ? "he" : "en"];
}
