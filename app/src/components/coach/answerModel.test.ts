/**
 * H01 — the pure model behind Arbor's answer (answerModel.ts), its safe
 * defaults for the gated parts, and the guards around the new render:
 *  - the answer kind from existing fields only (right_now ONLY on the
 *    server-governed seed; a step always leads when there is one);
 *  - at most four sections and three steps; Right now leads with Say this
 *    and carries no explanation header;
 *  - at most three buttons, exactly one filled at index 0, Save last, every
 *    button names where it lands; a gated slot is omitted, never substituted;
 *  - the header inks hold 4.5:1 on paper and on their own wash;
 *  - CLINICAL FIREWALL: the calm safety line is ink, never pink/red, never
 *    "SOS"; colours name kinds, never a grade; no digit-percent anywhere;
 *  - every answer.* string exists in EN and HE, Hebrew carries no Latin.
 */
import React from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CoachContract } from "../../types";
import { en, he, translate } from "../../lib/i18n";
import CoachAnswerCards from "./CoachAnswerCards";
import {
  ANSWER_MAX_BUTTONS, ANSWER_MAX_SECTIONS, ANSWER_MAX_STEPS, answerButtons, answerKindOf, answerPlan, clockMinutes, cutAtWord,
  daysLabel, defaultRoutineDays, nextReminderAt, reminderToIcs, routineNameFrom, saveTitleFrom, visitQuestionLines, ANSWER_MAX_VISIT_QUESTIONS,
} from "./answerModel";

const base = (over: Partial<CoachContract> = {}): CoachContract => ({
  text: "It looks like leaving the house is the hard switch.", riskLevel: "low", ageBand: "", domains: [],
  nonDiagnosticHypotheses: [], todayPlan: ["Step one.", "Step two.", "Step three.", "Step four."], parentScript: "Two more minutes, then shoes.",
  observe: ["Whether the song helps."], avoid: [], escalateIf: ["If leaving stays this hard for weeks, tell his teacher."],
  memoryProposals: [], frameRouting: { aim: "", twoAxes: "", story: "", shadow: "", marriage: "", shepherd: "" },
  handoffNotes: { teacher: "", professional: "" }, ...over,
});
const DOC = { documentType: "", keyPoints: [], questionsForProfessional: ["What does the group practise?"], handoffNote: "Bring the daycare note.", suggestedMemory: [] };

describe("answerKindOf — deterministic, from existing fields (the gated safe default)", () => {
  it("right_now only on the server-governed seed", () => {
    expect(answerKindOf(base({ governedEscalation: "Call if anyone is hurt." }))).toBe("right_now");
    // NEGATIVE: an urgent risk level alone is not Right now (free-typed urgency is gated: G-EVAL + G-CLIN)
    expect(answerKindOf(base({ riskLevel: "high" }))).toBe("try");
    expect(answerKindOf(base({ governedEscalation: "   " }))).toBe("try");
  });
  it("care when the action IS the visit: questions or a professional note, and no step", () => {
    expect(answerKindOf(base({ todayPlan: [], document: DOC }))).toBe("care");
    expect(answerKindOf(base({ todayPlan: [], handoffNotes: { teacher: "", professional: "Ask about sleep." } }))).toBe("care");
    // a step always leads when there is one
    expect(answerKindOf(base({ document: DOC }))).toBe("try");
    // a declined file's document never counts
    expect(answerKindOf(base({ todayPlan: [], observe: [], document: DOC, fileDeclined: true }))).toBe("try");
  });
  it("understand when there is nothing to try and something to notice; otherwise try (Play falls back here)", () => {
    expect(answerKindOf(base({ todayPlan: [] }))).toBe("understand");
    expect(answerKindOf(base({ todayPlan: [], observe: [] }))).toBe("try");
    expect(answerKindOf(base())).toBe("try");
  });
});

