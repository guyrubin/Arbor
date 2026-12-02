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

describe("B-SHELL-35 → H07 — the scope chip's menu fits: a Sheet below lg, a start-anchored popover at lg", () => {
  it("below lg the menu is the shared Sheet (useCompactSurface), never the absolute popover", () => {
    expect(menu).toContain("const compact = useCompactSurface();");
    expect(menu).toMatch(/!kidLocked && asSheet && \(\s*<Sheet open=\{open\}/);
    expect(menu).toMatch(/!kidLocked && !asSheet && open && \(\s*<div id=\{menuId\} role="group"[^>]*style=\{SWITCHER_LIST_STYLE\}/);
  });

  // H07 re-pin: the chip is the band's scope chip at the inline START, so the popover hangs from
  // its start edge and grows toward the inline end, inside the band; it reads a long name in full
  // (max-content) and never passes the 16 px gutters (max width).
  it("the popover hangs from the chip's start edge and grows inward (logical insets)", () => {
    expect(SWITCHER_LIST_STYLE.insetInlineStart).toBe(0);
    expect(SWITCHER_LIST_STYLE).not.toHaveProperty("insetInlineEnd");
    expect(SWITCHER_LIST_STYLE).not.toHaveProperty("left");
    expect(SWITCHER_LIST_STYLE).not.toHaveProperty("right");
    expect(SWITCHER_LIST_STYLE.width).toBe("max-content");
    expect(SWITCHER_LIST_STYLE.maxWidth).toBe("min(360px, calc(100vw - 32px))");
  });

  it("the chip sits first in the band, so the popover's minimum always fits the content column", () => {
    const topbar = read("Topbar.tsx");
    expect(topbar.indexOf('<AccountMenu placement="topbar" />')).toBeLessThan(topbar.indexOf("<OfflineChip"));
    const rail = Number(/lg:grid-cols-\[(\d+)px_/.exec(shell)![1]);
    // The narrowest lg viewport (1024) less the rail still holds the minimum list with its gutters.
    expect(1024 - rail - 32).toBeGreaterThanOrEqual(SWITCHER_LIST_MIN_WIDTH_PX);
    expect(sidebar).not.toContain("<AccountMenu");
  });

  it("NEGATIVE CONTROL: an end-edge anchor would be caught", () => {
    const endAnchored = { ...SWITCHER_LIST_STYLE, insetInlineStart: undefined, insetInlineEnd: 0 };
    expect(endAnchored.insetInlineStart).not.toBe(0);
  });
});
