/**
 * Place scenes: one wide Living Forms landscape per place, drawn in the parent art's satin leaf
 * ribbons. One coral sun runs through all of them. On Now it is the real time of day (it rises,
 * stands high, sets behind the hill and sleeps in the crescent); in every other place it is held
 * by that place's form.
 *
 * Decorative only: a scene never reads a record, a count or an answer, and never stands for a
 * child's state. No people. Backgrounds stay light at every hour (D6, no night mode).
 * Provenance and prompts: docs/design/place-scenes-v1.json.
 */
import { dayPart, type DayPart } from "../components/companion/rightNowModel";

export const PLACE_SCENE_IDS = [
  "now-morning", "now-midday", "now-afternoon", "now-evening",
  "week", "together", "child", "family", "foryou", "care",
] as const;
export type PlaceSceneId = (typeof PLACE_SCENE_IDS)[number];

export interface PlaceSceneArt {
  /** 5:1, from 768 px. */
  wide: string;
  /** about 3:1, below 768 px. */
  phone: string;
}

const BASE = "/visuals/parent/scenes";

export function placeSceneArt(id: PlaceSceneId): PlaceSceneArt {
  return { wide: `${BASE}/scene-${id}-wide.webp`, phone: `${BASE}/scene-${id}-phone.webp` };
}

/** Now's scene follows the clock, by the same four parts of the day the rest of Now uses. */
export function sceneForHour(hour: number): PlaceSceneId {
  const part: DayPart = dayPart(hour);
  return `now-${part}`;
}
