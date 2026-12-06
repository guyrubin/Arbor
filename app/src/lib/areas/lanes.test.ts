import { describe, expect, it } from "vitest";
import { ALL_MILESTONES } from "../milestoneData";
import { DOMAIN_IDS, domainDef, type DomainId } from "../domains/registry";
import { shelfOfMilestone } from "../milestones/selectByShelf";
import { shelfDef } from "../shelves/registry";
import { areaLanes, areaShelves, noReadyIdea, noticeLane, olderBand, programLane, type AreaLaneInput } from "./lanes";
import { triedItEntry, triedItId, lastTried, changeOrder, triedToday } from "./triedIt";
import { areaPageFromQuery, areaPageHash } from "./areaRoute";
import { verdictTextTokens } from "../../../scripts/capture/verdict-tokens.mjs";
import type { Milestone } from "../../types";

/* H17 (Arbor 2.0, board CAP-Areas) — every area opens the same six lanes;
   an empty lane says why; notice items come from the catalogue for the
   child's age; Talking is complete to its sources. Synthetic data only. */

const NOW = new Date(2026, 11, 2, 10, 30);
const fresh = (): Milestone[] => ALL_MILESTONES.map((m) => ({ ...m, checked: false }));
const input = (domain: DomainId, months: number | null, extra: Partial<AreaLaneInput> = {}): AreaLaneInput => ({
  domain, lang: "en", childId: "child-a", childName: "Sam", gender: null,
  comparisonMonths: months, ageMonths: months, milestones: fresh(), now: NOW, ...extra,
});

describe("H17 · the six lanes, every area", () => {
  it("all eight areas of the 42-sub-area registry return the same six lanes", () => {
    expect(DOMAIN_IDS).toHaveLength(8);
    expect(DOMAIN_IDS.reduce((n, d) => n + domainDef(d).subAreas.length, 0)).toBe(42);
    for (const d of DOMAIN_IDS) for (const months of [10, 20, 40, 60, 80, 120, null]) {
      const lanes = areaLanes(input(d, months));
      expect(Object.keys(lanes).sort(), `${d}@${months}`).toEqual(["ai", "doToday", "domain", "notice", "others", "play", "program"]);
      expect(lanes.ai.length, d).toBeGreaterThan(0);
      expect(lanes.others.button.en).toBeTruthy();
    }
  });

  it("Talking at 40 months is full to its sources: three catalogue items with sources, a sourced practice, a play game, Talk Together", () => {
    const lanes = areaLanes(input("talking", 40));
    expect(lanes.notice.kind).toBe("catalogue");
    if (lanes.notice.kind !== "catalogue") return;
    expect(lanes.notice.items).toHaveLength(3);
    for (const m of lanes.notice.items) {
      expect(shelfOfMilestone(m)).toBe("words");
      expect(m.source?.org, m.id).toBeTruthy();
      expect(m.ageMonths! <= 40 + 6).toBe(true);
    }
    expect(lanes.doToday?.kind).toBe("practice");
    expect(lanes.doToday?.source?.label).toBeTruthy();
    expect(lanes.doToday!.ageMonths! <= 40).toBe(true);
    expect(lanes.play.kind).toBe("activity");
    expect(lanes.program.kind).toBe("start");
    if (lanes.program.kind === "start") expect(lanes.program.name).toBe("Talk Together");
    expect(lanes.others.door).toEqual({ kind: "pro", for: "slp" });
  });

  it("notice items come from the catalogue for the child's age and the area's shelves only", () => {
    for (const d of DOMAIN_IDS) for (const months of [12, 30, 48]) {
      const lane = noticeLane(input(d, months));
      if (lane.kind !== "catalogue") continue;
      const shelves = areaShelves(d);
      for (const m of lane.items) {
        expect(shelves).toContain(shelfOfMilestone(m));
        expect(m.checked).toBe(false);
      }
    }
  });

  it("an empty lane says why instead of disappearing", () => {
    expect(noticeLane(input("talking", null))).toEqual({ kind: "empty", reason: "no-age" });
    const family = areaLanes(input("family", 30));
    expect(family.notice.kind).toBe("empty");
    expect(family.play.kind).toBe("empty");
    expect(family.program).toEqual({ kind: "none", practices: 4 });
    expect(areaLanes(input("body", 30)).play.kind).toBe("stories");
    expect(programLane(input("moving", 30))).toEqual({ kind: "none", practices: 19 });
  });

  it("past the catalogue the lanes run on the parent's words (6–8, 9–12), never an age line", () => {
    expect(olderBand(66)).toBeNull();
    expect(olderBand(80)).toBe("6-8");
    expect(olderBand(120)).toBe("9-12");
    for (const d of DOMAIN_IDS) for (const months of [80, 120]) {
      const lanes = areaLanes(input(d, months));
      expect(lanes.notice.kind, d).toBe("listen");
      if (lanes.notice.kind === "listen") expect(lanes.notice.items).toHaveLength(3);
      expect(lanes.program.kind, d).toBe("older");
      expect(lanes.doToday, `${d}@${months}`).not.toBeNull();
      expect(lanes.doToday!.kind).not.toBe("practice");
    }
  });

  it("do today is never ahead of the child's age", () => {
    for (const d of DOMAIN_IDS) for (const months of [6, 14, 26, 38, 50, 62]) {
      const a = areaLanes(input(d, months)).doToday;
      if (a?.kind === "practice") expect(a.ageMonths!, `${d}@${months}`).toBeLessThanOrEqual(months);
    }
  });

  it("a running program in the area leads its lane with its week", () => {
    const rows = [{ id: "talk-together.2026-11-11", programId: "talk-together", startedAt: "2026-11-11", enrolledAt: "2026-11-11T08:00:00.000Z", week: 1, status: "active" }];
    const lane = programLane(input("talking", 30, { programRows: rows }));
    expect(lane.kind).toBe("running");
    if (lane.kind === "running") { expect(lane.week).toBeGreaterThanOrEqual(3); expect(lane.weeks).toBeGreaterThan(lane.week - 1); }
    expect(programLane(input("moving", 30, { programRows: rows })).kind).toBe("none");
  });

  it("V15: a paused enrolment keeps the week it was paused in, read from the enrolment, not a static week", () => {
    const row = (over: Record<string, unknown>) => ({ id: "talk-together.2026-10-01", programId: "talk-together", startedAt: "2026-10-01", enrolledAt: "2026-10-01T08:00:00.000Z", currentWeek: 1, status: "paused", baseline: { childProxy: null, capturedAt: null }, updatedAt: "2026-10-01T08:00:00.000Z", ...over });
    // Paused on day 15 → week 3, whatever today is (NOW is 2 Dec, nine weeks on).
    const paused = programLane(input("talking", 30, { programRows: [row({ pausedAt: "2026-10-16" })] }));
    expect(paused).toMatchObject({ kind: "running", week: 3, paused: true });
    // The same enrolment, active, reads today's week from its start day.
    const active = programLane(input("talking", 30, { programRows: [row({ status: "active" })] }));
    expect(active.kind).toBe("running");
    if (active.kind === "running") { expect(active.paused).toBe(false); expect(active.week).toBe(Math.min(active.weeks, 10)); }
    // A paused week moves with pausedAt: no fixed number survives a different record.
    expect(programLane(input("talking", 30, { programRows: [row({ pausedAt: "2026-10-03" })] }))).toMatchObject({ kind: "running", week: 1, paused: true });
  });

  it("V15: a finished enrolment never shows as a running week; the lane offers a fresh start with the real finish date", () => {
    const done = { id: "talk-together.2026-09-01", programId: "talk-together", startedAt: "2026-09-01", enrolledAt: "2026-09-01T08:00:00.000Z", currentWeek: 6, status: "done", finishedAt: "2026-10-20T09:00:00.000Z", baseline: { childProxy: null, capturedAt: null }, updatedAt: "2026-10-20T09:00:00.000Z" };
    const lane = programLane(input("talking", 30, { programRows: [done] }));
    expect(lane.kind).toBe("start");
    if (lane.kind === "start") { expect(lane.programId).toBe("talk-together"); expect(lane.finishedAt).toBe("2026-10-20T09:00:00.000Z"); }
    // No record of finishing → no finished date.
    const fresh = programLane(input("talking", 30));
    expect(fresh.kind === "start" && fresh.finishedAt).toBeFalsy();
  });

  it("V15: noReadyIdea is true only when Do today, Play it and Program are all empty (Family for a baby)", () => {
    expect(noReadyIdea(areaLanes(input("family", 5)))).toBe(true);
    expect(noReadyIdea(areaLanes(input("talking", 5)))).toBe(false);
    for (const d of DOMAIN_IDS) for (const months of [14, 30, 50, 80, 120]) {
      const l = areaLanes(input(d, months));
      expect(noReadyIdea(l), `${d}@${months}`).toBe(!l.doToday && l.play.kind === "empty" && (l.program.kind === "none" || l.program.kind === "older"));
    }
  });

  it("no lane word is a verdict", () => {
    for (const d of DOMAIN_IDS) {
      const lanes = areaLanes(input(d, 40));
      const words = [...lanes.ai.map((x) => x.text.en), lanes.others.what.en, lanes.doToday?.why ?? ""].join(" ");
      expect(verdictTextTokens([words]), d).toBe(0);
    }
  });
});

