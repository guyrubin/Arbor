/** Arbor 2.0 H09: the family-first opening, ON since Release 2 (the gates
 * B-GA-08/09, G-EVAL, G-HE, G-PRIV were lifted 2 Dec 2026). Nothing is written
 * before a child exists; kept rows land on the first child's existing
 * familyPlanDates; a reload keeps the held rows; rows change in place. */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChildProfile } from "../../types";
import type { FamilyPlanExtractItem } from "../../lib/familyPlan/draft";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", family: false }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ uiLang: h.lang, t: (key: string, vars?: Record<string, string | number>) => translate(h.lang, key, vars) }) };
});
vi.mock("../../lib/familyFirst", async () => ({ ...(await vi.importActual<object>("../../lib/familyFirst")), familyFirstEnabled: () => h.family }));
vi.mock("../../hooks/useChildCollection", () => ({ useChildCollection: () => ({ items: [], loaded: false, error: false, upsert: vi.fn() }) }));
vi.mock("../billing/LegalLinks", () => ({ LegalLinks: () => null }));
import { FamilyOpening, childAgeShort, editHeldItem, extraChildValid, familyDates, foundRowChip, foundRowKind, keepableItem, saveFamilyOpening, sourceRuns } from "./FamilyOpening";
import { OnboardingOpening } from "./OnboardingFlow";
import { FAMILY_FIRST_RELEASE } from "../../lib/familyFirst";
import { FirstRunController, initialFirstRunState } from "../../lib/onboardingFirstRun";
import { CHILD_SUBCOLLECTIONS } from "../../lib/childData";
import { translate } from "../../lib/i18n";

const NOW = new Date("2026-10-09T12:00:00Z");
const item = (over: Partial<FamilyPlanExtractItem>): FamilyPlanExtractItem => ({ id: "i", line: 1, sourceLine: "Thu 15 Oct group visit at 10:00", quote: "group visit", kind: "event", title: "Group visit", date: "2026-10-15", time: "10:00", ...over });
const ITEMS = [item({ id: "a" }), item({ id: "b", kind: "deadline", title: "Garden entry", date: "2026-10-14", time: "", line: 2, sourceLine: "₪20 by Wed 14", quote: "₪20" }),
  item({ id: "c", kind: "note", title: "Hat and water", date: "", time: "" }), item({ id: "d", title: "Undated", date: "" })];
beforeEach(() => { h.lang = "en"; h.family = false; vi.stubGlobal("fetch", vi.fn(() => { throw new Error("No network"); })); });
afterEach(() => { vi.unstubAllGlobals(); });

const CONTROLLER = { next: async () => {}, finishFamily: async () => {}, snapshot: () => initialFirstRunState(), holdFamily: () => {} };

