/**
 * KS3-I C8 (UX-8): in the library grid a title-card cover already prints the book's title, so
 * the caption under it is kept only as the button's accessible name (never shown twice); and
 * neighbouring title cards stand on different shipped, hero-free Studio plates (by pack, moved
 * on when the tile before or above shows the same plate). No new assets.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { HeroPackId } from "../../types";
import { KID_THEME_IDS, kidArt, storyCoverArt, type KidThemeId } from "../../lib/kidThemeManifest";
import { KID_BOOK_PLATES, KidBookCover, KidBookTitleCard, kidBookFallbackArt, kidBookPlates } from "./KidBookCover";

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "public");
const NO_COVER = "synthetic-story-without-a-cover";
const TITLE = "The Synthetic Lantern";
const cover = (over: Partial<React.ComponentProps<typeof KidBookCover>> = {}) => renderToStaticMarkup(
  <KidBookCover storyId={NO_COVER} title={TITLE} pack="courage" theme="film3d" readLabel="I read this" onOpen={() => {}} layout="grid" {...over} />,
);
/** Text a sighted child sees: the markup minus anything visually hidden (clip) or aria-hidden. */
const shownTitles = (html: string, title: string) => {
  const visible = html
    .replace(/<span[^>]*clip:rect\(0 0 0 0\)[^>]*>[^<]*<\/span>/g, "");
  return visible.split(title).length - 1;
};

describe("KS3-I C8: the library grid shows each title once", () => {
  it("a title-card cover in the grid prints the title once; the caption stays as the accessible name", () => {
    expect(storyCoverArt("film3d", NO_COVER)).toBeNull();
    const html = cover();
    expect(html).toContain("data-kid-book-titlecard");
    expect(html).toContain('data-kid-book-caption="named"');
    expect(shownTitles(html, TITLE)).toBe(1);
    // the button still carries the title as text outside the aria-hidden card: its accessible name is unchanged
    expect(html).toMatch(new RegExp(`data-kid-book-caption="named"[^>]*>${TITLE}</span>`));
  });
  it("the home row keeps its caption (the row's covers are small)", () => {
    const html = cover({ layout: "row" });
    expect(html).not.toContain("data-kid-book-caption");
  });
});

describe("KS3-I C8: title-card plates", () => {
  it("every plate is a shipped, hero-free Studio picture in every theme", () => {
    for (const theme of KID_THEME_IDS as readonly KidThemeId[]) for (const plate of KID_BOOK_PLATES) {
      const art = kidBookFallbackArt(theme, plate);
      expect(art, `${theme} ${plate}`).not.toBeNull();
      expect(art!.hasHero).toBe(false);
      expect(art!.src480).toBe(kidArt(theme, plate)!.src480);
      expect(existsSync(path.join(PUBLIC, art!.src480)), art!.src480).toBe(true);
    }
  });
  it("the default plate is still the reading room (other callers unchanged)", () => {
    expect(kidBookFallbackArt("film3d")!.src480).toBe(kidArt("film3d", "studio.portal.stories")!.src480);
    const html = renderToStaticMarkup(<span><KidBookTitleCard title="Book" pack="truth" theme="film3d" /></span>);
    expect(html).toContain(`src="${kidArt("film3d", "studio.portal.stories")!.src480}"`);
  });
  it("a card shows the plate it is given", () => {
    const html = renderToStaticMarkup(<span><KidBookTitleCard title="Book" pack="truth" theme="film3d" plate="studio.portal.feelings" /></span>);
    expect(html).toContain('data-kid-book-plate="studio.portal.feelings"');
    expect(html).toContain(`src="${kidArt("film3d", "studio.portal.feelings")!.src480}"`);
  });
  it("each pack starts on its own plate", () => {
    const packs: HeroPackId[] = ["wisdom", "courage", "growth", "truth", "responsibility"];
    const plates = packs.map((pack) => kidBookPlates([{ pack, titleCard: true }])[0]);
    expect(new Set(plates).size).toBe(packs.length);
  });
  it("adjacent title cards (before and above, two columns) never share a plate, even in one pack", () => {
    for (const columns of [2, 3]) {
      const books = Array.from({ length: 12 }, (_, i) => ({ pack: (i % 3 === 0 ? "growth" : "courage") as HeroPackId, titleCard: i !== 5 }));
      const plates = kidBookPlates(books, columns);
      expect(plates[5]).toBeUndefined();
      plates.forEach((plate, i) => {
        if (!plate) return;
        if (i % columns !== 0 && plates[i - 1]) expect(plate, `${i} vs before`).not.toBe(plates[i - 1]);
        if (plates[i - columns]) expect(plate, `${i} vs above`).not.toBe(plates[i - columns]);
      });
    }
  });
  it("a run of title cards from ONE pack differs from the tile before and above at every column count", () => {
    for (const pack of ["wisdom", "courage", "growth", "truth", "responsibility"] as HeroPackId[]) {
      for (let columns = 1; columns <= 8; columns++) {
        const plates = kidBookPlates(Array.from({ length: 24 }, () => ({ pack, titleCard: true })), columns);
        plates.forEach((plate, i) => {
          expect(plate, `${pack} ${columns} cols #${i}`).toBeDefined();
          if (i % columns !== 0) expect(plate, `${pack} ${columns} cols #${i} vs before`).not.toBe(plates[i - 1]);
          if (i >= columns) expect(plate, `${pack} ${columns} cols #${i} vs above`).not.toBe(plates[i - columns]);
        });
      }
    }
  });
  it("the library feeds the grid's measured column count, not a fixed two", () => {
    const lib = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "KidLibrary.tsx"), "utf8");
    expect(lib).toMatch(/kidBookPlates\([\s\S]*?,\s*columns\)/);
    expect(lib).toContain("getComputedStyle(el).gridTemplateColumns");
    expect(lib).toContain("new ResizeObserver(measure)");
    expect(lib).toContain("ref={setGrid}");
  });
  it("a book with its own cover takes no plate", () => {
    expect(kidBookPlates([{ pack: "courage", titleCard: false }])).toEqual([undefined]);
  });
});