describe("H37 · tried it", () => {
  const lanes = areaLanes(input("talking", 40));
  const act = lanes.doToday!;
  it("writes its own row, never the daily practice dose id", () => {
    const row = triedItEntry(act, "harder", "child-a", NOW);
    expect(row.id).toBe(triedItId("child-a", act.id, NOW));
    expect(row.id.startsWith("areaTry.child-a.")).toBe(true);
    expect(row.id.startsWith("practice.")).toBe(false);
    expect(row).toMatchObject({ source: "practice", status: "completed", triedIt: "harder", practiceId: act.id, shelf: "words" });
    expect(triedToday([row], "child-a", act.id, NOW)?.triedIt).toBe("harder");
  });
  it("the last answer orders the variations: after harder, easier first; after easier, harder first", () => {
    const yesterday = new Date(NOW.getTime() - 86_400_000);
    expect(lastTried([triedItEntry(act, "harder", "child-a", yesterday)], "child-a", act.id, NOW)).toBe("harder");
    expect(lastTried([triedItEntry(act, "harder", "child-a", NOW)], "child-a", act.id, NOW)).toBeNull();
    expect(changeOrder("harder")).toBe("easier-first");
    expect(changeOrder("easier")).toBe("harder-first");
  });
});

describe("H17 · the area's address", () => {
  it("#/development?view=area&area=<domain> opens the page; ?area= alone stays the map row", () => {
    expect(areaPageFromQuery(new URLSearchParams("view=area&area=talking"))).toBe("talking");
    expect(areaPageFromQuery(new URLSearchParams("area=talking"))).toBeNull();
    expect(areaPageFromQuery(new URLSearchParams("view=area&area=nope"))).toBeNull();
    expect(areaPageHash("body")).toBe("/development?view=area&area=body");
    for (const d of DOMAIN_IDS) expect(areaShelves(d).every((s) => shelfDef(s).domain === d)).toBe(true);
  });
});
