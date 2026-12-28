/**
 * Item 9 subset — OBJ-JOURNAL-02 · OBJ-BEH-06 · OBJ-BEH-08.
 *
 * DESIGN.md sets `--touch-min` at 44 px and PRODUCT.md promises "one-handed on
 * mobile". These four surfaces missed it on their PRIMARY-MOVE path: the
 * Journal density pills and prompt chips at 36, the Behaviors capture tiles at
 * 40, the Plans template chips at 29, the Routines step input at 38 and its
 * icon buttons at 12, and Refine-in-Coach at 28.
 *
 * There is no jsdom in this repo, so this is a SOURCE ratchet, not a rendered
 * measurement: every interactive element listed below must carry an explicit
 * 44 px floor (`min-h-11` / `min-h-[44px]` / `.touch-target` / a
 * `var(--touch-min)` style), and the sub-44 utility classes are pinned absent
 * from the four files. The rendered sweep stays the orchestrator's.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(here, "..");
const read = (rel: string) => readFileSync(path.join(SRC, rel), "utf8");

const FILES = {
  timeline: "components/tabs/TimelineTab.tsx",
  moments: "components/moments/MomentsBody.tsx",
  journal: "components/tabs/JournalTab.tsx",
  entrySheet: "components/journal/JournalEntrySheet.tsx",
  behaviors: "components/tabs/BehaviorsTab.tsx",
  plans: "components/tabs/PlansTab.tsx",
  captureBar: "components/overview/QuickCaptureBar.tsx",
  routineTemplates: "components/plans/RoutineTemplates.tsx",
  routines: "components/plans/RoutinesCard.tsx",
  planScripts: "components/plans/v10/PlanScripts.tsx",
} as const;

/** Anything that declares a 44 px floor, in any of the four accepted forms. */
const FLOOR = /min-h-11\b|min-h-\[4[4-9]px\]|min-h-\[5\d px\]|touch-target|var\(--touch-min\)|min-h-\[48px\]/;

/** Each control the item names, matched by a snippet unique in its file. */
const CONTROLS: { id: string; file: keyof typeof FILES; near: string }[] = [
  // F-CHILD-2 re-pin: the density pills are retired with the Feed · Story
  // toggle; #/timeline's tabs were the three Moments views. AB-Child-D re-pin:
  // the views are retired; #/timeline's own nav is the journal's filter chips.
  { id: "F-CHILD-2 Moments filter chips", file: "moments", near: "data-moments-filter={chip.id}" },
  { id: "F-CHILD-2 journal Moments door", file: "journal", near: 'data-testid="journal-moments-door"' },
  { id: "OBJ-JOURNAL-02 prompt chips", file: "journal", near: "onPromptTap(key)" },
  { id: "OBJ-JOURNAL-02 compose tiles", file: "journal", near: "startCapture(key)" },
  { id: "OBJ-JOURNAL-02 entry-sheet edit", file: "entrySheet", near: 'data-testid="journal-entry-edit"' },
  // W2-ASKJB critic r2: the hub's own Voice · Photo · Text tiles left; its
  // capture is Today's QuickCaptureBar (48 px tiles), mounted in BehaviorsTab.
  { id: "OBJ-BEH-06 capture tiles", file: "captureBar", near: "const TILE =" },
  // B-ASKJB-26: the template chips folded into the ready-made routine boards —
  // the one template row left is RoutineTemplates' board chips.
  { id: "OBJ-BEH-08 template chips", file: "routineTemplates", near: "data-routine-template={r.id}" },
  { id: "OBJ-BEH-08 suggestion chips", file: "plans", near: "setPlanChallengeTopic(s.topic)" },
  // v10: "Refine in Coach" moved with the scripts into PlanScripts (the seed stays in PlansTab).
  { id: "OBJ-BEH-08 refine in coach", file: "planScripts", near: "onClick={onRefine}" },
  { id: "OBJ-BEH-08 routine step input", file: "routines", near: "elev.closeloop.routines.addStep" },
  { id: "OBJ-BEH-08 new routine input", file: "routines", near: "elev.closeloop.routines.newName" },
];

/** The className/style of the element containing `near`. */
function shellAround(source: string, near: string): string {
  const at = source.indexOf(near);
  expect(at, `anchor not found: ${near}`).toBeGreaterThan(-1);
  // The enclosing tag: from the last "<" before the anchor to the ">" after it.
  const open = source.lastIndexOf("<", at);
  const close = source.indexOf(">", at);
  // A control's floor may sit on the same tag as the anchor or on the tag that
  // follows it (className usually comes after onClick), so take a window.
  return source.slice(open, Math.max(close, at) + 500);
}

