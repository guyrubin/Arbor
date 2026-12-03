/**
 * IA-16 / IA-24 — the bottom bar is the one control surface that is always on
 * screen, and it was the least legible thing in the app.
 *
 * Measured at 390 (ledger-SHELL Screen A): the five labels rendered at 9–10 px
 * with `opacity: 0.72` on the four inactive slots — smaller than any other text
 * Arbor prints, dimmed on top of that, with no `aria-current` telling a screen
 * reader which tab is the current page and no sign of the unread coach count
 * the sidebar has always shown. IA-24: the More sheet is the only chrome a
 * parent can reach from any scroll position, and the Kid Mode door was not in
 * it — that door lived in the in-content strip, which is `position: static`.
 *
 * Source guards with pre-fix negative controls; the rendered sweep (contrast,
 * hit area at 390 EN and HE) stays the orchestrator's.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (file: string) => readFileSync(path.join(here, file), "utf8").replace(/\r\n/g, "\n");
/** Prose about a banned pattern must not trip (or satisfy) a scan. */
const stripComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

const nav = stripComments(read("MobileNav.tsx"));
/** The <nav> element only — the sheet below it has its own type scale. */
const bar = nav.slice(nav.indexOf("<nav"), nav.indexOf("</nav>"));

/** The pre-fix tab button, verbatim from 7208d0db — the negative control. */
const PRE_FIX_TAB = `
            <button
              key={sec.id}
              onClick={() => go(sec.id)}
              className={\`flex-1 flex flex-col items-center gap-0.5 py-2.5 font-bold transition \${emphasized ? "text-[10px]" : "text-[9px]"}\`}
              style={{
                color: on ? "var(--arbor-clay-deep)" : "var(--arbor-muted)",
                opacity: emphasized || on ? 1 : 0.72,
              }}
            >
`;

