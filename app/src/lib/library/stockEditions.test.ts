import { describe, expect, it } from "vitest";
import { libraryBookEntries, stockBookAssets, stockBookDoc, stockLibraryBookEntries } from "../bookAssets";
import { bookEdition, bookmarkFor, resumeBook } from "./bookBookmarks";
import { COVER, END } from "./bookFlow";
import { FIXTURE_BOOKS, LIBRARY_BOOKS, personalBook, publishedBook, STOCK_LIBRARY_BOOK_IDS } from "./books";
import { bookNarrationFiles, isNameBearing, sharedNarrationUrls, VOICE_FOLDERS } from "./narrationFiles";
import { printableBooks, renderBookPrintHtml } from "./bookPrint";
import { readingInvitation } from "./readingInvitations";

const now = new Date(2026, 11, 13, 12);
const ids = (months: number) => stockLibraryBookEntries({ age: Math.floor(months / 12), ageMonths: months, ageMonthsAsOf: "2026-12-13" }, now).map(e => e.book.id);
const [festival, cloud, muzi, seed, sound, echo] = ["festival-of-many-flowers", "cloud-who-held-it-in", "best-thing-ever", "a-tiny-seed", "last-little-sound", "echo-map"];

describe("published Studio editions", () => {
  it("uses whole birthdays including the 6/7 boundary inside the same school band", () => {
    expect(stockLibraryBookEntries(null)).toEqual([]);
    expect(ids(35)).toEqual([]);
    expect(ids(36)).toEqual([sound]);
    expect(ids(48)).toEqual([muzi, sound]);
    expect(ids(59)).toEqual([muzi, sound]);
    expect(ids(60)).toEqual([festival, cloud, muzi, sound]);
    expect(ids(72)).toEqual([festival, cloud, muzi, seed]);
    expect(ids(83)).toEqual([festival, cloud, muzi, seed]);
    expect(ids(84)).toEqual([festival, cloud, seed]);
    expect(ids(107)).toEqual([festival, cloud, seed]);
    expect(ids(108)).toEqual([echo]);
    expect(ids(155)).toEqual([echo]);
    expect(ids(156)).toEqual([]);
  });

  it("rejects fixture and stock documents at the private door, including empty complete sheets", () => {
    for (const id of [...Object.keys(FIXTURE_BOOKS), "constructor", "__proto__", ...STOCK_LIBRARY_BOOK_IDS]) {
      expect(personalBook(id)).toBeUndefined();
      expect(libraryBookEntries([stockBookDoc(id)])).toEqual([]);
    }
    expect(publishedBook("abrams-long-road")).toBeUndefined();
    expect(personalBook("five-smooth-stones")).toBe(LIBRARY_BOOKS["five-smooth-stones"]);
    expect(stockBookAssets("five-smooth-stones", "en").narration.files).toEqual({});
  });

  for (const id of [festival, cloud, muzi, seed, sound, echo]) {
    it(id + " resolves every spoken line without a profile or remote voice service", () => {
      const book = publishedBook(id)!;
      for (const folder of VOICE_FOLDERS) {
        const { narration, sheet } = stockBookAssets(id, folder);
        const files = bookNarrationFiles(book, folder);
        const urls = sharedNarrationUrls(book, folder);
        expect(sheet.poses).toEqual({});
        expect(files.some(isNameBearing)).toBe(false);
        expect(Object.keys(narration.files)).toHaveLength(files.length);
        for (const { file } of files) {
          expect(narration.files[folder + "/" + file]).toBe(urls[file]);
          expect(urls[file]).toMatch(new RegExp("^/audio/books/" + id + "/studio-v1/(?:en|he-m|he-f)/"));
        }
      }
    });
    it(id + " invites a second reading only from a valid ending and keeps bedtime quiet", () => {
      const book = publishedBook(id)!;
      const edition = bookEdition(book, stockBookDoc(id));
      const row = bookmarkFor(book, edition, { at: END, choiceId: book.decision.choices[0].id });
      const end = resumeBook(book, edition, row);
      expect(readingInvitation(book, end, "alone")).not.toBe(book);
      expect(readingInvitation(book, end, "bedtime")).toBe(book);
      expect(readingInvitation(book, resumeBook(book, "different-edition", row), "alone")).toBe(book);
    });
  }

  it("carries the previous Festival bookmark only on a compatible path", () => {
    const book = publishedBook(festival)!;
    const edition = bookEdition(book, stockBookDoc(festival));
    const prior = { id: festival, v: 1, edition: "v1-d79fa00a-564b02e2", pageId: "p3a", branchId: "a" };
    expect(resumeBook(book, edition, prior).at).toBe("p3a");
    expect(resumeBook(book, edition, { ...prior, branchId: "b" }).at).toBe(COVER);
    expect(resumeBook(book, edition, { ...prior, edition: "unrelated" }).at).toBe(COVER);
  });

  it("credits each licensed story and excludes it from the private print flow", () => {
    for (const id of [muzi, seed]) {
      const book = publishedBook(id)!;
      for (const lang of ["en", "he"] as const) {
        expect(book.credits?.details[lang]).toContain("https://creativecommons.org/licenses/by/4.0/");
        expect(book.credits?.details[lang]).toContain(book.sourceRef);
        expect(printableBooks()).not.toContain(book);
        expect(renderBookPrintHtml({ bookId: id, child: { name: "Synthetic", gender: "boy" }, now, origin: "", lang })).toBeNull();
      }
    }
  });
});
