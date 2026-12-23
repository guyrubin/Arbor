/**
 * Family (route `family-plan`) — the default address, rendered (node, static
 * markup) with synthetic data and with none, in EN and HE, desk and phone.
 * FAMILY-06 (AB-Family-D / AB-Family-Week): Inbox (the default) and Next two
 * weeks, plus (V15 B4) the coordination Board; the retired "This week" address opens the inbox. The
 * held change the old view reviewed is rehomed on the inbox (old time struck
 * through, the new one large, nothing applied until the parent decides).
 * JOURNEY-06: the family opening's first arrival. FAMILY-04: a read reviewed
 * inline on desk. Pins: one h1, one primary move, nothing graded about the child.
 */
import { phoneAlertsCopy } from "../phone/phoneAlertsCopy";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { askAdult, createDate, holdChange, takeIt, type FamilyPlanAdult, type FamilyPlanDate } from "../../lib/familyPlan/model";
import { adultCounts, caughtCounts, clashes, datesInWindow, fortnight, lanes, openRequests, planCounts, planWindow, prepByDay, reminders } from "../../lib/familyPlan/week";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", composition: "desk" as "desk" | "phone", rows: [] as unknown[], query: "" }));
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "c1", name: "Alex Example" }, setActiveTab: () => {} }) }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => translate(h.lang, k, v), uiLang: h.lang }) };
});
vi.mock("../care/r2/useVisitPlanSync", () => ({ useVisitPlanSync: () => {} }));
vi.mock("../../design/useComposition", () => ({ useComposition: () => h.composition }));
vi.mock("./FpDialog", () => ({ FpDialog: ({ open, children }: { open: boolean; children: React.ReactNode }) => (open ? <div data-fp-dialog="">{children}</div> : null) }));
vi.mock("../../hooks/useHashQuery", () => ({ useHashQuery: () => new URLSearchParams(h.query), goToRoute: () => {} }));
vi.mock("../../hooks/useChildCollection", () => ({ useChildCollection: () => ({ items: [], loaded: true, confirmed: true, error: false, upsert: async () => {}, remove: async () => {} }) }));

const NOW = new Date();
NOW.setHours(8, 0, 0, 0);
const ISO = NOW.toISOString();
const me: FamilyPlanAdult = { uid: "owner-1", role: "owner", email: "maya.example@example.test" };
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
      usual: {}, usualRecord: null, setUsual: async () => true,
    };
  },
}));

import FamilyPlanView from "./FamilyPlanView";
import { familyPlanCopy } from "./familyPlanCopy";
import { DateComparison, ReviewSheet } from "./ReviewSheet";
import { HeldChangeCard } from "./PlanChange";
import { translate } from "../../lib/i18n";

const seed = () => {
  const form = takeIt(createDate({ id: "form", kind: "deadline", title: "Return the visit form", date: day(2), origin: "message", messageId: "m1", sourceLine: "Please return the signed form by Wednesday.", sourceLineNo: 2 }, me.uid, ISO), me, ISO);
  const visit = askAdult(createDate({ id: "visit", kind: "join", title: "Group visit", date: day(3), time: "10:00", origin: "message", messageId: "m1", sourceLine: "We ask one parent to join each group.", sourceLineNo: 1 }, me.uid, ISO), me.uid, co, "Can you take it?", ISO);
  const later = takeIt(createDate({ id: "later", kind: "event", title: "Class photo", date: day(9), time: "09:15", origin: "manual" }, me.uid, ISO), co, ISO);
  const pj = createDate({ id: "pj", kind: "event", title: "PJ day", date: day(5), origin: "manual" }, me.uid, ISO);
  return [form, visit, later, pj];
};
const render = () => renderToStaticMarkup(<FamilyPlanView />);
const count = (html: string, needle: string) => html.split(needle).length - 1;
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, "\"").replace(/&amp;/g, "&").replace(/\s+/g, " ");

beforeEach(() => { h.lang = "en"; h.composition = "desk"; h.rows = seed(); h.query = ""; });

