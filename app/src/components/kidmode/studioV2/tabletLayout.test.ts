/**
 * Wave 7 (tablet): the Kids Studio fixes found by the tablet sweep (768 x 1024, 820 x 1180,
 * 1024 x 768 and 1180 x 820, EN and HE, reduced motion too) apply on those tablets and on no
 * DEVICE_VIEWPORTS box, so phones and the desktop keep their shipped layout.
 *
 * jsdom has no layout, so this reads the shipped rules and evaluates each block's media query
 * against the boxes. The rendered before/after measurement is the wave-7 sweep's evidence.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DEVICE_VIEWPORTS } from "../../../../scripts/capture/release-config.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(path.join(here, rel), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

interface Box { w: number; h: number }
const TABLETS: Box[] = [{ w: 768, h: 1024 }, { w: 820, h: 1180 }, { w: 1024, h: 768 }, { w: 1180, h: 820 }];
const PORTRAIT_TABLETS = TABLETS.filter((b) => b.h > b.w);
const DEVICE: Box[] = DEVICE_VIEWPORTS.map(({ w, h }: Box) => ({ w, h }));

interface Rule { media: string; selectors: string[]; decls: Record<string, string> }
/** Flat rules with their enclosing @media (one level, as these files are written). */
function rules(text: string): Rule[] {
  const out: Rule[] = [];
  const walk = (body: string, media: string) => {
    let i = 0;
    while (i < body.length) {
      const open = body.indexOf("{", i);
      if (open < 0) break;
      const head = body.slice(i, open).trim();
      if (head.startsWith("@")) {
        let depth = 1, j = open + 1;
        while (j < body.length && depth) { if (body[j] === "{") depth++; else if (body[j] === "}") depth--; j++; }
        if (head.startsWith("@media")) walk(body.slice(open + 1, j - 1), head);
        i = j;
        continue;
      }
      const close = body.indexOf("}", open);
      const decls: Record<string, string> = {};
      for (const d of body.slice(open + 1, close).split(";")) {
        const k = d.indexOf(":");
        if (k > 0) decls[d.slice(0, k).trim()] = d.slice(k + 1).trim();
      }
      out.push({ media, selectors: head.split(",").map((s) => s.trim()), decls });
      i = close + 1;
    }
  };
  walk(text, "");
  return out;
}

/** Evaluates the width/height/orientation media queries these files use, for one box. */
function matches(media: string, { w, h }: Box): boolean {
  if (!media) return true;
  const query = media.replace(/^@media\s*/, "");
  return query.split(",").some((part) => [...part.matchAll(/\(([^)]+)\)/g)].every(([, cond]) => {
    const [name, raw] = cond.split(":").map((s) => s.trim());
    const px = parseFloat(raw);
    switch (name) {
      case "min-width": return w >= px;
      case "max-width": return w <= px;
      case "min-height": return h >= px;
      case "max-height": return h <= px;
      case "orientation": return raw === "portrait" ? h >= w : w > h;
      default: return false; // prefers-reduced-motion, forced-colors: not a layout block
    }
  }));
}

function find(file: string, selector: string, prop: string, pick: (media: string) => boolean): Rule {
  const hit = rules(read(file)).filter((r) => r.selectors.includes(selector) && prop in r.decls && pick(r.media));
  expect(hit, `${file} ${selector} { ${prop} }`).toHaveLength(1);
  return hit[0];
}
const tabletOnly = (media: string) => media !== "" && DEVICE.every((b) => !matches(media, b));

