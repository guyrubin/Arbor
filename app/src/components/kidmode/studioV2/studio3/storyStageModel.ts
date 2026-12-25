/** KS-05 Story Stage (KIDS-07, backlog A2-05): the first room mechanic of Kids Studio 3.0.
 *  Put props on a stage, then act it out, then make a puppet. A FINITE set of authored scene
 *  states (board: "no open-ended AI author, no child chat, no invented character voices"):
 *  empty (the painted spots pulse once) → prop picked (teal ring) → placed → acting (the curtain
 *  opens, the props wobble) → undo. Nothing is counted or judged; every prop line is authored here,
 *  EN and HE. Pure, so tests can walk every state. No microphone (D7). */

import { FOREST_STORIES, type KindAction } from "../games/adventures/forestStories";

/** The six cells of the shipped story-props-v2 sheet (3 columns x 2 rows), named for what they show. */
export const STAGE_PROPS = ["blocks", "tower", "map", "basket", "plant", "bench"] as const;
export type StagePropId = (typeof STAGE_PROPS)[number];
/** Background position of each prop's cell on the 300% x 200% sheet. */
export const STAGE_PROP_CELL: Record<StagePropId, [number, number]> = {
  blocks: [0, 0], tower: [50, 0], map: [100, 0], basket: [0, 100], plant: [50, 100], bench: [100, 100],
};

/* ── KS-05 joins (A2-09): a moment from a book, and a scene from Story Theater ──────────────
 * The Paper Boat moment carries the folded-paper prop into the tray and onto the stage. */
export const STAGE_MOMENTS = ["boat"] as const;
export type StageMomentProp = (typeof STAGE_MOMENTS)[number];
/** Anything that can stand on the stage: a kit prop, or a book moment's piece. */
export type StagePieceId = StagePropId | StageMomentProp;
export const STAGE_RIDERS = ["bebe", "gobgob"] as const;
export type StageRider = (typeof STAGE_RIDERS)[number];
const isRider = (value: unknown): value is StageRider => STAGE_RIDERS.some((id) => id === value);
export const isKitProp = (p: StagePieceId | null | undefined): p is StagePropId => !!p && (STAGE_PROPS as readonly string[]).includes(p);

/** Story Theater (feelings-forest): each of its scenes stands on the stage as the kit prop its own
 *  picture is cut from (FeelingsForest's StoryProp uses the same story-props-v2 cells), so the
 *  theatre's scene choices become authored stage states with no new art. A scene carries only
 *  which story and which kind way the child chose, to replay it; nothing is counted or judged
 *  (ruling G10: no metrics on choices), and every way is a valid one. */
export const STAGE_SCENE_PROP = {
  tower: "blocks", turn: "tower", "new-path": "map", picnic: "basket", seed: "plant", bench: "bench",
} as const satisfies Record<string, StagePropId>;
export type StageSceneStory = keyof typeof STAGE_SCENE_PROP;
export interface StageScene { story: StageSceneStory; action: KindAction }
const KIND_ACTIONS: readonly KindAction[] = ["together", "space", "help"];
export function isStageScene(v: unknown): v is StageScene {
  if (!v || typeof v !== "object") return false;
  const { story, action } = v as { story?: unknown; action?: unknown };
  return typeof story === "string" && Object.prototype.hasOwnProperty.call(STAGE_SCENE_PROP, story)
    && FOREST_STORIES.some((s) => s.id === story) && KIND_ACTIONS.includes(action as KindAction);
}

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
  placed: readonly (StagePieceId | null)[];
  /** The prop lifted from the tray, waiting for a spot. */
  picked: StagePieceId | null;
  /** Each placement, newest last, with what the spot held before (Undo walks it back). */
  history: readonly { spot: number; prev: StagePieceId | null }[];
  acting: boolean;
  /** The last thing that happened, so the guide's line follows it ("back": the stage the child
   *  left, as they left it, after a puppet, a story or the books; "moment": a book's "Play this
   *  moment" just put its piece on the stage; "scene": a Story Theater scene just came back;
   *  "book": a library book's "Play this moment" brought the child here, and the guide names it). */
  last: "start" | "pick" | "place" | "undo" | "act" | "full" | "back" | "moment" | "scene" | "book" | "ride";
  /** KS-05 joins: the book moment on this stage (its piece joins the tray). */
  moment?: StageMomentProp | null;
  /** A removable paper cut-out on the boat. It stays with the boat in this tab, even in the tray. */
  rider?: StageRider | null;
  /** KS-05 joins: the Story Theater scene on this stage (its prop plays the scene when acting). */
  scene?: StageScene | null;
}

