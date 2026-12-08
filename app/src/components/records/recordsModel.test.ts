import { describe, expect, it } from "vitest";
import type { ActionLoopEntry } from "../../actionLoop/model";
import { DOMAIN_IDS, domainDef } from "../../lib/domains/registry";
import type { Observation } from "../../lib/observations";
import type { LeavesByDomain, PortraitLeaf } from "../companion/portrait/portraitRings";
import {
  areaHashWith, areaReturnHash, daysApart, filterEntries, landscapeOf, readIdsFor, recState, returnParam, timelineEntries, togglePick,
} from "./recordsModel";

/* Arbor 3.0 V15 · Lane B1 — the record objects' read model. Synthetic records only. */

function leaf(id: string, domain: PortraitLeaf["domain"], at: string, kind: PortraitLeaf["kind"], value: Observation["value"], subArea?: string): PortraitLeaf {
  const observation = { id, childId: "child-a", at, domains: [domain], subArea, kind: "moment", value, source: "parent_typed", origin: id.split(":")[0], ageAtObservationMonths: 30, pretermCorrected: false } as unknown as Observation;
  return { id, domain, at, kind, observation };
}
const empty = (): LeavesByDomain => Object.fromEntries(DOMAIN_IDS.map((d) => [d, []])) as unknown as LeavesByDomain;
const q = (s: string) => new URLSearchParams(s);

const W1 = leaf("langObs:w1", "talking", "2026-12-04T18:00:00.000Z", "word", { type: "word", language: "en", phrase: "moon" }, "expressive");
const W2 = leaf("langObs:w2", "talking", "2026-11-27T18:00:00.000Z", "word", { type: "word", language: "en", phrase: "ball" }, "expressive");
const M1 = leaf("behaviorLogs:m1", "talking", "2026-12-07T09:00:00.000Z", "moment", { type: "moment", behaviorType: "moment" });
const H1 = leaf("behaviorLogs:h1", "feelings", "2026-12-06T07:00:00.000Z", "hard", { type: "moment", behaviorType: "tantrum" });
const P1 = leaf("actionLoops:p1", "talking", "2026-12-05T09:00:00.000Z", "note", { type: "practice", activity: "practice:x" });

const row = (over: Partial<ActionLoopEntry>): ActionLoopEntry => ({
  id: "r", recommendation: "Give a two-minute heads-up", source: "today-guidance", capacity: "tiny", status: "accepted", acceptedAt: "2026-12-01T08:00:00.000Z", ...over,
});

describe("Lane B1 · landscape", () => {
  it("counts records filed to a part directly; area-level records stay area-level", () => {
    const land = landscapeOf([W1, W2, M1], "talking");
    expect(land.regions.map((r) => r.id)).toEqual(domainDef("talking").subAreas);
    expect(land.regions.find((r) => r.id === "expressive")).toMatchObject({ count: 2, last: W1.at });
    expect(land.regions.find((r) => r.id === "receptive")).toMatchObject({ count: 0, last: null });
    expect(land.areaLevel).toBe(1);
    expect(land.withRecords).toBe(1);
    expect(land.total).toBe(3);
  });

  it("an unknown or foreign part in the address selects nothing", () => {
    expect(recState(q("view=area&area=talking&sub=expressive"), "talking").sub).toBe("expressive");
    expect(recState(q("view=area&area=talking&sub=sleep"), "talking").sub).toBeNull();
    expect(recState(q("view=area&area=talking&sub=<x>"), "talking").sub).toBeNull();
  });
});

describe("Lane B1 · address", () => {
  it("is deep-linkable and round-trips through a record's return", () => {
    const s = recState(q("view=area&area=talking&sub=expressive&rec=timeline&ta=all&tt=hard&pick=a,b,c&open=a"), "talking");
    expect(s).toEqual({ sub: "expressive", mode: "timeline", ta: "all", tt: "hard", picks: ["a", "b"], open: "a" });
    expect(areaHashWith("talking", s)).toBe("/development?view=area&area=talking&sub=expressive&rec=timeline&ta=all&tt=hard&pick=a%2Cb&open=a");
    const ret = returnParam("talking", s);
    expect(areaReturnHash(ret, "feelings")).toBe(areaHashWith("talking", s));
    // no ret: the plain area page (the shipped slice A address)
    expect(areaReturnHash(null, "feelings")).toBe("/development?view=area&area=feelings");
    // junk ret never leaves the area page
    expect(areaReturnHash("area=nowhere&evil=1&rec=timeline", "talking")).toBe("/development?view=area&area=talking&rec=timeline");
  });

  it("defaults: the timeline opens on the current area and all types; bad values fall back", () => {
    expect(recState(q("rec=timeline"), "talking")).toMatchObject({ mode: "timeline", ta: "talking", tt: "all", picks: [] });
    expect(recState(q("rec=nope&tt=score&ta=mars"), "body")).toMatchObject({ mode: null, ta: "body", tt: "all" });
    // the area filter is dropped from the address when it is the page's own area
    expect(areaHashWith("talking", { mode: "timeline", ta: "talking" })).toBe("/development?view=area&area=talking&rec=timeline");
  });
});

