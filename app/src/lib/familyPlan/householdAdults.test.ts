/**
 * H05 S3/S4 — an adult who leaves the household plan (withoutAdult, householdWithoutAdult) and
 * one child's export of the plan (exportPlanRow, householdExportForChild). Pure; synthetic ids.
 */
import { describe, expect, it } from "vitest";
import { applyChange, createDate, exportPlanRow, householdExportForChild, householdWithoutAdult, setUsualWeek, withoutAdult, type FamilyPlanDate } from "./model";

const ISO = "2026-12-01T09:00:00.000Z";
const OWNER = "synthetic-owner";
const CO = "synthetic-co";
const OTHER = "synthetic-other-co";
const CARER = "carer:g-carer";
const base = (id: string, extra: Partial<FamilyPlanDate> = {}): FamilyPlanDate => ({ ...createDate({ id, kind: "event", title: "Synthetic date", date: "2026-12-10", origin: "manual", childIds: ["kid-a"] }, OWNER, ISO), ...extra });

describe("H05 S3 · withoutAdult", () => {
  it("holder and request lose uid, email and grantId and keep only the role; history loses the uid; an open request is closed", () => {
    const row = base("d1", {
      holder: { uid: CO, role: "co_parent", email: "co@example.test", grantId: "g-co" },
      request: { toUid: CO, toEmail: "co@example.test", grantId: "g-co", fromUid: OWNER, note: "Can you?", askedAt: ISO, forVersion: 1, status: "asked" },
      history: [{ at: ISO, kind: "added", by: OWNER }, { at: ISO, kind: "asked", by: OWNER, who: CO }, { at: ISO, kind: "took", by: CO }],
    });
    const out = withoutAdult(row, { uids: [CO], grantIds: ["g-co"] });
    expect(out.holder).toEqual({ uid: "", role: "co_parent" });
    expect(out.request).toEqual({ toUid: "", fromUid: OWNER, note: "Can you?", askedAt: ISO, forVersion: 1, status: "closed" });
    expect(out.history).toEqual([{ at: ISO, kind: "added", by: OWNER }, { at: ISO, kind: "asked", by: OWNER }, { at: ISO, kind: "took" }]);
    expect(JSON.stringify(out)).not.toMatch(/synthetic-co|co@example|g-co/);
    // Twice is a no-op (the same object).
    expect(withoutAdult(out, { uids: [CO], grantIds: ["g-co"] })).toBe(out);
  });

  it("the owner and other adults are untouched; a row that never named the adult is the same object", () => {
    const row = base("d2", { holder: { uid: OTHER, role: "co_parent", email: "other@example.test", grantId: "g-other" } });
    expect(withoutAdult(row, { uids: [CO], grantIds: ["g-co"] })).toBe(row);
    expect(householdWithoutAdult([row, base("d3")], { uids: [CO] })).toEqual([]);
  });

  it("a carer is matched by `carer:<grantId>` and by the grant id", () => {
    const row = base("d4", { request: { toUid: CARER, toEmail: "carer@example.test", grantId: "g-carer", fromUid: OWNER, note: "", askedAt: ISO, forVersion: 1, status: "accepted" }, holder: { uid: CARER, role: "carer", grantId: "g-carer" } });
    const byGrant = withoutAdult(row, { uids: [], grantIds: ["g-carer"] });
    expect(byGrant.holder).toEqual({ uid: "", role: "carer" });
    expect(byGrant.request).toMatchObject({ toUid: "", status: "accepted" });
    expect(byGrant.request).not.toHaveProperty("toEmail");
    expect(withoutAdult(row, { uids: [CARER] }).holder).toEqual({ uid: "", role: "carer" });
  });

  it("the usual week loses only the adult's line", () => {
    let week = setUsualWeek(null, OWNER, "Mornings", OWNER, ISO);
    week = setUsualWeek(week, CO, "Thursdays", OWNER, ISO);
    week = setUsualWeek(week, OTHER, "Weekends", OWNER, ISO);
    const out = withoutAdult(week, { uids: [CO] });
    expect(out.usual).toEqual({ [OWNER]: "Mornings", [OTHER]: "Weekends" });
    expect(withoutAdult(out, { uids: [CO] })).toBe(out);
  });

  it("a change applied to a date whose holder left asks nobody again", () => {
    const row = withoutAdult(base("d5", { holder: { uid: CO, role: "co_parent", grantId: "g-co" } }), { uids: [CO] });
    const changed = applyChange(row, { date: "2026-12-11" }, OWNER, ISO, "");
    expect(changed.request?.status).not.toBe("asked");
    expect(changed.holder).toBeNull();
  });
});

describe("H05 S4 · one child's export", () => {
  it("only this child's dates, the family's and the usual week; legacy rows join, the household copy wins by id", () => {
    const household = [
      base("mine", { childIds: ["kid-a"], title: "household copy" }),
      base("sib", { childIds: ["kid-b"] }),
      base("fam", { childIds: [] }),
      base("old-family"),
    ].map((r, i) => (i === 3 ? (({ childIds: _c, ...rest }) => rest)(r) as FamilyPlanDate : r));
    const legacy = [base("mine", { title: "old copy" }), base("old-only")];
    const out = householdExportForChild(household, legacy, "kid-a", OWNER);
    expect(out.map((r) => r.id)).toEqual(["mine", "fam", "old-family", "old-only"]);
    expect(out[0].title).toBe("household copy");
  });

  it("exportPlanRow keeps the owner's entries and the request status, and keeps other adults' usual lines without their uid", () => {
    const row = base("x", { request: { toUid: CO, toEmail: "co@example.test", fromUid: OWNER, note: "", askedAt: ISO, forVersion: 1, status: "asked" } });
    expect(exportPlanRow(row, OWNER).request).toMatchObject({ toUid: "", fromUid: OWNER, status: "asked" });
    const week = setUsualWeek(setUsualWeek(null, OWNER, "Mornings", OWNER, ISO), CO, "Thursdays", OWNER, ISO);
    expect(exportPlanRow(week, OWNER).usual).toEqual({ [OWNER]: "Mornings", "other adult 1": "Thursdays" });
    const own = base("y");
    expect(exportPlanRow(own, OWNER)).toBe(own);
  });
});
