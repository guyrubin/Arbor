/**
 * H05 S3 — a past date's history after an adult left the family plan: the lines keep the
 * adult's ROLE ("A co-parent took it", "A carer can't take it"), never a blank name, in
 * English and Hebrew. Synthetic ids only.
 */
import { describe, expect, it } from "vitest";
import { createDate, withoutAdult, type FamilyPlanDate } from "../../lib/familyPlan/model";
import { historyLine } from "./DateSheet";
import { familyPlanCopy } from "./familyPlanCopy";
import { adultLabel } from "./format";
import type { FamilyPlanApi } from "../../hooks/useFamilyPlan";

const ISO = "2026-12-01T09:00:00.000Z";
const OWNER = "synthetic-owner";
const CO = "synthetic-co";
const CARER = "carer:g-carer";
const plan = { me: { uid: OWNER }, roster: { adults: [{ uid: OWNER, role: "owner", email: "owner@example.test" }] } } as unknown as FamilyPlanApi;

const row = (): FamilyPlanDate => ({
  ...createDate({ id: "d1", kind: "event", title: "Synthetic date", date: "2026-11-20", origin: "manual" }, OWNER, ISO),
  history: [
    { at: ISO, kind: "added", by: CO },
    { at: ISO, kind: "asked", by: OWNER, who: CO },
    { at: ISO, kind: "took", by: CO },
    { at: ISO, kind: "accepted", by: CO, version: 2 },
    { at: ISO, kind: "declined", by: CARER },
    { at: ISO, kind: "request_closed", by: OWNER, who: CARER },
  ],
});

describe("H05 S3 · history lines of an adult who left", () => {
  it("English: the role stands in for the name", () => {
    const out = withoutAdult(row(), { uids: [CO, CARER] }, { today: "2026-12-08" });
    const c = familyPlanCopy.en;
    expect(out.history.map((h) => historyLine(h, out, c, "en", OWNER, plan))).toEqual([
      "Added by a co-parent",
      "You asked a co-parent",
      "A co-parent took it",
      "A co-parent said yes, version 2",
      "A carer can't take it",
      c.historyWithdrawn(c.youMid, "a carer").replace(/^./, (x) => x.toUpperCase()),
    ]);
    expect(JSON.stringify(out)).not.toMatch(/synthetic-co|carer:g-carer/);
  });

  it("Hebrew: no line is left with an empty name", () => {
    const out = withoutAdult(row(), { uids: [CO, CARER] }, { today: "2026-12-08" });
    const c = familyPlanCopy.he;
    const lines = out.history.map((h) => historyLine(h, out, c, "he", OWNER, plan));
    expect(lines[2]).toBe(`${c.formerCoParent} לקח`);
    expect(lines[4]).toContain(c.formerCarer);
    for (const l of lines) expect(l).not.toMatch(/^\s|\s$|\s{2}/);
  });

  it("a past date a carer held shows the role, not 'Co-parent'", () => {
    expect(adultLabel({ uid: "", role: "carer", email: null }, OWNER, familyPlanCopy.en)).toBe("A carer");
    expect(adultLabel({ uid: "", role: "co_parent", email: null }, OWNER, familyPlanCopy.en)).toBe("Co-parent");
  });
});
