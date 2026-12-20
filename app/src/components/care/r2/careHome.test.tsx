/**
 * Arbor 2.0 R2 — Care (H21 circle and visit screen, H35 sharing states and
 * ledger, H34 visit outcome, H18 speech between visits, H20 visits with who
 * takes the child), rendered at the real CareHome in EN and HE on a
 * synthetic family. Counts only, one h1, one filled button per card, every
 * address of the old landing still opens the builder.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { translate } from "../../../lib/i18n";

const DAY = 86_400_000;
const h = vi.hoisted(() => ({ short: false, locale: "en" as "en" | "he", composition: "desk" as "desk" | "phone", query: "", cols: {} as Record<string, unknown[]>, prefill: null as null | Record<string, unknown> }));

vi.mock("../../../hooks/useHashQuery", () => ({ useHashQuery: () => new URLSearchParams(h.query), goToRoute: vi.fn() }));
vi.mock("../../tabs/ConsultTab", () => ({ default: () => <div data-testid="the-builder" /> }));
vi.mock("../useShortCareViewport", () => ({ useShortCareViewport: () => h.short }));
vi.mock("../../../design/useComposition", () => ({ useComposition: () => h.composition }));
vi.mock("../../../context/ArborContext", () => ({
  useArborOptional: () => null,
  useArbor: () => ({
    childProfile: { id: "c-syn", name: "Dylan", age: 3, birthDate: new Date(Date.now() - 3.2 * 365 * DAY).toISOString().slice(0, 10), languages: ["English"] },
    behaviorLogs: [], milestones: [], actionLoop: [], setActiveTab: vi.fn(), recordPracticeDose: vi.fn(), removeTodayAction: vi.fn(),
    pendingConsultPrefill: h.prefill,
  }),
}));
vi.mock("../../../context/AuthContext", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("../../../context/LanguageContext", () => ({
  useLanguage: () => ({ uiLang: h.locale, t: (key: string, vars?: Record<string, string | number>) => translate(h.locale, key, vars) }),
}));
vi.mock("../../../hooks/useObservations", () => ({ useObservations: () => [] }));
vi.mock("../../../hooks/useChildCollection", () => ({
  useChildCollection: (_id: string, name: string) => ({
    items: h.cols[name] ?? [], loaded: true, error: false, confirmed: true, remote: false, isCurrent: () => true, upsert: vi.fn(async () => {}), remove: vi.fn(async () => {}),
  }),
}));

import CareRoute, { CareHome } from "./CareHome";
import { careR2Copy } from "./careR2Copy";
import { ClipConsent, grantClipConsent } from "./speech/ClipCoach";

const at = (days: number) => { const d = new Date(); d.setHours(10, 0, 0, 0); d.setDate(d.getDate() + days); return d.toISOString(); };
const dayKeyOf = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

function seed() {
  h.cols = {
    appointments: [
      { id: "s0", who: "", role: "Speech therapist", profession: "slp", when: "", whenIso: at(-5), mode: "In person", status: "done" },
      { id: "s1", who: "", role: "Speech therapist", profession: "slp", when: "", whenIso: at(9), mode: "In person", status: "confirmed" },
    ],
    programs: [{
      id: "home-slp.x", programId: "home-slp", startedAt: dayKeyOf(-5), enrolledAt: at(-5), currentWeek: 1, status: "active", baseline: { childProxy: null, capturedAt: null }, updatedAt: at(-1),
      home: { profession: "slp", weeks: 2, nextVisit: dayKeyOf(9), proposedGoals: [],
        source: { kind: "photo", name: "sheet.jpg", sourceText: "Snake game\nTwo-word asks at snack", confirmedAt: at(-5), extractionVersion: "home-recommendations-v1", quotations: [] },
        exercises: [{ id: "ex-1", text: "Snake game at bath time", shelf: "words" }, { id: "ex-2", text: "Two-word asks at snack", shelf: "words" }, { id: "ex-3", text: "Leave the gap in a book", shelf: "words" }],
        done: { "ex-1": [dayKeyOf(-4), dayKeyOf(-3)], "ex-2": [dayKeyOf(-1)] } },
    }],
    apptQuestions: [{ id: "q1", text: "Should we keep the snake game?" }],
    apptFollowUps: [{ id: "f0", apptId: "s0", note: "Keep the snack asks playful.", createdAt: at(-5) }],
    langObs: [{ id: "w1", timestamp: at(-2), language: "English", phrase: "more apple" }],
  };
}

beforeEach(() => {
  h.short = false;
  h.locale = "en"; h.composition = "desk"; h.query = ""; h.prefill = null;
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); }, clear: () => store.clear(), key: () => null, get length() { return store.size; } } as Storage;
  seed();
});

const cards = (html: string) => html.split(/class="c2-card|class="c2-pv/).slice(1);

describe("H21 Care: the circle and one visit screen", () => {
  it.each(["en", "he"] as const)("%s: one h1, the circle, the person with who takes the child, the strip and the visit screen", (lang) => {
    h.locale = lang;
    const html = renderToStaticMarkup(<CareHome />);
    const c = careR2Copy(lang);
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain(c.title);
    for (const id of ["care-circle", "care-person", "care-strip", "care-visit-screen", "care-preview", "care-questions", "care-from", "care-ledger", "care-calendar-link", "care-worried", "care-safety-now", "care-practice-row"]) expect(html, id).toContain(`data-testid="${id}"`);
    // CARE-06: no calendar card — one link on the next-visit line. SHELL-02: no page scope pill.
    expect(html).not.toContain('data-testid="care-calendar"');
    expect(html.indexOf('data-testid="care-calendar-link"')).toBeGreaterThan(html.indexOf('data-testid="care-person-next"'));
    expect(html.indexOf('data-testid="care-calendar-link"')).toBeLessThan(html.indexOf('data-testid="care-strip"'));
    expect(html).not.toContain("c2-eyebrow");
    expect(html).toContain(c.person.nobody.replace(/›/g, "›"));
    expect(html.match(/data-testid="care-screen-line"/g)?.length).toBeGreaterThanOrEqual(3);
    expect(html).toContain('data-state="previewed"');
    expect(html).toContain(lang === "he" ? 'dir="rtl"' : 'dir="ltr"');
    // Counts, never verdicts.
    expect(html).not.toMatch(/\d+\s?%|score|behind|delay/i);
  });
  it.each(["en", "he"] as const)("%s: a short desktop shows the review before the room action, then the fortnight", (lang) => {
    h.composition = "desk"; h.locale = lang; h.short = true;
    const html = renderToStaticMarkup(<CareHome />);
    const at = (id: string) => html.indexOf(`data-testid="${id}"`);
    expect(at("care-preview")).toBeGreaterThan(0);
    expect(at("care-show-room")).toBeGreaterThan(at("care-preview"));
    expect(at("care-strip")).toBeGreaterThan(at("care-show-room"));
    expect(html.match(/data-testid="care-strip"/g)).toHaveLength(1);
    expect(html.match(/data-primary-move="show-visit-screen"/g)).toHaveLength(1);
  });
  it("one filled button per card", () => {
    const html = renderToStaticMarkup(<CareHome />);
    for (const card of cards(html)) expect((card.split(/class="c2-card|class="c2-pv/)[0].match(/c2-btn fill/g) ?? []).length).toBeLessThanOrEqual(1);
  });
  it("the primary-move stamp sits on one control (Show in the room), never on the page", () => {
    const html = renderToStaticMarkup(<CareHome />);
    const stamps = html.match(/data-primary-move="show-visit-screen"/g) ?? [];
    expect(stamps).toHaveLength(1);
    expect(html).toMatch(/<button[^>]*data-testid="care-show-room"[^>]*data-primary-move="show-visit-screen"/);
    expect(html).not.toMatch(/data-testid="care-home"[^>]*data-primary-move/);
  });
  it.each(["en", "he"] as const)("%s: a short phone shows Prepare after the strip and keeps the questions below it", (lang) => {
    h.composition = "phone"; h.locale = lang; h.short = true;
    const html = renderToStaticMarkup(<CareHome />);
    const at = (id: string) => html.indexOf(`data-testid="${id}"`);
    const order = ["care-circle", "care-person", "care-strip", "care-prepare-screen", "care-from", "care-questions-summary"].map(at);
    for (const i of order) expect(i).toBeGreaterThan(-1);
    expect([...order].sort((x, y) => x - y)).toEqual(order);
    expect(html.match(/data-testid="care-prepare-screen"/g)).toHaveLength(1);
  });

  it("the phone draws the circle as one row of chips", () => {
    h.composition = "phone";
    const html = renderToStaticMarkup(<CareHome />);
    expect(html).toContain("c2-chips");
    expect(html.match(/<h1/g)).toHaveLength(1);
  });
  // polish 2 Dec (AB-Care-Phone): Before is two steps on the phone — prepare, then the visit screen.
  it("the phone's Before step prepares: the next visit, the fortnight, your questions, and one stamped move to the visit screen", () => {
    h.composition = "phone";
    const html = renderToStaticMarkup(<CareHome />);
    expect(html).toMatch(/<button[^>]*data-testid="care-prepare-screen"[^>]*data-primary-move="show-visit-screen"/);
    expect(html).not.toContain('data-testid="care-show-room"');
    expect(html.match(/data-primary-move=/g)).toHaveLength(1);
  });
  // CARE-01 (AB-Care-Phone): one path in three steps. Before is chips, next visit,
  // strip, their snippet, questions and Prepare — last. No safety card (the shell's
  // Safety entry is the emergency route), ledger, calendar card, Worried or practice parts.
  it.each(["en", "he"] as const)("%s: the phone's Before step ends at Prepare and carries none of the desk's side cards", (lang) => {
    h.composition = "phone"; h.locale = lang;
    const html = renderToStaticMarkup(<CareHome />);
    const at = (id: string) => html.indexOf(`data-testid="${id}"`);
    const order = ["care-circle", "care-person", "care-strip", "care-from", "care-questions-summary", "care-prepare-screen"].map(at);
    for (const i of order) expect(i).toBeGreaterThan(-1);
    expect([...order].sort((x, y) => x - y)).toEqual(order);
    for (const id of ["care-safety-now", "care-ledger", "care-calendar", "care-worried", "care-since-last", "care-home-cards", "care-home-none", "care-clip-coach", "care-phase-before", "care-phase-after"]) expect(html, id).not.toContain(`data-testid="${id}"`);
    // nothing renders after the Prepare button but the page's close
    expect(html.slice(at("care-prepare-screen")).match(/data-testid="/g)).toHaveLength(1);
    // the outcome is reached from the last visit
    expect(html).toContain('data-testid="care-open-outcome"');
    expect(html).toContain(careR2Copy(lang).practice.lastVisit("").split(" ")[0]);
  });
  it("the phone's outcome step stands alone, with a way back to Before", () => {
    h.composition = "phone";
    h.cols.appointments = [{ id: "s0", who: "", role: "", profession: "slp", when: "", whenIso: at(-1), mode: "", status: "done" }];
    h.cols.apptFollowUps = [];
    const html = renderToStaticMarkup(<CareHome />);
    expect(html).toContain('data-testid="care-outcome-form"');
    expect(html).toContain('data-testid="care-outcome-back"');
    for (const id of ["care-safety-now", "care-ledger", "care-strip", "care-prepare-screen", "care-phase-before"]) expect(html, id).not.toContain(`data-testid="${id}"`);
  });
  it("every current address still opens its home: the query addresses keep the builder", () => {
    expect(renderToStaticMarkup(<CareRoute />)).toContain('data-testid="care-home"');
    for (const q of ["appointment=s1", "intake=slp", "notice=n1"]) {
      h.query = q;
      expect(renderToStaticMarkup(<CareRoute />), q).toContain('data-testid="the-builder"');
    }
  });
  it("a pending 'prepare a visit' prefill (Safety, Screening, Coach, Appointments, Reports) opens the builder that consumes it", () => {
    h.prefill = { reason: "x" };
    const html = renderToStaticMarkup(<CareRoute />);
    expect(html).toContain('data-testid="the-builder"');
    expect(html).not.toContain('data-testid="care-home"');
  });
});

describe("H18 speech between visits on the speech therapist's screen", () => {
  // CARE-04: the desk Before view ends at From their side; one compact row opens
  // Care › Speech therapist › Home practice, which holds the cards and the clip coach.
  it.each(["en", "he"] as const)("%s: the desk Before view has one home-practice row and no practice parts", (lang) => {
    h.locale = lang;
    const html = renderToStaticMarkup(<CareHome />);
    const c = careR2Copy(lang);
    expect(html.match(/data-testid="care-practice-row"/g)).toHaveLength(1);
    expect(html).toContain('data-state="set"');
    for (const id of ["care-home-cards", "care-home-none", "care-clip-coach", "home-program-entry"]) expect(html, id).not.toContain(`data-testid="${id}"`);
    const main = html.slice(html.indexOf('class="c2-main"'), html.lastIndexOf('class="c2-side"'));
    expect(main.lastIndexOf('data-testid="care-practice-row"')).toBeGreaterThan(main.indexOf('data-testid="care-from"'));
    expect(c.practice.row("x", 2)).toMatch(/2/);
  });
  it("with no sheet the row offers to add one", () => {
    h.cols.programs = [];
    const html = renderToStaticMarkup(<CareHome />);
    expect(html).toContain('data-state="none"');
    expect(html).toContain(careR2Copy("en").practice.add);
  });
  it("three daily cards with Tried it, the sheet's words kept and the photo discarded (D4), counts that feed the visit screen", () => {
    h.query = "view=practice&who=slp";
    const html = renderToStaticMarkup(<CareHome />);
    expect(html).toContain('data-testid="care-practice"');
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain(careR2Copy("en").practice.notTherapy.replace(/'/g, "&#x27;"));
    expect(html).toContain('data-testid="care-home-fix"');
    const c = careR2Copy("en");
    expect(html.match(/data-testid="care-home-card"/g)).toHaveLength(3);
    expect(html).toContain('data-testid="care-home-d4"');
    expect(html).toContain(c.home.d4);
    expect(html).toContain('data-testid="care-clip-coach"');
    expect(html).toContain(c.clip.privacy);
  });
  // H18 fix: voice_processing also opens Speech Coach's cloud recognizer, so the
  // clip coach never grants it in one tap — disclosure, tick, then the button.
  it.each(["en", "he"] as const)("%s: the clip consent shows uses/stores/controls and the button cannot grant without the tick", async (lang) => {
    h.locale = lang;
    const c = careR2Copy(lang).clip;
    const unticked = renderToStaticMarkup(<ClipConsent name="Dylan" checked={false} busy={false} onCheck={() => {}} onAllow={() => {}} />);
    for (const line of [...c.consentUses, c.consentStores, c.consentControls]) expect(unticked).toContain(line.replace(/'/g, "&#x27;"));
    expect(unticked).toContain(translate(lang, "prac.speech.voiceConsent.checkbox", { name: "Dylan" }).replace(/'/g, "&#x27;"));
    expect(unticked).toMatch(/<button[^>]*disabled=""[^>]*data-testid="care-clip-allow"/);
    const ticked = renderToStaticMarkup(<ClipConsent name="Dylan" checked busy={false} onCheck={() => {}} onAllow={() => {}} />);
    expect(ticked).not.toMatch(/<button[^>]*disabled=""[^>]*data-testid="care-clip-allow"/);
    const grant = vi.fn(async () => {});
    expect(await grantClipConsent(false, grant)).toBe(false);
    expect(grant).not.toHaveBeenCalled();
    expect(await grantClipConsent(true, grant)).toBe(true);
    expect(grant).toHaveBeenCalledTimes(1);
  });
});

describe("H34 after the visit", () => {
  // CARE-05: in Care the sheet flow is photo or paste → check the words → three cards,
  // the profession preset from the chosen person, a styled control and the D4 note.
  it.each(["en", "he"] as const)("%s: adding the home sheet opens Care's three-step flow, without 'Who gave it?'", (lang) => {
    h.locale = lang; h.cols.programs = []; h.query = "view=practice&who=slp&sheet=add";
    const html = renderToStaticMarkup(<CareHome />);
    const c = careR2Copy(lang).practice;
    expect(html).toContain('data-testid="care-sheet-flow"');
    expect(html).toContain('data-variant="care"');
    for (const step of c.steps) expect(html).toContain(step);
    expect(html).not.toContain('data-testid="home-program-profession"');
    expect(html).toContain('data-testid="home-source-d4"');
    expect(html).toContain(c.d4Note);
    expect(html).toMatch(/<input id="home-source-file" type="file"[^>]*class="sr-only"/);
  });
  it("a visit that just happened with no outcome opens After with the outcome form in the parent's words", () => {
    h.cols.appointments = [{ id: "s0", who: "", role: "", profession: "slp", when: "", whenIso: at(-1), mode: "", status: "done" }];
    h.cols.apptFollowUps = [];
    const html = renderToStaticMarkup(<CareHome />);
    expect(html).toContain('data-testid="care-outcome-form"');
    expect(html).toContain(careR2Copy("en").outcome.label);
    expect(html).toContain('data-testid="care-card-update"');
  });
  it("a kept outcome shows each step waiting for a yes, the first one filled", () => {
    h.cols.appointments = [{ id: "s0", who: "", role: "", profession: "slp", when: "", whenIso: at(-1), mode: "", status: "done" }];
    h.cols.apptFollowUps = [{ id: "f", apptId: "s0", note: "Good visit.", createdAt: at(-1), outcome: { summary: "Good visit.", recs: ["Snack game, daily", "Notice two-word asks"], at: at(-1), steps: [
      { id: "a", place: "practice", text: "Snack game, daily", state: "open" }, { id: "b", place: "record", text: "Notice two-word asks", state: "open" }, { id: "c", place: "plan", text: "Next visit", state: "approved" }] } }];
    const html = renderToStaticMarkup(<CareHome />);
    expect(html).toContain('data-testid="care-outcome"');
    expect(html.match(/data-testid="care-step-approve"/g)).toHaveLength(2);
    expect(html.match(/data-testid="care-step-undo"/g)).toHaveLength(1);
    expect(html).toContain("“Good visit.”");
  });
});

describe("H35 the ledger", () => {
  it("every row says its kind; previewed is the state, never a row", async () => {
    const { appendLedger } = await import("../../../lib/care/shareLedger");
    appendLedger("c-syn", { kind: "shown", at: at(-5), endAt: at(-5), who: "slp", what: "visit-screen", lines: 3 });
    appendLedger("c-syn", { kind: "sent", at: at(-3), who: "teacher", what: "brief", how: "share" });
    const html = renderToStaticMarkup(<CareHome />);
    expect(html.match(/data-testid="care-ledger-row"/g)).toHaveLength(2);
    expect(html).toContain('data-kind="shown"');
    expect(html).toContain('data-kind="sent"');
    expect(html).toContain(careR2Copy("en").ledger.live(0));
  });
});
