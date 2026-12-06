import type { ActiveTab } from "./routes";
import { homeIdForTab, type HomeId } from "./navigation";
import { companionEn, companionHe } from "./i18nCompanion";
import type { PlaceGlyph } from "../components/ui/PlaceIcon";

/** H07 (Arbor 2.0, A-System §1) — the FIVE places, in the one order every screen
 *  draws them: Now · Family · My child · Together · For you. The ONE source of their
 *  glyphs (polish 2 Dec, A-System §1's line glyphs in the one icon family: Now
 *  `wb_twilight` the sunrise, Family `family_home`, My child `nest_eco_leaf` the ringed
 *  seed, Together `psychiatry` the sprout, For you `eco` the leaf): the desktop rail and the phone tabs both render `icon` from here, and
 *  components/ui/iconFamily.guard.test.ts fails if either hardcodes another glyph.
 *  For you keeps the home id `learn` (its routes and pills are unchanged).
 *
 *  SHELL-09 (AB-Foundations §6): the chrome draws `glyph`, the Arbor line set
 *  (components/ui/PlaceIcon: the 1.9-stroke sunrise, home with two people, growth rings,
 *  two leaves on one stem, one leaf). `icon` stays the Material Symbols fallback for
 *  content tiles that still draw a place in the content glyph family. */
export const COMPANION_PLACES = [
  { id: "now", glyph: "now", tab: "overview", icon: "wb_twilight", en: companionEn["companion.place.now"], he: companionHe["companion.place.now"], detailEn: companionEn["companion.place.now.detail"], detailHe: companionHe["companion.place.now.detail"] },
  { id: "family", glyph: "family", tab: "family-plan", icon: "family_home", en: companionEn["companion.place.family"], he: companionHe["companion.place.family"], detailEn: companionEn["companion.place.family.detail"], detailHe: companionHe["companion.place.family.detail"] },
  { id: "child", glyph: "child", tab: "development", icon: "nest_eco_leaf", en: companionEn["companion.place.child"], he: companionHe["companion.place.child"], detailEn: companionEn["companion.place.child.detail"], detailHe: companionHe["companion.place.child.detail"] },
  { id: "together", glyph: "together", tab: "practice", icon: "psychiatry", en: companionEn["companion.place.together"], he: companionHe["companion.place.together"], detailEn: companionEn["companion.place.together.detail"], detailHe: companionHe["companion.place.together.detail"] },
  { id: "learn", glyph: "foryou", tab: "masterclasses", icon: "eco", en: companionEn["companion.place.learn"], he: companionHe["companion.place.learn"], detailEn: companionEn["companion.place.learn.detail"], detailHe: companionHe["companion.place.learn.detail"] },
] as const satisfies ReadonlyArray<{ glyph: PlaceGlyph; [key: string]: unknown }>;
export type CompanionPlace = typeof COMPANION_PLACES[number];

/** H07 — the two doors that are not places. Talk (`forum`) is a panel over the
 *  page (H03: the Arbor Line opens it; old Talk links still do). Care (`spa`, the
 *  board's cupped seedling; polish 2 Dec) is its own entry below the divider, scoped to one child: the
 *  rail's Care row at lg, the avatar menu's Care row on the phone. */
export const COMPANION_DOORS = [
  { id: "talk", glyph: null, tab: "coach", icon: "forum", en: companionEn["companion.door.talk"], he: companionHe["companion.door.talk"] },
  { id: "care", glyph: "care", tab: "consult", icon: "spa", en: companionEn["companion.door.care"], he: companionHe["companion.door.care"] },
] as const;
export type CompanionDoor = typeof COMPANION_DOORS[number];
/** The Care entry (below the divider; the phone's avatar menu). `short` is its row name. */
export const CARE_DOOR: Extract<CompanionDoor, { id: "care" }> = COMPANION_DOORS[1];
export const CARE_SHORT = { en: companionEn["companion.care.short"], he: companionHe["companion.care.short"] } as const;
export type CompanionHome = { kind: "place"; place: CompanionPlace } | { kind: "door"; door: CompanionDoor };

/** Each home id as its place or door; a Record, so a seventh home id or a
 *  missing one fails the type check rather than resolving to nothing. */
const HOMES: Record<HomeId, CompanionHome> = {
  now: { kind: "place", place: COMPANION_PLACES[0] },
  family: { kind: "place", place: COMPANION_PLACES[1] },
  child: { kind: "place", place: COMPANION_PLACES[2] },
  together: { kind: "place", place: COMPANION_PLACES[3] },
  learn: { kind: "place", place: COMPANION_PLACES[4] },
  talk: { kind: "door", door: COMPANION_DOORS[0] },
  care: { kind: "door", door: COMPANION_DOORS[1] },
};

/** The ONE home resolver (table A): the place or door every route belongs to.
 *  Callers read this; none re-derives a home from hub ids. */
export function homeForTab(tab: ActiveTab): CompanionHome {
  return HOMES[homeIdForTab(tab)];
}

/** The place a door's routes return to: talking starts from Now; care is about the child. */
const DOOR_RETURN: Record<CompanionDoor["id"], CompanionPlace> = {
  talk: COMPANION_PLACES[0],
  care: COMPANION_PLACES[2],
};

/** The place a route sits in: its home when that is a place, otherwise the
 *  place its door returns to. The search subtitle and the active place in the
 *  dock read it; the Sidebar and Back read the home itself (homeForTab). */
export function placeForTab(tab: ActiveTab): CompanionPlace {
  const home = homeForTab(tab);
  return home.kind === "place" ? home.place : DOOR_RETURN[home.door.id];
}
export function isCompanionHome(tab: ActiveTab): boolean {
  return COMPANION_PLACES.some(place => place.tab === tab);
}

/** v3 IA-01 — where Back goes: the route's home, a place or a door (#/learn
 *  returns to For you; #/milestones to My child). A home's own
 *  route (the five places, and coach and consult) has no Back:
 *  null. Shell's Back reads only this. */
export function backTargetFor(tab: ActiveTab): CompanionPlace | CompanionDoor | null {
  const home = homeForTab(tab);
  const target = home.kind === "place" ? home.place : home.door;
  return target.tab === tab ? null : target;
}

/** v3 F-SHELL-2 (critic ruling 10): the home the desktop chrome lights and
 *  names. Talk is a panel over a page, never a place: on #/coach and #/scholar
 *  the page under the panel is Now, so the Sidebar lights Now and the header
 *  reads Now (one answer to "where am I"). Every other home passes through. */
export function chromeLitHome(home: CompanionHome): CompanionHome {
  return home.kind === "door" && home.door.id === "talk" ? HOMES.now : home;
}
