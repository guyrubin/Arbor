/** KS-05 Story Stage (KIDS-07, backlog A2-05): the first room mechanic of Kids Studio 3.0.
 *  Put props on a stage, then act it out, then make a puppet. A FINITE set of authored scene
 *  states (board: "no open-ended AI author, no child chat, no invented character voices"):
 *  empty (the painted spots pulse once) → prop picked (teal ring) → placed → acting (the curtain
 *  opens, the props wobble) → undo. Nothing is counted or judged; every prop line is authored here,
 *  EN and HE. Pure, so tests can walk every state. No microphone (D7). */

/** The six cells of the shipped story-props-v2 sheet (3 columns x 2 rows), named for what they show. */
export const STAGE_PROPS = ["blocks", "tower", "map", "basket", "plant", "bench"] as const;
export type StagePropId = (typeof STAGE_PROPS)[number];
/** Background position of each prop's cell on the 300% x 200% sheet. */
export const STAGE_PROP_CELL: Record<StagePropId, [number, number]> = {
  blocks: [0, 0], tower: [50, 0], map: [100, 0], basket: [0, 100], plant: [50, 100], bench: [100, 100],
};

/** The three painted rings on the v30 stage boards, in % of the plate (x centre, y foot line).
 *  Measured on story-stage-v30 (1600 x 905): rings at x 287/513/800 of 800, y 64.5 %. */
export const STAGE_SPOTS = [
  { key: "left", x: 35.9, y: 64.5 },
  { key: "middle", x: 50, y: 64.5 },
  { key: "right", x: 64.1, y: 64.5 },
] as const;
export type StageSpotKey = (typeof STAGE_SPOTS)[number]["key"];

export type StagePhase = "empty" | "picked" | "placed" | "acting";

export interface StageState {
  /** One prop (or none) on each painted spot, in STAGE_SPOTS order. */
  placed: readonly (StagePropId | null)[];
  /** The prop lifted from the tray, waiting for a spot. */
  picked: StagePropId | null;
  /** Each placement, newest last, with what the spot held before (Undo walks it back). */
  history: readonly { spot: number; prev: StagePropId | null }[];
  acting: boolean;
  /** The last thing that happened, so the guide's line follows it. */
  last: "start" | "pick" | "place" | "undo" | "act" | "full";
}

export const STAGE_START: StageState = { placed: [null, null, null], picked: null, history: [], acting: false, last: "start" };

export type StageAction =
  | { type: "pick"; prop: StagePropId }
  | { type: "place"; spot: number }
  | { type: "undo" }
  | { type: "act" };

export const isOnStage = (s: StageState, prop: StagePropId): boolean => s.placed.includes(prop);
export const stageHasProps = (s: StageState): boolean => s.placed.some((p) => p !== null);
export const stageFull = (s: StageState): boolean => s.placed.every((p) => p !== null);

export function stagePhase(s: StageState): StagePhase {
  if (s.acting) return "acting";
  if (s.picked) return "picked";
  return stageHasProps(s) ? "placed" : "empty";
}

/** The stage's one reducer. Every move is reversible and none of them is wrong: tapping the
 *  picked prop again puts it back, placing on a filled spot swaps (the old prop returns to the
 *  tray), and a tap with nothing picked does nothing. Any change ends the show. */
export function stageReduce(s: StageState, a: StageAction): StageState {
  switch (a.type) {
    case "pick": {
      if (isOnStage(s, a.prop)) return s;
      return { ...s, picked: s.picked === a.prop ? null : a.prop, acting: false, last: "pick" };
    }
    case "place": {
      if (!s.picked || a.spot < 0 || a.spot >= s.placed.length) return s;
      const placed = s.placed.slice();
      const prev = placed[a.spot];
      placed[a.spot] = s.picked;
      const next: StageState = { placed, picked: null, history: [...s.history, { spot: a.spot, prev }], acting: false, last: "place" };
      return stageFull(next) ? { ...next, last: "full" } : next;
    }
    case "undo": {
      if (s.picked) return { ...s, picked: null, acting: false, last: "undo" };
      const step = s.history[s.history.length - 1];
      if (!step) return s.acting ? { ...s, acting: false, last: "undo" } : s;
      const placed = s.placed.slice();
      placed[step.spot] = step.prev;
      return { placed, picked: null, history: s.history.slice(0, -1), acting: false, last: "undo" };
    }
    case "act":
      return stageHasProps(s) ? { ...s, picked: null, acting: true, last: "act" } : s;
  }
}

