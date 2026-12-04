/**
 * R10 — the sub-44 residues round 2 found on the rendered app.
 *
 * Four controls survived the item-9 sweep because none of them lives in the
 * files touchFloor.journalPlans / touchFloor.learnCare pin:
 *   · Today   — the play card's "Based on ASHA" citation link, 34×16 (a bare
 *               inline <a> inside a <p>, so it had no box of its own);
 *   · Behaviors — the filter Reset button, 16 px tall (an icon + label with no
 *               padding), and the week-group header button at 36;
 *   · Coach   — the "What the coach sees" disclosure, pinned at min-h-[36px];
 *   · Language — the vocab "ideas" chevron, min-h-[44px] but only 16 px WIDE.
 *
 * The last one is the lesson this file exists to hold: a 44 px floor is BOTH
 * axes. A height-only floor passes a height-only ratchet and still ships a
 * 16 px target.
 *
 * There is no jsdom in this repo, so this is a SOURCE ratchet like its two
 * siblings, not a rendered measurement. The rendered sweep stays the
 * orchestrator's.
 */
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { todayLiveSource } from "../testTodaySource";

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(here, "..");
const read = (rel: string) => readFileSync(path.join(SRC, rel), "utf8");

const FILES = {
  play: "components/overview/DailyPlayCard.tsx",
  behaviors: "components/tabs/BehaviorsTab.tsx",
  journal: "components/tabs/JournalTab.tsx",
  coach: "components/tabs/CoachTab.tsx",
  // F-TALK-1: "What the coach sees" and its weekly switch moved to #/memory.
  contract: "components/coach/CoachDataContract.tsx",
  language: "components/tabs/LanguageLabVocabView.tsx",
  // B-SHELL-21 → F-TALK-2: the shell-mounted post-capture strip (CTA was 36 px,
  // dismiss 32) renders nothing now; its offer is the capture sheet's saved-state Talk.
  capture: "components/overview/QuickLogModal.tsx",
} as const;
const STRIP_FILE = "components/overview/PostCaptureCoachStrip.tsx";

/** A 44 px HEIGHT floor, in any of the accepted forms (sibling ratchets' regex). */
const FLOOR = /min-h-11\b|min-h-\[4[4-9]px\]|min-h-\[5\d px\]|touch-target|var\(--touch-min\)|min-h-\[48px\]/;
/** A 44 px WIDTH floor — `.touch-target` sets min-width too, `min-h-*` does not. */
const WIDTH_FLOOR = /min-w-11\b|min-w-\[4[4-9]px\]|touch-target|var\(--touch-min\)/;

const CONTROLS: { id: string; file: keyof typeof FILES; near: string; width?: true }[] = [
  { id: "Today play-card citation link", file: "play", near: "{activity.source.org}", width: true },
  { id: "Journal record filter reset", file: "journal", near: "onClick={clearJournalFilters}" },
  { id: "Journal month navigation", file: "journal", near: 'data-testid="journal-month"' },
  // F-TALK-1 re-pin: the contract toggle left the Talk panel with its strip.
  // The panel's icon-sized control is now the tone chip in the composer foot;
  // the consent switch it guarded lives on #/memory (a full-width row).
  { id: "Coach tone chip (composer foot)", file: "coach", near: 'data-testid="coach-tone"', width: true },
  { id: "What the coach sees · weekly switch", file: "contract", near: 'data-testid="coach-weekly-context-toggle"' },
  { id: "Language vocab ideas chevron", file: "language", near: "setShowActivities((v) => !v)", width: true },
  // F-TALK-2 re-pin: the strip's CTA and dismiss went with the strip; the
  // offer's one control is now the saved-state "Talk it through" (full width).
  { id: "Capture saved-state Talk it through", file: "capture", near: 'data-testid="quicklog-reply-ask"' },
];

