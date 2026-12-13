/**
 * The valley's book, "The Festival of Many Flowers" (missions pack readingProof
 * originalBookToPlayProof; ROS proposal 2026-12-06 §6 "Festival book→maker→stage proof"):
 *  - a real book of the existing reader, registered, STOCK (no hero anywhere), ages 5–8 only;
 *  - the pack's beats in order, EN + HE, kid Hebrew gender-free toward the child (m === f, no
 *    singular "you"), review metadata "editorial + native Hebrew review pending";
 *  - every plate a committed 3:2 crop and every overlay / card picture an existing shipped file;
 *  - the shelf: offered at 60–107 months only, never to 9–10 or a child with no age;
 *  - the ending's ONE optional hand-off: the Valley Festival, only where that mission is open,
 *    never at bedtime (the goodnight ending only closes), Close always beside it.
 * Synthetic children only; react-dom/server for the END screen.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ on: true }));
vi.mock("../missionsFlag", () => ({ missionsFlagOn: () => h.on }));
vi.mock("../../../../../lib/voice", () => ({ speakText: vi.fn(() => 0), stopVoice: vi.fn(), voiceSupported: () => true, voiceState: () => ({ speaking: false, engine: "basic" }) }));

import { BookReader } from "../../../../library/BookReader";
import { END, type BookFlowState } from "../../../../../lib/library/bookFlow";
import { allBookPages } from "../../../../../lib/library/bookShape";
import { pageLines } from "../../../../../lib/library/manuscriptLint";
import { getLibraryBook, isStockLibraryBook, LIBRARY_BOOKS, BOOK_PLATES } from "../../../../../lib/library/books";
import { FESTIVAL_BOOK_ID, festivalOfManyFlowers as book } from "../../../../../lib/library/books/festivalOfManyFlowers";
import { fiveSmoothStones } from "../../../../../lib/library/books/fiveSmoothStones";
import { stockBookAssets, stockBookDoc, stockLibraryBookEntries } from "../../../../../lib/bookAssets";
import { canonicalBookHandback } from "../../../../../lib/programs/canonicalBookHandback";
import type { ReadMode } from "../../../../../lib/library/readMode";
import type { BookLang, BookReaderChild } from "../../../../../lib/library/types";
import { STUDIO3_ROOM_ORDER } from "../../studio3/studio3Rooms";
import { clearValleyLaunch, festivalBookLaunchFor, launchValleyMission, VALLEY_LAUNCH_MS } from "../discover/valleyMissions";
import { launchValleyBookMission, VALLEY_BOOK_MISSION, valleyBookCopy, valleyBookHandoff } from "./valleyBook";

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.resolve(here, "..", "..", "..", "..", "..", "..", "public");
const NOW = new Date(Date.UTC(2026, 11, 7));
const AS_OF = "2026-12-07";
const child = (m: number | null) => (m === null ? { id: "synthetic-unknown" } : { id: `synthetic-${m}`, ageMonths: m, ageMonthsAsOf: AS_OF }) as never;

/** The same singular-"you" words the kid-mode guard bans (kidHebrewGenderFree.guard.test.ts). */
const GENDERED_YOU = new RegExp(
  "(?:^|[^א-ת])[שו]?(?:" + ["שלך", "משלך", "בשבילך", "אותך", "לך", "ממך", "אליך", "עליך", "איתך", "לידך", "תורך", "אתה",
    "עשית", "מצאת", "הכנת", "בחרת", "ניסית", "עפת", "השארת", "יצרת", "הצלחת", "קראת", "סיימת", "תיקנת", "רקמת", "עיצבת", "הקשבת", "נתת", "בנית", "ציירת", "שמעת", "גילית", "ראית",
    "סע", "סעי", "נסה", "נסי", "בחר", "בחרי", "לחץ", "לחצי", "גע", "געי", "תוכל", "תוכלי"].join("|") + ")(?=$|[^א-ת])",
);

beforeEach(() => { h.on = true; });