export const STAGE_START: StageState = { placed: [null, null, null], picked: null, history: [], acting: false, last: "start" };

export type StageAction =
  | { type: "pick"; prop: StagePieceId }
  | { type: "place"; spot: number }
  | { type: "undo" }
  | { type: "ride"; rider: StageRider }
  | { type: "act" };

export const isOnStage = (s: StageState, prop: StagePieceId): boolean => s.placed.includes(prop);
/** The tray: the six kit props, then the book moment's piece while a moment is on this stage. */
export const stageTray = (s: StageState): StagePieceId[] => [...STAGE_PROPS, ...(s.moment ? [s.moment] : [])];
const inTray = (s: StageState, p: StagePieceId): boolean => isKitProp(p) || s.moment === p;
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
      if (isOnStage(s, a.prop) || !inTray(s, a.prop)) return s;
      return { ...s, picked: s.picked === a.prop ? null : a.prop, acting: false, last: "pick" };
    }
    case "place": {
      if (!s.picked || a.spot < 0 || a.spot >= s.placed.length) return s;
      const placed = s.placed.slice();
      const prev = placed[a.spot];
      placed[a.spot] = s.picked;
      const next: StageState = { ...s, placed, picked: null, history: [...s.history, { spot: a.spot, prev }], acting: false, last: "place" };
      return stageFull(next) ? { ...next, last: "full" } : next;
    }
    case "undo": {
      if (s.picked) return { ...s, picked: null, acting: false, last: "undo" };
      const step = s.history[s.history.length - 1];
      if (!step) return s.acting ? { ...s, acting: false, last: "undo" } : s;
      const placed = s.placed.slice();
      placed[step.spot] = step.prev;
      return { ...s, placed, picked: null, history: s.history.slice(0, -1), acting: false, last: "undo" };
    }
    case "ride":
      if (s.moment !== "boat" || !isOnStage(s, "boat") || !isRider(a.rider)) return s;
      return { ...s, rider: s.rider === a.rider ? null : a.rider, picked: null, acting: false, last: "ride" };
    case "act":
      return stageHasProps(s) ? { ...s, picked: null, acting: true, last: "act" } : s;
  }
}

export const canUndo = (s: StageState): boolean => !!s.picked || s.history.length > 0 || s.acting;

/** A piece arriving from outside the stage stands on the middle ring if it is free, else the first
 *  free ring, else the middle (what stood there goes back to the tray). One placement, so Undo
 *  takes it back to the tray like any other. A piece already on the stage stays where it is. */
function standOnStage(s: StageState, piece: StagePieceId): StageState {
  if (isOnStage(s, piece)) return { ...s, picked: null, acting: false };
  const middle = Math.floor(s.placed.length / 2);
  const free = s.placed[middle] === null ? middle : s.placed.findIndex((p) => p === null);
  const spot = free >= 0 ? free : middle;
  const placed = s.placed.slice();
  const prev = placed[spot];
  placed[spot] = piece;
  return { ...s, placed, picked: null, acting: false, history: [...s.history, { spot, prev }] };
}

/** "Play this moment": the book's piece comes onto the stage and joins the tray. Pure. */
export function stageWithMoment(s: StageState, moment: StageMomentProp): StageState {
  return { ...standOnStage({ ...s, moment }, moment), last: "moment" };
}

/** "Play this moment" from a library book (A2-09 follow-up): no piece of the book is cut for the
 *  stage, so the book arrives as its own name in the guide's line (stageLines `bookTitle`); the
 *  stage is otherwise as the child left it. Pure. */
export function stageWithBook(s: StageState): StageState {
  return { ...s, picked: null, acting: false, last: "book" };
}

