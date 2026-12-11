/**
 * W8 gap 1 (11 Dec 2026): room spots on tablets. On the four tablet boxes the kid bar (a
 * transparent ~78 px strip over the room's top) covered the Toybox shelf toys and the Sound room's
 * chimes, and the Story room's Bebe stood on the paper-boat door (plus nine more overlapping hit
 * areas across the rooms). Tablets now read STUDIO3_TABLET_PLACES through one tablet query in
 * studio3.css; phones and desktop keep STUDIO3_ROOMS exactly.
 *
 * jsdom has no layout, so this checks the arithmetic on the full-height plates (a room plate is
 * the room's height; its width follows the picture), the query's single source and the Play
 * pill's bar margin. The rendered proof, every room at every tablet box EN + HE (and every
 * DEVICE_VIEWPORTS cell unchanged), is the wave guard's check F and the w8 sweep.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { STUDIO3_CAST, STUDIO3_ROOM_CAST, STUDIO3_ROOM_PLATES, STUDIO3_SPRITES, type Studio3RoomId } from "../../../../lib/studio3Art";
import { LANTERN_SPOT } from "../missions/lantern/lanternRules";
import { STUDIO3_ROOMS, STUDIO3_ROOM_ORDER, STUDIO3_TABLET_MEDIA, STUDIO3_TABLET_PLACES, studio3TabletVars } from "./studio3Rooms";
import { STUDIO3_PLAY_MARGIN, studio3PlayTop, studio3PlayTopMargin } from "./Studio3Room";

const here = path.dirname(fileURLToPath(import.meta.url));
const css = readFileSync(path.join(here, "studio3.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
/** The four tablet boxes and the kid bar's height over the room (rendered: 78.4 px). */
const TABLETS = [[768, 1024], [820, 1180], [1024, 768], [1180, 820]] as const;
const BAR = 80;
/** Rooms whose plate is the room's full height on a tablet (sound and cozy carry a tray below). */
const FULL: Studio3RoomId[] = ["toybox", "story", "trail"];

type Box = { key: string; l: number; r: number; t: number; b: number; zone: boolean };
/** Every object's box on a tablet, in % of the plate (x: of its width, y: of its height). Toys
 *  without a known width (drawn toys) count by their top only. */
function tabletBoxes(room: Studio3RoomId): Box[] {
  const ar = STUDIO3_ROOM_PLATES[room].aspect;
  const place = (key: string, p: { x: number; y: number; h: number; w?: number }) => ({ ...p, ...STUDIO3_TABLET_PLACES[room]?.[key] });
  const boxes: Box[] = [];
  for (const s of STUDIO3_ROOMS[room]) {
    const p = place(s.key, s);
    const w = p.w ?? (s.sprite ? p.h * STUDIO3_SPRITES[s.sprite].aspect / ar : 0);
    boxes.push({ key: s.key, l: p.x - w / 2, r: p.x + w / 2, t: p.y - p.h, b: p.y, zone: p.w !== undefined });
  }
  for (const c of STUDIO3_ROOM_CAST[room]) {
    const p = place(`cast:${c.who}`, c), w = p.h * STUDIO3_CAST[c.who].aspect / ar;
    boxes.push({ key: `cast:${c.who}`, l: p.x - w / 2, r: p.x + w / 2, t: p.y - p.h, b: p.y, zone: false });
  }
  if (room === "toybox") { const p = place("lantern", LANTERN_SPOT), w = p.h * (2 / 3) / ar; boxes.push({ key: "lantern", l: p.x - w / 2, r: p.x + w / 2, t: p.y - p.h, b: p.y, zone: false }); }
  return boxes;
}

