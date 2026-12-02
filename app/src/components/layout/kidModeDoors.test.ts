// B-SHELL-35 — consolidate, never add: the Kid Mode doors are a closed inventory.
// Decision (Guy delegated it, 28 Nov): Kid Mode leaves the chrome. No top-bar pill, no phone-strip
// square, no Menu door: the parent hands over from Together's hand-over (Together › Play) and the
// in-context world doors below. The chrome Kid Mode button (KidModeButton) is deleted; its one
// side effect (K1, ensure the hero's pose sheet) moved to the shell's HeroSheetEnsurer.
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

/** Chrome doors: none (B-SHELL-35). */
export const CHROME_KID_DOORS: string[] = [];
/** Content doors: Together › Play's hand-over (v10.1: PlayStudio, moved from
 *  TogetherView), the Challenge plan's book on Stories (StoriesPlanBook, moved
 *  from TogetherView's Stories filter) and the worlds a parent hands over from inside a tool. */
export const CONTENT_KID_DOORS = [
  "components/practice/AdventuresTab.tsx",
  "components/practice/FeelingsLabTab.tsx",
  "components/practice/SpeechCoachTab.tsx",
  "components/program/ProgramKidWorldDoor.tsx",
  "components/sections/AskSpecialist.tsx",
  "components/together/PlayStudio.tsx",
  "components/together/StoriesPlanBook.tsx",
];

describe("B-SHELL-35 — the Kid Mode doors are a closed inventory", () => {
  it("no chrome file mounts a Kid Mode door, and the chrome button is gone", () => {
    expect(using(/<KidModeButton\b/)).toEqual(CHROME_KID_DOORS);
    expect(files.map(rel)).not.toContain("components/layout/KidModeButton.tsx");
    const chrome = files.filter((f) => /components\/layout\/(Shell|Topbar|Sidebar|MobileNav|AccountMenu|ChildContextHeader)\.tsx$/.test(rel(f)));
    expect(chrome).toHaveLength(6);
    expect(using(/\buseKidModeEntry\(|\bopenKidMode\(/, chrome)).toEqual([]);
  });

  it("the entry seam has only the named content doors", () => {
    expect(using(/\buseKidModeEntry\(/).filter((f) => f !== "components/kidmode/useKidModeEntry.tsx")).toEqual(CONTENT_KID_DOORS);
  });

  it("NEGATIVE CONTROL: a door added to the Sidebar is caught", () => {
    const sidebar = files.find((f) => rel(f) === "components/layout/Sidebar.tsx")!;
    const withDoor = strip(readFileSync(sidebar, "utf8")).replace("</aside>", "<KidModeButton /></aside>");
    expect(/<KidModeButton\b/.test(withDoor)).toBe(true);
    expect(CHROME_KID_DOORS).not.toContain("components/layout/Sidebar.tsx");
  });
});
