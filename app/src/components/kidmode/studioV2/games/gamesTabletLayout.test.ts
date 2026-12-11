/**
 * Wave 8 (games tablet audit): the fixes found by opening every game behind the All games tiles at
 * the four tablet boxes (768 x 1024, 820 x 1180, 1024 x 768, 1180 x 820), EN and HE, reduced motion
 * too. They apply on those tablets and on no DEVICE_VIEWPORTS box, so phones and the desktop keep
 * their shipped layout — except Hero Band's stage, which was clipped on every screen (below).
 *
 * jsdom has no layout, so this reads the shipped rules and evaluates each block's media query
 * against the boxes. The rendered before/after sweep is the wave-8 evidence.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DEVICE_VIEWPORTS } from "../../../../../scripts/capture/release-config.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(path.join(here, rel), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

interface Box { w: number; h: number }
const TABLETS: Box[] = [{ w: 768, h: 1024 }, { w: 820, h: 1180 }, { w: 1024, h: 768 }, { w: 1180, h: 820 }];
const PORTRAIT_TABLETS = TABLETS.filter((b) => b.h > b.w);
const DEVICE: Box[] = DEVICE_VIEWPORTS.map(({ w, h }: Box) => ({ w, h }));

interface Rule { media: string; selectors: string[]; decls: Record<string, string> }
/** Flat style rules with their enclosing @media (one level); @container/@keyframes blocks are skipped. */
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
      default: return false;
    }
  }));
}

function find(file: string, selector: string, prop: string, pick: (media: string) => boolean): Rule {
  const hit = rules(read(file)).filter((r) => r.selectors.includes(selector) && prop in r.decls && pick(r.media));
  expect(hit, `${file} ${selector} { ${prop} }`).toHaveLength(1);
  return hit[0];
}
const tabletOnly = (media: string) => media !== "" && DEVICE.every((b) => !matches(media, b));
const onTablets = (media: string) => /min-height: ?700px/.test(media);

describe("wave 8 games tablet fixes: on the tablets, never on a phone or the desktop", () => {
  it.each([
    ["makers/play/makerPlay.css", ".play-button", "min-block-size"],
    ["makers/play/makerPlay.css", ".play-button", "min-inline-size"],
    // HudButton sizes itself inline from --kid-touch (44 px by default), so the tablet raises that too.
    ["makers/play/makerPlay.css", ".play-button", "--kid-touch"],
    ["makers/makerDesk/makerDesk.css", ".md-tile", "min-block-size"],
    ["makers/clayTheatre/clayTheatre.css", ".ct-lump", "min-block-size"],
  ])("%s: %s is a 48 px target on every tablet", (file, selector, prop) => {
    const r = find(file, selector, prop, onTablets);
    expect(parseFloat(r.decls[prop])).toBeGreaterThanOrEqual(48);
    for (const b of TABLETS) expect(matches(r.media, b)).toBe(true);
    expect(tabletOnly(r.media)).toBe(true);
  });

  it("Maker Desk: Power up is 48 px tall on every tablet", () => {
    const r = find("makers/makerDesk/makerDesk.css", ".md-frontbar", "block-size", onTablets);
    expect(r.decls["block-size"]).toBe("max(9%, 48px)");
    for (const b of TABLETS) expect(matches(r.media, b)).toBe(true);
    expect(tabletOnly(r.media)).toBe(true);
  });

  it("Maker Desk: on an upright tablet the bench is sized by the screen's height (Aya clear of the kid bar)", () => {
    const r = find("makers/makerDesk/makerDesk.css", ".md-room", "--bench-w", onTablets);
    expect(r.decls["--bench-w"]).toBe("min(124cqi, 78cqb)");
    for (const b of PORTRAIT_TABLETS) expect(matches(r.media, b)).toBe(true);
    for (const b of TABLETS.filter((t) => t.w > t.h)) expect(matches(r.media, b)).toBe(false);
    expect(tabletOnly(r.media)).toBe(true);
  });

  it("adventures: Hear it again is 48 x 48 on every tablet", () => {
    const r = find("adventures/adventures.css", ".adventure-guide-replay", "width", onTablets);
    expect(parseFloat(r.decls.width)).toBeGreaterThanOrEqual(48);
    expect(parseFloat(r.decls.height)).toBeGreaterThanOrEqual(48);
    for (const b of TABLETS) expect(matches(r.media, b)).toBe(true);
    expect(tabletOnly(r.media)).toBe(true);
  });

  it("adventures: on an upright tablet the card stands in the middle (safe), not at the top over an empty third", () => {
    const r = find("adventures/adventures.css", ".studio-game-view.studio-game-view--play:has(.studio-game-view__mechanic .adventure)", "align-content", onTablets);
    expect(r.decls["align-content"]).toBe("safe center");
    for (const b of PORTRAIT_TABLETS) expect(matches(r.media, b)).toBe(true);
    expect(tabletOnly(r.media)).toBe(true);
  });
});

describe("wave 8: Hero Band's stage is its own, not The Lost Tune's picture box", () => {
  it("The Lost Tune still sizes its .band-stage as a 1600:893 picture", () => {
    const lostTune = rules(read("../missions/sound/band.css")).find((r) => r.media === "" && r.selectors.includes(".band-stage"));
    expect(lostTune?.decls["aspect-ratio"]).toBe("1600/893");
  });
  it("Hero Band undoes it on every screen (the move pads were clipped off: 'Your turn' with nothing to tap)", () => {
    const r = find("adventures/heroBand.css", ".adventure--band .band-stage", "aspect-ratio", (m) => m === "");
    expect(r.decls["aspect-ratio"]).toBe("auto");
    expect(r.decls["inline-size"]).toBe("auto");
  });
});

describe("wave 8: Hero Band on a landscape tablet shows all its pads without scrolling", () => {
  it.each([".band-stage", ".band-floor", ".band-pad"])("%s is trimmed on landscape tablets only", (part) => {
    const r = find("adventures/heroBand.css", `.adventure--band ${part}`, "min-block-size", onTablets);
    for (const b of TABLETS.filter((t) => t.w > t.h)) expect(matches(r.media, b)).toBe(true);
    for (const b of PORTRAIT_TABLETS) expect(matches(r.media, b)).toBe(false);
    expect(tabletOnly(r.media)).toBe(true);
  });
});
