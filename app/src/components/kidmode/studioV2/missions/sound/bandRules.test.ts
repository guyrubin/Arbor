/** The Lost Tune's rules: the stage graph (free exit everywhere), the piece toggles, "back
 *  together" at three pieces, the show's replay and remix, the tune choice ("my tune" only from a
 *  confirmed kept melody), and eligibility through the REAL gates: ages 5–8 by a known age where
 *  the Sound Workshop is open; never 9–10, never an unknown age, never with the switch off.
 *  Synthetic children only. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openRooms } from "../../../kidSession";
import { MISSIONS_FLAG_KEY, resetMissionsFlagForTests } from "../missionsFlag";
import { valleyMissionsFor } from "../discover/valleyMissions";
import {
  BAND_LAYERS, BAND_NEXT, BAND_READY_LAYERS, bandCanGo, bandFits, bandKeepMix, bandMixFor, bandOwnMelody, bandReady, bandReduce, bandResume, bandStart, bandTuneFor, bandTunes,
  resetBandMixesForTests, type BandAction, type BandLayer, type BandStage, type BandState,
} from "./bandRules";

const NOW = new Date(Date.UTC(2026, 11, 7));
const child = (m: number | null) => (m === null ? { id: "synthetic-unknown" } : { id: `synthetic-${m}`, ageMonths: m, ageMonthsAsOf: "2026-12-07" }) as never;
const store = new Map<string, string>();
beforeEach(() => {
  store.clear(); resetMissionsFlagForTests();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
});
afterEach(() => { vi.unstubAllGlobals(); resetMissionsFlagForTests(); });

const run = (actions: BandAction[], from: BandState = bandStart()) => actions.reduce(bandReduce, from);

describe("the stage graph", () => {
  it("every stage but leave can leave in one step (free exit, never penalised)", () => {
    for (const stage of Object.keys(BAND_NEXT) as BandStage[]) {
      if (stage === "leave") continue;
      expect(bandCanGo(stage, "leave")).toBe(true);
      expect(bandReduce({ ...bandStart(), stage }, { type: "leave" }).stage).toBe("leave");
    }
    expect(BAND_NEXT.leave).toEqual([]);
  });
  it("invite → build → (three pieces) → perform → finish → again / remix", () => {
    let s = run([{ type: "go" }]);
    expect(s.stage).toBe("build");
    expect(bandReduce(s, { type: "perform" }).stage).toBe("build"); // nothing back yet
    s = run([{ type: "toggle", layer: "beat" }, { type: "toggle", layer: "bass" }], s);
    expect(bandReady(s.on)).toBe(false);
    expect(bandReduce(s, { type: "perform" }).stage).toBe("build");
    s = run([{ type: "toggle", layer: "melody" }], s);
    expect(s.on).toHaveLength(BAND_READY_LAYERS);
    s = bandReduce(s, { type: "perform" });
    expect(s).toMatchObject({ stage: "perform", take: 1 });
    s = bandReduce(s, { type: "end" });
    expect(s).toMatchObject({ stage: "finish", remix: true });
    expect(bandReduce(s, { type: "perform" })).toMatchObject({ stage: "perform", take: 2 });
    expect(bandReduce(s, { type: "remix" })).toMatchObject({ stage: "build", remix: true });
  });
  it("an action the graph does not allow changes nothing", () => {
    const invite = bandStart();
    for (const a of [{ type: "toggle", layer: "beat" }, { type: "perform" }, { type: "end" }, { type: "remix" }, { type: "tune", own: true }] as BandAction[]) expect(bandReduce(invite, a)).toBe(invite);
    const build = run([{ type: "go" }]);
    expect(bandReduce(build, { type: "end" })).toBe(build);
    expect(bandReduce(build, { type: "toggle", layer: "nope" as never })).toBe(build);
  });
});

describe("the pieces", () => {
  it("a tap turns a piece on, a second tap rests it; the order is always the tiles' order", () => {
    let s = run([{ type: "go" }, { type: "toggle", layer: "sparkle" }, { type: "toggle", layer: "beat" }]);
    expect(s.on).toEqual(["beat", "sparkle"]);
    expect(s.last).toEqual({ layer: "beat", on: true });
    s = bandReduce(s, { type: "toggle", layer: "sparkle" });
    expect(s.on).toEqual(["beat"]);
    expect(s.last).toEqual({ layer: "sparkle", on: false });
  });
  it("any three pieces bring the tune back (there is no wrong piece)", () => {
    for (const skip of BAND_LAYERS) {
      const s = run([{ type: "go" }, ...BAND_LAYERS.filter((l) => l !== skip).map((layer) => ({ type: "toggle", layer }) as BandAction)]);
      expect(bandReady(s.on)).toBe(true);
    }
  });
  it("a remix may play any pieces at all (one is enough)", () => {
    let s = run([{ type: "go" }, ...BAND_LAYERS.map((layer) => ({ type: "toggle", layer }) as BandAction), { type: "perform" }, { type: "end" }, { type: "remix" }]);
    s = run(BAND_LAYERS.slice(1).map((layer) => ({ type: "toggle", layer }) as BandAction), s);
    expect(s.on).toEqual(["beat"]);
    expect(bandReduce(s, { type: "perform" }).stage).toBe("perform");
  });
});

describe("the tune", () => {
  const remixed = () => run([{ type: "go" }, ...BAND_LAYERS.map((layer) => ({ type: "toggle", layer }) as BandAction), { type: "perform" }, { type: "end" }, { type: "remix" }]);
  it("changes only in a remix; 'my tune' only with a kept melody", () => {
    const first = run([{ type: "go" }]);
    expect(bandReduce(first, { type: "tune", own: true })).toBe(first);
    expect(bandTunes(false)).toEqual(["valley", "hop"]);
    expect(bandTunes(true)).toEqual(["valley", "hop", "mine"]);
    let s = remixed();
    s = bandReduce(s, { type: "tune", own: false }); expect(s.tune).toBe("hop");
    s = bandReduce(s, { type: "tune", own: false }); expect(s.tune).toBe("valley");
    s = run([{ type: "tune", own: true }, { type: "tune", own: true }], s); expect(s.tune).toBe("mine");
    expect(bandReduce(s, { type: "tune", own: true }).tune).toBe("valley");
  });
  it("a kept melody that goes away takes 'my tune' back to the valley's", () => {
    expect(bandTuneFor("mine", false)).toBe("valley");
    expect(bandTuneFor("mine", true)).toBe("mine");
    expect(bandTuneFor("hop", false)).toBe("hop");
  });
  it("my tune comes only from a confirmed, valid melody row (a dance or a bad row is not a tune)", () => {
    const row = (creation: unknown) => ({ id: "melody", ownerId: "o", childId: "c", creation }) as never;
    expect(bandOwnMelody([])).toBeNull();
    expect(bandOwnMelody([row({ kind: "dance", moves: [], tempo: 500 })])).toBeNull();
    expect(bandOwnMelody([row({ kind: "melody", notes: [], tempo: 500 })])).toBeNull();
    expect(bandOwnMelody([row({ kind: "melody", notes: [0, 1, 2, 0, 1, 2, 0, 1, 2], tempo: 500 })])).toBeNull();
    expect(bandOwnMelody([row({ kind: "melody", notes: [0, 3], tempo: 500 })])).toBeNull();
    const notes = [2, 0, 1];
    const own = bandOwnMelody([row({ kind: "melody", notes, tempo: 760 })]);
    expect(own).toEqual([2, 0, 1]);
    expect(own).not.toBe(notes);
  });
});

describe("eligibility (the real gates; ages 5–8 only)", () => {
  it("by known age: offered 5–8, never under five, never 9–10, never an unknown age", () => {
    const fits = (m: number | null) => bandFits(child(m), "en", NOW);
    expect([36, 48, 59].map(fits)).toEqual([false, false, false]);
    expect([60, 72, 84, 96, 107].map(fits)).toEqual([true, true, true, true, true]);
    expect([108, 114, 120, 131].map(fits)).toEqual([false, false, false, false]);
    expect(fits(null)).toBe(false);
  });
  it("Hebrew fits the same ages", () => {
    for (const m of [60, 84, 107]) expect(bandFits(child(m), "he", NOW)).toBe(true);
    for (const m of [108, 120]) expect(bandFits(child(m), "he", NOW)).toBe(false);
  });
  it("the valley offers it only where the Sound Workshop is open (6–8; the room is hidden under six)", () => {
    for (const m of [48, 60, 66]) expect(valleyMissionsFor(child(m), "en", openRooms(child(m), null, "en", NOW), NOW)).not.toContain("valley-band");
    for (const m of [72, 84, 107]) expect(valleyMissionsFor(child(m), "en", openRooms(child(m), null, "en", NOW), NOW)).toContain("valley-band");
    for (const m of [108, 120, null]) expect(valleyMissionsFor(child(m), "en", openRooms(child(m), null, "en", NOW), NOW)).not.toContain("valley-band");
    // A parent's sheet that closed the Sound Workshop takes it out.
    expect(valleyMissionsFor(child(84), "en", openRooms(child(84), ["toybox", "story"], "en", NOW), NOW)).not.toContain("valley-band");
  });
  it("the switch off (?missions=0 stored), or no browser storage, offers nothing", () => {
    store.set(MISSIONS_FLAG_KEY, "0"); resetMissionsFlagForTests();
    expect(bandFits(child(84), "en", NOW)).toBe(false);
    vi.unstubAllGlobals(); resetMissionsFlagForTests();
    expect(bandFits(child(84), "en", NOW)).toBe(false);
  });
});

describe("the session mix (wave 5: memory only, this app session)", () => {
  beforeEach(() => resetBandMixesForTests());
  it("coming back in the same session finds the last mix; another child never does; nothing is stored", () => {
    let s = run([{ type: "go" }, { type: "toggle", layer: "beat" }, { type: "toggle", layer: "melody" }, { type: "toggle", layer: "sparkle" }, { type: "perform" }, { type: "end" }, { type: "remix" }, { type: "tune", own: false }, { type: "toggle", layer: "beat" }]);
    bandKeepMix("kid-a", s);
    expect(bandMixFor("kid-a")).toEqual({ on: ["melody", "sparkle"], tune: "hop", remix: true });
    expect(bandMixFor("kid-b")).toBeNull();
    expect(bandMixFor("")).toBeNull();
    expect(store.size).toBe(0); // no localStorage
    s = bandResume(bandMixFor("kid-a"));
    expect(s).toMatchObject({ stage: "build", on: ["melody", "sparkle"], tune: "hop", remix: true, held: true, last: null });
    // It can be played straight away (a remix plays any pieces) and changed.
    expect(bandReduce(s, { type: "perform" }).stage).toBe("perform");
  });
  it("a restored mix is silent until the child's own tap (held), and any tap lets it play", () => {
    const s = bandResume({ on: ["beat", "bass", "melody"], tune: "valley", remix: false });
    expect(s.held).toBe(true);
    expect(bandReduce(s, { type: "toggle", layer: "sparkle" }).held).toBe(false);
    expect(bandReduce(s, { type: "perform" }).held).toBe(false);
    expect(bandReduce({ ...s, remix: true }, { type: "tune", own: false }).held).toBe(false);
  });
  it("a first build with nothing on is forgotten (the next visit starts at the invite)", () => {
    bandKeepMix("kid", run([{ type: "go" }, { type: "toggle", layer: "beat" }]));
    expect(bandMixFor("kid")).not.toBeNull();
    bandKeepMix("kid", run([{ type: "go" }]));
    expect(bandMixFor("kid")).toBeNull();
    expect(bandResume(null)).toEqual(bandStart());
  });
  it("the mix is a copy: changing what was returned changes nothing remembered", () => {
    bandKeepMix("kid", { on: ["beat"], tune: "mine", remix: true });
    const mix = bandMixFor("kid")!;
    (mix.on as BandLayer[]).push("bass");
    expect(bandMixFor("kid")!.on).toEqual(["beat"]);
    expect(bandMixFor("kid")!.tune).toBe("mine");
  });
});
