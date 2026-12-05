/**
 * Arbor 2.0 R1 — the Family plan's new views, rendered (node, static markup)
 * with synthetic data in EN and HE, desk and phone:
 *   H06 Family week (desk, ?view=weeks) · H08 Next two weeks (phone, ?view=weeks) · H05 the inbox (?view=inbox).
 * Pins: one h1; at most four top-level modules (moduleBudget 4); one primary
 * move; states drawn by shape and word (an asked date is never "covered");
 * a clash names the other date; no percent, no "n of m <verb>", no progress
 * bar; Hebrew is Hebrew. FAMILY-06: the default `#/family-plan` is the inbox
 * (two views); AB-Family-Week's rail carries Arbor suggests and the one primary.
 */
import { phoneAlertsCopy } from "../phone/phoneAlertsCopy";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { askAdult, createDate, takeIt, type FamilyPlanAdult, type FamilyPlanDate } from "../../lib/familyPlan/model";
import {
  adultCounts, caughtCounts, clashes, datesInWindow, fortnight, lanes, openRequests, planCounts, planWindow, prepByDay, reminders,
} from "../../lib/familyPlan/week";
import { VERDICT_TEXT_PATTERNS } from "../../../scripts/capture/verdict-tokens.mjs";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", composition: "desk" as "desk" | "phone", rows: [] as unknown[], view: "weeks" as string | null, appts: [] as unknown[], usual: {} as Record<string, string> }));
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "c1", name: "Alex Example" }, setActiveTab: () => {} }) }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => translate(h.lang, k, v), uiLang: h.lang }) };
});
vi.mock("../../design/useComposition", () => ({ useComposition: () => h.composition }));
vi.mock("./FpDialog", () => ({ FpDialog: ({ open, children }: { open: boolean; children: React.ReactNode }) => (open ? <div data-fp-dialog="">{children}</div> : null) }));
vi.mock("../../hooks/useHashQuery", () => ({ useHashQuery: () => new URLSearchParams(h.view ? `view=${h.view}` : ""), goToRoute: () => {} }));
vi.mock("../../hooks/useChildCollection", () => ({ useChildCollection: () => ({ items: h.appts, loaded: true, confirmed: true, error: false, upsert: async () => {}, remove: async () => {} }) }));

const NOW = new Date();
NOW.setHours(8, 0, 0, 0);
const ISO = NOW.toISOString();
const me: FamilyPlanAdult = { uid: "owner-1", role: "owner", email: "parent.one@example.test" };
const co: FamilyPlanAdult = { uid: "co-1", role: "co_parent", email: "parent.two@example.test", grantId: "g1" };
const day = (n: number) => { const d = new Date(NOW); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

vi.mock("../../hooks/useFamilyPlan", () => ({
  useFamilyPlan: () => {
    const all = h.rows as FamilyPlanDate[];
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
      usual: h.usual, usualRecord: null, setUsual: async () => true,
    };
  },
}));

import FamilyPlanView from "./FamilyPlanView";
import { familyPlanCopy } from "./familyPlanCopy";

const seed = () => {
  const pay = takeIt(createDate({ id: "pay", kind: "deadline", title: "Garden entry", date: day(2), origin: "message", messageId: "m1", sourceLine: "Please send ₪20 for the garden entry by Wednesday.", sourceLineNo: 3 }, me.uid, ISO), me, ISO);
  const visit = askAdult(createDate({ id: "visit", kind: "join", title: "Group visit", date: day(3), time: "10:00", origin: "message", messageId: "m1", sourceLine: "One parent joins each group.", sourceLineNo: 1, prep: ["A hat and water"] }, me.uid, ISO), me.uid, co, "Can you take it?", ISO);
  const pick = takeIt(createDate({ id: "pick", kind: "event", title: "Early pickup", date: day(5), time: "13:00", origin: "manual" }, me.uid, ISO), co, ISO);
  const call = takeIt(createDate({ id: "call", kind: "event", title: "Call with the dentist", date: day(5), time: "13:30", origin: "manual" }, me.uid, ISO), co, ISO);
  const nobody = createDate({ id: "pj", kind: "event", title: "PJ day", date: day(6), origin: "manual" }, me.uid, ISO);
  return [pay, visit, pick, call, nobody];
};
const render = () => renderToStaticMarkup(<FamilyPlanView />);
const count = (html: string, needle: string) => html.split(needle).length - 1;
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, "\"").replace(/&amp;/g, "&").replace(/\s+/g, " ");
/** Top-level modules: a data-module not inside another data-module. */
const topModules = (html: string) => {
  let depth = 0; let n = 0;
  for (const m of html.matchAll(/<(\/?)(\w+)([^>]*)>/g)) {
    const [, close, tag, attrs] = m;
    if (/^(br|input|img|hr|meta|link)$/i.test(tag) || attrs.endsWith("/")) continue;
    if (!close) { const mod = /data-module=/.test(attrs); if (mod && depth === 0) n += 1; depthStack.push(mod); if (mod) depth += 1; }
    else { const mod = depthStack.pop(); if (mod) depth -= 1; }
  }
  return n;
};
const depthStack: boolean[] = [];
const verdictHits = (t: string) => VERDICT_TEXT_PATTERNS.filter((src: string) => new RegExp(src, "iu").test(t));

