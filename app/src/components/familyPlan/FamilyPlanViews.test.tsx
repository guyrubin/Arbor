/**
 * Arbor 2.0 R1 — the Family plan's new views, rendered (node, static markup)
 * with synthetic data in EN and HE, desk and phone:
 *   H06 Family week (desk, ?view=weeks) · H08 Next two weeks (phone, ?view=weeks) · H05 the inbox (?view=inbox).
 * Pins: one h1; at most four top-level modules (moduleBudget 4); one primary
 * move; states drawn by colour, shape and word (an asked date is never
 * "covered"); a clash names the other date; no percent, no achievement
 * "n of m <verb>", no progress bar (FAMILY-08's ring counts the adults'
 * dates covered, never the child); Hebrew is Hebrew. FAMILY-06: the default `#/family-plan` is the inbox
 * (two views); AB-Family-Week's rail carries Arbor suggests and the one primary.
 */
import { phoneAlertsCopy } from "../phone/phoneAlertsCopy";
import React from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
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
    // FAMILY-08: the coverage card — 1 of 5 dates covered (the pay); 1 needs someone (PJ day), 1 asked and waiting (the visit), 2 clashes.
    expect(t).toContain(c.coverOf(1, 5));
    expect(html).toMatch(/class="fw-stchip none" data-state="none">.*?1 need someone/);
    expect(html).toMatch(/class="fw-stchip asked" data-state="asked">.*?1 asked, waiting/);
    expect(html).toMatch(/class="fw-stchip clash" data-state="clash">.*?2 possible clashes/);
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
    // FAMILY-08 (AB-FamilyWeek-Phone 1): the title is the coverage, "1 of 5 covered".
    expect(html).toMatch(/<h1[^>]*>1 of 5 covered<\/h1>/);
    expect(t).not.toContain(c.phoneWeekTitle);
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

  it("phone: a visit already synced into the plan (id visit-<apptId>) is drawn once as the plan date, even when its time moved", () => {
    h.composition = "phone";
    const at = new Date(NOW); at.setDate(at.getDate() + 7); at.setHours(9, 0, 0, 0);
    h.appts = [{ id: "a3", who: "Dr. Moved", role: "", profession: "slp", when: "", mode: "in_person", whenIso: at.toISOString(), status: "confirmed" }];
    const synced = takeIt(createDate({ id: "visit-a3", kind: "event", title: "Speech therapist", date: day(7), time: "10:00", origin: "visit" }, me.uid, ISO), me, ISO);
    h.rows = [...seed(), synced];
    const html = render();
    expect(count(html, 'data-testid="family-week-visit"')).toBe(0);
    expect(count(html, 'aria-label="Speech therapist, ')).toBe(1);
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
    expect(t).toContain(composition === "desk" ? c.weekTitle : c.coverOf(1, 5));
    expect(t).toContain(c.views.weeks);
    for (const en of [familyPlanCopy.en.weekTitle, familyPlanCopy.en.phoneWeekTitle, familyPlanCopy.en.views.weeks, familyPlanCopy.en.queueNobody, familyPlanCopy.en.everyone]) expect(t).not.toContain(en);
    expect(verdictHits(t)).toEqual([]);
  });
});