/** Back from Story Theater: the scene the child last played stands on the stage as its prop, and
 *  acting plays that scene (the story, then the kind way the child chose). Pure. */
export function stageWithScene(s: StageState, scene: StageScene): StageState {
  return { ...standOnStage({ ...s, scene }, STAGE_SCENE_PROP[scene.story]), last: "scene" };
}

type Lang = "en" | "he";

export interface StoryStageCopy {
  /** The place's one name: the stage stands in the Story room and is that room ("Story Stage",
   *  Guy's decision), so the bar title over the stage and every Back pill that returns to it say
   *  the room's own name (studio3Copy rooms.story.title), never a second name for the same place. */
  title: string;
  /** The theatre's pill in the Story room: an action (a verb, like "Play …"), not a place name. */
  invite: string;
  /** What the guide says when the theatre is first touched in the room. */
  door: string;
  tray: string;
  undo: string;
  act: string;
  next: string;
  replay: string;
  toRoom: string;
  who: string;
  riders: Record<StageRider, string>;
  aboard: Record<StageRider, string>;
  puppet: string;
  /** KS-05 joins: watch Story Theater from the stage, and go back to the book (My books). */
  watch: string;
  books: string;
  /** KS-05 joins (A2-09): back to the one book the child pressed "Play this moment" in. */
  book: string;
  /** The book's door onto the stage, and the stage's door to the Paper Boat maker (board words). */
  playMoment: string;
  makeBoat: string;
  /** The props the child placed, standing on Clay Theatre's set (its group name). */
  onSet: string;
  /** A library book's "Play this moment": the guide names the book the child just read (its own
   *  title, in the stage's language), so the stage visibly holds that book's moment. */
  bookOn: (title: string) => string;
  /** The guide's line for each moment. */
  /** `again`: the neutral cue after an Undo that leaves props on the stage (never the "place"
   *  praise: Undo is a step back, not something to cheer). */
  say: { start: string; pick: string; place: string; full: string; undo: string; again: string; curtain: string; back: string; moment: string; scene: string };
  propNames: Record<StagePieceId, string>;
  /** Each prop's authored part in the show (one line each). */
  propActs: Record<StagePieceId, string>;
  spotNames: Record<StageSpotKey, string>;
  /** "<spot>: <prop>" for a filled spot's accessible name. */
  spotWith: (spot: string, prop: string) => string;
}

const EN: StoryStageCopy = {
  title: "Story Stage",
  invite: "Put on a show",
  door: "Put props on the stage, then act it out!",
  tray: "Props",
  undo: "Undo",
  act: "Act it out!",
  next: "Next",
  replay: "Show again",
  toRoom: "Story room",
  who: "Who will sail along?",
  riders: { bebe: "Bebe", gobgob: "GobGob" },
  aboard: { bebe: "Bebe climbs aboard. What’s beyond the hills?", gobgob: "GobGob climbs aboard. What’s that splash?" },
  puppet: "Make a puppet",
  watch: "Watch a story",
  books: "Back to the books",
  book: "Back to the book",
  playMoment: "Play this moment",
  makeBoat: "Make a boat",
  onSet: "Your props from the stage",
  bookOn: (title) => `The story “${title}” comes onto the stage! Pick props, then act it out.`,
  say: {
    start: "Pick a prop from the tray.",
    pick: "Now tap a circle on the stage.",
    place: "Lovely! Add another, or act it out!",
    full: "The stage is ready. Act it out!",
    undo: "Back to the tray it goes.",
    again: "Pick a prop, or act it out.",
    curtain: "The curtain opens!",
    back: "Your stage is just as you left it.",
    moment: "The paper boat sails onto the stage! Add props, then act it out.",
    scene: "Sprout’s story is on the stage. Act it out!",
  },
  propNames: { blocks: "Soft blocks", tower: "Block tower", map: "Map", basket: "Picnic basket", plant: "Little plant", bench: "Bench", boat: "Paper boat" },
  propActs: {
    blocks: "Three soft blocks hop along. Hop, hop, hop!",
    tower: "The tower wobbles… and stands up tall!",
    map: "A map! Where will the path take us?",
    basket: "A picnic! Who would like a snack?",
    plant: "A little seed grows, and grows, and grows!",
    bench: "A rest on the bench. Ahh, that’s cozy.",
    // The board's book line (KS-Prototype bookLine), without "lost" (EN and HE alike): the kid copy firewall bars loss framing.
    boat: "The little boat sailed past the hills, looking for the parcel.",
  },
  spotNames: { left: "Left of the stage", middle: "Middle of the stage", right: "Right of the stage" },
  spotWith: (spot, prop) => `${spot}: ${prop}`,
};

