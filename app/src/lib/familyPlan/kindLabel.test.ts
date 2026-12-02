/** H05 — the display label of a family-plan item (never stored). */
import { describe, expect, it } from "vitest";
import { itemKindLabel } from "./kindLabel";

describe("itemKindLabel", () => {
  it("events and joins are Dates; notes are things to Bring", () => {
    expect(itemKindLabel({ kind: "event", title: "Class photo" })).toBe("date");
    expect(itemKindLabel({ kind: "join", title: "Group visit, ₪20 entry" })).toBe("date");
    expect(itemKindLabel({ kind: "note", title: "A hat and water" })).toBe("bring");
  });
  it("a deadline with money is Pay, in English and Hebrew", () => {
    expect(itemKindLabel({ kind: "deadline", title: "Garden entry", sourceLine: "Please send ₪20 for the garden entry by Wednesday." })).toBe("pay");
    expect(itemKindLabel({ kind: "deadline", title: "Trip money 20 NIS" })).toBe("pay");
    expect(itemKindLabel({ kind: "deadline", title: "דמי כניסה", sourceLine: "נא לשלוח 20 ש״ח עד יום רביעי" })).toBe("pay");
    expect(itemKindLabel({ kind: "deadline", title: "תשלום", sourceLine: "עשרים שקלים לגן" })).toBe("pay");
  });
  it("a deadline about a form or a signature is Form, in English and Hebrew", () => {
    expect(itemKindLabel({ kind: "deadline", title: "Return the trip forms" })).toBe("form");
    expect(itemKindLabel({ kind: "deadline", title: "Permission slip", sourceLine: "Please sign and return by Wednesday." })).toBe("form");
    expect(itemKindLabel({ kind: "deadline", title: "טופס טיול" })).toBe("form");
    expect(itemKindLabel({ kind: "deadline", title: "אישור", sourceLine: "נא לחתום ולהחזיר" })).toBe("form");
  });
  it("negative control: any other deadline is the neutral Due (no false Pay or Form)", () => {
    expect(itemKindLabel({ kind: "deadline", title: "Bring the library book back" })).toBe("due");
    expect(itemKindLabel({ kind: "deadline", title: "Design the class poster", sourceLine: "Assignment due Friday" })).toBe("due");
    expect(itemKindLabel({ kind: "deadline", title: "להחזיר את הספר לספרייה" })).toBe("due");
  });
});
