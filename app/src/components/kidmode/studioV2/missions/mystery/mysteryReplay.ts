/** The Missing Sign, replay (ROS proposal 2026-12-06 kids play depth §5: "optional replay";
 *  "progress means the object or story changes"). A second trip is not the first one again:
 *
 *   · each new trip a child opens on this page gets the next trip number (0, 1, 2 …), kept in
 *     memory only (no storage, no network, no child record; a reload starts at 0 again);
 *   · the trip number picks, deterministically, the ORDER of the trail's existing clue props
 *     (crate, path, bush), so a six-year-old looks at a different pair, in a different order, and
 *     which path is suggested first. Trip 0 is exactly the first-proof layout;
 *   · six (the pack's `six-year-trail`): a simple picture prompt, a crop of the trail plate showing
 *     the next spot to look at, no reading needed;
 *   · seven–eight (`two-route-mystery`): one extra clue variable, WHERE the sign ended up (in
 *     pieces → the puzzle first; in the canal → the delivery first), told by the last clue, so the
 *     child can see why a path is suggested. Both paths and the authored ending stay as they are.
 *   · on "Play again" the path not taken yet (then the one not taken last) is suggested first.
 *  Nine–ten stays held (mysteryProfileFor never resolves it). Nothing here scores or counts a child. */
import { STUDIO3_ROOMS } from "../../studio3/studio3Rooms";
import type { StudioLanguage } from "../../studioCatalog";
import { MYSTERY_CLUES, type MysteryClue, type MysteryOffer, type MysteryRoute, type MysteryState } from "./mysteryMission";

/** The six orders of the three clue props; index 0 is the first-proof order. */
export const MYSTERY_CLUE_ORDERS: readonly (readonly MysteryClue[])[] = [
  ["crate", "path", "bush"], ["crate", "bush", "path"], ["path", "crate", "bush"],
  ["path", "bush", "crate"], ["bush", "crate", "path"], ["bush", "path", "crate"],
];
/** Steps through the orders so consecutive trips never share an order, nor (for six) a pair. */
const ORDER_STRIDE = 5;

/** Where the sign ended up (seven–eight): the extra clue variable. */
export type MysteryLanding = "pieces" | "water";
const LANDING_ROUTE: Readonly<Record<MysteryLanding, MysteryRoute>> = { pieces: "puzzle", water: "delivery" };

export interface MysteryVariant {
  trip: number;
  /** The clue props to look at, in order (as many as the profile asks for). */
  clues: readonly MysteryClue[];
  /** The routes, the one suggested first at the front (only routes on offer). */
  routes: readonly MysteryRoute[];
  /** Seven–eight only: where the sign ended up. */
  landing: MysteryLanding | null;
  /** Six only: the look stage shows a picture of the next spot. */
  picture: boolean;
}

const norm = (trip: number) => (Number.isFinite(trip) && trip > 0 ? Math.floor(trip) : 0);

/** The variant for a trip number and this child's offer. Pure and deterministic. */
export function mysteryVariant(trip: number, offer: MysteryOffer): MysteryVariant {
  const n = norm(trip);
  const order = MYSTERY_CLUE_ORDERS[(n * ORDER_STRIDE) % MYSTERY_CLUE_ORDERS.length];
  const clues = order.slice(0, offer.profile.clues);
  const two = offer.profile.path === "two-route";
  // Even trips keep the offer's order (puzzle first), odd trips suggest the other path first.
  const flip = n % 2 === 1 && offer.routes.length > 1;
  const routes = flip ? [...offer.routes].reverse() : [...offer.routes];
  const landing: MysteryLanding | null = two ? (routes[0] === "delivery" ? "water" : "pieces") : null;
  return { trip: n, clues, routes, landing, picture: offer.profile.path === "one-step" };
}

/** The routes in the order to suggest them now: those not taken this trip first (variant order),
 *  then the taken ones, the most recent last. With two routes, "Play again" suggests the other. */
export function mysteryRouteOrder(variant: MysteryVariant, trip: Pick<MysteryState, "taken"> | null): MysteryRoute[] {
  const taken = trip?.taken ?? [];
  const fresh = variant.routes.filter((r) => !taken.includes(r));
  const old = taken.filter((r) => variant.routes.includes(r));
  return [...fresh, ...old];
}

/** The offer as this trip shows it: same profile, same routes (never more), suggested order. The
 *  graph (mysteryNextFor, mysteryGo) reads this, so a one-step child's single path is the
 *  suggested one and nothing outside the offer can be reached. */
export function mysteryReplayOffer(offer: MysteryOffer, variant: MysteryVariant, trip: Pick<MysteryState, "taken"> | null): MysteryOffer {
  return { profile: offer.profile, routes: mysteryRouteOrder(variant, trip) };
}

