/** Kids Studio 3.0: the child's own hero stands in each world's tiles, one pose per world
 *  (All games doors on the valley, and every game tile on a world page). */
import type { HeroPoseId } from "../../hero/heroSheet";
import type { StudioWorldId } from "../studioCatalog";

export const WORLD_POSE: Readonly<Record<StudioWorldId, HeroPoseId>> = { stories: "idle", studio: "cheer", playbank: "dash", feelings: "tiptoe" };
