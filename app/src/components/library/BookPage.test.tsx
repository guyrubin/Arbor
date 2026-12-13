/**
 * B-BOOK-10 — <BookPage> places overlays exactly as the art agent's compose.py
 * does: (x, y) is the BOTTOM edge; anchor "center" centres x only (the worn
 * helmet sat half a helmet too low before — render pass A-p7b-0 / p6b).
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BookPage, type BookPageOverlay } from "./BookPage";
import { ITEM_HIT_PX, itemHitBox, type BookPageLayout } from "../../lib/library/bookPageLayout";

const art = { x: 0, y: 0, w: 1500, h: 1000 };
const layout = { art, plate: art, hero: null, shadow: null } as unknown as BookPageLayout;
const overlay = (o: Partial<BookPageOverlay>): BookPageOverlay => ({ id: "o", file: "/o.webp", srcs: ["/o.webp"], x: 0.5, y: 0.6, scale: 0.2, aspect: 0.8, ...o });
const box = (html: string) => {
  const m = /class="bk-overlay" style="left:([\d.]+)px;top:([\d.]+)px;width:([\d.]+)px;height:([\d.]+)px/.exec(html)!;
  return m.slice(1).map(Number);
};

describe("overlay anchors (compose.py)", () => {
  it("center: x centred, the BOTTOM edge on y", () => {
    const [left, top, w, h] = box(renderToStaticMarkup(<BookPage layout={layout} plateSrcs={[]} heroSrc={null} heroKey="k" pictureLabel="p" overlays={[overlay({ anchor: "center" })]} />));
    expect(h).toBeCloseTo(200, 1);
    expect(w).toBeCloseTo(160, 1);
    expect(left).toBeCloseTo(750 - 80, 1);
    expect(top + h).toBeCloseTo(600, 1);
  });

  it("feet: the feet-band centre (footX) on x, the bottom edge on y", () => {
    const [left, top, w, h] = box(renderToStaticMarkup(<BookPage layout={layout} plateSrcs={[]} heroSrc={null} heroKey="k" pictureLabel="p" overlays={[overlay({ anchor: "feet", footX: 0.25 })]} />));
    expect(left + 0.25 * w).toBeCloseTo(750, 1);
    expect(top + h).toBeCloseTo(600, 1);
  });
});

/** Wave 11: a repair item at the picture's edge — its 76 px hit area half
 *  outside the picture — made the picture (an overflow: hidden scroll box)
 *  scroll 2–5 px when keyboard focus reached it. The hit area now sits wholly
 *  inside the picture; the ring stays on the painted thing. */
describe("repair items keep their hit area inside the picture (wave 11)", () => {
  const hitOf = (html: string) => {
    const m = /data-book-item="i"[^>]*style="left:(-?[\d.]+)px;top:(-?[\d.]+)px"/.exec(html)!;
    return m.slice(1).map(Number);
  };
  const ringOf = (html: string) => /class="bk-item-ring"[^>]*?(?:style="([^"]*)")?\s*\/?>/.exec(html)?.[1] ?? "";
  const render = (x: number, y: number) =>
    renderToStaticMarkup(<BookPage layout={layout} plateSrcs={[]} heroSrc={null} heroKey="k" pictureLabel="p" items={[{ id: "i", x, y, done: false, label: "piece" }]} />);

  it("an item well inside the picture is unchanged (the ring has no offset)", () => {
    const html = render(0.5, 0.5);
    expect(hitOf(html)).toEqual([750, 500]);
    expect(ringOf(html)).toBe("");
  });

  it("an item at any edge or corner: the whole hit area is inside, the ring on the item's point", () => {
    for (const [x, y] of [[0.995, 0.5], [0.005, 0.5], [0.5, 0.01], [0.5, 0.99], [0.999, 0.999], [0, 0]]) {
      const html = render(x, y);
      const [cx, cy] = hitOf(html);
      const r = ITEM_HIT_PX / 2;
      expect(cx - r).toBeGreaterThanOrEqual(0);
      expect(cy - r).toBeGreaterThanOrEqual(0);
      expect(cx + r).toBeLessThanOrEqual(art.w);
      expect(cy + r).toBeLessThanOrEqual(art.h);
      // the ring's centre (inset 10 px each side, shifted) is the item's own point
      const ring = Object.fromEntries(ringOf(html).split(";").filter(Boolean).map((d) => d.split(":")).map(([k, v]) => [k, parseFloat(v)]));
      const ringCx = cx - r + ring.left + (ITEM_HIT_PX - ring.left - ring.right) / 2;
      const ringCy = cy - r + ring.top + (ITEM_HIT_PX - ring.top - ring.bottom) / 2;
      expect(ringCx).toBeCloseTo(x * art.w, 0);
      expect(ringCy).toBeCloseTo(y * art.h, 0);
    }
  });

  it("itemHitBox moves the centre by as little as needed and keeps a tiny picture's item centred", () => {
    expect(itemHitBox({ x: 300, y: 200 }, { w: 600, h: 400 })).toEqual({ x: 300, y: 200, dx: 0, dy: 0 });
    const edge = itemHitBox({ x: 590, y: 5 }, { w: 600, h: 400 });
    expect(edge.x + ITEM_HIT_PX / 2).toBeLessThanOrEqual(600);
    expect(edge.y - ITEM_HIT_PX / 2).toBeGreaterThanOrEqual(0);
    expect(edge.x + edge.dx).toBe(590);
    expect(edge.y + edge.dy).toBe(5);
    expect(itemHitBox({ x: 10, y: 10 }, { w: 60, h: 60 })).toMatchObject({ x: 30, y: 30 });
  });
});
