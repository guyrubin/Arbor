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
import { PROMPT_VERSIONS } from "../ai/prompts.js";
import { createHouseholdRedaction } from "../server/redaction.js";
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
  it("keeps a month or weekday that is also a name only where it stands as a date", () => {
    const p = createHouseholdRedaction("Noa", [{ name: "Noa Levi" }, { name: "June" }, { name: "אור" }, { name: "Rose" }], ["Dana Levi"]);
    expect(p.redact("School trip on 14 June at 9:00; Friday June 14; in June; the 3rd of June")).toBe("School trip on 14 June at 9:00; Friday June 14; in June; the 3rd of June");
    expect(p.redact("June has a trip on 14 June. June will bring")).toBe("[Child 2] has a trip on 14 June. [Child 2] will bring");
    expect(p.redact("June's hat; June Levi; JUNE")).toBe("[Child 2]'s hat; [Child 2] [Family]; [Child 2]");
    expect(p.redact("Rose and a rose")).toBe("[Child 4] and a rose");
    const may = createHouseholdRedaction("May");
    expect(may.redact("MAY and May; forms by 2 May; children may come")).toBe("[Child] and [Child]; forms by 2 May; children may come");
    expect(may.restore("[Child] and [Child]")).toBe("May and May");
    const shani = createHouseholdRedaction("שני", ["מאי"]);
    expect(shani.redact("ביום שני, יום שני, השני, בשבת; שני תביא ולשני יש")).toBe("ביום שני, יום שני, השני, בשבת; [Child] תביא ול[Child] יש");
    expect(shani.redact("מאי תביא כובע במאי, ממאי עד יוני, 5 מאי")).toBe("[Child 2] תביא כובע במאי, ממאי עד יוני, 5 מאי");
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
    expect(p.childName).toBe("w0 w1 w2 w3");
  });
  it("is the single-child redaction when there is one name", () => {
    expect(createHouseholdRedaction("Maya").redact("Maya's day")).toBe("[Child]'s day");
    expect(createHouseholdRedaction(undefined, []).redact("no names")).toBe("no names");
  });
});