describe("answerPlan — at most four headers, three steps, Right now leads with Say this", () => {
  it("try: explain → do → say → ask; three steps lead, the fourth waits", () => {
    const plan = answerPlan(base());
    expect(plan.sections.map((s) => s.role)).toEqual(["explain", "do", "say", "ask"]);
    expect(plan.sections.map((s) => s.headerKey)).toEqual(["answer.h.explain", "answer.h.try", "coach.cards.sayThis", "answer.h.whenToAsk"]);
    const steps = plan.sections[1];
    expect(steps.role === "do" && steps.items).toEqual(["Step one.", "Step two.", "Step three."]);
    expect(plan.remainder.moreSteps).toEqual(["Step four."]);
    expect(plan.remainder.observe).toEqual(["Whether the song helps."]);
  });
  // polish 2 Dec (T-Answer-Phone): Right now reads Do now first, then Say this.
  it("right_now: do (Do now) → say → ask (If it gets worse), no explanation header; its prose stays in context", () => {
    const plan = answerPlan(base({ governedEscalation: "GOVERNED LINE", escalateIf: [] }));
    expect(plan.kind).toBe("right_now");
    expect(plan.sections.map((s) => s.role)).toEqual(["do", "say", "ask"]);
    expect(plan.sections[0].headerKey).toBe("answer.h.doNow");
    expect(plan.sections[2].headerKey).toBe("answer.h.worse");
    const ask = plan.sections[2];
    expect(ask.role === "ask" && ask.lines).toEqual(["GOVERNED LINE"]);
    expect(plan.remainder.context).toBe(base().text);
  });
  it("prominent: the escalation lives under the safety line, never repeated as a section", () => {
    const plan = answerPlan(base({ riskLevel: "moderate" }), { prominent: true });
    expect(plan.sections.some((s) => s.role === "ask")).toBe(false);
  });
  it("understand: What to notice; care: What to ask and What to bring", () => {
    const understand = answerPlan(base({ todayPlan: [] }));
    expect(understand.sections.map((s) => s.headerKey)).toEqual(["answer.h.explain", "answer.h.notice", "coach.cards.sayThis", "answer.h.whenToAsk"]);
    expect(understand.remainder.observe).toEqual([]);
    const care = answerPlan(base({ todayPlan: [], escalateIf: [], document: DOC }));
    expect(care.sections.map((s) => s.headerKey)).toEqual(["answer.h.explain", "answer.h.ask", "coach.cards.sayThis", "answer.h.bring"]);
    expect(care.remainder.documentQuestionsShown).toBe(true);
    expect(care.remainder.documentNoteShown).toBe(true);
  });
  it("never more than four sections or three steps, for any combination", () => {
    for (const over of [{}, { todayPlan: [] }, { governedEscalation: "G" }, { todayPlan: [], document: DOC }, { text: "", parentScript: "" }] as Partial<CoachContract>[]) {
      const plan = answerPlan(base({ todayPlan: Array.from({ length: 9 }, (_, i) => `S${i}`), ...over }));
      expect(plan.sections.length).toBeLessThanOrEqual(ANSWER_MAX_SECTIONS);
      for (const s of plan.sections) if (s.role === "do") expect(s.items.length).toBeLessThanOrEqual(ANSWER_MAX_STEPS);
      // empty sections are omitted
      for (const s of plan.sections) expect(JSON.stringify(s)).not.toMatch(/"items":\[\]|"text":""|"lines":\[\]/);
    }
  });
});

describe("answerButtons — ≤3, one filled at index 0, Save last, each names where it lands", () => {
  const cases: [string, CoachContract, Parameters<typeof answerButtons>[2], string[]][] = [
    // polish 2 Dec (T-Answer-Phone): Read it to me · Calm timer · Save; Keep the moment
    // only when nothing in the answer can be saved.
    ["right_now", base({ governedEscalation: "G" }), { speech: true, keepMoment: true }, ["read", "calm", "save"]],
    ["right_now", base({ governedEscalation: "G", todayPlan: [], observe: [], parentScript: "" }), { speech: true, keepMoment: true }, ["calm", "keepMoment"]],
    ["try", base(), {}, ["routine", "remind", "save"]],
    ["understand", base({ todayPlan: [] }), {}, ["askVisit", "save"]],
    ["care", base({ todayPlan: [], document: DOC }), { appointment: true }, ["visitNotes", "calendar", "save"]],
  ];
  for (const [kind, contract, caps, ids] of cases) {
    it(`${kind}: ${ids.join(" · ")}`, () => {
      const buttons = answerButtons(answerKindOf(contract), contract, caps);
      expect(buttons.map((b) => b.id)).toEqual(ids);
      expect(buttons.length).toBeLessThanOrEqual(ANSWER_MAX_BUTTONS);
      expect(buttons.filter((b) => b.primary)).toHaveLength(1);
      expect(buttons[0].primary).toBe(true);
      if (ids.includes("save")) expect(buttons.at(-1)!.id).toBe("save");
      for (const b of buttons) for (const lang of ["en", "he"] as const) {
        expect(translate(lang, b.labelKey), b.labelKey).not.toBe(b.labelKey);
        expect(translate(lang, b.landsKey), b.landsKey).not.toBe(b.landsKey);
      }
    });
  }
  it("a gated or missing capability omits its slot and never substitutes one", () => {
    // Watch for this (portrait, G-CLIN) is never offered: Understand shows two.
    expect(answerButtons("understand", base({ todayPlan: [] })).map((b) => b.id)).not.toContain("watch");
    // no dated visit → no calendar; nothing moves into its place
    expect(answerButtons("care", base({ todayPlan: [], document: DOC }), { appointment: false }).map((b) => b.id)).toEqual(["visitNotes", "save"]);
    // no speech → Read is omitted and the next slot becomes the filled one
    const noSpeech = answerButtons("right_now", base({ governedEscalation: "G" }), { speech: false, keepMoment: true });
    expect(noSpeech.map((b) => b.id)).toEqual(["calm", "save"]);
    expect(noSpeech[0].primary).toBe(true);
    // nothing to save → no Save
    expect(answerButtons("try", base({ todayPlan: [], observe: [], parentScript: "" })).map((b) => b.id)).toEqual([]);
  });
});