describe("The Festival of Many Flowers: a real, stock book of the existing reader", () => {
  it("is registered once, under its own id, and is a stock book (no hero slot anywhere)", () => {
    expect(getLibraryBook(FESTIVAL_BOOK_ID)).toBe(book);
    expect(LIBRARY_BOOKS[FESTIVAL_BOOK_ID]).toBe(book);
    expect(isStockLibraryBook(book)).toBe(true);
    for (const p of [book.cover, ...allBookPages(book)]) expect(p.hero, p.id).toBeNull();
    // a hero-bearing book is never stock
    expect(isStockLibraryBook(fiveSmoothStones)).toBe(false);
    expect(isStockLibraryBook({ ...book, cover: { ...book.cover, hero: { pose: "idle", x: 0.5, y: 0.9, scale: 0.4, facing: "right", z: "fr" } } })).toBe(false);
  });

  it("carries ages 5–8 only (60 m and 6–8 y), never a 9–12 band", () => {
    expect(book.ageBands).toEqual(["60m", "6-8y"]);
    expect(book.ageBands).not.toContain("9-12y");
    expect(book.ageBand).toBe("5-8");
  });

  it("marks its text as an editorial candidate: editorial + native Hebrew review pending", () => {
    expect(book.review).toEqual({ status: "editorial + native Hebrew review pending", since: "2026-12-07" });
    expect(book.parent.sourceNote.en).toMatch(/Editorial and native Hebrew review pending/);
    expect(book.parent.sourceNote.en).toMatch(/not film or episode canon/);
    // no reviewed parent binding exists, so the parent host gets nothing from it (B-BOOK-66)
    expect(canonicalBookHandback(book, null)).toBeNull();
  });

  it("tells the pack's beats in order: arrival → idea (the choice) → branch → back row asks for a higher hoop → raising → show → ending", () => {
    expect(book.title).toEqual({ en: "The Festival of Many Flowers", he: "חגיגת הפרחים בעמק" });
    expect(book.pages.map((p) => p.id)).toEqual(["p1", "p2", "p4", "p5", "p6", "p7"]);
    expect(book.decision.pageId).toBe("p2");
    expect(book.rejoinPageId).toBe("p4");
    expect(book.pages[0].text.en).toMatch(/Aya/);
    expect(book.pages[1].text.en).toMatch(/GobGob found a round cloth/);
    expect(book.pages[0].text.en).toContain("Where’s the stage?");
    expect(book.pages[2].text.en).toContain("Higher!");
    expect(book.pages[4].text.en).toMatch(/Tap, tap, tap\. The curtain opened\. “There it is!”/);
    expect(book.pages[5].text.en).toContain("back row");
    expect(book.decision.choices.map((c) => [c.id, c.type, c.branch.length])).toEqual([["a", "easy", 1], ["b", "hard", 1], ["c", "third", 1]]);
    // Every branch has a finite action. A voice ending cannot do the ring tap for the child.
    expect(book.decision.choices[1].branch[0].artStates?.at(-1)).toMatchObject({ waitForTap: true, overlays: ["rings"] });
    expect(book.decision.choices[2].branch[0].repair?.items).toHaveLength(4);
    expect(book.decision.choices[0].branch[0].repair?.items.map((i) => i.id)).toEqual(["flower-1", "flower-2", "flower-3"]);
  });

  it("kid Hebrew is gender-free toward the child: every line's m and f are one string, no singular 'you'", () => {
    const lines = allBookPages(book).flatMap((p) => pageLines(p).map((l) => ({ id: p.id, line: l.line })));
    lines.push({ id: "cover", line: book.cover.text }, { id: "askAfter", line: book.parent.askAfter });
    for (const { id, line } of lines) {
      expect(line.he.m, id).toBe(line.he.f);
      expect(line.en + line.he.m, id).not.toMatch(/\{(?:name|hero)\}/);
      expect(GENDERED_YOU.test(line.he.m), `${id}: ${line.he.m}`).toBe(false);
    }
    for (const c of book.decision.choices) expect(GENDERED_YOU.test(c.label.he), c.id).toBe(false);
    for (const lang of ["en", "he"] as const) expect(GENDERED_YOU.test(valleyBookCopy(lang).make)).toBe(false);
    expect(valleyBookCopy("he").make).toMatch(/[א-ת]/);
  });

  it("every plate is a committed 3:2 file; every overlay and card picture is an existing shipped file", () => {
    for (const plate of Object.values(BOOK_PLATES[FESTIVAL_BOOK_ID])) {
      expect(existsSync(path.join(PUBLIC, plate.file)), plate.file).toBe(true);
      expect(Math.abs(plate.width / plate.height - 1.5)).toBeLessThan(0.01);
      expect(plate.provenance.childFree && plate.provenance.textFree && !!plate.provenance.reviewedBy).toBe(true);
    }
    const files = [
      ...allBookPages(book).flatMap((p) => (p.overlays ?? []).map((o) => o.file)),
      ...Object.values(book.decision.choiceArt ?? {}),
    ];
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) {
      expect(f, f).toMatch(/^\/visuals\/studio-v2\//);
      expect(existsSync(path.join(PUBLIC, f)), f).toBe(true);
    }
  });
});