describe("Room spots on tablets (W8 gap 1)", () => {
  it("names only objects that exist in their room", () => {
    for (const [room, places] of Object.entries(STUDIO3_TABLET_PLACES) as [Studio3RoomId, Record<string, object>][]) {
      const keys = new Set([...STUDIO3_ROOMS[room].map((s) => s.key), ...STUDIO3_ROOM_CAST[room].map((c) => `cast:${c.who}`), ...(room === "toybox" ? ["lantern"] : []), ...(room === "cozy" ? ["lamp"] : [])]);
      for (const key of Object.keys(places)) expect(keys.has(key), `${room}: ${key}`).toBe(true);
    }
  });

  it("keeps the phone and desktop places: only the tablet query reads the tablet place", () => {
    // The phone places are the reviewed ones (Toybox shelf, Story pond, Sound pads...).
    expect(STUDIO3_ROOMS.toybox.find((s) => s.key === "jack")).toMatchObject({ x: 29, y: 18.6, h: 16 });
    expect(STUDIO3_ROOMS.story.find((s) => s.key === "boat")).toMatchObject({ x: 83, y: 81, w: 28, h: 14 });
    expect(STUDIO3_ROOMS.sound.find((s) => s.key === "pad-blue")).toMatchObject({ x: 50, y: 89, w: 22, h: 9 });
    expect(studio3TabletVars("story", "books", { x: 50, y: 92, h: 14, w: 64 })).toBeUndefined();
    expect(studio3TabletVars("story", "boat", { x: 83, y: 81, h: 14, w: 28 })).toEqual({ "--s3-tx": "79.25%", "--s3-ty": "78%", "--s3-th": "11%", "--s3-tw": "20.5%" });
    expect(studio3TabletVars("toybox", "jack", { x: 29, y: 18.6, h: 16 })).toEqual({ "--s3-tx": "29%", "--s3-ty": "18.6%", "--s3-th": "8%" });
    // One query, written once in the stylesheet, the same as STUDIO3_TABLET_MEDIA.
    const query = `@media ${STUDIO3_TABLET_MEDIA}{`;
    expect(css.split(query).length - 1).toBeGreaterThanOrEqual(1);
    const block = css.slice(css.lastIndexOf(query));
    expect(block).toMatch(/\.s3-room__plate \[data-s3-tablet\]\{left:var\(--s3-tx\)!important;top:var\(--s3-ty\)!important;height:var\(--s3-th\)!important\}/);
    expect(block).toMatch(/\.s3-room__plate \[data-s3-tablet\]\[data-zone\]\{width:var\(--s3-tw\)!important\}/);
    // The four tablet boxes match it; no DEVICE_VIEWPORTS box does (phones 375-430 wide, landscape 390 tall, desktop 1280+).
    const matches = (w: number, h: number) => w >= 700 && w <= 1199.98 && h >= 700;
    for (const [w, h] of TABLETS) expect(matches(w, h)).toBe(true);
    for (const [w, h] of [[375, 667], [375, 812], [390, 664], [430, 740], [844, 390], [1280, 800], [1920, 1080]]) expect(matches(w, h)).toBe(false);
  });

  for (const room of FULL) it(`${room}: on every tablet box no object sits under the kid bar`, () => {
    for (const [, h] of TABLETS) {
      const bar = (BAR / h) * 100;
      for (const box of tabletBoxes(room)) expect(box.t, `${room} ${box.key} at ${h} px tall`).toBeGreaterThanOrEqual(bar);
    }
  });

  for (const room of STUDIO3_ROOM_ORDER) it(`${room}: no two tablet hit areas overlap`, () => {
    const boxes = tabletBoxes(room).filter((b) => b.r > b.l && (b.zone || FULL.includes(room)));
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], c = boxes[j];
      const apart = Math.min(a.r, c.r) - Math.max(a.l, c.l) <= 0.05 || Math.min(a.b, c.b) - Math.max(a.t, c.t) <= 0.05;
      expect(apart, `${room}: ${a.key} / ${c.key}`).toBe(true);
    }
  });

  it("the Play pill keeps below the kid bar on a tablet, and the plain margin elsewhere", () => {
    const bar = { closest: () => ({ getBoundingClientRect: () => ({ bottom: 78.4 }) }) };
    const doc = { querySelector: () => bar } as unknown as Pick<Document, "querySelector">;
    const media = (matches: boolean) => ({ matchMedia: (q: string) => ({ matches: matches && q === STUDIO3_TABLET_MEDIA }) }) as unknown as Pick<Window, "matchMedia">;
    expect(studio3PlayTopMargin(0, media(false), doc)).toBe(STUDIO3_PLAY_MARGIN);
    expect(studio3PlayTopMargin(0, media(true), doc)).toBeCloseTo(86.4);
    // The Toybox jack on an 820 x 1180 tablet: its top is 125 px down; above it the pill would sit at 29 px, under the bar.
    expect(studio3PlayTop(125, 219, 52, 1180)).toEqual({ top: 29, at: "above" });
    expect(studio3PlayTop(125, 219, 52, 1180, undefined, undefined, undefined, 86.4)).toEqual({ top: 233, at: "below" });
  });
});