export const canUndo = (s: StageState): boolean => !!s.picked || s.history.length > 0 || s.acting;

type Lang = "en" | "he";

export interface StoryStageCopy {
  /** The view's name (the bar title and the theatre's pill in the Story room). */
  title: string;
  /** What the guide says when the theatre is first touched in the room. */
  door: string;
  tray: string;
  undo: string;
  act: string;
  puppet: string;
  /** The guide's line for each moment. */
  say: { start: string; pick: string; place: string; full: string; undo: string; curtain: string };
  propNames: Record<StagePropId, string>;
  /** Each prop's authored part in the show (one line each). */
  propActs: Record<StagePropId, string>;
  spotNames: Record<StageSpotKey, string>;
  /** "<spot>: <prop>" for a filled spot's accessible name. */
  spotWith: (spot: string, prop: string) => string;
}

const EN: StoryStageCopy = {
  title: "Put on a show",
  door: "Put props on the stage, then act it out!",
  tray: "Props",
  undo: "Undo",
  act: "Act it out!",
  puppet: "Make a puppet",
  say: {
    start: "Pick a prop from the tray.",
    pick: "Now tap a circle on the stage.",
    place: "Lovely! Add another, or act it out!",
    full: "The stage is ready. Act it out!",
    undo: "Back to the tray it goes.",
    curtain: "The curtain opens!",
  },
  propNames: { blocks: "Soft blocks", tower: "Block tower", map: "Map", basket: "Picnic basket", plant: "Little plant", bench: "Bench" },
  propActs: {
    blocks: "Three soft blocks hop along. Hop, hop, hop!",
    tower: "The tower wobbles… and stands up tall!",
    map: "A map! Where will the path take us?",
    basket: "A picnic! Who would like a snack?",
    plant: "A little seed grows, and grows, and grows!",
    bench: "A rest on the bench. Ahh, that’s cozy.",
  },
  spotNames: { left: "Left of the stage", middle: "Middle of the stage", right: "Right of the stage" },
  spotWith: (spot, prop) => `${spot}: ${prop}`,
};

const HE: StoryStageCopy = {
  title: "מעלים הצגה",
  door: "שמים חפצים על הבמה, ואז מציגים!",
  tray: "חפצים לבמה",
  undo: "ביטול",
  act: "מציגים!",
  puppet: "מכינים בובה",
  say: {
    start: "בוחרים חפץ מהמגש.",
    pick: "עכשיו נוגעים בעיגול על הבמה.",
    place: "יופי! עוד חפץ, או שמציגים!",
    full: "הבמה מוכנה. מציגים!",
    undo: "חוזר למגש.",
    curtain: "המסך נפתח!",
  },
  propNames: { blocks: "קוביות רכות", tower: "מגדל קוביות", map: "מפה", basket: "סל פיקניק", plant: "צמח קטן", bench: "ספסל" },
  propActs: {
    blocks: "שלוש קוביות רכות קופצות. הופ, הופ, הופ!",
    tower: "המגדל מתנדנד… ונשאר עומד!",
    map: "מפה! לאן השביל יוביל אותנו?",
    basket: "פיקניק! מי רוצה משהו לנשנש?",
    plant: "זרע קטן גדל, וגדל, וגדל!",
    bench: "נחים רגע על הספסל. איזה נעים.",
  },
  spotNames: { left: "הצד השמאלי של הבמה", middle: "אמצע הבמה", right: "הצד הימני של הבמה" },
  spotWith: (spot, prop) => `${spot}: ${prop}`,
};

export function storyStageCopy(lang: Lang): StoryStageCopy {
  return lang === "he" ? HE : EN;
}

/** What the guide says now: one line for a move, or the show itself (the curtain line, then each
 *  placed prop's authored part, left to right on the stage) while acting. */
export function stageLines(s: StageState, lang: Lang): string[] {
  const c = storyStageCopy(lang);
  if (s.acting) return [c.say.curtain, ...s.placed.flatMap((p) => (p ? [c.propActs[p]] : []))];
  switch (s.last) {
    case "pick": return [s.picked ? c.say.pick : c.say.undo];
    case "place": return [c.say.place];
    case "full": return [c.say.full];
    case "undo": return [stageHasProps(s) ? c.say.place : c.say.undo];
    default: return [c.say.start];
  }
}
