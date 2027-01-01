import { afterEach, expect, it, vi } from "vitest";
import { arrangedTiles, deliveryBuild } from "./playPaths";
import { updateGarageCollection } from "./garageCollection";

afterEach(() => vi.unstubAllGlobals());

it("keeps every allowed tile exactly once and preserves the original room order", () => {
  const tiles = [{ kind: "activity", id: "maker-desk" }, { kind: "chaosGarage" },
    { kind: "activity", id: "windup-race" }, { kind: "activity", id: "find-pep-chock" }] as const;
  expect(arrangedTiles(tiles)).toEqual([tiles[3], tiles[1], tiles[2], tiles[0]]);
  expect(arrangedTiles(tiles.slice(0, 3), true)).toEqual([tiles[1], tiles[2], tiles[0]]);
  expect(arrangedTiles([])).toEqual([]);
  expect(tiles[0].id).toBe("maker-desk");
});

it("takes the kept vehicle to the delivery board only for its maker and an open Toybox", () => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k), setItem: (k: string, v: string) => store.set(k,v),
    removeItem: (k: string) => store.delete(k) });
  const build = { wheels: "bouncy", addon: "flag", winds: 2 } as const;
  updateGarageCollection("test-a", build, "keep");
  expect(deliveryBuild("test-a", ["toybox", "trail"], false)).toEqual(build);
  expect(deliveryBuild("test-b", ["toybox"], false)).toBeNull();
  expect(deliveryBuild("test-a", ["trail"], false)).toBeNull();
  expect(deliveryBuild("test-a", ["toybox"], true)).toBeNull();
  updateGarageCollection("test-a", build, "remove");
  expect(deliveryBuild("test-a", ["toybox"], false)).toBeNull();
});
