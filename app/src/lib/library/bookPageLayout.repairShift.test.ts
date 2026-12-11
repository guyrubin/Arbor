/**
 * Wave 9 (11 Dec 2026): on phones the stacked picture was sized per repair
 * state — the prompt row (56 px) and the after-repair words changed the room
 * the words took, so the picture window changed width/height (and its crop)
 * the moment a flower was sewn on: the picture jumped under the child's
 * finger. A repair page now lays its picture out for the tightest of its
 * states (`LayoutContent.repairStates`), so every state of the same page
 * shares one window — while every cast member stays whole (wave 8
 * `wholeCastWindow`) and the words still fit without scrolling.
 */
import { describe, expect, it } from "vitest";
import { allBooks, bookPlatesFor } from "./books";
import { bookChoices } from "./bookShape";
import { readPath } from "./bookFlow";
import { computeBookPageLayout, type BookPageLayout, type LayoutContent } from "./bookPageLayout";
import { festivalOfManyFlowers } from "./books/festivalOfManyFlowers";
import { pageParagraphs, paragraphChars, repairStateParagraphs } from "./bookText";
import type { BookLang, HeGender, Page } from "./types";
import { DEVICE_VIEWPORTS } from "../../../scripts/capture/release-config.mjs";

const NAME = "Alexander";
const PHONES = DEVICE_VIEWPORTS.filter((cell) => /^(se|mobile|safari|plus|landscape)-/.test(cell.id));

/** The reader's content for one repair state (BookReader builds the same). */
function stateContent(page: Page, lang: BookLang, gender: HeGender, choiceId: string, done: string[], withStates = true): LayoutContent {
  const ids = page.repair!.items.map((it) => it.id);
  const paras = paragraphChars(pageParagraphs(page, { lang, gender, choiceId, repaired: done }), NAME);
  const repairStates = repairStateParagraphs(page, { lang, gender, choiceId }).map((s) => ({ paras: paragraphChars(s.paras, NAME), prompt: s.prompt }));
  return { paras, prompt: done.length < ids.length, ...(withStates ? { repairStates } : {}) };
}

/** Every state the child can see: none done, each set of items done, all done. */
function doneSets(page: Page): string[][] {
  const ids = page.repair!.items.map((it) => it.id);
  if (page.repair!.ordered) return ids.map((_, k) => ids.slice(0, k)).concat([ids]);
  return Array.from({ length: 1 << ids.length }, (_, m) => ids.filter((_, i) => m & (1 << i)));
}

const repairPages = allBooks().flatMap((book) =>
  bookChoices(book).flatMap((choice) => readPath(book, choice.id).filter((p) => p.repair).map((page) => ({ book, page, choiceId: choice.id }))),
);

function spriteCut(l: BookPageLayout, page: Page): string | null {
  for (const o of page.overlays ?? []) {
    const w = o.scale * l.plate.h * (o.aspect ?? 1);
    const x = l.plate.x + o.x * l.plate.w - (o.anchor === "center" ? 0.5 : o.footX ?? 0.5) * w;
    if (w > l.art.w) continue; // a dust cloud wider than the window (wholeCastWindow ignores it)
    const inside = x >= l.art.x - 0.5 && x + w <= l.art.x + l.art.w + 0.5;
    const outside = x + w <= l.art.x + 0.5 || x >= l.art.x + l.art.w - 0.5;
    if (!inside && !outside) return o.id;
  }
  return null;
}

