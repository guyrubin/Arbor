import { describe, expect, it } from "vitest";
import { createFamilyPlanPrivacy, MAX_OTHER_CHILD_NAMES } from "./householdRedaction.js";
import { createRedaction, REDACTION_DIRECTIVE } from "./redaction.js";

// Synthetic names only.
const reply = (titles: string[], quotes?: string[]) => ({ familyPlanItems: titles.map((title, i) => ({ line: i + 1, quote: quotes?.[i] ?? "q", kind: "event", title, date: "", time: "" })) });
// The route builds its prompt from privacy.lines; this stands in for that template.
const build = (lines: readonly string[]) => `TEMPLATE Today line data\n${lines.map((l, i) => `${i + 1}. ${l}`).join("\n")}`;
const sent = (p: ReturnType<typeof createFamilyPlanPrivacy>) => p.prompt(build(p.lines));
const mainPrompt = (selected: string | undefined, lines: string[]) => createRedaction(selected).redact(build(lines)) + REDACTION_DIRECTIVE;

describe("A2-13 household name redaction for the family-plan read", () => {
  it("keeps main's single-child prompt byte-identical when no sibling is named in the lines", () => {
    const lines = ["Maya: school trip on Thursday 14 May.", "Bring a hat."];
    const p = createFamilyPlanPrivacy("Maya", ["Noa", "Eli"], lines);
    expect(p.household).toBe(false);
    expect(sent(p)).toBe(mainPrompt("Maya", lines));
  });

  it("keeps main's path with no other names, or a non-array list", () => {
    const lines = ["Maya and Noa: trip Thursday"];
    expect(sent(createFamilyPlanPrivacy("Maya", undefined, lines))).toBe(mainPrompt("Maya", lines));
    expect(createFamilyPlanPrivacy("Maya", "Noa", lines).household).toBe(false);
  });

  it("hides a long selected name whole, exactly as main does (never truncated)", () => {
    const long = "Alexandra Margaret Josephine Fitzgerald-Lee Rodriguez Garcia";
    const lines = [`${long}: trip Thursday`];
    expect(sent(createFamilyPlanPrivacy(long, [], lines))).toBe(mainPrompt(long, lines));
    const household = sent(createFamilyPlanPrivacy(long, ["Tom"], [`Tommy and ${long}: trip`, "Tom: swim"]));
    expect(household).not.toContain("Garcia");
    expect(household).toContain("Tommy and [Child A]: trip");
  });

  it("hides every named child and restores each title to the right child", () => {
    const lines = ["Maya and Noa: trip Thursday.", "Eli: dentist Monday 9:00, call 054-123-4567."];
    const p = createFamilyPlanPrivacy("Maya", ["Noa", "Eli"], lines);
    expect(p.household).toBe(true);
    const s = sent(p);
    for (const n of ["Maya", "Noa", "Eli", "054-123-4567"]) expect(s).not.toContain(n);
    expect(p.lines).toEqual(["[Child A] and [Child B]: trip Thursday.", "[Child C]: dentist Monday 9:00, call 054-123-4567."]);
    const out = p.restoreReply(reply(["[Child A] and [Child B] trip", "[child c] dentist", "[ Child  B ] pickup", "[Child] reading"]));
    expect(out.familyPlanItems.map((i) => i.title)).toEqual(["Maya and Noa trip", "Eli dentist", "Noa pickup", "Maya reading"]);
  });

  it("never rewrites the prompt template with a sibling's name", () => {
    const p = createFamilyPlanPrivacy("Maya", ["Template"], ["Template and Maya: trip"]);
    const s = sent(p);
    expect(s.startsWith("TEMPLATE Today line data\n1. [Child B] and [Child A]: trip")).toBe(true);
  });

  it("never splits a Latin name that contains another (longest first, one pass)", () => {
    const p = createFamilyPlanPrivacy("Eli", ["Eliana", "Mia", "Amia"], ["Eliana and Eli: concert Friday.", "Amia brings snacks; Mia too."]);
    expect(p.lines).toEqual(["[Child B] and [Child A]: concert Friday.", "[Child D] brings snacks; [Child C] too."]);
    expect(p.restoreReply(reply(["[Child B] concert", "[Child D] snacks"])).familyPlanItems.map((i) => i.title)).toEqual(["Eliana concert", "Amia snacks"]);
  });

  it("never reads a Hebrew name as prefix + a shorter sibling's name (מאיה is not מ + איה)", () => {
    const solo = createFamilyPlanPrivacy("מאיה", ["איה"], ["מאיה צריכה להביא חולצה לבנה ביום שלישי"]);
    expect(solo.lines).toEqual(["[Child A] צריכה להביא חולצה לבנה ביום שלישי"]);
    const both = createFamilyPlanPrivacy("מאיה", ["איה"], ["למאיה ולאיה יש טיול", "מאיה ואיה"]);
    expect(both.lines).toEqual(["ל[Child A] ול[Child B] יש טיול", "[Child A] ו[Child B]"]);
    const noSelected = createFamilyPlanPrivacy(undefined, ["איה", "מאיה"], ["טיול למאיה"]);
    expect(noSelected.lines).toEqual(["טיול ל[Child B]"]);
    expect(noSelected.restoreReply(reply(["טיול ל[Child B]"])).familyPlanItems[0].title).toBe("טיול למאיה");
  });

  it("hides Hebrew sibling names with attached prefixes and keeps the prefix outside the alias", () => {
    const p = createFamilyPlanPrivacy("מאיה", ["נועה", "איתי"], ["למאיה ולנועה יש טיול ביום חמישי.", "שלאיתי חוג ביום שני."]);
    const s = sent(p);
    for (const n of ["מאיה", "נועה", "איתי"]) expect(s).not.toContain(n);
    expect(p.lines).toEqual(["ל[Child A] ול[Child B] יש טיול ביום חמישי.", "של[Child C] חוג ביום שני."]);
    expect(p.restoreReply(reply(["טיול ל[Child B]"])).familyPlanItems[0].title).toBe("טיול לנועה");
  });

  it.each([
    ["מאיה", "שני", "טיול ביום שני בשעה 08:00"],
    ["מאיה", "יוני", "אסיפת הורים ב-3 ביוני"],
    ["מאיה", "מאי", "חופשה ב-14 במאי"],
    ["Maya", "Jan", "Trip on 14 Jan at 09:00"],
    ["Maya", "Sun", "Sports day Sun 13 Dec"],
    ["Maya", "May", "Trip on 3 May"],
  ])("leaves a sibling named %s/%s visible, so '%s' still reads as a date (main's prompt)", (selected, sibling, line) => {
    const p = createFamilyPlanPrivacy(selected, [sibling], [line]);
    expect(p.household).toBe(false);
    expect(sent(p)).toBe(mainPrompt(selected, [line]));
  });

  it("aliases a case-folded spelling the matcher finds and restores the spelling the message used", () => {
    const p = createFamilyPlanPrivacy(undefined, ["Νίκος", "Noa"], ["Ο ΝΊΚΟΣ και ο Νίκοσ έχουν εκδρομή", "NOA: swim"]);
    const s = sent(p);
    expect(s).not.toMatch(/Νίκο|ΝΊΚΟΣ|NOA/u);
    expect(p.restoreReply(reply(["[Child B] swim"], ["NOA: swim"])).familyPlanItems[0]).toMatchObject({ title: "NOA swim", quote: "NOA: swim" });
  });

  it("drops a draft item whose alias cannot be restored, never guessing another child's name", () => {
    const p = createFamilyPlanPrivacy(undefined, ["Noa", "Eli"], ["Noa and Eli: trip Thursday"]);
    const out = p.restoreReply(reply(["[Child A] trip", "[Child Z] trip", "[Child] trip", "[Child ?] trip", "Bring a hat"]));
    expect(out.familyPlanItems.map((i) => i.title)).toEqual(["Noa trip", "Bring a hat"]);
  });

  it("caps, trims and deduplicates the names it accepts", () => {
    const many = Array.from({ length: 12 }, (_, i) => `Kid${String.fromCharCode(65 + i)}x`);
    const p = createFamilyPlanPrivacy("Maya", [" maya ", "N", 7, "x".repeat(81), ...many], [many.join(" ")]);
    const s = sent(p);
    for (const n of many.slice(0, MAX_OTHER_CHILD_NAMES)) expect(s).not.toContain(n);
    expect(s).toContain(many[MAX_OTHER_CHILD_NAMES]);
    expect(s).not.toContain("[Child I]");
  });

  it("treats regex metacharacters in a name literally", () => {
    const p = createFamilyPlanPrivacy("Maya", ["J.R.", "(Bo)"], ["J.R. and JxRx: trip", "(Bo) swims"]);
    expect(p.lines).toEqual(["[Child B] and JxRx: trip", "[Child C] swims"]);
  });
});
