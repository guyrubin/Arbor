/**
 * W9 gaps 1-3 (11 Dec 2026): room spots on phones. At the phone boxes of record (DEVICE_VIEWPORTS
 * se, mobile, safari, plus, landscape) the kid bar covered the Toybox shelf toys, the chimes, the
 * dome and the Festival flag, neighbouring hit areas overlapped, the Play pill stayed where it was
 * when the phone turned, and a pan arrow could sit over the glass shelf's pin. Phones now read
 * STUDIO3_PHONE_PLACES through two queries in studio3.css (upright, on its side); tablets and
 * desktop keep their places. The pan arrows take studio3PanTop.
 *
 * jsdom has no layout: this checks the arithmetic, the queries' single source and the helpers.
 * The rendered proof, every room at every phone box EN + HE (arrows at five scroll positions, a
 * turn with a spot chosen) and every desktop/tablet hit rect unchanged, is the wave guard's check
 * H and the w9 sweep.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DEVICE_VIEWPORTS } from "../../../../../scripts/capture/release-config.mjs";
import { STUDIO3_ROOM_CAST, type Studio3RoomId } from "../../../../lib/studio3Art";
import { LANTERN_SPOT } from "../missions/lantern/lanternRules";
import { STUDIO3_LANDSCAPE_MEDIA, STUDIO3_PHONE_MEDIA, STUDIO3_PHONE_PLACES, STUDIO3_ROOMS, STUDIO3_TABLET_MEDIA, studio3PhoneCss, studio3PhonePillVars, studio3PhoneVars } from "./studio3Rooms";
import { STUDIO3_PAN_GAP, STUDIO3_PLAY_MARGIN, studio3PanTop, studio3PlayTopMargin } from "./Studio3Room";

const here = path.dirname(fileURLToPath(import.meta.url));
const css = readFileSync(path.join(here, "studio3.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
/** The three queries as plain predicates (the media strings below are checked against them). */
const phone = (w: number) => w <= 699.98;
const landscape = (w: number, h: number) => w >= 700 && w <= 1199.98 && h <= 699.98;
const tablet = (w: number, h: number) => w >= 700 && w <= 1199.98 && h >= 700;