describe("FAMILY-06 · Inbox by default (V15 B4 adds the Board as a third segment)", () => {
  it.each(["", "view=overview", "view=inbox"])("address '%s' opens the inbox; the switch has Inbox, Next two weeks and Board, Inbox pressed, no This week", (q) => {
    h.query = q;
    const html = render();
    const c = familyPlanCopy.en;
    expect(html).toContain('data-view="inbox"');
    expect(html).toMatch(/aria-pressed="true"[^>]*>Inbox</);
    expect(count(html, 'data-testid="family-plan-views"')).toBe(1);
    const segs = html.match(/<div class="fp-views"[\s\S]*?<\/div>/)?.[0] ?? "";
    expect((segs.match(/<button/g) ?? []).length).toBe(3);
    expect(text(segs).trim()).toBe(`${c.views.inbox} ${c.views.weeks} Board`);
    expect(text(html)).not.toContain("This week");
    expect(text(html)).toContain(c.readHero);
    expect(count(html, "<h1")).toBe(1);
    expect(count(html, "data-primary-move=")).toBe(1);
    // The v10.1 sections and guide are gone.
    expect(html).not.toContain('id="fp-who"');
    expect(html).not.toContain('class="rbd');
  });

  it.each(["desk", "phone"] as const)("%s: a held change is rehomed on the inbox — 10:00 struck through → 11:30, nothing applied", (composition) => {
    h.composition = composition;
    const [form, visit, later, pj] = seed();
    h.rows = [form, holdChange(visit, { date: visit.date, time: "11:30", sourceLine: "We now start at 11:30." }, ISO), later, pj];
    const html = render();
    const t = text(html);
    const c = familyPlanCopy.en;
    expect(html).toContain('data-testid="family-plan-held-change"');
    expect(html).toMatch(/<s>10:00<\/s>/);
    expect(html).toMatch(/<b>11:30<\/b>/);
    expect(t).toContain(c.heldKicker(2));
    if (composition === "desk") expect(t).toContain("We now start at 11:30.");
    expect(count(html, "data-primary-move=")).toBe(1);
  });

  it.each(["desk", "phone"] as const)("%s: the retired view's requests timeline is rehomed on the inbox — every ask and reminder, the counts and Add to my calendar", (composition) => {
    h.composition = composition;
    const html = render();
    const t = text(html);
    const c = familyPlanCopy.en;
    expect(html).toContain('data-testid="family-plan-requests"');
    expect(t).toContain(c.requestsReminders);
    expect(t).toContain(c.alineRequest("Parent.two"));
    // Every queued reminder across all dates, not only the selected one's.
    expect(t).toContain(c.alineReminder("Return the visit form", c.forYou));
    expect(t).toContain(c.alineReminder("Class photo", c.forAdult("Parent.two")));
    expect(html).toContain('data-testid="family-plan-calendar-all"');
    expect(t).toContain(c.addToCalendar);
    // Counts, never a verdict: asked / accepted / done.
    expect(html).toMatch(/data-standing="asked"[\s\S]*?<dd>1<\/dd>/);
    expect(html).not.toMatch(/%|score|grade/i);
    expect(count(html, "data-primary-move=")).toBe(1);
  });

  it("phone: the held change nested under its version card keeps a short chip (the time only)", () => {
    h.composition = "phone";
    const [form, visit, later, pj] = seed();
    h.rows = [form, holdChange(visit, { date: visit.date, time: "11:30", sourceLine: "We now start at 11:30." }, ISO), later, pj];
    const t = text(render());
    expect(t).toContain("Arbor draft · ");
    expect(t).not.toContain("from version 2 of the message");
  });

  it("HE: the requests card speaks Hebrew", () => {
    h.lang = "he";
    const t = text(render());
    const c = familyPlanCopy.he;
    expect(t).toContain(c.requestsReminders);
    expect(t).toContain(c.addToCalendar);
    expect(t).not.toContain(familyPlanCopy.en.requestsReminders);
  });

  it.each(["desk", "phone"] as const)("%s empty: the inbox's empty state, one primary (Add a school message), no zero figures", (composition) => {
    h.rows = []; h.composition = composition;
    const html = render();
    expect(text(html)).toContain(familyPlanCopy.en.inboxEmpty);
    expect(count(html, "data-primary-move=")).toBe(1);
    expect(html).toContain('data-primary-move="family-plan-add-message"');
    expect(html).not.toMatch(/<b>0<\/b>/);
  });

  it("HE phone: the inbox's own words are Hebrew; the phone-alert line is not English", () => {
    h.lang = "he"; h.composition = "phone"; h.query = "view=weeks";
    const t = text(render());
    expect(t).toContain(familyPlanCopy.he.views.inbox);
    expect(t).not.toContain(familyPlanCopy.en.views.inbox);
    expect(t).not.toContain(phoneAlertsCopy.en.line.unavailable);
  });

  it("firewall: nothing graded, scored or coloured about the child, on either view", () => {
    for (const lang of ["en", "he"] as const) for (const q of ["", "view=weeks", "view=weeks&arrival=family"]) for (const composition of ["desk", "phone"] as const) {
      h.lang = lang; h.query = q; h.composition = composition;
      const t = text(render()).toLowerCase();
      for (const word of ["score", "percent", "%", "level", "risk", "behind", "delay", "diagnos", "on track", "ציון", "אחוז", "סיכון", "עיכוב"]) {
        // "Not a score" is the carry note's own disclaimer about adults' counts.
        const scrubbed = t.replace(familyPlanCopy[lang].carryNote.toLowerCase(), "");
        expect(scrubbed, `${lang} ${q} ${composition}: ${word}`).not.toContain(word);
      }
    }
  });
});

