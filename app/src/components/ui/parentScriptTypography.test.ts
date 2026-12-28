import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SayThis } from "./AiBlock";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const bodyScript = (tag: string) => tag.includes("var(--font-sans)") && tag.includes("font-style:normal") && tag.includes("t-base") && !/italic|font-editorial|font-display|text-\[13px\]/.test(tag);

describe("words parents use are readable instructions, not decorative quotations", () => {
  for (const [lang, text] of [["en", "Which book shall we read together?"], ["he", "איזה ספר נקרא יחד?"]] as const) {
    it(`${lang}: preserves exact words, quotation marks and copy action in body type`, () => {
      const html = renderToStaticMarkup(React.createElement(SayThis, { text, lang, title: "Say this", copyLabel: "Copy", copiedLabel: "Copied" }));
      const paragraph = /<p[^>]*>[^<]*<\/p>/.exec(html)?.[0] ?? "";
      expect(bodyScript(paragraph)).toBe(true);
      // B-INF-13: the locale's one pair (elev.loop.ms.quoted) — ״…״ in Hebrew, never a Latin “…”.
      expect(paragraph).toContain(lang === "he" ? `\u05F4${text}\u05F4` : `“${text}”`);
      if (lang === "he") expect(paragraph).not.toMatch(/[\u201C\u201D]/);
      expect(html).toContain("Copy");
      expect(html).toContain('data-testid="say-this"');
      expect(bodyScript(paragraph.replace("var(--font-sans)", "var(--font-editorial)"))).toBe(false);
      expect(bodyScript(paragraph.replace("font-style:normal", "font-style:italic"))).toBe(false);
      expect(bodyScript(paragraph.replace("t-base", "text-[13px]"))).toBe(false);
    });
  }

  // H01 re-pin (Arbor's answer, T-Answer-System part 6): the answer's "Say
  // this" is the say-BUBBLE — the words in the display italic on the teal
  // wash, one short corner on the speaker's side, read aloud beside them. The
  // guard still runs the same way: the family's words can never fall back to
  // the sans card face, and the shared quote presentation keeps its rule.
  it("the answer sets its script as the say-bubble, and its CSS cannot pull it back to sans", () => {
    const css = read("../coach/coachReport.css");
    const cards = read("../coach/CoachAnswerCards.tsx").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
    const script = /<SayThis\b[\s\S]*?text=\{section\.text\}[\s\S]*?\/>/.exec(cards)?.[0] ?? "";
    expect(script).toContain('presentation="bubble"');
    expect(script).not.toMatch(/font-sans/);
    // polish 2 Dec (T-Answer-Phone): a container rule sizes the Right-now words; the base rule
    // (at the start of a line) still owns the face, and no rule may set the sans.
    const words = /^\.answer-say__words \{([^}]+)\}/m.exec(css)?.[1] ?? "";
    expect(words).toMatch(/font-family: var\(--font-display\)/);
    // painted home, 28 Dec 2026: the display face has no italic; the bubble and the face mark the words.
    expect(words).toMatch(/font-style: normal/);
    expect(css).not.toMatch(/\.answer-say__words \{[^}]*font-family: var\(--font-sans\)/);
    const bubble = /\.answer-say__bubble \{([^}]+)\}/.exec(css)?.[1] ?? "";
    expect(bubble).toMatch(/border-end-start-radius: 6px/);
    expect(bubble).toMatch(/background: var\(--paint-butter\)/); // painted home, 28 Dec 2026
    const html = renderToStaticMarkup(React.createElement(SayThis, { text: "איזה ספר נקרא יחד?", lang: "he", title: "אפשר להגיד", copyLabel: "העתקה", copiedLabel: "הועתק", presentation: "bubble" }));
    expect(html).toContain('data-presentation="bubble"');
    expect(html).toContain('class="answer-say__words" dir="auto"');
    // negative control: the sans card face is a different presentation
    expect(html).not.toContain("var(--font-sans)");
    const quoteHtml = renderToStaticMarkup(React.createElement(SayThis, { text: "איזה ספר נקרא יחד?", lang: "he", title: "אפשר להגיד", copyLabel: "העתקה", copiedLabel: "הועתק", presentation: "quote" }));
    const quote = /<blockquote[^>]*>/.exec(quoteHtml)?.[0] ?? "";
    expect(quote).toContain("font-family:var(--font-display)");
    expect(quote).toContain("border-inline-start:2px solid var(--arbor-ink)");
  });

  it("Together's portaled preview gets the same instructional treatment", () => {
    const css = read("../companion/togetherDiscovery.css");
    expect(css).toMatch(/\.companion-together \.companion-say,\s*\.companion-preview \.companion-say \{ font-family: var\(--font-sans\); font-size: var\(--t-base\); font-style: normal; line-height: 1\.6 !important;/);
    expect(css).not.toMatch(/^\.companion-say\s*\{/m);
  });

  const inlineBody = (markup: string) => markup.includes('fontFamily: "var(--font-sans)"') && markup.includes('fontStyle: "normal"') && markup.includes("t-base") && !/font-editorial|font-display|italic/.test(markup);
  for (const [file, expression] of [
    ["../tabs/SafetyTab.tsx", /data-testid="safety-crisis-script"[\s\S]*?<\/p>/],
    ["../nextopen/RitualTurnCard.tsx", /data-testid="ritual-turn-closing"[\s\S]*?<\/p>/],
    ["../tabs/HeroJourneyTab.tsx", /<dd[^>]*>\{tonightAskAfter\}<\/dd>/],
    ["../sections/Masterclasses.tsx", /<p[^>]*>\{he \? m\.parentScriptHe : m\.parentScript\}<\/p>/],
  ] as const) {
    it(`${file}: the precise words-to-use field keeps body typography`, () => {
      const markup = expression.exec(read(file))?.[0] ?? "";
      expect(inlineBody(markup)).toBe(true);
      expect(inlineBody(markup.replace("var(--font-sans)", "var(--font-editorial)"))).toBe(false);
    });
  }

  it("kept About and story-memory quotations remain editorial", () => {
    // v10 re-pin: About (#/profile) quotes the parent's words inside their
    // area row (AspectCard); the editorial face is set in aboutV10.css.
    const card = read("../about/AspectCard.tsx");
    const aboutCss = read("../about/aboutV10.css");
    const stories = read("../tabs/HeroJourneyTab.tsx");
    expect(card).toContain('className="a8-quote"');
    expect(aboutCss).toMatch(/\.a8-quote \{[^}]*font-family: var\(--font-editorial\) !important;/);
    expect(stories).toMatch(/fontFamily: "var\(--font-editorial\)"[^}]*\}\}[^>]*>[\s\S]{0,100}notedMoment/);
  });
});
