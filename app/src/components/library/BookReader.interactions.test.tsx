import React from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { END, initialBookFlow } from "../../lib/library/bookFlow";
import { allBookPages } from "../../lib/library/bookShape";
import { allBooks } from "../../lib/library/books";
import { fiveSmoothStones } from "../../lib/library/books/fiveSmoothStones";
import { bookString } from "../../lib/library/bookStrings";
import { pictureDescription } from "../../lib/library/pictureDescriptions";
import type { Book, BookLang } from "../../lib/library/types";
import type { KidSoundBank } from "../kidmode/audio/kidSoundBank";
import { BookReader } from "./BookReader";
import { BookReplay } from "./BookParts";
import { bookNotes, bookSamples, playBookNotes } from "./bookFoley";

vi.mock("../../lib/voice", () => ({ speakText: vi.fn(), stopVoice: vi.fn(), voiceSupported: () => false, voiceState: () => ({ speaking: false, engine: "basic" }) }));

const opening = { en: "A blue feather lies on the path.", he: "נוצה כחולה מונחת על השביל." };
const revealed = { en: "The feather floats up.", he: "הנוצה מתרוממת באוויר." };
const credits = {
  label: { en: "The picture book", he: "ספר התמונות" },
  details: { en: "Alice drew the pictures.", he: "אליס איירה את הספר." },
  logo: "/visuals/illustrator.svg",
};
const page = {
  ...fiveSmoothStones.pages[0],
  description: opening,
  artStates: [{ id: "lift", overlays: ["feather"], waitForTap: true, description: revealed, sound: "wood-1 wood-2 bell-d5", cue: "audioEnd" as const, silentAfterMs: 0 }],
  overlays: [{ id: "feather", file: "/visuals/feather.webp", x: 0.5, y: 0.5, scale: 0.15, motion: "swing" as const }],
};
const book: Book = { ...fiveSmoothStones, credits, pages: [page, ...fiveSmoothStones.pages.slice(1)] };
const read = (lang: BookLang, at: string, shown = false, mode: "alone" | "together" = "alone") =>
  renderToStaticMarkup(<BookReader
    book={book} lang={lang} child={{ id: "synth", name: "Arin", gender: "girl" }} onClose={() => {}}
    dev={false} readMode={mode} initialState={{ ...initialBookFlow(), at }} initialRevealed={shown} initialBox={{ width: 390, height: 756 }}
  />);

