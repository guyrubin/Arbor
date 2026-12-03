/** KS3-I B8: one ending, one way back. The game screen hands its "Back to <place>" words
 *  to the endings a game draws itself (Sneak & Freeze, Mimic's passed card), so every
 *  ending names the place its button returns to. Null: the game's own Home wording. */
import { createContext, useContext } from "react";

export const StudioGameBackContext = createContext<string | null>(null);
export function useStudioGameBack(): string | null {
  return useContext(StudioGameBackContext);
}
