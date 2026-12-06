/** KS-05 Story Stage → Clay Theatre: "Make a puppet" carries the props the child placed on the
 *  stage to Clay Theatre's set. StudioGame provides them (only for Clay Theatre opened from the
 *  stage); Clay Theatre reads them. A context keeps the shared game-component props unchanged. */
import { createContext } from "react";
import type { StagePropId, StageScene } from "./storyStageModel";

export const StageHandoffContext = createContext<readonly StagePropId[] | null>(null);

/** KS-05 joins (A2-09): a game's own door onto Story Stage. StudioGame provides it only where the
 *  join applies and the child's Story room is open; otherwise it is null and the game draws nothing.
 *  `playMoment`: the Paper Boat book's "Play this moment" (the boat goes onto the stage).
 *  `scene`: Story Theater opened from the stage reports the scene the child played (which story and
 *  which kind way), so Back finds it on the stage; nothing is counted (ruling G10). */
export interface StageDoor {
  playMoment?: () => void;
  scene?: (scene: StageScene) => void;
}
export const StageDoorContext = createContext<StageDoor | null>(null);
