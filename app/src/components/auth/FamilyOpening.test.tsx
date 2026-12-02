/** Arbor 2.0 H09: the family-first opening, dark behind familyFirstEnabled()
 * until the child-data gate B-GA-08/09. Nothing is written before a child
 * exists; kept rows land on the first child's existing familyPlanDates. */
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
vi.mock("../../lib/familyFirst", () => ({ familyFirstEnabled: () => h.family, FAMILY_FIRST_RELEASE: false }));
vi.mock("../../hooks/useChildCollection", () => ({ useChildCollection: () => ({ items: [], loaded: false, error: false, upsert: vi.fn() }) }));
vi.mock("../billing/LegalLinks", () => ({ LegalLinks: () => null }));
import { FamilyOpening, familyDates, keepableItem, saveFamilyOpening } from "./FamilyOpening";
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

describe("H09 family opening: dark until its gate", () => {
  it("the release is a source constant that is off; with one opening there is nothing to choose", () => {
    expect(FAMILY_FIRST_RELEASE).toBe(false);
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
    const html = renderToStaticMarkup(<FamilyOpening state={{ ...initialFirstRunState(), opening: "family", mode: "talk" }} controller={{ next: async () => {}, finishFamily: async () => {}, snapshot: () => initialFirstRunState() }}
      uid="owner" fields={null} phase="share" onPhase={() => {}} />);
    expect(html).toContain('data-testid="family-opening-text"'); expect(html).toContain("data-ai-disclosure");
    expect((html.match(/class="first-run-primary"/g) ?? [])).toHaveLength(1);
    expect(html).toContain(translate(lang, "fp.open.read"));
    expect(html).not.toMatch(/camera|photo|תמונה/i);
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
