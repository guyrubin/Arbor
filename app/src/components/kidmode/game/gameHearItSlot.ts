import { createContext, useContext } from 'react';

/** KS3-I B1: a full-bleed GameShell has no instruction bubble, so its ONE hear-it
 * (the hearIt each game publishes to kidChrome) sits in the game's HUD top row:
 * the shell opens this slot and the HUD coach (makers/play HudCoach) renders
 * KidHearItButton beside its portrait. Outside a full-bleed shell (a game
 * opening, the 2.0 shells with their instruction bubble) the slot is closed,
 * so no screen ever shows two hear-its. Adventures replay through their own
 * heading button and draw no HUD coach. */
export const GameHearItSlot = createContext(false);
export function useGameHearItSlot(): boolean {
  return useContext(GameHearItSlot);
}
