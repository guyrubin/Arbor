/** B-RESID-06: the signed-in production pass's pure verdicts (no browser, no network). */
import { describe, expect, it } from "vitest";
import { entitlementProblems, exportChildIds, PASS_FAMILY, PASS_ORDER, privateExportProblems, suggestedMilestones } from "./signed-in-pass-browser.mjs";
import { RELEASE_VIEWPORTS } from "./capture/release-config.mjs";

const moment = PASS_FAMILY.en.moment;
const exportOf = (extra: Record<string, unknown> = {}, logs: unknown[] = [{ id: "m1", childId: "c1", trigger: moment, kept: "by_herself", behaviorType: "Moment" }]) => ({
  exportedAt: "2026-12-01T00:00:00.000Z",
  profile: { id: "c1", name: "Noa" },
  collections: { behaviorLogs: logs, milestones: [] },
  serverData: { memoryEvents: [], shares: [] },
  exportReceipt: { status: "complete", serverData: "included", collections: {} },
  ...extra,
});
const facts = { childId: "c1", childName: "Noa", moment, otherNames: ["Lior", "ליאור"], otherIds: ["c2"], exclusive: true };

describe("private export verdict", () => {
  it("accepts the one child and its one kept moment", () => {
    expect(privateExportProblems(exportOf(), facts)).toEqual([]);
  });
  it("refuses another child's id, name or rows", () => {
    expect(privateExportProblems(exportOf({}, [{ trigger: moment, kept: "by_herself", childId: "c1" }, { trigger: "x", childId: "c2" }]), facts).join()).toMatch(/other child ids: c2/);
    expect(privateExportProblems(exportOf({ note: "Lior slept" }), facts).join()).toMatch(/another child's name Lior/);
    expect(privateExportProblems(exportOf({}, [...exportOf().collections.behaviorLogs, { trigger: "seeded", childId: "c1" }]), facts).join()).toMatch(/2 rows/);
  });
  it("refuses a missing or re-kinded moment and a missing server ledger", () => {
    expect(privateExportProblems(exportOf({}, []), facts).join()).toMatch(/0 times/);
    expect(privateExportProblems(exportOf({}, [{ trigger: moment, kept: "said", childId: "c1" }]), facts).join()).toMatch(/kept as "said"/);
    expect(privateExportProblems(exportOf({ exportReceipt: { status: "incomplete", serverData: "unavailable" } }), facts).join()).toMatch(/server ledger/);
  });
  it("does not read a name inside a longer word as that name", () => {
    expect(privateExportProblems(exportOf({ note: "Liorana" }), facts)).toEqual([]);
  });
  it("collects every child id once", () => {
    expect(exportChildIds({ profile: { id: "a" }, x: [{ childId: "a" }, { deep: { childId: "b" } }] })).toEqual(["a", "b"]);
  });
});

describe("entitlement verdict (never a comp, never the admin)", () => {
  const trial = { plan: "plus", source: "trial", status: "in_trial", provider: "none", enforced: true, isAdmin: false };
  it("accepts a new production account's trial", () => {
    expect(entitlementProblems(trial, { production: true })).toEqual([]);
  });
  it("refuses a comp, the env lists and the admin", () => {
    expect(entitlementProblems({ ...trial, source: "env", provider: "comp", plan: "family", status: "active" }, { production: true }).join()).toMatch(/comp.*env/);
    expect(entitlementProblems({ ...trial, isAdmin: true }, { production: true }).join()).toMatch(/isAdmin/);
  });
  it("refuses a paid or free state on a brand-new production account", () => {
    expect(entitlementProblems({ ...trial, source: "store", status: "active", provider: "stripe" }, { production: true }).join()).toMatch(/not a new account's trial/);
  });
  it("accepts the unenforced local sandbox only off production", () => {
    const local = { plan: "plus", source: "beta_unenforced", status: "active", enforced: false, isAdmin: false };
    expect(entitlementProblems(local, { production: false })).toEqual([]);
    expect(entitlementProblems(local, { production: true })).not.toEqual([]);
  });
});

describe("pass shape", () => {
  it("runs every release cell, phone and desktop in both languages first", () => {
    expect([...PASS_ORDER].sort()).toEqual(RELEASE_VIEWPORTS.map((v: { id: string }) => v.id).sort());
    expect(PASS_ORDER.slice(0, 2)).toEqual(["mobile-en", "desktop-he"]);
  });
  it("maps suggested milestones to their catalogue ages", () => {
    expect(suggestedMilestones(["a", "a", "z"], [{ id: "a", ageMonths: 6 }])).toEqual([{ id: "a", ageMonths: 6 }, { id: "z", ageMonths: null }]);
  });
});
