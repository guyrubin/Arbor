/**
 * H02 — Save under Arbor's answer lands in For you › Your playbook.
 *
 *  - the playbook renders the saved answers newest first, the parent's title
 *    and the exact lines kept, EN and HE, with Remove (Undo) and Ask about
 *    this; an empty playbook is one sentence;
 *  - a saved answer is Arbor's words saved FOR the parent, never a child
 *    record: it never reaches a prompt (the server reads kept-insight rows
 *    only), never becomes a thread row, and carries no incident or type label
 *    (save/reload stays neutral, B-ASKJB-48);
 *  - the `insights` collection is already registered (CHILD_SUBCOLLECTIONS),
 *    so export and erasure cover it with no new sink.
 */
import React from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { InsightRecord } from "../../types";
import { translate } from "../../lib/i18n";
import { projectKeptInsights } from "../../server/companionContext";
import { buildTimeline } from "../../lib/signalTimeline";
import { CHILD_SUBCOLLECTIONS } from "../../lib/childData";

const harness = vi.hoisted(() => ({ lang: "en" as "en" | "he", rows: [] as InsightRecord[] }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate: tr } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ uiLang: harness.lang, aiLang: harness.lang, t: (k: string, v?: Record<string, string | number>) => tr(harness.lang, k, v) }) };
});
vi.mock("../../context/ArborContext", () => ({
  useArbor: () => ({ savedAnswers: harness.rows, unsaveAnswer: vi.fn(), restoreSavedAnswer: vi.fn(), updateSavedAnswerJourney: vi.fn(), seedCoach: vi.fn(), childProfile: { id: "kid", name: "Noa" } }),
}));

import YourPlaybook from "./YourPlaybook";
import { deriveTopic } from "./weekFocus";

const saved = (id: string, title: string, createdAt: string): InsightRecord => ({
  id, kind: "saved-answer", dateKey: createdAt.slice(0, 10), createdAt, lang: "en", title,
  lines: [
    { field: "todayPlan", text: "Give a two-minute heads-up before shoes." },
    { field: "parentScript", text: "Two more minutes, then shoes." },
  ],
  answerKind: "try", promptKey: "coach_chat", promptVersion: "1.10.0",
});

afterEach(() => { harness.lang = "en"; harness.rows = []; });