describe("Lane B1 · timeline", () => {
  const leaves = empty();
  leaves.talking.push(W1, M1, P1);
  leaves.feelings.push(H1);
  // the same moment filed in two areas is ONE entry with both areas
  leaves.playing.push({ ...M1, domain: "playing" });
  const loops = [
    row({ id: "done", status: "completed", outcome: "helped", outcomeAt: "2026-12-02T20:00:00.000Z", acceptedAt: "2026-12-01T08:00:00.000Z" }),
    row({ id: "planned", status: "accepted", acceptedAt: "2026-12-03T08:00:00.000Z" }),
    row({ id: "practice", source: "practice", status: "completed", acceptedAt: "2026-12-05T09:00:00.000Z" }),
    row({ id: "fromrec", source: "from-record" }),
    row({ id: "old", status: "superseded" }),
    row({ id: "obs", observation: true }),
    row({ id: "future", acceptedAt: "2027-01-01T08:00:00.000Z" }),
  ];
  const now = new Date("2026-12-08T12:00:00.000Z");
  const entries = timelineEntries(leaves, loops, now);

  it("lists every record once, newest first, typed honestly (a plan is a plan)", () => {
    expect(entries.map((e) => [e.id, e.type])).toEqual([
      ["behaviorLogs:m1", "moment"],
      ["behaviorLogs:h1", "hard"],
      ["actionLoops:p1", "step"],
      ["langObs:w1", "word"],
      ["step:planned", "plan"],
      ["step:done", "step"],
    ]);
    expect(entries[0].areas).toEqual(["talking", "playing"]);
    expect(entries.find((e) => e.id === "step:done")?.areas).toEqual([]);
  });

  it("filters by area and by type", () => {
    expect(filterEntries(entries, "feelings", "all").map((e) => e.id)).toEqual(["behaviorLogs:h1"]);
    expect(filterEntries(entries, "playing", "all").map((e) => e.id)).toEqual(["behaviorLogs:m1"]);
    expect(filterEntries(entries, "all", "plan").map((e) => e.id)).toEqual(["step:planned"]);
    expect(filterEntries(entries, "talking", "step").map((e) => e.id)).toEqual(["actionLoops:p1"]);
    expect(filterEntries(entries, "body", "all")).toEqual([]);
  });

  it("selects at most two to compare; a third is refused, never swapped in", () => {
    let picks: string[] = [];
    picks = togglePick(picks, "a");
    picks = togglePick(picks, "b");
    expect(togglePick(picks, "c")).toEqual(["a", "b"]);
    expect(togglePick(picks, "a")).toEqual(["b"]);
  });

  it("days apart is a date fact", () => {
    expect(daysApart("2026-12-06T07:00:00", "2026-12-04T18:00:00")).toBe(2);
    expect(daysApart("2026-12-04T08:00:00", "2026-12-04T18:00:00")).toBe(0);
  });
});

describe("Lane B1 · connected reads", () => {
  it("part reads first, then the area's own shelf, without repeats, capped", () => {
    const area = () => ["serve-and-return", "reading-aloud", "late-talker-ranges"];
    expect(readIdsFor(["expressive"], ["talking"], area, 3)).toEqual({ sub: ["language-explosion", "late-talker-ranges"], area: ["serve-and-return"] });
    expect(readIdsFor(["hearing_history"], ["talking"], area, 2)).toEqual({ sub: [], area: ["serve-and-return", "reading-aloud"] });
    expect(readIdsFor([], [], area)).toEqual({ sub: [], area: [] });
  });
});