const HE: StoryStageCopy = {
  title: "במת הסיפור",
  invite: "מעלים הצגה",
  door: "שמים חפצים על הבמה, ואז מציגים!",
  tray: "חפצים לבמה",
  undo: "ביטול",
  act: "מציגים!",
  next: "המשך",
  replay: "שוב",
  toRoom: "חדר הסיפורים",
  who: "מי יצטרף להפלגה?",
  riders: { bebe: "בבה", gobgob: "גובגוב" },
  aboard: { bebe: "בבה עולה לסירה. מה יש מעבר לגבעות?", gobgob: "גובגוב עולה לסירה. מה השפריץ במים?" },
  puppet: "מכינים בובה",
  watch: "צופים בסיפור",
  books: "חוזרים לספרים",
  book: "חוזרים לספר",
  playMoment: "לשחק את הרגע",
  makeBoat: "להכין סירה",
  onSet: "החפצים שלנו מהבמה",
  bookOn: (title) => `הסיפור "${title}" עולה על הבמה! בוחרים חפצים, ואז מציגים.`,
  say: {
    start: "בוחרים חפץ מהמגש.",
    pick: "עכשיו נוגעים בעיגול על הבמה.",
    place: "יופי! עוד חפץ, או שמציגים!",
    full: "הבמה מוכנה. מציגים!",
    undo: "חוזר למגש.",
    again: "בוחרים חפץ, או מציגים.",
    curtain: "המסך נפתח!",
    back: "הבמה מחכה בדיוק כמו שהשארנו אותה.",
    moment: "סירת הנייר מפליגה אל הבמה! מוסיפים חפצים, ואז מציגים.",
    scene: "הסיפור של נבט על הבמה. מציגים!",
  },
  propNames: { blocks: "קוביות רכות", tower: "מגדל קוביות", map: "מפה", basket: "סל פיקניק", plant: "צמח קטן", bench: "ספסל", boat: "סירת נייר" },
  propActs: {
    blocks: "שלוש קוביות רכות קופצות. הופ, הופ, הופ!",
    tower: "המגדל מתנדנד… ונשאר עומד!",
    map: "מפה! לאן השביל יוביל אותנו?",
    basket: "פיקניק! מי רוצה משהו לנשנש?",
    plant: "זרע קטן גדל, וגדל, וגדל!",
    bench: "נחים רגע על הספסל. איזה נעים.",
    boat: "הסירה הקטנה הפליגה ליד הגבעות וחיפשה את החבילה.",
  },
  spotNames: { left: "הצד השמאלי של הבמה", middle: "אמצע הבמה", right: "הצד הימני של הבמה" },
  spotWith: (spot, prop) => `${spot}: ${prop}`,
};

export function storyStageCopy(lang: Lang): StoryStageCopy {
  return lang === "he" ? HE : EN;
}

/** The placed props in the child's reading order: left to right in English, right to left in
 *  Hebrew. The picture never mirrors (STAGE_SPOTS stay where they are painted), so only the
 *  narration's order follows the language: a Hebrew reader hears the right-hand prop first. */
export function stageReadingOrder(s: StageState, lang: Lang): StagePieceId[] {
  const ltr = stagePlacedProps(s);
  return lang === "he" ? ltr.reverse() : ltr;
}

/** The order the painted spots are FOCUSED and read by a screen reader: the child's reading order
 *  (EN left to right, HE right to left). Each spot keeps its painted place (absolutely positioned
 *  inside the never-mirrored plate), so only the DOM order follows the language: Tab, swipe and
 *  the narration (stageReadingOrder) all go the same way across the stage. */
