/**
 * W11 desk (13 Dec 2026): room spots on desktop and laptop screens. A screen 1200 px wide or more
 * kept STUDIO3_ROOMS exactly, so the kid bar (78.4 px over the room's top) covered the Toybox
 * shelf toys and the chimes, Bebe stood on the paper-boat door, Chock on the bush, and more hit
 * areas overlapped. Desktop now reads STUDIO3_DESKTOP_PLACES through one desktop query in
 * studio3.css; phones and tablets never match it and keep their places.
 *
 * jsdom has no layout, so this checks the arithmetic on full-height plates at the desktop boxes
 * (DEVICE_VIEWPORTS desktop and wide, and common laptops), the query's single source and the Play
 * pill's bar margin. The rendered proof (every room at every desktop box EN + HE, phones and
 * tablets unchanged) is the wave guard's check L and the w11-desk sweep.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DEVICE_VIEWPORTS } from "../../../../../scripts/capture/release-config.mjs";
import { STUDIO3_CAST, STUDIO3_ROOM_CAST, STUDIO3_ROOM_PLATES, STUDIO3_SPRITES, type Studio3RoomId } from "../../../../lib/studio3Art";
import { LANTERN_SPOT } from "../missions/lantern/lanternRules";
import {
  STUDIO3_DESKTOP_MEDIA, STUDIO3_DESKTOP_PLACES, STUDIO3_LANDSCAPE_MEDIA, STUDIO3_PHONE_MEDIA, STUDIO3_ROOMS, STUDIO3_ROOM_ORDER, STUDIO3_SPOT_FLOOR,
  STUDIO3_TABLET_MEDIA, STUDIO3_TABLET_PLACES, studio3DesktopCss, studio3DesktopVars, studio3PhoneVars, studio3TabletVars, type Studio3PhonePlace,
} from "./studio3Rooms";
import { STUDIO3_PLAY_MARGIN, studio3PlayTopMargin } from "./Studio3Room";

const here = path.dirname(fileURLToPath(import.meta.url));
const css = readFileSync(path.join(here, "studio3.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
/** DEVICE_VIEWPORTS desktop and wide, and the common laptop boxes (plus a 700 px floor). */
const DESKTOPS = [[1280, 800], [1920, 1080], [1280, 720], [1366, 768], [1440, 900], [1200, 700]] as const;
/** The kid bar's foot over the room, rendered on desktop. */
const BAR = 78.4;
/** Rooms whose plate is the room's full height (sound and cozy carry a tray below). */
const FULL: Studio3RoomId[] = ["toybox", "story", "trail"];
const desktop = (w: number) => w >= 1200;

type Box = { key: string; l: number; r: number; t: number; b: number; zone: boolean };
/** One object's height in % on a plate `H` px tall (its `clear` makes it as tall as fits). */
const heightAt = (p: { y: number; h: number } & Studio3PhonePlace, H: number) => p.clear === undefined ? p.h : Math.min(p.h, p.y - (p.clear / H) * 100);
/** Every object's box on desktop, in % of the plate (x: of its width, y: of its height). */
function desktopBoxes(room: Studio3RoomId, H: number): Box[] {
  const ar = STUDIO3_ROOM_PLATES[room].aspect;
  const place = (key: string, p: { x: number; y: number; h: number; w?: number }) => ({ ...p, ...STUDIO3_DESKTOP_PLACES[room]?.[key] });
  const boxes: Box[] = [];
  for (const s of STUDIO3_ROOMS[room]) {
    const p = place(s.key, s), h = heightAt(p, H);
    const w = p.w ?? (s.sprite ? h * STUDIO3_SPRITES[s.sprite].aspect / ar : 0);
    boxes.push({ key: s.key, l: p.x - w / 2, r: p.x + w / 2, t: p.y - h, b: p.y, zone: p.w !== undefined });
  }
  for (const c of STUDIO3_ROOM_CAST[room]) {
    const p = place(`cast:${c.who}`, c), w = p.h * STUDIO3_CAST[c.who].aspect / ar;
    boxes.push({ key: `cast:${c.who}`, l: p.x - w / 2, r: p.x + w / 2, t: p.y - p.h, b: p.y, zone: false });
  }
  if (room === "toybox") { const p = place("lantern", LANTERN_SPOT), h = heightAt(p, H), w = h * (2 / 3) / ar; boxes.push({ key: "lantern", l: p.x - w / 2, r: p.x + w / 2, t: p.y - h, b: p.y, zone: false }); }
  return boxes;
}

