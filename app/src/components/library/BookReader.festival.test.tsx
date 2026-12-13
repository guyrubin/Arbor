import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { BookReader } from "./BookReader";
import { bookFlowReducer, END, initialBookFlow, type BookFlowState } from "../../lib/library/bookFlow";
import { computeBookPageLayout, overlayRect } from "../../lib/library/bookPageLayout";
import { festivalOfManyFlowers as book, festivalOfManyFlowersPlates as plates } from "../../lib/library/books/festivalOfManyFlowers";
import type { BookLang } from "../../lib/library/types";

vi.mock("../../lib/voice", () => ({ speakText: vi.fn(() => 0), stopVoice: vi.fn(), voiceSupported: () => true, voiceState: () => ({ speaking: false, engine: "basic" }) }));

const question = { ...initialBookFlow(), at: book.decision.pageId };
const choose = (s: BookFlowState, choiceId: string) => bookFlowReducer(book, s, { type: "choose", choiceId });
const render = (lang: BookLang, state: BookFlowState, bedtime = false, initialRevealed = 0) => renderToStaticMarkup(
  <BookReader book={book} lang={lang} child={{ id: "synthetic", name: "Dana", gender: "girl" }} onClose={() => {}}
    dev={false} narration="off" initialBox={{ width: 375, height: 611 }} initialState={state} initialChoosing initialRevealed={initialRevealed}
    readMode={bedtime ? "bedtime" : "alone"} playMoment={{ label: book.title[lang], onPlay: () => {} }} />
);
const shown = (html: string) => [...html.matchAll(/data-book-overlay="([^"]+)"(?! data-hidden)/g)].map((m) => m[1]);

describe.each(["en", "he"] as const)("Festival design in %s", (lang) => {
  it("brings the same cloth, petal and Pep from the shelf onto the opening stage", () => {
    expect(shown(render(lang, initialBookFlow()))).toEqual(["cloth", "first-petal", "pep"]);
  });
  it.each([
    ["a", ["flower-1-sewn", "flower-2-sewn", "flower-3-sewn"], ["bloom-start", "bloom-end", "bloom-middle"]],
    ["b", ["rings"], ["ring-middle"]],
    ["c", ["ring", "flower-top", "flower-start", "flower-end", "flower-bottom"], ["ring-centre", "bloom-top", "bloom-left", "bloom-right", "bloom-bottom"]],
  ] as const)("previews %s without committing and carries only that design through the farewell", (choice, preview, decoration) => {
    const selected = choose(question, choice);
    const html = render(lang, selected);
    const label = book.decision.choices.find((c) => c.id === choice)!.label[lang];
    expect(selected.choiceId).toBeNull();
    expect(shown(html)).toEqual(preview);
    expect(html).toContain(` — ${label}"`);
    expect(html).not.toContain("data-book-item");
    const committed = bookFlowReducer(book, selected, { type: "go" });
    if (choice === "a") expect(render(lang, committed).match(/data-book-item=/g)).toHaveLength(3);
    if (choice === "c") expect(render(lang, committed).match(/data-book-item=/g)).toHaveLength(4);
    const branch = book.decision.choices.find((c) => c.id === choice)!.branch[0];
    const completed = branch.repair?.items.reduceRight((s, item) =>
      bookFlowReducer(book, s, { type: "repair", itemId: item.id }), committed) ?? committed;
    if (choice === "b") expect(shown(render(lang, committed, false, 1))).toEqual(["wandering-ring"]);
    expect(shown(render(lang, completed, false, branch.artStates?.length))).toEqual(preview);
    const resumed = { ...committed, selected: null };
    expect(shown(render(lang, { ...resumed, at: "p6" }))).toEqual(["aya", "gobgob", "bebe"]);
    for (const at of ["p4", "p5", "p7", END]) {
      const out = render(lang, { ...resumed, at });
      expect(shown(out).filter((id) => /^(bloom|ring)-/.test(id)), at).toEqual(decoration);
      expect(out).toContain(` — ${label}"`);
    }
    const night = render(lang, { ...resumed, at: END }, true);
    expect(shown(night)).toEqual(["festival-cloth", ...decoration]);
    expect(night).toContain("data-goodnight");
    expect(night).not.toMatch(/data-book-(play-moment|read-again)|data-hop/);
  });

  it("shows all three card designs on an empty hoop, then lets another preview override the prior branch", () => {
    const start = render(lang, question);
    expect(shown(start)).toEqual([]);
    expect(start.match(/data-card-preview=/g)).toHaveLength(3);
    const third = start.match(/data-choice-card="c"[^]*?<\/button>/)![0];
    expect(third).toContain("rover-rug.webp");
    expect(third.match(/rover-bloom-open\.webp/g)).toHaveLength(4);
    const first = bookFlowReducer(book, choose(question, "a"), { type: "go" });
    const back = bookFlowReducer(book, first, { type: "back" });
    const changed = choose(back, "b");
    expect(changed.choiceId).toBe("a");
    expect(shown(render(lang, changed))).toEqual(["rings"]);
    expect(bookFlowReducer(book, changed, { type: "go" }).choiceId).toBe("b");
    expect(shown(render(lang, bookFlowReducer(book, changed, { type: "toCover" })))).toEqual(["cloth", "first-petal", "pep"]);
  });

  it("keeps every choice piece wholly inside the phone, tablet and desktop pictures", () => {
    for (const [width, height] of [[320, 512], [375, 611], [844, 334], [768, 968], [1024, 696], [1440, 828]]) {
      for (const p of book.pages) {
        const choosing = p.id === question.at;
        const { plate, art } = computeBookPageLayout(p, { width, height }, lang, {
          plate: plates[p.plateId],
          content: { paras: [p.text.en.length, ...(p.echo ? [40] : [])], choices: choosing ? 3 : undefined, choosing },
        });
        for (const piece of p.overlays ?? []) {
          if (!piece.forChoices) continue;
          const { x, y, w, h } = overlayRect(piece, plate);
          const clearance = Math.min(x - art.x, y - art.y, art.x + art.w - x - w, art.y + art.h - y - h);
          expect(clearance, `${width} ${p.id} ${piece.id}`).toBeGreaterThanOrEqual(-1);
        }
      }
    }
  });
});
