import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

/* Arbor 3.0 V15 lane E06 — the program page's run block (task-first, like
   the routine run board). The week and day come from the enrolment through
   the B-PROG-01 helpers, never a static value; paused and all-weeks-run read
   truthfully; a finished enrolment shows read-only on the quiet page; the
   page's existing writes (pause · resume · finish through programs.upsert)
   show "Saving…" at once and their receipt only after the write resolved.
   Synthetic data only. */

const state = vi.hoisted(() => ({ lang: "en" as "en" | "he" }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return {
    useLanguage: () => ({
      t: (k: string, v?: Record<string, string | number>) => translate(state.lang, k, v),
      uiLang: state.lang,
    }),
  };
});

import ProgramRunNow, { EnrolmentWriteLine, programRunFacts, trackEnrolmentWrite, type EnrolmentWrite } from "./ProgramRunNow";
import { ProgramPageView } from "./ProgramPage";
import { programPageModel, startablePrograms } from "../../lib/programPage";
import { enrolInProgram, finishEnrolment, pauseEnrolment, type ProgramEnrolment } from "../../lib/programs/enrolment";
import { translate } from "../../lib/i18n";
import { programById, programWeek } from "../../content/programs";

const INPUTS = { childId: "child-1", actionLoops: [], observations: [], sleepLogs: [] };
const NOW = new Date(2026, 9, 10, 12, 0, 0); // 10 Oct 2026, local noon
const enrol = (at: Date, programId = "talk-together"): ProgramEnrolment => {
  const r = enrolInProgram([], programId, at);
  if ("reason" in r) throw new Error(r.reason);
  return r.enrolment;
};
const decode = (html: string) => html.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
const text = (html: string) => decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const render = (enrolment: ProgramEnrolment, lang: "en" | "he" = "en", now = NOW, write: EnrolmentWrite | null = null) => {
  state.lang = lang;
  const model = programPageModel([enrolment], INPUTS, now, lang, "boy")!;
  return { model, html: renderToStaticMarkup(<ProgramRunNow model={model} now={now} gender="boy" write={write} />) };
};
const attr = (html: string, testId: string, name: string) => html.match(new RegExp(`data-testid="${testId}"[^>]*?${name}="([^"]+)"`))?.[1];

describe("V15 E06 — the run block reads the week from the enrolment", () => {
  it("two enrolments started on different dates show different weeks and days on the same clock", () => {
    const early = render(enrol(new Date(2026, 8, 9, 9)));   // 9 Sep → week 5, day 4
    const late = render(enrol(new Date(2026, 9, 6, 9)));    // 6 Oct → week 1, day 5
    expect(attr(early.html, "program-run-current", "data-week")).toBe("5");
    expect(attr(late.html, "program-run-current", "data-week")).toBe("1");
    expect(text(early.html)).toContain("Week 5 of 8 · day 4 of 7");
    expect(text(late.html)).toContain("Week 1 of 8 · day 5 of 7");
  });

  it("this week's practices are the program week's own ids; what follows is the next week's title", () => {
    const { model, html } = render(enrol(new Date(2026, 8, 9, 9)));
    const ids = programWeek(programById("talk-together")!, model.week)!.practices;
    const facts = programRunFacts(model, NOW, "en", "boy");
    expect(facts.practices.map((p) => p.id)).toEqual(ids.filter((id) => facts.practices.some((p) => p.id === id)));
    expect(facts.practices.length).toBeGreaterThan(0);
    for (const p of facts.practices) expect(html).toContain(`data-practice-id="${p.id}"`);
    expect(text(html)).toContain(`Next: week 6 · ${model.weekRows[5].title}`);
    // the run block comes before the week list on the page
    const page = renderToStaticMarkup(
      <ProgramPageView childName="Dylan" model={model} startable={[]} packetLine="" now={NOW} onBack={() => {}} onDoToday={() => {}} onResume={() => {}} onPause={() => {}} onFinish={() => {}} onEnrol={() => {}} />,
    );
    expect(page.indexOf('data-testid="program-run-current"')).toBeGreaterThan(-1);
    expect(page.indexOf('data-testid="program-run-current"')).toBeLessThan(page.indexOf('data-module="program-weeks"'));
    // still exactly one primary move
    expect(page.match(/data-primary-move=/g)).toHaveLength(1);
  });

  it("paused: the week frozen at the pause day, the pause date, no day count", () => {
    const paused = pauseEnrolment(enrol(new Date(2026, 8, 9, 9)), new Date(2026, 8, 20, 9)); // week 2
    const { html } = render(paused, "en", NOW);
    expect(attr(html, "program-run-current", "data-state")).toBe("paused");
    expect(attr(html, "program-run-current", "data-week")).toBe("2");
    expect(text(html)).toContain("Week 2 of 8 · paused on");
    expect(text(html)).not.toMatch(/day \d of 7/);
  });

  it("past the last week: says all weeks have run, stays open until the family finishes (the engine clamps; no auto-finish)", () => {
    const { html } = render(enrol(new Date(2026, 6, 1, 9)), "en", NOW); // 101 days in an 8-week program
    expect(attr(html, "program-run-current", "data-state")).toBe("all-weeks-run");
    expect(text(html)).toContain("All 8 weeks have run.");
    expect(text(html)).toContain("This is the last week of the program.");
  });

  it("done: the quiet page keeps its start flow and adds one read-only finished line", () => {
    state.lang = "en";
    const props = { childName: "Dylan", model: null, startable: startablePrograms(28, "en"), packetLine: "", now: NOW, onBack: () => {}, onDoToday: () => {}, onResume: () => {}, onPause: () => {}, onFinish: () => {}, onEnrol: () => {} };
    const before = renderToStaticMarkup(<ProgramPageView {...props} />);
    const after = renderToStaticMarkup(<ProgramPageView {...props} finished={{ program: "Talk Together", finishedAt: "2026-10-01T09:00:00.000Z" }} />);
    expect(after).toContain('data-testid="program-finished"');
    expect(text(after)).toMatch(/Finished Talk Together on/);
    const choices = (html: string) => html.slice(html.indexOf('data-module="program-choices"'));
    expect(choices(after)).toBe(choices(before));
    expect(finishEnrolment(enrol(new Date(2026, 8, 9, 9)), NOW).status).toBe("done");
  });
});