describe.each(["en", "he"] as const)("reader controls in %s", (lang) => {
  it("uses the same sheet’s idle pose when neither the preferred pose nor its alternative exists", () => {
    const scene = renderToStaticMarkup(<BookReader
      book={book} lang={lang} child={{ id: "synth", name: "Arin", gender: "girl" }} onClose={() => {}}
      sheet={{ id: "synth", poses: { idle: "blob:own-idle" } }} narration="off"
      initialState={{ ...initialBookFlow(), at: page.id }} initialBox={{ width: 390, height: 756 }}
    />);
    expect(scene).toContain('src="blob:own-idle"');
  });
  it("offers inline large print only on story pages", () => {
    const label = lang === "he" ? "הגדלת הטקסט" : "Larger text";
    expect(read(lang, page.id)).toContain(`aria-label="${label}"`);
    expect(read(lang, page.id)).not.toContain("<dialog");
    for (const at of ["cover", END]) expect(read(lang, at)).not.toContain("book-enlarge");
  });

  it("keeps local credits one gesture from the cover, separate from the page", () => {
    const cover = read(lang, "cover");
    expect(cover).toContain(credits.logo);
    expect(cover).toContain(credits.label[lang]);
    expect(cover).toContain(credits.details[lang]);
    expect(cover).toContain('aria-haspopup="dialog"');
    expect(cover).not.toMatch(/<a\b/);
    expect(read(lang, page.id)).not.toContain("data-book-credits");
  });

  it("makes a waiting picture keyboard-operable in a silent read and describes its new state", () => {
    const before = read(lang, page.id, false, "together");
    expect(before).toContain(`role="img" aria-label="${opening[lang]}"`);
    expect(before).toMatch(/<button[^>]*data-book-art-action=""[^>]*data-wait-for-tap=""/);
    expect(before).toContain(`aria-label="${bookString("picture.reveal", lang)}"`);
    expect(before).toContain('data-book-overlay="feather" data-hidden="" data-motion="swing"');
    expect(before).not.toContain("data-book-replay");
    const after = read(lang, page.id, true, "together");
    expect(after).toContain(`role="img" aria-label="${revealed[lang]}"`);
    expect(after).toContain('data-book-overlay="feather" data-motion="swing"');
    expect(after).not.toContain("data-book-art-action");
    expect(after).toContain("data-book-next");
  });

  it("offers replay on a voiced page and a visible retry if the voice was unavailable", () => {
    expect(read(lang, page.id)).toContain(`aria-label="${bookString("sound.replay", lang)}"`);
    const available = renderToStaticMarkup(<BookReplay lang={lang} failed={false} onReplay={() => {}} onReplayPhrase={() => {}} />);
    expect(available).toContain("data-book-replay-phrase");
    expect(available).toContain(`title="${bookString("sound.phrase", lang)}"`);
    const retry = renderToStaticMarkup(<BookReplay lang={lang} failed onReplay={() => {}} onReplayPhrase={() => {}} />);
    expect(retry).toContain("data-audio-retry");
    expect(retry).not.toContain("data-book-replay-phrase");
    expect(retry).toContain(bookString("sound.retry", lang));
    expect(retry).toContain(bookString("sound.unavailable", lang));
  });

  it("uses a separate row for Play on a 320 × 568 phone, after both reading actions", () => {
    const scene = renderToStaticMarkup(<BookReader
      book={book} lang={lang} child={{ id: "synth", name: "Arin", gender: "girl" }} onClose={() => {}}
      initialState={{ ...initialBookFlow(), at: END, choiceId: "a" }} initialBox={{ width: 320, height: 512 }}
      playMoment={{ label: book.title[lang], onPlay: () => {} }}
    />);
    expect(scene).toContain("data-short-page");
    expect(scene).toMatch(/data-book-read-again[\s\S]*data-book-end-close[\s\S]*data-book-play-moment/);
  });

  it("describes every page and each distinct staged picture of the personal edition", () => {
    for (const p of allBookPages(fiveSmoothStones)) {
      const base = pictureDescription(fiveSmoothStones, p);
      expect(base?.[lang], p.id).toBeTruthy();
      for (const stage of p.artStates ?? []) {
        expect(pictureDescription(fiveSmoothStones, p, stage.id)?.[lang]).not.toEqual(base?.[lang]);
      }
    }
  });
});

describe("the reader's shared sound bank", () => {
  it("requests only existing Studio effects, deduplicating repeated notes", () => {
    const manifest = JSON.parse(readFileSync(new URL("../../../public/audio/kid/studio3-sfx/manifest.json", import.meta.url), "utf8"));
    for (const edition of [...allBooks(), book]) {
      const samples = bookSamples(edition);
      expect(samples).toEqual([...new Set(samples)]);
      for (const key of samples) expect(manifest.foley[key], edition.id + "/" + key).toBeGreaterThan(0);
    }
    expect(bookNotes("/audio/voice.mp3")).toEqual([]);
    expect(bookNotes("../pillow-3")).toEqual([]);
    expect(bookNotes("a b c d e")).toEqual([]);
  });

  it("plays the motif on one clock, with the supplied gain and no pitch jitter", () => {
    const bank = { has: () => true, stopNotes: vi.fn(), unlock: vi.fn(), audioTime: () => 1, play: vi.fn(() => true) } as unknown as KidSoundBank;
    expect(playBookNotes(bank, "wood-1 wood-2 bell-d5", 0.11)).toBe(true);
    expect(bank.stopNotes).toHaveBeenCalledOnce();
    expect(bank.play).toHaveBeenCalledTimes(3);
    expect(bank.play).toHaveBeenLastCalledWith("bell-d5", { part: "book", pitched: true, at: 1.48, gain: 0.11 });
    expect(playBookNotes({ ...bank, audioTime: () => null }, "wood-1", 1)).toBe(false);
    expect(playBookNotes({ ...bank, has: () => false }, "wood-1", 1)).toBe(false);
    expect(bank.play).toHaveBeenCalledTimes(3);
  });
});