describe("IA-16 — nav labels are legible at 390", () => {
  it("the guard actually found the bar (stays honest)", () => {
    expect(bar.length).toBeGreaterThan(400);
    expect(bar).toContain("{label}");
  });

  it("every declared label size in the bar is 12 px (B-INF-09: nothing in the chrome under 12 px)", () => {
    // The tab/More BUTTON classNames only — the count badge riding the glyph
    // is a chip, not a label, and is measured by its own rule below.
    const labelClasses = [...bar.matchAll(/className=[{"`][^\n]*phone-tab [^\n]*/g)].map((m) => m[0]);
    // H07 re-pin, 3 -> 1: the five tabs are one mapped button (the five places); Talk and
    // Menu left the bar.
    expect(labelClasses.length, "tab label classNames not found — update this guard").toBe(1);
    const sizes = labelClasses.flatMap((c) => [...c.matchAll(/text-\[(\d+)px\]/g)].map((m) => Number(m[1])));
    expect(sizes.length).toBeGreaterThanOrEqual(1);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(12);
  });

  it("negative control: the pre-fix sizes fail the same assertion", () => {
    const sizes = [...PRE_FIX_TAB.matchAll(/text-\[(\d+)px\]/g)].map((m) => Number(m[1]));
    expect(sizes).toEqual([10, 9]);
    expect(Math.min(...sizes)).toBeLessThan(11);
  });

  it("no opacity dimming anywhere in the bar — emphasis is size and weight", () => {
    const DIMMED = /opacity:[^,}]*0\.\d|\bopacity-\d/;
    expect(DIMMED.test(bar)).toBe(false);
    // negative control: the scan does fire on the shipped expression.
    expect(DIMMED.test(PRE_FIX_TAB)).toBe(true);
  });
});

describe("IA-16 — the current tab announces itself", () => {
  it("the place tabs carry aria-current=page when active (H07: one mapped tab, no Menu)", () => {
    const current = [...bar.matchAll(/aria-current=\{[^}]*\?\s*"page"\s*:\s*undefined\}/g)];
    expect(current.length).toBe(1);
    expect(bar).toContain('aria-current={on ? "page" : undefined}');
  });

  it("negative control: the pre-fix button had no aria-current at all", () => {
    expect(PRE_FIX_TAB).not.toContain("aria-current");
  });
});

// H07 re-pin: the bar is the five places; it carries no badge plumbing at all (B-SHELL-26: no
// count in parent mode). The count, if it ever returns, is the sidebar's badgeText helper alone.
describe("B-SHELL-26 / H07 — the tabs carry no count", () => {
  it("MobileNav renders no badge and reads no count", () => {
    expect(nav).not.toMatch(/badgeText|pendingReviewCount|milestonesNoticed|showBadge/);
    expect(read("Sidebar.tsx")).toContain("export function badgeText(");
  });
  it("NEGATIVE CONTROL: the shipped badge expression is what the scan looks for", () => {
    expect('const showBadge = typeof sec.badge === "object"').toMatch(/showBadge/);
  });
});

// H07 / H13 re-pin: the Menu sheet is gone. Kid Mode's chrome door is the Kids Studio button
// (Shell's strip, the band), never the bar; Settings is the scope chip's menu.
describe("H07 / H13 — no Menu sheet; Kids Studio and Settings live in the header row", () => {
  it("the bar has no sheet and no Kid Mode door; the strip holds the Kids Studio button, never the seam", () => {
    expect(nav).not.toMatch(/<Sheet|KidModeButton|KidsStudioButton/);
    const shell = stripComments(read("Shell.tsx"));
    expect(shell).not.toContain("KidModeButton");
    expect(shell).toContain('<KidsStudioButton variant="round" source="strip" />');
    expect(shell).not.toMatch(/useKidModeEntry\(|openKidMode\(/);
  });

  it("Settings is the scope chip's: the strip's identity opens the menu that holds it", () => {
    const shell = stripComments(read("Shell.tsx"));
    expect(shell).toContain('identity={<AccountMenu placement="strip" />}');
    expect(read("AccountMenu.tsx")).toContain('else if (row === "settings") requestOpenSettings();');
  });

  it("Shell no longer mounts a Settings button in the in-content strip", () => {
    const shell = stripComments(read("Shell.tsx"));
    const strip = shell.slice(shell.indexOf("actions={"), shell.indexOf("actions={") + 2200);
    expect(strip).not.toContain('aria-label={t("aria.settings")}');
    expect(strip).not.toContain("setSettingsOpen(true)");
  });
});

describe("the settings seam is a one-way event, not a second owner of the state", () => {
  const bus = read("settingsBus.ts");

  it("requestOpenSettings dispatches; nothing in the bus holds open state", () => {
    expect(bus).toContain("window.dispatchEvent(new CustomEvent(SETTINGS_OPEN_EVENT))");
    expect(bus).not.toContain("useState");
    expect(bus).toContain('typeof window === "undefined"');
  });

  it("Shell re-checks the Kid Mode gate on the listener, exactly as it does for search", () => {
    const shell = stripComments(read("Shell.tsx"));
    expect(shell).toMatch(/const onSettingsRequest = \(\) => \{\s*\n\s*if \(isKidModeActive\(\)\) return;\s*\n\s*setSettingsOpen\(true\);/);
    expect(shell).toContain("window.addEventListener(SETTINGS_OPEN_EVENT, onSettingsRequest)");
    expect(shell).toContain("window.removeEventListener(SETTINGS_OPEN_EVENT, onSettingsRequest)");
  });
});

describe("B-SHELL-03 — the Ask badge says what it counts", () => {
  const sidebar = stripComments(read("Sidebar.tsx"));

  it("the sidebar adds no misleading notification count", () => {
    const badgeHelper = sidebar.slice(sidebar.indexOf("export function badgeText("), sidebar.indexOf("export default function Sidebar"));
    expect(badgeHelper).toContain('return "";');
    expect(sidebar).not.toContain("{pendingReviewCount}");
    expect(sidebar).toContain('aria-current={active ? "page" : undefined}');
  });

  it("EN + HE keys exist and both carry {count}; the EN name says 'to review'", async () => {
    const { en, he } = await import("../../lib/i18nElevation/sidebar");
    expect(en["elev.sidebar.badge.review"]).toContain("{count} to review");
    expect(en["elev.sidebar.badge.review"]).toContain("{label}");
    expect(he["elev.sidebar.badge.review"]).toContain("{count}");
    expect(he["elev.sidebar.badge.review"]).toContain("{label}");
  });

  it("the context field is pendingReviewCount (alias kept); no comment claims 'unread messages'", () => {
    const ctx = read(path.join("..", "..", "context", "ArborContext.tsx"));
    expect(ctx).toContain("const pendingReviewCount = pendingMemoryItems.length;");
    expect(ctx).toContain("const unreadCoachCount = pendingReviewCount;");
    expect(read("MobileNav.tsx")).not.toMatch(/unread messages/);
  });
});
