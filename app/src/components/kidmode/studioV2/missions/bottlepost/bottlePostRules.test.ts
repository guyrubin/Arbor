/** The Bottle Post's rules: who is offered it (synthetic children 48–120 months and no age, EN/HE,
 *  through the REAL gates: kidSession openRooms for the trail room, the catalogue's Bottle Lab fit,
 *  the missions switch), the stage graph's free exit, the kept-bottle read (only a valid confirmed
 *  `bottle` row, as a clean copy), the ready-made stand-in and the in-memory making note.
 *  Synthetic children only; no storage. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openRooms } from "../../../kidSession";
import { MISSIONS_FLAG_KEY, resetMissionsFlagForTests } from "../missionsFlag";
import { validBottle, BOTTLE_STICKERS } from "../../games/makers/bottleLab/bottleLabRules";
import {
  BOTTLE_POST_MADE_MS, BOTTLE_POST_NEXT, BOTTLE_POST_READY, bottlePostBottle, bottlePostCanGo, bottlePostFits, bottlePostNotes, bottlePostOwnBottle,
  bottlePostProfile, bottlePostWasMaking, clearBottlePostMaking, markBottlePostMaking, takeBottlePostReturn, type BottlePostStageId,
} from "./bottlePostRules";

const NOW = new Date(Date.UTC(2026, 11, 7));
const child = (m: number | null) => (m === null ? { id: "synthetic-unknown" } : { id: `synthetic-${m}`, ageMonths: m, ageMonthsAsOf: "2026-12-07" }) as never;
const store = new Map<string, string>();
beforeEach(() => {
  store.clear(); resetMissionsFlagForTests(); clearBottlePostMaking();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
});
afterEach(() => { vi.unstubAllGlobals(); resetMissionsFlagForTests(); clearBottlePostMaking(); });

/** Offered = the trail room is open for this sitting AND the mission's own fit. */
const offered = (m: number | null, lang: "en" | "he") => openRooms(child(m), null, lang, NOW).includes("trail") && bottlePostFits(child(m), lang, NOW);

describe("eligibility matrix (six to eight only; nothing for 9–10; no guessed age)", () => {
  const EXPECTED: Record<string, boolean> = { 48: false, 60: false, 71: false, 72: true, 84: true, 96: true, 107: true, 108: false, 120: false, unknown: false };
  for (const m of [48, 60, 71, 72, 84, 96, 107, 108, 120, null] as const) for (const lang of ["en", "he"] as const) {
    const key = m === null ? "unknown" : String(m);
    it(`${key} months, ${lang}: ${EXPECTED[key] ? "offered" : "not offered"}`, () => {
      expect(offered(m, lang)).toBe(EXPECTED[key]);
    });
  }
  it("the mission's own fit never opens a room: under six the trail stays closed, so nothing shows", () => {
    expect(openRooms(child(60), null, "en", NOW)).not.toContain("trail");
    expect(bottlePostFits(child(60), "en", NOW)).toBe(false);
  });
  it("profiles: six = three pictures, seven–eight = six pictures; nine and over and unknown = none", () => {
    expect(bottlePostProfile(child(72), NOW)).toBe("picture");
    expect(bottlePostProfile(child(83), NOW)).toBe("picture");
    expect(bottlePostProfile(child(84), NOW)).toBe("more");
    expect(bottlePostProfile(child(107), NOW)).toBe("more");
    for (const m of [60, 108, 120, null]) expect(bottlePostProfile(child(m), NOW)).toBeNull();
    expect(bottlePostNotes("picture")).toEqual(["sun", "heart", "leaf"]);
    expect([...bottlePostNotes("more")]).toEqual([...BOTTLE_STICKERS]);
  });
  it("the switch off (stored 0) offers it to no one", () => {
    store.set(MISSIONS_FLAG_KEY, "0"); resetMissionsFlagForTests();
    for (const m of [72, 84, 96, 107]) expect(offered(m, "en")).toBe(false);
  });
});

