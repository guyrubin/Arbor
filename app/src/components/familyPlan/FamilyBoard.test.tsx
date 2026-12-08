/**
 * V15 Lane B4 — the Family coordination board (#/family-plan?view=board), rendered
 * (node, static markup) through the real FamilyPlanView with the plan hook mocked:
 * the two groupings, the selected-commitment inspector, the honest empty state,
 * EN/HE, the phone's in-place inspector, and that browsing writes nothing.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { askAdult, createDate, markDone, takeIt, type FamilyPlanAdult, type FamilyPlanDate } from "../../lib/familyPlan/model";
import { adultCounts, caughtCounts, clashes, datesInWindow, fortnight, lanes, openRequests, planCounts, planWindow, prepByDay, reminders } from "../../lib/familyPlan/week";

const h = vi.hoisted(() => ({
  lang: "en" as "en" | "he", composition: "desk" as "desk" | "phone", rows: [] as unknown[], query: "view=board",
  writes: [] as string[],
}));
vi.mock("../../context/ArborContext", () => ({
  useArbor: () => ({
    childProfile: { id: "c1", name: "Alex Example" }, setActiveTab: () => { h.writes.push("setActiveTab"); },
    seedCoach: () => { h.writes.push("seedCoach"); }, requestLearnRead: () => { h.writes.push("requestLearnRead"); },
  }),
}));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => translate(h.lang, k, v), uiLang: h.lang }) };
});
vi.mock("../../design/useComposition", () => ({ useComposition: () => h.composition }));
vi.mock("./FpDialog", () => ({ FpDialog: ({ open, children }: { open: boolean; children: React.ReactNode }) => (open ? <div data-fp-dialog="">{children}</div> : null) }));
vi.mock("../../hooks/useHashQuery", () => ({ useHashQuery: () => new URLSearchParams(h.query), goToRoute: () => { h.writes.push("goToRoute"); } }));
vi.mock("../../hooks/useChildCollection", () => ({ useChildCollection: () => ({ items: [], loaded: true, confirmed: true, error: false, upsert: async () => { h.writes.push("upsert"); }, remove: async () => { h.writes.push("remove"); } }) }));

const NOW = new Date();
NOW.setHours(8, 0, 0, 0);
const ISO = NOW.toISOString();
const me: FamilyPlanAdult = { uid: "owner-1", role: "owner", email: "parent.one@example.test" };
const co: FamilyPlanAdult = { uid: "co-1", role: "co_parent", email: "parent.two@example.test", grantId: "g1" };
const day = (n: number) => { const d = new Date(NOW); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const write = (name: string) => async () => { h.writes.push(name); return true; };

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
      addDates: write("addDates"), take: write("take"), ask: write("ask"), change: write("change"), edit: write("edit"),
      done: write("done"), cancel: write("cancel"), prep: write("prep"), tickPrep: write("tickPrep"), withdraw: write("withdraw"),
      hold: write("hold"), applyHeld: write("applyHeld"), keepBoth: write("keepBoth"),
      usual: {}, usualRecord: null, setUsual: write("setUsual"),
    };
  },
}));

import FamilyPlanView from "./FamilyPlanView";
import { boardCopy } from "./boardCopy";
import { familyPlanCopy } from "./familyPlanCopy";

const seed = () => {
  const form = takeIt(createDate({ id: "form", kind: "deadline", title: "Return the form", date: day(2), origin: "message", messageId: "m1", sourceLine: "Please return the form by Wednesday.", sourceLineNo: 2 }, me.uid, ISO), me, ISO);
  const visit = askAdult(createDate({ id: "visit", kind: "join", title: "Group visit", date: day(3), time: "10:00", origin: "message", messageId: "m1", sourceLine: "One parent joins each group.", sourceLineNo: 1, prep: ["A hat and water"] }, me.uid, ISO), me.uid, co, "Can you take it?", ISO);
  const pick = takeIt(createDate({ id: "pick", kind: "event", title: "Early pickup", date: day(5), time: "13:00", origin: "manual" }, me.uid, ISO), co, ISO);
  const call = takeIt(createDate({ id: "call", kind: "event", title: "Call with the dentist", date: day(5), time: "13:30", origin: "manual" }, me.uid, ISO), co, ISO);
  const pj = createDate({ id: "pj", kind: "event", title: "PJ day", date: day(6), origin: "manual" }, me.uid, ISO);
  const late = createDate({ id: "late", kind: "event", title: "Winter show", date: day(30), origin: "manual" }, me.uid, ISO);
  const done = markDone(takeIt(createDate({ id: "done", kind: "deadline", title: "Photo money", date: day(-1), origin: "manual" }, me.uid, ISO), me, ISO), me.uid, ISO);
  return [form, visit, pick, call, pj, late, done];
};
const render = () => renderToStaticMarkup(<FamilyPlanView />);
const count = (html: string, needle: string) => html.split(needle).length - 1;
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, "\"").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const colCards = (html: string, key: string) => {
  const at = html.indexOf(`data-col="${key}"`);
  const next = html.indexOf("data-col=", at + 10);
  const part = html.slice(at, next < 0 ? undefined : next);
  return [...part.matchAll(/data-testid="family-board-card" data-date="([^"]+)"/g)].map((m) => m[1]);
};

beforeEach(() => { h.lang = "en"; h.composition = "desk"; h.rows = seed(); h.query = "view=board"; h.writes = []; });

describe("V15 B4 · the board, by where each date stands", () => {
  it("four status columns of the same canonical dates, a strip of counts, a third view segment, one primary", () => {
    const html = render();
    expect(html).toContain('data-testid="family-board"');
    expect(html).toMatch(/aria-pressed="true"[^>]*>Board</);
    expect(colCards(html, "none")).toEqual(["pj", "late"]);
    expect(colCards(html, "asked")).toEqual(["visit"]);
    expect(colCards(html, "has")).toEqual(["form", "pick", "call"]);
    expect(colCards(html, "done")).toEqual(["done"]);
    expect(html).toContain('data-testid="family-board-strip"');
    expect(count(html, "data-primary-move=")).toBe(1);
    // A clash is drawn only where the existing rule finds one (same adult, within the hour).
    expect(html).toMatch(/data-state="clash"[^>]*data-date="pick"/);
    expect(html).toMatch(/data-state="covered"[^>]*data-date="form"/);
  });

  it("the first date needing someone is selected; its primary is \"Who takes this?\"", () => {
    const html = render();
    expect(html).toMatch(/data-testid="family-board-inspector" data-date="pj"/);
    expect(html).toMatch(/data-primary-move="family-plan-who-takes"[^>]*>Who takes this\?</);
  });

  it("each card is an address on the board (grouping + date), so selecting writes nothing and Back returns", () => {
    const html = render();
    expect(html).toContain('href="#/family-plan?view=board&amp;date=visit"');
    h.query = "view=board&by=person";
    expect(render()).toContain('href="#/family-plan?view=board&amp;by=person&amp;date=visit"');
  });
});

describe("V15 B4 · the board, by who has it", () => {
  it("one column per adult, then Nobody yet; an asked date is in the asked adult's column and in Nobody yet", () => {
    h.query = "view=board&by=person";
    const html = render();
    expect(html).toContain('data-by="person"');
    expect(colCards(html, "owner-1")).toEqual(["done", "form"]);
    expect(colCards(html, "co-1")).toEqual(["visit", "pick", "call"]);
    expect(colCards(html, "nobody")).toEqual(["visit", "pj", "late"]);
    expect(text(html)).toContain(boardCopy.en.askedHere);
  });
});

describe("V15 B4 · the selected commitment", () => {
  it("an asked date: who was asked and when, the recorded path with the steps not yet reached, the message line, only the existing actions", () => {
    h.query = "view=board&date=visit";
    const html = render();
    const t = text(html);
    const b = boardCopy.en;
    const c = familyPlanCopy.en;
    expect(html).toMatch(/data-testid="family-board-inspector" data-date="visit"/);
    expect(html).toMatch(/data-step="asked" data-recorded="yes"/);
    expect(html).toMatch(/data-step="accepted" data-recorded="no"/);
    expect(t).toContain(b.askedWho("Parent.two"));
    expect(t).toContain(b.notYet);
    expect(t).toContain("One parent joins each group.");
    expect(t).toContain(c.takeButton);
    expect(t).toContain(c.withdrawAsk);
    expect(t).not.toContain(c.markDone);
    // Connected: Ask Arbor (prefill only) and live approved Learn reads.
    expect(html).toContain('data-testid="family-board-ask"');
    expect(html).toMatch(/data-testid="family-board-learn" data-card="mental-load"/);
    expect(t).toContain(b.openFull);
  });

  it("a done date carries its receipt and offers no owner action", () => {
    h.query = "view=board&date=done";
    const html = render();
    expect(html).toMatch(/data-step="done" data-recorded="yes"/);
    expect(html).not.toContain('data-testid="family-board-actions"');
  });

  it("a date taken without an ask says no one was asked rather than inventing an ask", () => {
    h.query = "view=board&date=form";
    const t = text(render());
    expect(t).toContain(boardCopy.en.noAsk);
    expect(t).toContain(boardCopy.en.youTook);
    expect(t).toContain(familyPlanCopy.en.markDone);
  });

  it("an id that is not on the board falls back to the first needing someone", () => {
    h.query = "view=board&date=nope";
    expect(render()).toMatch(/data-testid="family-board-inspector" data-date="pj"/);
  });
});

describe("V15 B4 · browsing writes nothing", () => {
  it("rendering every grouping and selection calls no write, no navigation and no Ask Arbor", () => {
    for (const q of ["view=board", "view=board&by=person", "view=board&date=visit", "view=board&date=done", "view=board&by=person&date=pick"]) {
      h.query = q;
      for (const comp of ["desk", "phone"] as const) { h.composition = comp; render(); }
    }
    expect(h.writes).toEqual([]);
  });
});

describe("V15 B4 · empty, phone and Hebrew", () => {
  it("no dates: the honest empty board with the existing create actions", () => {
    h.rows = [];
    const html = render();
    const t = text(html);
    expect(html).toContain('data-testid="family-board-empty"');
    expect(t).toContain(boardCopy.en.emptyTitle);
    expect(t).toContain(familyPlanCopy.en.addMessage);
    expect(t).toContain(boardCopy.en.addByHand);
    expect(count(html, "data-primary-move=")).toBe(1);
  });

  it("phone with a selected date: the card opens in place with an up path back to the same board", () => {
    h.composition = "phone"; h.query = "view=board&by=person&date=visit";
    const html = render();
    expect(html).toContain('data-testid="family-board-up"');
    expect(html).toContain('href="#/family-plan?view=board&amp;by=person"');
    expect(html).not.toContain('data-testid="family-board-card"');
    expect(html).toMatch(/data-testid="family-board-inspector" data-date="visit"/);
  });

  it("phone without a selection: the board itself, no inspector", () => {
    h.composition = "phone";
    const html = render();
    expect(html).toContain('data-testid="family-board-card"');
    expect(html).not.toContain('data-testid="family-board-inspector"');
  });

  it("HE: the board's own words are Hebrew", () => {
    h.lang = "he"; h.query = "view=board&date=visit";
    const t = text(render());
    for (const k of ["byStatus", "byPerson", "pathTitle", "connectedTitle"] as const) expect(t).toContain(boardCopy.he[k]);
    expect(t).toContain(boardCopy.he.col.asked);
    for (const en of [boardCopy.en.byStatus, boardCopy.en.pathTitle, boardCopy.en.col.asked, boardCopy.en.view]) expect(t).not.toContain(en);
  });
});
