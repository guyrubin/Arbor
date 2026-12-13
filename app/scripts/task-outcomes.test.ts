import { describe, expect, it } from "vitest";
import { taskOutcomes } from "./task-outcomes.mts";

const row = { id: "H001", start: "2027-01-01", channel: "direct", cohort: "standard", offer: "none" };
const fixture = (...starts: object[]) => ({ asOf: "2027-01-15", days: 14, starts });
const use = (day: number, action: string, patch: object = {}) => ({
  day, action, success: "yes", help: "unaided", adultChoice: "yes", ...patch,
});
function read(task: string, uses: object[], opportunity = "yes") {
  return taskOutcomes(fixture({ ...row, tasks: { [task]: { opportunity, uses } } })).groups[0].tasks![task];
}

describe("BD-25 adult-confirmed household outcomes", () => {
  it("keeps all mature starts including inactive and unreported households, with separate missingness", () => {
    const report = taskOutcomes(fixture(row,
      { ...row, id: "H002", tasks: { familyPlan: { opportunity: "no", uses: [] } } },
      { ...row, id: "H003", start: "2027-01-02" },
      { ...row, id: "H004", tasks: { familyPlan: { opportunity: "yes", uses: [use(13, "manual")] } } },
    ));
    expect(report).toMatchObject({ rosterSize: 4, matureStarts: 3, stillObserving: 1 });
    expect(report.groups[0].tasks!.familyPlan).toMatchObject({
      allMature: 3, firstSuccess: 1, confirmedNoUse: 1, unreported: 1, opportunity: { yes: 1, no: 1, unknown: 1 },
    });
    expect(report.groups[0].tasks!.studio.firstSuccess).toBeNull();
    expect(taskOutcomes(fixture({ ...row, start: "2027-01-02" })).groups[0].tasks).toBeNull();
  });

  it("counts a household once per measure regardless of order, retries or assisted first use", () => {
    const task = read("familyPlan", [
      use(7, "draft"), use(2, "draft", { help: "assisted" }), use(7, "draft"), use(3, "manual"),
    ]);
    expect(task).toMatchObject({ firstSuccess: 1, unaidedReturn: 1, adultChosenPlusRepeat: 1,
      unaidedPlusRepeat: 1, hadAssistance: 1, successfulByAction: { draft: 1, manual: 1 } });
    expect(read("familyPlan", [use(0, "draft"), use(0, "draft")])).toMatchObject({
      firstSuccess: 1, unaidedReturn: 0, adultChosenPlusRepeat: 0,
    });
  });

  it.each([["parenting", "answer", "savedTip"], ["studio", "generated", "savedReplay"],
    ["studio", "generated", "game"], ["familyPlan", "draft", "manual"]])(
    "%s distinguishes repeat task use from repeating the Plus action %s", (task, plus, free) => {
      expect(read(task, [use(0, plus), use(3, free)])).toMatchObject({
        unaidedReturn: 1, adultChosenPlusRepeat: 0,
      });
      expect(read(task, [use(0, free), use(3, plus)]).adultChosenPlusRepeat).toBe(0);
    });

  it("requires a successful later action and explicit adult choice, and reports assisted repeats apart", () => {
    expect(read("studio", [use(1, "generated"), use(3, "generated", { help: "assisted" })])).toMatchObject({
      unaidedReturn: 0, adultChosenPlusRepeat: 1, unaidedPlusRepeat: 0,
    });
    expect(read("parenting", [use(0, "answer"), use(4, "answer", { adultChoice: "no", help: "assisted" }),
      use(5, "answer", { success: "no" }), use(6, "answer", { success: "unknown" }),
      use(8, "answer", { adultChoice: "unknown", help: "unknown" })])).toMatchObject({
      adultChosenPlusRepeat: 0, unaidedReturn: 0, choiceUnknown: 1, helpUnknown: 1, outcomeUnknown: 1,
    });
  });

  it("keeps channels, cohorts and offers separate and excludes internal, comp and demo data", () => {
    const report = taskOutcomes(fixture(row, { ...row, id: "H002", channel: "search" },
      { ...row, id: "H003", cohort: "sponsored" }, { ...row, id: "H004", cohort: "legacy" },
      { ...row, id: "H005", offer: "referral_month" }, { ...row, id: "H006", cohort: "internal" },
      { ...row, id: "H007", cohort: "comp" }, { ...row, id: "H008", cohort: "demo" },
    ));
    expect(report).toMatchObject({ matureStarts: 5, excluded: { internal: 1, comp: 1, demo: 1 } });
    expect(report.groups.map(g => g.allMature)).toEqual([1, 1, 1, 1, 1]);
    expect(JSON.stringify(report)).not.toMatch(/H00|2027-01-01|chargeAmount|activated|paymentStatus/);
  });

  it("refuses duplicate aliases, impossible clocks, conflicting evidence and off-task actions", () => {
    expect(() => taskOutcomes(fixture(row, row))).toThrow(/Duplicate/);
    expect(() => taskOutcomes(fixture({ ...row, start: "2027-01-16" }))).toThrow(/date/);
    expect(() => taskOutcomes(fixture({ ...row, start: "2026-02-29" }))).toThrow(/Invalid/);
    expect(() => read("studio", [use(14, "game")])).toThrow(/window/);
    expect(() => read("familyPlan", [use(0, "manual"), use(1, "draft")], "no")).toThrow(/opportunity/);
    expect(() => read("studio", [use(1, "manual")])).toThrow(/Invalid/);
    expect(() => read("studio", [use(1, "book_opened")])).toThrow(/Invalid/);
  });

  it("rejects unexpected fields and values without echoing private input", () => {
    for (const extra of [{ privateString: "sensitive" }, { id: "sensitive" }, { channel: "sensitive" }]) {
      expect(() => taskOutcomes(fixture({ ...row, ...extra }))).toThrow(/^Invalid start row 1\.$/);
    }
    expect(() => read("studio", [use(1, "game", { notes: "sensitive" })])).toThrow(/^Invalid start row 1\.$/);
  });
});
