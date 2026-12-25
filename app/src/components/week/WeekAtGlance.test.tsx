import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { verdictTextTokens } from "../../../scripts/capture/verdict-tokens.mjs";

/* H14 — Now › Week, the family half (AB-Week-D). Invented, synthetic family only. */

const state = vi.hoisted(() => ({ lang: "en" as "en" | "he", fw: null as unknown }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => translate(state.lang, k, v), uiLang: state.lang }) };
});
vi.mock("../../lib/analytics", () => ({ track: () => undefined }));
vi.mock("../../context/AuthContext", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "c1", name: "Dylan" } }) }));
vi.mock("../../context/ProfileContext", () => ({ useProfileOptional: () => null }));
vi.mock("./useFamilyWeek", () => ({ useFamilyWeek: () => state.fw }));

import WeekAtGlance from "./WeekAtGlance";
import WeekPillBadge from "./WeekPillBadge";
import { WEEK_COPY } from "./weekCopy";
import { familyWeek, type WeekChildInput } from "../../lib/week/weekAtGlance";
import { createDate, takeIt, type FamilyPlanAdult } from "../../lib/familyPlan/model";
import type { ChildProfile } from "../../types";

const NOW = new Date(2026, 10, 18, 10, 30);
const WEEK_START = new Date(2026, 10, 16).getTime();
const ISO = "2026-11-10T09:00:00.000Z";
const ME: FamilyPlanAdult = { uid: "local-sandbox", role: "owner", email: null };
const CO: FamilyPlanAdult = { uid: "co", role: "co_parent", email: "yoav@example.test" };

function fw(children: WeekChildInput[]) {
  const model = familyWeek({ children, now: NOW, weekStartMs: WEEK_START, meUid: "local-sandbox" });
  const profiles = children.map((c) => ({ id: c.id, name: c.name }) as ChildProfile);
  return { model, children: profiles, planOf: () => null, meUid: "local-sandbox", now: NOW };
}
const kid = (o: Partial<WeekChildInput> & { id: string; name: string }): WeekChildInput => ({
  active: false, plan: [], appointments: [], logs: [], practiceAts: [], routines: [], readAts: [], notesToCheck: 0, ...o,
});
const FAMILY = () => [
  kid({
    id: "c1", name: "Dylan", active: true,
    plan: [
      takeIt(createDate({ id: "f1", kind: "deadline", title: "Trip form", date: "2026-11-19", time: "08:00", origin: "manual" }, "me", ISO), ME, ISO),
      createDate({ id: "f2", kind: "event", title: "Early pickup", date: "2026-11-24", time: "13:00", origin: "manual" }, "me", ISO),
      takeIt(createDate({ id: "f3", kind: "event", title: "Group visit", date: "2026-11-19", time: "11:30", origin: "manual" }, "me", ISO), CO, ISO),
    ],
    logs: [{ id: "l1", timestamp: new Date(2026, 10, 17, 9).toISOString(), words: "the bath song" }],
    notesToCheck: 1,
  }),
  kid({ id: "c2", name: "Leni", logs: [{ id: "l2", timestamp: new Date(2026, 10, 17, 18).toISOString(), words: "the sock" }] }),
];

const render = (lang: "en" | "he", children = FAMILY()) => {
  state.lang = lang;
  state.fw = fw(children);
  return renderToStaticMarkup(<WeekAtGlance />);
};
const text = (html: string) => html.replace(/<span class="msr[^"]*"[^>]*>[a-z0-9_]+<\/span>/g, " ").replace(/<[^>]+>/g, " ").replace(/&[#\w]+;/g, " ").replace(/\s+/g, " ");

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); });
afterEach(() => { vi.useRealTimers(); });

