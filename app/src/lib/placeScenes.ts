/**
 * Place scenes: one gouache painting per place (Painted home, 28 Dec 2026). Now is painted four
 * times, one for each part of the day, and follows the clock.
 *
 * Decorative only: a scene never reads a record, a count or an answer, and never stands for a
 * child's state. The people in it are invented; none is the family's own.
 * Provenance and prompts: docs/design/painted-home-v1.json.
 */
import { dayPart, type DayPart } from "../components/companion/rightNowModel";
import { homeIdForTab } from "./navigation";
import type { ActiveTab } from "./routes";

export const PLACE_SCENE_IDS = [
  "now-morning", "now-midday", "now-afternoon", "now-evening",
  "week", "together", "child", "family", "foryou", "care",
] as const;
export type PlaceSceneId = (typeof PLACE_SCENE_IDS)[number];

export interface PlaceSceneArt {
  /** 16:9, from 768 px. */
  wide: string;
  /** 3:4, below 768 px. */
  phone: string;
}

const BASE = "/visuals/parent/painted";

export function placeSceneArt(id: PlaceSceneId): PlaceSceneArt {
  return { wide: `${BASE}/scene-${id}-wide.webp`, phone: `${BASE}/scene-${id}-phone.webp` };
}

/** Now's scene follows the clock, by the same four parts of the day the rest of Now uses. */
export function sceneForHour(hour: number): PlaceSceneId {
  const part: DayPart = dayPart(hour);
  return `now-${part}`;
}

/** The room a route stands in: the shell paints its wall with this (design/painted.css data-ground). */
export function groundFor(tab: ActiveTab, hour: number): PlaceSceneId {
  if (tab === "weekly" || tab === "day-windows") return "week";
  const home = homeIdForTab(tab);
  if (home === "now" || home === "talk") return sceneForHour(hour);
  return home === "learn" ? "foryou" : home;
}
