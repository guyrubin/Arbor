// B-SHELL-42 r3 → B-SHELL-35 — the open avatar menu fits its surface, EN and HE.
//
// Below lg (every phone box) the strip's chip opens the menu as a Sheet: full-bleed at the
// bottom edge, so it fits any width by construction and the old end-edge overflow (29 Oct:
// a 200 px list pushed off the 390 HE screen) cannot recur. At lg and up the popover hangs
// from the sidebar chip's START edge and spans the chip (logical insets, direction-free), so
// it never leaves the sidebar. Source arithmetic, not a rendered verdict: the sidebar width
// is read from Shell's grid, the chip's from the sidebar's own padding.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SWITCHER_LIST_MIN_WIDTH_PX, SWITCHER_LIST_STYLE } from "./AccountMenu";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (f: string) => readFileSync(path.join(here, f), "utf8");
const menu = read("AccountMenu.tsx");
const shell = read("Shell.tsx");
const sidebar = read("Sidebar.tsx");

/** Tailwind spacing step → px (the 4 px scale). */
const tw = (cls: string, src: string) => Number(new RegExp(`\\b${cls}-(\\d+)\\b`).exec(src)![1]) * 4;

describe("B-SHELL-35 — the avatar menu fits: a Sheet below lg, a chip-wide popover at lg", () => {
  it("below lg the menu is the shared Sheet (useCompactSurface), never the absolute popover", () => {
    expect(menu).toContain("const compact = useCompactSurface();");
    expect(menu).toMatch(/!kidLocked && asSheet && \(\s*<Sheet open=\{open\}/);
    expect(menu).toMatch(/!kidLocked && !asSheet && open && \(\s*<div id=\{menuId\} role="group"[^>]*style=\{SWITCHER_LIST_STYLE\}/);
  });

  it("the popover hangs from the chip's start edge and spans it (logical insets)", () => {
    expect(SWITCHER_LIST_STYLE.insetInlineStart).toBe(0);
    expect(SWITCHER_LIST_STYLE.insetInlineEnd).toBe(0);
    expect(SWITCHER_LIST_STYLE).not.toHaveProperty("left");
    expect(SWITCHER_LIST_STYLE).not.toHaveProperty("right");
  });

  it("the narrowest sidebar chip is still wider than the popover's minimum", () => {
    const narrowest = Number(/lg:grid-cols-\[(\d+)px_/.exec(shell)![1]);
    const pad = tw("px", /className="hidden lg:flex[^"]*"/.exec(sidebar)![0]);
    expect([narrowest, pad]).toEqual([248, 16]);
    expect(narrowest - 2 * pad).toBeGreaterThanOrEqual(SWITCHER_LIST_MIN_WIDTH_PX);
  });

  it("NEGATIVE CONTROL: an end-edge anchor would be caught", () => {
    const endAnchored = { ...SWITCHER_LIST_STYLE, insetInlineStart: undefined, insetInlineEnd: 0 };
    expect(endAnchored.insetInlineStart).not.toBe(0);
  });
});
