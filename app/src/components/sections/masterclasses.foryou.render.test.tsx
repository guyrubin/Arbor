/**
 * H22 (Arbor 2.0 R2, AB-ForYou-D / AB-ForYou-Phone) — For you is a place with two
 * tabs: This week (Arbor's read, the brief with sources, a drafted script, your
 * path, a private check-in) and Your playbook; no generic library. This file was
 * the v10.1 hub's render test; its courses-by-area, Library-door, ritual-door and
 * guide assertions were changed deliberately to the H22 design (below).
 *
 * For you, the parent (v10.1, N-ForYou-D/M) — the hub, rendered in EN and HE
 * at both compositions, reading the markup a parent's browser would get.
 *
 * Kept from v3 EXTRA-FORYOU (rewritten for the v10 composition, never dropped):
 *  · "Picked for your question" shows only when the open family question moved
 *    the pick, and the question is quoted bidi-isolated, in the parent's ink;
 *  · the hero CTA opens today's read; one primary move; at most three
 *    top-level modules (the More to read tail is demoted, the rail behind ONE
 *    disclosure);
 *  · "Courses by area": registry areas, one control per area with aria-pressed,
 *    plain integer counts that add up to the courses on the page;
 *  · the family-ritual door ("Family formation") and the Library door;
 *  · no percentage anywhere in the visible text.
 * New in v10:
 *  · one <h1> (the pick's title); the guide's four stops match the four
 *    numbered sections, the same names and order on a phone and a desk;
 *  · Your programs: the running program as stepping stones (one stone per
 *    week, this week ringed), or the two programs to choose from;
 *  · no "Worth knowing" note on For you; short reads live in the Library.
 * Child, question and enrolment are invented examples.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { translate } from "../../lib/i18n";
import { makeFamilyTopic, type FamilyTopic } from "../../lib/familyTopics";
import { LEARN_CARDS } from "../../learn/learnCards";
import { topicBoost } from "../../learn/learnLibrary";
import { topicWords } from "../../learn/topicMatch";
import { DOMAIN_IDS, domainName, type DomainId } from "../../lib/domains/registry";
import { FOR_YOU_WEEK_COPY } from "../foryou/forYouWeekCopy";
import { parentHelpLine, weekId } from "../foryou/ForYouWeek";
import { TALK_TOGETHER } from "../../content/programs";

const DAY = 86_400_000;
const CHILD_ID = "child-foryou";
const harness = vi.hoisted(() => ({
  locale: "en" as "en" | "he",
  topic: null as FamilyTopic | null,
  birthDate: "",
  composition: "desk" as "desk" | "phone",
  programs: [] as unknown[],
  saved: [] as unknown[],
  hash: "",
}));

vi.mock("../../context/ArborContext", () => ({
  useArborOptional: () => null,
  useArbor: () => ({
    childProfile: { id: "child-foryou", name: "Mika", birthDate: harness.birthDate },
    behaviorLogs: [],
    savedLearnIds: [],
    requestLearnRead: () => {},
    setActiveTab: () => {},
    activeFamilyTopic: harness.topic,
    savedAnswers: harness.saved,
    actionPlans: [],
    seedCoach: () => {},
  }),
}));
vi.mock("../../context/LanguageContext", () => ({
  useLanguage: () => ({
    uiLang: harness.locale,
    aiLang: harness.locale,
    t: (key: string, vars?: Record<string, string | number>) => translate(harness.locale, key, vars),
  }),
}));
vi.mock("../../hooks/useDevScore", () => ({ useDevScore: () => ({ focusDomain: null, domains: [] }) }));
vi.mock("../../hooks/useChildCollection", () => ({ useChildCollection: () => ({ items: harness.programs, loaded: true, upsert: async () => {}, remove: async () => {} }) }));
vi.mock("../../design/useComposition", () => ({ useComposition: () => harness.composition }));
vi.mock("../../hooks/useHashQuery", () => ({ useHashQuery: () => new URLSearchParams(harness.hash), goToRoute: () => {} }));
vi.mock("./AcademyForYou", () => ({ default: () => null }));
vi.mock("./ScholarHubCard", () => ({ default: () => null }));
vi.mock("../ui/EvidenceChip", () => ({ EvidenceChip: () => null, default: () => null }));
vi.mock("../ui/SpeakButton", () => ({ SpeakButton: () => null, default: () => null }));
vi.mock("../trust/TrustLink", () => ({ TrustLink: () => <button type="button" data-testid="trust-link">How Arbor decides</button> }));
vi.mock("../../lib/celebrate", () => ({ celebrate: () => {} }));
vi.mock("../../lib/analytics", () => ({ track: () => {} }));
vi.mock("motion/react", () => ({ AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
  motion: new Proxy({}, { get: (_, tag: string) => ({ children, initial, animate, exit, transition, ...props }: any) => React.createElement(tag, props, children) }) }));

import Masterclasses from "./Masterclasses";

const QUESTION = {
  en: "How do we get through bedtime without a fight?",
  he: "איך עוברים את השינה בלי ריב?",
} as const;
/** Shares no word with any Learn read (asserted below, so the control is real). */
const UNRELATED = "Zebra kite accordion";