export function stageSpotOrder(lang: Lang): number[] {
  const ltr = STAGE_SPOTS.map((_, i) => i);
  return lang === "he" ? ltr.reverse() : ltr;
}

/** What the guide says now: one line for a move, or the show itself (the curtain line, then each
 *  placed prop's authored part, in the child's reading order across the stage) while acting.
 *  `bookTitle`: the title of the book whose "Play this moment" opened the stage (its arrival line). */
export function stageLines(s: StageState, lang: Lang, bookTitle?: string | null): string[] {
  const c = storyStageCopy(lang);
  if (s.acting) return [c.say.curtain, ...stageBeats(s, lang).map((beat) => beat.text)];
  switch (s.last) {
    case "pick": return [s.picked ? c.say.pick : c.say.undo];
    case "place": return [c.say.place];
    case "full": return [c.say.full];
    case "back": return [stageHasProps(s) ? c.say.back : c.say.start];
    case "moment": return [s.moment && isOnStage(s, s.moment) ? c.say.moment : c.say.start];
    case "ride": return [s.rider ? c.aboard[s.rider] : c.who];
    case "scene": return [s.scene && isOnStage(s, STAGE_SCENE_PROP[s.scene.story]) ? c.say.scene : c.say.start];
    case "book": return [bookTitle?.trim() ? c.bookOn(bookTitle.trim()) : stageHasProps(s) ? c.say.back : c.say.start];
    case "undo": return [stageHasProps(s) ? c.say.again : c.say.undo];
    default: return [c.say.start];
  }
}

/** The scene a placed prop plays, when it is the Story Theater scene's own prop. */
const sceneOf = (s: StageState, p: StagePieceId): StageScene | null => s.scene && STAGE_SCENE_PROP[s.scene.story] === p ? s.scene : null;
/** A Story Theater scene as the show tells it: Sprout's story, then the kind way the child chose,
 *  both in the theatre's own authored words (forestStories, EN and HE). */
export function sceneLines(scene: StageScene, lang: Lang): string[] {
  const story = FOREST_STORIES.find((f) => f.id === scene.story);
  return story ? [story.story[lang], story.responses[scene.action][lang]] : [];
}

/** One spotlight per line. A theatre scene holds the light for both sides of the exchange. */
export function stageBeats(s: StageState, lang: Lang): { prop: StagePieceId; text: string }[] {
  const copy = storyStageCopy(lang);
  return stageReadingOrder(s, lang).flatMap((prop) => {
    const scene = sceneOf(s, prop);
    const lines = scene ? sceneLines(scene, lang)
      : prop === "boat" && s.rider ? [copy.propActs.boat, copy.aboard[s.rider]] : [copy.propActs[prop]];
    return lines.map((text) => ({ prop, text }));
  });
}

/** The pieces on the stage, left to right. */
export const stagePlacedProps = (s: StageState): StagePieceId[] => s.placed.filter((p): p is StagePieceId => p !== null);
/** The kit props on the stage, left to right (what "Make a puppet" carries to Clay Theatre's set:
 *  its set draws only the story-props-v2 sheet, so a book moment's piece stays on the stage). */
export const stageKitProps = (s: StageState): StagePropId[] => s.placed.filter(isKitProp);

/* ── the stage the child left (device-local, this tab only) ─────────────────────────────────
 * "Make a puppet", "Watch a story" and "Back to the books" leave the stage; coming back finds it
 * as it was. Like the garage's draft: sessionStorage, keyed by owner and child, never synced and never
 * a creation (nothing to export). It is still about one child, so the key carries the child id as
 * its own dot segment and erasing that child removes it (lib/childLocalState sweeps both storages;
 * childLocalState.test.ts pins this key and the garage's). Only the placed props and their Undo
 * history are kept, with the book moment on the stage and the Story Theater scene (which story and
 * which kind way, to replay it: never a count); a show or a lifted prop is not. The same key
 * carries a moment or a scene into the stage (A2-09 joins), so no new store is added. */
