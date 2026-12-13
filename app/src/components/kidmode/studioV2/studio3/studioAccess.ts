import type { Studio3RoomId } from "../../../../lib/studio3Art";
import { studio3RoomForActivity, isStudio3Room } from "./studio3Rooms";

/** Additional sitting filter, applied alongside the catalogue's age, language and feature gates.
 * Legacy parent-launched activities without a room keep their own catalogue checks. */
export function roomAllowsActivity(id: string, rooms: readonly Studio3RoomId[]): boolean {
  const room = studio3RoomForActivity(id);
  return room === null || rooms.includes(room);
}

/** Shared by launch, history and restore. Books are independently scoped to the child. */
export function roomAllowsView(view: string, id: string | null, rooms: readonly Studio3RoomId[]): boolean {
  switch (view) {
    case "studio-room": return isStudio3Room(id) && rooms.includes(id);
    case "studio-garage": return rooms.includes("toybox");
    case "studio-stage": return rooms.includes("story");
    case "studio-quest": return rooms.includes("cozy");
    case "studio-game": return !!id && roomAllowsActivity(id, rooms);
    case "arcade": return !id || roomAllowsActivity(id, rooms);
    default: return true;
  }
}
