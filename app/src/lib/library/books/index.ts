/**
 * lib/library/books — B-BOOK-02: the authored books of the new kid library and
 * their plate tables. The production library uses real books only; the DEV
 * review route (components/library/devBookRoute.tsx) also opens engine fixtures.
 *
 * - LIBRARY_BOOKS: real books — "Five Smooth Stones" (the proof, RULINGS BR1).
 * - FIXTURE_BOOKS: "Abram's Long Road", the engine's test fixture, reviewable
 *   on the DEV route.
 * - STOCK_LIBRARY_BOOK_IDS: the real books with NO hero slot on any page ("The Festival of Many
 *   Flowers", the valley's own book): they need no private hero sheet, so the kid door offers them
 *   to every child whose age band they carry (lib/bookAssets stockLibraryBookEntries).
 */
import type { BookPlate, PlateTable } from "../bookPlates";
import { getPlanFixtureBook } from "../plans/planBooks";
import { planPlateTable } from "../plans/planPlates";
import { isPlanBook, type AnyBook, type Book } from "../types";
import { abramsLongRoad, abramsLongRoadPlates } from "./abramsLongRoad";
import { fiveSmoothStones, fiveSmoothStonesPlates } from "./fiveSmoothStones";
import { festivalOfManyFlowers, festivalOfManyFlowersPlates } from "./festivalOfManyFlowers";

export const LIBRARY_BOOKS: Readonly<Record<string, Book>> = {
  [fiveSmoothStones.id]: fiveSmoothStones,
  [festivalOfManyFlowers.id]: festivalOfManyFlowers,
};

/** The book the DEV review route opens when none is named. */
export const DEFAULT_REVIEW_BOOK = fiveSmoothStones.id;

export const FIXTURE_BOOKS: Readonly<Record<string, Book>> = {
  [abramsLongRoad.id]: abramsLongRoad,
};

/** Plate tables, keyed by book id. */
export const BOOK_PLATES: Readonly<Record<string, PlateTable>> = {
  [fiveSmoothStones.id]: fiveSmoothStonesPlates,
  [festivalOfManyFlowers.id]: festivalOfManyFlowersPlates,
  [abramsLongRoad.id]: abramsLongRoadPlates,
};

const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** The real books every eligible child may open without private files (no hero anywhere). */
export const STOCK_LIBRARY_BOOK_IDS: readonly string[] = [festivalOfManyFlowers.id];

/** A stock book: registered as one AND no page (cover, linear, branch, after-repair) has a hero
 *  slot, so nothing in it can ask for a child's private sheet. */
export function isStockLibraryBook(book: Book): boolean {
  if (!STOCK_LIBRARY_BOOK_IDS.includes(book.id) || !own(LIBRARY_BOOKS, book.id) || LIBRARY_BOOKS[book.id] !== book) return false;
  const pages = [book.cover, ...book.pages, ...book.decision.choices.flatMap((c) => c.branch)];
  return pages.every((p) => !p.hero && !p.repair?.heroAfter && !Object.keys(p.heroAlt ?? {}).length);
}

/** Production catalogue: authored real books only. Test fixtures are never child-shelf entries. */
export function getLibraryBook(id: string): Book | undefined {
  return own(LIBRARY_BOOKS, id) ? LIBRARY_BOOKS[id] : undefined;
}

export function getPlate(bookId: string, plateId: string): BookPlate | undefined {
  const table = own(BOOK_PLATES, bookId) ? BOOK_PLATES[bookId] : undefined;
  return table && own(table, plateId) ? table[plateId] : undefined;
}

/** Every book the DEV route and the tests know (real + fixtures). */
export function allBooks(): Book[] {
  return [...Object.values(LIBRARY_BOOKS), ...Object.values(FIXTURE_BOOKS)];
}

/** B-BOOK-75: a book of ANY kind the DEV route and the tests know — a real or
 *  fixture canonical book, else a composed fixture PLAN book (`<pattern>--demo`).
 *  Production plan books are per-child documents (lib/library/plans/planBookDoc),
 *  never looked up here. */
export function getAnyBook(id: string): AnyBook | undefined {
  return getLibraryBook(id) ?? (own(FIXTURE_BOOKS, id) ? FIXTURE_BOOKS[id] : undefined) ?? getPlanFixtureBook(id);
}

/** The plate table a book reads from: its own (canonical) or its pattern's
 *  shared table (plan). */
export function bookPlatesFor(book: AnyBook): PlateTable {
  if (isPlanBook(book)) return planPlateTable(book.pattern);
  return own(BOOK_PLATES, book.id) ? BOOK_PLATES[book.id] : {};
}
