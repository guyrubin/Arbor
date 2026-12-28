/**
 * S6 — Arbor's answer as a place (T-Answer-D, T-Answer-System, T-Answer-States).
 * Static markup and shipped-source evidence for the card and its side:
 *  - what Arbor used, the non-diagnostic line and the AI line sit beside the
 *    card, after its buttons, never as a provenance footer under them;
 *  - "What each button makes" names each button's real destination (Remind me
 *    → Your calendar, never the lock screen);
 *  - only step 1 is 600 weight, no flag icon on the path, the helper line shows
 *    only once a step is tried;
 *  - the say-bubble has a round read-aloud button and no Copy row;
 *  - the card is e2 on a phone and e3 at the desk container size;
 *  - the receipt is the ink bar: white 14 px words, a mint tick and Undo, no Open;
 *  - the two follow-ups are the depth the card no longer opens.
 * Static markup cannot establish computed layout; the rendered captures do.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import CoachAnswerCards from "./CoachAnswerCards";
import { answerButtonsFor, type AnswerHost } from "./AnswerActions";
import { ANSWER_FOLLOW_PROMPTS, ANSWER_VIEW_COPY, answerViewCopy } from "./answerViewCopy";
import { translate } from "../../lib/i18n";
import type { CoachContract } from "../../types";

const css = readFileSync(resolve(__dirname, "coachReport.css"), "utf8");
const coachTab = readFileSync(resolve(__dirname, "../tabs/CoachTab.tsx"), "utf8");
const actionsSource = readFileSync(resolve(__dirname, "AnswerActions.tsx"), "utf8");

const contract = (over: Partial<CoachContract> = {}): CoachContract => ({
  text: "Moments like this are common at this age.", riskLevel: "low", ageBand: "3-4y", domains: [],
  nonDiagnosticHypotheses: [{ label: "Hard to switch", rationale: "It comes at the end of play.", confidence: "low" }],
  todayPlan: ["Give a two-minute heads-up.", "Offer two choices.", "Name the feeling."],
  parentScript: "You can choose: the blue cup or the green cup.",
  avoid: [], observe: ["What happens just before."], escalateIf: ["If it happens most days for weeks, ask your pediatrician."],
  frameRouting: { aim: "", twoAxes: "", story: "", shadow: "", marriage: "", shepherd: "" },
  memoryProposals: [], handoffNotes: { teacher: "", professional: "" }, sourceCardsUsed: ["transitions"], ...over,
});
const host = (): AnswerHost => ({
  surface: "coach", question: "Leaving the house is a fight. What should we try?",
  saveAnswer: vi.fn(() => ({ id: "s", write: Promise.resolve() })), unsaveAnswer: vi.fn(async () => {}),
  startRoutine: vi.fn(async () => {}), deleteRoutine: vi.fn(async () => {}),
  addVisitQuestions: vi.fn(async () => []), removeVisitQuestions: vi.fn(async () => {}), keepMoment: vi.fn(),
  now: () => Date.parse("2026-12-02T09:00:00Z"),
});
const render = (lang: "en" | "he", extra: Record<string, unknown> = {}) => renderToStaticMarkup(React.createElement(CoachAnswerCards, {
  contract: contract(), lang, onAddToHandoff: () => {}, host: host(), ...extra,
}));
const rule = (selector: string) => new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\{([^}]*)\\}`).exec(css)?.[1] ?? "";

describe("S6 · the side: what Arbor used and what each button makes", () => {
  for (const lang of ["en", "he"] as const) {
    it(`[${lang}] the non-diagnostic line, provenance and AI line sit beside the card, after its buttons`, () => {
      const html = render(lang);
      const cardEnd = html.indexOf("</article>");
      const footer = html.indexOf('data-testid="coach-answer-footer"');
      expect(cardEnd).toBeGreaterThan(-1);
      expect(footer).toBeGreaterThan(cardEnd);
      expect(html.indexOf('data-testid="answer-actions"')).toBeLessThan(cardEnd);
      const note = translate(lang, "answer.sources.note");
      expect(html.split(note)).toHaveLength(2);
      expect(html.indexOf(note)).toBeGreaterThan(cardEnd);
      expect(html).toContain(ANSWER_VIEW_COPY[lang].aiLine);
      // Nothing between the buttons and the end of the card but the copy fallback.
      const afterButtons = html.slice(html.indexOf('data-testid="answer-actions"'), cardEnd);
      expect(afterButtons).not.toContain("coach-provenance");
      expect(afterButtons).not.toContain("aria-expanded");
    });

    it(`[${lang}] What each button makes names each button's real destination; Remind me lands in the calendar`, () => {
      const html = render(lang);
      const makes = /<ul class="answer-makes"[\s\S]*?<\/ul>/.exec(html)?.[0] ?? "";
      const buttons = answerButtonsFor(contract(), "try", host());
      expect(buttons.map((b) => b.id)).toEqual(["routine", "remind", "save"]);
      for (const b of buttons) {
        expect(makes).toContain(translate(lang, b.labelKey));
        expect(makes).toContain(translate(lang, b.landsKey).replace(/›/g, "›"));
      }
      expect(buttons.find((b) => b.id === "remind")!.landsKey).toBe("answer.lands.calendar");
      expect(translate("en", "answer.lands.calendar")).toBe("Your calendar");
      expect(makes.toLowerCase()).not.toContain("lock screen");
      expect(html).toContain(answerViewCopy(lang).makesNote);
    });
  }

  it("the copy travels in both languages with the same keys, Hebrew in the plural, and Arbor never says I", () => {
    expect(Object.keys(ANSWER_VIEW_COPY.he).sort()).toEqual(Object.keys(ANSWER_VIEW_COPY.en).sort());
    expect(ANSWER_VIEW_COPY.he.makesNoteMixed).toContain("שתגעו");
    for (const value of Object.values(ANSWER_VIEW_COPY.en)) {
      const line = typeof value === "function" ? (value as (s: string) => string)("Dylan") : value;
      expect(line).not.toMatch(/\bI\b/);
    }
  });
});

describe("S6 round 2 · two side cards, depth asked for, one quiet link", () => {
  const section = (html: string, id: string) => {
    const at = html.indexOf(`data-testid="${id}"`);
    if (at < 0) return "";
    const open = html.lastIndexOf("<", at);
    const tag = /^<([a-z0-9]+)/.exec(html.slice(open))![1];
    const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, "g");
    re.lastIndex = open;
    let depth = 0;
    for (let m = re.exec(html); m; m = re.exec(html)) { depth += m[1] ? -1 : 1; if (!depth) return html.slice(open, re.lastIndex); }
    return "";
  };
  for (const lang of ["en", "he"] as const) {
    it(`[${lang}] beside the card: What Arbor used and What each button makes only; the sources line carries the note and the AI line`, () => {
      const html = render(lang, { provenance: { topic: false }, lens: "Bowlby's Attachment Model" });
      const used = section(html, "answer-used");
      expect((used.match(/class="answer-side__card"/g) ?? []).length).toBe(2);
      expect(used).toContain('data-side="used"');
      expect(used).toContain('data-side="makes"');
      expect(used).not.toContain('data-side="more"');
      // The used card ends in one sources line, nothing else.
      const foot = section(used, "coach-answer-footer");
      expect((foot.match(/<p\b/g) ?? []).length).toBe(1);
      expect(foot).toContain(translate(lang, "answer.sources.note"));
      expect(foot).toContain(ANSWER_VIEW_COPY[lang].aiLine);
      for (const id of ["coach-provenance", "trust-link", "coach-report-understanding", "coach-report-details", "coach-report-actions"]) expect(used, id).not.toContain(`data-testid="${id}"`);
      expect(used).not.toContain("coach-report__chips");
      // They wait behind the one quiet link under the card, closed.
      const toggle = /<button[^>]*data-testid="answer-more-toggle"[^>]*>/.exec(html)?.[0] ?? "";
      expect(toggle).toContain('aria-expanded="false"');
      expect(html.indexOf('data-testid="answer-more-toggle"')).toBeGreaterThan(html.indexOf("</article>"));
      const more = section(html, "answer-more");
      expect(more).toMatch(/^<div[^>]*hidden=""/);
      for (const id of ["coach-provenance", "trust-link"]) expect(more, id).toContain(`data-testid="${id}"`);
      expect(more).toContain("coach-report__chips");
      expect(html).toContain(answerViewCopy(lang).moreTitle);
    });

    it(`[${lang}] under the latest answer the follow-ups ask why and what else, so neither is listed again`, () => {
      const asked = render(lang, { depthAsked: true });
      for (const id of ["coach-report-understanding", "coach-report-details"]) expect(asked, id).not.toContain(`data-testid="${id}"`);
      expect(asked).not.toContain("It comes at the end of play.");
      const history = render(lang);
      for (const id of ["coach-report-understanding", "coach-report-details"]) expect(section(history, "answer-more"), id).toContain(`data-testid="${id}"`);
    });
  }

  it("the host marks only the answer the follow-ups sit under", () => {
    expect(coachTab).toContain("depthAsked={showFollowUps && idx === chatMessages.length - 1}");
  });

  it("Hebrew speaks of Arbor in the masculine and reuses the canonical disclosure and Knows keys", () => {
    const he = ANSWER_VIEW_COPY.he;
    expect(he.usedTitle).toBe("במה ארבור השתמש");
    expect(he.aiLine).toBe("ארבור הוא מלווה בינה מלאכותית, לא רופא.");
    expect(translate("he", "companion.input.foot").startsWith(he.aiLine)).toBe(true);
    expect(translate("en", "companion.input.foot").startsWith(ANSWER_VIEW_COPY.en.aiLine)).toBe(true);
    expect(he.knows("דילן")).toBe(translate("he", "companion.line.knows", { scope: "דילן" }));
    for (const value of Object.values(he)) {
      const line = typeof value === "function" ? (value as (s: string) => string)("דילן") : value;
      expect(line).not.toMatch(/ארבור (היא|נשענה|יודעת|מציעה)|רופאה|יודעת/);
    }
    for (const key of ["answer.lands.calendar", "answer.lands.playbook", "answer.receipt.saved", "answer.form.saveTitle", "answer.playbook.title"]) {
      expect(translate("he", key), key).not.toMatch(/שלך\b|אצלך\b/);
    }
  });

  it("say-this read-aloud is 36 on a phone and 44 at the desk container size; Undo ends the receipt bar", () => {
    expect(css).toMatch(/\.answer-say__speak \{[^}]*inline-size: 36px; block-size: 36px; min-inline-size: 0 !important; min-block-size: 0 !important/);
    expect(css).toMatch(/@container \(min-width: 600px\) \{ \.answer-say__speak \{ inline-size: 44px; block-size: 44px; \}/);
    expect(css).toMatch(/\.answer-receipt \[data-receipt-row\] > \[data-receipt\] \{ flex: 1 1 auto;/);
    expect(css).toMatch(/\.answer-receipt \[data-receipt-row\] > button \{ margin-inline-start: auto; \}/);
  });
});

describe("S6 · the card's path", () => {
  it("only step 1 is 600 weight; the path carries no flag icon", () => {
    expect(css).toMatch(/^\.answer-step__text \{[^}]*font-weight: 400/m);
    expect(css).toMatch(/\.answer-step:first-child \.answer-step__text \{[^}]*font-weight: 600/);
    const steps = /<ol class="answer-steps">[\s\S]*?<\/ol>/.exec(render("en", { onTryIt: () => {}, onUndoTryIt: () => {} }))?.[0] ?? "";
    expect(steps).not.toContain(">flag<");
  });

  it("the helper line shows only in the tried state", () => {
    const fresh = render("en", { onTryIt: () => {}, onUndoTryIt: () => {}, todayStep: null });
    const hint = /<p class="([^"]*)"[^>]*data-testid="coach-try-it"/.exec(fresh)?.[1];
    expect(hint).toContain("sr-only");
    const tried = render("en", { onTryIt: () => {}, onUndoTryIt: () => {}, todayStep: { id: "t1", recommendation: "Give a two-minute heads-up.", status: "accepted" } });
    const triedHint = /<p class="([^"]*)"[^>]*data-testid="coach-try-it"[^>]*>/.exec(tried);
    expect(triedHint?.[1]).toBe("answer-step__hint");
    expect(triedHint?.[0]).toContain('role="status"');
  });

  it("Say this: a round teal read-aloud button, 36 px on a phone and 44 px at the desk size, and no Copy row", () => {
    expect(render("en")).not.toMatch(/>Copy</);
    expect(css).toMatch(/\.answer-say__speak \{[^}]*inline-size: 36px[^}]*block-size: 36px[^}]*border-radius: 50%/);
    expect(css).toMatch(/@container \(min-width: 600px\)[\s\S]*\.answer-say__speak \{[^}]*inline-size: 44px[^}]*block-size: 44px/);
  });

  // Painted home, 28 Dec 2026: a plain sheet; only floating things carry a shadow.
  it("the answer is one flat sheet: elevated paper, no shadow, no outline", () => {
    expect(rule(".coach-report.answer")).toMatch(/background: var\(--arbor-paper-elevated\)/);
    expect(rule(".coach-report.answer")).not.toMatch(/box-shadow|border:/);
  });

  it("the receipt is the ink bar: white 14 px words, mint tick and Undo, no Open; its words link to the place", () => {
    expect(rule(".answer-receipt")).toMatch(/background: var\(--arbor-ink\)/);
    expect(css).toMatch(/\.answer-receipt \[data-receipt\] \{[^}]*font-size: (14px|var\(--fs-sm\))/);
    expect(css).toMatch(/\.answer-receipt \[data-receipt\] > \.msr \{[^}]*background: var\(--answer-mint\)/);
    expect(css).toMatch(/\.answer-receipt \[data-receipt-row\] > button \{[^}]*color: var\(--answer-mint\)/);
    expect(css).toMatch(/\.answer-receipt \[data-testid=["']?receipt-open["']?\] \{[^}]*display: none/);
    expect(actionsSource).toMatch(/note\.link \? <a className="answer-receipt__link" href=\{note\.link\.href\}>\{note\.text\}<\/a> : note\.text/);
  });
});

describe("S6 · the two follow-ups are the depth the card no longer opens", () => {
  it("why leads when the answer carries reasons, what else when it carries more; two at most", () => {
    expect(coachTab).toContain("prompt: ANSWER_FOLLOW_PROMPTS.why");
    expect(coachTab).toContain("prompt: ANSWER_FOLLOW_PROMPTS.more");
    const chips = coachTab.slice(coachTab.indexOf("const chips = ["), coachTab.indexOf("].slice(0, 2);") + 14);
    expect(chips.indexOf("...depthChips")).toBeGreaterThan(-1);
    expect(chips.indexOf("...depthChips")).toBeLessThan(chips.indexOf("anticipated.map"));
    expect(ANSWER_FOLLOW_PROMPTS.why).toBe("Why might this be happening?");
  });

  it("the Line is the follow-up input: its placeholder asks about the child, and the Knows chip opens what Arbor knows", () => {
    expect(coachTab).toMatch(/const composerPlaceholder = answerView \? lineCopy\.linePlaceholder\(childFirst\) : undefined;/);
    expect(coachTab).toContain('goToRoute("memory", { section: "coach" })}\n      aria-label={lineCopy.knowsAria(childFirst)}');
    expect(answerViewCopy("en").linePlaceholder("Dylan")).toBe("Ask a follow-up about Dylan");
    expect(answerViewCopy("he").linePlaceholder("Dylan")).toBe("שאלת המשך על Dylan");
  });
});