const ask = (title: string) => makeFamilyTopic({ id: "topic-foryou", childId: CHILD_ID, title });
const render = () => renderToStaticMarkup(<Masterclasses />);
const count = (html: string, re: RegExp) => (html.match(re) ?? []).length;
const visibleText = (html: string) => html.replace(/<[^>]+>/g, " ");
const esc = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
const region = (html: string, marker: string, close: string) => {
  const at = html.indexOf(marker);
  expect(at, `not rendered: ${marker}`).toBeGreaterThan(-1);
  const end = html.indexOf(close, at);
  expect(end, `unclosed: ${marker}`).toBeGreaterThan(at);
  return html.slice(html.lastIndexOf("<", at), end);
};
const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

beforeEach(() => {
  harness.locale = "en";
  harness.topic = null;
  harness.composition = "desk";
  harness.programs = [];
  harness.saved = [];
  harness.hash = "";
  harness.birthDate = new Date(Date.now() - Math.round(4.5 * 365.25) * DAY).toISOString().slice(0, 10);
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("H22 · For you, this week: the brief keeps the pick and the open family question", () => {
  for (const locale of ["en", "he"] as const) {
    it(`${locale}: the brief says it was picked for the question and quotes it, bidi-isolated; Read opens it`, () => {
      harness.locale = locale;
      harness.topic = ask(QUESTION[locale]);
      const html = render();
      const tag = region(html, 'data-testid="academy-pick-topic"', "</b>");
      expect(tag).toContain(esc(translate(locale, "elev.learnCare.pick.topicTag")));
      expect(html).toContain(`<bdi>${esc(QUESTION[locale])}</bdi>`);
      const cta = region(html, 'data-testid="academy-hero-cta"', "</button>");
      expect(cta).toContain('data-primary-move="open-todays-pick"');
      expect(cta).toContain(esc(FOR_YOU_WEEK_COPY[locale].read));
    });

    it(`${locale}: no question → no tag, no quote; an honest why-line instead`, () => {
      harness.locale = locale;
      harness.topic = null;
      const html = render();
      expect(html).not.toContain('data-testid="academy-pick-topic"');
      expect(html).toContain('data-testid="academy-pick-why"');
    });

    // S9 FORYOU-01 (deliberate change): the open question IS the week's focus when nothing is
    // saved. A question no read matches gets no brief at all: the page names the focus and says
    // there is no brief on it yet, never an unrelated read under it (and still no tag, no quote).
    it(`${locale}: a question no read matches → no brief, the focus named, no tag, no quote, no Read`, () => {
      harness.locale = locale;
      harness.topic = ask(UNRELATED);
      const html = render();
      const c = FOR_YOU_WEEK_COPY[locale];
      expect(html).not.toContain('data-testid="academy-pick-topic"');
      expect(html).not.toContain("<bdi>");
      expect(html).not.toContain('data-testid="academy-hero-cta"');
      expect(html).toContain('data-testid="foryou-brief-none"');
      const brief = region(html, 'data-testid="academy-hub-hero"', "</section>");
      expect(brief).toContain(esc(c.briefNoneOn(locale === "he" ? UNRELATED : "zebra kite accordion")));
      for (const card of LEARN_CARDS) expect(brief).not.toContain(esc(locale === "he" ? card.title.he : card.title.en));
      expect(topicWords(UNRELATED).length).toBeGreaterThan(0);
      for (const card of LEARN_CARDS) expect(topicBoost(card, UNRELATED)).toBe(0);
    });
  }
});

describe("H22 · the place: two tabs, one h1, one move, no generic library", () => {
  for (const locale of ["en", "he"] as const) for (const composition of ["desk", "phone"] as const) {
    it(`${locale} · ${composition}: "For you, this week", the two tabs, ≤3 modules, one primary, in order`, () => {
      harness.locale = locale;
      harness.composition = composition;
      const html = render();
      const c = FOR_YOU_WEEK_COPY[locale];
      expect(count(html, /<h1\b/g)).toBe(1);
      expect(region(html, "<h1", "</h1>")).toContain(esc(c.h1Week));
      expect(count(html, /data-primary-move=/g)).toBe(1);
      expect(count(html, /\bdata-module="/g)).toBeLessThanOrEqual(3);
      const tabs = region(html, 'data-testid="foryou-views"', "</div>");
      expect(tabs).toContain(`aria-pressed="true">${esc(c.tabWeek)}`);
      expect(tabs).toContain(esc(c.tabBook));
      const order = ['data-testid="academy-hub-hero"', 'data-testid="foryou-week-read"', 'data-testid="foryou-checkin"', 'data-testid="foryou-next"', 'data-testid="foryou-shelf"', 'data-testid="foryou-script"', 'data-testid="foryou-path"'].map((m) => html.indexOf(m));
      expect(order.every((i) => i > -1), JSON.stringify(order)).toBe(true);
      expect([...order].sort((a, b) => a - b)).toEqual(order);
      // No generic library: no courses-by-area, no Library door, no ritual door, no guide.
      for (const gone of ["academy-by-area", "academy-courses", "academy-library-open", "academy-family-door", "academy-rail", "ds-guide"]) expect(html, gone).not.toContain(gone);
      expect(visibleText(html)).not.toMatch(/\d\s?%/);
      expect(html).toContain(esc(c.readNever));
      // The coach shows only with the guided tier.
      expect(html).not.toContain('data-testid="foryou-coach"');
    });
  }

  it("the brief names its sources: the shelf's documents plus Arbor's summary, marked as such", () => {
    const html = render();
    expect(html).toMatch(/>\d sources</);
    expect(html).toContain(esc(FOR_YOU_WEEK_COPY.en.askAbout));
  });

  it("Arbor's read is the parent's own week: empty, it says how it starts; with a kept answer it counts it", () => {
    let html = render();
    expect(html).toContain(esc(FOR_YOU_WEEK_COPY.en.readEmpty));
    harness.saved = [{ id: "saved-answer-1", kind: "saved-answer", dateKey: "x", createdAt: new Date(Date.now() - DAY).toISOString(), title: "Goodbyes at the door",
      lines: [{ field: "parentScript", text: "I love you. I'll be back after lunch." }] }];
    html = render();
    // S9 FORYOU-02 (deliberate change): the read is built from the page's SHORT topic name, not
    // the raw question, and ends on the week's focus; at most two sentences.
    const c = FOR_YOU_WEEK_COPY.en;
    const read = region(html, 'data-testid="foryou-week-read"', "</section>");
    expect(read).toContain(esc(`${c.readJoin("You saved a page about goodbyes", null)} ${c.readAbout("goodbyes")}`));
    expect(read).not.toContain("Goodbyes at the door");
    expect(read).toContain(esc(c.readOpenPage("goodbyes")));
    expect(html).toContain(esc(c.readNotRight));
    // The brief follows the same focus (a read about goodbyes), and says why.
    const brief = region(html, 'data-testid="academy-hub-hero"', "</section>");
    expect(brief).toContain('data-why="focus"');
    expect(brief).toContain(esc("Separation anxiety"));
    // The script card uses the parent's kept "Say this" line, nothing else.
    const script = region(html, 'data-testid="foryou-script"', "</section>");
    expect(script).toContain(esc("I love you. I'll be back after lunch."));
    expect(script).toContain(esc(FOR_YOU_WEEK_COPY.en.scriptNever));
  });

  it("the check-in is private: three answers, saved only on this device, never a score", () => {
    const html = render();
    const box = region(html, 'data-testid="foryou-checkin"', "</section>");
    for (const m of ["ok", "stretched", "help"] as const) expect(box).toContain(esc(FOR_YOU_WEEK_COPY.en.moods[m]));
    expect(box).toContain(esc(FOR_YOU_WEEK_COPY.en.checkNote));
  });

  // H22 (fix): "I need help" puts a parent line on screen, a tel: link with
  // its number, before Safety (whose fold opens on the child's crisis card and
  // folds the full directory). No disclosure stands between the parent and it.
  for (const locale of ["en", "he"] as const) {
    it(`${locale}: "I need help" shows a parent line to call, number visible, ahead of the Safety door`, () => {
      harness.locale = locale;
      const week = weekId(new Date());
      vi.stubGlobal("localStorage", {
        getItem: (k: string) => (k === "arbor.forYou.checkin" ? JSON.stringify({ week, mood: "help", at: new Date().toISOString() }) : null),
        setItem: () => {}, removeItem: () => {},
      });
      const html = render();
      const box = region(html, 'data-testid="foryou-checkin"', "</section>");
      expect(box).not.toContain("<details");
      const line = parentHelpLine(locale);
      const call = region(box, 'data-testid="foryou-checkin-call"', "</a>");
      expect(call).toContain(`href="tel:${line.entry.tel}"`);
      expect(visibleText(call)).toContain(line.entry.number);
      // The call is the help state's first control and its one filled button;
      // the Safety door follows it, outlined.
      const firstControl = box.search(/<(a|button)\b[^>]*(href="tel:|data-testid="foryou-checkin-safety")/);
      expect(box.indexOf('data-testid="foryou-checkin-call"')).toBeGreaterThan(-1);
      expect(box.slice(firstControl)).toMatch(/^<a\b[^>]*href="tel:/);
      expect(box.indexOf('data-testid="foryou-checkin-call"')).toBeLessThan(box.indexOf('data-testid="foryou-checkin-safety"'));
      expect(region(box, 'data-testid="foryou-checkin-safety"', ">")).not.toMatch(/\bpri\b/);
      expect(count(box, /class="fyw-btn pri/g)).toBe(1);
      // Nothing for the child here: Safety's "Say this to {name}" script is not in the check-in.
      expect(box).not.toContain("safety-crisis-script");
      if (locale === "he") {
        expect(line.entry.id).toBe("il_eran");
        expect(box).not.toContain('data-testid="foryou-checkin-find"');
      } else {
        // An unknown market has no talk line of its own: the emergency number,
        // with the by-country finder beside it (never another country's line).
        expect(line).toMatchObject({ emergency: true, entry: { id: "eu_112" } });
        const find = region(box, 'data-testid="foryou-checkin-find"', "</a>");
        expect(find).toContain('href="https://findahelpline.com"');
        expect(find).toContain(esc(FOR_YOU_WEEK_COPY.en.helpFind));
      }
    });
  }

  it("?view=playbook: the same h1 says your playbook and the playbook renders", () => {
    harness.hash = "view=playbook";
    const html = render();
    expect(count(html, /<h1\b/g)).toBe(1);
    expect(region(html, "<h1", "</h1>")).toContain(esc(FOR_YOU_WEEK_COPY.en.h1Book));
    expect(html).toContain('data-testid="your-playbook"');
    expect(html).not.toContain('data-testid="foryou-week-read"');
  });
});

describe("H22 · Your path: programs as stepping stones, counts never a grade", () => {
  for (const locale of ["en", "he"] as const) {
    it(`${locale}: a running program → its weeks as stones, this week ringed`, () => {
      harness.locale = locale;
      vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2026, 11, 1) });
      const start = new Date(Date.now() - 15 * DAY);
      harness.programs = [{
        id: `talk-together.${localDay(start)}`, programId: "talk-together", startedAt: localDay(start), enrolledAt: start.toISOString(),
        currentWeek: 3, status: "active", baseline: { childProxy: null, capturedAt: null }, updatedAt: start.toISOString(),
      }];
      const html = render();
      const path = region(html, 'data-testid="foryou-path"', "</section>");
      const weeks = TALK_TOGETHER.weeks.length;
      expect(count(path, /<span class="d">/g)).toBe(2);
      expect(count(path, /<span class="n">/g)).toBe(1);
      expect(path).toContain(esc(FOR_YOU_WEEK_COPY[locale].pathWeek(3, weeks)));
      expect(path).not.toMatch(/\d\s?%/);
    });
  }
  it("nothing started → one line and the door to Together › Programs", () => {
    const html = render();
    const path = region(html, 'data-testid="foryou-path"', "</section>");
    expect(path).toContain(esc(FOR_YOU_WEEK_COPY.en.pathEmpty));
    expect(path).toContain(esc(FOR_YOU_WEEK_COPY.en.pathOpenPrograms));
  });
});