describe("FAMILY-01 / FAMILY-08 (A2-04) · state colours, the coverage ring and who's carrying", () => {
  const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "familyPlan.css"), "utf8");
  const cssVar = (name: string) => css.match(new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, "i"))?.[1] ?? "";
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  /** Contrast against white (relative luminance 1), without a colour literal in the test. */
  const onWhite = (a: string) => (1 + 0.05) / (lum(a) + 0.05);
  const blockStates = (html: string) => [...html.matchAll(/class="fw-ev"[^>]*aria-label="([^"]*)" data-state="(\w+)"><span class="fw-ev-h"[^>]*>.*?<i class="fp-mark (\w+)"/g)].map((m) => ({ label: m[1], state: m[2], mark: m[3] }));

  it("each state has its own colour tokens; its word meets 4.5:1 on its fill and on white, its edge 3:1 on white", () => {
    for (const st of ["covered", "none", "clash", "asked", "done"]) {
      const bg = cssVar(`--fp-st-${st}-bg`); const fg = cssVar(`--fp-st-${st}-fg`); const edge = cssVar(`--fp-st-${st}-edge`);
      expect(bg && fg && edge, st).toBeTruthy();
      expect(contrast(fg, bg), `${st} word on its fill`).toBeGreaterThanOrEqual(4.5);
      expect(onWhite(fg), `${st} word on white`).toBeGreaterThanOrEqual(4.5);
      expect(onWhite(edge), `${st} edge on white`).toBeGreaterThanOrEqual(3);
    }
    expect(contrast(cssVar("--fp-st-none-fg"), cssVar("--fp-st-none-wash"))).toBeGreaterThanOrEqual(4.5);
    // Four distinct colours for the four lane states (covered and clash no longer look alike).
    expect(new Set(["covered", "none", "clash", "asked"].map((st) => cssVar(`--fp-st-${st}-edge`))).size).toBe(4);
    // Every colour rule hangs off a date's state (lanes, rows, chips, marks), never off a child's record.
    for (const sel of ['.fw-ev[data-state="covered"]', '.fw-ev[data-state="clash"]', '.fw-ev[data-state="none"]', '.fw-ev[data-state="asked"]', '.fw-row[data-state="clash"]', '.fw-row[data-state="none"]', '.fp-state.covered', '.fi-chip[data-state="covered"]']) expect(css).toContain(sel);
  });

  it.each(["en", "he"] as const)("%s desk: every block carries its state as colour (data-state), shape (its mark) and word (its name); the legend names all four", (lang) => {
    h.lang = lang;
    const html = render();
    const c = familyPlanCopy[lang];
    const blocks = blockStates(html);
    expect(blocks.map((b) => b.state).sort()).toEqual(["asked", "asked", "clash", "clash", "covered", "none"]);
    const word = { covered: c.stateCovered, asked: c.stateAskedShort, clash: c.stateClash, none: c.stateNone } as Record<string, string>;
    for (const b of blocks) {
      expect(b.mark).toBe(b.state);
      expect(b.label.toLocaleLowerCase()).toContain(word[b.state].toLocaleLowerCase());
    }
    const legend = html.slice(html.indexOf('class="fw-legend"'));
    for (const st of ["covered", "none", "clash", "asked"]) expect(legend).toContain(`fp-mark ${st}`);
    expect(text(legend)).toContain(c.legendWeek);
    // The rail's chip is the selected date's state, coloured by its class.
    expect(html).toMatch(/<span class="fp-state clash" data-state="clash"><i aria-hidden="true"><\/i>/);
  });

  it.each(["en", "he"] as const)("%s desk: the coverage ring fills the share of dates covered; N of M covered, with a chip per open state in that state's mark", (lang) => {
    h.lang = lang;
    const html = render();
    const t = text(html);
    const c = familyPlanCopy[lang];
    expect(html).toContain('data-testid="family-week-ring"');
    expect(html).toMatch(/data-covered="1" data-total="5"/);
    // 1 of 5: the ring's arc is a fifth of its circumference (2πr, r = 22), the rest left as the track.
    const C = 2 * Math.PI * 22;
    expect(html).toContain(`stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * 4 / 5).toFixed(1)}"`);
    // The ring is decoration of the visible count, never a meter role.
    expect(html).toMatch(/<svg class="fw-ring"[^>]*aria-hidden="true"/);
    expect(html).not.toContain('role="progressbar"');
    expect(html).not.toContain('role="meter"');
    expect(t).toContain(c.coverOf(1, 5));
    // One chip per open state, each with its own mark: an asked date is counted as asked (blue, striped), never as "need someone" (amber).
    const chips = [...html.matchAll(/<span class="fw-stchip (\w+)" data-state="(\w+)"><i class="fp-mark (\w+)"[^>]*><\/i>(.*?)<\/span>/g)].map((m) => ({ cls: m[1], state: m[2], mark: m[3], words: text(m[4]).trim() }));
    expect(chips).toEqual([
      { cls: "none", state: "none", mark: "none", words: `1 ${c.figNeed(1)}` },
      { cls: "asked", state: "asked", mark: "asked", words: `1 ${c.figAsked(1)}` },
      { cls: "clash", state: "clash", mark: "clash", words: `2 ${c.figClash(2)}` },
    ]);
    expect(css).toContain(".fw-stchip.asked");
    expect(verdictHits(t)).toEqual([]);
  });

  it("the ring is full when every date is covered, and the chips are left out", () => {
    h.rows = (seed() as FamilyPlanDate[]).slice(0, 1);
    const html = render();
    expect(html).toMatch(/data-covered="1" data-total="1"/);
    expect(html).toContain('stroke-dashoffset="0.0"');
    expect(html).not.toContain("fw-stchip");
  });

  it.each(["en", "he"] as const)("%s desk: who's carrying — a bar per adult in their avatar colour, its length their share of the most, with the count and 'Not a score'", (lang) => {
    h.lang = lang;
    const html = render();
    const c = familyPlanCopy[lang];
    const bars = [...html.matchAll(/data-testid="family-week-carry">.*?data-adult-tone="(\d)".*?<span class="fw-bar" aria-hidden="true"><i style="width:([\d.]+)%;background:var\(--fp-adult-(\d)-bar\)"><\/i><\/span><span class="fw-bar-n">(\d+)<small>([^<]+)<\/small>/g)]
      .map((m) => ({ tone: Number(m[1]), width: Number(m[2]), bar: Number(m[3]), n: Number(m[4]), unit: m[5] }));
    // You: the pay (1); Parent.two: the two clashing dates (2). The asked visit is nobody's yet.
    expect(bars).toEqual([
      { tone: 0, width: 50, bar: 1, n: 1, unit: c.figDates(1) },
      { tone: 1, width: 100, bar: 2, n: 2, unit: c.figDates(2) },
    ]);
    expect(text(html)).toContain(c.carryNote);
    expect(css).toMatch(/--fp-adult-1-bar:\s*#[0-9a-f]{6}/i);
  });

  it.each(["en", "he"] as const)("%s phone: the title is N of M covered; each row is tinted by its state and keeps its mark and word", (lang) => {
    h.lang = lang; h.composition = "phone";
    const html = render();
    const c = familyPlanCopy[lang];
    expect(html).toMatch(new RegExp(`<h1[^>]*>${c.coverOf(1, 5)}</h1>`));
    // The phone board draws the title alone: no ring and no chips (each row carries its own state).
    expect(html).not.toContain('data-testid="family-week-ring"');
    expect(html).not.toContain("fw-stchip");
    const rows = [...html.matchAll(/class="fw-row"[^>]*data-state="(\w+)"[^>]*>.*?<span class="s">(.*?)<\/span><\/button>/g)].map((m) => ({ state: m[1], s: m[2] }));
    expect(rows.map((r) => r.state)).toEqual(["asked", "clash", "clash", "none", "covered"]);
    const word = { covered: c.stateCovered, asked: c.stateAskedShort, clash: c.stateClash, none: c.stateNone } as Record<string, string>;
    for (const r of rows) {
      expect(text(r.s).toLocaleLowerCase()).toContain(word[r.state].toLocaleLowerCase());
      // A covered row shows who has it (their avatar); every other row shows its state mark.
      expect(r.s).toContain(r.state === "covered" ? "data-adult-tone=" : `fp-mark ${r.state}`);
    }
    expect(verdictHits(text(html))).toEqual([]);
  });

  it.each(["en", "he"] as const)("%s inbox: the planned chips and each item's state word carry their state for colour", (lang) => {
    h.lang = lang; h.view = "inbox";
    const html = render();
    expect(html).toMatch(/class="fi-chip[^"]*" data-state="(covered|asked|clash|none)"/);
    expect(html).toMatch(/class="small fi-st" data-state="(covered|asked|clash|none)"/);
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
    // Painted home, 28 Dec 2026: the lead block now names the next dates first (soonest first), so the message's own order is read from its card.
    const read = text(html.slice(html.indexOf('data-testid="family-inbox-read"')));
    expect(read.indexOf("Group visit")).toBeLessThan(read.indexOf("Garden entry"));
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
