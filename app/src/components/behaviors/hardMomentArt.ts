import type { HardMomentCategory } from "../../content/hardMomentCards";
import { routineFace } from "../together/routineArt";

/**
 * The painted face of a hard-moment guide (N-Hard, "Closest to what you
 * have been noting"): the same guide visuals and crops the routines use,
 * one picture per category, so neighbours differ. Decorative identity only, never evidence.
 */
const FACE_BY_CATEGORY: Readonly<Record<HardMomentCategory, string>> = {
  "big-feelings": "calm",
  limits: "tidy",
  relationships: "gratitude",
  separation: "goodbye",
  routines: "bedtime",
  transitions: "morning",
};

/** The guide's face at `size` px wide (the board draws it at 64). */
export function hardMomentFace(category: HardMomentCategory, size: number) {
  return routineFace(FACE_BY_CATEGORY[category] ?? "calm", size);
}