/** The className/style of the element containing `near` (sibling ratchets' helper). */
function shellAround(source: string, near: string): string {
  const at = source.indexOf(near);
  expect(at, `anchor not found: ${near}`).toBeGreaterThan(-1);
  const open = source.lastIndexOf("<", at);
  const close = source.indexOf(">", at);
  return source.slice(open, Math.max(close, at) + 500);
}

describe("touch floor · the R10 residues", () => {
  for (const c of CONTROLS) {
    it(`${c.id} declares a 44 px height floor`, () => {
      expect(shellAround(read(FILES[c.file]), c.near)).toMatch(FLOOR);
    });
    if (c.width) {
      it(`${c.id} declares a 44 px WIDTH floor too (it is icon-width at 390)`, () => {
        expect(shellAround(read(FILES[c.file]), c.near)).toMatch(WIDTH_FLOOR);
      });
    }
  }
});

describe("touch floor · the sub-44 shapes stay out of these files", () => {
  const RETIRED: [keyof typeof FILES, string][] = [
    // The citation was a bare inline <a> whose only styling was the underline.
    ["play", '            <a\n              href={activity.source.url}\n              target="_blank"\n              rel="noopener noreferrer"\n              style={{ color: "var(--arbor-muted)"'],
    ["journal", 'onClick={resetFilters} className="flex items-center gap-1"'],
    ["journal", 'className="w-full flex items-center justify-between text-[11px] font-bold rounded-lg px-3 py-2"'],
    ["coach", "min-h-[36px]"],
    ["language", 'className="inline-flex items-center gap-1 text-xs min-h-[44px]"'],
  ];

  // F-TALK-2 re-pin: the strip is a null stub (Shell, owned by the shell
  // lane, still mounts it), so its two sub-44 shapes cannot return.
  it(`${STRIP_FILE} renders nothing, so its sub-44 shapes cannot return`, () => {
    expect(existsSync(path.join(SRC, STRIP_FILE))).toBe(true);
    const stub = read(STRIP_FILE);
    expect(stub).toMatch(/export default function PostCaptureCoachStrip\(\) \{\s*return null;\s*\}/);
    expect(stub).not.toMatch(/<[a-zA-Z]|min-h-|className|data-testid/);
  });

  for (const [file, shape] of RETIRED) {
    it(`${FILES[file]} no longer contains \`${shape.replace(/\n/g, "\n").slice(0, 60)}\``, () => {
      expect(read(FILES[file])).not.toContain(shape);
    });
  }

  it("NEGATIVE CONTROL: each pre-fix shape fails the floor it now has to pass", () => {
    // Height: the Coach disclosure and the Behaviors week header were both 36.
    const preFixCoach = 'className="flex-shrink-0 inline-flex items-center gap-1 text-[11px] font-bold min-h-[36px] px-2 rounded-lg"';
    expect(preFixCoach).not.toMatch(FLOOR);
    const preFixWeek = 'className="w-full flex items-center justify-between text-[11px] font-bold rounded-lg px-3 py-2"';
    expect(preFixWeek).not.toMatch(FLOOR);
    // Width: the Language chevron PASSED a height-only ratchet at 16 px wide.
    const preFixChevron = 'className="inline-flex items-center gap-1 text-xs min-h-[44px]"';
    expect(preFixChevron).toMatch(FLOOR);
    expect(preFixChevron).not.toMatch(WIDTH_FLOOR);
    // …and each post-fix shell passes both.
    expect(shellAround(read(FILES.coach), 'data-testid="coach-tone"')).toMatch(FLOOR);
    expect(shellAround(read(FILES.coach), 'data-testid="coach-tone"')).toMatch(WIDTH_FLOOR);
    expect(shellAround(read(FILES.contract), 'data-testid="coach-weekly-context-toggle"')).toMatch(FLOOR);
    expect(shellAround(read(FILES.journal), 'data-testid="journal-month"')).toMatch(FLOOR);
    expect(read(FILES.behaviors)).not.toContain("setCollapsedWeeks");
    expect(shellAround(read(FILES.language), "setShowActivities((v) => !v)")).toMatch(WIDTH_FLOOR);
  });

  it("the glyphs themselves did not grow — only the hit boxes", () => {
    expect(read(FILES.journal)).toContain('data-testid="journal-month"');
    expect(read(FILES.behaviors)).not.toContain("resetFilters");
    // F-TALK-1 re-pin: the coach glyph is the tone chip's (the shield toggle left).
    expect(read(FILES.coach)).toContain('<Icon name="record_voice_over" size={14} />');
    expect(read(FILES.coach)).not.toContain('data-testid="coach-contract-toggle"');
    expect(read(FILES.language)).toContain('<Icon name="expand_more" size={16} />');
  });

  it("the icon-only Language chevron gained an accessible name with its box", () => {
    expect(shellAround(read(FILES.language), "setShowActivities((v) => !v)")).toContain("aria-label=");
  });
});