// Keep the child as a whole dot segment so the existing erasure sweep still works.
// Only synthetic sandbox fixtures use the original key. A signed-in owner must
// never adopt a legacy draft whose originating account cannot be established.
function draftKey(childId: string, ownerUid: string | null): string | null {
  if (!childId || !ownerUid) return null;
  if (ownerUid === "local-sandbox") return `arbor.kids.stageDraft.${childId}`;
  const owner = encodeURIComponent(ownerUid).replace(/\./g, "%2E");
  return `arbor.kids.stageDraftV2.owner-${owner}.${childId}`;
}
const isProp = (p: unknown): p is StagePropId => typeof p === "string" && (STAGE_PROPS as readonly string[]).includes(p);
const isMoment = (p: unknown): p is StageMomentProp => typeof p === "string" && (STAGE_MOMENTS as readonly string[]).includes(p);

/** A saved stage, checked (an old or broken value is ignored). Pure. */
export function decodeStageDraft(raw: string | null): StageState | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { placed?: unknown; history?: unknown; moment?: unknown; rider?: unknown; scene?: unknown; arrive?: unknown };
    const moment = isMoment(v.moment) ? v.moment : null;
    const rider = moment === "boat" && isRider(v.rider) ? v.rider : null;
    const scene = isStageScene(v.scene) ? { story: v.scene.story, action: v.scene.action } : null;
    // A moment's piece is only valid while its moment is on this stage.
    const piece = (p: unknown): p is StagePieceId => isProp(p) || (moment !== null && p === moment);
    if (!Array.isArray(v.placed) || v.placed.length !== STAGE_SPOTS.length || !v.placed.every((p) => p === null || piece(p))) return null;
    const placed = v.placed as (StagePieceId | null)[];
    if (new Set(placed.filter(Boolean)).size !== placed.filter(Boolean).length) return null;
    const history = Array.isArray(v.history) ? v.history.filter((h): h is { spot: number; prev: StagePieceId | null } =>
      !!h && typeof h === "object" && Number.isInteger((h as { spot: unknown }).spot) && (h as { spot: number }).spot >= 0 && (h as { spot: number }).spot < STAGE_SPOTS.length
      && ((h as { prev: unknown }).prev === null || piece((h as { prev: unknown }).prev))) : [];
    // An arrival (a book moment or a Story Theater scene) is greeted once, by its own line.
    const arrive = v.arrive === "moment" && moment ? "moment" : v.arrive === "scene" && scene ? "scene" : v.arrive === "book" ? "book" : null;
    return { placed, picked: null, history, acting: false, last: arrive ?? (placed.some(Boolean) ? "back" : "start"), moment, scene, ...(rider ? { rider } : {}) };
  } catch { return null; }
}
export function encodeStageDraft(s: StageState): string {
  const arrive = s.last === "moment" || s.last === "scene" || s.last === "book" ? s.last : undefined;
  return JSON.stringify({ placed: s.placed, history: s.history, ...(s.moment ? { moment: s.moment } : {}), ...(s.rider && s.moment === "boat" ? { rider: s.rider } : {}), ...(s.scene ? { scene: s.scene } : {}), ...(arrive ? { arrive } : {}) });
}
export function readStageDraft(childId: string, ownerUid: string | null = "local-sandbox"): StageState | null {
  try {
    const key = draftKey(childId, ownerUid);
    return key && typeof sessionStorage !== "undefined" ? decodeStageDraft(sessionStorage.getItem(key)) : null;
  } catch { return null; }
}
/** The stage as it is left: an arrival's greeting is said once, so coming back again finds the
 *  stage "as you left it" (the plain back line), not the arrival line a second time. */
export const settledStage = (s: StageState): StageState => (s.last === "moment" || s.last === "scene" || s.last === "book" ? { ...s, last: "back" } : s);
export function writeStageDraft(childId: string, s: StageState, ownerUid: string | null = "local-sandbox"): void {
  try {
    const key = draftKey(childId, ownerUid);
    if (key && typeof sessionStorage !== "undefined") sessionStorage.setItem(key, encodeStageDraft(s));
  } catch { /* storage unavailable: the stage lives for this view */ }
}
