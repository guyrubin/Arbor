/**
 * Wave 9: every control on the kid bar is a 48 px target on every screen. KidModeOverlay gives
 * Back and My creations an inline 44 px floor, so a stylesheet rule only lifts them with
 * !important; My creations measured 44 x 44 on every phone (and on the landscape phone, where the
 * 48 px rule without !important lost to the inline style). On a phone (max-width 440px) the bar
 * pays for the larger buttons with its gaps, edges and the name pill, so no place's name takes a
 * new line (rendered proof: kids wave guard check I and the wave-9 sweep of every place).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = path.dirname(fileURLToPath(import.meta.url));
const bar = readFileSync(path.join(here, "studioBar.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const overlay = readFileSync(path.join(here, "..", "KidModeOverlay.tsx"), "utf8");

/** [media, selector, declarations] for every rule, one @media level deep. */
function rules(text: string): [string, string, string][] {
  const out: [string, string, string][] = [];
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
        i = j; continue;
      }
      const close = body.indexOf("}", open);
      for (const selector of head.split(",")) out.push([media, selector.trim(), body.slice(open + 1, close)]);
      i = close + 1;
    }
  };
  walk(text, "");
  return out;
}
const all = rules(bar);
const decl = (body: string, prop: string) => body.split(";").map((d) => d.trim()).find((d) => d.startsWith(`${prop}:`))?.slice(prop.length + 1).trim();

describe("wave 9: the kid bar's buttons are 48 px targets", () => {
  it("the overlay still gives Back and My creations an inline 44 px floor (why the bar's rules need !important)", () => {
    const creations = overlay.slice(overlay.indexOf("data-kid-bar-creations"), overlay.indexOf("</button>", overlay.indexOf("data-kid-bar-creations")));
    expect(creations).toMatch(/minHeight: "44px"/);
    expect(creations).toMatch(/minWidth: "44px"/);
  });

  it.each([
    [".arbor-play>.studio-v2-bar>button:not([data-kid-back])", "min-block-size", "48px!important"],
    [".arbor-play>.studio-v2-bar>button[data-kid-bar-creations]", "min-inline-size", "48px!important"],
    [".arbor-play>.studio-v2-bar>button[data-kid-back]", "min-inline-size", "max(48px,var(--kid-touch,44px))!important"],
    [".arbor-play>.studio-v2-bar>button[data-kid-back]", "min-block-size", "max(48px,var(--kid-touch,44px))!important"],
  ])("on every screen %s { %s: %s }", (selector, prop, value) => {
    expect(all.filter(([media, s, body]) => media === "" && s === selector && decl(body, prop) === value)).toHaveLength(1);
  });

  it("no rule in the bar's stylesheet sizes a bar button under 48 px", () => {
    for (const [media, selector, body] of all) {
      if (!/button/.test(selector) || /kid-sun/.test(selector)) continue;
      for (const prop of ["min-inline-size", "min-block-size", "inline-size", "block-size"]) {
        const value = decl(body, prop);
        if (!value || /max\(48px/.test(value) || /var\(/.test(value)) continue;
        expect(parseFloat(value), `${media} ${selector} { ${prop}: ${value} }`).toBeGreaterThanOrEqual(48);
      }
    }
  });

  it("on a phone the bar takes the room back from its gaps, edges and name pill (the title keeps its line)", () => {
    const phone = all.filter(([media]) => /max-width:440px/.test(media));
    const gaps = phone.filter(([, s, body]) => s === ".arbor-play>.studio-v2-bar" && decl(body, "gap")).map(([, , body]) => decl(body, "gap"));
    expect(gaps.at(-1)).toBe("3px!important");
    expect(phone.some(([, s, body]) => s === ".arbor-play>.studio-v2-bar" && decl(body, "padding-inline") === "6px!important")).toBe(true);
    expect(phone.some(([, s, body]) => s === ".arbor-play>.studio-v2-bar[data-kid-bar-overlay]>[data-kid-bar-title]" && decl(body, "padding") === "6px 8px")).toBe(true);
  });
});