/* ══════════════════════════════════════════════════════════════════════════
   R19 → B-SHELL-25 — the 44 px width floor stops being decoration.

   R19 found WHY `min-w-11` on the Language chevron still rendered 16 px wide:

     app/src/index.css   `.arbor-app button, .arbor-app a { min-width: 0 }`
                         — written after `@import "tailwindcss"`, UNLAYERED;
     tailwind            `.min-w-11 { min-width: calc(var(--spacing) * 11) }`
                         — emitted inside `@layer utilities`.

   Unlayered declarations beat every layered one, so `min-w-*` was inert on
   every <button> and <a>. R19 pinned the defect and allowed only
   `.touch-target`. B-SHELL-25 FIXES the cascade instead: the reset now sits in
   `@layer base`, below `@layer utilities` in the cascade, so `min-w-11` holds.
   `.touch-target` (unlayered, more specific) remains the recipe for icon-only
   controls. The "touch-target only" special case is deleted.

   There is no CSS engine in this node harness, so the cascade is modelled from
   the parsed source (layer order base < utilities < unlayered — the CSS
   Cascade Layers rule). The 320/390 rendered width sweep is the orchestrator's.
   ══════════════════════════════════════════════════════════════════════════ */

/** Which layer a selector's declaration lives in: the name of the enclosing
 *  `@layer x { … }` block, or "unlayered". */
