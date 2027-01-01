import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearChildLocalState } from "../../../../lib/childLocalState";
import { GARAGE_ADDONS, GARAGE_WHEELS, GARAGE_START, type GarageBuild } from "./garageRules";
import { readGarageCollection, readGarageFavorite, updateGarageCollection } from "./garageCollection";

const id = "garage-test-a";
const key = "arbor.kids.garageCollection." + id;
const flag: GarageBuild = { wheels: "big", winds: 3, addon: "flag" };
const bumper: GarageBuild = { wheels: "bouncy", winds: 2, addon: "bumper" };
const builds = GARAGE_WHEELS.flatMap(wheels => GARAGE_ADDONS.flatMap(addon =>
  ([1, 2, 3] as const).map(winds => ({ wheels, winds, addon }))));

describe("Garage toy shelf", () => {
  const bag = new Map<string, string>();
  const device = {
    get length() { return bag.size; },
    key: (index: number) => Array.from(bag.keys())[index] ?? null,
    getItem: (key: string) => bag.get(key) ?? null,
    setItem: (key: string, value: string) => { bag.set(key, value); },
    removeItem: (key: string) => { bag.delete(key); },
    clear: () => bag.clear(),
  };
  beforeEach(() => { bag.clear(); vi.stubGlobal("localStorage", device); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("keeps the most recently picked build first without duplicates or silent replacement", () => {
    expect(readGarageFavorite(id)).toBeNull();
    for (const b of [flag, GARAGE_START, bumper, GARAGE_START]) updateGarageCollection(id, b, "keep");
    expect(readGarageCollection(id)).toEqual([GARAGE_START, bumper, flag]);
    expect(updateGarageCollection(id, { ...bumper, winds: 1 }, "keep")).toBeNull();
    expect(readGarageFavorite(id)).toEqual(GARAGE_START);
    expect(updateGarageCollection(id, GARAGE_START, "remove")).toEqual([bumper, flag]);
    expect(readGarageFavorite(id)).toEqual(bumper);
    updateGarageCollection(id, bumper, "remove");
    updateGarageCollection(id, flag, "remove");
    expect(bag.size).toBe(0);
  });

  it("accepts every valid choice and drops unrecognized properties", () => {
    for (const b of builds) {
      const untrusted = { ...b, other: "unexpected" };
      updateGarageCollection(id, untrusted, "keep");
      expect(readGarageFavorite(id)).toEqual(b);
      expect(bag.get(key)).not.toContain("unexpected");
      updateGarageCollection(id, b, "remove");
    }
  });

  it("keeps older add-ons out of the preschool experience", () => {
    updateGarageCollection(id, bumper, "keep");
    updateGarageCollection(id, flag, "keep");
    expect(readGarageFavorite(id, true)).toEqual(bumper);
    expect(updateGarageCollection(id, flag, "keep", true)).toBeNull();
  });

  it("respects sibling boundaries and existing child erasure", () => {
    updateGarageCollection(id, bumper, "keep");
    updateGarageCollection(id + "b", flag, "keep");
    expect(clearChildLocalState(id, { local: device, session: null })).toBe(1);
    expect(readGarageCollection(id)).toEqual([]);
    expect(readGarageFavorite(id + "b")).toEqual(flag);
  });

  it("rejects absent, generic or unscoped identities", () => {
    for (const bad of ["", " ", "anonymous", "guest", "default", "unknown", "generic", "kid", "a.b", "a/b"]) {
      expect(updateGarageCollection(bad, bumper, "keep")).toBeNull();
      expect(readGarageCollection(bad)).toEqual([]);
    }
    expect(bag.size).toBe(0);
  });

  it("fails closed on malformed data, read-only storage or quota errors", () => {
    for (const data of ["[", "{}", "[null]", JSON.stringify([{ ...bumper, winds: "3" }])]) {
      bag.set(key, data);
      expect(readGarageFavorite(id)).toBeNull();
    }
    bag.clear();
    const write = vi.fn();
    vi.stubGlobal("localStorage", { ...device, getItem: () => { throw Error("denied"); }, setItem: write });
    expect(updateGarageCollection(id, flag, "keep")).toBeNull();
    expect(write).not.toHaveBeenCalled();
    vi.stubGlobal("localStorage", { ...device, setItem: () => {} });
    expect(updateGarageCollection(id, flag, "keep")).toBeNull();
    vi.stubGlobal("localStorage", { ...device, setItem: () => { throw Error("quota"); } });
    expect(updateGarageCollection(id, flag, "keep")).toBeNull();
  });
});