describe("H09 family opening: released (Release 2)", () => {
  // H09 (Release 2): the guard flips from "dark" to "on" deliberately; closed, there is nothing to choose.
  it("the release is a source constant that is ON; closed, with one opening there is nothing to choose", () => {
    expect(FAMILY_FIRST_RELEASE).toBe(true);
    expect(renderToStaticMarkup(<OnboardingOpening opening="child" onOpening={() => {}} />)).toBe("");
  });
  it.each(["en", "he"] as const)("once released: two 44px pills with aria-pressed (%s)", lang => {
    h.lang = lang; h.family = true;
    const html = renderToStaticMarkup(<OnboardingOpening opening="family" onOpening={() => {}} />);
    expect((html.match(/aria-pressed="true"/g) ?? [])).toHaveLength(1);
    expect((html.match(/data-opening=/g) ?? [])).toHaveLength(2);
    expect(html).toContain(translate(lang, "ob.open.family")); expect(html).toContain(translate(lang, "ob.open.child"));
  });
  it.each(["en", "he"] as const)("share: the message, what Arbor looks for, the AI line and one Read it (%s)", lang => {
    h.lang = lang;
    const html = renderToStaticMarkup(<FamilyOpening state={{ ...initialFirstRunState(), opening: "family", mode: "talk" }} controller={CONTROLLER}
      uid="owner" fields={null} phase="share" onPhase={() => {}} />);
    expect(html).toContain('data-testid="family-opening-text"'); expect(html).toContain("data-ai-disclosure");
    expect((html.match(/class="first-run-primary"/g) ?? [])).toHaveLength(1);
    expect(html).toContain(translate(lang, "fp.open.read"));
    // H05 S8 (ADR 0008): one "Photo or screenshot" picker beside the box, read on this device; no camera capture.
    expect((html.match(/data-testid="note-photo-input"/g) ?? [])).toHaveLength(1);
    expect(html).toMatch(/<input[^>]*type="file"[^>]*accept="image\/\*"/);
    expect(html).not.toMatch(/capture=/);
    expect(html).toContain(translate(lang, "fp.photo.choose"));
    expect(html.replace(/&#x27;/g, "'")).toContain(translate(lang, "fp.photo.hint"));
    expect(html).not.toMatch(/camera/i);
  });
});

describe("H09: nothing is kept before a child exists; kept rows land on the first child", () => {
  it("only dated, titled items become plan dates, each with its quoted line, origin message", () => {
    expect(ITEMS.filter(keepableItem).map(row => row.id)).toEqual(["a", "b"]);
    const rows = familyDates(ITEMS, "owner", NOW, i => `fp-${i}`);
    expect(rows.map(row => [row.id, row.kind, row.title, row.date, row.sourceLine, row.origin])).toEqual([
      ["fp-0", "event", "Group visit", "2026-10-15", "Thu 15 Oct group visit at 10:00", "message"],
      ["fp-1", "deadline", "Garden entry", "2026-10-14", "₪20 by Wed 14", "message"],
    ]);
    expect(CHILD_SUBCOLLECTIONS).toContain("familyPlanDates");
  });
  it("saves the dates, invites the co-parent, then completes; an invite failure keeps the plan and stays to say so", async () => {
    for (const [share, outcome, finished] of [[async () => ({}), "saved", 1], [async () => { throw new Error("403"); }, "invite-failed", 0]] as const) {
      const upsert = vi.fn(async () => {}), finish = vi.fn(async () => {}), createShare = vi.fn(share);
      expect(await saveFamilyOpening({ items: ITEMS, uid: "owner", childId: "c1", childName: "Dylan", invite: " yoav@example.test ", now: NOW, readAt: NOW.getTime(), upsert, createShare, finish })).toBe(outcome);
      expect(upsert).toHaveBeenCalledTimes(2);
      expect(createShare).toHaveBeenCalledWith({ childId: "c1", childName: "Dylan", recipientEmail: "yoav@example.test", role: "co_parent" });
      // Critic round 1: a failed invite is shown on this step, not lost behind navigation.
      expect(finish).toHaveBeenCalledTimes(finished);
    }
  });
  it("a retry after a partial write rewrites the same rows (ids come from the read, not the attempt)", async () => {
    const written = new Map<string, unknown>();
    let calls = 0;
    const upsert = vi.fn(async (row: { id: string }) => { if (++calls === 2) throw new Error("offline"); written.set(row.id, row); });
    const base = { items: ITEMS, uid: "owner", childId: "c1", childName: "Dylan", invite: "", readAt: NOW.getTime(), createShare: vi.fn(), finish: vi.fn(async () => {}) };
    await expect(saveFamilyOpening({ ...base, now: NOW, upsert })).rejects.toThrow();
    await saveFamilyOpening({ ...base, now: new Date(NOW.getTime() + 60_000), upsert });
    expect([...written.keys()]).toHaveLength(2);
  });
  // Critic round 2: a save that fails after some rows were written must not say "nothing was kept".
  it("a failed save says some items may already be saved (EN + HE); the read failure keeps its own line", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("./FamilyOpening.tsx", import.meta.url), "utf8");
    const saveSection = src.slice(src.indexOf('data-phase={phase}'));
    expect(saveSection).toContain('t("fp.open.saveError")'); expect(saveSection).not.toContain('t("fp.open.error")');
    expect(translate("en", "fp.open.saveError")).toMatch(/may already be saved/);
    expect(translate("he", "fp.open.saveError")).toMatch(/כבר נשמרו/);
    expect(translate("he", "fp.open.saveError")).not.toBe(translate("en", "fp.open.saveError"));
  });
  it("a date that is not written completes nothing", async () => {
    const finish = vi.fn(async () => {}), createShare = vi.fn(async () => ({}));
    await expect(saveFamilyOpening({ items: ITEMS, uid: "owner", childId: "c1", childName: "Dylan", invite: "", now: NOW, readAt: NOW.getTime(),
      upsert: async () => { throw new Error("offline"); }, createShare, finish })).rejects.toThrow();
    expect(finish).not.toHaveBeenCalled(); expect(createShare).not.toHaveBeenCalled();
  });
  it("the family opening completes its child with no card and no action", async () => {
    const profiles: ChildProfile[] = [];
    const accept = vi.fn(async () => {}), onComplete = vi.fn();
    const c = new FirstRunController(null, { accept, onComplete, lang: () => "en", now: () => NOW,
      addChild: async input => { const child = { ...input, id: "c1" } as ChildProfile; profiles.push(child); return child; },
      updateChild: async (id, patch) => { Object.assign(profiles.find(p => p.id === id)!, patch); return true; } });
    await c.finishFamily(); expect(onComplete).not.toHaveBeenCalled();
    c.setOpening("family"); c.setMode("talk"); c.edit({ name: "Dylan", birthMonth: "2023-06", languages: ["English"], consent: true });
    await c.next(); expect(profiles[0]).toMatchObject({ name: "Dylan", onboardingComplete: false });
    c.setOpening("child"); expect(c.snapshot().opening).toBe("family");
    await c.finishFamily();
    expect(profiles[0]).toMatchObject({ onboardingComplete: true }); expect(profiles[0].onboardingDraft).toBeUndefined();
    expect(accept).not.toHaveBeenCalled(); expect(onComplete).toHaveBeenCalledOnce();
  });
});

