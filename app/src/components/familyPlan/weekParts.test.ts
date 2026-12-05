/**
 * FAMILY-02: a lane block's label is whole words that fit the day column
 * (AB-Family-Week "Form", "Speech", "Visit"), never a word cut with "…".
 * C1: "Where it lands" shows the week the selected message's items land in.
 */
import { describe, expect, it } from "vitest";
import { familyPlanCopy } from "./familyPlanCopy";
import { laneLabel } from "./weekParts";
import { landsStart } from "./FamilyInbox";

const en = familyPlanCopy.en;
const he = familyPlanCopy.he;
const item = (title: string, kind: "event" | "deadline" | "join" = "event", origin: "message" | "manual" | "visit" = "message") => ({ title, kind, origin, sourceLine: undefined });

describe("laneLabel", () => {
  it("names a form by its kind word, in both languages", () => {
    expect(laneLabel(item("Return the visit form", "deadline"), en)).toBe(en.kindLabel.form);
    expect(laneLabel(item("להחזיר את טופס הסיור", "deadline"), he)).toBe(he.kindLabel.form);
  });
  it("keeps whole words, at most two short lines, never an ellipsis", () => {
    expect(laneLabel(item("Group visit to the science garden", "join"), en)).toBe("Group visit");
    expect(laneLabel(item("Speech therapist", "event", "visit"), en)).toBe("Speech");
    expect(laneLabel(item("PJ day"), en)).toBe("PJ day");
    expect(laneLabel(item("סיור קבוצתי בגן המדע", "join"), he)).toBe("סיור קבוצתי");
    for (const t of ["Group visit to the science garden", "Speech therapist", "Extraordinarily long title here"]) {
      expect(laneLabel(item(t), en)).not.toContain("…");
    }
  });
});

describe("landsStart", () => {
  const now = new Date(2026, 11, 4, 10, 30); // Fri 4 Dec 2026
  it("is this week's Monday when nothing lands", () => {
    expect(landsStart([], now)).toBe("2026-11-30");
  });
  it("is the items' Monday when they fit one week", () => {
    expect(landsStart(["2026-12-08", "2026-12-10"], now)).toBe("2026-12-07");
  });
  it("starts on the first item's day when the items cross a Sunday", () => {
    expect(landsStart(["2026-12-06", "2026-12-07"], now)).toBe("2026-12-06");
  });
});