describe("H02 · Your playbook", () => {
  for (const lang of ["en", "he"] as const) {
    // H22/H33 (Arbor 2.0 R2): the playbook lists the moments (one row per saved answer) and
    // opens ONE page at a time (the first, or ?sit=<id>): its lines, Remove and Ask live there.
    it(`[${lang}] lists the moments newest first; the open page carries the exact lines, Remove and Ask about this (44 px)`, () => {
      harness.lang = lang;
      harness.rows = [saved("saved-answer-2", "Leaving the house in the morning", "2026-12-02T08:00:00Z"), saved("saved-answer-1", "Bedtime", "2026-11-30T20:00:00Z")];
      const html = renderToStaticMarkup(<YourPlaybook />);
      expect(html).toContain('id="fy-playbook"');
      expect(html).toContain(`dir="${lang === "he" ? "rtl" : "ltr"}"`);
      expect(html).toContain(translate(lang, "answer.playbook.title"));
      // S9 FORYOU-03 (deliberate change): the list shows each page's SHORT topic name (derived, no
      // model, until the parent renames it); the raw question moves to the page's Your words.
      const list = html.slice(html.indexOf('class="fyb-sits"'), html.indexOf("</ul>", html.indexOf('class="fyb-sits"')));
      expect(list.indexOf(deriveTopic("Leaving the house in the morning", lang))).toBeGreaterThan(-1);
      expect(list.indexOf(deriveTopic("Leaving the house in the morning", lang))).toBeLessThan(list.indexOf(deriveTopic("Bedtime", lang)));
      expect(list).not.toContain("Leaving the house in the morning");
      expect(html).toContain("“Leaving the house in the morning”");
      expect(html.split('data-testid="playbook-item"').length - 1).toBe(2);
      expect(html.split('data-testid="playbook-page"').length - 1).toBe(1);
      // The open page shows its lines (as tools) and, the first time, offers the first line to try.
      expect(html).toContain("Give a two-minute heads-up before shoes.");
      expect(html).toContain(translate(lang, "answer.h.try"));
      expect(html).toContain(translate(lang, "coach.cards.sayThis"));
      expect(html.split('data-testid="playbook-remove"').length - 1).toBe(1);
      expect(html.split('data-testid="playbook-ask"').length - 1).toBe(1);
      expect(html).toContain(translate(lang, "answer.playbook.ask"));
      const css = readFileSync(path.resolve(__dirname, "foryou.css"), "utf8");
      expect(css).toMatch(/\.fy-playbook__btn \{[^}]*min-block-size: 44px/);
      // counts, never verdicts
      expect(html).not.toMatch(/\d+\s?%|score|behind|on track/i);
      if (lang === "he") for (const english of ["Your playbook", "Remove", "Ask about this", "Try it this week"]) expect(html).not.toContain(english);
    });

    it(`[${lang}] an empty playbook is one sentence`, () => {
      harness.lang = lang;
      const html = renderToStaticMarkup(<YourPlaybook />);
      expect(html).toContain('data-testid="your-playbook-empty"');
      expect(html).toContain(translate(lang, "answer.playbook.empty").replace(/'/g, "&#x27;"));
      expect(html).not.toContain('data-testid="playbook-item"');
    });
  }

  // H22 (Arbor 2.0 R2): the playbook is For you's second tab (#/masterclasses?view=playbook), not a block under More.
  it("For you mounts the playbook as its second tab (#/masterclasses?view=playbook)", () => {
    const src = readFileSync(path.resolve(__dirname, "../sections/Masterclasses.tsx"), "utf8");
    expect(src).toContain("<YourPlaybook />");
    expect(src).toContain('{view === "playbook" ? (');
    expect(src.indexOf('{view === "playbook" ? (')).toBeLessThan(src.indexOf("<YourPlaybook />"));
    const week = readFileSync(path.resolve(__dirname, "ForYouWeek.tsx"), "utf8");
    expect(week).toContain('q.get("view") === "playbook" ? "playbook" : "week"');
    const own = readFileSync(path.resolve(__dirname, "YourPlaybook.tsx"), "utf8");
    expect(own).toContain('view !== "playbook"');
    const actions = readFileSync(path.resolve(__dirname, "../coach/AnswerActions.tsx"), "utf8");
    expect(actions).toContain('href: "#/masterclasses?view=playbook"');
    // the visit questions land in the durable Care list (#/appointments)
    expect(actions).toContain('href: `#${routeHash("appointments")}`');
  });
});

describe("H02 · a saved answer stays Arbor's words for the parent (privacy, neutrality)", () => {
  it("never reaches the prompt: the server reads kept-insight rows only", () => {
    const rows = [saved("s1", "Mornings", "2026-12-02T08:00:00Z"), { id: "k1", kind: "kept-insight", dateKey: "2026-12-01", createdAt: "2026-12-01T08:00:00.000Z", text: "A kept line." }];
    const out = projectKeptInsights(rows);
    expect(out.map((r) => r.text)).toEqual(["A kept line."]);
    // NEGATIVE CONTROL: the same row relabelled kept-insight WOULD be read
    expect(projectKeptInsights([{ ...rows[0], kind: "kept-insight", text: "x", createdAt: "2026-12-02T08:00:00.000Z" }])).toHaveLength(1);
  });

  it("never becomes a thread row about the child", () => {
    expect(buildTimeline({ keptInsights: [saved("s1", "Mornings", "2026-12-02T08:00:00Z")] })).toHaveLength(0);
  });

  it("save/reload stays neutral (B-ASKJB-48): the row carries the title and lines only — no incident, type or risk label", () => {
    const row = saved("s1", "Mornings", "2026-12-02T08:00:00Z");
    const reloaded = JSON.parse(JSON.stringify(row)) as InsightRecord;
    expect(reloaded.lines).toEqual(row.lines);
    for (const banned of ["type", "behaviorType", "incident", "riskLevel", "domains", "nonDiagnosticHypotheses", "escalateIf", "avoid", "intensity", "severity"]) {
      expect(Object.keys(reloaded)).not.toContain(banned);
    }
    // the writer in ArborContext allow-lists the keepable fields
    const ctx = readFileSync(path.resolve(__dirname, "../../context/ArborContext.tsx"), "utf8");
    const writer = ctx.slice(ctx.indexOf("const saveAnswer = "), ctx.indexOf("const unsaveAnswer = "));
    expect(writer).toContain("KEEPABLE_CONTRACT_FIELDS");
    expect(writer).toContain('kind: "saved-answer"');
    expect(writer).toContain("insightsCol.upsert(row)");
    expect(writer).not.toMatch(/logsCol|behaviorLogs|riskLevel/);
  });

  it("the playbook's read window is wide (critic r1): the shared `insights` reader keeps 300 rows, not 60, and there is ONE reader", () => {
    const ctx = readFileSync(path.resolve(__dirname, "../../context/ArborContext.tsx"), "utf8");
    expect(ctx).toMatch(/const INSIGHTS_READ_WINDOW = 300;/);
    const reader = /useChildCollection<InsightRecord>\(childProfile\.id, "insights", \{([\s\S]{0,200}?)\}\);/.exec(ctx);
    expect(reader).toBeTruthy();
    expect(reader![1]).toContain("max: INSIGHTS_READ_WINDOW");
    expect(reader![1]).not.toContain("max: 60");
    // one reader: a second hook on the same collection would race the sandbox mirror
    expect(ctx.match(/useChildCollection<[^>]+>\(childProfile\.id, "insights"/g)).toHaveLength(1);
  });

  it("no new child-data purpose: the `insights` collection is already registered", () => {
    expect(CHILD_SUBCOLLECTIONS).toContain("insights");
    expect(CHILD_SUBCOLLECTIONS).toContain("actionPlans");
  });
});