describe("FAMILY-09 · adult identity", () => {
  it("each adult has a distinct avatar tone, and the reader's initial comes from their own email, not the word You", () => {
    h.query = "view=weeks";
    const html = render();
    const tones = new Set([...html.matchAll(/data-adult-tone="(\d)"/g)].map((m) => m[1]));
    expect(tones.size).toBeGreaterThanOrEqual(2);
    // The reader (maya.example@…) shows "M", the co-parent "P"; never two identical "Y" from "You".
    expect(html).toMatch(/data-adult-tone="0"[^>]*>M</);
    expect(html).toMatch(/data-adult-tone="1"[^>]*>P</);
  });
});

describe("JOURNEY-06 · the first arrival from the family opening", () => {
  it.each(["en", "he"] as const)("%s phone: Next two weeks, one Needs-you row with Ask/I'll take it on it, coming up, the time offer and the portrait card; no hero", (lang) => {
    h.lang = lang; h.composition = "phone"; h.query = "view=weeks&arrival=family";
    const html = render();
    const t = text(html);
    const c = familyPlanCopy[lang];
    expect(html).toContain('data-testid="family-first-arrival"');
    expect(count(html, "<h1")).toBe(1);
    expect(t).toContain(c.openNextTwoWeeks);
    expect(t).toContain(c.needsYou(1));
    expect(count(html, 'data-testid="family-week-row"')).toBeGreaterThanOrEqual(2);
    // The one decision (PJ day, nobody yet) with the pair inline: the ask is a sheet the parent sends, never automatic.
    expect(html).toContain('data-primary-move="family-plan-who-takes"');
    expect(count(html, "data-primary-move=")).toBe(1);
    expect(t).toContain(c.takeButton);
    expect(t).toContain(c.comingUp);
    expect(t).toContain(c.briefingOffer("19:00"));
    expect(t).toContain(c.portraitTitle("Alex Example"));
    expect(t).toContain(c.portraitCta("Alex Example"));
    expect(t).not.toContain(c.weekTitleA);
  });
});

describe("FAMILY-04 · a read reviewed inline on desk", () => {
  const plan = { all: [], me, roster: { state: "ready", adults: [me], invited: [] }, busy: false, error: false } as never;
  it("inline: a region on the page (not a dialog) with the message field and the AI disclosure; closed, nothing", () => {
    const open = renderToStaticMarkup(<ReviewSheet open inline onClose={() => {}} plan={plan} lang="en" c={familyPlanCopy.en} onSafety={() => {}} />);
    expect(open).toContain('data-testid="family-inbox-pending"');
    expect(open).not.toContain("data-fp-dialog");
    expect(open).toContain('id="fp-message"');
    expect(renderToStaticMarkup(<ReviewSheet open={false} inline onClose={() => {}} plan={plan} lang="en" c={familyPlanCopy.en} onSafety={() => {}} />)).toBe("");
  });
  // H05 S7 (ADR 0008): "Photo or screenshot" sits under the message box, read on this device, with the AI line still shown.
  it.each(["en", "he"] as const)("the paste step offers a photo or screenshot, read on this device (%s)", (lang) => {
    const html = renderToStaticMarkup(<ReviewSheet open inline onClose={() => {}} plan={plan} lang={lang} c={familyPlanCopy[lang]} onSafety={() => {}} />).replace(/&#x27;/g, "'");
    expect(html).toMatch(/<input[^>]*type="file"[^>]*accept="image\/\*"/);
    expect(html).not.toMatch(/capture=/);
    expect(html).toContain(translate(lang, "fp.photo.choose"));
    expect(html).toContain(translate(lang, "fp.photo.hint"));
    expect(html).toContain("data-ai-disclosure");
    const disclosure = html.match(/<p id="([^"]+)" class="companion-composer-foot" data-ai-disclosure/)?.[1];
    expect(disclosure).toBeTruthy();
    expect(html.match(/<textarea[^>]*id="fp-message"[^>]*>/)?.[0]).toContain(`aria-describedby="${disclosure} fp-message-hint"`);
    expect(html).not.toContain('data-testid="family-voice-open"');
    const active = renderToStaticMarkup(<ReviewSheet open inline onClose={() => {}} plan={plan} lang={lang} c={familyPlanCopy[lang]} onSafety={() => {}} intakeCurrent={() => true} />);
    const activeId = active.match(/<p id="([^"]+)" class="companion-composer-foot" data-ai-disclosure/)?.[1];
    expect(activeId).toBeTruthy();
    expect(active.match(/<textarea[^>]*id="fp-message"[^>]*>/)?.[0]).toContain(`aria-describedby="${activeId} fp-message-hint"`);
    expect(active.match(/<button[^>]*data-testid="family-voice-open"[^>]*>/)?.[0]).toContain(`aria-describedby="${activeId}"`);
    expect(html.indexOf('id="fp-message"')).toBeLessThan(html.indexOf('data-testid="note-photo"'));
  });
  it("a shared or spoken message gets no photo picker", () => {
    const html = renderToStaticMarkup(<ReviewSheet open inline onClose={() => {}} plan={plan} lang="en" c={familyPlanCopy.en} onSafety={() => {}} inbound={{ text: "Trip Friday", via: "share", at: 1 }} />);
    expect(html).not.toContain('data-testid="note-photo"');
  });
});

