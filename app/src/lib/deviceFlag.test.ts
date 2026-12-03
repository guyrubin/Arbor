/** KS3-I C2 (DUP-05): one device-switch reader, checked once for each switch built on it. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deviceFlag } from "./deviceFlag";
import { STUDIO3_FLAG_KEY, resetStudio3FlagForTests, studio3FlagOn } from "../components/kidmode/studioV2/studio3/studio3Flag";
import { STUDIO_NEXT_FLAG_KEY, resetStudioNextFlagForTests, studioNextFlagOn } from "../components/kidmode/studioV2/studioNextFlag";

let store: Map<string, string>;
const storage = () => ({ getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
beforeEach(() => { store = new Map(); vi.stubGlobal("localStorage", storage()); vi.stubGlobal("location", { search: "" }); });
afterEach(() => { vi.unstubAllGlobals(); resetStudio3FlagForTests(); resetStudioNextFlagForTests(); });

const SWITCHES = [
  { name: "studio3 (the 3.0 valley)", key: STUDIO3_FLAG_KEY, param: "studio3", on: studio3FlagOn, reset: resetStudio3FlagForTests },
  { name: "studioNext (the next games)", key: STUDIO_NEXT_FLAG_KEY, param: "studioNext", on: studioNextFlagOn, reset: resetStudioNextFlagForTests },
] as const;

describe.each(SWITCHES)("$name reads through deviceFlag", ({ key, param, on, reset }) => {
  const open = (search: string) => { vi.stubGlobal("location", { search }); reset(); return on(); };
  it("is on by default, with no write to the device", () => {
    expect(open("")).toBe(true);
    expect(store.size).toBe(0);
  });
  it(`?${param}=0 opts the device out and keeps it out after the query is gone; ?${param}=1 brings it back`, () => {
    expect(open(`?${param}=0`)).toBe(false);
    expect(store.get(key)).toBe("0");
    expect(open("")).toBe(false);
    expect(open(`?${param}=1`)).toBe(true);
    expect(store.get(key)).toBe("1");
    expect(open("")).toBe(true);
  });
  it("ignores any other query value, and treats any stored value but \"0\" as on", () => {
    expect(open(`?${param}=yes`)).toBe(true);
    expect(store.size).toBe(0);
    store.set(key, "true");
    expect(open("")).toBe(true);
  });
  it("reads once per page, so a tile and its game agree", () => {
    expect(open("")).toBe(true);
    store.set(key, "0");
    expect(on()).toBe(true);
    reset();
    expect(on()).toBe(false);
  });
  it("is off without storage or when storage refuses", () => {
    vi.stubGlobal("localStorage", undefined); reset();
    expect(on()).toBe(false);
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("denied"); }, setItem: () => {}, removeItem: () => {} }); reset();
    expect(on()).toBe(false);
  });
});

describe("deviceFlag: a default-off switch", () => {
  const flag = deviceFlag("arbor.flags.synthetic", "synthetic", false);
  afterEach(() => flag.resetForTests());
  it("is on only once the device stored \"1\"", () => {
    expect(flag.on()).toBe(false);
    store.set("arbor.flags.synthetic", "true"); flag.resetForTests();
    expect(flag.on()).toBe(false);
    vi.stubGlobal("location", { search: "?synthetic=1" }); flag.resetForTests();
    expect(flag.on()).toBe(true);
    vi.stubGlobal("location", { search: "" }); flag.resetForTests();
    expect(flag.on()).toBe(true);
    vi.stubGlobal("location", { search: "?synthetic=0" }); flag.resetForTests();
    expect(flag.on()).toBe(false);
  });
  it("keeps one switch's key apart from another's", () => {
    vi.stubGlobal("location", { search: "?synthetic=1" }); flag.resetForTests();
    expect(flag.on()).toBe(true);
    resetStudio3FlagForTests();
    expect(studio3FlagOn()).toBe(true);
    expect(store.has(STUDIO3_FLAG_KEY)).toBe(false);
  });
});
