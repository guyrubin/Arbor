import type { Studio3RoomId } from "../../../../lib/studio3Art";
import type { Studio3SheetTile } from "./studio3Rooms";
import { readGarageFavorite } from "./garageCollection";

// Sort a copy of the permitted activities. No extra shelf or duplicate route.
// Keep the quick hunt within reach, then group the vehicles and tools together.
const games = ["find-pep-chock", "chaos-garage", "skyshift", "flip-fever", "echo-heist",
  "clay-theatre", "fox-trail", "sneak", "river-rescue", "windup-race", "crank-works", "maker-desk"];
const make = ["chaos-garage", "windup-race", "crank-works", "maker-desk", "clay-theatre", "rhythm-garden"];

export function arrangedTiles(tiles: readonly Studio3SheetTile[], making = false) {
  const order = making ? make : games;
  const priority = (tile: Studio3SheetTile) => {
    const index = order.indexOf(tile.kind === "chaosGarage" ? "chaos-garage" : tile.id);
    return index < 0 ? order.length : index;
  };
  return [...tiles].sort((a, b) => priority(a) - priority(b));
}

export function deliveryBuild(id: string, rooms: readonly Studio3RoomId[], young: boolean) {
  return rooms.includes("toybox") ? readGarageFavorite(id, young) : null;
}
