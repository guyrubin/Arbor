/**
 * H05 S3/S4 — an adult who leaves the household plan (withoutAdult, householdWithoutAdult) and
 * one child's export of the plan (exportPlanRow, householdExportForChild). Pure; synthetic ids.
 */
import { describe, expect, it } from "vitest";
import { addDeparted, applyChange, createDate, departedKey, exportPlanRow, householdExportForChild, householdWithoutAdult, isCovered, parseDeparted, readmitDeparted, setUsualWeek, stateOf, withoutAdult, withoutDeparted, type FamilyPlanDate } from "./model";
import { planCounts } from "./week";

const ISO = "2026-12-01T09:00:00.000Z";
const OWNER = "synthetic-owner";
const CO = "synthetic-co";
const OTHER = "synthetic-other-co";
const CARER = "carer:g-carer";
// A past date unless a test says otherwise (TODAY): past dates keep the role of an adult who left.
const TODAY = "2026-12-08";
const PAST = "2026-11-20";
const AHEAD = "2026-12-15";
const base = (id: string, extra: Partial<FamilyPlanDate> = {}): FamilyPlanDate => ({ ...createDate({ id, kind: "event", title: "Synthetic date", date: PAST, origin: "manual", childIds: ["kid-a"] }, OWNER, ISO), ...extra });

describe("H05 S3 · withoutAdult", () => {
  it("holder and request lose uid, email and grantId and keep only the role; history loses the uid; an open request is closed", () => {
    const row = base("d1", {
      holder: { uid: CO, role: "co_parent", email: "co@example.test", grantId: "g-co" },
      request: { toUid: CO, toEmail: "co@example.test", grantId: "g-co", fromUid: OWNER, note: "Can you?", askedAt: ISO, forVersion: 1, status: "asked" },
      history: [{ at: ISO, kind: "added", by: OWNER }, { at: ISO, kind: "asked", by: OWNER, who: CO }, { at: ISO, kind: "took", by: CO }],
    });
    const out = withoutAdult(row, { uids: [CO], grantIds: ["g-co"] }, { today: TODAY });
    expect(out.holder).toEqual({ uid: "", role: "co_parent" });
    expect(out.request).toEqual({ toUid: "", fromUid: OWNER, note: "Can you?", askedAt: ISO, forVersion: 1, status: "closed" });
    expect(out.history).toEqual([{ at: ISO, kind: "added", by: OWNER }, { at: ISO, kind: "asked", by: OWNER, whoRole: "co_parent" }, { at: ISO, kind: "took", byRole: "co_parent" }]);
    expect(JSON.stringify(out)).not.toMatch(/synthetic-co|co@example|g-co/);
    // Twice is a no-op (the same object).
    expect(withoutAdult(out, { uids: [CO], grantIds: ["g-co"] }, { today: TODAY })).toBe(out);
  });

  it("the owner and other adults are untouched; a row that never named the adult is the same object", () => {
    const row = base("d2", { holder: { uid: OTHER, role: "co_parent", email: "other@example.test", grantId: "g-other" } });
    expect(withoutAdult(row, { uids: [CO], grantIds: ["g-co"] })).toBe(row);
    expect(householdWithoutAdult([row, base("d3")], { uids: [CO] })).toEqual([]);
  });

  it("a carer is matched by `carer:<grantId>` and by the grant id", () => {
    const row = base("d4", { request: { toUid: CARER, toEmail: "carer@example.test", grantId: "g-carer", fromUid: OWNER, note: "", askedAt: ISO, forVersion: 1, status: "accepted" }, holder: { uid: CARER, role: "carer", grantId: "g-carer" } });
    const byGrant = withoutAdult(row, { uids: [], grantIds: ["g-carer"] }, { today: TODAY });
    expect(byGrant.holder).toEqual({ uid: "", role: "carer" });
    expect(byGrant.request).toMatchObject({ toUid: "", status: "accepted" });
    expect(byGrant.request).not.toHaveProperty("toEmail");
    expect(withoutAdult(row, { uids: [CARER] }, { today: TODAY }).holder).toEqual({ uid: "", role: "carer" });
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
    const row = withoutAdult(base("d5", { holder: { uid: CO, role: "co_parent", grantId: "g-co" } }), { uids: [CO] }, { today: TODAY });
    const changed = applyChange(row, { date: "2026-11-21" }, OWNER, ISO, "");
    expect(changed.request?.status).not.toBe("asked");
    expect(changed.holder).toBeNull();
  });
});