beforeEach(() => { h.lang = "en"; h.composition = "desk"; h.rows = seed(); h.view = "weeks"; h.appts = []; depthStack.length = 0; });

describe("H06 / H08 — Next two weeks", () => {
  it.each(["desk", "phone"] as const)("%s: one h1, ≤4 modules, one primary, the view switch pressed", (composition) => {
    h.composition = composition;
    const html = render();
    expect(count(html, "<h1")).toBe(1);
    expect(topModules(html)).toBeLessThanOrEqual(4);
    expect(topModules(html)).toBeGreaterThanOrEqual(2);
    expect(count(html, "data-primary-move=")).toBe(1);
    expect(html).toContain('data-primary-move="family-plan-who-takes"');
    expect(html).toMatch(/aria-pressed="true"[^>]*>Next two weeks</);
    expect(html).not.toContain('role="progressbar"');
    expect(verdictHits(text(html))).toEqual([]);
  });

  it("desk: lanes per adult and Nobody yet; an asked date sits in the asked lane and Nobody yet, never as Covered", () => {
    const html = render();
    const t = text(html);
    const c = familyPlanCopy.en;
    expect(html).toContain('data-module="family-week-lanes"');
    expect(html).toContain('data-module="family-week-selected"');
    expect(html).not.toContain('data-module="family-week-queue"');
    expect(t).toContain(c.weekTitle);
    expect(t).toContain(c.nobodyYet);
    // The asked visit is two blocks (Parent.two's lane, Nobody yet), both drawn as asked.
    const visitBlocks = [...html.matchAll(/aria-label="Group visit, [^"]*"/g)].map((m) => m[0]);
    expect(visitBlocks.length).toBe(2);
    for (const b of visitBlocks) expect(b).not.toContain("Covered");
    // Figures are counts with units, never a ratio: 1 covered (the pay), 4 need someone (visit, two clashing, PJ day), 2 clashes.
    expect(html).toMatch(/<b>1<\/b><span>covered/);
    expect(html).toMatch(/<b>4<\/b><span>need someone/);
    expect(html).toMatch(/<b>2<\/b><span>clashes/);
    expect(t).not.toMatch(/\d+ of \d+/);
    // The selected date in the page rail is the first that needs a decision (the clash): it names the other date,
    // and Arbor suggests from usual weeks a parent entered — none here, so it suggests no one and offers the ask.
    expect(t).toContain(c.clashWith("Call with the dentist", "Parent.two"));
    expect(html).toContain('data-testid="family-week-suggests"');
    expect(t).toContain(c.suggestsNone);
    expect(t).toContain(c.railReady);
    expect(t).toContain(c.railReminders);
    // Asked is never covered: the asked visit's blocks say Asked.
    for (const b of visitBlocks) expect(b).toContain("Asked");
    // Blocks carry a short label and their time on its own line.
    expect(html).toMatch(/<span class="fw-ev-t">10:00<\/span>/);
    // Get ready by day; what Arbor caught; per-adult counts with the not-a-score note.
    expect(t).toContain("A hat and water");
    expect(t).toContain(c.carryNote);
    expect(t).toContain(c.needDecision(4));
  });

  it("phone: needs-you first, then coming up; a visit merges in; a visit twin of a plan date is drawn once", () => {
    h.composition = "phone";
    const at = (n: number, hh: number, mm: number) => { const d = new Date(NOW); d.setDate(d.getDate() + n); d.setHours(hh, mm, 0, 0); return d.toISOString(); };
    h.appts = [
      { id: "a1", who: "Dr. Example", role: "", profession: "pediatrician", when: "", mode: "in_person", whenIso: at(4, 9, 15), status: "confirmed" },
      { id: "a2", who: "Dr. Twin", role: "", profession: "slp", when: "", mode: "in_person", whenIso: at(3, 10, 0), status: "confirmed" },
    ];
    const html = render();
    const t = text(html);
    const c = familyPlanCopy.en;
    expect(t).toContain(c.phoneWeekTitle);
    expect(t).toContain(c.needsYou(4));
    expect(t).toContain(c.comingUp);
    expect(html.indexOf(c.needsYou(4))).toBeLessThan(html.indexOf(c.comingUp));
    expect(count(html, 'data-testid="family-week-visit"')).toBe(1);
    expect(count(html, 'data-testid="family-week-row"')).toBe(5);
    // Filter chips: Everyone + one per adult, 44 px targets via .fw-chips.
    expect(html).toMatch(/aria-pressed="true"[^>]*>Everyone</);
    // H29: the honest phone-alert line replaces "No phone alert is sent".
    expect(t).toContain(phoneAlertsCopy.en.line.unavailable);
  });

  it("empty: no zero figures; the primary falls back to Add a school message", () => {
    h.rows = [];
    for (const composition of ["desk", "phone"] as const) {
      h.composition = composition;
      const html = render();
      expect(html).not.toMatch(/<b>0<\/b>/);
      expect(count(html, "data-primary-move=")).toBe(1);
      expect(html).toContain('data-primary-move="family-plan-add-message"');
    }
  });

  it.each(["desk", "phone"] as const)("HE %s: the view's own words are Hebrew", (composition) => {
    h.lang = "he"; h.composition = composition;
    const t = text(render());
    const c = familyPlanCopy.he;
    expect(t).toContain(composition === "desk" ? c.weekTitle : c.phoneWeekTitle);
    expect(t).toContain(c.views.weeks);
    for (const en of [familyPlanCopy.en.weekTitle, familyPlanCopy.en.phoneWeekTitle, familyPlanCopy.en.views.weeks, familyPlanCopy.en.queueNobody, familyPlanCopy.en.everyone]) expect(t).not.toContain(en);
    expect(verdictHits(t)).toEqual([]);
  });
});

describe("H05 — the inbox", () => {
  beforeEach(() => { h.view = "inbox"; });
  it.each(["desk", "phone"] as const)("%s: one h1, ≤4 modules, one primary (Add a school message), items with kind labels and their lines", (composition) => {
    h.composition = composition;
    const html = render();
    const t = text(html);
    const c = familyPlanCopy.en;
    expect(count(html, "<h1")).toBe(1);
    expect(topModules(html)).toBeLessThanOrEqual(4);
    expect(topModules(html)).toBeGreaterThanOrEqual(2);
    expect(count(html, "data-primary-move=")).toBe(1);
    expect(html).toContain('data-primary-move="family-plan-add-message"');
    expect(t).toContain(c.readHero);
    expect(t).toContain(c.railInbox);
    expect(t).toContain(c.outcomeRead(2, 1));
    // The newest message first, then the dates added by hand.
    expect(count(html, 'data-testid="family-inbox-source"')).toBe(2);
    expect(t).toContain(c.inboxByHand);
    // Kind labels: a Date, a Pay (with "Arbor never pays"), a thing to Bring riding its date.
    expect(html).toContain('data-kind="date"');
    expect(html).toContain('data-kind="pay"');
    expect(t).toContain(c.payNote);
    expect(t).toContain(c.bringNote);
    expect(t).toContain("One parent joins each group.");
    // Line order: line 1 (the visit) before line 3 (the pay).
    expect(t.indexOf("Group visit")).toBeLessThan(t.indexOf("Garden entry"));
    for (const n of c.never) expect(t).toContain(n);
    expect(t).toContain(c.timeSavedTitle);
    for (const b of Object.values(c.timeSavedBuckets)) expect(t).toContain(b);
    expect(t).toContain(c.briefingRule);
    // No promise of forwarding or photos (paste and share only); the arrow icon's ligature name is not copy.
    expect(t.replace(/arrow_forward/g, "")).not.toMatch(/forward|photo/i);
    expect(verdictHits(t)).toEqual([]);
  });

  it("H26: a message shared from a chat app says so in the list (EN and HE)", () => {
    const shared = createDate({ id: "sh", kind: "deadline", title: "Trip form", date: day(2), origin: "message", messageId: "shared-1", sourceLine: "Reminder: trip forms back by Wednesday too.", sourceLineNo: 4 }, me.uid, ISO);
    h.rows = [...seed(), shared];
    expect(text(render())).toContain(familyPlanCopy.en.mediumShared);
    h.lang = "he";
    expect(text(render())).toContain(familyPlanCopy.he.mediumShared);
  });

  it("HE: the inbox's own words are Hebrew", () => {
    h.lang = "he";
    const t = text(render());
    const c = familyPlanCopy.he;
    expect(t).toContain(c.readHero);
    expect(t).toContain(c.kindLabel.pay);
    for (const en of [familyPlanCopy.en.readHero, familyPlanCopy.en.railInbox, familyPlanCopy.en.payNote, familyPlanCopy.en.neverTitle, familyPlanCopy.en.timeSavedTitle]) expect(t).not.toContain(en);
  });
});

describe("FAMILY-06 · the default address is the inbox", () => {
  it("no ?view: the inbox, with the view switch on Inbox (two segments, no This week)", () => {
    h.view = null;
    const html = render();
    expect(html).toContain('data-module="family-inbox-items"');
    expect(html).not.toContain('id="fp-who"');
    expect(html).toMatch(/aria-pressed="true"[^>]*>Inbox</);
    expect(text(html)).not.toContain("This week");
    expect(count(html, "data-primary-move=")).toBe(1);
  });
});

describe("FAMILY-07 · Arbor suggests from a usual week a parent entered", () => {
  it.each(["en", "he"] as const)("%s desk: the clash's rail names the adult with a usual week and asks them first; the ask is the one primary", (lang) => {
    h.lang = lang; h.view = "weeks"; h.composition = "desk";
    h.usual = { "co-1": lang === "he" ? "בקרים של יום חמישי" : "Thursday mornings" };
    const t0 = text(render());
    // The clash is the co-parent's: the holder is never the suggestion, and the reader never is.
    expect(t0).toContain(familyPlanCopy[lang].suggestsNone);
    // Only the PJ day needs someone: the co-parent's usual week is quoted and "Ask Parent.two" is the one primary.
    h.rows = seed().filter((d) => d.id === "pay" || d.id === "pj");
    const html = render();
    const t = text(html);
    const c = familyPlanCopy[lang];
    expect(t).toContain(h.usual["co-1"]);
    expect(t).toContain(c.askWho("Parent.two"));
    expect(count(html, "data-primary-move=")).toBe(1);
    expect(html).toMatch(/data-primary-move="family-plan-who-takes"[^>]*>[^<]*Parent\.two/);
    h.usual = {};
  });
});

// D5 (Release 2): each adult's usual week, entered by a parent and never inferred.
describe("D5 · usual availability in the family week and the next two weeks", () => {
  beforeEach(() => { h.usual = {}; h.view = "weeks"; });
  for (const lang of ["en", "he"] as const) {
    it(`${lang} desk: the usual week shows under the adult where entered; an empty one offers to add it; one primary`, () => {
      h.lang = lang; h.composition = "desk"; seed();
      h.usual = { "co-1": lang === "he" ? "בקרים של יום חמישי" : "Thursday mornings" };
      const html = renderToStaticMarkup(<FamilyPlanView />);
      const c = familyPlanCopy[lang];
      expect(html).toContain(h.usual["co-1"]);
      expect(html).toContain(c.usualLabel);
      expect(html).toContain(c.usualAdd);
      expect(html.replace(/&#x27;/g, "'")).toContain(c.usualNote);
      expect((html.match(/data-primary-move=/g) ?? []).length).toBe(1);
    });
  }
  it("nothing is shown as a usual week unless a parent entered one (never inferred)", () => {
    h.lang = "en"; h.composition = "desk"; seed();
    const html = renderToStaticMarkup(<FamilyPlanView />);
    expect(html).not.toContain('data-entered="true"');
    expect(html.replace(/&#x27;/g, "'")).not.toContain(familyPlanCopy.en.usualNote);
  });
});
