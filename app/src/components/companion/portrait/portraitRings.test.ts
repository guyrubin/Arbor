import { describe, expect, it } from "vitest";
import { ALL_MILESTONES } from "../../../lib/milestoneData";
import { groupMilestonesByShelf } from "../../../lib/milestones/shelfMap";
import { toObservations } from "../../../lib/observations";
import type { BehaviorLog, Milestone } from "../../../types";
import { DOMAIN_IDS } from "../../../lib/domains/registry";
import { fileOnRecord, keptByArea, LEAF_CAPACITY, leafSlots, placePattern, portraitLeaves, recordSummary, recordWeeks, unfiledCount, wedgePath } from "./portraitRings";
import { journalCounts } from "../../moments/momentsModel";
import type { Observation } from "../../../lib/observations";
import { PORTRAIT_RINGS_COPY } from "./portraitRingsCopy";

/* H15 / H25 (Arbor 2.0) — the rings' read model. Invented words only. */
const NOW = new Date("2026-11-20T12:00:00");
const ago = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString();
const log = (id: string, d: number, over: Partial<BehaviorLog> = {}): BehaviorLog => ({ id, timestamp: ago(d), behaviorType: "Moment", durationMinutes: 0, trigger: `words ${id}`, shelf: "words", ...over });
const child = { id: "c1" };

describe("portraitLeaves", () => {
  it("files each parent-written entry on its area, oldest first, and drops a future one", () => {
    const logs = [log("a", 3), log("b", 9), log("c", -2), log("d", 1, { shelf: "feelings", behaviorType: "Transition Refusal" })];
    const leaves = portraitLeaves(toObservations({ behaviorLogs: logs }, child), [], logs, NOW);
    expect(leaves.talking.map(l => l.id)).toEqual(["behaviorLogs:b", "behaviorLogs:a"]);
    expect(leaves.feelings.map(l => l.kind)).toEqual(["hard"]);
    expect(leaves.moving).toEqual([]);
  });

  it("a thing seen is one leaf, and the words kept for it are its words, not a second leaf", () => {
    const words = groupMilestonesByShelf(ALL_MILESTONES.map(m => ({ ...m }))).words;
    const ms: Milestone[] = ALL_MILESTONES.map(m => (m.id === words[0].id ? { ...m, checked: true, observationStatus: "yes" as const, observationUpdatedAt: ago(2), observedAt: ago(2) } : { ...m }));
    const obs = toObservations({ milestones: ms, keepsakes: [{ milestoneId: words[0].id, note: "He said it at the door.", noticedOn: ago(2).slice(0, 10), createdAt: ago(2) } as never] }, child);
    const leaves = portraitLeaves(obs, ms, [], NOW);
    const seen = DOMAIN_IDS.flatMap(d => leaves[d]).filter(l => l.milestoneId === words[0].id);
    expect(seen).toHaveLength(1);
    expect(seen[0].kind).toBe("seen");
    expect(seen[0].words).toBe("He said it at the door.");
  });
});

describe("S5C2-01 · one filing for every My child page", () => {
  // Invented record: words, an unfiled moment, a practice the parent did, a thing seen
  // whose record areas differ from its Seen-it area, a child's own practice, a check.
  const hands = groupMilestonesByShelf(ALL_MILESTONES.map(m => ({ ...m }))).food[0];
  const ms: Milestone[] = ALL_MILESTONES.map(m => (m.id === hands.id ? { ...m, checked: true, observationStatus: "yes" as const, observationUpdatedAt: ago(4), observedAt: ago(4) } : { ...m }));
  const logs = [log("a", 1), log("u", 2, { shelf: undefined }), log("f", 3, { shelf: "feelings" })];
  const extra: Observation[] = [
    { id: "actionLoops:p1", origin: "actionLoops", childId: "c1", at: ago(5), domains: ["hands"], kind: "practice", value: { type: "practice", activity: "practice:x" }, source: "parent_typed", ageMonthsAtObservation: null, corrected: false } as unknown as Observation,
    { id: "speechAttempts:k1", origin: "speechAttempts", childId: "c1", at: ago(1), domains: ["talking"], kind: "practice", value: { type: "practice", activity: "speech:s" }, source: "kid_practice", ageMonthsAtObservation: null, corrected: false } as unknown as Observation,
    { id: "screenings:s1", origin: "screenings", childId: "c1", at: ago(1), domains: ["talking"], kind: "parent_reflection", value: { type: "check", bandId: "b" }, source: "parent_typed", ageMonthsAtObservation: null, corrected: false } as unknown as Observation,
  ];
  const obs = [...toObservations({ behaviorLogs: logs, milestones: ms }, child), ...extra];

  it("Moments' chips count exactly the Portrait's leaves per area, and All is filed plus not filed yet", () => {
    const leaves = portraitLeaves(obs, ms, logs, NOW);
    const chips = journalCounts(fileOnRecord(obs, ms));
    const byArea = keptByArea(leaves);
    for (const a of chips.areas) expect(byArea[a.domain], a.domain).toBe(a.n);
    expect(chips.all).toBe(recordSummary(leaves).things + unfiledCount(obs, ms));
    expect(unfiledCount(obs, ms)).toBe(1);
  });

  it("a thing seen files on its Seen-it area only; a practice the parent did is a leaf; a child's own practice and a check never are", () => {
    const leaves = portraitLeaves(obs, ms, logs, NOW);
    const ids = DOMAIN_IDS.flatMap(d => leaves[d].map(l => `${d}:${l.id}`));
    expect(ids).toContain(`body:milestones:${hands.id}`);
    expect(ids.filter(x => x.endsWith(`milestones:${hands.id}`))).toHaveLength(1);
    expect(ids).toContain("hands:actionLoops:p1");
    expect(ids.some(x => x.includes("speechAttempts:") || x.includes("screenings:"))).toBe(false);
  });
});

