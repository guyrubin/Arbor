/** Kids Studio 3.0 (Stream C, one place model): the room a game was opened from, handed to the
 *  maker's opening shot so its kicker names that room instead of a third place taxonomy.
 *  Null (the legacy home, the preview harness, a world opened from All games) keeps the maker's own place line. */
import { createContext, useContext } from "react";

export const StudioPlaceContext = createContext<string | null>(null);
export function useStudioPlace(): string | null {
  return useContext(StudioPlaceContext);
}

/** KS3-H-2: true when this game was opened by the valley's "Continue my creation" (studio3Continue
 *  peekStudio3Resume): the game shows its reopen control first instead of its demo. A game reads
 *  it with useContext(StudioResumeContext). */
export const StudioResumeContext = createContext<boolean>(false);

/** Colour Studio: which activity the opening on screen belongs to. The opening is one poster (the
 *  game's toy on its world's colour, lib/studio3Art studio3Poster), so it needs the id and, for a
 *  maker, the one line under its name. Null (a preview harness) falls back to the Toybox. */
export const StudioActivityContext = createContext<{ id: string; line: string } | null>(null);