describe("the shelf: offered to ages 5–8 only", () => {
  const offered = (m: number | null) => stockLibraryBookEntries(child(m), NOW).map((e) => e.book.id);
  it.each([60, 66, 72, 96, 107])("%i months: offered, as a stock entry with no private files", (m) => {
    expect(offered(m)).toContain(FESTIVAL_BOOK_ID);
    const entry = stockLibraryBookEntries(child(m), NOW).find((e) => e.book.id === FESTIVAL_BOOK_ID)!;
    expect(entry.stock).toBe(true);
    expect(entry.doc.files).toEqual([]);
    expect(entry.doc.sheetManifest.poses).toEqual({});
  });
  it.each([36, 48, 59, 108, 120, null])("%s months: not offered (under five, nine and over, or no age)", (m) => {
    expect(offered(m)).not.toContain(FESTIVAL_BOOK_ID);
  });
  it("the stock stand-ins fetch nothing: an empty doc and empty assets", () => {
    expect(stockBookDoc(FESTIVAL_BOOK_ID)).toMatchObject({ bookId: FESTIVAL_BOOK_ID, files: [], bytes: 0 });
    const assets = stockBookAssets(FESTIVAL_BOOK_ID);
    expect(assets.narration).toEqual({ files: {}, cues: {} });
    expect(Object.keys(assets.sheet.poses)).toEqual([]);
  });
});