function layerOf(css: string, needle: string): string {
  const at = css.indexOf(needle);
  expect(at, `selector not found: ${needle}`).toBeGreaterThan(-1);
  let depth = 0;
  let layer = "unlayered";
  const re = /@layer\s+([a-z-]+)\s*\{|\{|\}/g;
  const stack: string[] = [];
  for (let m = re.exec(css); m && m.index < at; m = re.exec(css)) {
    if (m[1]) { stack.push(m[1]); depth += 1; }
    else if (m[0] === "{") stack.push("");
    else stack.pop();
  }
  for (let i = stack.length - 1; i >= 0; i--) if (stack[i]) { layer = stack[i]; break; }
  void depth;
  return layer;
}

/** CSS Cascade Layers: later-declared layers win; unlayered beats all layers. */
const LAYER_RANK: Record<string, number> = { theme: 0, base: 1, components: 2, utilities: 3, unlayered: 9 };

describe("B-SHELL-25 · the min-width reset is layered, so min-w-* utilities win", () => {
  const CSS = readFileSync(path.join(SRC, "index.css"), "utf8").replace(/\r\n/g, "\n");
  const RESET = ".arbor-app a { min-width: 0; }";

  it("the reset sits inside @layer base (CSS-order test)", () => {
    expect(CSS).toContain(RESET);
    expect(layerOf(CSS, RESET)).toBe("base");
    // …and nowhere unlayered.
    expect(CSS.split(RESET).length - 1).toBe(1);
  });

  it("a button.min-w-11 now computes min-width 44 px: utilities outrank base", () => {
    // tailwind emits `.min-w-11` in @layer utilities; the reset is in @layer base.
    expect(LAYER_RANK.utilities).toBeGreaterThan(LAYER_RANK[layerOf(CSS, RESET)]);
    // 11 × the 4 px spacing unit = 44 px.
    expect(11 * 4).toBe(44);
  });

  it("NEGATIVE CONTROL: the pre-fix unlayered reset beats the utility", () => {
    const preFix = '@import "tailwindcss";\n.arbor-app button,\n.arbor-app a { min-width: 0; }\n';
    expect(layerOf(preFix, RESET)).toBe("unlayered");
    expect(LAYER_RANK.unlayered).toBeGreaterThan(LAYER_RANK.utilities);
  });

  it("`.touch-target` is kept: unlayered, sets min-width to the touch floor", () => {
    expect(CSS).toContain(".arbor-app .touch-target {");
    expect(layerOf(CSS, ".arbor-app .touch-target {")).toBe("unlayered");
    const at = CSS.indexOf(".arbor-app .touch-target {");
    expect(CSS.slice(at, at + 220)).toContain("min-width:  var(--touch-min)");
  });

  it("the icon-only controls R19 fixed keep their touch-target width floor", () => {
    expect(read(FILES.language)).toContain('className="touch-target gap-1 text-xs"');
    expect(shellAround(read(FILES.play), "{activity.source.org}")).toMatch(/touch-target|minWidth|min-width/);
  });

  it("the glyph did not grow with the box", () => {
    expect(read(FILES.language)).toContain('<Icon name="expand_more" size={16} />');
    expect(read(FILES.language)).toContain('<Icon name="expand_less" size={16} />');
  });
});

/* F-TALK-2 re-pin of B-SHELL-21 ("the post-capture strip still clears
   MobileNav"): nothing floats above the bar any more. The offer sits inside the
   capture sheet, so there is no fixed offset to keep clear of MobileNav. */
describe("B-SHELL-21 → F-TALK-2 · no post-capture strip floats over MobileNav", () => {
  it("Shell's strip mount renders nothing; the offer is inside the capture sheet", () => {
    expect(read(STRIP_FILE)).not.toMatch(/fixed|bottom-20|useArbor/);
    expect(read(FILES.capture)).toContain('data-testid="quicklog-reply-ask"');
  });
});

/* v3 integration of the two B-SHELL-21 re-pins: F-SHELL-2 moved the strip into
   the workspace's page cell; F-TALK-2 then retired the strip (a null stub). The
   strip's own class and grid-area pins have no element left to read; the
   F-SHELL-2 pins on the mount, the workspace and the bar still hold. */
describe("B-SHELL-21 · F-SHELL-2 · the strip's mount stays in the workspace, above the bar", () => {
  it("the mount lives in the workspace's page cell, which ends above the bar", () => {
    expect(read(STRIP_FILE)).not.toMatch(/className="fixed /);
    const shell = read("components/layout/Shell.tsx");
    const at = shell.indexOf("<PostCaptureCoachStrip />");
    expect(at).toBeGreaterThan(shell.indexOf("<CompanionWorkspace"));
    expect(at).toBeLessThan(shell.indexOf("</CompanionWorkspace>"));
    const css = read("components/companion/companionWorkspace.css");
    expect(css).toContain("padding-block-end: var(--companion-navigation-height, calc(65px + env(safe-area-inset-bottom)))");
    // …and under the bar's own layer (MobileNav z-40), never over it. (SHELL-11: the bar is phone-only, below 768.)
    expect(read("components/layout/MobileNav.tsx")).toMatch(/md:hidden fixed bottom-0 inset-x-0 z-40\b/);
  });
});

/* B-DESIGN-04 (P7-DESIGN, 8 Oct) — Today's re-dressed controls keep their
   floors: the practice answers (48), Undo (44), the Tonight pointer and the
   door summary (44), and every Notice answer on the route is the segmented
   control, whose three cells are 44 px (components/ui/SegmentedAnswers). */
describe("B-DESIGN-04 · Today keeps its 44 px floors after the blend", () => {
  const card = read("components/loop/PracticeCard.tsx");
  const ov = todayLiveSource();
  const seg = read("components/ui/SegmentedAnswers.tsx");
  it("the practice answers are min-h-12; Undo is min-h-[44px]", () => {
    expect(card.match(/data-answer="(?:did|not_today)"[\s\S]{0,120}?className="[^"]*\bmin-h-12\b/g)).toHaveLength(2);
    // B-STATUS-01: Undo is drawn by the one Receipt line; its trailing
    // controls (Open · Undo) share ONE 44 x 44 class.
    expect(card).toContain('undo={onUndo ? { label: t("elev.loop.notice.undo"), testId: "practice-undo", onUndo: undoThen(onUndo, () => undefined) } : null}');
    const receipt = read("components/ui/Receipt.tsx");
    expect(receipt).toMatch(/const TRAILING = "inline-flex min-h-\[44px\] min-w-\[44px\]/);
    expect(receipt).toMatch(/data-testid=\{undo\.testId\}[\s\S]{0,200}?\$\{TRAILING\}/);
    expect(receipt).toMatch(/data-testid=\{link\.testId \?\? "receipt-open"\}[\s\S]{0,200}?\$\{TRAILING\}/);
  });
  it("the Tonight pointer and Notice today's fold toggle keep a 44 px floor", () => {
    // Parity 9 Oct: Now draws them with nowView.css (the pointer is a
    // .now-weekly-door line at 72 px). v4 re-pin: the "More for today"
    // summary is gone; Notice today's fold toggle is the collapsible control
    // now, a 44 x 44 button, and the week card's what-changed lines are 44 px.
    const css = read("components/companion/nowView.css");
    // v10.1 (N-Now): the pointer is a Coming up row (NowRow), 64 px tall, a real button.
    expect(read("components/companion/NowLoopBlocks.tsx")).toContain('<NowRow icon="dark_mode" testId="today-tonight-pointer" className="now-tonight-pointer"');
    expect(read("components/companion/now10/NowComingUp.tsx")).toContain('<button type="button" className={["nw-row", className]');
    expect(read("components/companion/now10/nowV10.css")).toMatch(/\.ds \.nw-row\{[^}]*min-height:64px/);
    // v4 design re-pin: the whole head line is the fold control, 44 px tall.
    expect(css).toMatch(/\.now-notice-head \{[^}]*min-block-size: 44px/);
    expect(css).toMatch(/\.now-week-changed-line \{[^}]*min-block-size: 44px/);
    expect(css).not.toContain(".now-more");
  });
  it("H04 Now by the hour: every item action, the children's portrait doors and tomorrow's rows are 44 px", () => {
    const css = read("components/companion/hour/nowByHour.css");
    expect(css).toMatch(/\.ds \.nh-item-action \{[^}]*min-block-size: 44px/);
    expect(css).toMatch(/\.ds \.nh-child-open \{[^}]*min-block-size: 44px; min-inline-size: 44px/);
    expect(css).toMatch(/\.ds \.nh-rows li \{[^}]*min-block-size: 44px/);
    // The Focus card's primary is the routine board's step (the touch floor) or the plan book's button.
    expect(read("components/plans/RoutineRunBoard.tsx")).toContain('minBlockSize: "var(--touch-min)"');
    // Logical properties only, so the list mirrors in Hebrew.
    expect(css).not.toMatch(/(?:margin|padding|border)-(?:left|right)\b|(?<![-\w])(?:left|right):/);
  });
  it("every Notice answer on Today is the segmented control; its cells are 44 px", () => {
    // v4 design re-pin: the slot card keeps the segmented control; Notice
    // today's compact rows answer inline at 44 x 44 (NowNoticeRow.lifecycle).
    expect(ov.match(/<NoticeCard\b[^>]*answers="segmented"/g)).toHaveLength(1);
    expect(read("components/companion/nowView.css")).toMatch(/\.now-notice-answer \{[^}]*min-inline-size: 44px; min-block-size: 44px/);
    expect(seg).toMatch(/const cellBase = "[^"]*\bmin-h-\[44px\][^"]*\bmin-w-\[44px\]/);
  });
});