describe("Room spots on desktop and laptop screens (W11 desk)", () => {
  it("names only objects that exist in their room", () => {
    for (const [room, places] of Object.entries(STUDIO3_DESKTOP_PLACES) as [Studio3RoomId, Record<string, object>][]) {
      const keys = new Set([...STUDIO3_ROOMS[room].map((s) => s.key), ...STUDIO3_ROOM_CAST[room].map((c) => `cast:${c.who}`), ...(room === "toybox" ? ["lantern"] : []), ...(room === "cozy" ? ["lamp"] : [])]);
      for (const key of Object.keys(places)) expect(keys.has(key), `${room}: ${key}`).toBe(true);
    }
  });

  it("one desktop query: every desktop box matches it, no phone or tablet box does", () => {
    expect(STUDIO3_DESKTOP_MEDIA).toBe("(min-width:1200px)");
    for (const v of DEVICE_VIEWPORTS) expect(desktop(v.w), v.id).toBe(/^(desktop|wide)-/.test(v.id));
    for (const [w] of DESKTOPS) expect(desktop(w)).toBe(true);
    for (const [w] of [[768, 1024], [820, 1180], [1024, 768], [1180, 820]]) expect(desktop(w)).toBe(false);
    // The phone and tablet queries end below 1200 px, so a desktop box matches only this one.
    for (const query of [STUDIO3_PHONE_MEDIA, STUDIO3_LANDSCAPE_MEDIA, STUDIO3_TABLET_MEDIA]) expect(query).toMatch(/max-width:(699|1199)\.98px/);
    // Written once in the stylesheet, reading only its own custom properties.
    const at = css.split(`@media ${STUDIO3_DESKTOP_MEDIA}{`);
    expect(at.length - 1).toBe(1);
    const block = at[1].slice(0, at[1].indexOf("\n}"));
    expect(block).toContain(".s3-room__plate [data-s3-desktop]{left:var(--s3-dx)!important;top:var(--s3-dy)!important;height:var(--s3-dh)!important;padding-block-end:var(--s3-dd)!important}");
    expect(block).toContain(".s3-room__plate [data-s3-desktop][data-zone]{width:var(--s3-dw)!important}");
    expect(css.match(/var\(--s3-d[xyhdw]\)/g)).toHaveLength(5);
  });

  it("carries the desktop place, and nothing for an object that keeps its place", () => {
    expect(studio3DesktopVars("story", "books", { x: 50, y: 92, h: 14, w: 64 })).toBeUndefined();
    expect(studio3DesktopVars("story", "boat", { x: 83, y: 81, h: 14, w: 28 })).toEqual({ "--s3-dx": "79.25%", "--s3-dy": "78%", "--s3-dh": "11%", "--s3-dd": "0px", "--s3-dw": "20.5%" });
    // The jack: on the shelf, as tall as fits below the bar, its hit area reaching under the shelf
    // only by what the 56 px floor lacks (cqh: the plate's height, also in the padding).
    expect(studio3DesktopVars("toybox", "jack", { x: 29, y: 18.6, h: 16 })).toEqual({
      "--s3-dx": "29%",
      "--s3-dy": "calc(18.6% + max(0px, calc(56px - min(16cqh, calc(18.6cqh - 80px)))))",
      "--s3-dh": "calc(min(16%, calc(18.6% - 80px)) + max(0px, calc(56px - min(16cqh, calc(18.6cqh - 80px)))))",
      "--s3-dd": "max(0px, calc(56px - min(16cqh, calc(18.6cqh - 80px))))",
    });
    // The desktop places are the W8 tablet places where both have one (the same picture, as tall).
    for (const [room, places] of Object.entries(STUDIO3_TABLET_PLACES) as [Studio3RoomId, Record<string, object>][]) {
      if (room === "toybox") continue; // the shelf toys stand as tall as fits instead of 8 %
      for (const [key, tablet] of Object.entries(places)) if (key !== "chimes") expect(STUDIO3_DESKTOP_PLACES[room]?.[key], `${room} ${key}`).toEqual(tablet);
    }
  });

  it("phones and tablets keep their places: none of their vars changed", () => {
    expect(STUDIO3_ROOMS.toybox.find((s) => s.key === "jack")).toMatchObject({ x: 29, y: 18.6, h: 16 });
    expect(studio3TabletVars("toybox", "jack", { x: 29, y: 18.6, h: 16 })).toEqual({ "--s3-tx": "29%", "--s3-ty": "18.6%", "--s3-th": "8%" });
    expect(studio3PhoneVars("toybox", "jack", { x: 29, y: 18.6, h: 16 })).toMatchObject({ "--s3-px": "29%", "--s3-py": "calc(18.6% + 12px)", "--s3-lx": "34%" });
  });

  for (const room of FULL) it(`${room}: on every desktop box no object sits under the kid bar`, () => {
    for (const [, H] of DESKTOPS) {
      const bar = (BAR / H) * 100;
      for (const box of desktopBoxes(room, H)) expect(box.t, `${room} ${box.key} at ${H} px tall`).toBeGreaterThanOrEqual(bar - 0.01);
    }
  });

  for (const room of STUDIO3_ROOM_ORDER) it(`${room}: no two desktop zones overlap`, () => {
    for (const [, H] of DESKTOPS) {
      const boxes = desktopBoxes(room, H).filter((b) => b.r > b.l && (b.zone || FULL.includes(room)));
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], c = boxes[j];
        const apart = Math.min(a.r, c.r) - Math.max(a.l, c.l) <= 0.05 || Math.min(a.b, c.b) - Math.max(a.t, c.t) <= 0.05;
        expect(apart, `${room} at ${H}: ${a.key} / ${c.key}`).toBe(true);
      }
    }
  });

  it("the shelf toys stand as tall as fits, up to their own (pre-W8) height, and are full targets", () => {
    const toys = [...STUDIO3_ROOMS.toybox.filter((s) => s.key === "jack" || s.key === "crank"), { key: "lantern", ...LANTERN_SPOT }];
    for (const s of toys) for (const [, H] of DESKTOPS) {
      const p = { ...s, ...STUDIO3_DESKTOP_PLACES.toybox?.[s.key] }, px = (heightAt(p, H) / 100) * H, foot = (s.y / 100) * H;
      expect(foot - px, `${s.key} at ${H}`).toBeGreaterThanOrEqual(80);
      expect(px, `${s.key} at ${H}`).toBeLessThanOrEqual((s.h / 100) * H + 0.01);
      // The hit area: the toy plus what the floor lacks below its foot.
      expect(Math.max(px, STUDIO3_SPOT_FLOOR), `${s.key} at ${H}`).toBeGreaterThanOrEqual(48);
      // Pre-W8 size where the screen has room for it: the 1920 x 1080 shelf keeps 121 px of the jack.
      if (H >= 1080) expect(px, `${s.key} at ${H}`).toBeGreaterThanOrEqual(0.11 * H);
    }
    expect(studio3DesktopCss({ x: 6, y: 36, h: 26 }, { clear: 82 }).h).toBe("calc(min(26%, calc(36% - 82px)) + max(0px, calc(56px - min(26cqh, calc(36cqh - 82px)))))");
  });

  it("the Play pill keeps below the kid bar on desktop too", () => {
    const bar = { closest: () => ({ getBoundingClientRect: () => ({ bottom: 78.4 }) }) };
    const doc = { querySelector: () => bar } as unknown as Pick<Document, "querySelector">;
    const media = (match: string | null) => ({ matchMedia: (q: string) => ({ matches: q === match }) }) as unknown as Pick<Window, "matchMedia">;
    expect(studio3PlayTopMargin(0, media(null), doc)).toBe(STUDIO3_PLAY_MARGIN);
    expect(studio3PlayTopMargin(0, media(STUDIO3_DESKTOP_MEDIA), doc)).toBeCloseTo(86.4);
  });
});
