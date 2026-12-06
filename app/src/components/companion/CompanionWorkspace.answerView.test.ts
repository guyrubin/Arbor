/**
 * S6 (T-Answer-D, T-Answer-System phone) — a settled answer becomes the place's
 * main view. Shipped-source evidence; the rendered captures at 1440 and 390 in
 * English and Hebrew are the layout evidence.
 *  - The view opens only over a settled answer, docked (never expanded), and
 *    returns to the page on Back.
 *  - Its top row: a back pill named for the place, a child chip, and
 *    "ARBOR'S ANSWER · <date>".
 *  - At >= 1024 the page yields to the answer: the card (<= 720) beside the
 *    side column (340); on a phone the shell's child row and tab bar stay.
 *  - The composer collapses to the Line; its foot (the honesty line) returns
 *    whenever the + tray is open.
 *  - The question is the navy bubble at every width.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ANSWER_VIEW_COPY } from "../coach/answerViewCopy";

const tsx = readFileSync(resolve(__dirname, "CompanionWorkspace.tsx"), "utf8");
const css = readFileSync(resolve(__dirname, "companionWorkspace.css"), "utf8");
const coachTab = readFileSync(resolve(__dirname, "../tabs/CoachTab.tsx"), "utf8");
const desk = css.slice(css.indexOf("@media (min-width: 1024px)", css.indexOf("ANSWER-0")));
const phone = css.slice(css.indexOf("@media (max-width: 1023.98px)", css.indexOf("ANSWER-0")));

describe("S6 · the answer view", () => {
  it("opens only over a settled answer, docked, and is never a modal", () => {
    expect(tsx).toContain("const answerView = visible && !expanded && settled !== null;");
    expect(tsx).toContain("const modal = visible && !answerView && (!wide || expanded);");
    expect(tsx).toMatch(/role=\{modal \? "dialog" : answerView \? "region" : "complementary"\}/);
    expect(tsx).toContain('${answerView ? " is-answer-view" : ""}');
    expect(tsx).toContain("answerView={answerView} onSettledAnswer={setSettled}");
    // A child switch drops the settled answer; CoachTab reports it once settled.
    expect(coachTab).toContain("onSettledAnswer(settledAt === null ? null : { at: settledAt || new Date().toISOString() });");
  });

  it("the top row: back pill named for the place, child chip, and the eyebrow with its date", () => {
    const top = tsx.slice(tsx.indexOf("const answerTop = answerView && ("), tsx.indexOf("</header>", tsx.indexOf("const answerTop")));
    for (const id of ["answer-top", "answer-back", "answer-child"]) expect(top).toContain(`data-testid="${id}"`);
    expect(top).toContain("onClick={close} aria-label={view.back(homeName)}");
    expect(top).toMatch(/id="companion-conversation-title" className="answer-top__eyebrow" role="heading" aria-level=\{2\}>\{view\.eyebrow\}/);
    expect(top).toContain('<span className="answer-top__when"> · {answerWhen}</span>');
    expect(top).toContain('className="rtl:-scale-x-100"');
    expect(ANSWER_VIEW_COPY.en.eyebrow).toBe("Arbor's answer");
    expect(ANSWER_VIEW_COPY.he.back("עכשיו")).toBe("חזרה אל עכשיו");
  });

  it("at >= 1024 the page yields: the card column (<= 720) beside the 340 side column", () => {
    expect(css).toContain(".companion-workspace.is-answer-view > main { display: none; }");
    expect(desk).toMatch(/\[data-companion-messages\]\[data-answer-split\] \{[^}]*grid-template-columns: minmax\(0, 720px\) 340px/);
    expect(coachTab).toContain("const split = answerView && !compactSurface;");
    expect(coachTab).toContain('data-testid="answer-side-col"');
  });

  it("on a phone the shell's child row and tab bar stay; the top row drops the chip and the date", () => {
    expect(phone).toMatch(/\.answer-top__child[^{]*\{[^}]*display: none/);
    expect(phone).toMatch(/\.answer-top__when[^{]*\{[^}]*display: none/);
    // The view never hides the shell's navigation.
    expect(css).not.toMatch(/is-answer-view[^{]*(mobile-nav|bottom-nav|tab-bar)[^{]*\{[^}]*display: none/);
  });

  it("the composer collapses to the Line, and its foot (the AI disclosure) returns with the + tray", () => {
    expect(css).toContain(".companion-workspace.is-answer-view .companion-composer-foot-row { display: none; }");
    expect(css).toContain(".companion-workspace.is-answer-view .companion-composer:has(.companion-secondary-tools:not([hidden])) .companion-composer-foot-row { display: flex; }");
  });

  it("the question is the navy bubble at every width, with no forced rule", () => {
    expect(css).toMatch(/\.is-answer-view \[data-companion-message="user"\] \{[^}]*max-inline-size: min\(620px, 88%\)/);
    expect(css).not.toMatch(/!important/);
  });
});
