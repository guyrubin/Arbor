import { describe, expect, it } from "vitest";
import { createFamilyPlanPrivacy, fold, MAX_OTHER_CHILD_NAMES } from "./householdRedaction.js";
import { createRedaction, REDACTION_DIRECTIVE } from "./redaction.js";
import { messageLines, uncutMessageLines } from "./familyPlanExtract.js";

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

  it("hides a contact address before a matching name can split it and repeats masking for the classifier", () => {
    const privacy = createFamilyPlanPrivacy("Maya", [], ["Maya: maya@example.test"]);
    expect(sent(privacy)).toContain("[Child]: [email]");
    expect(sent(privacy)).not.toContain("example.test");
    expect(privacy.hide("Maya: maya@example.test")).toBe("[Child]: [email]");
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
    // Only מאיה is named, so it takes the first letter; איה is not read into it.
    expect(noSelected.lines).toEqual(["טיול ל[Child A]"]);
    expect(noSelected.restoreReply(reply(["טיול ל[Child A]"])).familyPlanItems[0].title).toBe("טיול למאיה");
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

  it("aliases a case-folded spelling the matcher finds; the quote keeps it, the title gets the profile name", () => {
    const p = createFamilyPlanPrivacy(undefined, ["Νίκος", "Noa"], ["Ο ΝΊΚΟΣ και ο Νίκοσ έχουν εκδρομή", "NOA: swim"]);
    const s = sent(p);
    expect(s).not.toMatch(/Νίκο|ΝΊΚΟΣ|NOA/u);
    expect(p.restoreReply(reply(["[Child B] swim"], ["NOA: swim"])).familyPlanItems[0]).toMatchObject({ title: "Noa swim", quote: "NOA: swim" });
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

  it("hides household and single-child names again for the output screen", () => {
    const p = createFamilyPlanPrivacy("Maya", ["Noa"], ["Maya and Noa: trip"]);
    expect(p.hide("Noa's class trip with Maya")).toBe("[Child B]'s class trip with [Child A]");
    expect(createFamilyPlanPrivacy("Maya", [], ["Maya: trip"]).hide("Maya's trip")).toBe("[Child]'s trip");
  });

  it("caps, trims and deduplicates the names it accepts", () => {
    const many = Array.from({ length: 30 }, (_, i) => `Kid${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}x`);
    const p = createFamilyPlanPrivacy("Maya", [" maya ", "N", 7, "x".repeat(81), ...many], [many.join(" ")]);
    const s = sent(p);
    for (const n of many.slice(0, MAX_OTHER_CHILD_NAMES)) expect(s).not.toContain(n);
    expect(s).toContain(many[MAX_OTHER_CHILD_NAMES]);
    expect(s).toContain("[Child Z]");
    expect(s).not.toContain("maya");
  });

  it("a rejected lowercase span leaves the other names free to claim it, and ordinary names match in any case", () => {
    const p = createFamilyPlanPrivacy("Noa", ["Mark", "Lee", "Liam"], ["Please mark Lee and liam for the trip.", "Mark: hat"]);
    expect(p.lines).toEqual(["Please mark [Child C] and [Child D] for the trip.", "[Child B]: hat"]);
    const lower = createFamilyPlanPrivacy("Noa", ["Olivia"], ["reminder: olivia's class photo is on 14 dec"]);
    expect(lower.lines).toEqual(["reminder: [Child B]'s class photo is on 14 dec"]);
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
    expect(p.lines).toEqual(["[Child A] will bring hats Sunday", "[Child B]: swim"]);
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

  it("a sibling whose whole name holds the selected name is that sibling, never the selected child", () => {
    const p = createFamilyPlanPrivacy("איה", ["מאיה", "נועה"], ["מאיה צריכה ערכת שחייה ביום שישי", "נועה: הצגה ביום ראשון", "איה ומאיה: טיול"]);
    expect(p.lines).toEqual(["[Child B] צריכה ערכת שחייה ביום שישי", "[Child C]: הצגה ביום ראשון", "[Child A] ו[Child B]: טיול"]);
    expect(p.restoreReply(reply(["ערכת שחייה ל[Child B]"])).familyPlanItems[0].title).toBe("ערכת שחייה למאיה");
    const ron = createFamilyPlanPrivacy("רון", ["שרון"], ["הצגה של שרון ביום חמישי"]);
    expect(ron.lines).toEqual(["הצגה של [Child B] ביום חמישי"]);
    const ana = createFamilyPlanPrivacy("Ana", ["Ana Maria"], ["Ana Maria has her recital on 12 Dec.", "Ana needs gym kit Friday."]);
    expect(ana.lines).toEqual(["[Child B] has her recital on 12 Dec.", "[Child A] needs gym kit Friday."]);
  });

  it.each(["ישי ונועה: הטיול בשישי בשעה 8:00", "אסיפה בשלישי בשעה 18:00", "ובשישי מסיבה"])("a weekday with two prefix letters (%s) keeps its day", (line) => {
    const p = createFamilyPlanPrivacy("נועה", ["ישי"], [line]);
    expect(p.lines[0]).toMatch(/שישי|שלישי/);
  });

  it("restores a quote with the spelling that grounds it in its own line", () => {
    const line = "Dear parents, Noa and Maya: swim kit for NOA on Friday 10 Dec at 09:00";
    const p = createFamilyPlanPrivacy("Maya", ["Noa"], [line]);
    const out = p.restoreReply({ familyPlanItems: [{ line: 1, quote: "swim kit for [Child B] on Friday 10 Dec at 09:00", kind: "event", title: "Swim kit for [Child B]", date: "", time: "09:00" }] });
    expect(line).toContain(out.familyPlanItems[0].quote);
  });

  it("never hides the selected child less than main, across overlapping names and prefixes", () => {
    const selectedNames = ["איה", "מאיה", "רון", "Ana", "Rose Mary", "Eli", "נועה"];
    const siblingNames = ["מאיה", "איה", "שרון", "Ana Maria", "Ella Rose", "Eliana", "נועה לי", "ישי", "Lee"];
    const texts = ["מאיה ואיה", "ולמאיה ולאיה", "של שרון ורון", "Ana Maria and Ana", "Ella Rose Mary", "Eliana, Eli", "לנועה לי ולנועה", "בשישי ישי", "Lee and Eli"];
    for (const sel of selectedNames) for (const sib of siblingNames) for (const text of texts) {
      if (sel === sib) continue;
      const main = createRedaction(sel).redact(text);
      const ours = sent(createFamilyPlanPrivacy(sel, [sib], [text]));
      // A whole-word occurrence main removed must not reach the model in clear.
      const words = (s: string) => s.split(/[\s,.:]+/u).filter(Boolean);
      for (const w of words(text)) if (!words(main).includes(w) && w.includes(sel.split(" ")[0])) expect(words(ours), `${sel} / ${sib} / ${text}`).not.toContain(w);
    }
  });

  it("hides siblings whose names are ordinary words, and English ones where they are capitalised", () => {
    const he = createFamilyPlanPrivacy("נועה", ["תום", "עדי", "טל"], ["נועה ותום מביאים עוגה ביום שלישי", "לעדי ולטל יש טיול ביום חמישי"]);
    expect(he.lines).toEqual(["[Child A] ו[Child B] מביאים עוגה ביום שלישי", "ל[Child C] ול[Child D] יש טיול ביום חמישי"]);
    const en = createFamilyPlanPrivacy("Noa", ["Grace", "Hope"], ["Noa and Grace: recital Friday", "We hope Hope brings cupcakes Tuesday"]);
    expect(en.lines).toEqual(["[Child A] and [Child B]: recital Friday", "We hope [Child C] brings cupcakes Tuesday"]);
  });

  it.each(["אסיפת הורים ביום שני בשמונה בערב", "טיול ביום שמונה בדצמבר"])("a sibling named מונה never hides the number in '%s': main's prompt", (line) => {
    const p = createFamilyPlanPrivacy("נועה", ["מונה"], [line]);
    expect(p.household).toBe(false);
    expect(sent(p)).toBe(mainPrompt("נועה", [line]));
  });

  it("restores a quote position by position when one line spells a sibling two ways", () => {
    const line = "Maya and DANA: Dana trip on Monday";
    const p = createFamilyPlanPrivacy("Maya", ["Dana"], [line]);
    expect(p.lines).toEqual(["[Child A] and [Child B]: [Child B] trip on Monday"]);
    const out = p.restoreReply({ familyPlanItems: [{ line: 1, quote: "[Child B]: [Child B] trip", kind: "event", title: "Trip", date: "", time: "" }] });
    expect(out.familyPlanItems[0].quote).toBe("DANA: Dana trip");
  });

  it("hides a clipped Hebrew name with its prefix at the end of a title, for the output screen", () => {
    const long = "אלכסנדרה רוז מרגרטה";
    const p = createFamilyPlanPrivacy("נועה", [long], [`ל${long} יש טיול ביום חמישי`]);
    expect(p.hide("טופס חתום ולבוש חגיגי לאלכסנדרה רוז")).toBe("טופס חתום ולבוש חגיגי ל[Child B]");
  });

  it.each([
    ["Patrick", "St. Patrick's Day parade, wear green"],
    ["Eve", "Christmas Eve concert at 17:00"],
    ["Martin", "No school on Martin Luther King Day"],
    ["Victoria", "Closed for Victoria Day"],
    ["Valentine", "Valentine's Day cards due"],
  ])("a sibling named %s never hides the holiday in '%s': main's prompt", (sibling, line) => {
    const lines = [line, "Ana's class sings"];
    const p = createFamilyPlanPrivacy("Ana", [sibling], lines);
    expect(p.household).toBe(false);
    expect(sent(p)).toBe(mainPrompt("Ana", lines));
  });

  it("hides a Latin sibling name glued to a Hebrew prefix, as the selected child is", () => {
    const p = createFamilyPlanPrivacy("Liam", ["Noa"], ["טיול שנתי ביום רביעי ל-Noa", "להביא כובע לLiam ולNoa"]);
    expect(p.lines).toEqual(["טיול שנתי ביום רביעי ל-[Child B]", "להביא כובע ל[Child A] ול[Child B]"]);
    expect(p.hide("כובע ולNoa")).toBe("כובע ול[Child B]");
  });

  it.each([
    "Victoria's day trip is Tuesday 14 Jan",
    "Patrick's day out with class 3 is Friday",
    "Victoria's night out at the school disco is Friday 7pm",
    "Pack lunch, it is just Liam's day at the farm on Friday",
  ])("an ordinary possessive is not a holiday: '%s' hides the sibling", (line) => {
    const p = createFamilyPlanPrivacy("Noa", ["Liam", "Victoria", "Patrick"], [line]);
    expect(p.household).toBe(true);
    expect(p.lines[0]).not.toMatch(/Victoria|Patrick|Liam/);
  });

  it("a one-letter selected name keeps letter A, so a bare [Child] still means that child", () => {
    const p = createFamilyPlanPrivacy("J", ["Liam"], ["Liam: class trip Monday 2026-12-14"]);
    expect(p.lines).toEqual(["[Child B]: class trip Monday 2026-12-14"]);
    expect(p.restoreReply(reply(["[Child]'s class trip", "[Child B]'s bus"])).familyPlanItems.map((i) => i.title)).toEqual(["J's class trip", "Liam's bus"]);
  });

  it("leaves a selected name longer than the UI allows to main's path, in milliseconds", () => {
    const huge = "ab ".repeat(3333).trim();
    const lines = Array.from({ length: 60 }, (_, i) => `Ari trip ${i} on Friday`);
    const t0 = performance.now();
    const p = createFamilyPlanPrivacy(huge, ["Ari"], lines);
    expect(p.household).toBe(false);
    expect(performance.now() - t0).toBeLessThan(500);
  });

  it("reads a full household against a long message without heavy work", () => {
    const listed = Array.from({ length: 40 }, (_, k) => "x".repeat(2 + k));
    const lines = Array.from({ length: 60 }, () => "ו ".repeat(200));
    const t0 = performance.now();
    createFamilyPlanPrivacy("ו".repeat(80), listed, lines);
    expect(performance.now() - t0).toBeLessThan(1500);
  });

  it("treats regex metacharacters in a name literally", () => {
    const p = createFamilyPlanPrivacy("Maya", ["J.R.", "(Bo)"], ["J.R. and JxRx: trip", "(Bo) swims"]);
    expect(p.lines).toEqual(["[Child B] and JxRx: trip", "[Child C] swims"]);
  });

  // Rounds 10–11: a name the LINE_MAX cut splits is read from the uncut line and hidden whole.
  /** What the route passes: the cut lines and the same lines uncut. */
  const read = (selected: string | undefined, others: string[], text: string) =>
    createFamilyPlanPrivacy(selected, others, messageLines(text), uncutMessageLines(text));
  const pad = (n: number) => "x".repeat(n);

  it("hides a sibling's name the line cut splits, and maps a quote across it back to the cut line", () => {
    const text = pad(372) + " parents of Dan, Tom Alexandra, thank you!\n" + pad(393) + " Ana Maria came\nNoa trip";
    const lines = messageLines(text);
    expect(lines[0].endsWith("Tom Alexand")).toBe(true);
    const p = read("Noa", ["Alexandra", "Ana Maria"], text);
    expect(p.household).toBe(true);
    expect(sent(p)).not.toMatch(/Alexan|Ana M|thank/u);
    expect(p.lines[0].endsWith("Tom [Child B]")).toBe(true);
    expect(p.lines[1].endsWith("[Child C]")).toBe(true);
    const q = p.lines[0].slice(p.lines[0].lastIndexOf("Tom"));
    expect(p.restoreReply({ familyPlanItems: [{ line: 1, quote: q, kind: "note", title: "Thanks", date: "", time: "" }] }).familyPlanItems[0].quote).toBe("Tom Alexand");
  });

  it.each([
    ["an email earlier on the line", "Write to teacher.long.address@school-example.org about it. " + pad(335) + " Alexander brings lunch", ["Alexander"], "Alexa"],
    ["a Hebrew prefix", "הטיול ביום שלישי. " + pad(376) + " ולאביגיל יש חוג", ["אביגיל"], "לאבי"],
    ["a cut after the first word of a two-word name", "Trip on 12 Dec. " + pad(379) + " Ana Maria brings hats", ["Ana Maria"], "Ana"],
    ["a sibling whose name starts with the selected child's", "Trip on 12 Dec. " + pad(370) + " Noa Alexander brings hats", ["Noa Alexander"], "Alexand"],
  ])("hides a split name with %s", (_case, text, others, part) => {
    expect(messageLines(text)[0].length).toBe(400);
    expect(uncutMessageLines(text)[0].length).toBeGreaterThan(400);
    const p = read("Noa", others, text + "\nNoa swims");
    expect(p.household).toBe(true);
    expect(p.lines[0]).toMatch(/\[Child B\]$/u);
    expect(sent(p)).not.toContain(part);
    expect(p.lines[0]).not.toMatch(/\[Child A\]\s*$/u);
  });

  it.each([
    ["8 am", ["Amy"], pad(392) + " at 8 am, bring towels"],
    ["money to", ["Tobias"], pad(386) + " send money to the office"],
    ["לא", ["לאה"], pad(383) + " בשעה 18:00 לא תתקיים בזום"],
  ])("leaves a whole word at the cut alone (%s) when the sibling is not named", (_w, others, text) => {
    const p = read("Noa", others, text + "\nNoa swims");
    expect(p.household).toBe(false);
    expect(sent(p)).toBe(mainPrompt("Noa", messageLines(text + "\nNoa swims")));
  });

  it("leaves a short line alone, and a cut tail that is not a household name", () => {
    expect(read("Noa", ["Alexandra"], "Tom Alexand trip\nNoa").household).toBe(false);
    expect(read("Noa", ["Alexandra"], pad(393) + " Bob Roberts came\nNoa").household).toBe(false);
  });

  it("hides a capital-only sibling stored in lowercase on the output screen, after restore wrote it back", () => {
    const p = createFamilyPlanPrivacy("Noa", ["mark"], ["Mark's class trip is on Tuesday 15 Dec, Noa stays home"]);
    const title = p.restoreReply({ familyPlanItems: [{ line: 1, quote: "q", kind: "event", title: "[Child B]'s class trip", date: "", time: "" }] }).familyPlanItems[0].title;
    expect(title).toBe("mark's class trip");
    expect(p.hide(title)).toBe("[Child B]'s class trip");
  });

  it("matches a name written with a geresh, a curly apostrophe or decomposed accents", () => {
    const p = createFamilyPlanPrivacy("נועה", ["ג'וליה", "Zoë"], ["ג׳וליה מסיבה ביום שישי", "ג’וליה ו-Zoe\u0308 trip"]);
    expect(p.household).toBe(true);
    expect(p.lines[0]).toBe("[Child B] מסיבה ביום שישי");
    expect(sent(p)).not.toMatch(/וליה|Zo/u);
  });

  it("restores titles to the profile name, as main does, and quotes to the message's spelling", () => {
    const p = createFamilyPlanPrivacy("Noa", ["Ari"], ["REMINDER: NOA AND ARI'S CLASS TRIP ON THURSDAY", "Bring a packed lunch"]);
    const out = p.restoreReply({ familyPlanItems: [
      { line: 2, quote: "Bring a packed lunch", kind: "note", title: "Packed lunch for [Child A]", date: "", time: "" },
      { line: 1, quote: "[Child A] AND [Child B]'S CLASS TRIP", kind: "event", title: "[Child B]'s class trip", date: "", time: "" },
    ] });
    expect(out.familyPlanItems[0]).toMatchObject({ title: "Packed lunch for Noa" });
    expect(out.familyPlanItems[1]).toMatchObject({ title: "Ari's class trip", quote: "NOA AND ARI'S CLASS TRIP" });
  });

  it.each([
    "Lag B'Omer bonfire on Thursday", "Lag Ba-Omer bonfire Thursday", "Lag Be'Omer picnic",
    "St Nicholas Day party Friday", "Patrick's Day parade",
  ])("keeps the holiday in %s visible to the model", (line) => {
    const p = createFamilyPlanPrivacy("Noa", ["Omer", "Nicholas", "Patrick"], [line, "Noa trip"]);
    expect(p.lines[0]).toBe(line);
  });

  // Round 12.
  it.each([
    ["Lucy", "Lucy's day at the zoo is on Friday", "[Child B]'s Day at the Zoo"],
    ["George", "George's day out is Friday", "[Child B]'s Day Out"],
    ["Victoria", "Victoria day trip Friday", "[Child B] Day Trip"],
  ])("hides a restored %s on the output screen even when the title reads like a holiday", (name, line, title) => {
    const p = createFamilyPlanPrivacy("Maya", [name], [line, "Maya swims"]);
    expect(p.lines[0]).toContain("[Child B]");
    const restored = p.restoreReply({ familyPlanItems: [{ line: 1, quote: "q", kind: "event", title, date: "", time: "" }] }).familyPlanItems[0].title;
    expect(restored).toContain(name);
    expect(p.hide(restored)).not.toContain(name);
  });

  it.each(["Friday: David's Day Out at the farm, Maya too", "Lucy's Day Off is Friday"])("hides a sibling in an ordinary capitalised phrase: %s", (line) => {
    const p = createFamilyPlanPrivacy("Maya", ["David", "Lucy"], [line]);
    expect(p.household).toBe(true);
    expect(sent(p)).not.toMatch(/David|Lucy/u);
  });

  it.each([["חן", "מבחן בחשבון ביום רביעי 16.12"], ["טל", "הטיול בוטל ביום שני"], ["טל", "הטיול מבוטל ביום שני"]])("keeps a school word a prefix plus %s spells visible", (name, line) => {
    const p = createFamilyPlanPrivacy("Noa", [name], [line, `${name} ו-Noa`]);
    expect(p.lines[0]).toBe(line);
    expect(p.lines[1]).toBe("[Child B] ו-[Child A]");
  });

  it("hides a decomposed sibling name that crosses the cut, however long its decomposed form", () => {
    const nm = "Amélie Éloïse Hélène Bénédicte Thérèse Léonie";
    const text = "Ari swim\n" + "x".repeat(395) + " " + nm.normalize("NFD") + " trip Friday";
    const p = createFamilyPlanPrivacy("Dylan", [nm, "Ari"], messageLines(text), uncutMessageLines(text));
    expect(p.lines[1]).toMatch(/\[Child [BC]\]$/u);
    expect(sent(p)).not.toContain("Am");
  });

  // Round 13.
  it.each([
    ["נועה", "ישי", "ישי ונועה מביאים עוגה ביום שלישי", "תזכורת ש[Child B] מביא עוגה"],
    ["נועה", "מונה", "מונה ונועה: כובע", "כובע ש[Child B] צריכה"],
    ["Noa", "max", "Max צריך כובע, Noa גם", "כובע ל[Child B]"],
    ["Dylan", "Ari", "Dylan and Ari: swim", "[Child B]s swim kit"],
    ["Dylan", "Ari", "Dylan and Ari: trip", "[Child A]2 and [Child B]_trip"],
  ])("screens the model's own title for %s / %s, never the restored name", (selected, sibling, line, title) => {
    const p = createFamilyPlanPrivacy(selected, [sibling], [line]);
    expect(p.household).toBe(true);
    const restored = p.restoreReply({ familyPlanItems: [{ line: 1, quote: "q", kind: "note", title, date: "", time: "" }] }).familyPlanItems[0].title;
    expect(restored).toContain(sibling);
    expect(p.hide(restored)).toBe(title);
    expect(p.hide(`  ${restored} `)).toBe(title);
  });

  it("still re-matches text restore did not write (a restored prefixed profile spelling is hidden)", () => {
    const p = createFamilyPlanPrivacy("נועה", ["ישי"], ["ישי ונועה מביאים עוגה"]);
    expect(p.hide("תזכורת שישי מביא עוגה")).toBe("תזכורת ש[Child B] מביא עוגה");
  });

  it.each([["Sivan", "Shavuot assembly on 6 Sivan at 9:00."], ["Adar", "Rosh Chodesh Adar party, bring costumes."], ["Nisan", "Spring break begins 14 Nisan."], ["Elul", "Elul assembly 1 Elul."]])(
    "keeps a Hebrew month in Latin letters visible when a sibling is named %s, as on main", (name, line) => {
      const p = createFamilyPlanPrivacy("Dylan", [name], [line, `${name}'s class trip Thursday.`, "Dylan swims"]);
      expect(p.lines[0]).toBe(line);
    });

  // Round 14.
  it("lets a prefixed longer sibling name win over a shorter whole one inside it", () => {
    const p = createFamilyPlanPrivacy("דן", ["אור", "נועה אור"], ["לנועה אור יש טיול ביום חמישי", "אור ודן"]);
    expect(p.lines[0]).toBe("ל[Child C] יש טיול ביום חמישי");
    expect(sent(p)).not.toContain("נועה");
  });

  it.each([
    ["נועה", "בת-אל", "נועה ובת־אל: טיול ביום חמישי"],
    ["Noa", "Anne-Marie", "Anne Marie brings cake on Monday, Noa too"],
    ["Noa", "Jean-Luc", "Noa and Jean–Luc: trip on Thursday"],
    ["Noa", "Anne Marie", "Anne-Marie brings cake, Noa too"],
  ])("matches %s's sibling %s across hyphen, maqaf, dash and space spellings", (selected, sibling, line) => {
    const p = createFamilyPlanPrivacy(selected, [sibling], [line]);
    expect(p.household).toBe(true);
    expect(sent(p)).not.toMatch(/בת|Anne|Marie|Jean|Luc/u);
  });

  it("never shows part of the selected name that main hides when a sibling's name overlaps it", () => {
    const line = "Mia Lee Mia Lee brings cake on Friday";
    const p = createFamilyPlanPrivacy("Mia Lee", ["Lee Mia Lee"], [line]);
    expect(sent(p)).not.toMatch(/Mia|Lee/u);
  });

  it.each([
    ["Min", "Pickup is 30 min early on Friday, at 12:30"],
    ["טל", "הטיול של יום חמישי ובוטל, נועה תגיע ב-8:00"],
    ["טל", "יש לבטל את ההרשמה עד יום רביעי 20.12"],
    ["תום", "האיסוף בתום יום הלימודים, 13:30"],
  ])("keeps main's prompt when sibling %s is never named: %s", (sibling, line) => {
    const selected = /[a-z]/i.test(sibling) ? "Noa" : "נועה";
    const p = createFamilyPlanPrivacy(selected, [sibling], [line]);
    expect(p.household).toBe(false);
    expect(sent(p)).toBe(mainPrompt(selected, [line]));
  });

  it.each([
    ["אסתר", "אין לימודים בתענית אסתר, נא לאסוף ב-12:00"],
    ["Esther", "No school on the Fast of Esther; pickup 12:00"],
    ["Ash", "No school on Ash Wednesday"],
    ["Lincoln", "School closed for Lincoln's Birthday"],
  ])("keeps the holiday visible with a sibling named %s", (sibling, line) => {
    const selected = /[a-z]/i.test(sibling) ? "Noa" : "נועה";
    expect(createFamilyPlanPrivacy(selected, [sibling], [line]).lines[0]).toBe(line);
  });

  it("judges a holiday at the cut from the words after it", () => {
    const patrick = "y".repeat(386) + " Patrick's Day Out at the zoo\nNoa swims";
    const pp = createFamilyPlanPrivacy("Noa", ["Patrick"], messageLines(patrick), uncutMessageLines(patrick));
    expect(pp.household).toBe(true);
    expect(sent(pp)).not.toContain("Patrick");
    const victoria = "y".repeat(389) + " Victoria Day, no school\nNoa swims";
    const pv = createFamilyPlanPrivacy("Noa", ["Victoria"], messageLines(victoria), uncutMessageLines(victoria));
    expect(pv.lines[0].endsWith("Victoria D")).toBe(true);
  });

  // Round 15.
  it("sends an address the cut splits as its whole token, never part of a name inside it", () => {
    const head = "Alexandra and Noa trip Tuesday. Dear parents ";
    const text = head + "y".repeat(400 - head.length - 6) + " Alexandra@gmail.com see you\nNoa";
    expect(messageLines(text)[0].endsWith("Alexa")).toBe(true);
    const p = createFamilyPlanPrivacy("Noa", ["Alexandra"], messageLines(text), uncutMessageLines(text));
    expect(p.household).toBe(true);
    expect(sent(p)).not.toContain("Alexa");
    expect(p.lines[0].endsWith("[email]")).toBe(true);
  });

  it.each([
    ["Noa", ["נועה אור", "אור יוסף"], "נועה אור יוסף יום שני", /יוסף|נועה|אור/u],
    [undefined, ["Lee Ann", "Noa Lee"], "Noa Lee Ann trip Tuesday", /Noa|Lee|Ann/u],
    ["Noa Lee", ["Lee Ann"], "Noa Lee Ann trip Tuesday", /Noa|Lee|Ann/u],
  ])("hides every word of two names that share one (%s)", (selected, others, line, leak) => {
    const p = createFamilyPlanPrivacy(selected, others, [line]);
    expect(p.household).toBe(true);
    expect(p.lines[0]).not.toMatch(leak);
  });

  it("matches a profile name whose marks are in neither normal form, as main does", () => {
    const sel = "\u05E9\u05C1\u05B7\u05D9";
    expect(sel).not.toBe(sel.normalize("NFC"));
    const line = `טיול ל${sel} ותום ביום שני בשמונה`;
    const p = createFamilyPlanPrivacy(sel, ["תום"], [line]);
    expect(p.household).toBe(true);
    expect(sent(p)).not.toContain(sel);
    expect(createRedaction(sel).redact(line)).not.toContain(sel);
  });

  it.each([["--"], ["- -"], ["——"]])("ignores a name with no letter or digit (%s)", (dash) => {
    const lines = ["Trip on Monday.", "Bring hat , please !"];
    const p = createFamilyPlanPrivacy("Noa", [dash], lines);
    expect(p.household).toBe(false);
    expect(createFamilyPlanPrivacy(dash, ["Ari"], ["Ari -- trip"]).household).toBe(false);
  });

  it("bounds the work: many long many-part names finish quickly", () => {
    const text = Array.from({ length: 10 }, () => "בב ".repeat(400)).join("\n");
    const names = Array.from({ length: 100 }, (_, i) => ("ב ".repeat(38) + "ק" + i).slice(0, 80));
    const t0 = performance.now();
    createFamilyPlanPrivacy("דן", names, messageLines(text), uncutMessageLines(text));
    const fewParts = Array.from({ length: 100 }, (_, i) => `ב ב ב ב ב ק${i}`);
    createFamilyPlanPrivacy("דן", fewParts, messageLines(text), uncutMessageLines(text));
    expect(performance.now() - t0).toBeLessThan(150);
  });

  it("matches names next to astral characters and emoji without stalling", () => {
    const p = createFamilyPlanPrivacy("Noa", ["Ari", "𝒜ri"], ["🎉Ari🎉 and Noa: party 😀😀 Friday", "𝒜ri𝒜ri 𝒜ri"]);
    expect(p.lines[0]).toBe("🎉[Child B]🎉 and [Child A]: party 😀😀 Friday");
    expect(p.lines[1]).toBe("𝒜ri𝒜ri [Child C]");
  });

  // Round 16.
  it.each([["Sam", "Noa and ſam swim Friday", "ſam"], ["Μιχάλης", "Noa and µιχάλης swim Friday", "µιχάλης"]])("finds sibling %s in a case-fold spelling", (name, line, spelled) => {
    const p = createFamilyPlanPrivacy("Noa", [name], [line]);
    expect(p.household).toBe(true);
    expect(sent(p)).not.toContain(spelled);
  });

  it.each([["Anne--Marie", "Anne--Marie and Dan: trip on Friday 14 Nov"], ["Anne - - Marie", "Anne - - Marie and Dan: trip on Friday"], ["Ann.e", "Ann.e and Dan: trip"]])(
    "never sends a selected name main hides (%s)", (sel, line) => {
      expect(createRedaction(sel).redact(line)).not.toContain(sel);
      const p = createFamilyPlanPrivacy(sel, ["Dan"], [line]);
      expect(p.household).toBe(true);
      expect(sent(p)).not.toContain(sel);
    });

  it("hides a sibling with a many-part name", () => {
    const line = "Dylan and María de los Ángeles García de la Cruz: class trip on Thursday at 09:00.";
    const p = createFamilyPlanPrivacy("Dylan", ["María de los Ángeles García de la Cruz"], [line]);
    expect(p.lines[0]).toBe("[Child A] and [Child B]: class trip on Thursday at 09:00.");
  });

  it("fuzz: never sends a selected name that main hides (seeded, 400 names)", () => {
    let seed = 1234567;
    const rand = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    const parts = ["a", "N", "o", "é", "e\u0301", "א", "ב", "ש", "\u05C1", "\u05B7", "י", "-", "--", " ", " - ", "'", "׳", "״", ".", "ſ", "Ω", "ß", "1"];
    const siblings = ["Dan", "ארי", "Lee Ann", "בן"];
    for (let k = 0; k < 400; k++) {
      let sel = "";
      const len = 2 + rand(7);
      for (let j = 0; j < len; j++) sel += parts[rand(parts.length)];
      sel = sel.trim();
      if (sel.length < 2) continue;
      const sib = siblings[rand(siblings.length)];
      const line = [`${sel} and ${sib}: trip Friday`, `ל${sel} ו${sib} יש חוג`, `${sib}, ${sel}! swim`][rand(3)];
      const p = createFamilyPlanPrivacy(sel, [sib], [line]);
      const main = mainPrompt(sel, [line]);
      if (!main.includes(sel)) expect(sent(p).includes(sel), JSON.stringify({ sel, sib, line })).toBe(false);
    }
  });

  // Round 17.
  it("finds a sibling written with ẞ or ß either way round", () => {
    expect(createFamilyPlanPrivacy("Noa", ["Jonas Weiß"], ["NOA UND JONAS WEIẞ: AUSFLUG AM FREITAG"]).lines[0]).toBe("[Child A] UND [Child B]: AUSFLUG AM FREITAG");
    expect(createFamilyPlanPrivacy("Noa", ["JONAS WEIẞ"], ["Noa and Jonas Weiß: trip Friday"]).lines[0]).toBe("[Child A] and [Child B]: trip Friday");
  });

  it("the presence check is never stricter than the matcher, for every case pair in the BMP", () => {
    const misses: string[] = [];
    for (let cp = 0x41; cp <= 0xffff; cp++) {
      if (cp >= 0xd800 && cp <= 0xdfff) continue;
      const c = String.fromCharCode(cp);
      if (!/\p{L}/u.test(c)) continue;
      const re = new RegExp(`^${c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "iu");
      for (const d of new Set([c.toUpperCase(), c.toLowerCase()])) {
        if (d !== c && re.test(d) && !fold(d).includes(fold(c))) misses.push(`${c}→${d}`);
      }
    }
    expect(misses).toEqual([]);
  });
});