describe("H14 · Now › Week at a glance", () => {
  for (const lang of ["en", "he"] as const) {
    const c = WEEK_COPY[lang];
    // NOW-06 (AB-Week-D): every place follows the pair, and the week ends there (no children section);
    // the child's full report hangs off the My child card.
    it(`${lang}: one h1, the range, needs you then coming up, the brief, every place — and nothing after`, () => {
      const html = render(lang);
      expect(html.match(/<h1\b/g)).toHaveLength(1);
      expect(html).toContain(c.title.week[0]);
      const order = ["week-eyebrow", "week-needs", "week-coming", "week-brief", "week-places", "week-report-link"].map((id) => html.indexOf(`data-testid="${id}"`));
      expect(order.every((i) => i > 0)).toBe(true);
      expect([...order].sort((a, b) => a - b)).toEqual(order);
      expect(html).toContain(c.needsTitle);
      expect(html).not.toContain('data-testid="week-children"');
      expect(html).not.toContain('data-testid="week-child-line"');
      // AB-Week-D: the five place cards stand level; the child's full report closes the section
      // under them (after the last card), never stretching the My child card's column.
      expect(html.indexOf('data-testid="week-report-link"')).toBeGreaterThan(html.indexOf('data-place="foryou"'));
      expect(html).not.toContain("wk14-tilewrap");
      expect(html.match(/data-testid="week-place"/g)).toHaveLength(5);
      expect(html).toContain('aria-pressed="true"');
    });

    it(`${lang}: NOW-05 / A2-03 the shell's scope chip is the one marker: the page draws no family chip; on the phone the shell header carries PLACE › VIEW too`, () => {
      const desk = render(lang);
      expect(desk).not.toContain('data-testid="week-family"');
      expect(desk).toContain('data-testid="week-eyebrow"');
      state.fw = fw(FAMILY());
      const phone = renderToStaticMarkup(<WeekAtGlance phone />);
      expect(phone).not.toContain('data-testid="week-family"');
      const eyebrow = phone.match(/data-testid="week-eyebrow"[^>]*>([^<]*)</)![1];
      expect(eyebrow).not.toContain("›");
      expect(eyebrow.trim().length).toBeGreaterThan(0);
      expect(phone.match(/<h1\b/g)).toHaveLength(1);
    });

    it(`${lang}: one filled button in the queue (its first row); every control is a 44 px control`, () => {
      const html = render(lang);
      const acts = [...html.matchAll(/<button[^>]*data-testid="week-need-act"[^>]*>/g)].map((m) => m[0]);
      expect(acts.length).toBeGreaterThanOrEqual(3);
      expect(acts.filter((a) => a.includes(" primary"))).toHaveLength(1);
      expect(acts[0]).toContain(" primary");
      expect(html).not.toContain("data-primary-move");
    });

    it(`${lang}: counts, never a grade — no percent, no verdict token, no score`, () => {
      const html = text(render(lang));
      expect(html).not.toMatch(/%|\bscore\b|ציון/i);
      expect(verdictTextTokens(html.split(/(?<=[.:])\s/))).toBe(0);
    });
  }

  it("the queue: my form this week (Mark done), a date nobody has (I'll take it), notes to check (Review)", () => {
    const html = render("en");
    const kinds = [...html.matchAll(/data-testid="week-need" data-kind="([a-z]+)"/g)].map((m) => m[1]);
    expect(kinds).toEqual(["deadline", "nobody", "notes"]);
    expect(text(html)).toContain("Trip form");
    expect(text(html)).toContain("Mark done");
    expect(text(html)).toContain("I’ll take it");
    expect(text(html)).toContain("3 open");
  });

  it("coming up names who takes each date; an adult-less date reads Nobody yet", () => {
    const html = render("en");
    const who = [...html.matchAll(/data-who="([a-z]+)"[^>]*>([^<]*)</g)].map((m) => [m[1], m[2]]);
    expect(who).toEqual([["adult", "You"], ["adult", "Yoav"], ["nobody", "Nobody yet"]]);
    expect(text(html)).toContain("No family dates or visits to review for Leni.");
    expect(text(html)).toContain("One date in the next two weeks still needs an adult.");
  });

  it("an empty family week says so in words", () => {
    const html = render("en", [kid({ id: "c1", name: "Dylan", active: true })]);
    expect(html).toContain('data-testid="week-needs-empty"');
    expect(html).toContain('data-testid="week-coming-empty"');
    expect(text(html)).toContain(WEEK_COPY.en.briefNoDates);
    expect(text(html)).toContain(WEEK_COPY.en.coverageNone);
  });

  it("Hebrew: the page reads in Hebrew and isolates the Latin names", () => {
    const html = render("he");
    expect(text(html)).toContain("השבוע שלכם,");
    expect(html).toContain("⁨Dylan⁩");
  });
});

describe("V16 · the first decision", () => {
  for (const lang of ["en", "he"] as const) {
    it(`${lang}: one group, three notes, an explicit action before a brief with no dates`, () => {
      const html = render(lang, [kid({ id: "c1", name: "Noa", active: true, notesToCheck: 3 })]);
      const c = WEEK_COPY[lang];
      expect(html).toContain(c.openN(1));
      expect(html).toContain(c.reviewNotes(3));
      expect(html.indexOf(c.reviewNotes(3))).toBeLessThan(html.indexOf(c.briefNoDates));
      expect(html).toContain('aria-describedby="week-need-0"');
      expect(html).toContain("Noa");
      const badge = renderToStaticMarkup(<WeekPillBadge />);
      expect(badge).toContain('aria-hidden="true">1</span>');
      expect(badge).toContain(lang === "he" ? "פריט אחד לבדיקה" : "One item to review");
      render(lang, [kid({ id: "c1", name: "Noa", active: true })]);
      expect(renderToStaticMarkup(<WeekPillBadge />)).toBe("");
    });
    it(`${lang}: a practice day uses the singular, an unconfirmed ledger never renders a false zero`, () => {
      const html = render(lang, [kid({ id: "c1", name: "Noa", active: true, practiceAts: [new Date(2026, 10, 17, 16).toISOString()] })]);
      expect(html).toContain(WEEK_COPY[lang].practiceOne.week);
      state.fw = { ...fw(FAMILY()), practicesConfirmed: false };
      const care = renderToStaticMarkup(<WeekAtGlance />).split('data-place="care"')[1].split('</button>')[0];
      expect(care).toContain(WEEK_COPY[lang].practiceUnknown);
      expect(care).not.toContain('class="wk14-tile-n"');
    });
  }
});

describe("25 Dec · the week as a picture of seven days", () => {
  for (const lang of ["en", "he"] as const) {
    it(`${lang}: seven days from today, each date on its own day, named for a screen reader; no control and no count of a child`, () => {
      const html = render(lang);
      const seven = html.slice(html.indexOf('data-testid="week-seven"'), html.indexOf('data-testid="week-needs"'));
      expect([...seven.matchAll(/data-testid="week-day" data-count="(\d)"/g)].map((m) => Number(m[1]))).toEqual([0, 2, 0, 0, 0, 0, 1]);
      expect(seven).toContain(WEEK_COPY[lang].today);
      expect(seven).not.toContain("<button");
      expect(seven.match(/class="wk14-d-mark open"/g)).toHaveLength(1);
      expect(text(seven)).toMatch(/Trip form[\s\S]*Group visit/);
    });
  }
  it("while the dates are being read, a day never says nothing is planned", () => {
    state.lang = "en";
    state.fw = { ...fw([kid({ id: "c1", name: "Dylan", active: true })]), planLoaded: false };
    expect(renderToStaticMarkup(<WeekAtGlance />)).not.toContain("nothing planned");
    expect(render("en", [kid({ id: "c1", name: "Dylan", active: true })])).toContain("nothing planned");
  });
});
