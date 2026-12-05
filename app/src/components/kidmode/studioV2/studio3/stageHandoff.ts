/** KS-05 Story Stage → Clay Theatre: "Make a puppet" carries the props the child placed on the
 *  stage to Clay Theatre's set. StudioGame provides them (only for Clay Theatre opened from the
 *  stage); Clay Theatre reads them. A context keeps the shared game-component props unchanged. */
import { createContext } from "react";
import type { StagePropId } from "./storyStageModel";

export const StageHandoffContext = createContext<readonly StagePropId[] | null>(null);
