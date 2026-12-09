/**
 * H05 S7: /api/family-plan/extract redacts EVERY household child (each form
 * of its name and of its Latin spelling, and the family surname)
 * (read on the server from the signed-in owner's children), not only the
 * childName the client sends; each comes back exactly in the draft. The prompt
 * version is unchanged, and the route's logger never sees the message.
 * Synthetic names and messages only.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { createApiRouter } from "./api.js";
import { createTestConfig } from "../testConfig.js";
import { loadFramework } from "../services/framework.js";
import { LocalMemoryStore } from "../memory/localMemoryStore.js";
import { LocalShareStore } from "../sharing/shares.js";
import { LocalConsentStore } from "../sharing/consent.js";
import { createCounterStore } from "../server/quotaStore.js";
import { createEntitlementStore } from "../server/entitlements.js";
import { createReferralStore } from "../server/referral.js";
import { createConsultStore } from "../server/consultRequests.js";
import { createAdminMetricsStore } from "../server/adminMetrics.js";
import { createWaitlistStore } from "../server/waitlist.js";
import { logger } from "../server/logger.js";
import type { ModelProvider } from "../ai/modelRouter.js";
import { buildFamilyPlanExtractPrompt, PROMPT_VERSIONS } from "../ai/prompts.js";
import { createHouseholdRedaction, createRedaction, redactChildNameOnly, REDACTION_DIRECTIVE, type HouseholdChildName } from "../server/redaction.js";
import { todayLine } from "../server/familyPlanExtract.js";
import type { HouseholdChild } from "../server/householdNames.js";
import { dayKey, addDays } from "../lib/familyPlan/model.js";

let prompts: { prompt: string; promptVersion?: string }[] = [];
let reply: unknown = { familyPlanItems: [] };
const stub = {
  generateJson: async (req: { prompt: string; promptVersion?: string }) => { prompts.push(req); if (reply instanceof Error) throw reply; return reply; },
  async *streamText() { yield ""; },
  async *generateJsonStream() { yield "{}"; },
} as unknown as ModelProvider;

let householdCalls: string[] = [];
type Entry = string | HouseholdChild;
let household: () => Promise<Entry[]> = async () => ["Maya Example", "Maya", "Eitan", "נועה"];
const servers: Server[] = [];
let baseUrl = "";
let anonUrl = "";
let namedParentUrl = "";
const start = async (uid: string | null, parentName?: string) => {
  const config = createTestConfig();
  const entitlementStore = createEntitlementStore(config);
  const app = express();
  app.use(express.json());
  if (uid) app.use((req, _res, next) => { (req as unknown as { user: { uid: string; name?: string } }).user = { uid, ...(parentName ? { name: parentName } : {}) }; next(); });
  app.use("/api", createApiRouter({
    config, modelProvider: stub, memoryStore: new LocalMemoryStore(), shareStore: new LocalShareStore(),
    consentStore: new LocalConsentStore(), framework: loadFramework(), entitlementStore,
    referralStore: createReferralStore(config, entitlementStore), counters: createCounterStore(config),
    consultStore: createConsultStore(config), adminMetrics: createAdminMetricsStore(config), waitlistStore: createWaitlistStore(config),
    householdNames: async (u) => { householdCalls.push(u); return (await household()).map((e) => (typeof e === "string" ? { name: e } : e)); },
  }));
  const server = await new Promise<Server>((resolve) => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
  servers.push(server);
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
};
beforeAll(async () => { baseUrl = await start("owner-1"); anonUrl = await start(null); namedParentUrl = await start("owner-2", "Dana Example"); });
afterAll(async () => { await Promise.all(servers.map((s) => new Promise<void>((resolve) => s.close(() => resolve())))); });
beforeEach(() => { prompts = []; householdCalls = []; reply = { familyPlanItems: [] }; household = async () => ["Maya Example", "Maya", "Eitan", "נועה"]; });

const TODAY = dayKey(new Date());
const post = (url: string, body: Record<string, unknown>) => fetch(`${url}/api/family-plan/extract`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("family-plan extract: every household child's name is redacted (H05 S7)", () => {
  it("redacts the named child and every sibling, in English and Hebrew, and restores them in the draft", async () => {
    const trip = addDays(TODAY, 3);
    reply = { familyPlanItems: [{ line: 2, quote: "[Child 2] brings a hat", kind: "event", title: "[Child 2]'s trip", date: trip, time: "08:15" }] };
    const text = `Maya's class meets at the gate.\nEitan brings a hat on ${trip} at 08:15.\nולנועה יש חזרה בשעה 17:00`;
    const res = await post(baseUrl, { text, language: "en", today: TODAY, childName: "Maya" });
    expect(res.status).toBe(200);
    expect(householdCalls).toEqual(["owner-1"]);
    const sent = prompts[0].prompt;
    expect(sent).not.toMatch(/Maya|Eitan|נועה/);
    expect(sent).toContain("[Child]'s class meets");
    expect(sent).toContain("[Child 2] brings a hat");
    expect(sent).toMatch(/ול\[Child \d\] יש חזרה/);
    const body = await res.json() as { items: { title: string }[] };
    expect(body.items[0].title).toBe("Eitan's trip");
  });

  it("never sends the named child's surname, and the same child keeps [Child] in every form", async () => {
    household = async () => ["Maya Example", "Eitan Example"];
    const res = await post(baseUrl, { text: "Maya Example and Maya: sports day Friday 09:00.\nEitan Example brings Eitan's hat", language: "en", today: TODAY, childName: "Maya Example" });
    expect(res.status).toBe(200);
    const sent = prompts[0].prompt;
    expect(sent).not.toMatch(/Example|Maya|Eitan/);
    expect(sent).toContain("[Child] and [Child]: sports day");
    expect(sent).toContain("[Child 2] brings [Child 2]'s hat");
    expect(sent).not.toContain("[Child 3]");
  });

  it("never sends a surname when the client names no child", async () => {
    household = async () => ["Maya Example", "Eitan Example"];
    await post(baseUrl, { text: "Maya Example, Maya and Eitan Example: sports day Friday 09:00", language: "en", today: TODAY });
    expect(prompts[0].prompt).not.toMatch(/Example|Maya|Eitan/);
  });

  it("redacts a Hebrew-named child's Latin spelling as the same child, and restores the stored name", async () => {
    household = async () => [{ name: "נועה", nameLatin: "Noa" }, "Eitan"];
    reply = { familyPlanItems: [{ line: 1, quote: "[Child 2] brings", kind: "event", title: "[Child]'s recital", date: addDays(TODAY, 2), time: "17:00" }] };
    const res = await post(baseUrl, { text: "Noa has a recital at 17:00. Eitan brings the flowers. נועה צריכה שמלה", language: "en", today: TODAY });
    expect(res.status).toBe(200);
    const sent = prompts[0].prompt;
    expect(sent).not.toMatch(/Noa|נועה|Eitan/);
    expect(sent).toContain("[Child] has a recital");
    expect(sent).toContain("[Child] צריכה שמלה");
    expect(sent).toContain("[Child 2] brings");
    expect(sent).not.toContain("[Child 3]");
    const body = await res.json() as { items: { title: string }[] };
    expect(body.items[0].title).toBe("נועה's recital");
  });

  it("never sends a middle name or surname in any combination, nor a surname standing alone", async () => {
    household = async () => ["Maya Rose Example", "Eitan Example"];
    const text = "Maya Example, Maya Rose and Rose Example: sports day.\nThe Example family hosts. Mrs Example drives Eitan.\nמשפחת כהן מארחת";
    await post(baseUrl, { text, language: "en", today: TODAY });
    const sent = prompts[0].prompt;
    expect(sent).not.toMatch(/Example|Maya|Rose|Eitan/);
    expect(sent).toContain("[Child], [Child] and [Child]: sports day");
    expect(sent).toContain("The [Family] family hosts. Mrs [Family] drives [Child 2]");
  });

  it("takes the family surname from the signed-in parent when the household stores first names only", async () => {
    household = async () => ["Maya"];
    await post(namedParentUrl, { text: "Maya Example: sports day. The Example family hosts.", language: "en", today: TODAY, childName: "Maya" });
    const sent = prompts[0].prompt;
    expect(sent).not.toMatch(/Example|Maya|Dana/);
    expect(sent).toContain("[Child] [Family]: sports day. The [Family] family hosts.");
  });

  it("redacts the household's names even when the client names no child (the H09 opening)", async () => {
    const res = await post(baseUrl, { text: "Eitan and Maya: sports day Friday 09:00", language: "en", today: TODAY });
    expect(res.status).toBe(200);
    expect(prompts[0].prompt).not.toMatch(/Eitan|Maya/);
  });

  it("keeps the prompt version and still runs when the household names can't be read", async () => {
    household = async () => { throw new Error("firestore down"); };
    const res = await post(baseUrl, { text: "Maya: sports day Friday 09:00", language: "en", today: TODAY, childName: "Maya" });
    expect(res.status).toBe(200);
    expect(prompts[0].prompt).not.toContain("Maya");
    expect(prompts[0].promptVersion).toBe(PROMPT_VERSIONS.family_plan_extract.version);
  });

  it("does not look anyone up without a signed-in owner", async () => {
    await post(anonUrl, { text: "Maya: sports day Friday 09:00", language: "en", today: TODAY, childName: "Maya" });
    expect(householdCalls).toEqual([]);
    expect(prompts[0].prompt).not.toContain("Maya");
  });

  it("keeps the dates when a sibling is called June or May, and still redacts the names and Hebrew everyday-word names", async () => {
    household = async () => [{ name: "Noa Example" }, { name: "June" }, { name: "May" }, { name: "אור" }];
    const text = "School trip on 14 June at 9:00; forms back by 2 May. June's hat, Noa Example drives. June will bring MAY's form.\nנא להביא פנס אור ביום שני";
    const res = await post(namedParentUrl, { text, language: "en", today: TODAY, childName: "Noa" });
    expect(res.status).toBe(200);
    const sent = prompts[0].prompt;
    expect(sent).toContain("School trip on 14 June at 9:00; forms back by 2 May.");
    expect(sent).toContain("[Child 2]'s hat, [Child] drives. [Child 2] will bring [Child 3]'s form.");
    expect(sent).toContain("נא להביא פנס [Child 4] ביום שני");
    expect(sent).not.toMatch(/Noa|Example|אור/);
  });

  it("redacts the named child when the name is also a Hebrew everyday word, as createRedaction does", async () => {
    household = async () => [{ name: "רון כהן" }];
    await post(namedParentUrl, { text: "רון ושירה: יעל תביא כובע מחר", language: "he", today: TODAY, childName: "רון" });
    const sent = prompts[0].prompt;
    expect(sent).toContain("[Child] ושירה");
    expect(sent).not.toMatch(/רון/);
  });

  it("answers quickly with a very long childName (no regex per word run)", async () => {
    const long = Array.from({ length: 400 }, (_, i) => `w${i}`).join(" ");
    household = async () => [{ name: long, nameLatin: long }];
    const t0 = Date.now();
    const res = await post(baseUrl, { text: "w0 w1 w2: sports day Friday 09:00\n".repeat(100), language: "en", today: TODAY, childName: long });
    expect(res.status).toBe(200);
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(prompts[0].prompt).toContain("[Child]: sports day Friday 09:00");
  });

  it("sends a photographed note's dd.mm.yyyy and ISO dates with their times to the model, never as [phone]", async () => {
    for (const line of ["טיול ביום שני 14.06.2026 10:30", "Trip on 14.06.2026 08:30-12:00", "Trip 2026-06-14 08:30", "Dates: 14.06 - 16.06.2026"]) {
      prompts = [];
      const res = await post(baseUrl, { text: `${line}\nCall 054-123-4567`, language: "en", today: TODAY, childName: "Maya" });
      expect(res.status).toBe(200);
      expect(prompts[0].prompt).toContain(line);
      expect(prompts[0].prompt).not.toContain("054-123-4567");
    }
  });

  it("redacts the named child's whole long name and calendar-word names as main did", async () => {
    household = async () => [];
    await post(baseUrl, { text: "Maya Rose Lee Ann Example is coming. June 3 crayons in June's bag; june will bring", language: "en", today: TODAY, childName: "Maya Rose Lee Ann Example" });
    expect(prompts[0].prompt).toContain("[Child] is coming.");
    expect(prompts[0].prompt).not.toMatch(/Example/);
    prompts = [];
    await post(baseUrl, { text: "June 3 crayons in June's bag; june will bring", language: "en", today: TODAY, childName: "June" });
    expect(prompts[0].prompt).toContain("[Child] 3 crayons in [Child]'s bag; [Child] will bring");
  });

  it("never rewrites Arbor's own instructions with a sibling's or surname's short form (Or, Day, Do)", async () => {
    // Synthetic: a sibling אור / Or and parents whose token surnames are Day and Do.
    household = async () => [{ name: "נועה", nameLatin: "Noa" }, { name: "אור", nameLatin: "Or" }];
    const dayParentUrl = await start("owner-3", "Sam Day");
    const doParentUrl = await start("owner-4", "Lan Do");
    const text = "Return the form by Monday or Tuesday. Or brings a hat.\nSports day on Friday, the Day family can do it";
    for (const url of [baseUrl, dayParentUrl, doParentUrl]) {
      prompts = [];
      const res = await post(url, { text, language: "en", today: TODAY, childName: "Noa" });
      expect(res.status).toBe(200);
      const privacy = createHouseholdRedaction("Noa", [{ name: "נועה", nameLatin: "Noa" }, { name: "אור", nameLatin: "Or" }], url === dayParentUrl ? ["Sam Day"] : url === doParentUrl ? ["Lan Do"] : []);
      const lines = text.split("\n").map((l) => privacy.redact(l));
      // The template is exactly main's (only the named child's name redacted); only the note lines carry household aliases.
      expect(prompts[0].prompt).toBe(buildFamilyPlanExtractPrompt({ today: todayLine(TODAY), lines, language: "en" }) + REDACTION_DIRECTIVE);
      expect(prompts[0].prompt).toContain("Never diagnose autism, ADHD, anxiety, speech delay, trauma, or any condition");
      expect(prompts[0].prompt).toContain("When the message gives no day for the item, date is \"\"");
      expect(prompts[0].prompt).toContain("something the family must do or return by a day");
      expect(prompts[0].prompt).not.toMatch(/\[Child 2\][^\n]*\[Child 2\][^\n]*\[Child 2\]/);
      expect(prompts[0].prompt).toContain("Return the form by Monday or Tuesday. [Child 2] brings a hat.");
      expect(prompts[0].prompt).toMatch(/Sports day on Friday, the (\[Family\]|Day) family can do it/);
    }
  });

  it("still redacts the named child's name everywhere in the prompt, as main did", async () => {
    household = async () => [];
    await post(baseUrl, { text: "Return the form by Monday", language: "en", today: TODAY, childName: "Return" });
    expect(prompts[0].prompt).toBe(createRedaction("Return").redact(buildFamilyPlanExtractPrompt({ today: todayLine(TODAY), lines: ["Return the form by Monday"], language: "en" })) + REDACTION_DIRECTIVE);
  });

  it("never sends a third party's email when a household name or surname is inside the address", async () => {
    household = async () => [{ name: "Noa Cohen" }, { name: "Eitan Cohen" }];
    const res = await post(namedParentUrl, { text: "Questions: rachel.cohen@school.org.il, eitan.levi@gmail.com\nParent rep: dana.example@gmail.com", language: "en", today: TODAY, childName: "Noa" });
    expect(res.status).toBe(200);
    const sent = prompts[0].prompt;
    expect(sent).toContain("Questions: [email], [email]");
    expect(sent).toContain("Parent rep: [email]");
    expect(sent).not.toMatch(/rachel|levi|school\.org|gmail/);
  });

  it("sends unspaced date ranges to the model as dates, never as [phone]", async () => {
    for (const line of ["Trip 14.06-16.06.2026", "טיול 14.06-16.06.2026", "Exams 01.06.2026-05.06.2026", "10-12.06.2026 camp"]) {
      prompts = [];
      const res = await post(baseUrl, { text: `${line}\nCall 054-123-4567`, language: "en", today: TODAY, childName: "Maya" });
      expect(res.status).toBe(200);
      expect(prompts[0].prompt).toContain(line);
      expect(prompts[0].prompt).not.toContain("054-123-4567");
    }
  });

  it("never hands the message to the route's logger", async () => {
    const spies = (["info", "warn", "error", "debug"] as const).filter((k) => typeof (logger as Record<string, unknown>)[k] === "function").map((k) => vi.spyOn(logger as unknown as Record<string, (...a: unknown[]) => void>, k));
    household = async () => { throw new Error("down"); };
    const secret = "Unique synthetic line 7f3a about Eitan";
    reply = new Error("model failed");
    await post(baseUrl, { text: secret, language: "en", today: TODAY });
    reply = { familyPlanItems: [] };
    for (const spy of spies) {
      for (const call of spy.mock.calls) expect(JSON.stringify(call, (_k, v) => (v instanceof Error ? v.message : v))).not.toContain("7f3a");
      spy.mockRestore();
    }
  });
});

describe("createHouseholdRedaction", () => {
  it("gives each child its own alias and restores each exactly", () => {
    const p = createHouseholdRedaction("Maya", ["Eitan", "Maya", "Ann", "Anna"]);
    const red = p.redact("Maya, Eitan, Ann and Anna; Mayan stays. Call 054-123-4567");
    expect(red).not.toMatch(/\bMaya\b|Eitan|\bAnn\b|Anna/);
    expect(red).toContain("Mayan stays");
    expect(red).toContain("[phone]");
    expect(p.restore(red.replace(/\[phone\]/, "054-123-4567"))).toBe("Maya, Eitan, Ann and Anna; Mayan stays. Call 054-123-4567");
  });
  it("gives one alias per child for the whole name and its first word", () => {
    const p = createHouseholdRedaction("Maya Example", ["Maya Example", "Eitan Example"]);
    const red = p.redact("Maya Example and Maya; Eitan Example and Eitan");
    expect(red).toBe("[Child] and [Child]; [Child 2] and [Child 2]");
    expect(p.restore("[Child 2] with [Child]")).toBe("Eitan with Maya Example");
  });
  it("redacts every form of a multi-word name as one child, and the surname alone as [Family]", () => {
    const p = createHouseholdRedaction(undefined, ["Maya Rose Example", "Eitan Example"]);
    expect(p.redact("Maya Example; Maya Rose; Rose Example; Maya Rose Example; the Example family; Eitan")).toBe("[Child]; [Child]; [Child]; [Child]; the [Family] family; [Child 2]");
    expect(p.restore("[Child 2] and the [Family] family")).toBe("Eitan and the Example family");
  });
  it("redacts a Hebrew surname with its attached prefixes, from the parent's name", () => {
    const p = createHouseholdRedaction("נועה", [], ["דנה כהן"]);
    expect(p.redact("משפחת כהן ולכהן; נועה")).toBe("משפחת [Family] ול[Family]; [Child]");
    expect(p.restore("ול[Family]")).toBe("ולכהן");
  });
  it("lets a child's own name win over a surname of the same spelling, and skips one-word parent names", () => {
    const p = createHouseholdRedaction("Rose", ["Ann Rose"], ["Dana"]);
    expect(p.redact("Rose and Ann")).toBe("[Child] and [Child 2]");
    expect(p.redact("Dana")).toBe("Dana");
  });
  it("redacts a sibling's or surname's month or weekday only where it clearly names a person", () => {
    const p = createHouseholdRedaction("Noa", [{ name: "Noa Levi" }, { name: "June" }, { name: "אור" }, { name: "Rose" }], ["Dana Levi"]);
    expect(p.redact("School trip on 14 June at 9:00; Friday June 14; in June; the 3rd of June")).toBe("School trip on 14 June at 9:00; Friday June 14; in June; the 3rd of June");
    expect(p.redact("June has a trip on 14 June. June will bring")).toBe("June has a trip on 14 June. [Child 2] will bring");
    expect(p.redact("June's hat; June Levi; JUNE")).toBe("[Child 2]'s hat; June [Family]; JUNE");
    expect(p.redact("Rose and a rose")).toBe("[Child 4] and a rose");
    const may = createHouseholdRedaction("Noa", ["May"]);
    expect(may.redact("MAY's and May's; forms by 2 May; children may come")).toBe("[Child 2]'s and [Child 2]'s; forms by 2 May; children may come");
    expect(may.restore("[Child 2] and [Child 2]")).toBe("May and May");
    const shani = createHouseholdRedaction("נועה", ["שני", "מאי"]);
    expect(shani.redact("ביום שני, יום שני, השני, בשבת; שני תביא ולשני יש; התיק של שני")).toBe("ביום שני, יום שני, השני, בשבת; [Child 2] תביא ולשני יש; התיק של [Child 2]");
    expect(shani.redact("מאי תביא כובע במאי, ממאי עד יוני, 5 מאי")).toBe("[Child 3] תביא כובע במאי, ממאי עד יוני, 5 מאי");
    expect(createHouseholdRedaction(undefined, ["Ann Brown"]).redact("the Brown family, a brown bag")).toBe("the [Family] family, a brown bag");
  });
  it("always redacts a child whose name is also a Hebrew everyday word, the named child as createRedaction does", () => {
    for (const name of ["יעל", "רון", "אור", "שירה", "נוי", "הדר", "גיל", "טל", "גל", "שחר", "עדן", "ענבר", "אילן", "ברק", "אלון", "רז", "לב", "שי", "חן", "שקד", "אביב", "נגה", "צור"]) {
      expect(createHouseholdRedaction(name).redact(`${name} תביא כובע מחר`)).toBe("[Child] תביא כובע מחר");
      expect(createHouseholdRedaction("נועה", [name]).redact(`נועה ו${name}`)).toBe("[Child] ו[Child 2]");
    }
    const p = createHouseholdRedaction("רון", [{ name: "רון כהן" }]);
    expect(p.redact("רון ושירה; נא להביא פנס")).toBe("[Child] ושירה; נא להביא פנס");
    expect(p.restore("[Child] ושירה")).toBe("רון ושירה");
    expect(createHouseholdRedaction("נועה", [], ["דנה טוב"]).redact("יום טוב")).toBe("יום טוב");
    expect(createHouseholdRedaction("Will").redact("Will will bring")).toBe("[Child] [Child] bring");
  });
  it("caps names in characters and words, so a huge name stays cheap", () => {
    const long = Array.from({ length: 400 }, (_, i) => `w${i}`).join(" ");
    const t0 = Date.now();
    const p = createHouseholdRedaction(long, [{ name: long, nameLatin: long }], [long]);
    const red = p.redact("w0 w1 w2 w3 w4 w5 ".repeat(1000));
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(red.startsWith("[Child] w4 w5 ")).toBe(true);
    expect(p.redact(`${long} is coming`)).toBe("[Child] is coming");
    expect(p.childName).toBe(long);
  });
  // Review regressions vs origin/main's createRedaction (the named child is never redacted less).
  it("redacts the named child in every case and position when the name is also a month or weekday, as createRedaction does", () => {
    const probes: [string, string][] = [
      ["June", "Please send June's hat in June. June 3 crayons for in June's bag. june will bring"],
      ["June", "Thanks to June, 2 cookies each"],
      ["June", "Put the form in June's bag. The parents of June and Noa. june has a fever, back on Friday"],
      ["April", "In April's class. april will bring. Thanks April, 3 pens"],
      ["May", "In May's class … by May"],
      ["Sunday", "on Sunday"],
      ["August", "This August is our star pupil"],
      ["שני", "בשני יש מבחן. השני. שני 5 שנים. בשני יש חום"],
      ["מאי", "למאי יש מבחן. ממאי קיבלנו"],
    ];
    for (const [name, text] of probes) {
      const main = createRedaction(name).redact(text);
      expect(createHouseholdRedaction(name).redact(text)).toBe(main);
      expect(createHouseholdRedaction(name, [{ name }, "Eitan"]).redact(text)).toBe(main);
      expect(main).not.toMatch(new RegExp(`${name}(?![\\p{L}])`, "iu"));
    }
  });
  it("never merges two household children, nor restores a shared form to one child's name", () => {
    const rose = createHouseholdRedaction("Maya Rose Example", ["Maya Rose Example", "Lily Rose Example"]);
    const red = rose.redact("Lily has the dentist on 14 June at 10:00. Maya has a trip. Rose Example class");
    expect(red).toBe("[Child 2] has the dentist on 14 June at 10:00. [Child] has a trip. [Name] class");
    expect(rose.restore(red)).toBe("Lily has the dentist on 14 June at 10:00. Maya Rose Example has a trip. Rose Example class");
    const mary = createHouseholdRedaction("Mary Ann", ["Mary Kate"]);
    const red2 = mary.redact("Mary Kate brings cake on Friday; Mary Ann too; Mary");
    expect(red2).toBe("[Child 2] brings cake on Friday; [Child] too; [Name]");
    expect(mary.restore(red2)).toBe("Mary Kate brings cake on Friday; Mary Ann too; Mary");
    // No client name: two household children are still never one alias.
    const none = createHouseholdRedaction(undefined, ["Mary Ann", "Mary Kate"]);
    expect(none.restore(none.redact("Mary Kate and Mary Ann"))).toBe("Mary Kate and Mary Ann");
    // A first name two entries both have does not pick one of them for the client.
    const two = createHouseholdRedaction("Mary", ["Mary Ann", "Mary Kate"]);
    expect(two.restore(two.redact("Mary Kate and Mary Ann; Mary"))).toBe("Mary Kate and Mary Ann; Mary");
  });
  it("redacts the client's whole name past the word and character caps, as createRedaction does", () => {
    for (const name of ["Maya Rose Lee Ann Example", "מריה חוסה דה לוס אנחלס גרסיה", "Ana María de los Ángeles García Fernández-Rodríguez de la Vega"]) {
      const text = `${name} is coming`;
      expect(createRedaction(name).redact(text)).toBe("[Child] is coming");
      expect(createHouseholdRedaction(name).redact(text)).toBe("[Child] is coming");
      expect(createHouseholdRedaction(`  ${name.replace(/ /g, "  ")} `, [{ name }]).redact(text)).toBe("[Child] is coming");
      expect(createHouseholdRedaction(name).restore("[Child] is coming")).toBe(text);
    }
  });
  it("keeps dd.mm.yyyy and ISO dates with a time, and still masks phones", () => {
    const p = createHouseholdRedaction("Maya");
    expect(p.redact("טיול ביום שני 14.06.2026 10:30")).toBe("טיול ביום שני 14.06.2026 10:30");
    expect(p.redact("Trip on 14.06.2026 08:30-12:00")).toBe("Trip on 14.06.2026 08:30-12:00");
    expect(p.redact("Trip 2026-06-14 08:30")).toBe("Trip 2026-06-14 08:30");
    expect(p.redact("Dates: 14.06 - 16.06.2026")).toBe("Dates: 14.06 - 16.06.2026");
    const contacts = "Call 054-123-4567, +972 54 123 4567, 972541234567 or (03) 123 4567; a@b.co";
    expect(p.redact(contacts)).toBe(createRedaction(null).redact(contacts));
    expect(p.redact(contacts)).not.toMatch(/4567|b\.co/);
    expect(p.redact("14.06.2026 0541234567")).toBe("14.06.2026 [phone]");
  });
  it("keeps unspaced date ranges and masks dotted phones beside them", () => {
    const p = createHouseholdRedaction("Maya");
    for (const t of ["Trip 14.06-16.06.2026", "טיול 14.06-16.06.2026", "Exams 01.06.2026-05.06.2026", "10-12.06.2026 camp", "14/06-16/06/2026", "Trip 14.06-16.06.2026 08:30"]) expect(p.redact(t)).toBe(t);
    for (const t of ["06.12-34.56.78", "12-34.56.78.90", "14.06-16.06.2026 0541234567", "Call 054.123-45.67"]) expect(p.redact(t)).toContain("[phone]");
    expect(p.redact("14.06-16.06.2026 0541234567")).toBe("14.06-16.06.2026 [phone]");
  });
  it("masks an email before swapping a name or surname inside it", () => {
    const p = createHouseholdRedaction("Noa", [{ name: "Noa Cohen" }, { name: "Eitan Cohen" }], ["Dana Cohen"]);
    expect(p.redact("Questions: rachel.cohen@school.org.il ... Parent rep: dana.cohen@gmail.com, eitan@cohen.co.il"))
      .toBe("Questions: [email] ... Parent rep: [email], [email]");
  });
  it("redacts a sibling's or surname's function-word form only with a capital, and never am/pm", () => {
    const p = createHouseholdRedaction("Noa", [{ name: "אור", nameLatin: "Or" }], ["Sam Day", "Lan Am"]);
    expect(p.redact("Monday or Tuesday. Or brings the hat; sports day 10 am")).toBe("Monday or Tuesday. [Child 2] brings the hat; sports day 10 am");
    expect(p.redact("Ask Day at 10 AM")).toBe("Ask [Family] at 10 AM");
    // The named child is still redacted in every case.
    expect(createHouseholdRedaction("Or", []).redact("Monday or Tuesday")).toBe("Monday [Child] Tuesday");
  });
  it("masks a dotted phone that holds a date shape as main did, with or without a name", () => {
    const probes = [
      "054.123.45.67", "Tel 01.23.45.67.89 ok", "+33 6.12.34.56.78", "call 14.06 or 12.03.45.67.89",
      "06.12.34.56.78", "0470.12.34.56", "020.12.34.567", "+33.6.12.34.56.78", "+31 (0)6 12.34.56.78",
      "Call 06.12.34.56.78 about Maya", "06.12 34 56 78",
    ];
    for (const t of probes) {
      for (const [p, main] of [[createHouseholdRedaction("Ella", [], []), createRedaction("Ella")], [createHouseholdRedaction("Maya", []), createRedaction("Maya")], [createHouseholdRedaction(null, []), createRedaction(null)]] as const) {
        const red = p.redact(t);
        expect(red).toBe(main.redact(t));
        expect(red).toContain("[phone]");
        expect(red).not.toMatch(/\d{2}\.\d{2}\.\d{2}/);
      }
    }
  });
  it("keeps weekday and month lists, ranges and plurals as dates when a sibling has that name", () => {
    const shani = createHouseholdRedaction("נועה", [{ name: "נועה" }, { name: "שני" }]);
    for (const t of ["חוג ציור בימים שני ורביעי בשעה 16:00", "אין לימודים ביום ראשון ושני", "האסיפה תתקיים שני הבא ב-18:00", "בימי שני יש ספורט"]) {
      expect(shani.redact(t)).toBe(t);
    }
    expect(shani.redact("שני תביא כובע; נועה")).toBe("[Child 2] תביא כובע; [Child]");
    const yoni = createHouseholdRedaction("נועה", [{ name: "יוני" }, { name: "סיון" }]);
    for (const t of ["עד סוף יוני יש להחזיר את הטופס", "בחודש יוני אין חוגים", "עד ראש חודש סיון"]) expect(yoni.redact(t)).toBe(t);
    expect(yoni.redact("יוני תביא כובע")).toBe("[Child 2] תביא כובע");
    const august = createHouseholdRedaction("Noa", ["August"]);
    expect(august.redact("Summer camp runs through August. August holidays start. August will bring")).toBe("Summer camp runs through August. August holidays start. [Child 2] will bring");
    const april = createHouseholdRedaction("Noa", ["April"]);
    expect(april.redact("Mondays and Wednesdays, April to June. April will bring")).toBe("Mondays and Wednesdays, April to June. [Child 2] will bring");
    // The named child is still redacted in every one of these, as createRedaction does.
    for (const [name, t] of [["שני", "בימים שני ורביעי"], ["יוני", "עד סוף יוני"], ["August", "through August. August holidays"]]) {
      expect(createHouseholdRedaction(name, [{ name }]).redact(t)).toBe(createRedaction(name).redact(t));
    }
  });
  // Review regressions: a sibling's or surname's calendar word never costs the note its date.
  it("keeps a sibling's or the parent's surname's month or weekday wherever the line could be a date", () => {
    const build = (p: ReturnType<typeof createHouseholdRedaction>, line: string) => redactChildNameOnly(p.redact(line), p.childName);
    const cases: [string, HouseholdChildName[], string[], string[]][] = [
      ["נועה", ["נועה", "שני"], [], ["אסיפת הורים: שני בשעה 18:00", "שני בערב - מסיבת חנוכה"]],
      ["נועה", ["נועה", "אדר"], [], ["מסיבת פורים בט״ו אדר", "אדר - מסיבה"]],
      ["Maya", ["Maya", "June"], [], ["Sports day — June.", "School closes: June, last week", "June is a busy month: sports day on the 14th."]],
      ["Maya", [], ["Dana March"], ["March trip forms back Friday"]],
      ["Maya", [], ["Dana May"], ["Swimming May/June", "The May trip is on the 3rd"]],
    ];
    for (const [child, household, family, lines] of cases) {
      const p = createHouseholdRedaction(child, household, family);
      for (const line of lines) expect(build(p, line)).toBe(line);
    }
    // A clear person cue still redacts the sibling and the surname.
    expect(createHouseholdRedaction("Maya", ["June"]).redact("June's hat; June will bring; Mrs June")).toBe("[Child 2]'s hat; [Child 2] will bring; Mrs [Child 2]");
    expect(createHouseholdRedaction("Maya", [], ["Dana March"]).redact("the March family hosts")).toBe("the [Family] family hosts");
    expect(createHouseholdRedaction("נועה", ["אדר"]).redact("משפחת אדר; אדר תביא כובע")).toBe("משפחת [Child 2]; [Child 2] תביא כובע");
  });
  it("never reads an ordinary Hebrew word as a prefix plus a short or everyday-word sibling name", () => {
    const lines = ["מבחן במתמטיקה ביום שלישי", "החוג בטל השבוע", "יום בלי תיק ביום רביעי, הציוד שלי", "להביא בקבוק מים", "יום כדור", "טיול לשרון"];
    for (const name of ["חן", "טל", "לי", "ים", "דור", "רון", "אור", "גל"]) {
      const p = createHouseholdRedaction("נועה", [name]);
      for (const line of lines) expect(p.redact(line)).toBe(line);
      // Standing alone, or with ו ("and"), it is still the sibling.
      expect(p.redact(`${name} ונועה ו${name}`)).toBe("[Child 2] ו[Child] ו[Child 2]");
    }
    // A longer sibling name keeps its prefixes; the named child keeps every prefix, as createRedaction does.
    expect(createHouseholdRedaction("נועה", ["איתן"]).redact("ולאיתן יש חוג")).toBe("ול[Child 2] יש חוג");
    expect(createHouseholdRedaction("טל").redact("לטל יש חוג")).toBe(createRedaction("טל").redact("לטל יש חוג"));
  });
  it("keeps a date beside a dotted chat stamp, and several date-time pairs in a row, while still masking phones", () => {
    const p = createHouseholdRedaction("Maya");
    for (const t of ["Forms due back by 12.03.2026 18.43", "14.06.2026 10:30 15.06.2026 11:30 16.06.2026 12:30", "טופס עד 12.03.2026 19.02"]) expect(p.redact(t)).toBe(t);
    expect(p.redact("12.03.2026 18.43 0541234567")).toContain("[phone]");
    expect(p.redact("Call 06.12.34.56.78")).toBe(createRedaction("Maya").redact("Call 06.12.34.56.78"));
  });
  it("is the single-child redaction when there is one name", () => {
    expect(createHouseholdRedaction("Maya").redact("Maya's day")).toBe("[Child]'s day");
    expect(createHouseholdRedaction(undefined, []).redact("no names")).toBe("no names");
  });
});