describe("H09 (Release 2): the recorded deviations are fixed", () => {
  it("a reload after the child is created keeps the held family items and resumes on the family path", async () => {
    const profiles: ChildProfile[] = [];
    const services = { accept: vi.fn(async () => {}), lang: () => "en" as const, now: () => NOW,
      addChild: async (input: Omit<ChildProfile, "id">) => { const child = JSON.parse(JSON.stringify({ ...input, id: "c1" })) as ChildProfile; profiles.push(child); return child; },
      updateChild: async (id: string, patch: Partial<ChildProfile>) => { Object.assign(profiles.find(p => p.id === id)!, JSON.parse(JSON.stringify(patch))); return true; } };
    const c = new FirstRunController(null, services);
    c.setOpening("family"); c.setMode("talk");
    const held = { items: ITEMS.filter(keepableItem), readAt: NOW.getTime() };
    c.holdFamily(held);
    c.edit({ name: "Dylan", birthMonth: "2023-06", languages: ["English"], consent: true });
    await c.next();
    // The child doc carries the held rows (written with the child, not after it).
    expect(profiles[0].onboardingDraft).toMatchObject({ opening: "family", family: held });
    // The reload: a new controller from the stored child.
    const resumed = initialFirstRunState(profiles[0]);
    expect(resumed.opening).toBe("family");
    expect(resumed.childId).toBe("c1");
    expect(resumed.worry.family?.items.map(i => i.id)).toEqual(["a", "b"]);
    const html = renderToStaticMarkup(<FamilyOpening state={resumed} controller={CONTROLLER} uid="owner" fields={null} phase="names" onPhase={() => {}} />);
    expect(html).toContain("Kept · 2 for the plan");
    // Undo all drops the hold.
    const again = new FirstRunController(profiles[0], services);
    again.holdFamily(null);
    expect(again.snapshot().worry.family).toBeUndefined();
    expect(again.snapshot().worry.opening).toBe("family");
  });
  it("switching back to the child opening drops the held rows (they never reach the child's draft)", () => {
    const c = new FirstRunController(null, { accept: vi.fn(async () => {}), lang: () => "en", now: () => NOW, addChild: vi.fn(), updateChild: vi.fn() });
    c.setOpening("family"); c.holdFamily({ items: ITEMS.filter(keepableItem), readAt: 1 });
    expect(c.snapshot().worry.family).toBeTruthy();
    c.setOpening("child");
    expect(c.snapshot().worry.family).toBeUndefined();
    expect(c.snapshot().worry.opening).toBeUndefined();
  });
  it("a child-path draft never resumes on the family path", () => {
    expect(initialFirstRunState({ id: "c2", name: "Noa", birthMonth: "2023-01", onboardingDraft: { step: 2, choice: "nothing", words: "", quote: "", hardMomentId: "" } } as ChildProfile).opening).toBe("child");
  });
  it("rows change in place: one row's title, day and time, or removed; the others untouched", () => {
    const rows = ITEMS.filter(keepableItem);
    const changed = editHeldItem(rows, "a", { title: "Science garden visit", date: "2026-10-16", time: "11:30" });
    expect(changed.map(r => [r.id, r.title, r.date, r.time])).toEqual([["a", "Science garden visit", "2026-10-16", "11:30"], ["b", "Garden entry", "2026-10-14", ""]]);
    expect(changed[0].sourceLine).toBe(rows[0].sourceLine);
    expect(editHeldItem(rows, "a", null).map(r => r.id)).toEqual(["b"]);
    expect(keepableItem({ ...rows[0], date: "2026-02-31" })).toBe(false);
  });
  it.each(["en", "he"] as const)("review: rows are buttons that open their own editor; Change something first opens the first row, never the paste step (%s)", lang => {
    h.lang = lang;
    const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "FamilyOpening.tsx"), "utf8") as string;
    const review = src.slice(src.indexOf('data-phase="review"'), src.indexOf("data-phase={phase}"));
    expect(review).toContain("setEditing(items[0].id)");
    expect(review).not.toMatch(/onClick=\{\(\) => onPhase\("share"\)\}>\{t\("fp.open.change"\)/);
    expect(translate(lang, "fp.open.tap")).not.toBe("fp.open.tap");
    expect(translate(lang, "fp.open.edit.remove")).not.toBe("fp.open.edit.remove");
  });
});