describe("wave 7 tablet fixes: on the tablets, never on a phone or the desktop", () => {
  /** The value a device box ends up with: the last matching rule in the file wins (one selector, one weight). */
  const settled = (selector: string, prop: string, box: { w: number; h: number }) =>
    rules(read("studio3/studio3Home.css")).filter((r) => r.selectors.includes(selector) && prop in r.decls && (r.media === "" || matches(r.media, box))).at(-1)?.decls[prop];

  it("Studio home: on an upright tablet the valley takes the height, the ticket's slot is kept and the plaza stays free for the host", () => {
    for (const b of PORTRAIT_TABLETS) {
      // The ticket's row has a fixed size, so the houses never move when the plan arrives.
      expect(settled(".studio-v2.s3-home", "grid-template", b)).toMatch(/"main" minmax\(0,1fr\) "rail" calc\(var\(--s3-ticket-h\) \+ 8px\)/);
      // The stage starts below the front houses' feet.
      const stageTop = parseFloat(settled(".s3-home", "--sy", b)!);
      for (const slot of ["near-a", "near-b"]) expect(parseFloat(settled(`[data-slot=${slot}]`, "--y", b)!)).toBeLessThan(stageTop);
    }
    // Never the phone's narrower composition, never the wide one.
    const wide = settled(".s3-home", "--sw", { w: 1280, h: 800 });
    for (const b of PORTRAIT_TABLETS) expect(settled(".s3-home", "--sw", b)).not.toBe(wide);
  });

  it("All games: three pictures a row on an upright tablet, two on a phone, five on a wide screen; a short last row is centred", () => {
    for (const b of PORTRAIT_TABLETS) expect(settled(".s3-sheet__room", "--cols", b)).toBe("3");
    expect(settled(".s3-sheet__room", "--cols", { w: 390, h: 844 })).toBe("2");
    for (const b of [{ w: 1024, h: 768 }, { w: 1280, h: 800 }]) expect(settled(".s3-sheet__room", "--cols", b)).toBe("5");
    expect(settled(".s3-sheet__tiles", "justify-content", { w: 768, h: 1024 })).toBe("center");
  });

  it("Sound room: the crew stand below the kid bar where the bar's name reaches the middle", () => {
    const r = find("studio3/soundWorkshop.css", ".s3-beat__crew", "inset-block-start", (m) => /min-height:700px/.test(m));
    expect(parseFloat(r.decls["inset-block-start"])).toBeGreaterThanOrEqual(84);
    for (const b of [{ w: 768, h: 1024 }, { w: 820, h: 1180 }]) expect(matches(r.media, b)).toBe(true);
    expect(tabletOnly(r.media)).toBe(true);
  });

  it.each([
    ["missions/festival/festival.css", ".fest__body", "margin-block"],
    ["missions/sound/band.css", ".band__body>:first-child", "margin-block-start"],
    ["missions/sound/band.css", ".band__body>:last-child", "margin-block-end"],
    ["missions/bottlepost/bottlePost.css", ".bp__body>:first-child", "margin-block-start"],
    ["missions/bottlepost/bottlePost.css", ".bp__body>:last-child", "margin-block-end"],
  ])("%s: %s stands in the middle of the panel on every tablet", (file, selector, prop) => {
    const r = find(file, selector, prop, (m) => /min-height:700px/.test(m));
    expect(r.decls[prop]).toBe("auto");
    for (const b of TABLETS) expect(matches(r.media, b)).toBe(true);
    expect(tabletOnly(r.media)).toBe(true);
  });

  it.each([
    ["missions/garage/garageDrive.css", ".garage-drive__again"],
    ["missions/garage/garageDrive.css", ".garage-drive__leave--track"],
    ["missions/lantern/lanternStages.css", ".lantern-strip__again"],
    ["missions/lantern/lanternStages.css", ".lantern-leave--drive"],
  ])("%s: %s is a 48 px target on every tablet", (file, selector) => {
    const r = find(file, selector, "min-block-size", (m) => /min-height:700px/.test(m));
    expect(parseFloat(r.decls["min-block-size"])).toBeGreaterThanOrEqual(48);
    for (const b of TABLETS) expect(matches(r.media, b)).toBe(true);
    expect(tabletOnly(r.media)).toBe(true);
  });

  it.each([".mys-panel__close", ".mys-sign__hear"])("Missing Sign: %s is a 48 x 48 target on every tablet", (selector) => {
    const r = find("missions/mystery/mysteryTrail.css", selector, "block-size", (m) => /min-height:700px/.test(m));
    expect(parseFloat(r.decls["block-size"])).toBeGreaterThanOrEqual(48);
    expect(parseFloat(r.decls["inline-size"])).toBeGreaterThanOrEqual(48);
    for (const b of TABLETS) expect(matches(r.media, b)).toBe(true);
    expect(tabletOnly(r.media)).toBe(true);
  });

  it("Big track: on an upright tablet the race bar stands low on the road, off Pep", () => {
    const r = find("missions/garage/garageDrive.css", ".garage-drive--track:not(:has(.play-opening)) .garage-drive__bar", "inset-block-end", (m) => /min-width:641px/.test(m));
    expect(r.decls["inset-block-start"]).toBe("auto");
    for (const b of PORTRAIT_TABLETS) expect(matches(r.media, b)).toBe(true);
    expect(tabletOnly(r.media)).toBe(true);
  });
});
