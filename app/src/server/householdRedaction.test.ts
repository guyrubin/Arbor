import { describe, expect, it } from "vitest";
import { createFamilyPlanPrivacy, MAX_OTHER_CHILD_NAMES } from "./householdRedaction.js";
import { createRedaction, REDACTION_DIRECTIVE } from "./redaction.js";

// Synthetic names only.
const reply = (titles: string[]) => ({ familyPlanItems: titles.map((title, i) => ({ line: i + 1, quote: "q", kind: "event", title, date: "", time: "" })) });

describe("A2-13 household name redaction for the family-plan read", () => {
  it("keeps main's single-child prompt byte-identical when no sibling is named in the text", () => {
    const text = "Maya: school trip on Thursday 14 May. Bring a hat.";
    const p = createFamilyPlanPrivacy("Maya", ["Noa", "Eli"], text);
    expect(p.household).toBe(false);
    expect(p.prompt(text)).toBe(createRedaction("Maya").redact(text) + REDACTION_DIRECTIVE);
  });

  it("keeps main's path with no other names at all", () => {
    const text = "Maya and Noa: trip Thursday";
    expect(createFamilyPlanPrivacy("Maya", undefined, text).prompt(text)).toBe(createRedaction("Maya").redact(text) + REDACTION_DIRECTIVE);
    expect(createFamilyPlanPrivacy("Maya", "Noa", text).household).toBe(false);
  });

  it("hides every named child and restores each title to the right child", () => {
    const text = "Maya and Noa: trip Thursday. Eli: dentist Monday 9:00, call 054-123-4567.";
    const p = createFamilyPlanPrivacy("Maya", ["Noa", "Eli"], text);
    expect(p.household).toBe(true);
    const sent = p.prompt(text);
    for (const n of ["Maya", "Noa", "Eli", "054-123-4567"]) expect(sent).not.toContain(n);
    expect(sent).toContain("[Child A] and [Child B]: trip Thursday. [Child C]: dentist");
    const out = p.restoreReply(reply(["[Child A] and [Child B] trip", "[child c] dentist", "[ Child  B ] pickup", "[Child] reading"]));
    expect(out.familyPlanItems.map((i) => i.title)).toEqual(["Maya and Noa trip", "Eli dentist", "Noa pickup", "Maya reading"]);
  });

  it("never splits a name that contains another (longest first, one pass)", () => {
    const text = "Eliana and Eli: concert Friday. Amia brings snacks; Mia too.";
    const p = createFamilyPlanPrivacy("Eli", ["Eliana", "Mia", "Amia"], text);
    const sent = p.prompt(text);
    expect(sent).toContain("[Child B] and [Child A]: concert Friday. [Child D] brings snacks; [Child C] too.");
    expect(p.restoreReply(reply(["[Child B] concert", "[Child D] snacks"])).familyPlanItems.map((i) => i.title)).toEqual(["Eliana concert", "Amia snacks"]);
  });

  it("hides Hebrew sibling names with attached prefixes and keeps the prefix outside the alias", () => {
    const text = "למאיה ולנועה יש טיול ביום חמישי. שלאיתי חוג ביום שני.";
    const p = createFamilyPlanPrivacy("מאיה", ["נועה", "איתי"], text);
    const sent = p.prompt(text);
    for (const n of ["מאיה", "נועה", "איתי"]) expect(sent).not.toContain(n);
    expect(sent).toContain("ל[Child A] ול[Child B] יש טיול");
    expect(sent).toContain("של[Child C] חוג");
    expect(p.restoreReply(reply(["טיול ל[Child B]"])).familyPlanItems[0].title).toBe("טיול לנועה");
  });

  it("leaves a sibling whose name is a date word visible, so dates still read", () => {
    const text = "Maya and May: trip on 3 May. Noa: swim Sunday.";
    const p = createFamilyPlanPrivacy("Maya", ["May", "Sunday", "Noa"], text);
    const sent = p.prompt(text);
    expect(sent).toContain("on 3 May");
    expect(sent).toContain("swim Sunday");
    expect(sent).not.toContain("Noa");
    expect(sent).not.toContain("Maya");
  });

  it("drops a draft item whose alias cannot be restored, never guessing another child's name", () => {
    const text = "Noa and Eli: trip Thursday";
    const p = createFamilyPlanPrivacy(undefined, ["Noa", "Eli"], text);
    const out = p.restoreReply(reply(["[Child A] trip", "[Child Z] trip", "[Child] trip", "Bring a hat"]));
    expect(out.familyPlanItems.map((i) => i.title)).toEqual(["Noa trip", "Bring a hat"]);
  });

  it("caps, trims and deduplicates the names it accepts", () => {
    const many = Array.from({ length: 12 }, (_, i) => `Kid${String.fromCharCode(65 + i)}x`);
    const text = many.join(" ");
    const sent = createFamilyPlanPrivacy("Maya", [" maya ", "N", 7, ...many], text).prompt(text);
    for (const n of many.slice(0, MAX_OTHER_CHILD_NAMES)) expect(sent).not.toContain(n);
    expect(sent).toContain(many[MAX_OTHER_CHILD_NAMES]);
    expect(sent).not.toContain("[Child I]");
  });
});