describe("design gaps JOURNEY-06/09/10: the family opening as AB-Onboard-Family draws it", () => {
  it("JOURNEY-06: completion lands on Family › Next two weeks", () => {
    const flow = require("node:fs").readFileSync(require("node:path").join(__dirname, "OnboardingFlow.tsx"), "utf8") as string;
    expect(flow).toContain('done.opening === "family" ? "#/family-plan?view=weeks&arrival=family"');
  });
  it("JOURNEY-09: each row's kind gives its sub line and chip (Who? / With it / the parent's initial); a plain date has none", () => {
    expect(foundRowKind(item({ kind: "join" }))).toBe("join");
    expect(foundRowKind(item({ kind: "event", title: "Bring a hat and water", quote: "bring a hat" }))).toBe("bring");
    expect(foundRowKind(item({ kind: "event" }))).toBe("date");
    expect(foundRowKind(ITEMS[1])).toBe("pay");
    expect(["join", "bring", "date", "pay", "form", "due"].map(k => foundRowChip(k as never))).toEqual(["who", "with", null, "you", "you", "you"]);
  });
  it("JOURNEY-09: the source card marks each used phrase once, in order, never overlapping", () => {
    const text = "On Thursday the groups visit the garden. Bring a hat. Send 20 by Wednesday.";
    expect(sourceRuns(text, ["Send 20 by Wednesday", "groups visit the garden", "Bring a hat", "visit", "missing"])).toEqual([
      { text: "On Thursday the ", mark: false }, { text: "groups visit the garden", mark: true }, { text: ". ", mark: false },
      { text: "Bring a hat", mark: true }, { text: ". ", mark: false }, { text: "Send 20 by Wednesday", mark: true }, { text: ".", mark: false }]);
  });
  it.each(["en", "he"] as const)("JOURNEY-09 review: date column, sub line, chip, one 'Where each came from' card; no stray line number (%s)", lang => {
    h.lang = lang;
    const state = { ...initialFirstRunState(), opening: "family" as const, mode: "talk" as const, worry: { ...initialFirstRunState().worry, family: { items: [item({ id: "a", kind: "join" }), ITEMS[1]], readAt: NOW.getTime() } } };
    const html = renderToStaticMarkup(<FamilyOpening state={state} controller={CONTROLLER} uid="owner" fields={null} initial="M" phase="review" onPhase={() => {}} />);
    expect((html.match(/class="first-run-found-day"/g) ?? [])).toHaveLength(2);
    expect(html).toContain(translate(lang, "fp.open.chip.who"));
    expect(html).toContain('data-chip="you"'); expect(html).toContain(">M</span>");
    expect(html).toContain(translate(lang, "fp.open.sub.pay"));
    expect((html.match(/data-testid="family-opening-from"/g) ?? [])).toHaveLength(1);
    expect(html).toContain("<mark>group visit</mark>");
    expect(html).not.toContain('class="nx-n"');
  });
  it.each(["en", "he"] as const)("JOURNEY-10 names: a CHILDREN card with + Add, the pickup adult with Invite, the consent line, the receipt under the cards (%s)", lang => {
    h.lang = lang;
    const state = { ...initialFirstRunState(), opening: "family" as const, mode: "talk" as const, name: "Dylan", birthMonth: "2023-03", languages: ["English"], consent: true,
      worry: { ...initialFirstRunState().worry, family: { items: [ITEMS[0]], readAt: NOW.getTime() } } };
    const html = renderToStaticMarkup(<FamilyOpening state={state} controller={CONTROLLER} uid="owner" fields={<i data-testid="first-fields" />} consent={<i data-testid="consent-line" />} phase="names" onPhase={() => {}} />);
    const at = (id: string) => html.indexOf(`data-testid="${id}"`);
    expect(at("family-opening-children")).toBeGreaterThan(-1);
    expect(at("family-opening-add-child")).toBeGreaterThan(at("family-opening-children"));
    expect(html).toMatch(/Dylan[\u2066-\u2069]* · /);
    expect(at("family-opening-invite")).toBeGreaterThan(at("family-opening-pickups"));
    expect(html).not.toContain('type="email"');
    expect(at("family-opening-kept")).toBeGreaterThan(at("family-opening-pickups"));
    expect(at("consent-line")).toBeGreaterThan(-1);
  });
  it("JOURNEY-10: a further child is a name and a birth month under 13; ages read as whole years from two", () => {
    expect(extraChildValid({ id: "x", name: "Leni", birthMonth: "2025-01" }, NOW)).toBe(true);
    expect(extraChildValid({ id: "x", name: "", birthMonth: "2025-01" }, NOW)).toBe(false);
    expect(extraChildValid({ id: "x", name: "Leni", birthMonth: "2025-" }, NOW)).toBe(false);
    expect(childAgeShort("2023-03", "en", NOW)).toBe("3 years");
    expect(childAgeShort("2024-12", "en", NOW)).toBe("22 months");
  });
});