describe("V15 E06 — the existing writes report pending, then the receipt only after resolve", () => {
  it("pending at once; saved only after the owner's write resolved; failed after a rejection", async () => {
    let current: EnrolmentWrite | null = null;
    const set = (next: (prev: EnrolmentWrite | null) => EnrolmentWrite | null) => { current = next(current); };
    let resolve!: () => void;
    const write = vi.fn(() => new Promise<void>((r) => { resolve = r; }));
    const done = trackEnrolmentWrite(1, "pause", 5, write, set);
    expect(current).toMatchObject({ kind: "pause", status: "pending" });
    await Promise.resolve();
    expect(write).toHaveBeenCalledTimes(1);
    state.lang = "en";
    let html = renderToStaticMarkup(<EnrolmentWriteLine write={current} programName="Talk Together" />);
    expect(html).toContain('data-testid="program-run-pending"');
    expect(html).not.toContain('data-testid="program-run-receipt"');
    resolve();
    await done;
    expect(current).toMatchObject({ status: "saved" });
    html = renderToStaticMarkup(<EnrolmentWriteLine write={current} programName="Talk Together" />);
    expect(html).toContain('data-testid="program-run-receipt"');
    expect(text(html)).toContain("Paused in week 5.");

    await trackEnrolmentWrite(2, "resume", 5, () => Promise.reject(new Error("rules")), set);
    expect(current).toMatchObject({ id: 2, status: "failed" });
    html = renderToStaticMarkup(<EnrolmentWriteLine write={current} programName="Talk Together" />);
    expect(html).toContain('data-testid="program-run-failed"');
    expect(html).not.toContain('data-testid="program-run-receipt"');
  });

  it("a superseded write's late settle is ignored", async () => {
    let current: EnrolmentWrite | null = null;
    const set = (next: (prev: EnrolmentWrite | null) => EnrolmentWrite | null) => { current = next(current); };
    let resolveFirst!: () => void;
    const first = trackEnrolmentWrite(1, "pause", 3, () => new Promise<void>((r) => { resolveFirst = r; }), set);
    const second = trackEnrolmentWrite(2, "resume", 3, () => new Promise<void>(() => {}), set);
    await Promise.resolve();
    resolveFirst();
    await first;
    expect(current).toMatchObject({ id: 2, status: "pending" });
    void second;
  });

  it("the container's actions call only the existing owner write (programs.upsert of the engine's document)", () => {
    const s = readFileSync(path.resolve(__dirname, "./ProgramPage.tsx"), "utf8");
    // V15 CC-03: pause and resume are sets against the enrolment as stored (programs.transact),
    // a no-op when it is already in that state; finish keeps the upsert.
    expect(s).toContain("onPause={() => (model ? programs.transact(model.enrolment.id, (stored) => {");
    expect(s).toContain("const next = stored ? pauseEnrolment(stored, new Date()) : stored;");
    expect(s).toContain("return programs.transact(model.enrolment.id, (stored) => {");
    expect(s).toContain("const r = resumeEnrolmentSet(programs.items, stored, now);");
    expect(s).toContain("onFinish={() => (model ? programs.upsert(finishEnrolment(model.enrolment, new Date())) : undefined)}");
    const run = readFileSync(path.resolve(__dirname, "./ProgramRunNow.tsx"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(run).not.toMatch(/upsert|setDoc|useChildCollection|fetch\(/);
  });
});

describe("V15 E06 — EN and HE copy: counts, never verdicts", () => {
  const KEYS = ["today", "week", "weekPaused", "practices", "next", "last", "allWeeks", "pending", "saved.pause", "saved.resume", "saved.finish", "failed"].map((k) => `elev.program.run.${k}`).concat("elev.program.finished");
  const VERDICT_EN = /\b(great|good job|well done|behind|ahead|on track|off track|failing|excellent|poor|score|percent|percentile|delay|normal|abnormal|should)\b|%/i;
  const VERDICT_HE = /(מצוין|כל הכבוד|מפגר|מאחור|ציון|אחוז|תקין|לא תקין|עיכוב|צריך)/;
  it.each(["en", "he"] as const)("every run string exists and carries no verdict word (%s)", (lang) => {
    for (const k of KEYS) {
      const s = translate(lang, k, { n: 3, total: 8, d: 2, date: "x", program: "P", title: "T" });
      expect(s, k).not.toBe(k);
      expect(s, k).not.toMatch(lang === "en" ? VERDICT_EN : VERDICT_HE);
    }
  });

  it("Hebrew renders the run block in Hebrew", () => {
    const { html } = render(enrol(new Date(2026, 8, 9, 9)), "he");
    expect(text(html)).toContain("שבוע 5 מתוך 8 · יום 4 מתוך 7");
  });
});
