import { describe, expect, it } from "vitest";
import { assessWindow, syntheticCost, transitions } from "./aiOpsRehearsal.js";
import { familyDailyCostReport } from "../src/server/familyCostReport.js";

const rates = { audioMinute: 1200, narrationThousand: 3000 };
const day = "2032-01-02";
const report = (billedMs?: number) => familyDailyCostReport({
  date: day, costs: [{ familyId: "synthetic-family", memberUids: ["alpha", "beta"], routes: {
    realtime_audio: syntheticCost({ route: "realtime_audio", observedMs: 450_000, billedMs }, rates),
    book_narration: syntheticCost({ route: "book_narration", billedCharacters: 250 }, rates),
  } }],
  rollups: ["alpha", "beta"].map(uid => ({ uid, firstSeen: day, activeDays: [day], source: null, market: null })),
  coParents: [{ ownerUid: "alpha", recipientUid: "beta" }],
});

describe("B-AIOPS-01 rehearsal of explicit provider units", () => {
  it("folds two parents and prices the invoice quantities, without claiming reconciliation", () => {
    expect(report(30_000)).toMatchObject({ billMatch: "partial", pricedCalls: 2, activeHouseholds: 1,
      householdsFolded: 1, estimatedCostUsd: 0.00135, gaps: [] });
    expect(report()).toMatchObject({ pricedCalls: 1, gaps: [{ route: "realtime_audio", calls: 1 }] });
  });
  it.each([undefined, NaN, 0, -1, 1.5, Number.MAX_SAFE_INTEGER])("keeps missing, invalid or unsafe amounts unpriced (%s)", units => {
    expect(syntheticCost({ route: "book_narration", billedCharacters: units }, rates)).toEqual({ calls: 1, unpricedCalls: 1 });
    expect(syntheticCost({ route: "realtime_audio", billedMs: 1000 }, { audioMinute: units })).toEqual({ calls: 1, unpricedCalls: 1 });
  });
  it("rounds fractional micros upwards without using observed connection time", () => {
    expect(syntheticCost({ route: "realtime_audio", billedMs: 1, observedMs: 80_000 }, rates).estimatedCostUsd).toBe(0.000001);
  });
});

describe("B-AIOPS-03 disabled monitoring rehearsal", () => {
  const policy = { minSamples: 20, max5xxBps: 1000, max504Bps: 500, deadlineMs: 15_000 };
  const ok = Array.from({ length: 20 }, () => ({ status: 200, elapsedMs: 800 }));
  const quiet = assessWindow(ok, policy)!;
  it("fires each threshold once, then resolves on healthy evidence only", () => {
    const busy = assessWindow([...ok.slice(2), { status: 504, elapsedMs: 15_050 }, { status: 503, elapsedMs: 15_000 }], policy)!;
    expect(quiet).toEqual({ server5xx: false, gateway504: false, latency: false });
    expect(busy).toEqual({ server5xx: true, gateway504: true, latency: true });
    expect(transitions(quiet, busy)).toEqual(["server5xx", "gateway504", "latency"].map(signal => ({ signal, state: "firing" })));
    expect(transitions(busy, busy)).toEqual([]);
    expect(transitions(busy, assessWindow(ok.slice(1), policy))).toEqual([]);
    expect(transitions(busy, assessWindow([...ok, { status: 0, elapsedMs: NaN }], policy))).toEqual([]);
    expect(transitions(busy, quiet).map(e => e.state)).toEqual(["resolved", "resolved", "resolved"]);
  });
  it("tracks 504 independently and applies the coach latency boundary separately", () => {
    expect(assessWindow([{ status: 504, elapsedMs: 15_000 }, ...ok.slice(1)], policy)).toEqual({ ...quiet, gateway504: true });
    const slow = ok.map(() => ({ status: 200, elapsedMs: 30_000 }));
    expect(assessWindow(slow, policy)?.latency).toBe(true);
    expect(assessWindow(slow, { ...policy, deadlineMs: 45_000 })?.latency).toBe(false);
    expect(() => assessWindow(ok, { ...policy, max5xxBps: 0 })).toThrow();
  });
});