describe("geometry", () => {
  it("every wedge is the same sector, whatever it holds", () => {
    const sizes = DOMAIN_IDS.map(d => wedgePath(d).match(/A(\d+),\1/g));
    for (const s of sizes) expect(s).toEqual(["A262,262", "A92,92"]);
  });
  it("leaves sit inside out, and a full wedge draws its newest", () => {
    const many = Array.from({ length: LEAF_CAPACITY + 3 }, (_, i) => i);
    const { drawn, slots } = leafSlots("talking", many);
    expect(drawn).toHaveLength(LEAF_CAPACITY);
    expect(drawn[0]).toBe(3);
    const r = slots.map(s => Math.round(Math.hypot(s.x - 300, s.y - 300)));
    expect(r).toEqual([...r].sort((a, b) => a - b));
  });
});

describe("week by week and the pattern (H25)", () => {
  it("six weeks, newest first, each thing once; an empty week stays", () => {
    const logs = [log("a", 1), log("b", 2), log("c", 20)];
    const leaves = portraitLeaves(toObservations({ behaviorLogs: logs }, child), [], logs, NOW);
    const weeks = recordWeeks(leaves, NOW);
    expect(weeks).toHaveLength(6);
    expect(weeks.map(w => w.leaves.length).reduce((a, b) => a + b, 0)).toBe(3);
    expect(weeks.some(w => w.leaves.length === 0)).toBe(true);
    expect(weeks[0].start > weeks[1].start).toBe(true);
    expect(recordSummary(leaves)).toMatchObject({ things: 3, areas: 1 });
  });
  it("a place shared by most of three or more moments in one area is read; fewer reads nothing", () => {
    const logs = [log("a", 1, { context: "Transit" }), log("b", 3, { context: "Transit" }), log("c", 5, { context: "Home" })];
    const leaves = portraitLeaves(toObservations({ behaviorLogs: logs }, child), [], logs, NOW);
    expect(placePattern(leaves, logs, NOW)).toMatchObject({ domain: "talking", place: "Transit", atPlace: 2 });
    expect(placePattern(leaves, logs.slice(0, 2), NOW)).toBeNull();
    const split = [log("a", 1, { context: "Transit" }), log("b", 3, { context: "Home" }), log("c", 5, { context: "School" })];
    const l2 = portraitLeaves(toObservations({ behaviorLogs: split }, child), [], split, NOW);
    expect(placePattern(l2, split, NOW)).toBeNull();
  });
});

describe("copy (EN + HE)", () => {
  it("both languages carry every key; Hebrew is Hebrew; no score words", () => {
    const en = PORTRAIT_RINGS_COPY.en, he = PORTRAIT_RINGS_COPY.he;
    expect(Object.keys(he).sort()).toEqual(Object.keys(en).sort());
    const flat = (o: unknown): string[] => (typeof o === "string" ? [o] : Object.values(o as object).flatMap(flat));
    for (const [k, v] of Object.entries(he)) for (const s of flat(v)) expect(s, k).toMatch(/[֐-׿]|^\{|^CDC|^\{y\}$/);
    for (const s of [...flat(en), ...flat(he)]) {
      expect(s).not.toMatch(/%|\bon track\b|\bbehind\b|\bdelayed\b|\bscore:/i);
      // Slots only; no stray braces.
      expect(s.replace(/\{\w+\}/g, "")).not.toMatch(/[{}]/);
    }
  });
});

describe("Hebrew slash forms resolve to one form for every profile gender", () => {
  it("no slash survives fill(), for a girl, a boy and no gender", async () => {
    const { fill } = await import("./portraitRingsCopy");
    const flat = (o: unknown): string[] => (typeof o === "string" ? [o] : Object.values(o as object).flatMap(flat));
    for (const s of flat(PORTRAIT_RINGS_COPY.he)) {
      for (const g of ["girl", "boy", undefined]) expect(fill(s, { name: "Noa" }, g), `${g}: ${s}`).not.toMatch(/[א-ת]\/[א-ת]/);
    }
  });
});
