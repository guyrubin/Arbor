/**
 * Wave 6 gap 5: every child tap target in the Sound room is at least 48 x 48 CSS px, at every
 * DEVICE_VIEWPORTS width, EN and HE (the layout is direction-free), on its side too, and no pad's
 * hit area overlaps a neighbour. Before: the beat pads were 35 x 36 on a 375 px phone, 30 px tall
 * on its side and 40 px on a laptop.
 *
 * jsdom has no layout, so this reads the shipped rules and does the tray's arithmetic: the pad
 * sizes in every media block, and the width each pad gets at the narrowest viewport of each layout.
 * The rendered measurement (every cell, EN + HE, reduced motion) is the wave-6 sweep's evidence.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DEVICE_VIEWPORTS } from "../../../../../scripts/capture/release-config.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const css = readFileSync(path.join(here, "soundWorkshop.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const studio3 = readFileSync(path.join(here, "studio3.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const band = readFileSync(path.join(here, "../missions/sound/band.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const MIN = 48;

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
const all = rules(css);
const px = (v: string | undefined) => (v && /^-?[\d.]+px$/.test(v) ? Number.parseFloat(v) : NaN);
/** The declarations that apply to `selector` in `media` (base rules first, then that block's). */
function at(list: Rule[], selector: string, media = ""): Record<string, string> {
  const pick = (m: string) => list.filter((r) => r.media === m && r.selectors.includes(selector)).reduce((a, r) => ({ ...a, ...r.decls }), {} as Record<string, string>);
  return media ? { ...pick(""), ...pick(media) } : pick("");
}
const SIZE = ["block-size", "min-block-size", "inline-size", "min-inline-size", "height", "width", "min-height", "min-width"];
const PHONE_MEDIA = "@media (max-width:640px)";
const COMPACT_MEDIA = all.map((r) => r.media).find((m) => /max-width:\s*479\.98px/.test(m)) ?? "";

describe("Sound room tap targets (wave 6 gap 5)", () => {
  it("no rule in any media block draws a pad, a speed or Play / Mix it up under 48 px", () => {
    const targets = [".s3-beat__pad", ".s3-beat__tempo>button", ".s3-beat__go>button", ".s3-beat__go .studio-v2__action-button"];
    const seen: string[] = [];
    for (const r of all) for (const sel of r.selectors) {
      if (!targets.includes(sel)) continue;
      for (const prop of SIZE) {
        const v = px(r.decls[prop]);
        if (!Number.isNaN(v) && v > 0) { seen.push(`${r.media || "base"} ${sel} ${prop}`); expect(v, `${r.media || "base"} ${sel} ${prop}`).toBeGreaterThanOrEqual(MIN); }
      }
    }
    expect(seen).toContain("base .s3-beat__pad block-size");
    expect(seen).toContain("base .s3-beat__pad min-inline-size");
    expect(seen).toContain("base .s3-beat__tempo>button min-block-size");
    expect(seen).toContain("base .s3-beat__go>button min-block-size");
  });

  it("from 480 px wide the 3 × 8 grid gives every pad at least 48 px, with a gap between pads", () => {
    const tray = at(rules(studio3), ".s3-tray");
    const padInline = px(tray.padding?.split(/\s+/)[1]);
    expect(padInline).toBeGreaterThan(0);
    for (const [media, width] of [[PHONE_MEDIA, 480], ["", 641]] as const) {
      const row = at(all, ".s3-beat__row", media);
      const label = px(row["grid-template-columns"].match(/^([\d.]+px)/)?.[1]);
      expect(row["grid-template-columns"], media).toMatch(/repeat\(8,minmax\(0,1fr\)\)/);
      const gap = px(row.gap);
      expect(gap, `${media} gap: pads never touch, so no hit area overlaps`).toBeGreaterThan(0);
      const tray = Math.min(width, 720);
      const pad = (tray - 2 * padInline - label - 8 * gap) / 8;
      expect(pad, `pad width at ${width}px`).toBeGreaterThanOrEqual(MIN);
    }
  });

  it("under 480 px two bars of four 48 px columns align the three instruments beside the controls", () => {
    expect(COMPACT_MEDIA).not.toBe("");
    const beat = at(all, ".s3-beat", COMPACT_MEDIA);
    const row = at(all, ".s3-beat__grid", COMPACT_MEDIA);
    const go = at(all, ".s3-beat__go", COMPACT_MEDIA);
    const pad = at(all, ".s3-beat__pad", COMPACT_MEDIA);
    expect(row["grid-template-columns"]).toMatch(/^[\d.]+px repeat\(4,minmax\(48px,1fr\)\)$/);
    expect(row["grid-template-rows"]).toBe("repeat(3,48px) 8px repeat(3,48px)");
    expect(row.gap).toBe("0");
    expect(at(all, ".s3-beat__row>.s3-beat__inst", COMPACT_MEDIA)["grid-row"]).toBe("var(--first)");
    expect(at(all, ".s3-beat__row::after", COMPACT_MEDIA)["grid-row"]).toBe("var(--second)");
    expect(at(all, ".s3-beat__row>.s3-beat__pad:nth-of-type(n+5)", COMPACT_MEDIA)["grid-row"]).toBe("var(--second)");
    // Edge to edge is no overlap: each pad is exactly its own 48 px cell, its tile drawn inside
    // (a transparent border, the background clipped to the padding box).
    expect(pad.border).toBe("2px solid transparent");
    expect(pad["background-clip"]).toBe("padding-box");
    // The narrowest phone in the matrix still has room for four 48 px columns beside the controls.
    const narrowest = Math.min(...DEVICE_VIEWPORTS.map((v) => v.w));
    const padInline = px(beat.padding.split(/\s+/)[1]);
    const label = px(row["grid-template-columns"].match(/^([\d.]+px)/)?.[1]);
    const free = narrowest - 2 * padInline - px(go["inline-size"]) - px(beat["column-gap"]) - label;
    expect(free / 4, `pad width at ${narrowest}px`).toBeGreaterThanOrEqual(MIN);
    // Sound off: the chip stands in the controls' column, so the grid sets the tray's height.
    expect(at(all, ".s3-beat__chip", COMPACT_MEDIA)["grid-column"]).toBe("2");
    expect(at(all, ".s3-beat__grid", COMPACT_MEDIA)["grid-row"]).toBe("1/span 2");
  });

  it("the guide and the visitor are 48 px targets in the Sound room", () => {
    expect(px(at(all, ".s3-room[data-s3-beat] .s3-host")["--kid-touch"])).toBeGreaterThanOrEqual(MIN);
    const cast = at(all, ".s3-room[data-s3-beat] .s3-cast");
    expect(px(cast["min-inline-size"])).toBeGreaterThanOrEqual(MIN);
    expect(px(cast["min-block-size"])).toBeGreaterThanOrEqual(MIN);
  });

  it("The Lost Tune's close is 48 px in every layout (on its side too)", () => {
    const closes = rules(band).filter((r) => r.selectors.includes(".band .band__close"));
    expect(closes.length).toBeGreaterThan(1);
    for (const r of closes) for (const prop of ["inline-size", "block-size"]) {
      if (r.decls[prop]) expect(px(r.decls[prop]), `${r.media || "base"} ${prop}`).toBeGreaterThanOrEqual(MIN);
    }
  });
});
