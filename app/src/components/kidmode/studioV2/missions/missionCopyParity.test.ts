/** Valley Missions copy parity: every English line of the three missions (and the door-only room
 *  lines) has a non-empty Hebrew line under the same key, the Hebrew is Hebrew, and the kid Hebrew
 *  stays gender-free toward the child (the repo's convention: plural "we", plural imperatives and
 *  infinitives; never a second-person singular form, which a parent reading aloud must gender). */
import { describe, expect, it } from "vitest";
import { festivalCopy } from "./festival/festivalCopy";
import { lanternCopy } from "./lantern/lanternCopy";
import { MYSTERY_COPY } from "./mystery/mysteryMission";
import { studio3Copy } from "../studio3/studio3Copy";

type Tree = { [k: string]: unknown };
/** Every leaf as [path, text]; a line-builder function is called with a sample title. */
function leaves(node: unknown, at = ""): [string, string][] {
  if (typeof node === "string") return [[at, node]];
  if (typeof node === "function") return [[at, (node as (t: string) => string)("X")]];
  if (node && typeof node === "object") return Object.entries(node as Tree).flatMap(([k, v]) => leaves(v, at ? `${at}.${k}` : k));
  return [];
}

const MISSIONS = {
  lantern: { en: lanternCopy("en"), he: lanternCopy("he") },
  festival: { en: festivalCopy("en"), he: festivalCopy("he") },
  mystery: { en: MYSTERY_COPY.en, he: MYSTERY_COPY.he },
  doorOnlyRoom: { en: { garage: studio3Copy("en").emptyRoom.garage, books: studio3Copy("en").emptyRoom.books }, he: { garage: studio3Copy("he").emptyRoom.garage, books: studio3Copy("he").emptyRoom.books } },
};

/** Second-person singular words a read-aloud parent would have to gender (your/for you/you did). */
const GENDERED_YOU = /(?:^|[\s"״,.!?])(?:שלך|בשבילך|אותך|לך|אתה|עשית|מצאת|הכנת|בחרת|ניסית)(?=$|[\s,.!?:])/;

describe("Valley Missions copy: English and Hebrew in step", () => {
  for (const [name, { en, he }] of Object.entries(MISSIONS)) {
    it(`${name}: every EN key has a non-empty HE line`, () => {
      const enLeaves = leaves(en), heMap = new Map(leaves(he));
      expect(enLeaves.length).toBeGreaterThan(0);
      for (const [key, line] of enLeaves) {
        expect(line.trim(), `en ${key}`).not.toBe("");
        const heLine = heMap.get(key);
        expect(heLine?.trim(), `he ${key}`).toBeTruthy();
      }
      expect([...heMap.keys()].sort()).toEqual(enLeaves.map(([k]) => k).sort());
    });
    it(`${name}: Hebrew lines are Hebrew, gender-free toward the child, and free of digits`, () => {
      for (const [key, line] of leaves(he)) {
        expect(line, key).toMatch(/[א-ת]/);
        expect(line.replace(/\{\d\}/g, ""), key).not.toMatch(/\d/);
        expect(line, key).not.toMatch(GENDERED_YOU);
        expect(line, key).not.toMatch(/כל הכבוד|ניקוד|נקודות|שלב|ציון/);
      }
    });
  }
});
