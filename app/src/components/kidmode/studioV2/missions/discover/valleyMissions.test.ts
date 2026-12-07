/** Valley Missions discovery (missions/discover): which missions the valley may offer a child,
 *  walked through the REAL gates (openRooms → roomsForChild, the missions' own entry fits), at
 *  48 / 60 / 84 / 108 months and no age, EN and HE; the deterministic rotation; the switch off;
 *  and the ending's "next in the valley", which never names the same or an ineligible mission.
 *  Synthetic children only; session-local memory only. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openRooms } from "../../../kidSession";
import { MISSIONS_FLAG_KEY, resetMissionsFlagForTests } from "../missionsFlag";
import { mysteryRead } from "../mystery/mysteryStore";
import { mysteryStart } from "../mystery/mysteryMission";
import { mysteryWrite } from "../mystery/mysteryStore";
import { VALLEY_MISSIONS, VALLEY_MISSION_ROOM, clearValleyLaunch, launchValleyMission, markValleyFinished, resetValleyForTests, valleyFinished, valleyInvite, valleyLaunchFor, valleyMissionsFor, valleyNextFor, valleyTurn, type ValleyMissionId } from "./valleyMissions";
import { valleyCopy } from "./valleyCopy";

const NOW = new Date(Date.UTC(2026, 11, 6));
const child = (m: number | null) => (m === null ? { id: "synthetic-unknown" } : { id: `synthetic-${m}`, ageMonths: m, ageMonthsAsOf: "2026-12-06" }) as never;
const store = new Map<string, string>();

beforeEach(() => {
  store.clear(); resetMissionsFlagForTests(); resetValleyForTests(); mysteryWrite(null);
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
});
afterEach(() => { vi.unstubAllGlobals(); resetMissionsFlagForTests(); resetValleyForTests(); mysteryWrite(null); });

/** What each age is offered (the rooms' own entries, nothing widened). */
const EXPECTED: Record<string, ValleyMissionId[]> = {
  48: ["lantern-run", "valley-festival"],          // under six: Toybox, Story, Cozy open; no trail
  60: ["lantern-run", "valley-festival"],
  84: ["lantern-run", "valley-festival", "missing-sign", "valley-band", "bottle-post"], // 6–8: the Lost Tune and the Bottle Post too
  108: [],                               // 9+: the 6–8 activities are held, so no mission entry shows
  unknown: [],                           // never guessed
};

describe("eligibility per age (EN/HE, the real gates)", () => {
  for (const m of [48, 60, 84, 108, null] as const) for (const lang of ["en", "he"] as const) {
    const key = m === null ? "unknown" : String(m);
    it(`${key} months, ${lang}`, () => {
      const c = child(m);
      const rooms = openRooms(c, null, lang, NOW);
      const offered = valleyMissionsFor(c, lang, rooms, NOW);
      expect(offered).toEqual(EXPECTED[key]);
      for (const id of offered) expect(rooms).toContain(VALLEY_MISSION_ROOM[id]);
    });
  }
  it("a room the parent's sheet closed takes its mission out (never widened)", () => {
    const c = child(84);
    expect(valleyMissionsFor(c, "en", openRooms(c, ["toybox", "cozy"], "en", NOW), NOW)).toEqual(["lantern-run"]);
    expect(valleyMissionsFor(c, "en", ["story", "trail"], NOW)).toEqual(["valley-festival", "missing-sign", "bottle-post"]);
  });
  it("the switch off (?missions=0 stored) offers nothing at any age", () => {
    store.set(MISSIONS_FLAG_KEY, "0"); resetMissionsFlagForTests();
    for (const m of [48, 60, 84, 108, null]) expect(valleyMissionsFor(child(m), "en", openRooms(child(m), null, "en", NOW), NOW)).toEqual([]);
  });
  it("without browser storage (switch reads off) nothing is offered", () => {
    vi.unstubAllGlobals(); resetMissionsFlagForTests();
    expect(valleyMissionsFor(child(84), "en", ["toybox", "story", "trail"], NOW)).toEqual([]);
  });
});

describe("rotation (deterministic, session-local)", () => {
  const all = ["lantern-run", "valley-festival", "missing-sign"] as ValleyMissionId[];
  it("turns walk the eligible missions in the valley's order", () => {
    expect([0, 1, 2, 3, 4].map((t) => valleyInvite(all, new Set(), t))).toEqual(["lantern-run", "valley-festival", "missing-sign", "lantern-run", "valley-festival"]);
    expect(valleyInvite(["lantern-run", "valley-festival"], new Set(), 5)).toBe("valley-festival");
  });
  it("missions not yet finished come first; all finished rotates through all", () => {
    expect(valleyInvite(all, new Set(["lantern-run"]), 0)).toBe("valley-festival");
    expect(valleyInvite(all, new Set(["lantern-run", "valley-festival"]), 7)).toBe("missing-sign");
    expect(valleyInvite(all, new Set(all), 1)).toBe("valley-festival");
  });
  it("none eligible: no invite", () => { expect(valleyInvite([], new Set(), 0)).toBeNull(); });
  it("each launch moves this child's turn on; another child keeps its own", () => {
    const opened: string[] = [];
    launchValleyMission("lantern-run", "a", (r) => opened.push(r), undefined, 1000);
    launchValleyMission("valley-festival", "a", (r) => opened.push(r), undefined, 2000);
    expect(opened).toEqual(["toybox", "story"]);
    expect(valleyTurn("a")).toBe(2); expect(valleyTurn("b")).toBe(0);
    markValleyFinished("a", "lantern-run");
    expect([...valleyFinished("a")]).toEqual(["lantern-run"]); expect(valleyFinished("b").size).toBe(0);
  });
});