describe("prefill helpers", () => {
  it("cut at a word, never mid-word, without trailing punctuation", () => {
    expect(cutAtWord("Give a two-minute heads-up before shoes go on.", 32)).toBe("Give a two-minute heads-up");
    expect(routineNameFrom(["", "Sing the song."])).toBe("Sing the song");
    expect(saveTitleFrom("  **What should** I try?  ", "x")).toBe("What should I try");
    expect(saveTitleFrom("", "Fallback line.")).toBe("Fallback line");
  });
  it("school days follow the locale (Sun–Thu in Hebrew, Mon–Fri in English) and read as a range", () => {
    expect(defaultRoutineDays("he")).toEqual([0, 1, 2, 3, 4]);
    expect(defaultRoutineDays("en")).toEqual([1, 2, 3, 4, 5]);
    const t = (lang: "en" | "he") => (k: string, v?: Record<string, string | number>) => translate(lang, k, v).replace(/[⁨⁩]/g, "");
    expect(daysLabel([1, 2, 3, 4, 5], "en", t("en"))).toBe("Mon to Fri");
    expect(daysLabel([0, 1, 2, 3, 4], "he", t("he"))).toBe("ראשון עד חמישי");
    expect(daysLabel([0, 1, 2, 3, 4, 5, 6], "en", t("en"))).toBe("Every day");
    expect(daysLabel([1, 3], "en", t("en"))).toBe("Mon, Wed");
  });
  it("Remind me: tomorrow 07:25 by default; with a routine time, five minutes before the next routine day", () => {
    const now = new Date(2026, 11, 2, 9, 0).getTime(); // Wed
    const plain = nextReminderAt(now, null);
    expect([plain.getDate(), plain.getHours(), plain.getMinutes()]).toEqual([3, 7, 25]);
    const sched = nextReminderAt(now, { days: [5], time: "07:30" }); // Fri
    expect([sched.getDay(), sched.getHours(), sched.getMinutes()]).toEqual([5, 7, 25]);
    expect(clockMinutes("24:00")).toBeNull();
  });
  it("the reminder file is one event with an alert, nothing else", () => {
    const file = reminderToIcs({ what: "Heads-up, then shoes", atMs: Date.UTC(2026, 11, 3, 5, 25), nowMs: Date.UTC(2026, 11, 2), id: "r1" });
    expect(file.content).toContain("DTSTART:20261203T052500Z");
    expect(file.content).toContain("BEGIN:VALARM");
    expect(file.content.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(file.content.endsWith("\r\n")).toBe(true);
  });
  it("RFC 5545 §3.3.11: semicolons, commas and backslashes in the text are escaped", () => {
    const file = reminderToIcs({ what: "Heads-up; shoes, then \\ go", atMs: Date.UTC(2026, 11, 3, 5, 25), nowMs: Date.UTC(2026, 11, 2), id: "r2" });
    expect(file.content).toContain("SUMMARY:Heads-up\\; shoes\\, then \\\\ go");
    // negative control: no bare semicolon survives in the text value
    expect(/SUMMARY:[^\r]*[^\\];/.test(file.content)).toBe(false);
  });
  it("the visit form's lines become one Care question each (bullets dropped, blanks out, capped)", () => {
    expect(visitQuestionLines("- When it starts.\n\n•  What helps?\n  ")).toEqual(["When it starts.", "What helps?"]);
    expect(visitQuestionLines(Array.from({ length: 9 }, (_, i) => `- q${i}`).join("\n"))).toHaveLength(ANSWER_MAX_VISIT_QUESTIONS);
    expect(visitQuestionLines(" - \n")).toEqual([]);
  });
});

/* ── contrast: the four header inks on paper and on their own wash ───────── */
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lum = (h: string) => { const [r, g, b] = hex(h).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const ds = readFileSync(path.resolve(__dirname, "../../design/ds.css"), "utf8");
const index = readFileSync(path.resolve(__dirname, "../../index.css"), "utf8");
const tokenHex = (name: string): string => {
  const m = new RegExp(`${name}:\\s*([^;]+);`).exec(ds) ?? new RegExp(`${name}:\\s*([^;]+);`).exec(index);
  expect(m, name).toBeTruthy();
  const v = m![1].trim();
  const alias = /^var\((--[\w-]+)\)$/.exec(v);
  return alias ? tokenHex(alias[1]) : v.replace(/\s*\/\*.*$/, "");
};

describe("the header families hold 4.5:1 (CR-01), categorical colour only", () => {
  for (const role of ["explain", "do", "say", "ask"]) {
    it(`${role}: ink on paper, on white and on its own wash`, () => {
      const ink = tokenHex(`--arbor-a-${role}`);
      const wash = tokenHex(`--arbor-a-${role}-w`);
      for (const bg of ["#ffffff", tokenHex("--arbor-paper"), wash]) expect(ratio(ink, bg), `${role} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    });
  }
  it("the filled step number and the filled button carry the on-accent label at 4.5:1", () => {
    expect(ratio("#ffffff", tokenHex("--arbor-a-do"))).toBeGreaterThanOrEqual(4.5);
    expect(ratio("#ffffff", tokenHex("--arbor-clay"))).toBeGreaterThanOrEqual(4.5);
    expect(ratio("#ffffff", tokenHex("--arbor-k-plan"))).toBeGreaterThanOrEqual(4.5);
  });
  it("NEGATIVE CONTROL: a too-light ink fails the same arithmetic", () => {
    expect(ratio("#5fb3ac", "#ffffff")).toBeLessThan(4.5);
  });
});

/* ── clinical firewall on the new render ─────────────────────────────────── */
const css = readFileSync(path.resolve(__dirname, "coachReport.css"), "utf8");
const rule = (selector: string) => new RegExp(`${selector.replace(/[.[\]()]/g, "\\$&")} \\{([^}]*)\\}`).exec(css)?.[1] ?? "";

describe("CLINICAL FIREWALL — the calm safety line and the answer carry no verdict", () => {
  const urgent = (lang: "en" | "he") => renderToStaticMarkup(React.createElement(CoachAnswerCards, { contract: base({ riskLevel: "high" }), lang, onAddToHandoff: () => {} }));
  for (const lang of ["en", "he"] as const) {
    it(`[${lang}] the safety line leads, in ink, with the way to Safety; no pink, red or SOS`, () => {
      const html = urgent(lang);
      const at = html.indexOf('data-testid="coach-report-urgent-help"');
      expect(at).toBeGreaterThan(-1);
      expect(at).toBeLessThan(html.indexOf('data-testid="answer-about"'));
      expect(at).toBeLessThan(html.indexOf('data-testid="say-this"'));
      const block = html.slice(html.lastIndexOf("<section", at), html.indexOf("</section>", at));
      expect(block).toContain(translate(lang, "answer.safety.line").replace(/'/g, "&#x27;"));
      expect(block).toContain('href="#/safety"');
      expect(block).not.toMatch(/pink|red|\bSOS\b|warning/i);
      expect(html).not.toMatch(/\d+\s?%/);
    });
  }
  it("the safety line's CSS is ink on a quiet well, never a verdict colour", () => {
    for (const sel of [".answer-safety", ".answer-safety__line", ".answer-safety__open", ".answer-safety__icon"]) {
      const body = rule(sel);
      expect(body, sel).toBeTruthy();
      expect(body, sel).not.toMatch(/pink|red|peach|yellow|--arbor-k-hard|#[0-9a-f]{3,8}/i);
    }
    expect(rule(".answer-safety")).toContain("color: var(--arbor-ink)");
    // NEGATIVE CONTROL: the old panel's pink ink is what this rejects
    expect("border: 1px solid var(--arbor-pink-ink)").toMatch(/pink/);
  });
  it("green means only 'a step tried'; no header, step or button takes a verdict colour", () => {
    for (const sel of [".answer-step__n", ".answer-step__n.is-first", ".answer-btn", ".answer-btn.is-primary", ".answer-sec__hd"]) {
      expect(rule(sel), sel).not.toMatch(/pink|red|peach|yellow|green|--arbor-k-hard/);
    }
    expect(rule(".answer-step__n.is-tried")).toContain("var(--arbor-k-plan)");
  });
  it("motion stays off under reduced motion: the breathing ring animates only with no-preference", () => {
    const at = css.indexOf("animation: answer-breathe");
    expect(at).toBeGreaterThan(-1);
    const media = css.lastIndexOf("@media (prefers-reduced-motion: no-preference) {", at);
    expect(media).toBeGreaterThan(-1);
    // the animation sits inside that block: no closing of the block in between at depth 0
    const between = css.slice(media, at);
    expect((between.match(/\{/g) ?? []).length - (between.match(/\}/g) ?? []).length).toBeGreaterThanOrEqual(1);
    expect(css.match(/animation:/g)?.length).toBe(1);
  });
  it("touch floors: steps, buttons, day chips, Open Safety and See them reach 44 px", () => {
    expect(rule(".answer-step__row")).toContain("min-block-size: var(--touch-min)");
    expect(rule(".answer-btn")).toMatch(/min-block-size: 46px/);
    expect(rule(".answer-day")).toMatch(/inline-size: 44px; block-size: 44px/);
    expect(rule(".answer-safety__open")).toContain("min-block-size: var(--touch-min)");
    expect(rule(".answer-about__see")).toContain("min-block-size: var(--touch-min)");
  });
});

describe("answer.* strings: EN and HE, Hebrew without Latin", () => {
  const keys = Object.keys(en).filter((k) => k.startsWith("answer."));
  it("every key exists in both dictionaries with the same placeholders", () => {
    expect(keys.length).toBeGreaterThan(80);
    for (const key of keys) {
      expect(he[key], key).toBeTruthy();
      const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      expect(holes(he[key]), key).toEqual(holes(en[key]));
    }
    for (const key of Object.keys(he).filter((k) => k.startsWith("answer."))) expect(en[key], key).toBeTruthy();
  });
  it("Hebrew values carry no Latin letters outside placeholders", () => {
    for (const key of keys) expect(he[key].replace(/\{\w+\}/g, ""), key).not.toMatch(/[A-Za-z]/);
  });
  it("Make it a routine never says Schedule, Set reminder or Automate (DS-Words)", () => {
    for (const key of keys) expect(en[key], key).not.toMatch(/\bSchedule\b|Set reminder|Automate/);
  });
});

describe("H01 · the Hebrew answer reads in Hebrew, mirrored", () => {
  it("headers, buttons-free history render and the about line are Hebrew, the article is rtl", () => {
    const html = renderToStaticMarkup(React.createElement(CoachAnswerCards, { contract: base({ domains: ["social_development"] as CoachContract["domains"] }), lang: "he", childFirstName: "דילן", onAddToHandoff: () => {} }));
    expect(html).toContain('dir="rtl"');
    for (const key of ["answer.h.explain", "answer.h.try", "answer.h.whenToAsk", "coach.cards.sayThis", "answer.sources.see"]) expect(html, key).toContain(translate("he", key));
    expect(html).toContain("ארבור, על");
    for (const english of ["What's going on", "What&#x27;s going on", "Try this", "When to ask someone", "See them"]) expect(html).not.toContain(english);
    // history renders carry no buttons (only a settled answer with a host gets them)
    expect(html).not.toContain('data-testid="coach-answer-buttons"');
  });
});

describe("H01 · Arriving: one header while the words stream (critic r1)", () => {
  it("the live answer shows only \"What's going on\" — no later header is promised, so nothing jumps when it settles", async () => {
    const { AnswerLive } = await import("./AnswerParts");
    for (const lang of ["en", "he"] as const) {
      const html = renderToStaticMarkup(React.createElement(AnswerLive, { text: "Leaving the house is the hard switch.", lang }));
      expect(html).toContain(translate(lang, "answer.h.explain").replace(/'/g, "&#x27;"));
      for (const key of ["answer.h.try", "coach.cards.sayThis", "answer.h.whenToAsk"]) expect(html, key).not.toContain(translate(lang, key));
      expect(html).not.toContain("data-answer-rail");
      expect(html).not.toContain('data-testid="coach-answer-buttons"');
    }
  });
});
