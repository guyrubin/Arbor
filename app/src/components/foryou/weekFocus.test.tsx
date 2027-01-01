/**
 * S9 · For you (AB-ForYou-D / AB-ForYou-Phone) — one week focus, short topic names, the read,
 * the brief's row, next for you.
 *
 *  - FORYOU-01: the week's ONE focus is the page being tried, else the newest saved page, else
 *    the open family question; the brief is drawn only from reads that match it, and with no
 *    match there is no brief (never an unrelated one).
 *  - FORYOU-02: the read is at most two sentences, built from short topic names (never the raw
 *    question), with dated chips and "Open your <topic> page"; parent-only, never a verdict.
 *  - FORYOU-03: every saved page has a short, parent-editable name (derived, no model) and a
 *    palette colour; renaming never touches the question.
 *  - FORYOU-06: next-for-you rows carry a day tile and a calendar action (.ics on the web).
 * Invented, synthetic examples only.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { InsightRecord } from "../../types";
import { LEARN_CARDS } from "../../learn/learnCards";
import { EMPTY_JOURNEY, journeyOf, recolorTopic, renameTopic, tryIt } from "../../lib/playbookJourney";
import { FOR_YOU_WEEK_COPY } from "./forYouWeekCopy";
import { deriveTopic, focusBriefPick, topicInSentence, topicOf, weekFocus, TOPIC_COLORS } from "./weekFocus";

const harness = vi.hoisted(() => ({ lang: "en" as "en" | "he", rows: [] as InsightRecord[] }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate: tr } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ uiLang: harness.lang, aiLang: harness.lang, t: (k: string, v?: Record<string, string | number>) => tr(harness.lang, k, v) }) };
});
vi.mock("../../context/ArborContext", () => ({
  useArbor: () => ({ savedAnswers: harness.rows, unsaveAnswer: vi.fn(), restoreSavedAnswer: vi.fn(), updateSavedAnswerJourney: vi.fn(), seedCoach: vi.fn(), childProfile: { id: "kid", name: "Noa" } }),
}));

import { NextForYou, WeekRead, dayTile, nextItemIcs, weekReadText, weekSignals } from "./ForYouWeek";
import YourPlaybook from "./YourPlaybook";

const DROP = "Drop-off at kindergarten is hard, he cries for twenty minutes at the door";
const row = (id: string, title: string, createdAt: string, extra: Partial<InsightRecord> = {}): InsightRecord => ({
  id, kind: "saved-answer", dateKey: createdAt.slice(0, 10), createdAt, lang: "en", title,
  lines: [{ field: "todayPlan", text: "One hug, one wave, then go." }, { field: "parentScript", text: "I love you. I'll be back after lunch." }],
  ...extra,
});
const NOW = new Date(2026, 11, 4, 17, 0);
const signalsFor = (rows: InsightRecord[], lang: "en" | "he" = "en", familyTopic: { title: string; createdAt?: string } | null = null) =>
  weekSignals({ now: NOW, savedAnswers: rows, behaviorLogs: [], actionPlans: [], program: null, familyTopic, lang });

afterEach(() => { harness.lang = "en"; harness.rows = []; });

describe("FORYOU-03 · the short topic name and its colour", () => {
  it("derives a short name from the parent's question, in either language, with no model", () => {
    expect(deriveTopic(DROP, "en")).toBe("Goodbyes at kindergarten");
    expect(deriveTopic(DROP, "he")).toBe("פרידות בגן");
    expect(deriveTopic("Leaving the house in the morning", "en")).toBe("Mornings out the door");
    expect(deriveTopic("הוא מתעורר בלילה ולא נרדם", "he")).toBe("שינה והשכבה");
    // an unknown moment: its first clause, at most five words, never the whole sentence
    const name = deriveTopic("Grandma's visits are tense, nobody knows what to say or do", "en");
    expect(name).toBe("Grandma's visits");
    expect(deriveTopic("", "en")).toBe("Your page");
  });
  it("the parent's own name and colour win; renaming never touches the question; empty restores the derived name", () => {
    const r = row("p1", DROP, "2026-11-30T08:00:00Z");
    let j = renameTopic(EMPTY_JOURNEY, "  The door  ");
    j = recolorTopic(j, "teal");
    const named = { ...r, journey: j };
    expect(topicOf(named, "en")).toMatchObject({ name: "The door", own: true, color: "teal" });
    expect(named.title).toBe(DROP);
    expect(topicOf({ ...r, journey: renameTopic(j, "   ") }, "en")).toMatchObject({ name: "Goodbyes at kindergarten", own: false, color: "teal" });
    // stored values survive the row's JSON round trip and a bad colour falls back to the palette
    expect(journeyOf({ journey: JSON.parse(JSON.stringify(j)) })).toMatchObject({ topic: "The door", color: "teal" });
    expect(journeyOf({ journey: { ...j, color: "red" as never } }).color).toBeUndefined();
    // a try keeps the page's name and colour
    expect(tryIt(j, "x", NOW)).toMatchObject({ topic: "The door", color: "teal" });
  });
  it("default colours follow the page's place, so neighbours differ", () => {
    const rows = [row("a", "Bedtime", "2026-11-01T08:00:00Z"), row("b", DROP, "2026-11-02T08:00:00Z")];
    expect(topicOf(rows[0], "en", rows).color).toBe(TOPIC_COLORS[0]);
    expect(topicOf(rows[1], "en", rows).color).toBe(TOPIC_COLORS[1]);
  });
  it("English mid-sentence: a derived name reads in lower case, the parent's own name never changes", () => {
    expect(topicInSentence({ name: "Goodbyes at kindergarten", own: false }, "en")).toBe("goodbyes at kindergarten");
    expect(topicInSentence({ name: "Grandma Noa", own: true }, "en")).toBe("“Grandma Noa”");
    expect(topicInSentence({ name: "Grandma Noa", own: true }, "he")).toBe("Grandma Noa");
  });

  for (const lang of ["en", "he"] as const) {
    it(`[${lang}] the playbook shows the name in a coloured pill and the list with a dot; Rename opens the editor`, () => {
      harness.lang = lang;
      harness.rows = [row("p1", DROP, "2026-11-30T08:00:00Z", { journey: { ...EMPTY_JOURNEY, color: "rose" } })];
      const html = renderToStaticMarkup(<YourPlaybook />);
      const name = deriveTopic(DROP, lang);
      expect(html).toContain(`data-testid="playbook-topic">${name}</h2>`);
      expect(html).toContain('class="fyb-dot"');
      expect(html).toContain('data-color="rose"');
      expect(html).toContain("--fyb-c:var(--arbor-domain-feelings)");
      expect(html).toContain('data-testid="playbook-rename"');
      expect(html).toContain(`<span class="lbl">${FOR_YOU_WEEK_COPY[lang].topicRename}</span>`);
      // the raw question is the parent's words, kept apart from the name
      expect(html).toContain(`“${DROP}”`);
      // "<partner> sees it" is only for a shared page; no page is shared here
      expect(html).not.toMatch(/sees it|רואה את/);
    });
  }
});

describe("FORYOU-01 · one focus for the week", () => {
  const saved = row("s1", "Bedtime", "2026-12-01T08:00:00Z");
  const tried = row("t1", DROP, "2026-11-20T08:00:00Z", { journey: tryIt(EMPTY_JOURNEY, "One hug, one wave, then go.", new Date(2026, 11, 2)) });
  it("the page being tried leads, then the newest saved page, then the open family question", () => {
    expect(weekFocus({ savedAnswers: [saved, tried], lang: "en" })).toMatchObject({ source: "trying", row: { id: "t1" } });
    expect(weekFocus({ savedAnswers: [saved], lang: "en", familyTopic: { title: "Bath time is a battle" } })).toMatchObject({ source: "saved", row: { id: "s1" } });
    expect(weekFocus({ savedAnswers: [], lang: "en", familyTopic: { title: "Bath time is a battle" } })).toMatchObject({ source: "question", row: null, topic: { name: "Bath time" } });
    expect(weekFocus({ savedAnswers: [], lang: "en" })).toBeNull();
  });
  it("the brief matches the focus; with no matching read there is no brief", () => {
    const signals = { ageYears: 3, focusDomain: null };
    const opts = { childId: "kid", dayKey: "2026-12-04" };
    const goodbye = focusBriefPick(LEARN_CARDS, signals, opts, weekFocus({ savedAnswers: [tried], lang: "en" }));
    expect(goodbye?.card.id).toBe("separation-anxiety");
    expect(goodbye?.fromTopic).toBe(true);
    const sleep = focusBriefPick(LEARN_CARDS, signals, opts, weekFocus({ savedAnswers: [saved], lang: "en" }));
    expect(sleep?.card.concerns ?? []).toContain("sleep");
    expect(focusBriefPick(LEARN_CARDS, signals, opts, weekFocus({ savedAnswers: [], lang: "en", familyTopic: { title: "Zebra kite accordion" } }))).toBeNull();
    // no focus → today's pick as before
    expect(focusBriefPick(LEARN_CARDS, signals, opts, null)).not.toBeNull();
    // "Not this brief" (-1) moves the brief to the next matching read when there is one
    const next = focusBriefPick(LEARN_CARDS, { ...signals, helpfulness: { "separation-anxiety": -1 } }, opts, weekFocus({ savedAnswers: [tried], lang: "en" }));
    expect(next?.card.id).not.toBe("separation-anxiety");
  });
});

describe("FORYOU-02 · Arbor's read: two sentences from short names, dated chips", () => {
  // The date formatter includes a year outside the current calendar year.
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); });
  afterEach(() => { vi.useRealTimers(); });
  const eased = row("m1", "Leaving the house in the morning", "2026-11-10T08:00:00Z", {
    journey: { ...EMPTY_JOURNEY, attempts: [{ id: "a", text: "Train song first.", startedAt: "2026-11-15T08:00:00Z", endsOn: "2026-11-29", reflection: "easier", reflectedAt: "2026-11-29T19:00:00Z", decision: "keep", decidedAt: "2026-11-29T19:00:00Z" }] },
  });
  const goodbye = (id: string, at: string) => row(id, DROP, at);
  for (const lang of ["en", "he"] as const) {
    it(`[${lang}] what eased, what is saved about the focus, then "so this week is about"; no raw question`, () => {
      const c = FOR_YOU_WEEK_COPY[lang];
      const rows = [eased, goodbye("g1", "2026-11-29T08:00:00Z"), goodbye("g2", "2026-12-01T08:00:00Z"), goodbye("g3", "2026-12-03T08:00:00Z")];
      const s = signalsFor(rows, lang);
      expect(s.weekFocus?.row?.id).toBe("g3");
      expect(s.savesAbout).toBe(3);
      const text = weekReadText(s, c, lang)!;
      expect(text).not.toContain(DROP);
      expect(text).not.toContain("Leaving the house");
      expect(text.split(/[.!?](\s|$)/).filter((x) => x && x.trim()).length).toBeLessThanOrEqual(2);
      const focus = lang === "en" ? "goodbyes at kindergarten" : "פרידות בגן";
      expect(text).toContain(c.readAbout(focus));
      expect(text).toContain(c.clauseSaves(3, focus));
      expect(text.startsWith(lang === "en" ? "Mornings out the door went easier" : c.clauseEased("בקרים ויציאה מהבית"))).toBe(true);
      // never a verdict about the child
      expect(text).not.toMatch(/\d\s?%|score|behind|on track|delay/i);
      harness.lang = lang;
      const html = renderToStaticMarkup(<WeekRead c={c} name="Noa" signals={s} lang={lang} onOpenBook={() => {}} onNotThisBrief={() => {}} />);
      expect(html).toContain(c.chipSaves(3, focus));
      expect(html).toContain(c.chipSaid(c.reflectWords.easier.toLocaleLowerCase(), lang === "en" ? "Sun 29 Nov" : ""));
      expect(html).toContain(c.readOpenPage(focus));
      expect(html).toContain(c.readNever);
    });
  }
  it("a try in progress is named with its Sunday, and the chip is dated", () => {
    const t = row("t1", DROP, "2026-11-20T08:00:00Z", { journey: tryIt(EMPTY_JOURNEY, "One hug, one wave, then go.", new Date(2026, 11, 2)) });
    const s = signalsFor([t]);
    const c = FOR_YOU_WEEK_COPY.en;
    expect(weekReadText(s, c, "en")).toBe(`${c.readJoin("You're trying one thing for goodbyes at kindergarten until Sun 13 Dec", null)} ${c.readAbout("goodbyes at kindergarten")}`);
    const html = renderToStaticMarkup(<WeekRead c={c} name="Noa" signals={s} onOpenBook={() => {}} />);
    expect(html).toContain(c.chipTry("Sun 13 Dec"));
  });
  it("'Not this one' lives in the 'Not quite right?' menu (FORYOU-05)", () => {
    const c = FOR_YOU_WEEK_COPY.en;
    const html = renderToStaticMarkup(<WeekRead c={c} name="Noa" signals={signalsFor([])} onOpenBook={() => {}} onNotThisBrief={() => {}} />);
    expect(html).toContain(c.readNotRight);
  });
});

describe("FORYOU-06 · next for you: day tile and calendar action", () => {
  const day = new Date(2026, 10, 17);
  it("the tile reads the board's short day in both languages", () => {
    expect(dayTile(day, "en")).toBe("Tue 17");
    expect(dayTile(day, "he")).toMatch(/^[א-ת]׳ 17$/);
  });
  it("an all-day .ics for the item's own day", () => {
    const ics = nextItemIcs({ day, kind: "Course · or in the car", title: "Build a short, consistent goodbye ritual" }, new Date(Date.UTC(2026, 10, 16, 9)));
    expect(ics).toContain("DTSTART;VALUE=DATE:20261117");
    expect(ics).toContain("DTEND;VALUE=DATE:20261118");
    expect(ics).toContain("SUMMARY:Build a short\\, consistent goodbye ritual");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
  });
  for (const lang of ["en", "he"] as const) {
    it(`[${lang}] each row: lilac day tile, purple kind, bold title, a 44 px calendar button`, () => {
      const c = FOR_YOU_WEEK_COPY[lang];
      const html = renderToStaticMarkup(<NextForYou c={c} lang={lang} items={[{ day, kind: c.nextCourse, title: "Lesson", go: () => {} }]} />);
      expect(html).toContain(`class="day"`);
      expect(html).toContain(`>${dayTile(day, lang)}</span>`);
      expect(html).toContain('data-testid="foryou-next-cal"');
      expect(html).toContain('aria-pressed="false"');
      expect(html).toContain("calendar_month");
    });
  }
});