describe("the ending's next in the valley", () => {
  const subsets = (xs: readonly ValleyMissionId[]): ValleyMissionId[][] => xs.reduce<ValleyMissionId[][]>((acc, x) => [...acc, ...acc.map((s) => [...s, x])], [[]]);
  it("never the same mission, never an ineligible one, for every eligible set and finished set", () => {
    for (const current of VALLEY_MISSIONS) for (const eligible of subsets(VALLEY_MISSIONS)) for (const done of subsets(VALLEY_MISSIONS)) {
      const next = valleyNextFor(current, eligible, new Set(done));
      if (next === null) { expect(eligible.filter((id) => id !== current)).toEqual([]); continue; }
      expect(next).not.toBe(current);
      expect(eligible).toContain(next);
    }
  });
  it("prefers one not finished this session, in the valley's order after the current one", () => {
    expect(valleyNextFor("lantern-run", [...VALLEY_MISSIONS], new Set())).toBe("valley-festival");
    expect(valleyNextFor("lantern-run", [...VALLEY_MISSIONS], new Set(["valley-festival"]))).toBe("missing-sign");
    expect(valleyNextFor("missing-sign", [...VALLEY_MISSIONS], new Set())).toBe("valley-band");
    expect(valleyNextFor("valley-band", [...VALLEY_MISSIONS], new Set())).toBe("bottle-post");
    expect(valleyNextFor("bottle-post", [...VALLEY_MISSIONS], new Set())).toBe("lantern-run");
    expect(valleyNextFor("valley-festival", ["lantern-run", "valley-festival"], new Set(["lantern-run", "valley-festival"]))).toBe("lantern-run");
    expect(valleyNextFor("lantern-run", ["lantern-run"], new Set())).toBeNull();
  });
  it("per real age: a five-year-old's lantern ending points at the festival, never the trail", () => {
    const c = child(60);
    const eligible = valleyMissionsFor(c, "en", openRooms(c, null, "en", NOW), NOW);
    expect(valleyNextFor("lantern-run", eligible, new Set())).toBe("valley-festival");
    expect(valleyNextFor("valley-festival", eligible, new Set())).toBe("lantern-run");
  });
});

describe("the hand-off into a room", () => {
  it("lantern and festival wait for their own room only, then are forgotten", () => {
    launchValleyMission("lantern-run", "a", () => {}, undefined, 1000);
    expect(valleyLaunchFor("toybox", 1500)).toBe("lantern-run");
    expect(valleyLaunchFor("story", 1500)).toBeNull();
    expect(valleyLaunchFor("toybox", 1000 + 10_001)).toBeNull();
    clearValleyLaunch();
    expect(valleyLaunchFor("toybox", 1500)).toBeNull();
  });
  it("the Missing Sign starts its trip on the invite; a trip under way is kept", () => {
    launchValleyMission("missing-sign", "a", () => {}, undefined, 1000);
    expect(mysteryRead("a", 1000)?.stage).toBe("invite");
    mysteryWrite({ ...mysteryStart("a", 2000), stage: "look" });
    launchValleyMission("missing-sign", "a", () => {}, undefined, 2000);
    expect(mysteryRead("a", 2000)?.stage).toBe("look");
  });
  it("going on from the trail's ending closes that trip", () => {
    mysteryWrite({ ...mysteryStart("a", 1000), stage: "finish" });
    launchValleyMission("lantern-run", "a", () => {}, "missing-sign", 1000);
    expect(mysteryRead("a", 1000)).toBeNull();
  });
});

describe("copy", () => {
  it("EN and HE for every mission; Hebrew in Hebrew letters; no numeral, score or count words", () => {
    for (const lang of ["en", "he"] as const) {
      const c = valleyCopy(lang);
      const all = [c.go, c.nextKicker, c.nextGo, ...VALLEY_MISSIONS.flatMap((id) => [c.invite[id], c.next[id]])];
      for (const s of all) { expect(s.trim().length).toBeGreaterThan(1); expect(s).not.toMatch(/\d|score|points|of 3|badge|streak/i); }
      if (lang === "he") for (const s of all) expect(s).toMatch(/[֐-׿]/);
    }
  });
});