describe("stage graph", () => {
  const stages = Object.keys(BOTTLE_POST_NEXT) as BottlePostStageId[];
  it("every stage but leave can leave at once (free exit)", () => {
    for (const s of stages) if (s !== "leave") expect(bottlePostCanGo(s, "leave"), s).toBe(true);
    expect(BOTTLE_POST_NEXT.leave).toEqual([]);
  });
  it("the bottle must be chosen before the picture, and the picture before the water", () => {
    expect(bottlePostCanGo("invite", "pick")).toBe(false);
    expect(bottlePostCanGo("invite", "float")).toBe(false);
    expect(bottlePostCanGo("preview", "pick")).toBe(true);
    expect(bottlePostCanGo("ready", "pick")).toBe(true);
    expect(bottlePostCanGo("pick", "float")).toBe(true);
    expect(bottlePostCanGo("float", "finish")).toBe(true);
  });
  it("the finish replays (send another) and returns to the maker (make it better)", () => {
    expect(bottlePostCanGo("finish", "pick")).toBe(true);
    expect(bottlePostCanGo("finish", "make")).toBe(true);
    expect(bottlePostCanGo("ready", "make")).toBe(false);
  });
});

describe("the kept bottle (read-only, confirmed rows only)", () => {
  const bottle = { kind: "bottle", shape: "flask", tint: "amber", finish: "frost", stickers: [{ art: "moon", slot: 3 }] };
  const row = (creation: unknown) => ({ id: "bottle", ownerId: "owner", childId: "kid", creation }) as never;
  it("a valid confirmed bottle comes back as a clean copy", () => {
    const own = bottlePostOwnBottle([row({ kind: "textile", cloth: "linen", motifs: [] }), row(bottle)]);
    expect(own).toEqual(bottle);
    expect(own).not.toBe(bottle);
    expect(own!.stickers[0]).not.toBe(bottle.stickers[0]);
  });
  it("no rows, other kinds, or an invalid bottle: none (the ready-made bottle is offered instead)", () => {
    expect(bottlePostOwnBottle([])).toBeNull();
    expect(bottlePostOwnBottle([row({ kind: "textile", cloth: "linen", motifs: [] })])).toBeNull();
    expect(bottlePostOwnBottle([row({ ...bottle, tint: "neon" })])).toBeNull();
    expect(bottlePostOwnBottle([row({ ...bottle, stickers: [{ art: "moon", slot: 1 }, { art: "sun", slot: 1 }] })])).toBeNull();
  });
  it("own is used only when there is one; otherwise the authored ready-made bottle", () => {
    expect(bottlePostBottle("own", bottle as never)).toEqual({ source: "own", bottle });
    expect(bottlePostBottle("own", null)).toEqual({ source: "ready", bottle: BOTTLE_POST_READY });
    expect(bottlePostBottle("ready", bottle as never)).toEqual({ source: "ready", bottle: BOTTLE_POST_READY });
  });
  it("the ready-made bottle is a valid Bottle Lab bottle whose stickers carry no face", () => {
    expect(validBottle(BOTTLE_POST_READY)).toBe(true);
    for (const s of BOTTLE_POST_READY.stickers) expect(["leaf", "sun", "heart"]).toContain(s.art);
  });
});

describe("the making note (memory only)", () => {
  it("is for this child, for ten minutes, and clears", () => {
    markBottlePostMaking("a", 1000);
    expect(bottlePostWasMaking("a", 1000 + BOTTLE_POST_MADE_MS - 1)).toBe(true);
    expect(bottlePostWasMaking("a", 1000 + BOTTLE_POST_MADE_MS)).toBe(false);
    expect(bottlePostWasMaking("b", 1500)).toBe(false);
    clearBottlePostMaking();
    expect(bottlePostWasMaking("a", 1500)).toBe(false);
  });
  it("wave 5: the way back from Bottle Lab opens the canal's job once, for this child, inside the window", () => {
    expect(takeBottlePostReturn("a", 1000)).toBe(false); // never went to make
    markBottlePostMaking("a", 1000);
    expect(takeBottlePostReturn("b", 1500)).toBe(false); // another child
    expect(takeBottlePostReturn("a", 1000 + BOTTLE_POST_MADE_MS)).toBe(false); // too late
    expect(takeBottlePostReturn("a", 2000)).toBe(true);
    expect(takeBottlePostReturn("a", 2500)).toBe(false); // one shot
    expect(bottlePostWasMaking("a", 2500)).toBe(true); // the door's "your bottle can carry it" note stays
    markBottlePostMaking("a", 3000); // a second trip to the maker: one more return
    expect(takeBottlePostReturn("a", 3500)).toBe(true);
    clearBottlePostMaking();
  });
});