describe("a repair page keeps one picture on phones (wave 9)", () => {
  it("there are repair pages to check in every book that has one", () => {
    expect(repairPages.length).toBeGreaterThan(0);
    expect(repairPages.some((r) => r.book.id === festivalOfManyFlowers.id)).toBe(true);
  });

  it("every repair page, path, EN/HE, gender and phone box: the window is the same in every repair state", () => {
    for (const cell of PHONES) {
      const box = { width: cell.w, height: cell.h - 56 };
      const lang = cell.lang as BookLang;
      for (const { book, page, choiceId } of repairPages) {
        const plate = bookPlatesFor(book)[page.plateId];
        for (const gender of ["m", "f"] as const) {
          const shown = doneSets(page).map((done) => {
            const all = done.length === page.repair!.items.length;
            const slot = all && page.repair!.heroAfter ? page.repair!.heroAfter : page.hero;
            return computeBookPageLayout(page, box, lang, { plate, slot, content: stateContent(page, lang, gender, choiceId, done) });
          });
          const tag = `${book.id}/${cell.id}/${page.id}/${choiceId}/${gender}`;
          for (const l of shown) {
            expect(l.art, tag).toEqual(shown[0].art);
            expect(l.plate, tag).toEqual(shown[0].plate);
            expect(l.crop.x0, tag).toBeCloseTo(shown[0].crop.x0, 9);
            expect(l.crop.x1, tag).toBeCloseTo(shown[0].crop.x1, 9);
            // wave 8 still holds: no cast member cut at the picture's edge
            expect(spriteCut(l, page), tag).toBeNull();
          }
        }
      }
    }
  });

  it("an upright tablet (768x1024, 820x1180) keeps one picture through the repair too", () => {
    for (const [w, h] of [[768, 1024], [820, 1180]]) for (const lang of ["en", "he"] as const) {
      const box = { width: w, height: h - 56 };
      for (const { book, page, choiceId } of repairPages) {
        const plate = bookPlatesFor(book)[page.plateId];
        const shown = doneSets(page).map((done) => computeBookPageLayout(page, box, lang, { plate, content: stateContent(page, lang, "f", choiceId, done) }));
        for (const l of shown) {
          expect(l.mode).toBe("stacked");
          expect(l.art, `${book.id}/${w}/${lang}/${page.id}`).toEqual(shown[0].art);
          expect(l.crop, `${book.id}/${w}/${lang}/${page.id}`).toEqual(shown[0].crop);
        }
      }
    }
  });

  it("the words still fit wherever they fit before (the picture only ever yields)", () => {
    for (const cell of PHONES) {
      const box = { width: cell.w, height: cell.h - 56 };
      const lang = cell.lang as BookLang;
      for (const { book, page, choiceId } of repairPages) {
        const plate = bookPlatesFor(book)[page.plateId];
        for (const done of doneSets(page)) {
          const was = computeBookPageLayout(page, box, lang, { plate, content: stateContent(page, lang, "f", choiceId, done, false) });
          const now = computeBookPageLayout(page, box, lang, { plate, content: stateContent(page, lang, "f", choiceId, done) });
          const tag = `${book.id}/${cell.id}/${page.id}/${done.join("+")}`;
          if (was.fits) expect(now.fits, tag).toBe(true);
          expect(now.art.h, tag).toBeLessThanOrEqual(was.art.h);
          expect(now.typePx, tag).toBe(was.typePx);
          // never stretched: the plate keeps its own aspect
          expect(now.plate.w / now.plate.h, tag).toBeCloseTo(plate.width / plate.height, 5);
        }
      }
    }
  });

  it("the bug it fixes: without the states the Festival's p3a picture moved on the shortest phones", () => {
    const page = repairPages.find((r) => r.book.id === festivalOfManyFlowers.id && r.page.id === "p3a")!.page;
    const plate = bookPlatesFor(festivalOfManyFlowers)[page.plateId];
    const ids = page.repair!.items.map((it) => it.id);
    for (const id of ["se-en", "safari-en", "safari-he"]) {
      const cell = DEVICE_VIEWPORTS.find((c) => c.id === id)!;
      const box = { width: cell.w, height: cell.h - 56 };
      const lang = cell.lang as BookLang;
      const at = (done: string[], withStates: boolean) => computeBookPageLayout(page, box, lang, { plate, content: stateContent(page, lang, "f", "a", done, withStates) });
      expect(at([], false).art, id).not.toEqual(at(ids, false).art);
      expect(at([], true).art, id).toEqual(at(ids, true).art);
    }
  });

  it("a measured give moves every state's picture alike", () => {
    const page = repairPages.find((r) => r.book.id === festivalOfManyFlowers.id && r.page.id === "p3a")!.page;
    const plate = bookPlatesFor(festivalOfManyFlowers)[page.plateId];
    const ids = page.repair!.items.map((it) => it.id);
    const box = { width: 375, height: 667 - 56 };
    for (const give of [0, 7, 30, 500]) {
      const a = computeBookPageLayout(page, box, "en", { plate, artGive: give, content: stateContent(page, "en", "f", "a", []) });
      const b = computeBookPageLayout(page, box, "en", { plate, artGive: give, content: stateContent(page, "en", "f", "a", ids) });
      expect(b.art, `give ${give}`).toEqual(a.art);
      expect(b.crop, `give ${give}`).toEqual(a.crop);
    }
  });

  it("repairStateParagraphs: ordered → each prefix; unordered → each set; the reader's current state is among them", () => {
    for (const { page, choiceId } of repairPages) {
      const states = repairStateParagraphs(page, { lang: "en", gender: "f", choiceId });
      const n = page.repair!.items.length;
      expect(states.length).toBe(page.repair!.ordered ? n + 1 : 1 << n);
      expect(states.filter((s) => !s.prompt)).toHaveLength(1);
      for (const done of doneSets(page)) {
        const cur = paragraphChars(pageParagraphs(page, { lang: "en", gender: "f", choiceId, repaired: done }), NAME);
        expect(states.some((s) => JSON.stringify(paragraphChars(s.paras, NAME)) === JSON.stringify(cur))).toBe(true);
      }
    }
    expect(repairStateParagraphs(festivalOfManyFlowers.cover, { lang: "en", gender: "f", choiceId: null })).toEqual([]);
  });
});
