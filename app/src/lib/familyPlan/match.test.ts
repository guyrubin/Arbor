import { describe, expect, it } from "vitest";
import { matchDraft, nameWords } from "./match";
import { createDate, type FamilyPlanDate } from "./model";

const now = "2027-01-03T08:30:00Z";
const slot = { date: "2027-01-05", time: "15:00" };
const later = { date: "2027-01-12", time: "15:00" };
function saved(title: string, extra: Partial<FamilyPlanDate> = {}): FamilyPlanDate {
  return { ...createDate({ id: "first", title, ...slot, kind: "event", origin: "message" }, "adult", now), ...extra };
}

// The matcher sees draft fields, not the original message or the model.
// A changed gate is only observable if the two source lines are passed in.
const examples = {
  EN: {
    repeat: "School pickup",
    moved: "Chess club",
    separate: ["Library visit", "Choir concert"],
    reordered: ["Robotics workshop Tuesday", "Tuesday robotics workshop"],
    punctuation: ["Class trip museum", "Class trip – museum"],
    cancelled: "Music lesson",
    grades: ["Grade 1 trip", "Grade 2 trip"],
    classes: ["Class A meeting", "Class B meeting"],
    teams: ["Blue team practice", "Red team practice"],
    tasks: ["School trip form", "School trip payment"],
    gate: ["Pickup at the north gate", "Pickup at the south gate"],
    practice: ["Football practice", "Soccer training"],
    trip: ["Visit to the museum", "Museum outing"],
    weekly: "Art club",
    twice: "Swimming lesson",
  },
  HE: {
    repeat: "איסוף מבית הספר",
    moved: "חוג שחמט",
    separate: ["ביקור בספרייה", "הופעת מקהלה"],
    reordered: ["סדנת רובוטיקה בשלישי", "בשלישי סדנת רובוטיקה"],
    punctuation: ["טיול כיתה למוזיאון", "טיול כיתה – למוזיאון"],
    cancelled: "שיעור מוזיקה",
    grades: ["טיול כיתה 1", "טיול כיתה 2"],
    classes: ["מפגש כיתה א׳", "מפגש כיתה ב׳"],
    teams: ["אימון נבחרת כחולה", "אימון נבחרת אדומה"],
    tasks: ["טופס לטיול השנתי", "תשלום לטיול השנתי"],
    gate: ["איסוף בשער הצפוני", "איסוף בשער הדרומי"],
    practice: ["אימון כדורגל", "תרגול במגרש"],
    trip: ["ביקור במוזיאון", "סיור במוזיאון"],
    weekly: "חוג אמנות",
    twice: "שיעור שחייה",
  },
} as const;

