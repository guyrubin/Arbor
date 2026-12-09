/** Wave 6 (gap 4): the rover's wheels keep their pictures' own shape. The `.s3-car` drawing
 *  (studio3/studio3.css) used to put every wheel picture in a square box, which stretched the
 *  small wheel (art 237x261) about 10% wide; the big (349x360) and bouncy (355x358) a little.
 *  Each wheel's box now has its picture's aspect ratio and the same height as before (so the
 *  ground line and the sockets do not move). The browser measure is the rendered check. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { STUDIO3_GARAGE } from "../../../../../lib/studio3Art";

const APP = path.join(__dirname, "..", "..", "..", "..", "..", "..");
const css = readFileSync(path.join(__dirname, "..", "..", "studio3", "studio3.css"), "utf8");

/** Width and height of a .webp from its header (VP8, VP8L or VP8X). */
function webpSize(file: string): { w: number; h: number } {
  const b = readFileSync(file);
  expect(b.toString("ascii", 0, 4)).toBe("RIFF"); expect(b.toString("ascii", 8, 12)).toBe("WEBP");
  const kind = b.toString("ascii", 12, 16);
  if (kind === "VP8X") return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
  if (kind === "VP8L") { const bits = b.readUInt32LE(21); return { w: 1 + (bits & 0x3fff), h: 1 + ((bits >> 14) & 0x3fff) }; }
  return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
}

/** The rule for one wheel kind: its box width (% of the rover) and its aspect ratio. */
function wheelRule(kind: string): { width: number; aspect: number } {
  const m = css.match(new RegExp(`\\.s3-car\\[data-wheels=${kind}\\] \\.s3-car__wheel\\{([^}]*)\\}`));
  expect(m, `${kind} wheel rule`).toBeTruthy();
  const body = m![1];
  const width = body.match(/inline-size:calc\((\d+(?:\.\d+)?)% \* (\d+) \/ (\d+)\)/);
  const aspect = body.match(/aspect-ratio:(\d+)\/(\d+)/);
  expect(width, `${kind} width`).toBeTruthy(); expect(aspect, `${kind} aspect-ratio`).toBeTruthy();
  return { width: Number(width![1]) * Number(width![2]) / Number(width![3]), aspect: Number(aspect![1]) / Number(aspect![2]) };
}

/** The height each wheel had before (its old square box), in % of the rover's width. */
const HEIGHT_BEFORE = { big: 31, small: 22, bouncy: 27 } as const;

describe("the rover's wheels are drawn in their own shape", () => {
  for (const kind of Object.keys(STUDIO3_GARAGE.wheels) as (keyof typeof STUDIO3_GARAGE.wheels)[]) {
    it(`${kind}: box aspect = picture aspect; height unchanged`, () => {
      const art = webpSize(path.join(APP, "public", STUDIO3_GARAGE.wheels[kind]));
      const rule = wheelRule(kind);
      // The drawn shape is the picture's own: no horizontal (or vertical) stretch.
      expect(Math.abs(rule.aspect / (art.w / art.h) - 1)).toBeLessThan(0.002);
      // Same height as before, so the wheel still sits on the same ground line.
      expect(rule.width / rule.aspect).toBeCloseTo(HEIGHT_BEFORE[kind], 6);
    });
  }
  it("the small wheel (the one seen ~10% too wide) is no longer square", () => {
    const art = webpSize(path.join(APP, "public", STUDIO3_GARAGE.wheels.small));
    expect(art).toEqual({ w: 237, h: 261 });
    expect(wheelRule("small").aspect).toBeCloseTo(237 / 261, 6);
  });
});
