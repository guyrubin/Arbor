/** Published books and illustration tables. Only the development resolver can read fixtures.
 * A stock title carries no private sheet and is always resolved against the active child. */
import type { BookPlate, PlateTable } from "../bookPlates";
import { getPlanFixtureBook } from "../plans/planBooks";
import { planPlateTable } from "../plans/planPlates";
import { isPlanBook, type AnyBook, type Book } from "../types";
import { abramsLongRoad, abramsLongRoadPlates } from "./abramsLongRoad";
import { fiveSmoothStones, fiveSmoothStonesPlates } from "./fiveSmoothStones";
import { festivalOfManyFlowers, festivalOfManyFlowersPlates } from "./festivalOfManyFlowers";
import { lastLittleSound, lastLittleSoundPlates } from "./lastLittleSound";
import { bestThingEver, bestThingEverPlates } from "./bestThingEver";
import { cloudWhoHeldItIn, cloudWhoHeldItInPlates } from "./cloudWhoHeldItIn";
import { echoMap, echoMapPlates } from "./echoMap";
import { aTinySeed, aTinySeedPlates } from "./aTinySeed";

export const LIBRARY_BOOKS: Readonly<Record<string, Book>> = {
  [fiveSmoothStones.id]: fiveSmoothStones,
  [festivalOfManyFlowers.id]: festivalOfManyFlowers,
  [cloudWhoHeldItIn.id]: cloudWhoHeldItIn,
  [aTinySeed.id]: aTinySeed,
  [echoMap.id]: echoMap,
  [bestThingEver.id]: bestThingEver,
  [lastLittleSound.id]: lastLittleSound,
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
  [cloudWhoHeldItIn.id]: cloudWhoHeldItInPlates,
  [aTinySeed.id]: aTinySeedPlates,
  [echoMap.id]: echoMapPlates,
  [bestThingEver.id]: bestThingEverPlates,
  [lastLittleSound.id]: lastLittleSoundPlates,
  [abramsLongRoad.id]: abramsLongRoadPlates,
};

const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** Half-open month ranges, bounded even where a canonical band spans the last birthday.
 * Each title can be withdrawn independently without removing its files or bookmarks. */
export const STOCK_EDITIONS: Readonly<Record<string, { from: number; until: number; enabled: boolean }>> = {
  "festival-of-many-flowers": { from: 60, until: 108, enabled: true },
  "cloud-who-held-it-in": { from: 60, until: 108, enabled: true },
  "best-thing-ever": { from: 48, until: 84, enabled: true },
  "a-tiny-seed": { from: 72, until: 108, enabled: true },
  "last-little-sound": { from: 36, until: 72, enabled: true },
  "echo-map": { from: 108, until: 156, enabled: true },
};
export const STOCK_LIBRARY_BOOK_IDS = Object.keys(STOCK_EDITIONS).filter(id => STOCK_EDITIONS[id].enabled);

export function publishedBook(id: string): Book | undefined {
  return own(LIBRARY_BOOKS, id) && (!own(STOCK_EDITIONS, id) || STOCK_EDITIONS[id].enabled) ? LIBRARY_BOOKS[id] : undefined;
}

/** Device and server builders may only personalize a published private title. */
export function personalBook(id: string): Book | undefined {
  return own(STOCK_EDITIONS, id) ? undefined : publishedBook(id);
}

/** A stock book: registered as one AND no page (cover, linear, branch, after-repair) has a hero
 *  slot, so nothing in it can ask for a child's private sheet. */
export function isStockLibraryBook(book: Book): boolean {
  if (!STOCK_LIBRARY_BOOK_IDS.includes(book.id) || !own(LIBRARY_BOOKS, book.id) || LIBRARY_BOOKS[book.id] !== book) return false;
  const pages = [book.cover, ...book.pages, ...book.decision.choices.flatMap((c) => c.branch)];
  return pages.every((p) => !p.hero && !p.repair?.heroAfter && !Object.keys(p.heroAlt ?? {}).length);
}

/** Runtime lookup respects withdrawal and excludes unpublished fixtures. */
export function getLibraryBook(id: string): Book | undefined {
  return publishedBook(id);
}

/** Development review and editorial scripts only, including canonical fixtures. */
export function getReviewBook(id: string): Book | undefined {
  if (own(LIBRARY_BOOKS, id)) return LIBRARY_BOOKS[id];
  return own(FIXTURE_BOOKS, id) ? FIXTURE_BOOKS[id] : undefined;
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
  return getReviewBook(id) ?? getPlanFixtureBook(id);
}

/** The plate table a book reads from: its own (canonical) or its pattern's
 *  shared table (plan). */
export function bookPlatesFor(book: AnyBook): PlateTable {
  if (isPlanBook(book)) return planPlateTable(book.pattern);
  return own(BOOK_PLATES, book.id) ? BOOK_PLATES[book.id] : {};
}
