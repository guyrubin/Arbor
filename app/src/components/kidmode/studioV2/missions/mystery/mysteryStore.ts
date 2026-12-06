/** The Missing Sign's session-local trip: one in-memory record per page (no storage, no network,
 *  no child-data write). It outlives the trail room while an existing game is open over it, so
 *  Back or a finish card returns the child to the mission's next step; a page reload, a different
 *  child or a trip untouched for MYSTERY_FORGET_MS forgets it, and the room is just the room. */
import { useSyncExternalStore } from "react";
import { MYSTERY_FORGET_MS, type MysteryState } from "./mysteryMission";

let current: MysteryState | null = null;
const listeners = new Set<() => void>();

export function mysteryRead(childId: string, now = Date.now()): MysteryState | null {
  if (!current || current.childId !== childId) return null;
  if (now - current.at > MYSTERY_FORGET_MS) return null;
  return current;
}

export function mysteryWrite(next: MysteryState | null): void {
  if (next === current) return;
  current = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The trip for this child (null: none). */
export function useMysteryTrip(childId: string): MysteryState | null {
  return useSyncExternalStore(subscribe, () => mysteryRead(childId), () => mysteryRead(childId));
}

export function resetMysteryForTests(): void { current = null; listeners.clear(); }
