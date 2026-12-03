/** Kids Studio 3.0 (Stream C, one place model): the room a game was opened from, handed to the
 *  maker's opening shot so its kicker names that room instead of a third place taxonomy.
 *  Null (the legacy home, the preview harness, a world opened from All games) keeps the maker's own place line. */
import { createContext, useContext } from "react";

export const StudioPlaceContext = createContext<string | null>(null);
export function useStudioPlace(): string | null {
  return useContext(StudioPlaceContext);
}

/** KS3-H-2: true when this game was opened by the valley's "Continue my creation" (studio3Continue
 *  takeStudio3Resume): the game shows its reopen control first instead of its demo. */
export const StudioResumeContext = createContext<boolean>(false);
export function useStudioResume(): boolean {
  return useContext(StudioResumeContext);
}
