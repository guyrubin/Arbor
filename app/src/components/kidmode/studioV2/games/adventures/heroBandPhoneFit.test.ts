/**
 * Wave 9 (phones): Hero Band fits one phone screen in every phase. Before, a child scrolled to
 * reach the second row of move pads, the dance steps and the buttons on every DEVICE_VIEWPORTS
 * phone box. The fit is two blocks in heroBand.css: one for a phone held upright (max-width
 * 600px) and one for a phone on its side (max-height 500px, landscape). Neither may reach a
 * tablet or the desktop, and every target either block sizes stays a 48 px target.
 *
 * jsdom has no layout, so this reads the shipped rules and evaluates each block's media query
 * against the boxes. The rendered proof is the kids wave guard's check I and the wave-9 sweep.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DEVICE_VIEWPORTS } from "../../../../../../scripts/capture/release-config.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const raw = readFileSync(path.join(here, "heroBand.css"), "utf8");
/** The wave-9 blocks close the stylesheet, after their "W9 (phones)" note. */
const css = raw.slice(raw.indexOf("/* W9 (phones)")).replace(/\/\*[\s\S]*?\*\//g, "");

interface Box { w: number; h: number }
const DEVICE: (Box & { id: string })[] = DEVICE_VIEWPORTS.map(({ id, w, h }: Box & { id: string }) => ({ id, w, h }));
const PHONES = DEVICE.filter((b) => !/^(desktop|wide)-/.test(b.id));
const LARGE: Box[] = [...DEVICE.filter((b) => /^(desktop|wide)-/.test(b.id)), { w: 768, h: 1024 }, { w: 820, h: 1180 }, { w: 1024, h: 768 }, { w: 1180, h: 820 }];

interface Rule { media: string; selectors: string[]; decls: Record<string, string> }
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
  return media.replace(/^@media\s*/, "").split(",").some((part) => [...part.matchAll(/\(([^)]+)\)/g)].every(([, cond]) => {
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

const all = rules(css);
/** The W9 blocks are the ones that size the whole card for a phone. */
const blocks = [...new Set(all.filter((r) => r.selectors.includes(".adventure.adventure--band")).map((r) => r.media))];
const upright = blocks.find((m) => /max-width: ?600px/.test(m)) ?? "";
const sideways = blocks.find((m) => /max-height: ?500px/.test(m) && /landscape/.test(m)) ?? "";
const inBlock = (media: string) => all.filter((r) => r.media === media);
const px = (value: string | undefined) => parseFloat(String(value));

describe("wave 9: Hero Band fits a phone without scrolling", () => {
  it("has one upright-phone block and one sideways-phone block", () => {
    expect(blocks).toHaveLength(2);
    expect(all.every((r) => r.media === upright || r.media === sideways)).toBe(true);
    expect(upright).not.toBe("");
    expect(sideways).not.toBe("");
  });

  it("between them the two blocks reach every phone box of record (EN and HE), and only phones", () => {
    for (const b of PHONES) expect(matches(upright, b) || matches(sideways, b), b.id).toBe(true);
    for (const b of LARGE) {
      expect(matches(upright, b), `${b.w}x${b.h}`).toBe(false);
      expect(matches(sideways, b), `${b.w}x${b.h}`).toBe(false);
    }
  });

  it.each([["upright", () => upright], ["sideways", () => sideways]])("%s: every target it sizes is at least 48 px", (_, media) => {
    // Rules whose subject (the last compound selector) is a tap target, not an icon inside one.
    const target = (s: string) => /^(button|\.band-pad$|\.adventure-guide-replay|\.adventure-go)/.test(s.split(/\s+|>/).filter(Boolean).pop() ?? "");
    const sized = inBlock(media()).filter((r) => r.selectors.some(target));
    expect(sized.length).toBeGreaterThan(3);
    for (const r of sized) for (const prop of ["min-block-size", "min-inline-size", "inline-size", "block-size"]) {
      if (!(prop in r.decls) || /auto|%|var\(/.test(r.decls[prop]) || px(r.decls[prop]) === 0) continue;
      expect(px(r.decls[prop]), `${r.selectors.join(", ")} { ${prop}: ${r.decls[prop]} }`).toBeGreaterThanOrEqual(48);
    }
  });

  it.each([["upright", () => upright], ["sideways", () => sideways]])("%s: the dance steps, Hear it again, the speeds and the buttons are 48 px", (_, media) => {
    const decl = (selector: string, prop: string) => inBlock(media()).filter((r) => r.selectors.includes(selector) && prop in r.decls).map((r) => px(r.decls[prop]));
    expect(decl(".adventure--band button.band-step", "min-inline-size")).toEqual([48]);
    expect(decl(".adventure--band .adventure-guide-replay", "inline-size")).toEqual([48]);
    expect(decl(".adventure--band .adventure-guide-replay", "block-size")).toEqual([48]);
    expect(decl(".adventure--band .band-tempo button", "min-block-size")).toEqual([48]);
    expect(Math.min(...decl(".adventure--band .adventure-actions button", "min-block-size"))).toBe(48);
    expect(Math.min(...inBlock(media()).filter((r) => r.selectors.some((s) => /\.band-pad$/.test(s)) && "min-block-size" in r.decls).map((r) => px(r.decls["min-block-size"])))).toBeGreaterThanOrEqual(48);
  });

  it("the phone blocks never style The Lost Tune: every selector is inside Hero Band", () => {
    expect(raw.indexOf("/* W9 (phones)")).toBeGreaterThan(0);
    for (const r of all) {
      if (!r.selectors.includes(".adventure.adventure--band")) for (const s of r.selectors) expect(s, s).toMatch(/adventure--band/);
    }
  });

  it("the 'try it at home' line waits for the finish card on a phone, which carries it (GameFinish subtitle)", () => {
    const source = readFileSync(path.join(here, "HeroBand.tsx"), "utf8");
    expect(source).toMatch(/subtitle=\{w\.transfer\}/);
    for (const media of [upright, sideways]) expect(inBlock(media).some((r) => r.selectors.includes(".adventure--band[data-phase=jam] .adventure-transfer") && r.decls.display === "none")).toBe(true);
  });
});
