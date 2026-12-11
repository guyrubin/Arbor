/**
 * B-BOOK-03 — computeBookPageLayout: one pure function, every rect.
 * - No stretch: wide, the art rect has the plate's own aspect (1920x1080 and
 *   1280x800 viewports, minus the 72 px reader bar).
 * - Facing pages: the text page never intersects the art. Spread pages: the
 *   paper panel sits inside the plate and never covers the hero's body (or the
 *   page falls back to facing).
 * - At 375x812 (minus the 56 px bar) the art is a 3:4 window that holds the
 *   hero, the after-repair hero and every repair item.
 * - Hebrew swaps the text page to the left; the art is not mirrored.
 * - The words fit (estimated) at >= the --kid-t-book floor (a dense page at
 *   1280 may step down <= 4 px).
 */
import { describe, expect, it } from "vitest";
import { abramsLongRoad } from "./books/abramsLongRoad";
import { fiveSmoothStones } from "./books/fiveSmoothStones";
import { bookPlatesFor, getPlate } from "./books";
import { PLAN_FIXTURE_BOOKS } from "./plans/planBooks";
import { bookChoices, decisionOf } from "./bookShape";
import { readPath } from "./bookFlow";
import { computeBookPageLayout, estimateTextHeight, kidBookTokenPx, overlapArea, phoneWindow, planChoices, plansHeight, platePoint, stackedArtFloors, wholeCastWindow, type Box, type LayoutContent } from "./bookPageLayout";
import { festivalOfManyFlowers } from "./books/festivalOfManyFlowers";
import { heroDisplayName, lineFor, pageParagraphs, paragraphChars } from "./bookText";
import type { BookLang, Page } from "./types";
import { DEVICE_VIEWPORTS } from "../../../scripts/capture/release-config.mjs";

const SPREAD_BOXES: Box[] = [
  { width: 1920, height: 1080 - 72 },
  { width: 1280, height: 800 - 72 },
];
const PHONE: Box = { width: 375, height: 812 - 56 };
const LANGS: BookLang[] = ["en", "he"];
const NAME = heroDisplayName({ name: "Dylan" });

const book = abramsLongRoad;
const plateOf = (page: Page) => getPlate(book.id, page.plateId)!;
const choiceOf = (page: Page) => book.decision.choices.find((c) => c.branch.some((p) => p.id === page.id))?.id ?? "b";
const pages: Page[] = [book.cover, ...book.pages, ...book.decision.choices.flatMap((c) => c.branch)];

/** Every state a page is shown in: the decision page with its cards, a repair
 *  page before and after it is done, rejoin/ending pages with each echo. */
function states(page: Page, lang: BookLang): { content: LayoutContent; repaired: boolean }[] {
  if (page.id === "cover") return [{ content: { paras: [book.coverLine[lang].length], title: book.title[lang].length }, repaired: false }];
  const out: { content: LayoutContent; repaired: boolean }[] = [];
  const choiceIds = page.echo ? Object.keys(page.echo) : [choiceOf(page)];
  for (const choiceId of choiceIds) {
    for (const repaired of page.repair ? [false, true] : [false]) {
      for (const gender of ["m", "f"] as const) {
        const paras = paragraphChars(pageParagraphs(page, { lang, gender, choiceId, repaired }), NAME);
        out.push({
          repaired,
          content: { paras, choices: page.id === book.decision.pageId ? book.decision.choices.length : undefined, prompt: !!page.repair && !repaired },
        });
      }
    }
  }
  return out;
}

const layout = (page: Page, box: Box, lang: BookLang, content: LayoutContent, repaired = false) =>
  computeBookPageLayout(page, box, lang, { content, plate: plateOf(page), slot: repaired ? page.repair?.heroAfter ?? page.hero : page.hero });

describe("wide: the whole plate at its own aspect, never stretched", () => {
  it.each(SPREAD_BOXES)("$width x $height", (box) => {
    for (const lang of LANGS) {
      for (const page of pages) {
        for (const { content, repaired } of states(page, lang)) {
          const l = layout(page, box, lang, content, repaired);
          expect(l.mode).toBe("wide");
          expect(Math.abs(l.art.w / l.art.h - 1.5)).toBeLessThan(0.01);
          expect(l.plate).toEqual(l.art);
          expect(l.crop).toEqual({ x0: 0, x1: 1 });
          expect(l.book.x).toBeGreaterThanOrEqual(0);
          expect(l.book.y).toBeGreaterThanOrEqual(0);
          expect(l.book.x + l.book.w).toBeLessThanOrEqual(box.width);
          expect(l.book.y + l.book.h).toBeLessThanOrEqual(box.height);
          expect(l.art.x).toBeGreaterThan(l.artPage.x);
          expect(l.art.x + l.art.w).toBeLessThan(l.artPage.x + l.artPage.w);
          expect(l.fits, `${lang} ${page.id}`).toBe(true);
          const token = Math.ceil(kidBookTokenPx(box.width));
          const floor = box.width >= 1920 ? token : Math.max(20, token - 4);
          expect(l.typePx, `${box.width} ${lang} ${page.id}`).toBeGreaterThanOrEqual(floor);
          if (l.hero) expect(l.hero.inWindow, `${page.id} hero inside the plate`).toBe(true);
          if (l.pageType === "facing") {
            expect(overlapArea(l.textPage, l.art), `${box.width} ${lang} ${page.id}`).toBe(0);
          } else {
            // a spread panel lies inside the plate and never covers the hero's body
            expect(l.textPage.x).toBeGreaterThanOrEqual(l.art.x);
            expect(l.textPage.y).toBeGreaterThanOrEqual(l.art.y);
            expect(l.textPage.x + l.textPage.w).toBeLessThanOrEqual(l.art.x + l.art.w);
            expect(l.textPage.y + l.textPage.h).toBeLessThanOrEqual(l.art.y + l.art.h);
            if (l.heroBody) expect(overlapArea(l.textPage, l.heroBody), `${box.width} ${lang} ${page.id} panel vs hero`).toBe(0);
          }
        }
      }
    }
  });

  it("at 1920x1080 a facing page has big art and large type (>= 30 px)", () => {
    const l = computeBookPageLayout(book.pages[0], SPREAD_BOXES[0], "en", { content: { paras: [180] } });
    expect(l.pageType).toBe("facing");
    expect(l.art.h).toBeGreaterThanOrEqual(760);
    expect(l.typePx).toBeGreaterThanOrEqual(30);
  });

  it("fix round 1: a spread page whose words do not fit its calm rect falls back to facing (no card over the art)", () => {
    for (const page of pages.filter((p) => p.type === "spread" && p.id !== "cover")) {
      for (const lang of LANGS) {
        for (const { content } of states(page, lang)) {
          const l = layout(page, SPREAD_BOXES[0], lang, content);
          expect(l.pageType, `${lang} ${page.id}`).toBe("facing");
          expect(overlapArea(l.textPage, l.art)).toBe(0);
        }
      }
    }
  });

  it("a spread is honoured only when the words + controls fit INSIDE the authored calm rect", () => {
    const roomy: Page = { ...book.pages[0], type: "spread", hero: { ...book.pages[0].hero!, x: 0.85, scale: 0.3 }, textRect: [0.03, 0.03, 0.6, 0.7] };
    const l = computeBookPageLayout(roomy, SPREAD_BOXES[0], "en", { content: { paras: [80] } });
    expect(l.pageType).toBe("spread");
    const zone = { x: l.art.x + 0.03 * l.art.w, y: l.art.y + 0.03 * l.art.h, w: 0.57 * l.art.w, h: 0.67 * l.art.h };
    expect(l.textPage.x).toBeCloseTo(zone.x, 3);
    expect(l.textPage.y + l.textPage.h).toBeLessThanOrEqual(zone.y + zone.h + 0.01);
    const thin: Page = { ...roomy, textRect: [0.03, 0.03, 0.45, 0.22] };
    expect(computeBookPageLayout(thin, SPREAD_BOXES[0], "en", { content: { paras: [200] } }).pageType).toBe("facing");
  });

  it("a spread whose zones all cover the hero falls back to facing", () => {
    const page: Page = { ...book.pages[0], type: "spread", hero: { pose: "stand", x: 0.5, y: 0.98, scale: 0.9, facing: "right", z: "fr" } };
    const l = computeBookPageLayout(page, SPREAD_BOXES[0], "en", { content: { paras: [200] } });
    expect(l.pageType).toBe("facing");
  });
});