for (const [language, x] of Object.entries(examples)) {
  describe(`H05 notice review · ${language}`, () => {
    it("recognizes an unchanged forward", () => {
      const row = saved(x.repeat, { sourceLine: x.gate[0] });
      expect(matchDraft(row, [row]).kind).toBe("duplicate");
    });
    it("reviews a time change", () => {
      const row = saved(x.moved);
      expect(matchDraft({ ...row, time: "16:00" }, [row])).toMatchObject({ kind: "change", reason: "time" });
    });
    it("recognizes reordered words", () => {
      expect(matchDraft({ title: x.reordered[1], ...slot }, [saved(x.reordered[0])]).kind).toBe("duplicate");
    });
    it("recognizes a time change despite punctuation", () => {
      expect(matchDraft({ title: x.punctuation[1], ...slot, time: "16:00" }, [saved(x.punctuation[0])]).kind).toBe("change");
    });
    it("keeps a fresh booking after a cancellation", () => {
      expect(matchDraft({ title: x.cancelled, ...slot }, [saved(x.cancelled, { status: "cancelled" })]).kind).toBe("new");
    });
    for (const key of ["separate", "grades", "classes", "teams", "tasks"] as const) {
      it(`keeps both same-time items · ${key}`, () => {
        const [a, b] = x[key];
        expect(matchDraft({ title: b, ...slot }, [saved(a)]).kind).toBe("new");
        expect(matchDraft({ title: a, ...slot }, [saved(b)]).kind).toBe("new");
      });
    }
    it("reviews a gate change even at the same time", () => {
      const row = saved(x.repeat, { sourceLine: x.gate[0] });
      const incoming = { title: x.repeat, ...slot, sourceLine: x.gate[1] };
      expect(matchDraft(incoming, [row])).toMatchObject({ kind: "change", reason: "source", existing: row });
      // If the parent kept both, forwarding either one again must be harmless.
      const other = saved(x.repeat, { id: "other", sourceLine: x.gate[1] });
      expect(matchDraft(incoming, [row, other])).toMatchObject({ kind: "duplicate", existing: other });
    });
    for (const key of ["practice", "trip"] as const) {
      it(`asks before linking a reworded move · ${key}`, () => {
        const [a, b] = x[key];
        expect(matchDraft({ title: b, ...slot, time: "16:00" }, [saved(a)])).toMatchObject({ kind: "change", reason: "ambiguous" });
      });
    }
    it("leaves a second week as a separate occurrence", () => {
      expect(matchDraft({ title: x.weekly, ...later }, [saved(x.weekly)]).kind).toBe("new");
    });
    for (const reversed of [false, true]) {
      it(`prefers an exact date in either order · reversed ${reversed}`, () => {
        const second = saved(x.twice, { ...later, id: "second" });
        const rows = [saved(x.twice), second];
        expect(matchDraft({ title: x.twice, ...later }, reversed ? rows.reverse() : rows)).toMatchObject({ kind: "duplicate", existing: second });
      });
    }
  });
}

describe("household boundaries and review choices", () => {
  it("preserves class labels even when a label looks like a stop word", () => {
    expect(nameWords("Class A · 2")).toEqual(new Set(["class", "a", "2"]));
    expect(nameWords("כיתה ה׳")).toContain("ה");
  });
  it.each([
    ["Pickup gate A", "Pickup gate B"],
    ["איסוף שער א׳", "איסוף שער ב׳"],
    ["Class A pickup at gate B", "Class B pickup at gate A"],
  ])("reviews a changed gate in a manual title · %s", (title, updated) => {
    expect(matchDraft({ title: updated, ...slot }, [saved(title)])).toMatchObject({ kind: "change", reason: "ambiguous" });
  });
  it("does not link a distant date only because the name is the same", () => {
    expect(matchDraft({ title: "Dance", date: "2027-02-13" }, [saved("Dance")]).kind).toBe("new");
  });
  it("does not collapse siblings, a household-wide date or another kind", () => {
    const row = saved("Trip", { childIds: ["one"] });
    expect(matchDraft({ ...row, childIds: ["two"] }, [row]).kind).toBe("new");
    expect(matchDraft({ ...row, childIds: [] }, [row]).kind).toBe("new");
    expect(matchDraft({ ...row, kind: "deadline" }, [row]).kind).toBe("new");
    expect(matchDraft({ ...row, childIds: ["one", "two"] }, [{ ...row, childIds: ["two", "one"] }]).kind).toBe("duplicate");
  });
  it("does not edit a completed date on a later update", () => {
    const row = saved("Library", { status: "done" });
    expect(matchDraft({ ...row, time: "17:00" }, [row]).kind).toBe("new");
  });
  it.each(["Practice moved to next Tuesday", "האימון נדחה ליום שלישי הבא"])("reviews an explicitly moved week · %s", (sourceLine) => {
    const row = saved("Practice");
    expect(matchDraft({ ...row, ...later, sourceLine }, [row]).kind).toBe("change");
  });
  it("presents a stable set of possible earlier times", () => {
    const one = saved("Dance");
    const two = saved("Dance", { id: "second", time: "17:00" });
    const incoming = { ...one, time: "16:00" };
    const match = matchDraft(incoming, [two, one]);
    expect(match).toMatchObject({ kind: "change", reason: "ambiguous", candidates: [one, two] });
    expect(matchDraft(incoming, [one, two])).toEqual(match);
  });
});