describe("the ending's one optional hand-off: the Valley Festival", () => {
  const ALL = STUDIO3_ROOM_ORDER;
  it("is offered for this book where the Festival is open (missions on, the Story room open, Stitch Garden's fit)", () => {
    expect(VALLEY_BOOK_MISSION).toEqual({ [FESTIVAL_BOOK_ID]: "valley-festival" });
    for (const m of [60, 72, 96, 107]) for (const lang of ["en", "he"] as const) expect(valleyBookHandoff(FESTIVAL_BOOK_ID, child(m), lang, ALL, NOW), `${m} ${lang}`).toBe("valley-festival");
  });
  it("is never offered for another book, without the Story room, with the missions switch off, or past 8", () => {
    expect(valleyBookHandoff(fiveSmoothStones.id, child(72), "en", ALL, NOW)).toBeNull();
    expect(valleyBookHandoff(null, child(72), "en", ALL, NOW)).toBeNull();
    expect(valleyBookHandoff(FESTIVAL_BOOK_ID, child(72), "en", ALL.filter((r) => r !== "story"), NOW)).toBeNull();
    expect(valleyBookHandoff(FESTIVAL_BOOK_ID, child(108), "en", ALL, NOW)).toBeNull();
    h.on = false;
    expect(valleyBookHandoff(FESTIVAL_BOOK_ID, child(72), "en", ALL, NOW)).toBeNull();
  });

  const CHILD: BookReaderChild = { id: "child-synthetic", name: "Dana", gender: "girl" };
  const end: BookFlowState = { at: END, choiceId: "a", selected: null, repaired: ["flower-1", "flower-2", "flower-3"], dir: 1 };
  const html = (mode: ReadMode, lang: BookLang) => renderToStaticMarkup(
    <div className="arbor-play">
      <BookReader book={book} lang={lang} child={CHILD} onClose={() => {}} dev={false} narration="off" readMode={mode} initialState={end} initialBox={{ width: 390, height: 756 }}
        playMoment={{ label: valleyBookCopy(lang).make, onPlay: () => {} }} />
    </div>,
  );
  it.each(["en", "he"] as const)("%s: alone and together, the true END offers it once, beside Read again and Close", (lang) => {
    for (const mode of ["alone", "together"] as const) {
      const out = html(mode, lang);
      expect(out.match(/data-book-play-moment/g), mode).toHaveLength(1);
      expect(out).toContain(valleyBookCopy(lang).make);
      expect(out).toContain("data-book-read-again");
      expect(out).toContain("data-book-end-close");
    }
  });
  it.each(["en", "he"] as const)("%s: bedtime ends quietly — Goodnight and Close only, no maker prompt", (lang) => {
    const night = html("bedtime", lang);
    expect(night).toContain("data-goodnight");
    expect(night).not.toContain("data-book-play-moment");
    expect(night).not.toContain(valleyBookCopy(lang).make);
    expect(night).not.toContain("data-book-read-again");
    expect(night).toContain("data-book-end-close");
    const closing = book.pages.at(-1)!.closing!;
    expect(night).toContain(lang === "he" ? closing.he.f : closing.en);
    expect(night).not.toContain("Dana");
  });
});

describe("Book choice to Festival stage", () => {
  it.each([
    ["a", "flowers", ["bloom-start", "bloom-end", "bloom-middle"]],
    ["b", "rings", ["ring-middle"]],
    ["c", "both", ["ring-centre", "bloom-top", "bloom-left", "bloom-right", "bloom-bottom"]],
  ] as const)("rejoins with %s and hands over only its design", (choiceId, motif, expected) => {
    for (const lang of ["en", "he"] as const) {
      const out = renderToStaticMarkup(
        <BookReader book={book} lang={lang} child={{ id: "synthetic", name: "Dana", gender: "girl" }} onClose={() => {}} dev={false}
          narration="off" initialState={{ at: "p6", choiceId, selected: null, repaired: [], dir: 1 }} initialBox={{ width: 375, height: 812 }} initialRevealed />
      );
      const shown = [...out.matchAll(/data-book-overlay="((?:bloom|ring)-[^"]+)"/g)].map((m) => m[1]);
      expect(shown).toEqual(expected);
      expect(out).not.toContain('data-hidden=""');
    }
    const open = vi.fn();
    launchValleyBookMission("valley-festival", "synthetic", open, choiceId);
    expect(open).toHaveBeenCalledWith("story");
    expect(festivalBookLaunchFor("synthetic")).toEqual({ childId: "synthetic", motif });
    expect(festivalBookLaunchFor("other")).toBeNull();
    expect(festivalBookLaunchFor("synthetic", Date.now() + VALLEY_LAUNCH_MS + 1)).toBeNull();
    clearValleyLaunch();
    expect(festivalBookLaunchFor("synthetic")).toBeNull();
  });
  it("does not revive a motif on an ordinary launch, a different mission or an unrecognized branch", () => {
    const open = vi.fn();
    launchValleyBookMission("valley-festival", "a", open, "b");
    launchValleyMission("valley-festival", "a", open);
    expect(festivalBookLaunchFor("a")).toBeNull();
    launchValleyBookMission("valley-festival", "a", open, "unknown");
    expect(festivalBookLaunchFor("a")).toBeNull();
    launchValleyBookMission("lantern-run", "a", open, "b");
    expect(open).toHaveBeenCalledTimes(3);
    clearValleyLaunch();
  });
});