describe("stacked at 375x812: a 3:4 window that holds the hero and the repair items", () => {
  it("every page, both languages, before and after the repair", () => {
    for (const lang of LANGS) {
      for (const page of pages) {
        for (const { content, repaired } of states(page, lang)) {
          const l = layout(page, PHONE, lang, content, repaired);
          expect(l.mode).toBe("stacked");
          expect(Math.abs(l.art.w / l.art.h - 0.75)).toBeLessThan(0.01);
          expect(Math.abs(l.plate.w / l.plate.h - 1.5)).toBeLessThan(0.001);
          expect(l.crop.x1 - l.crop.x0).toBeCloseTo(0.5, 6);
          expect(l.crop.x0).toBeGreaterThanOrEqual(0);
          expect(l.crop.x1).toBeLessThanOrEqual(1);
          if (l.hero) expect(l.hero.inWindow, `${lang} ${page.id} repaired=${repaired}`).toBe(true);
          for (const it of page.repair?.items ?? []) {
            const p = platePoint(l, it.x, it.y);
            expect(p.x, `${page.id} ${it.id} in window`).toBeGreaterThan(l.art.x);
            expect(p.x).toBeLessThan(l.art.x + l.art.w);
          }
          expect(l.fits, `${lang} ${page.id} fits`).toBe(true);
          expect(l.art.x).toBeGreaterThanOrEqual(0);
          expect(l.art.x + l.art.w).toBeLessThanOrEqual(PHONE.width);
          expect(l.textPage.y + l.textPage.h).toBeLessThanOrEqual(PHONE.height);
          // fix round 2: nothing rides over the art any more, the decision page included
          expect(overlapArea(l.textPage, l.art)).toBe(0);
          expect(l.sheetOverlap).toBe(0);
          expect(l.art.w).toBeGreaterThanOrEqual(300);
        }
      }
    }
  });

  it("the window starts at the page override, else the plate's authored window, and moves only as far as the hero needs", () => {
    const p2 = book.pages.find((p) => p.id === "p2")!;
    const win = phoneWindow({ ...p2, phoneCrop: 0.75 }, p2.hero, { width: 1536, height: 1024 });
    const half = p2.hero!.scale / 1.5 / 2;
    expect(win.x0).toBeLessThanOrEqual(p2.hero!.x - half);
    expect(win.x1 - win.x0).toBeCloseTo(0.5, 6);
    const p5 = book.pages.find((p) => p.id === "p5")!;
    expect(phoneWindow(p5, p5.hero, { width: 1536, height: 1024 })).toEqual({ x0: 0.25, x1: 0.75 });
    // no page override → the plate's window
    const noOverride: Page = { ...p5, phoneCrop: undefined, hero: { ...p5.hero!, x: 0.6, scale: 0.2 } };
    const w = phoneWindow(noOverride, noOverride.hero, { width: 1536, height: 1024, window: { cx: 0.6 } });
    expect((w.x0 + w.x1) / 2).toBeCloseTo(0.6, 6);
  });
});

describe("Hebrew swaps the text side; the art is not mirrored", () => {
  it.each(SPREAD_BOXES)("$width x $height", (box) => {
    const page = book.pages[0];
    const en = computeBookPageLayout(page, box, "en");
    const he = computeBookPageLayout(page, box, "he");
    expect(en.textPage.x).toBeGreaterThan(en.art.x);
    expect(he.textPage.x).toBeLessThan(he.art.x);
    expect(en.spine).toBe("left");
    expect(he.spine).toBe("right");
    expect(he.dir).toBe("rtl");
    expect(he.hero!.flip).toBe(en.hero!.flip);
    expect((he.hero!.x - he.art.x) / he.art.w).toBeCloseTo((en.hero!.x - en.art.x) / en.art.w, 6);
  });
});

describe("hero, shadow and the feet anchor", () => {
  it("the sprite box stands on the slot's feet point; the shadow sits under the feet", () => {
    const p1 = book.pages[0];
    const l = computeBookPageLayout(p1, SPREAD_BOXES[0], "en");
    const s = p1.hero!;
    expect(l.hero!.h).toBeCloseTo(s.scale * l.plate.h, 6);
    expect(l.hero!.x + l.hero!.w / 2).toBeCloseTo(l.plate.x + s.x * l.plate.w, 6);
    expect(l.hero!.y + l.hero!.h).toBeCloseTo(l.plate.y + s.y * l.plate.h, 6);
    expect(l.hero!.flip).toBe(s.facing === "left");
    expect(Math.abs(l.shadow!.cy - (l.hero!.y + l.hero!.h))).toBeLessThan(0.02 * l.hero!.h);
    expect(l.shadow!.rx).toBeGreaterThan(l.shadow!.ry);
  });

  it("with the sheet's measured anchor the box IS the sprite, feet-band centre on the slot; the cast falls away from the light", () => {
    const p1 = book.pages[0];
    const anchor = { aspect: 0.5, footX: 0.4, footW: 0.6 };
    const l = computeBookPageLayout(p1, SPREAD_BOXES[0], "en", { anchorOf: () => anchor });
    const s = p1.hero!;
    expect(l.hero!.w / l.hero!.h).toBeCloseTo(0.5, 6);
    expect(l.hero!.x + 0.4 * l.hero!.w).toBeCloseTo(l.plate.x + s.x * l.plate.w, 6);
    expect(l.heroBody).toEqual({ x: l.hero!.x, y: l.hero!.y, w: l.hero!.w, h: l.hero!.h });
    // light from the left (lightDx > 0): the cast lies right of the core; from the right: left
    expect(l.shadow!.cast.cx).toBeGreaterThan(l.shadow!.cx);
    const fromRight = computeBookPageLayout({ ...p1, hero: { ...s, lightDx: -0.6 } }, SPREAD_BOXES[0], "en", { anchorOf: () => anchor });
    expect(fromRight.shadow!.cast.cx).toBeLessThan(fromRight.shadow!.cx);
    // the core is tighter and darker than the cast
    expect(l.shadow!.ry).toBeLessThan(l.shadow!.cast.ry);
    expect(l.shadow!.opacity).toBeGreaterThan(l.shadow!.cast.opacity);
  });


  it("a page without a slot has no hero and no shadow", () => {
    const l = computeBookPageLayout({ ...book.pages[0], hero: null }, PHONE, "en");
    expect(l.hero).toBeNull();
    expect(l.shadow).toBeNull();
  });
});

