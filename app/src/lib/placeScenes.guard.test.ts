import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { PLACE_SCENE_IDS, placeSceneArt, sceneForHour } from "./placeScenes";

const publicDir = path.resolve(__dirname, "../../public");
const record = JSON.parse(readFileSync(path.resolve(__dirname, "../../../docs/design/painted-home-v1.json"), "utf8")) as { assets: { file: string; prompt: string; exports: { path: string }[] }[] };

describe("place scenes", () => {
  it("every scene ships both crops as WebP under 160 KB, with provenance", () => {
    for (const id of PLACE_SCENE_IDS) {
      const entry = record.assets.find((a) => a.file === `scene-${id}`);
      expect(entry?.prompt.length ?? 0).toBeGreaterThan(80);
      for (const src of Object.values(placeSceneArt(id))) {
        const file = path.join(publicDir, src.slice(1));
        expect(existsSync(file), src).toBe(true);
        expect(statSync(file).size).toBeLessThan(160 * 1024);
        expect(entry!.exports.map((e) => e.path)).toContain(`public${src}`);
      }
    }
    expect(record.assets.length).toBe(PLACE_SCENE_IDS.length);
  });

  it("Now's painting follows the clock and covers all 24 hours", () => {
    expect([6, 12, 17, 21, 2].map(sceneForHour)).toEqual(["now-morning", "now-midday", "now-afternoon", "now-evening", "now-evening"]);
    for (let h = 0; h < 24; h += 1) expect(PLACE_SCENE_IDS).toContain(sceneForHour(h));
  });

  it("the picture is decoration: empty alt, hidden from assistive tech, still under reduced motion, mirrored in Hebrew", () => {
    const dir = path.resolve(__dirname, "../components/scene");
    const tsx = readFileSync(path.join(dir, "PlaceScene.tsx"), "utf8");
    const css = readFileSync(path.join(dir, "placeScene.css"), "utf8");
    expect(tsx).toContain('alt=""');
    expect(tsx).toContain('aria-hidden="true"');
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{ \.place-scene-art img \{ animation: none/);
    expect(css).toMatch(/html\[lang="he"\] \.place-scene-art \{ transform: scaleX\(-1\)/);
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });
});