/** A clue looked at: look stage only, this trip's clues only, once each (the variant's list,
 *  where mysteryLook keeps the first-proof list). */
export function mysteryLookIn(state: MysteryState, clue: MysteryClue, variant: MysteryVariant, at: number): MysteryState {
  if (state.stage !== "look" || state.clues.includes(clue) || !variant.clues.includes(clue)) return state;
  return { ...state, clues: [...state.clues, clue], at };
}

/** The next clue the picture prompt shows (six), or null when all are looked at. */
export function mysteryNextClue(state: Pick<MysteryState, "clues">, variant: MysteryVariant): MysteryClue | null {
  return variant.clues.find((c) => !state.clues.includes(c)) ?? null;
}

// ── Session-local trip numbers (memory only) ───────────────────────────────────────────────
const trips = new Map<string, number>();
/** A new trip opens: the next number for this child. */
export function mysteryNewTrip(childId: string): number {
  const next = trips.has(childId) ? (trips.get(childId) as number) + 1 : 0;
  trips.set(childId, next);
  return next;
}
/** This child's current trip number (0 before any). */
export function mysteryTripNumber(childId: string): number { return trips.get(childId) ?? 0; }
export function resetMysteryTripsForTests(): void { trips.clear(); }

// ── The picture prompt: a crop of the trail plate around a clue spot ─────────────────────────
/** Crop box (in % of the plate) around a clue spot, square on screen, kept inside the plate. */
export function mysteryClueCrop(clue: MysteryClue, plateAspect: number): { x0: number; y0: number; w: number; h: number } | null {
  const s = STUDIO3_ROOMS.trail.find((spot) => spot.key === clue);
  if (!s) return null;
  const w = 26, h = Math.min(100, w * plateAspect);
  const cx = s.x, cy = s.y - s.h / 2;
  const x0 = Math.min(100 - w, Math.max(0, cx - w / 2));
  const y0 = Math.min(100 - h, Math.max(0, cy - h / 2));
  return { x0, y0, w, h };
}

// ── Copy (EN / HE). Kid Hebrew stays gender-free (plural / infinitive). No score words. ──────
type Lang = "en" | "he";
export interface MysteryReplayCopy {
  /** Six: the picture prompt's words (and its picture's name). */
  findThis: string;
  pictureOf: Record<MysteryClue, string>;
  /** Seven–eight: the last clue tells where the sign ended up. */
  landing: Record<MysteryLanding, string>;
  /** Seven–eight, clues found: why a path is suggested first. */
  chooseFor: Record<MysteryLanding, string>;
  /** The choose line when the delivery path is suggested first and no landing was found. */
  chooseDeliveryFirst: string;
  /** Six, delivery as the one path. */
  chooseOne: string;
  /** "Play again": the other path is suggested. */
  again: string;
}

export const MYSTERY_REPLAY_COPY: Readonly<Record<Lang, MysteryReplayCopy>> = {
  en: {
    findThis: "Can you find this spot?",
    pictureOf: { crate: "The crate", path: "The stone path", bush: "The big bush" },
    landing: {
      pieces: "It broke into pieces!",
      water: "It landed in the canal!",
    },
    chooseFor: {
      pieces: "The pieces lead to the puzzle. Start there, or take the delivery path.",
      water: "The canal leads to the delivery path. Start there, or try the puzzle.",
    },
    chooseDeliveryFirst: "Try the delivery path first, or the puzzle.",
    chooseOne: "Let's try this path to bring the sign back.",
    again: "This time, let's try the other path!",
  },
  he: {
    findThis: "מוצאים את המקום הזה?",
    pictureOf: { crate: "הארגז", path: "שביל האבנים", bush: "השיח הגדול" },
    landing: {
      pieces: "הוא נשבר לחתיכות!",
      water: "הוא נחת בתעלה!",
    },
    chooseFor: {
      pieces: "החתיכות מובילות לחידה. מתחילים שם, או הולכים בשביל המשלוח.",
      water: "התעלה מובילה לשביל המשלוח. מתחילים שם, או מנסים את החידה.",
    },
    chooseDeliveryFirst: "ננסה קודם את שביל המשלוח, או את החידה.",
    chooseOne: "ננסה את השביל הזה כדי להחזיר את השלט.",
    again: "הפעם ננסה את השביל השני!",
  },
};

export function mysteryReplayCopy(lang: StudioLanguage): MysteryReplayCopy {
  return MYSTERY_REPLAY_COPY[lang === "he" ? "he" : "en"];
}

/** The landing's route (for tests and the choose line). */
export function mysteryLandingRoute(landing: MysteryLanding): MysteryRoute { return LANDING_ROUTE[landing]; }

/** The first-proof clue order, re-exported so tests can pin trip 0 to it. */
export const MYSTERY_FIRST_ORDER = MYSTERY_CLUES;