describe("estimateTextHeight", () => {
  it("grows with the words and shrinks with the width", () => {
    expect(estimateTextHeight([200], 300, 20, 1.5)).toBeGreaterThan(estimateTextHeight([100], 300, 20, 1.5));
    expect(estimateTextHeight([200], 600, 20, 1.5)).toBeLessThan(estimateTextHeight([200], 300, 20, 1.5));
    expect(estimateTextHeight([10, 10], 300, 20, 1.5)).toBeGreaterThan(estimateTextHeight([20], 300, 20, 1.5));
  });
});

describe("Five Smooth Stones (the proof): every page lays out at 1920, 1280 and 375", () => {
  const david = fiveSmoothStones;
  const dPages: Page[] = [david.cover, ...david.pages, ...david.decision.choices.flatMap((c) => c.branch)];
  it("fits, keeps the hero and repair items visible, never covers the hero", () => {
    for (const box of [...SPREAD_BOXES, PHONE]) {
      for (const lang of LANGS) {
        for (const page of dPages) {
          const plate = getPlate(david.id, page.plateId)!;
          const items = page.repair?.items.map((it) => it.id) ?? [];
          for (const done of page.repair ? [[], items] : [[]]) {
            for (const choiceId of page.echo ? Object.keys(page.echo) : [null]) {
              const paras = paragraphChars(pageParagraphs(page, { lang, gender: "f", choiceId, repaired: done }), NAME);
              const content: LayoutContent =
                page.id === "cover"
                  ? { paras: [david.coverLine[lang].length, david.coverNameLine![lang].length + NAME.length], title: david.title[lang].length }
                  : { paras, choices: page.id === david.decision.pageId ? 3 : undefined, prompt: !!page.repair && done.length < items.length };
              const slot = done.length && page.repair?.heroAfter ? page.repair.heroAfter : page.hero;
              const l = computeBookPageLayout(page, box, lang, { content, plate, slot });
              const tag = `${box.width} ${lang} ${page.id} done=${done.length}`;
              expect(l.fits, tag).toBe(true);
              if (l.hero) expect(l.hero.inWindow, tag).toBe(true);
              if (l.pageType === "facing" || l.mode === "stacked") expect(overlapArea(l.textPage, l.art), tag).toBe(0);
              else if (l.heroBody) expect(overlapArea(l.textPage, l.heroBody), tag).toBe(0);
              for (const it of page.repair?.items ?? []) {
                const p = platePoint(l, it.x, it.y);
                expect(p.x > l.art.x && p.x < l.art.x + l.art.w, `${tag} ${it.id}`).toBe(true);
              }
            }
          }
        }
      }
    }
  });

  it("fix round 1: p5, p9, p10 lay out FACING at 1920 and 1280 (EN and HE)", () => {
    for (const box of SPREAD_BOXES) {
      for (const lang of LANGS) {
        for (const id of ["p5", "p9", "p10"]) {
          const page = dPages.find((p) => p.id === id)!;
          const paras = paragraphChars(pageParagraphs(page, { lang, gender: "m", choiceId: "b", repaired: true }), NAME);
          const l = computeBookPageLayout(page, box, lang, { content: { paras, choices: id === "p5" ? 3 : undefined }, plate: getPlate(david.id, page.plateId)! });
          expect(l.pageType, `${box.width} ${lang} ${id}`).toBe("facing");
        }
      }
    }
  });

  it("fix round 2: the cover is the book's front at 1920 AND 1280 — title in the calm band, the cover line >= 26 px at 1920, as large as the inside book, ONE Open toy over the lower margin away from the hero", () => {
    for (const box of SPREAD_BOXES) {
      for (const lang of LANGS) {
        const content = { paras: [david.coverLine[lang].length, david.coverNameLine![lang].length + NAME.length], title: david.title[lang].length };
        const plate = getPlate(david.id, "PL3")!;
        const l = computeBookPageLayout(david.cover, box, lang, { cover: true, content, plate });
        const tag = `${box.width} ${lang}`;
        expect(l.pageType, tag).toBe("cover");
        expect(l.fits, tag).toBe(true);
        expect(l.titlePx, tag).toBeGreaterThanOrEqual(30);
        if (box.width >= 1920) expect(l.typePx, tag).toBeGreaterThanOrEqual(26);
        const r = david.cover.textRect!;
        expect(l.textPage.x).toBeCloseTo(l.art.x + r[0] * l.art.w, 3);
        expect(l.textPage.y + l.textPage.h).toBeLessThanOrEqual(l.art.y + r[3] * l.art.h + 0.01);
        // as large as the inside book: the cover's art is at least as tall as p1's art page
        const p1 = dPages.find((p) => p.id === "p1")!;
        const inside = computeBookPageLayout(p1, box, lang, { plate: getPlate(david.id, "PL1")!, content: { paras: [100] } });
        expect(l.art.h, tag).toBeGreaterThanOrEqual(inside.art.h);
        // the Open toy sits inside the plate's lower margin and never on the hero
        const o = l.openRect!;
        expect(o.y + o.h).toBeLessThanOrEqual(l.art.y + l.art.h);
        expect(o.y).toBeGreaterThan(l.art.y + l.art.h * 0.6);
        expect(overlapArea(o, l.heroBody!), tag).toBe(0);
      }
    }
  });

  it("short landscape covers move the title and Open onto a paper page instead of covering the hero", () => {
    // Actual844x390 capture: the front title rose above the book and the
    // centred80px Open toy covered the child's body. Also keep SE sideways.
    for (const box of [{ width: 844, height: 390 - 56 }, { width: 667, height: 375 - 56 }]) for (const lang of LANGS) {
      const content = { paras: [david.coverLine[lang].length, david.coverNameLine![lang].length + "Alexander".length], title: david.title[lang].length };
      const plate = getPlate(david.id, david.cover.plateId)!;
      const l = computeBookPageLayout(david.cover, box, lang, { cover: true, content, plate, anchorOf: () => ({ aspect: .75, footX: .5, footW: .5 }) });
      expect(l.pageType).toBe("facing");
      expect(l.fits).toBe(true);
      expect(l.compactNav).toBe(true);
      expect(l.typePx).toBeGreaterThanOrEqual(18);
      expect(l.openRect).toBeUndefined(); // Open uses the title page's nav.
      expect(l.crop).toEqual({ x0: 0, x1: 1 });
      expect(l.art.w / l.art.h).toBeCloseTo(plate.width / plate.height, 8);
      expect(l.hero?.inWindow).toBe(true);
      expect(overlapArea(l.textPage, l.art)).toBe(0);
      expect(overlapArea(l.textPage, l.hero!)).toBe(0);
      for (const rect of [l.art, l.textPage]) {
        expect(rect.x).toBeGreaterThanOrEqual(0);
        expect(rect.y).toBeGreaterThanOrEqual(0);
        expect(rect.x + rect.w).toBeLessThanOrEqual(box.width);
        expect(rect.y + rect.h).toBeLessThanOrEqual(box.height);
      }
    }
  });

  it("fix round 2: the decision page is the SAME book as p4/p6 (art, column, type) at 1920 and 1280; its cards fill a second state", () => {
    const at = (id: string, box: Box, lang: BookLang) => {
      const page = dPages.find((p) => p.id === id)!;
      const paras = paragraphChars(pageParagraphs(page, { lang, gender: "f", choiceId: "a", repaired: [] }), NAME);
      return computeBookPageLayout(page, box, lang, { content: { paras, choices: id === "p5" ? 3 : undefined }, plate: getPlate(david.id, page.plateId)! });
    };
    for (const box of SPREAD_BOXES) {
      for (const lang of LANGS) {
        const p4 = at("p4", box, lang);
        const p5 = at("p5", box, lang);
        expect(p5.art, `${box.width} ${lang}`).toEqual(p4.art);
        expect(p5.textPage).toEqual(p4.textPage);
        expect(p5.book).toEqual(p4.book);
        expect(p5.typePx).toBeGreaterThanOrEqual(Math.ceil(kidBookTokenPx(box.width)) - (box.width < 1920 ? 4 : 0));
        expect(p5.choicePlan).not.toBeNull();
        const plan = p5.choicePlan!;
        // the cards fit the text page (in their state's padding)
        const padI = plan.pad?.inline ?? p5.pad.inline;
        const padB = plan.pad?.block ?? p5.pad.block;
        expect(plan.cardW).toBeLessThanOrEqual(p5.textPage.w - 2 * padI + 0.5);
        expect(plansHeight(plan)).toBeLessThanOrEqual(p5.textPage.h - 2 * padB);
        expect(plan.picH / plan.picW).toBeCloseTo(0.75, 1);
        if (box.width >= 1920) {
          // 1920: the words fill the page at the book's type, so the cards take a
          // second state with LARGE pictures (>= 300 px wide)
          expect(p5.art.w).toBe(1242);
          expect(p5.art.h).toBe(833);
          expect(p5.typePx).toBe(38);
          if (plan.mode === "second") expect(plan.picW).toBeGreaterThanOrEqual(300);
          else expect(plan.picH).toBeGreaterThanOrEqual(150);
        }
      }
    }
  });

  it("at 375 the art window is never under 300 px wide and the cards never cover it (p5 two states; p10)", () => {
    for (const lang of LANGS) {
      for (const id of ["p5", "p10"]) {
        const page = dPages.find((p) => p.id === id)!;
        for (const choiceId of ["a", "b", "c"]) {
          const paras = paragraphChars(pageParagraphs(page, { lang, gender: "f", choiceId, repaired: [] }), NAME);
          const l = computeBookPageLayout(page, PHONE, lang, { content: { paras, choices: id === "p5" ? 3 : undefined }, plate: getPlate(david.id, page.plateId)! });
          expect(l.art.w, `${lang} ${id}`).toBeGreaterThanOrEqual(300);
          expect(l.fits, `${lang} ${id}`).toBe(true);
          expect(l.typePx).toBeGreaterThanOrEqual(18);
          expect(l.sheetOverlap).toBe(0);
          expect(overlapArea(l.textPage, l.art)).toBe(0);
          if (id === "p5") {
            expect(l.choicePlan?.mode).toBe("second");
            expect(plansHeight(l.choicePlan!)).toBeLessThanOrEqual(l.text.h);
          }
        }
      }
    }
  });

  it("the English p10 b words, echo and frame fit at 18 px without shrinking the 300 px picture", () => {
    const page = dPages.find((p) => p.id === "p10")!;
    for (const name of ["Dylan", "Noa", "Alexander"]) {
      const paras = paragraphChars(pageParagraphs(page, { lang: "en", gender: "f", choiceId: "b", repaired: [] }), name);
      const l = computeBookPageLayout(page, PHONE, "en", { content: { paras }, plate: getPlate(david.id, page.plateId)! });
      expect(l.compactNav).toBe(true);
      expect(l.typePx).toBeGreaterThanOrEqual(18);
      expect(l.art.w).toBe(300);
      expect(estimateTextHeight(paras, l.text.w, l.typePx, l.lineHeight) + l.navPx + 8).toBeLessThanOrEqual(l.text.h);
      expect(l.textPage.y + l.textPage.h).toBeLessThanOrEqual(PHONE.height);
      expect(l.navPx - 10).toBeGreaterThanOrEqual(56);
    }
  });

  // Wave 6 (9 Dec 2026): this case used to declare `fits: false` and scroll the sheet (the 400 px
  // window was kept at any cost). On the SE and Safari boxes the picture now gives height instead,
  // keeping its 300 px width, so the words and both arrows fit without scrolling.
  it("short SE/Safari pages keep the 300 px wide picture but give it height so the words and arrows fit (no scroll)", () => {
    const page = dPages.find((p) => p.id === "p10")!;
    for (const cell of DEVICE_VIEWPORTS.filter(cell => /^(se|safari)-/.test(cell.id))) {
      const box = { width: cell.w, height: cell.h - 56 };
      for (const name of ["Noa", "Dylan", "Alexander"]) {
        const lang = cell.lang as BookLang;
        const paras = paragraphChars(pageParagraphs(page, { lang, gender: "f", choiceId: "b", repaired: [] }), name);
        const plate = getPlate(david.id, page.plateId)!;
        const l = computeBookPageLayout(page, box, lang, { content: { paras }, plate });
        const tag = `${cell.id} ${name}`;
        expect(l.fits, tag).toBe(true);
        expect(l.typePx, tag).toBeGreaterThanOrEqual(18);
        expect(l.art.w, tag).toBe(300);
        expect(l.art.h, tag).toBeLessThan(400);
        expect(l.art.h, tag).toBeGreaterThanOrEqual(stackedArtFloors(box, plate).hard);
        expect(estimateTextHeight(paras, l.text.w, l.typePx, l.lineHeight) + l.navPx, tag).toBeLessThanOrEqual(l.text.h);
        expect(l.textPage.y + l.textPage.h, tag).toBeLessThanOrEqual(box.height);
      }
    }
  });

  it("the canonical and eight plan manuscripts have room for 18px words and real controls at the release phone and sideways sizes", () => {
    for (const title of [fiveSmoothStones, ...Object.values(PLAN_FIXTURE_BOOKS)]) {
      for (const box of [PHONE, { width: 844, height: 390 - 56 }]) for (const lang of LANGS) {
        for (const choiceId of (bookChoices(title).length ? bookChoices(title).map(c => c.id) : [null])) {
          for (const page of readPath(title, choiceId)) for (const repaired of page.repair ? [[], page.repair.items.map(item => item.id)] : [[]]) {
            const paras = paragraphChars(pageParagraphs(page, { lang, gender: "f", choiceId, repaired }), "Alexander");
            const l = computeBookPageLayout(page, box, lang, { plate: bookPlatesFor(title)[page.plateId], content: { paras, prompt: !!page.repair && !repaired.length, choices: decisionOf(title)?.pageId === page.id ? 3 : undefined } });
            const tag = `${title.id}/${page.id}/${choiceId}/${repaired.length}/${lang}/${box.width}`;
            expect(l.fits, tag).toBe(true);
            expect(l.typePx, tag).toBeGreaterThanOrEqual(18);
            expect(estimateTextHeight(paras, l.text.w, l.typePx, l.lineHeight) + l.navPx, tag).toBeLessThanOrEqual(l.text.h);
            expect(overlapArea(l.art, l.textPage), tag).toBe(0);
            if (l.hero) expect(l.hero.inWindow, tag).toBe(true);
            for (const rect of [l.art, l.textPage]) {
              expect(rect.y, tag).toBeGreaterThanOrEqual(0);
              expect(rect.y + rect.h, tag).toBeLessThanOrEqual(box.height);
            }
          }
          const last = readPath(title, choiceId).at(-1)!;
          const paras = paragraphChars([lineFor(last.closing!, lang, "f")], "Alexander");
          const end = computeBookPageLayout(last, box, lang, { plate: bookPlatesFor(title)[last.plateId], content: { paras, title: lang === "en" ? 7 : 4, ending: true } });
          expect(end.fits, `${title.id}/${lang}/${box.width}/end`).toBe(true);
          // Both closing actions, the grown-up toggle, the title and the
          // complete frame line each have their own space allocation.
          expect(end.navPx).toBe(box.width === 375 ? 192 : 128);
          expect(estimateTextHeight(paras, end.text.w, end.typePx, end.lineHeight) + end.titlePx * 1.5 + end.navPx).toBeLessThanOrEqual(end.text.h);
        }
      }
    }
  });

  // 10 Oct 2026 (Guy, on his iPhone: "the questions to the child do not
  // work"): the 375x812 box above is an emulator; Safari's visible height
  // under its bars is ~664 px. There the cards state kept the words' picture
  // and squeezed three cards into 40 px columns, with "This one!" under the
  // screen's edge. The cards state is checked at the real phone boxes.
  it("the cards state at real phone boxes: cards a child can read and tap, all inside the screen, never over the art", () => {
    const REAL: Box[] = [
      { width: 375, height: 667 - 56 }, // iPhone SE / mini, Safari
      { width: 390, height: 664 - 56 }, // iPhone 15, Safari with its bars
      { width: 430, height: 740 - 56 }, // Pro Max, Safari
      { width: 844, height: 390 - 56 }, // iPhone 15 landscape
      { width: 768, height: 1024 - 56 }, // iPad portrait
      PHONE,
    ];
    const page = dPages.find((p) => p.id === david.decision.pageId)!;
    for (const box of REAL) {
      for (const lang of LANGS) {
        const paras = paragraphChars(pageParagraphs(page, { lang, gender: "f", choiceId: null, repaired: [] }), NAME);
        const opts = (choosing: boolean) => ({ content: { paras, choices: 3, choosing }, plate: getPlate(david.id, page.plateId)! });
        const words = computeBookPageLayout(page, box, lang, opts(false));
        const cards = computeBookPageLayout(page, box, lang, opts(true));
        const tag = `${box.width}x${box.height} ${lang}`;
        const sideways = box.width > box.height;
        // a phone held sideways is an open book; upright, the stack
        expect(words.mode, tag).toBe(sideways ? "wide" : "stacked");
        expect(words.choicePlan?.mode, tag).toBe("second");
        // every rect of the words state is inside the stage
        for (const r of [words.art, words.textPage]) {
          expect(r.y, tag).toBeGreaterThanOrEqual(0);
          expect(r.y + r.h, tag).toBeLessThanOrEqual(box.height + 0.5);
        }
        const plan = cards.choicePlan!;
        expect(plan, tag).toBeTruthy();
        // pictures a child can see; a label under its picture is never a column of single words
        expect(plan.picH, tag).toBeGreaterThanOrEqual(96);
        if (plan.arrangement !== "threeDown") expect(plan.picW, tag).toBeGreaterThanOrEqual(150);
        // the cards and the nav row (This one!) fit the page: nothing under the screen's edge
        const pad = plan.pad?.block ?? cards.pad.block;
        const nav = sideways ? 88 : 10 + cards.navPx;
        expect(cards.textPage.y + 2 * pad + plansHeight(plan) + nav, tag).toBeLessThanOrEqual(Math.min(box.height, cards.textPage.y + cards.textPage.h) + 0.5);
        // the picture only ever yields room; the cards never ride over it
        expect(cards.art.h, tag).toBeLessThanOrEqual(words.art.h);
        expect(overlapArea(cards.textPage, cards.art), tag).toBe(0);
      }
    }
  });

  it("planChoices picks the arrangement with the largest picture", () => {
    expect(planChoices(466, 700, "second")!.arrangement).toBe("threeDown");
    expect(planChoices(1000, 260, "below")!.arrangement).toBe("row");
    expect(planChoices(0, 100, "second")).toBeNull();
  });
});

