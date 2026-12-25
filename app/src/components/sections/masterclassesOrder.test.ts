/**
 * H22 (Arbor 2.0 R2, AB-ForYou-D) — For you, this week reads in the board's order.
 *
 * This file pinned the v10.1 hub (the pick, then courses by area, then the rail
 * behind one disclosure). H22 replaced that composition: For you is a place
 * with two tabs and no generic library, so the order is now Arbor's read, the
 * brief, the drafted script beside your path, then the private aside (check-in,
 * next for you, the coach). 25 Dec 2026 ("One coral sun"): the lead piece opens the
 * page with the private aside beside it (Arbor's read, check-in, next, coach), then the
 * area shelf, then what was made for the parent (script, path). One tree for both compositions (useComposition).
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const SRC = path.resolve(__dirname, "..", "..");
const source = fs.readFileSync(path.join(SRC, "components", "sections", "Masterclasses.tsx"), "utf8");

function hubTree(src: string): string {
  const start = src.indexOf("export default function Masterclasses()");
  const end = src.indexOf("export function MasterclassReader(");
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  const body = src.slice(start, end);
  return body.slice(body.lastIndexOf("  return ("));
}

describe("H22 · For you, this week: the board's order", () => {
  it("brief → read → check-in → next → coach → areas → script → path", () => {
    const tree = hubTree(source);
    const marks = ["{pickScene}", "<WeekRead ", "<CheckIn ", "<NextForYou ", "<CoachEntry ", "<ForYouShelf ", "<ScriptCard ", "<YourPath "].map((m) => tree.indexOf(m));
    expect(marks.every((m) => m > -1), JSON.stringify(marks)).toBe(true);
    expect([...marks].sort((a, b) => a - b)).toEqual(marks);
  });

  it("NEGATIVE CONTROL: the v10.1 catalogue-first order is gone", () => {
    const tree = hubTree(source);
    expect(tree).not.toContain("{coursesBlock}");
    expect(tree).not.toContain('data-testid="academy-rail"');
  });

  it("one tree for both compositions: the seam is useComposition, never a CSS-hidden second copy", () => {
    expect(source).toContain("const composition = useComposition();");
    expect(source.match(/<WeekRead /g)).toHaveLength(1);
    expect(source.match(/<ScriptCard /g)).toHaveLength(1);
    expect(source).not.toMatch(/className="[^"]*\b(hidden|lg:hidden|md:hidden)\b/);
  });

  it("the playbook is the second tab on the same route, not a second page", () => {
    expect(source).toContain('const view = forYouViewOf(query);');
    expect(source).toContain("<ForYouViews view={view} c={fy} count={savedAnswers.length} />");
  });
});
