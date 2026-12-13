/**
 * W11 rooms gap 2 (13 Dec 2026): the Hebrew Toybox name "בלגן בארגז הצעצועים" took two lines in the
 * kid bar at 375 px (se, mobile: it needs 152 px at 16 px, the bar leaves it 143). No copy change:
 * on a phone held upright the bar title's type steps down only as far as one line needs, never
 * under 14 px, through one custom property that only the bar's 440 px query reads.
 *
 * jsdom has no layout: a fake title wraps when its text is wider than its room at the size the
 * fit sets. The rendered proof (28 places x 5 phone boxes x EN/HE on one line, tablets and desktop
 * unchanged) is the wave guard's check K and the w11 bar sweep.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { KID_BAR_TITLE_FIT_MEDIA, KID_BAR_TITLE_MIN_PX, fitKidBarTitle } from "./KidModeOverlay";

const here = path.dirname(fileURLToPath(import.meta.url));
const barCss = readFileSync(path.join(here, "studioV2", "studioBar.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** A bar title whose text is `needAt16` px wide at 16 px (scales with the size) in `room` px. */
function fakeTitle(needAt16: number, room: number, base = 16) {
  const attrs = new Map<string, string>(), props = new Map<string, string>();
  const size = () => (attrs.has("data-kid-bar-title-fit") && props.has("--kid-bar-title-fit") ? parseFloat(props.get("--kid-bar-title-fit")!) : base);
  const lines = () => (needAt16 * size()) / 16 <= room ? 1 : 2;
  const el = {
    setAttribute: (k: string, v: string) => attrs.set(k, v), removeAttribute: (k: string) => attrs.delete(k),
    style: { setProperty: (k: string, v: string) => props.set(k, v), removeProperty: (k: string) => props.delete(k) },
    ownerDocument: { createRange: () => ({ selectNodeContents: () => {}, getClientRects: () => Array.from({ length: lines() }, (_, i) => ({ width: 60, top: 20 + i * 18 })) }) },
  };
  return { el: el as unknown as HTMLElement, size, lines, fit: () => attrs.has("data-kid-bar-title-fit") };
}
const win = (phone: boolean, base = 16) => ({ matchMedia: (q: string) => ({ matches: phone && q === KID_BAR_TITLE_FIT_MEDIA }), getComputedStyle: () => ({ fontSize: `${base}px` }) }) as unknown as Pick<Window, "matchMedia" | "getComputedStyle">;

describe("Kid bar title on one line (W11 gap 2)", () => {
  it("steps the Hebrew Toybox name down only as far as one line needs at 375 px", () => {
    const t = fakeTitle(152, 143);
    expect(t.lines()).toBe(2);
    expect(fitKidBarTitle(t.el, win(true))).toBe(15);
    expect(t.lines()).toBe(1);
  });

  it("leaves a name that already fits alone (no property, its own size)", () => {
    const t = fakeTitle(123, 123);
    expect(fitKidBarTitle(t.el, win(true))).toBeNull();
    expect(t.fit()).toBe(false);
    expect(t.size()).toBe(16);
  });

  it("never goes under 14 px: a name too long even then keeps the bar's two-line rule", () => {
    const t = fakeTitle(200, 143);
    expect(fitKidBarTitle(t.el, win(true))).toBe(KID_BAR_TITLE_MIN_PX);
    expect(t.size()).toBe(14);
    expect(t.lines()).toBe(2);
  });

  it("sets nothing on a tablet or desktop, and clears an old fit after a turn", () => {
    const t = fakeTitle(152, 143);
    fitKidBarTitle(t.el, win(true));
    expect(t.fit()).toBe(true);
    expect(fitKidBarTitle(t.el, win(false))).toBeNull();
    expect(t.fit()).toBe(false);
    expect(t.size()).toBe(16);
  });

  it("only the bar's phone query reads the fit, on the title alone", () => {
    expect(KID_BAR_TITLE_FIT_MEDIA).toBe("(max-width:440px)");
    expect(barCss).toContain("@media(max-width:440px){.arbor-play>.studio-v2-bar>[data-kid-bar-title][data-kid-bar-title-fit]{font-size:var(--kid-bar-title-fit)!important}}");
    expect(barCss.match(/--kid-bar-title-fit/g)).toHaveLength(1);
  });
});