describe("H05 S3 · an open date ahead is open again", () => {
  it("a co-parent who held next week's pickup leaves: the date is 'nobody yet' (not covered), with a 'left' line", () => {
    const ahead = base("next", { date: AHEAD, holder: { uid: CO, role: "co_parent", email: "co@example.test", grantId: "g-co" } });
    expect(planCounts([ahead])).toMatchObject({ withAdult: 1, nobodyYet: 0 });
    const out = withoutAdult(ahead, { uids: [CO], grantIds: ["g-co"] }, { today: TODAY, nowIso: ISO });
    expect(out.holder).toBeNull();
    expect(stateOf(out)).toBe("none");
    expect(isCovered(out)).toBe(false);
    expect(planCounts([out])).toMatchObject({ withAdult: 0, nobodyYet: 1 });
    expect(out.history.at(-1)).toEqual({ at: ISO, kind: "left", version: out.version });
    expect(JSON.stringify(out)).not.toMatch(/synthetic-co|co@example|g-co/);
    expect(withoutAdult(out, { uids: [CO], grantIds: ["g-co"] }, { today: TODAY })).toBe(out);
  });

  it("today counts as ahead; a done date ahead and a past date keep the role; the export clears nothing", () => {
    const holder = { uid: CO, role: "co_parent" as const, grantId: "g-co" };
    expect(withoutAdult(base("t", { date: TODAY, holder }), { uids: [CO] }, { today: TODAY }).holder).toBeNull();
    expect(withoutAdult(base("d", { date: AHEAD, holder, status: "done" }), { uids: [CO] }, { today: TODAY }).holder).toEqual({ uid: "", role: "co_parent" });
    expect(withoutAdult(base("p", { holder }), { uids: [CO] }, { today: TODAY }).holder).toEqual({ uid: "", role: "co_parent" });
    expect(withoutAdult(base("e", { date: AHEAD, holder }), { uids: [CO] }, { today: TODAY, keepStatus: true }).holder).toEqual({ uid: "", role: "co_parent" });
  });

  it("yesterday reopens too (a UTC server near midnight never reads a date later today, west of UTC, as past); two days back keeps the role", () => {
    const holder = { uid: CO, role: "co_parent" as const, grantId: "g-co" };
    // Server clock 2026-12-10 02:00 UTC is 21:00 on 9 Dec in New York: that evening's date must reopen.
    expect(withoutAdult(base("ny", { date: "2026-12-09", holder }), { uids: [CO] }, { today: "2026-12-10" }).holder).toBeNull();
    expect(withoutAdult(base("old", { date: "2026-12-08", holder }), { uids: [CO] }, { today: "2026-12-10" }).holder).toEqual({ uid: "", role: "co_parent" });
  });
});

describe("H05 S3 · the departed-adults record", () => {
  it("keeps one-way keys only, and a stale copy written back loses the adult (holder, request, usual line)", () => {
    const record = addDeparted({}, { uids: [CO], grantIds: ["g-co"] }, ISO);
    expect(JSON.stringify(record)).not.toMatch(/synthetic-co|g-co/);
    expect(Object.keys(record).sort()).toEqual([departedKey("g", "g-co"), departedKey("u", CO)].sort());
    expect(parseDeparted({ adults: record, at: ISO })).toEqual(record);
    const stale = base("s", { date: AHEAD, holder: { uid: CO, role: "co_parent", email: "co@example.test", grantId: "g-co" }, request: { toUid: CO, toEmail: "co@example.test", grantId: "g-co", fromUid: OWNER, note: "", askedAt: ISO, forVersion: 1, status: "asked" } });
    const kept = withoutDeparted(stale, record, { today: TODAY });
    expect(kept.holder).toBeNull();
    expect(kept.request).toMatchObject({ toUid: "", status: "closed" });
    expect(JSON.stringify(kept)).not.toMatch(/synthetic-co|co@example|g-co/);
    expect(withoutDeparted(kept, record, { today: TODAY })).toBe(kept);
    const week = setUsualWeek(setUsualWeek(null, OWNER, "Mornings", OWNER, ISO), CO, "Thursdays", OWNER, ISO);
    expect(withoutDeparted(week, record).usual).toEqual({ [OWNER]: "Mornings" });
    // Another adult and the owner are untouched.
    const other = base("o", { holder: { uid: OTHER, role: "co_parent", grantId: "g-other" } });
    expect(withoutDeparted(other, record)).toBe(other);
  });

  it("a co-parent readmitted (new grant accepted) is matched no more; old entries are pruned", () => {
    const record = addDeparted({}, { uids: [CO], grantIds: ["g-co"] }, ISO);
    const back = readmitDeparted(record, CO);
    expect(Object.keys(back)).toEqual([departedKey("g", "g-co")]);
    const row = base("r", { holder: { uid: CO, role: "co_parent", grantId: "g-new" } });
    expect(withoutDeparted(row, back)).toBe(row);
    expect(Object.keys(addDeparted(record, { uids: [OTHER] }, "2027-12-01T00:00:00.000Z"))).toEqual([departedKey("u", OTHER)]);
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

  it("exportPlanRow keeps the owner's entries and the request status; another adult's usual line and request note are left out", () => {
    const row = base("x", { request: { toUid: CO, toEmail: "co@example.test", fromUid: OWNER, note: "Can you?", askedAt: ISO, forVersion: 1, status: "asked" } });
    expect(exportPlanRow(row, OWNER).request).toMatchObject({ toUid: "", fromUid: OWNER, status: "asked", note: "Can you?" });
    const theirs = base("z", { request: { toUid: OWNER, fromUid: CO, note: "Swap Thursday at the park?", askedAt: ISO, forVersion: 1, status: "asked" } });
    expect(exportPlanRow(theirs, OWNER).request).toMatchObject({ toUid: OWNER, fromUid: "", note: "" });
    const week = setUsualWeek(setUsualWeek(null, OWNER, "Mornings", OWNER, ISO), CO, "Thursdays", OWNER, ISO);
    expect(exportPlanRow(week, OWNER).usual).toEqual({ [OWNER]: "Mornings" });
    const own = base("y");
    expect(exportPlanRow(own, OWNER)).toBe(own);
  });
});