// Wave 6 (9 Dec 2026): on the SE (375x667) and Safari (390x664) boxes, The Festival of Many Flowers'
// p7 (three paragraphs) and THE END sat below the fold under a 400 px picture. Every page of every
// path and both endings (the day END with its three actions in Kid Mode, the bedtime Goodnight)
// now lay out to fit without the sheet scrolling, at every DEVICE_VIEWPORTS phone, EN and HE.
describe("The Festival of Many Flowers fits every phone without scrolling (wave 6)", () => {
  const title = festivalOfManyFlowers;
  const plates = bookPlatesFor(title);
  const phones = DEVICE_VIEWPORTS.filter((cell) => /^(se|mobile|safari|plus)-/.test(cell.id));
  const names = ["Noa", "Alexander", "נועה"];
  it("every page, every path, before and after a repair: words, prompt and arrows inside the screen; picture 300 px wide, unstretched", () => {
    for (const cell of phones) {
      const box = { width: cell.w, height: cell.h - 56 };
      const lang = cell.lang as BookLang;
      for (const choiceId of bookChoices(title).map((c) => c.id)) {
        for (const page of readPath(title, choiceId)) for (const repaired of page.repair ? [[], page.repair.items.map((item) => item.id)] : [[]]) {
          for (const name of names) for (const gender of ["m", "f"] as const) {
            const paras = paragraphChars(pageParagraphs(page, { lang, gender, choiceId, repaired }), name);
            const plate = plates[page.plateId];
            const l = computeBookPageLayout(page, box, lang, { plate, content: { paras, prompt: !!page.repair && !repaired.length, choices: decisionOf(title)?.pageId === page.id ? 3 : undefined } });
            const tag = `${cell.id}/${page.id}/${choiceId}/${repaired.length}/${name}/${gender}`;
            expect(l.mode, tag).toBe("stacked");
            expect(l.fits, tag).toBe(true);
            expect(l.typePx, tag).toBeGreaterThanOrEqual(18);
            expect(estimateTextHeight(paras, l.text.w, l.typePx, l.lineHeight) + l.navPx + (page.repair && !repaired.length ? 56 : 0), tag).toBeLessThanOrEqual(l.text.h);
            expect(l.textPage.y + l.textPage.h, tag).toBeLessThanOrEqual(box.height);
            expect(overlapArea(l.art, l.textPage), tag).toBe(0);
            expect(l.art.w, tag).toBeGreaterThanOrEqual(Math.min(300, box.width - 16));
            // never stretched: the plate keeps its own aspect, and the window never runs past it
            expect(l.plate.w / l.plate.h, tag).toBeCloseTo(plate.width / plate.height, 5);
            expect(l.crop.x0, tag).toBeGreaterThanOrEqual(-1e-9);
            expect(l.crop.x1, tag).toBeLessThanOrEqual(1 + 1e-9);
            if (l.hero) expect(l.hero.inWindow, tag).toBe(true);
          }
        }
      }
    }
  });
  it("THE END (Read again, the hand-off, Close, For the grown-up) and the bedtime Goodnight fit under the picture", () => {
    for (const cell of phones) {
      const box = { width: cell.w, height: cell.h - 56 };
      const lang = cell.lang as BookLang;
      for (const choiceId of bookChoices(title).map((c) => c.id)) {
        const last = readPath(title, choiceId).at(-1)!;
        for (const [actions, word] of [[3, lang === "en" ? "The End" : "הסוף"], [1, lang === "en" ? "Goodnight" : "לילה טוב"]] as const) {
          for (const name of names) {
            const paras = paragraphChars([lineFor(last.closing!, lang, "f")], name);
            const end = computeBookPageLayout(last, box, lang, { plate: plates[last.plateId], content: { paras, title: word.length, ending: true, actions } });
            const tag = `${cell.id}/${choiceId}/${actions}/${name}`;
            expect(end.fits, tag).toBe(true);
            expect(end.navPx, tag).toBe(actions * 56 + (actions - 1) * 8 + 48 + 24);
            expect(estimateTextHeight(paras, end.text.w, end.typePx, end.lineHeight) + end.titlePx * 1.5 + end.navPx, tag).toBeLessThanOrEqual(end.text.h);
            expect(end.textPage.y + end.textPage.h, tag).toBeLessThanOrEqual(box.height);
            expect(end.art.w, tag).toBeGreaterThanOrEqual(300);
          }
        }
      }
    }
  });
  it("a tall phone keeps the 3:4 window as before; the reader's measured overflow is taken from the picture, never under its short floor", () => {
    const page = title.pages.find((p) => p.id === "p7")!;
    const plate = plates[page.plateId];
    const paras = paragraphChars(pageParagraphs(page, { lang: "en", gender: "f", choiceId: "a", repaired: [] }), "Noa");
    const tall = computeBookPageLayout(page, { width: 375, height: 812 - 56 }, "en", { plate, content: { paras } });
    expect(tall.short).toBe(false);
    expect(tall.art.w / tall.art.h).toBeCloseTo(3 / 4, 2);
    const box = { width: 375, height: 667 - 56 };
    const base = computeBookPageLayout(page, box, "en", { plate, content: { paras } });
    const given = computeBookPageLayout(page, box, "en", { plate, content: { paras }, artGive: 30 });
    expect(given.art.h).toBe(Math.max(stackedArtFloors(box, plate).hard, base.art.h - 30));
    expect(given.text.h).toBe(base.text.h + (base.art.h - given.art.h));
    const all = computeBookPageLayout(page, box, "en", { plate, content: { paras }, artGive: 999 });
    expect(all.art.h).toBe(stackedArtFloors(box, plate).hard);
    expect(all.art.w).toBe(300);
    expect(all.artGiveRoom).toBe(0);
  });
});