describe("touch floor · the controls item 9 names", () => {
  for (const c of CONTROLS) {
    it(`${c.id} declares a 44 px floor`, () => {
      expect(shellAround(read(FILES[c.file]), c.near)).toMatch(FLOOR);
    });
  }
});

describe("touch floor · the sub-44 shapes stay out of these files", () => {
  const RETIRED: [keyof typeof FILES, string][] = [
    ["timeline", "min-h-[36px]"],
    ["moments", "min-h-[36px]"],
    ["journal", "min-h-[36px]"],
    ["behaviors", "min-h-10 items-center gap-2 rounded-xl"],
    ["behaviors", "flex h-10 w-10 items-center justify-center rounded-full text-white"],
    ["plans", 'className="px-3 py-1.5 rounded-lg text-[11px] font-bold transition"'],
    // The 12 px reset/delete glyphs that WERE the hit target (the checkbox
    // glyph stays 12 px — it sits inside a 44 px row and is decorative).
    ["routines", '<RotateCcw className="w-3 h-3" />'],
    ["routines", '<Trash2 className="w-3 h-3" />'],
    ["routines", "px-2 py-1 text-[11px]"],
  ];

  for (const [file, shape] of RETIRED) {
    it(`${FILES[file]} no longer contains \`${shape}\``, () => {
      expect(read(FILES[file])).not.toContain(shape);
    });
  }

  it("NEGATIVE CONTROL: the pre-fix markup fails the same floor check", () => {
    const prefix = '<button onClick={() => setPlanChallengeTopic(tpl)} className="px-3 py-1.5 rounded-lg text-[11px] font-bold transition">';
    expect(prefix).not.toMatch(FLOOR);
    // …and the post-fix markup passes it.
    expect(shellAround(read(FILES.routineTemplates), "data-routine-template={r.id}")).toMatch(FLOOR);
  });

  it("every icon-only Routines control opts in explicitly (.touch-target)", () => {
    // Line-scoped: an icon-only control in this card is a <button> whose only
    // label is an aria-label, and each is written on one line.
    const iconOnly = read(FILES.routines)
      .split(/\r?\n/)
      .filter((line) => line.includes("<button") && line.includes("aria-label="));
    expect(iconOnly.length).toBeGreaterThanOrEqual(4);
    for (const line of iconOnly) {
      expect(line.trim().slice(0, 120), "icon-only button without a floor").toContain("touch-target");
    }
  });
});

/* B-DESIGN-04 (P7-DESIGN, 8 Oct) — the journal's re-dressed controls keep
   their floors: a shelf tile stays ≥ 88 px (min-h 96) although it shrank to
   the mock's height, "Everything by date" is a 60 px row (min-h-16), the
   latest-words line, the flip, the back link, "Try it today" and the add row
   keep min-h-11, and the shelf-page Notice answers are the 44 px segments. */
describe("B-DESIGN-04 · the journal keeps its 44 px floors after the blend", () => {
  const grid = read("components/journal/ShelfGrid.tsx");
  const page = read("components/journal/ShelfPage.tsx");
  it("the tile is a painting; the door min-h-16; the latest line and the flip min-h-11", () => {
    // Painted home, 28 Dec 2026: a tile is a full-width painting over its words, far past the floor.
    expect(grid).toContain('className={family ? "jg-tile wide" : "jg-tile"}');
    expect(read("components/journal/shelfGrid.css")).toMatch(/\.jg-tile-art \{[^}]*inline-size: 100%;[^}]*aspect-ratio: 16 \/ 11;/);
    expect(grid).toMatch(/data-testid="shelf-all-by-date"[\s\S]{0,120}?className="[^"]*\bmin-h-16\b/);
    expect(grid).toMatch(/data-testid="journal-latest-words"[\s\S]{0,120}?className="[^"]*\bmin-h-11\b/);
    expect(grid).toMatch(/data-testid="journal-flip-pro"[\s\S]{0,120}?className="[^"]*\bmin-h-11\b/);
  });
  it("the shelf page: back, Try it today and the add row keep min-h-11; the Notice answers are segmented", () => {
    for (const id of ["shelf-back", "shelf-try-today", "shelf-add-moment"]) {
      expect(page, id).toMatch(new RegExp(`data-testid="${id}"[\\s\\S]{0,200}?className="[^"]*\\bmin-h-11\\b`));
    }
    expect(page).toMatch(/<NoticeCard[\s\S]{0,300}answers="segmented"/);
  });
});