describe("Room spots on phones (W9 gaps 1-3)", () => {
  it("names only objects that exist in their room", () => {
    for (const shape of ["portrait", "landscape"] as const) {
      for (const [room, places] of Object.entries(STUDIO3_PHONE_PLACES[shape]) as [Studio3RoomId, Record<string, object>][]) {
        const keys = new Set([...STUDIO3_ROOMS[room].map((s) => s.key), ...STUDIO3_ROOM_CAST[room].map((c) => `cast:${c.who}`), ...(room === "toybox" ? ["lantern"] : []), ...(room === "cozy" ? ["lamp"] : [])]);
        for (const key of Object.keys(places)) expect(keys.has(key), `${shape} ${room}: ${key}`).toBe(true);
      }
    }
  });

  it("every phone box of record matches exactly one phone query; tablets and desktop match none", () => {
    expect(STUDIO3_PHONE_MEDIA).toBe("(max-width:699.98px)");
    expect(STUDIO3_LANDSCAPE_MEDIA).toBe("(min-width:700px) and (max-width:1199.98px) and (max-height:699.98px)");
    expect(STUDIO3_TABLET_MEDIA).toBe("(min-width:700px) and (max-width:1199.98px) and (min-height:700px)");
    for (const v of DEVICE_VIEWPORTS) {
      const isPhone = /^(se|mobile|safari|plus|landscape)-/.test(v.id);
      expect([phone(v.w), landscape(v.w, v.h)].filter(Boolean).length, v.id).toBe(isPhone ? 1 : 0);
      expect(tablet(v.w, v.h), v.id).toBe(false);
    }
    for (const [w, h] of [[768, 1024], [820, 1180], [1024, 768], [1180, 820]]) expect(phone(w) || landscape(w, h)).toBe(false);
    // Each query is written once in the stylesheet and reads only its own custom properties.
    for (const [query, prefix] of [[STUDIO3_PHONE_MEDIA, "--s3-p"], [STUDIO3_LANDSCAPE_MEDIA, "--s3-l"]] as const) {
      const at = css.split(`@media ${query}{`);
      expect(at.length - 1, query).toBe(1);
      const block = at[1].slice(0, at[1].indexOf("\n}"));
      expect(block).toContain(`.s3-room__plate [data-s3-phone]{left:var(${prefix}x)!important;top:var(${prefix}y)!important;height:var(${prefix}h)!important;padding-block-end:var(${prefix}d)!important}`);
      expect(block).toContain(`.s3-room__plate [data-s3-phone][data-zone]{width:var(${prefix}w)!important}`);
    }
  });

  it("carries both phone places, and nothing for an object that keeps its place on every phone", () => {
    expect(studio3PhoneVars("story", "books", { x: 50, y: 92, h: 14, w: 64 })).toBeUndefined();
    // The jack: upright it stands on the shelf below the bar (its hit area reaches 12 px under the
    // shelf); on its side, where the shelf is under the bar, it stands on the window sill.
    expect(studio3PhoneVars("toybox", "jack", { x: 29, y: 18.6, h: 16 })).toEqual({
      "--s3-px": "29%", "--s3-py": "calc(18.6% + 12px)", "--s3-ph": "calc(min(16%, calc(18.6% - 82px)) + 12px)", "--s3-pd": "12px",
      "--s3-lx": "34%", "--s3-ly": "56.5%", "--s3-lh": "12%", "--s3-ld": "0px",
    });
    // A zone placed on its side only keeps its own place upright (the window, Cozy World).
    expect(studio3PhoneVars("cozy", "window", { x: 50, y: 58, h: 40, w: 22 })).toMatchObject({ "--s3-px": "50%", "--s3-py": "58%", "--s3-ph": "40%", "--s3-pw": "22%", "--s3-ly": "56%", "--s3-lh": "min(40%, calc(56% - 82px))" });
    // The lantern's pill stands under its hit area's reach.
    expect(studio3PhonePillVars("toybox", "lantern", LANTERN_SPOT)).toEqual({ "--s3-pqx": "72%", "--s3-pqy": "calc(19.6% + 12px)", "--s3-lqx": "55%", "--s3-lqy": "57.5%" });
    // Tablet and desktop places are not touched.
    expect(STUDIO3_ROOMS.toybox.find((s) => s.key === "jack")).toMatchObject({ x: 29, y: 18.6, h: 16 });
  });

  it("an object kept clear of the bar stands below it at every upright phone height, a full target", () => {
    // Upright, the toybox, story and trail plates are the screen's height (se 667 ... mobile 812;
    // safari 664); the bar's foot is 76 px. Sound's plate is shorter (its tray below): 351 px on se.
    for (const [room, places] of Object.entries(STUDIO3_PHONE_PLACES.portrait) as [Studio3RoomId, Record<string, object>][]) {
      for (const [key, place] of Object.entries(places) as [string, { clear?: number; d?: number }][]) {
        if (place.clear === undefined) continue;
        const base = key === "lantern" ? LANTERN_SPOT : STUDIO3_ROOMS[room].find((s) => s.key === key)!;
        const p = { ...base, ...place };
        for (const H of room === "sound" ? [351, 664, 812] : [664, 667, 740, 812]) {
          const foot = (p.y / 100) * H, height = Math.min((p.h / 100) * H, foot - place.clear!);
          expect(foot - height, `${room} ${key} at ${H}`).toBeGreaterThanOrEqual(76);
          expect(height + (place.d ?? 0), `${room} ${key} at ${H}: its hit area`).toBeGreaterThanOrEqual(48);
        }
      }
    }
    expect(studio3PhoneCss({ x: 6, y: 36, h: 26 }, { clear: 82 }).h).toBe("min(26%, calc(36% - 82px))");
  });

  it("the Play pill keeps below the kid bar on a phone, upright and on its side", () => {
    const bar = { closest: () => ({ getBoundingClientRect: () => ({ bottom: 76 }) }) };
    const doc = { querySelector: () => bar } as unknown as Pick<Document, "querySelector">;
    const media = (match: string | null) => ({ matchMedia: (q: string) => ({ matches: q === match }) }) as unknown as Pick<Window, "matchMedia">;
    expect(studio3PlayTopMargin(0, media(null), doc)).toBe(STUDIO3_PLAY_MARGIN);
    expect(studio3PlayTopMargin(0, media(STUDIO3_PHONE_MEDIA), doc)).toBe(84);
    expect(studio3PlayTopMargin(0, media(STUDIO3_LANDSCAPE_MEDIA), doc)).toBe(84);
  });

  describe("the pan arrows keep clear of the room's objects (gap 3)", () => {
    const column = { l: 10, r: 62 };
    it("keep their own place when nothing in their column is under it", () => {
      expect(studio3PanTop(300, 52, column, [{ l: 100, r: 200, t: 280, b: 380 }], 84, 650)).toBe(300);
    });
    it("step to the nearest clear top when a spot or its pin is under them", () => {
      // The glass shelf's zone (290-377) and its pin in the arrow's column: the arrow goes above it.
      const shelf = { l: -20, r: 80, t: 290, b: 377 };
      expect(studio3PanTop(300, 52, column, [shelf], 84, 650)).toBe(290 - STUDIO3_PAN_GAP - 52);
      // Below it when above is under the bar.
      expect(studio3PanTop(120, 52, column, [{ ...shelf, t: 100, b: 200 }], 84, 650)).toBe(200 + STUDIO3_PAN_GAP);
    });
    it("fit between two things when there is room, and step aside when the column is taken", () => {
      const a = { l: 0, r: 60, t: 100, b: 250 }, b = { l: 0, r: 60, t: 320, b: 600 };
      expect(studio3PanTop(300, 52, column, [a, b], 84, 650)).toBe(260);
      expect(studio3PanTop(300, 52, column, [{ l: 0, r: 60, t: 80, b: 660 }], 84, 650)).toBeNull();
    });
    it("stay between the bar and the picture's visible foot", () => {
      const top = studio3PanTop(600, 52, column, [{ l: 0, r: 60, t: 300, b: 620 }], 84, 640)!;
      expect(top).toBeGreaterThanOrEqual(84);
      expect(top + 52).toBeLessThanOrEqual(640);
    });
  });
});