// Wave 7 (10 Dec 2026): tablets. Upright (768x1024, 820x1180) the reader used the phone's 3:4 window,
// which cropped the cast (Gobgob, the fifth friend on THE END) and floated the sheet against the screen's
// lower edge; on its side (1024x768) the book's narrow paper page could not hold THE END's actions; a phone
// held sideways (844x390) wrapped the Hebrew cover title word by word and scrolled 21 px.
describe("The Festival of Many Flowers on tablets and sideways phones (wave 7)", () => {
  const title = festivalOfManyFlowers;
  const plates = bookPlatesFor(title);
  const UPRIGHT = [
    { width: 768, height: 1024 - 56 },
    { width: 820, height: 1180 - 56 },
  ];
  const names = ["Noa", "Alexander", "נועה"];
  it("upright tablet: every page and path is a framed stacked page — the whole cast in the picture, never stretched, words fit at a readable size", () => {
    for (const box of UPRIGHT) for (const lang of LANGS) {
      for (const choiceId of bookChoices(title).map((c) => c.id)) {
        for (const page of [title.cover, ...readPath(title, choiceId)]) for (const repaired of page.repair ? [[], page.repair.items.map((item) => item.id)] : [[]]) {
          for (const name of names) {
            const cover = page.id === title.cover.id;
            const paras = cover ? [title.coverLine[lang].length] : paragraphChars(pageParagraphs(page, { lang, gender: "f", choiceId, repaired }), name);
            const plate = plates[page.plateId];
            const decision = decisionOf(title)?.pageId === page.id;
            const content: LayoutContent = { paras, title: cover ? title.title[lang].length : undefined, prompt: !!page.repair && !repaired.length, choices: decision ? 3 : undefined };
            const l = computeBookPageLayout(page, box, lang, { plate, content, cover });
            const tag = `${box.width}/${lang}/${page.id}/${choiceId}/${repaired.length}/${name}`;
            expect(l.mode, tag).toBe("stacked");
            expect(l.tablet, tag).toBe(true);
            expect(l.fits, tag).toBe(true);
            // type at or above the token, and within the reader's scale
            expect(l.typePx, tag).toBeGreaterThanOrEqual(Math.ceil(kidBookTokenPx(box.width)));
            expect(l.typePx, tag).toBeLessThanOrEqual(30);
            // a margin on every side: nothing flush to the screen's edges, nothing under them
            expect(l.art.y, tag).toBeGreaterThanOrEqual(24);
            expect(l.textPage.x, tag).toBeGreaterThanOrEqual(24);
            expect(l.textPage.y + l.textPage.h, tag).toBeLessThanOrEqual(box.height - 24);
            expect(overlapArea(l.art, l.textPage), tag).toBe(0);
            expect(estimateTextHeight(paras, l.text.w, l.typePx, l.lineHeight) + l.navPx + (content.prompt ? 56 : 0) + (cover ? l.titlePx * 1.5 : 0), tag).toBeLessThanOrEqual(l.text.h);
            // the picture spans the column (no thin strip), from the whole plate up to a square window
            expect(l.art.w, tag).toBeGreaterThanOrEqual(l.textPage.w * 0.75);
            expect(l.art.h, tag).toBeLessThanOrEqual(l.art.w + 0.5);
            expect(l.plate.w / l.plate.h, tag).toBeCloseTo(plate.width / plate.height, 5);
            expect(l.crop.x0, tag).toBeGreaterThanOrEqual(-1e-9);
            expect(l.crop.x1, tag).toBeLessThanOrEqual(1 + 1e-9);
            if (l.hero) expect(l.hero.inWindow, tag).toBe(true);
            // every companion sprite is whole in the window (never cut at its edge)
            for (const o of page.overlays ?? []) {
              const r = { x: l.plate.x + o.x * l.plate.w - (o.anchor === "center" ? 0.5 : o.footX ?? 0.5) * o.scale * l.plate.h * (o.aspect ?? 1), w: o.scale * l.plate.h * (o.aspect ?? 1) };
              expect(r.x, `${tag}/${o.id}`).toBeGreaterThanOrEqual(l.art.x - 1);
              expect(r.x + r.w, `${tag}/${o.id}`).toBeLessThanOrEqual(l.art.x + l.art.w + 1);
            }
            if (decision) {
              const cards = computeBookPageLayout(page, box, lang, { plate, content: { ...content, choosing: true } });
              expect(cards.choicePlan!.picH, tag).toBeGreaterThanOrEqual(96);
              expect(cards.art.h, tag).toBeLessThanOrEqual(l.art.h);
              expect(cards.textPage.y + 2 * cards.pad.block + plansHeight(cards.choicePlan!) + cards.navPx, tag).toBeLessThanOrEqual(cards.textPage.y + cards.textPage.h + 0.5);
            }
          }
        }
      }
    }
  });
  it("upright tablet: THE END and Goodnight fit under the whole last picture", () => {
    for (const box of UPRIGHT) for (const lang of LANGS) for (const choiceId of bookChoices(title).map((c) => c.id)) {
      const last = readPath(title, choiceId).at(-1)!;
      for (const [actions, word] of [[3, lang === "en" ? "The End" : "הסוף"], [1, lang === "en" ? "Goodnight" : "לילה טוב"]] as const) {
        const paras = paragraphChars([lineFor(last.closing!, lang, "f")], "Alexander");
        const end = computeBookPageLayout(last, box, lang, { plate: plates[last.plateId], content: { paras, title: word.length, ending: true, actions } });
        const tag = `${box.width}/${lang}/${choiceId}/${actions}`;
        expect(end.fits, tag).toBe(true);
        expect(estimateTextHeight(paras, end.text.w, end.typePx, end.lineHeight) + end.titlePx * 1.5 + end.navPx, tag).toBeLessThanOrEqual(end.text.h);
        expect(end.textPage.y + end.textPage.h, tag).toBeLessThanOrEqual(box.height - 24);
        // the closing scene's friends are all whole in the picture, never cut at its edge
        for (const o of last.overlays ?? []) {
          const w = o.scale * end.plate.h * (o.aspect ?? 1);
          const x = end.plate.x + o.x * end.plate.w - (o.anchor === "center" ? 0.5 : o.footX ?? 0.5) * w;
          expect(x, `${tag}/${o.id}`).toBeGreaterThanOrEqual(end.art.x - 1);
          expect(x + w, `${tag}/${o.id}`).toBeLessThanOrEqual(end.art.x + end.art.w + 1);
        }
        expect(end.plate.w / end.plate.h, tag).toBeCloseTo(plates[last.plateId].width / plates[last.plateId].height, 5);
      }
    }
  });
  it("phones are untouched: a 430 px phone stays the 3:4 stack, a phone on its side stays the open book", () => {
    const page = title.pages[0];
    const plate = plates[page.plateId];
    const content = { paras: paragraphChars(pageParagraphs(page, { lang: "en", gender: "f", choiceId: "a", repaired: [] }), "Noa") };
    expect(computeBookPageLayout(page, { width: 430, height: 740 - 56 }, "en", { plate, content }).tablet).toBeUndefined();
    expect(computeBookPageLayout(page, { width: 844, height: 390 - 56 }, "en", { plate, content }).mode).toBe("wide");
  });
  it("a sideways cover whose title ran taller than the estimate takes a wider text page each step (the reader's widen)", () => {
    const box = { width: 844, height: 390 - 56 };
    const plate = plates[title.cover.plateId];
    const content: LayoutContent = { paras: [title.coverLine.he.length], title: title.title.he.length };
    const base = computeBookPageLayout(title.cover, box, "he", { plate, content, cover: true });
    expect(base.mode).toBe("wide");
    expect(base.widenRoom).toBeGreaterThan(0);
    const wider = computeBookPageLayout(title.cover, box, "he", { plate, content, cover: true, widen: base.widthStep! + 1 });
    expect(wider.textPage.w).toBeGreaterThan(base.textPage.w);
    expect(wider.widenRoom).toBeLessThan(base.widenRoom!);
    // the book stays inside the stage and the plate keeps its aspect
    expect(wider.book.x).toBeGreaterThanOrEqual(0);
    expect(wider.book.x + wider.book.w).toBeLessThanOrEqual(box.width);
    expect(wider.art.w / wider.art.h).toBeCloseTo(plate.width / plate.height, 2);
    const max = computeBookPageLayout(title.cover, box, "he", { plate, content, cover: true, widen: 99 });
    expect(max.widenRoom).toBe(0);
  });
});

