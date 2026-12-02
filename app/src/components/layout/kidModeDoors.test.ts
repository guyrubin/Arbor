// B-SHELL-35 — consolidate, never add: the Kid Mode doors are a closed inventory.
// H13 (Arbor 2.0, re-pinned deliberately; reverses B-SHELL-35's "no chrome door"): the chrome
// carries ONE door again — the Kids Studio button, top right of every adult screen (the desktop
// band and the phone header row, both mounted from Topbar.tsx / Shell.tsx). It never calls the
// entry seam itself: it opens the one Kids Studio sheet (components/kidmode/KidsStudioSheet.tsx),
// which holds the existing hand-over. Together › Play's "Start playing" is the second door to that
// same sheet. The old KidModeButton stays deleted; its side effect (K1) stays in HeroSheetEnsurer.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const files: string[] = [];
const walk = (dir: string) => {
  for (const name of readdirSync(dir)) {
    const file = path.join(dir, name);
    if (statSync(file).isDirectory()) walk(file);
    else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) files.push(file);
  }
};
walk(src);
const strip = (s: string) => s.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const rel = (f: string) => path.relative(src, f).split(path.sep).join("/");
const using = (pattern: RegExp, list = files) => list.filter((f) => pattern.test(strip(readFileSync(f, "utf8")))).map(rel).sort();

/** Chrome doors (H13): the Kids Studio button, mounted only by the band and the phone strip. */
export const CHROME_KID_DOORS: string[] = ["components/layout/Shell.tsx", "components/layout/Topbar.tsx"];
/** Content doors: Together › Play's hand-over (v10.1: PlayStudio, moved from
 *  TogetherView), the Challenge plan's book on Stories (StoriesPlanBook, moved
 *  from TogetherView's Stories filter) and the worlds a parent hands over from inside a tool. */
export const CONTENT_KID_DOORS = [
  "components/kidmode/KidsStudioSheet.tsx",
  "components/practice/AdventuresTab.tsx",
  "components/practice/FeelingsLabTab.tsx",
  "components/practice/SpeechCoachTab.tsx",
  "components/program/ProgramKidWorldDoor.tsx",
  "components/sections/AskSpecialist.tsx",
  "components/together/PlayStudio.tsx",
  "components/together/StoriesPlanBook.tsx",
];

describe("B-SHELL-35 / H13 — the Kid Mode doors are a closed inventory", () => {
  it("only the band and the strip mount the Kids Studio button; the old chrome button is gone; no chrome file calls the seam", () => {
    expect(using(/<KidsStudioButton\b/)).toEqual(CHROME_KID_DOORS);
    expect(using(/<KidModeButton\b/)).toEqual([]);
    expect(files.map(rel)).not.toContain("components/layout/KidModeButton.tsx");
    const chrome = files.filter((f) => /components\/layout\/(Shell|Topbar|Sidebar|MobileNav|AccountMenu|ChildContextHeader)\.tsx$/.test(rel(f)));
    expect(chrome).toHaveLength(6);
    expect(using(/\buseKidModeEntry\(|\bopenKidMode\(/, chrome)).toEqual([]);
    // The button itself asks the bus for the sheet; it never hands the device over.
    const button = files.filter((f) => rel(f) === "components/layout/KidsStudioButton.tsx");
    expect(button).toHaveLength(1);
    expect(using(/\buseKidModeEntry\(|\bopenKidMode\(/, button)).toEqual([]);
    expect(using(/\brequestKidsStudio\(/, button)).toEqual(["components/layout/KidsStudioButton.tsx"]);
  });

  it("the entry seam has only the named content doors", () => {
    expect(using(/\buseKidModeEntry\(/).filter((f) => f !== "components/kidmode/useKidModeEntry.tsx")).toEqual(CONTENT_KID_DOORS);
  });

  it("NEGATIVE CONTROL: a door added to the Sidebar is caught", () => {
    const sidebar = files.find((f) => rel(f) === "components/layout/Sidebar.tsx")!;
    const withDoor = strip(readFileSync(sidebar, "utf8")).replace("</aside>", "<KidsStudioButton variant=\"label\" source=\"topbar\" /></aside>");
    expect(/<KidsStudioButton\b/.test(withDoor)).toBe(true);
    expect(CHROME_KID_DOORS).not.toContain("components/layout/Sidebar.tsx");
    const doors = new Set([...using(/<KidsStudioButton\b/), "components/layout/Sidebar.tsx"]);
    expect([...doors].sort()).not.toEqual(CHROME_KID_DOORS);
  });

  it("Together's Start playing opens the same sheet (the second door), never the seam directly", () => {
    const studio = strip(readFileSync(files.find((f) => rel(f) === "components/together/PlayStudio.tsx")!, "utf8"));
    const start = studio.slice(studio.indexOf('data-testid="together-start-playing"'), studio.indexOf('data-testid="together-start-playing"') + 300);
    expect(start).toMatch(/requestKidsStudio\(\{ source: "together" \}\)/);
    expect(start).not.toMatch(/requestKidMode\(/);
  });
});
