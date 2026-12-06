/**
 * A2-09 (KS-05 joins, KS-10 "a spread hands off to Play this moment"): the book's END screen
 * offers "Play this moment" only when kid mode passes the door (the Story room is open), never at
 * bedtime (the goodnight ending only closes), in the book's language. react-dom/server, synthetic
 * child only.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../lib/voice", () => ({ speakText: vi.fn(() => 0), stopVoice: vi.fn(), voiceSupported: () => true, voiceState: () => ({ speaking: false, engine: "basic" }) }));

import { BookReader } from "./BookReader";
import { fiveSmoothStones as book } from "../../lib/library/books/fiveSmoothStones";
import { END, type BookFlowState } from "../../lib/library/bookFlow";
import { storyStageCopy } from "../kidmode/studioV2/studio3/storyStageModel";
import type { ReadMode } from "../../lib/library/readMode";
import type { BookLang, BookReaderChild } from "../../lib/library/types";

const CHILD: BookReaderChild = { id: "child-synthetic", name: "Dana", gender: "girl" };
const html = (mode: ReadMode, state: BookFlowState, lang: BookLang, playMoment?: { label: string; onPlay: () => void }) =>
  renderToStaticMarkup(
    <div className="arbor-play">
      <BookReader book={book} lang={lang} child={CHILD} onClose={() => {}} dev={false} narration="off" readMode={mode} initialState={state} initialBox={{ width: 390, height: 756 }} playMoment={playMoment} />
    </div>,
  );
const end: BookFlowState = { at: END, choiceId: "a", selected: null, repaired: [], dir: 1 };

describe("A2-09: Read → Play this moment", () => {
  it.each(["en", "he"] as const)("%s: the END screen offers Play this moment beside Read again, in the book's words", (lang) => {
    const label = storyStageCopy(lang).playMoment;
    for (const mode of ["alone", "together"] as const) {
      const h = html(mode, end, lang, { label, onPlay: () => {} });
      expect(h, mode).toContain("data-book-play-moment");
      expect(h, mode).toContain(label);
      expect(h, mode).toContain("data-book-read-again");
    }
    expect(label).toBe(lang === "he" ? "לשחק את הרגע" : "Play this moment");
  });
  it.each(["en", "he"] as const)("%s: no door, no button; bedtime never offers it (the goodnight ending only closes)", (lang) => {
    expect(html("alone", end, lang)).not.toContain("data-book-play-moment");
    const night = html("bedtime", end, lang, { label: storyStageCopy(lang).playMoment, onPlay: () => {} });
    expect(night).toContain("data-goodnight");
    expect(night).not.toContain("data-book-play-moment");
  });
  it("only on the END screen, not on a page mid-book", () => {
    expect(html("alone", { at: "p2", choiceId: null, selected: null, repaired: [], dir: 1 }, "en", { label: "Play this moment", onPlay: () => {} })).not.toContain("data-book-play-moment");
  });
});
