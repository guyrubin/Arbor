import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ROOM_LIFE, RoomLife } from "./RoomLife";
import { STUDIO3_ROOM_ORDER } from "./studio3Rooms";

const css = readFileSync(path.join(__dirname, "roomLife.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const frames = [...css.matchAll(/@keyframes\s+([\w-]+)\{((?:[^{}]*\{[^{}]*\})*)\}/g)];

describe("the rooms breathe (roomLife)", () => {
  it("every room has its own life, all of it inside the picture, hidden from a screen reader", () => {
    for (const room of STUDIO3_ROOM_ORDER) {
      const { sky, water, dust } = ROOM_LIFE[room];
      expect(sky || water || dust, room).toBeTruthy();
      for (const box of [sky, water]) if (box) {
        expect(box.x >= 0 && box.y >= 0 && box.x + box.w <= 100 && box.y + box.h <= 100, room).toBe(true);
      }
      const html = renderToStaticMarkup(<RoomLife room={room} />).replace(/<link[^>]*>/g, "");
      expect(html).toMatch(/^<span class="s3-life" aria-hidden="true"/);
      expect(html).not.toMatch(/<button|tabindex/i);
    }
  });
  it("animates transform and opacity only (and the scale, rotate and translate transforms)", () => {
    expect(frames.length).toBeGreaterThan(15);
    for (const [, name, body] of frames) for (const [, prop] of body.matchAll(/[{;]\s*([\w-]+)\s*:/g)) {
      expect(["transform", "opacity", "scale", "rotate", "translate"], name).toContain(prop);
    }
  });
  it("no two Studio 3.0 sheets share an animation name (names are global: the last sheet loaded would win)", () => {
    const names = readdirSync(__dirname).filter((f) => f.endsWith(".css"))
      .flatMap((f) => [...readFileSync(path.join(__dirname, f), "utf8").matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]));
    expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
  });
  it("never takes a touch, and rests while a mission is up", () => {
    expect(css).toMatch(/\.s3-life\{[^}]*pointer-events:none/);
    expect(css).toMatch(/\.s3-stitch\{[^}]*pointer-events:none/);
    expect(css).toMatch(/\[data-mission-up\][^{]*\{animation-play-state:paused\}/);
  });
});