describe.each([
  { lang: "en", title: "Pickup", old: "Use gate A", incoming: "Use gate B", another: "Use gate C" },
  { lang: "he", title: "איסוף", old: "כניסה משער א׳", incoming: "כניסה משער ב׳", another: "כניסה משער ג׳" },
] as const)("H05 · $lang · changed instructions", ({ lang, title, old, incoming, another }) => {
  const c = familyPlanCopy[lang];
  const plan = { me, busy: false, error: false } as never;
  const row = { title, date: day(2), time: "15:00", kind: "event" as const, sourceLine: incoming };
  const existing = takeIt(createDate({ ...row, id: "one", origin: "message", sourceLine: old }, me.uid, ISO), co, ISO);
  const props = { row, c, lang, plan, onApplied: () => {}, onKeepBoth: () => {}, onEdit: () => {} };

  it("shows both sources with a correction, keep both and an explicit request to confirm again", () => {
    const html = renderToStaticMarkup(<DateComparison {...props} match={{ kind: "change", existing }} />);
    for (const token of [old, incoming, c.reviewEdit, c.reviewKeepBoth, c.reviewApplyAsk("Parent.two")]) expect(text(html)).toContain(token);
    expect(html).not.toContain("<s>15:00</s>");
  });

  it("requires a target before applying a change with multiple candidates", () => {
    const candidates = [existing, { ...existing, id: "two", sourceLine: another }];
    const html = renderToStaticMarkup(<DateComparison {...props} match={{ kind: "change", existing, candidates }} />);
    expect(count(html, 'type="radio"')).toBe(2);
    expect(html).not.toContain('checked=""');
    expect(html).toMatch(/data-testid="family-review-apply"[^>]*disabled/);
    for (const token of [old, another, incoming, c.reviewChoose]) expect(text(html)).toContain(token);
  });

  it.each([false, true])("a held gate change still shows both lines after reload (desk %s)", (desk) => {
    const item = JSON.parse(JSON.stringify(holdChange(existing, row, ISO)));
    const html = renderToStaticMarkup(<HeldChangeCard item={item} plan={plan} lang={lang} c={c} desk={desk} onAsk={() => {}} />);
    for (const token of [old, incoming, c.reviewKeepBoth, c.reviewApplyAskAgain]) expect(text(html)).toContain(token);
    expect(html).not.toContain("<s>15:00</s>");
  });
});

describe("V16 · a Week decision opens its own date", () => {
  it.each(["desk", "phone"] as const)("opens just the selected request on %s and handles withdrawal", (composition) => {
    h.composition = composition;
    h.query = "view=weeks&date=visit&from=week";
    const html = render();
    expect(count(html, "data-fp-dialog=")).toBe(1);
    expect(html).toContain('data-testid="family-plan-withdraw"');
    h.query = "view=weeks&date=gone&from=week";
    const stale = render();
    expect(stale).not.toContain("data-fp-dialog=");
    expect(stale).toContain('data-testid="week-date-missing"');
  });
});