// Wave 8 (11 Dec 2026): on phones the 3:4 window (centred on the page's phoneCrop) cut Gobgob 3-12 px at
// the picture's left edge on Festival p1, p4 and p5 — the window held the hero and the repair items but
// not the companion cut-outs. It now moves just far enough that every sprite is whole (or, when that
// cannot be, wholly out), keeping its width and height: nothing is stretched and the page's fit is the same.
describe("The Festival of Many Flowers keeps every character whole on phones (wave 8)", () => {
  const title = festivalOfManyFlowers;
  const plates = bookPlatesFor(title);
  const phones = DEVICE_VIEWPORTS.filter((cell) => /^(se|mobile|safari|plus)-/.test(cell.id));
  const spriteX = (l: ReturnType<typeof computeBookPageLayout>, o: NonNullable<Page["overlays"]>[number]) => {
    const w = o.scale * l.plate.h * (o.aspect ?? 1);
    return { x: l.plate.x + o.x * l.plate.w - (o.anchor === "center" ? 0.5 : o.footX ?? 0.5) * w, w };
  };
  it("every page, every path, before and after a repair, the cards state: no sprite cut at the picture's edge", () => {
    for (const cell of phones) {
      const box = { width: cell.w, height: cell.h - 56 };
      const lang = cell.lang as BookLang;
      for (const choiceId of bookChoices(title).map((c) => c.id)) {
        for (const page of [title.cover, ...readPath(title, choiceId)]) {
          const cover = page.id === title.cover.id;
          const decision = decisionOf(title)?.pageId === page.id;
          const plate = plates[page.plateId];
          for (const repaired of page.repair ? [[], page.repair.items.map((item) => item.id)] : [[]]) for (const choosing of decision ? [false, true] : [false]) {
            const paras = cover ? [title.coverLine[lang].length] : paragraphChars(pageParagraphs(page, { lang, gender: "f", choiceId, repaired }), "Alexander");
            const content: LayoutContent = { paras, title: cover ? title.title[lang].length : undefined, prompt: !!page.repair && !repaired.length, choices: decision ? 3 : undefined, choosing };
            const l = computeBookPageLayout(page, box, lang, { plate, content, cover });
            const tag = `${cell.id}/${page.id}/${choiceId}/${repaired.length}/${choosing}`;
            expect(l.mode, tag).toBe("stacked");
            if (!l.art.w || !l.art.h) continue;
            expect(l.plate.w / l.plate.h, tag).toBeCloseTo(plate.width / plate.height, 5);
            expect(l.crop.x0, tag).toBeGreaterThanOrEqual(-1e-9);
            expect(l.crop.x1, tag).toBeLessThanOrEqual(1 + 1e-9);
            for (const o of page.overlays ?? []) {
              const r = spriteX(l, o);
              const inside = r.x >= l.art.x - 0.5 && r.x + r.w <= l.art.x + l.art.w + 0.5;
              const outside = r.x + r.w <= l.art.x + 0.5 || r.x >= l.art.x + l.art.w - 0.5;
              expect(inside || outside, `${tag}/${o.id} ${r.x.toFixed(1)}+${r.w.toFixed(1)} in ${l.art.x}+${l.art.w}`).toBe(true);
            }
          }
        }
      }
    }
  });
  it("Gobgob is whole in the picture on p1, p4 and p5 (it was cut 3-12 px); Aya stays whole beside him", () => {
    for (const cell of phones) {
      const box = { width: cell.w, height: cell.h - 56 };
      for (const id of ["p1", "p4", "p5"]) {
        const page = title.pages.find((p) => p.id === id)!;
        const l = computeBookPageLayout(page, box, cell.lang as BookLang, { plate: plates[page.plateId], content: { paras: paragraphChars(pageParagraphs(page, { lang: cell.lang as BookLang, gender: "f", choiceId: "a", repaired: [] }), "Noa") } });
        for (const who of ["gobgob", "aya"]) {
          const r = spriteX(l, page.overlays!.find((o) => o.id === who)!);
          expect(r.x, `${cell.id}/${id}/${who}`).toBeGreaterThanOrEqual(l.art.x - 0.5);
          expect(r.x + r.w, `${cell.id}/${id}/${who}`).toBeLessThanOrEqual(l.art.x + l.art.w + 0.5);
        }
      }
    }
  });
  it("only the window's place changes: the picture keeps its size, and a page with nothing cut keeps its window", () => {
    const p1 = title.pages.find((p) => p.id === "p1")!;
    const plate = plates[p1.plateId];
    const box = { width: 375, height: 667 - 56 };
    const content = { paras: paragraphChars(pageParagraphs(p1, { lang: "en", gender: "f", choiceId: "a", repaired: [] }), "Noa") };
    const now = computeBookPageLayout(p1, box, "en", { plate, content });
    const bare = computeBookPageLayout({ ...p1, overlays: [] }, box, "en", { plate, content });
    expect(now.art).toEqual(bare.art);
    expect(now.typePx).toBe(bare.typePx);
    expect(now.crop.x1 - now.crop.x0).toBeCloseTo(bare.crop.x1 - bare.crop.x0, 9);
    expect(now.crop.x0).toBeLessThan(bare.crop.x0);
    const p6 = title.pages.find((p) => p.id === "p6")!;
    const six = computeBookPageLayout(p6, box, "en", { plate: plates[p6.plateId], content });
    expect(six.crop).toEqual(computeBookPageLayout({ ...p6, overlays: [] }, box, "en", { plate: plates[p6.plateId], content }).crop);
  });
  it("wholeCastWindow: whole when it can be, wholly out when it cannot; a sprite wider than the window is ignored", () => {
    const base: Page = { ...title.pages[0], hero: null, repair: undefined };
    const stand = (id: string, x: number, scale: number) => ({ id, file: "x.webp", aspect: 1, x, y: 1, scale, anchor: "center" as const });
    // a sprite cut at the left edge: the window moves left to hold it
    const a = wholeCastWindow({ x0: 0.25, x1: 0.75 }, { ...base, overlays: [stand("a", 0.27, 0.15)] }, null, 1.5);
    expect(a.x0).toBeLessThanOrEqual(0.27 - 0.05);
    expect(a.x1 - a.x0).toBeCloseTo(0.5, 9);
    // two sprites that cannot both be whole: one stays whole, the other leaves the window entirely
    const b = wholeCastWindow({ x0: 0.25, x1: 0.75 }, { ...base, overlays: [stand("l", 0.24, 0.3), stand("r", 0.76, 0.3)] }, null, 1.5);
    const spans = [[0.14, 0.34], [0.66, 0.86]];
    for (const [lo, hi] of spans) expect((lo >= b.x0 - 1e-6 && hi <= b.x1 + 1e-6) || hi <= b.x0 + 1e-6 || lo >= b.x1 - 1e-6).toBe(true);
    // a dust cloud wider than the window leaves it where it was
    expect(wholeCastWindow({ x0: 0.25, x1: 0.75 }, { ...base, overlays: [stand("dust", 0.5, 1)] }, null, 1.5)).toEqual({ x0: 0.25, x1: 0.75 });
  });
});
