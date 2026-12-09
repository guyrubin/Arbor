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
    expect(p.lines).toEqual(["[Child A] and [Child B]: trip Thursday.", "[Child C]: dentist Monday 9:00, call [phone]."]);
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
    // Aya is not named: main's single-child path, not a household read of מ + איה.
    const solo = createFamilyPlanPrivacy("מאיה", ["איה"], ["מאיה צריכה להביא חולצה לבנה ביום שלישי"]);
    expect(solo.household).toBe(false);
    expect(sent(solo)).toBe(mainPrompt("מאיה", ["מאיה צריכה להביא חולצה לבנה ביום שלישי"]));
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
    // A bare [Child] with two children named and none selected cannot be placed: dropped, never shown.
    expect(out.familyPlanItems.map((i) => i.title)).toEqual(["Noa trip", "Bring a hat"]);
  });

  it("restores a bare [Child] to the selected child (main's meaning), or with none selected to the one child named", () => {
    const p = createFamilyPlanPrivacy("Maya", ["Ari", "Dylan"], ["Ari and Dylan: class trip on Thursday at 09:00."]);
    expect(p.restoreReply(reply(["[Child]'s class trip"])).familyPlanItems[0].title).toBe("Maya's class trip");
    const none = createFamilyPlanPrivacy(undefined, ["Maya"], ["Maya's group: trip Friday 08:15"]);
    expect(none.restoreReply(reply(["[Child]'s class trip"])).familyPlanItems[0].title).toBe("Maya's class trip");
  });

  it("hides a sibling named ליאור (a name, not a word)", () => {
    const p = createFamilyPlanPrivacy("מאיה", ["ליאור", "נעם"], ["ליאור ונעם צריכים להביא כובע ביום חמישי"]);
    expect(p.lines).toEqual(["[Child B] ו[Child C] צריכים להביא כובע ביום חמישי"]);
  });

  it.each([
    ["נועה", "בן", "ביום שישי 12.12 יש להגיע בלבוש לבן"],
    ["נועה", "בן", "הבן או הבת צריכים להביא כובע"],
    ["נועה", "לי", "תזכירו לי: אסיפת הורים ביום שני 15.12 בשעה 19:00"],
    ["נועה", "לי", "הילד שלי יביא עוגה"],
    ["Maya", "Mark", "Please mark Friday 12 Dec: class trip, bus leaves 08:15"],
  ])("does not read the ordinary word in '%s/%s: %s' as a sibling (main's prompt)", (selected, sibling, line) => {
    const p = createFamilyPlanPrivacy(selected, [sibling], [line]);
    expect(p.household).toBe(false);
    expect(sent(p)).toBe(mainPrompt(selected, [line]));
  });

  it("a 2-letter Hebrew sibling name hides with or without a prefix; a selected one keeps main's prefixes", () => {
    const p = createFamilyPlanPrivacy("מאיה", ["נח"], ["לנח ולמאיה: טיול", "נח צריך ערכת שחייה"]);
    expect(p.lines).toEqual(["ל[Child B] ול[Child A]: טיול", "[Child B] צריך ערכת שחייה"]);
    const rn = createFamilyPlanPrivacy("דילן", ["רן"], ["לרן יש טיול ביום חמישי"]);
    expect(rn.lines).toEqual(["ל[Child B] יש טיול ביום חמישי"]);
    const sel = createFamilyPlanPrivacy("גיא", ["נועה"], ["לגיא ולנועה טיול"]);
    expect(sel.lines).toEqual(["ל[Child A] ול[Child B] טיול"]);
  });

  it("matches a capitalised sibling only where the message capitalises it, and an all-caps spelling too", () => {
    const p = createFamilyPlanPrivacy("Maya", ["Mark"], ["Mark: trip Friday. Please mark it.", "MARK brings snacks"]);
    expect(p.lines).toEqual(["[Child B]: trip Friday. Please mark it.", "[Child B] brings snacks"]);
  });

  it("replaces an email before names, so a sibling's name inside it never splits the address", () => {
    const p = createFamilyPlanPrivacy("Maya", ["Dana"], ["Trip Friday 12 Dec. RSVP to teacher.dana@example.com", "Dana, Noa and Maya are in group 2"]);
    expect(p.lines).toEqual(["Trip Friday 12 Dec. RSVP to [email]", "[Child B], Noa and [Child A] are in group 2"]);
  });

  it("matches a multi-word name across any whitespace, in the profile or the message (NBSP included)", () => {
    const p = createFamilyPlanPrivacy("Maya", ["Mary  Kate"], ["Mary Kate has a trip on Monday", "Mary\u00a0Kate and Mary   Kate"]);
    expect(p.lines).toEqual(["[Child B] has a trip on Monday", "[Child B] and [Child B]"]);
  });

  it.each([
    ["נועה", "ברכה", "בברכה, המורה"],
    ["נועה", "שלום", "שלום הורים יקרים"],
    ["נועה", "שמחה", "נשמח לראותכם בשמחה"],
  ])("a greeting or sign-off word (%s / %s) never makes a household read: main's prompt", (selected, sibling, line) => {
    const lines = ["מחר, יום חמישי, טיול שנתי. להביא כובע", line];
    const p = createFamilyPlanPrivacy(selected, [sibling], lines);
    expect(p.household).toBe(false);
    expect(sent(p)).toBe(mainPrompt(selected, lines));
  });

  it("restores each item with the spelling on its own line, so quotes still ground", () => {
    const p = createFamilyPlanPrivacy("Noa", ["Maya"], ["MAYA's class: notes", "Reminder for everyone: Maya swim Friday 16:00"]);
    const out = p.restoreReply({ familyPlanItems: [{ line: 2, quote: "[Child B] swim Friday 16:00", kind: "event", title: "[Child B] swim", date: "", time: "16:00" }] });
    expect(out.familyPlanItems[0]).toMatchObject({ quote: "Maya swim Friday 16:00", title: "Maya swim" });
  });

  it("hides the household's names again for the output screen, and is the identity on the single-child path", () => {
    const p = createFamilyPlanPrivacy("Maya", ["Noa"], ["Maya and Noa: trip"]);
    expect(p.hide("Noa's class trip with Maya")).toBe("[Child B]'s class trip with [Child A]");
    expect(createFamilyPlanPrivacy("Maya", [], ["Maya: trip"]).hide("Maya's trip")).toBe("Maya's trip");
  });

  it("caps, trims and deduplicates the names it accepts", () => {
    const many = Array.from({ length: 12 }, (_, i) => `Kid${String.fromCharCode(65 + i)}x`);
    const p = createFamilyPlanPrivacy("Maya", [" maya ", "N", 7, "x".repeat(81), ...many], [many.join(" ")]);
    const s = sent(p);
    for (const n of many.slice(0, MAX_OTHER_CHILD_NAMES)) expect(s).not.toContain(n);
    expect(s).toContain(many[MAX_OTHER_CHILD_NAMES]);
    expect(s).not.toContain("[Child I]");
  });

  it("a rejected lowercase span is searched again, so a capitalised sibling inside it still hides", () => {
    const p = createFamilyPlanPrivacy("Noa", ["Anna Lee", "Lee"], ["Field trip Friday: anna Lee and Lee need a hat."]);
    expect(p.lines).toEqual(["Field trip Friday: anna [Child C] and [Child C] need a hat."]);
    const mae = createFamilyPlanPrivacy("Noa", ["Ella Mae", "Mae"], ["ella Mae and Noa: party on Sunday"]);
    expect(mae.household).toBe(true);
    expect(mae.lines).toEqual(["ella [Child C] and [Child A]: party on Sunday"]);
  });

  it.each([
    ["נועה", "עומר", ["הורים יקרים,", "ביום ל\"ג בעומר אין לימודים בגן"]],
    ["נועה", "עומר", ["ביום ל״ג בעומר אין לימודים"]],
    ["Noa", "Omer", ["Dear parents,", "No school on Lag Ba'Omer"]],
    ["Noa", "Omer", ["No school on Lag BaOmer"]],
  ])("a sibling named %s/%s never hides the holiday ל\"ג בעומר / Lag BaOmer: main's prompt", (selected, sibling, lines) => {
    const p = createFamilyPlanPrivacy(selected, [sibling], lines);
    expect(p.household).toBe(false);
    expect(sent(p)).toBe(mainPrompt(selected, lines));
  });

  it("still hides a sibling named עומר outside the holiday, in the same message", () => {
    const p = createFamilyPlanPrivacy("נועה", ["עומר"], ["ביום ל\"ג בעומר אין לימודים", "לעומר יש חוג ביום שני"]);
    expect(p.lines).toEqual(["ביום ל\"ג בעומר אין לימודים", "ל[Child B] יש חוג ביום שני"]);
  });

  it("clips a title that only outgrew the 80-character limit because a long name came back", () => {
    const p = createFamilyPlanPrivacy("Mia", ["Alexandria-Rose"], ["Alexandria-Rose: bring the signed permission slip by Wednesday"]);
    const aliased = "Bring the signed permission slip for [Child B] and the zoo trip lunch bag too";
    expect(aliased.length).toBeLessThanOrEqual(80);
    const title = p.restoreReply(reply([aliased])).familyPlanItems[0].title;
    expect(title.length).toBeLessThanOrEqual(80);
    expect(title.startsWith("Bring the signed permission slip for Alexandria-Rose and the zoo trip")).toBe(true);
  });

  it("hides the selected name first, so a sibling's alias never takes part of it", () => {
    const p = createFamilyPlanPrivacy("Rose Mary", ["Ella Rose"], ["Ella Rose Mary will bring hats Sunday", "Ella Rose: swim"]);
    const s = sent(p);
    expect(s).not.toMatch(/Rose|Mary/);
    expect(p.lines).toEqual(["Ella [Child A] will bring hats Sunday", "[Child B]: swim"]);
  });

  it("never reads prefix + sibling as a weekday or date word (ש+ישי = שישי): main's prompt", () => {
    const lines = ["הורים יקרים,", "ביום שישי 12.12 בשעה 08:30 מסיבת חנוכה בגן.", "ביום שלישי יש לשלוח תחפושת."];
    const p = createFamilyPlanPrivacy("נועה", ["ישי"], lines);
    expect(p.household).toBe(false);
    expect(sent(p)).toBe(mainPrompt("נועה", lines));
    const named = createFamilyPlanPrivacy("נועה", ["ישי"], ["ביום שישי לישי יש חוג"]);
    expect(named.lines).toEqual(["ביום שישי ל[Child B] יש חוג"]);
  });

  it("caps the siblings the message names, not the order they are listed in", () => {
    const p = createFamilyPlanPrivacy("Noa", ["Ari", "Ben", "Cal", "Dov", "Eli", "Gil", "Hal", "Ivo"], ["Ivo and Ari: swim kit on Friday."]);
    expect(p.lines).toEqual(["[Child C] and [Child B]: swim kit on Friday."]);
  });

  it("hides the leading words of a long name left at the end of a clipped title, for the output screen", () => {
    const long = "Annabelle Josephine Maximiliana Cordelia Evangeline";
    const p = createFamilyPlanPrivacy("Mia", [long], [`${long}: permission slip and lunch on Friday`]);
    const title = p.restoreReply(reply(["Sign permission slip and pack lunch for [Child B] trip"])).familyPlanItems[0].title;
    expect(title.length).toBeLessThanOrEqual(80);
    expect(p.hide(title)).not.toMatch(/Annabelle|Josephine|Maximiliana/);
  });

  it("treats regex metacharacters in a name literally", () => {
    const p = createFamilyPlanPrivacy("Maya", ["J.R.", "(Bo)"], ["J.R. and JxRx: trip", "(Bo) swims"]);
    expect(p.lines).toEqual(["[Child B] and JxRx: trip", "[Child C] swims"]);
  });
});
