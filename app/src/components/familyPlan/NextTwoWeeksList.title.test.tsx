/**
 * w2 — the phone "Next two weeks" title with one adult chosen.
 *
 * The chips filter the list to one adult; the title then says whose list it
 * is: "Only {name}'s" for another adult and "Only yours" / "רק שלך" (singular: it sets the reader apart from the co-parent) for the
 * reader, never the fortnight coverage line. The filter lives in the list's
 * own state, so this renders the REAL NextTwoWeeksList with that state seeded
 * (useState index 0 = the chosen adult). Synthetic adults only.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { createDate, takeIt, askAdult, type FamilyPlanAdult } from "../../lib/familyPlan/model";
import { adultCounts, caughtCounts, clashes, datesInWindow, fortnight, lanes, openRequests, planCounts, planWindow, prepByDay, reminders } from "../../lib/familyPlan/week";
import type { FamilyPlanApi } from "../../hooks/useFamilyPlan";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", who: null as string | null, cursor: 0 }));

vi.mock("react", async () => {
  const actual = await vi.importActual<typeof import("react")>("react");
  return {
    ...actual,
    // The list is the render root, so its first useState is the chosen adult.
    useState: (initial: unknown) => {
      const index = h.cursor++;
      const value = index === 0 ? h.who : typeof initial === "function" ? (initial as () => unknown)() : initial;
      return [value, () => {}];
    },
  };
});
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => translate(h.lang, k, v), uiLang: h.lang }) };
});
vi.mock("../../hooks/useChildCollection", () => ({ useChildCollection: () => ({ items: [], loaded: true, confirmed: true, error: false, upsert: async () => {}, remove: async () => {} }) }));

import { NextTwoWeeksList } from "./NextTwoWeeksList";
import { familyPlanCopy } from "./familyPlanCopy";

const NOW = new Date();
NOW.setHours(8, 0, 0, 0);
const ISO = NOW.toISOString();
const me: FamilyPlanAdult = { uid: "owner-1", role: "owner", email: "parent.one@example.test" };
const co: FamilyPlanAdult = { uid: "co-1", role: "co_parent", email: "parent.two@example.test", grantId: "g1" };
const day = (n: number) => { const d = new Date(NOW); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

function plan(): FamilyPlanApi {
  const all = [
    takeIt(createDate({ id: "pick", kind: "event", title: "Early pickup", date: day(2), time: "13:00", origin: "manual" }, me.uid, ISO), co, ISO),
    takeIt(createDate({ id: "pay", kind: "deadline", title: "Garden entry", date: day(3), origin: "manual" }, me.uid, ISO), me, ISO),
    askAdult(createDate({ id: "visit", kind: "join", title: "Group visit", date: day(4), time: "10:00", origin: "manual" }, me.uid, ISO), me.uid, co, "Can you take it?", ISO),
  ];
  const w = planWindow(NOW);
  const dates = datesInWindow(all, w);
  const f = fortnight(all, w.today);
  const inside = [...f.needs, ...f.covered].map((r) => r.item);
  return {
    loaded: true, all, window: w, dates, counts: planCounts(dates), reminders: reminders(dates, NOW), openRequests: openRequests(dates), now: NOW,
    roster: { state: "ready", adults: [me, co], invited: [] }, me, lanes: lanes(dates, [me, co]),
    fortnight: f, fortnightLanes: lanes(inside.filter((d) => d.status === "open"), [me, co]), clash: clashes(inside), prepDays: prepByDay(inside, w.today),
    caught: caughtCounts(all, 0), carry: adultCounts(inside, [me, co]),
    receipt: null, dismissReceipt: () => {}, busy: false, error: false, clearError: () => {},
    addDates: async () => ({ added: 0, duplicates: 0 }), take: async () => true, ask: async () => true, change: async () => true, edit: async () => true,
    done: async () => true, cancel: async () => true, prep: async () => true, tickPrep: async () => {}, withdraw: async () => true,
    hold: async () => true, applyHeld: async () => true, keepBoth: async () => true,
    usual: {}, usualRecord: null, setUsual: async () => true,
  } as unknown as FamilyPlanApi;
}

const stamp = { module: (id: string) => ({ "data-module": id }), primary: (move: string) => ({ "data-primary-move": `family-plan-${move}` }) };

function titleOf(lang: "en" | "he", who: string | null): string {
  h.lang = lang; h.who = who; h.cursor = 0;
  const p = plan();
  const html = renderToStaticMarkup(
    <NextTwoWeeksList plan={p} lang={lang} c={familyPlanCopy[lang]} childName="Alex Example" childId="c1"
      onOpen={() => {}} onAsk={() => {}} onAddMessage={() => {}} onVisit={() => {}}
      identity={{ meUid: me.uid, roster: [me, co], selfName: null, selfEmail: me.email ?? null }} stamp={stamp} />,
  );
  const m = html.match(/<h1[^>]*id="nw-title"[^>]*>([\s\S]*?)<\/h1>/);
  expect(m, "the title renders").not.toBeNull();
  return m![1].replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'");
}

describe("w2 · the phone list title names whose list it is when one adult is chosen", () => {
  it("EN: another adult → \"Only {name}'s\"; the reader → \"Only yours\"", () => {
    const c = familyPlanCopy.en;
    const other = titleOf("en", co.uid);
    expect(other).toBe(c.onlyWhose("Parent.two"));
    expect(other).toMatch(/^Only .+'s$/);
    expect(titleOf("en", me.uid)).toBe("Only yours");
  });

  it("HE: another adult → רק של {name}; the reader → רק שלך (singular, sets the reader apart from the co-parent)", () => {
    const c = familyPlanCopy.he;
    expect(titleOf("he", co.uid)).toBe(c.onlyWhose("Parent.two"));
    expect(titleOf("he", me.uid)).toBe("רק שלך");
  });

  it("with nobody chosen the title is the fortnight line, not a filter title", () => {
    for (const lang of ["en", "he"] as const) {
      const t = titleOf(lang, null);
      expect(t).not.toBe(familyPlanCopy[lang].onlyYours);
      expect(t).not.toContain(familyPlanCopy[lang].onlyWhose("Parent.two"));
    }
  });
});

describe("w2 · the desk inbox who-line wraps in its column", () => {
  it("the item status column overrides the shared nowrap chip, so a long Hebrew who-line stacks instead of running into the date", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const css = readFileSync(join(__dirname, "familyPlan.css"), "utf8");
    const rule = css.match(/\.ds \.fi-item \.st \{[^}]*\}/g)?.join(" ") ?? "";
    expect(rule).toMatch(/white-space:\s*normal/);
    expect(rule).toMatch(/min-width:\s*0/);
    expect(css).toMatch(/\.ds \.fi-item \.fi-who \{[^}]*overflow-wrap:\s*anywhere/);
    // NEGATIVE CONTROL: the shared .st chip this overrides is nowrap.
    const ds = readFileSync(join(__dirname, "../../design/ds.css"), "utf8");
    expect(ds).toMatch(/\.ds \.st \{[^}]*white-space:\s*nowrap/);
  });
});
