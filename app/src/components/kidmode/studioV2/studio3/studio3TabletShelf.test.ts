/**
 * W11 rooms gap 1 (13 Dec 2026): the Toybox shelf toys on tablets. W8 stood them at 8 % of the
 * plate (about half their own height) to keep them clear of the kid bar. They now stand as tall
 * as fits between the bar and the shelf, up to their own (pre-W8) height, through one property
 * (--s3-tsh) that only the tablet query reads; phones and desktop keep their places.
 *
 * jsdom has no layout: this checks the arithmetic at the four tablet boxes (a Toybox plate is the
 * room's full height there) and the stylesheet rule. The rendered proof (every room at every
 * tablet box EN + HE, and every DEVICE_VIEWPORTS cell unchanged) is the wave guard's checks F, H
 * and K and the w11 sweep.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { LANTERN_SPOT } from "../missions/lantern/lanternRules";
import { STUDIO3_ROOMS, STUDIO3_TABLET_BAR_CLEAR, STUDIO3_TABLET_MEDIA, STUDIO3_TABLET_PLACES, STUDIO3_TABLET_SHELF, studio3PhoneVars, studio3TabletShelfVars } from "./studio3Rooms";

const here = path.dirname(fileURLToPath(import.meta.url));
const css = readFileSync(path.join(here, "studio3.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const TABLET_HEIGHTS = [1024, 1180, 768, 820];
/** The kid bar over the room, rendered (studio3TabletPlaces.test.ts, guard check F). */
const BAR = 78.4;
const shelfToys = () => [...STUDIO3_ROOMS.toybox.filter((s) => s.key === "jack" || s.key === "crank"), { key: "lantern", ...LANTERN_SPOT }];
/** The toy's height in px on a plate `h` px tall: min(own %, foot - clear). */
const heightAt = (s: { y: number; h: number }, h: number) => Math.min((s.h / 100) * h, (s.y / 100) * h - STUDIO3_TABLET_BAR_CLEAR);

describe("Toybox shelf toys on tablets (W11 gap 1)", () => {
  it("names the three shelf toys, each with its W8 tablet place", () => {
    expect(STUDIO3_TABLET_SHELF).toEqual({ toybox: ["jack", "crank", "lantern"] });
    for (const key of STUDIO3_TABLET_SHELF.toybox ?? []) expect(STUDIO3_TABLET_PLACES.toybox?.[key], key).toBeDefined();
  });

  it("carries the fit as one CSS height, from the toy's own height and its foot on the shelf", () => {
    expect(studio3TabletShelfVars("toybox", "jack", { y: 18.6, h: 16 })).toEqual({ "--s3-tsh": "min(16%, calc(18.6% - 80px))" });
    expect(studio3TabletShelfVars("toybox", "crank", { y: 18.6, h: 15 })).toEqual({ "--s3-tsh": "min(15%, calc(18.6% - 80px))" });
    expect(studio3TabletShelfVars("toybox", "lantern", LANTERN_SPOT)).toEqual({ "--s3-tsh": "min(13%, calc(18.6% - 80px))" });
    // Nothing else takes it.
    expect(studio3TabletShelfVars("toybox", "ball", { y: 93, h: 15 })).toBeUndefined();
    expect(studio3TabletShelfVars("sound", "chimes", { y: 36, h: 26 })).toBeUndefined();
  });

  it("at every tablet box: on the shelf, below the bar, at least 48 px and never smaller than W8's 8 %", () => {
    for (const s of shelfToys()) for (const h of TABLET_HEIGHTS) {
      const px = heightAt(s, h), top = (s.y / 100) * h - px;
      expect(top, `${s.key} at ${h}`).toBeGreaterThanOrEqual(BAR);
      expect(px, `${s.key} at ${h}`).toBeGreaterThanOrEqual(48);
      expect(px, `${s.key} at ${h}`).toBeGreaterThanOrEqual(0.08 * h - 0.01);
      expect(px, `${s.key} at ${h}`).toBeLessThanOrEqual((s.h / 100) * h + 0.01);
    }
  });

  it("gives the toys back their size on a tablet held upright (at least 1.3x W8's)", () => {
    for (const s of shelfToys()) for (const h of [1024, 1180]) expect(heightAt(s, h) / (0.08 * h), `${s.key} at ${h}`).toBeGreaterThanOrEqual(1.3);
    // The jack on the 820 x 1180 tablet: 139.5 px (W8: 94.4 px; its own 16 %: 188.8 px, which would reach under the bar).
    expect(heightAt({ y: 18.6, h: 16 }, 1180)).toBeCloseTo(139.48, 1);
  });

  it("only the tablet query reads it; the phone places are unchanged", () => {
    const query = `@media ${STUDIO3_TABLET_MEDIA}{`;
    const block = css.slice(css.lastIndexOf(query));
    expect(block.slice(0, block.indexOf("}\n}") + 3)).toMatch(/\.s3-room__plate \[data-s3-tablet\]\[data-s3-tablet-shelf\]\{height:var\(--s3-tsh\)!important\}/);
    expect(css.match(/--s3-tsh/g)).toHaveLength(1);
    expect(studio3PhoneVars("toybox", "jack", { x: 29, y: 18.6, h: 16 })).toEqual({
      "--s3-px": "29%", "--s3-py": "calc(18.6% + 12px)", "--s3-ph": "calc(min(16%, calc(18.6% - 82px)) + 12px)", "--s3-pd": "12px",
      "--s3-lx": "34%", "--s3-ly": "56.5%", "--s3-lh": "12%", "--s3-ld": "0px",
    });
  });
});
