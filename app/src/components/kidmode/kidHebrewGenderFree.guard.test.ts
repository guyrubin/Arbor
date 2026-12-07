/** Kid Hebrew stays gender-free toward the child, across ALL of kid mode (not only Studio 3 and
 *  the Valley Missions, which `studioV2/missions/missionCopyParity.test.ts` already pins).
 *  The convention: plural "we", plural imperatives and infinitives, "my" (שלי) for what the
 *  child owns; never a second-person singular form, which a parent reading aloud must gender.
 *
 *  Two layers:
 *  1. A source scan of every non-test .ts/.tsx under kidmode: no Hebrew string literal may hold a
 *     singular "you" word (your / for you / you made / you found / your turn / singular imperative).
 *  2. EN/HE key parity plus the same rule on the exported copy modules the sweep of 6 Dec 2026
 *     rewrote (game copy, Calm Corner, adventures, the makers, the Studio home and keepsakes).
 *
 *  Deliberate exclusions (each one checked by hand, not a blanket skip):
 *  - `forestStories.ts`: the quoted lines are the child speaking TO Sprout (a boy character:
 *    "רוצה שאשאר לידך?", "אני יכול להישאר איתך") or Sprout rehearsing a line to a third child
 *    ("אחר כך יהיה תורך"). They address a character, not the child.
 *  The parent's gendered plan text (`tonightStepForChild(..., heGender(...))`, `genderedKey`) is
 *  generated in lib/, keyed on the parent's chosen gender, and is not a kidmode string literal. */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { studioCopy, studioHomeCopy } from "./studioV2/studioCopy";
import { studioCollectionText, studioQuestText, questChoiceText } from "./studioV2/studioProgress";
import { GAME_COPY } from "./studioV2/games/gameCopy";
import { CALM_CORNER_COPY } from "./studioV2/games/calmCornerCopy";
import { ADVENTURE_COPY } from "./studioV2/games/adventures/adventureCopy";
import { MAKER_DESK_COPY } from "./studioV2/games/makers/makerDesk/makerDeskCopy";
import { MEND_BOWL_COPY } from "./studioV2/games/makers/mendBowl/mendBowlCopy";
import { STITCH_GARDEN_COPY } from "./studioV2/games/makers/stitchGarden/stitchGardenCopy";
import { CLAY_THEATRE_COPY } from "./studioV2/games/makers/clayTheatre/clayTheatreCopy";

/** Second-person singular words (and their ש-/ו- prefixed forms) a read-aloud parent must gender. */
const GENDERED_YOU = new RegExp(
  "(?:^|[^א-ת])[שו]?(?:" + [
    // your / for you / you (object) / with you / your turn / your own
    "שלך", "משלך", "בשבילך", "אותך", "לך", "ממך", "אליך", "עליך", "איתך", "לידך", "תורך", "אתה",
    // you-did past forms
    "עשית", "מצאת", "הכנת", "בחרת", "ניסית", "עפת", "השארת", "יצרת", "הצלחת", "קראת", "סיימת",
    "תיקנת", "רקמת", "עיצבת", "הקשבת", "נתת", "בנית", "ציירת", "שמעת", "גילית", "ראית",
    // singular imperatives / futures
    "סע", "סעי", "נסה", "נסי", "בחר", "בחרי", "לחץ", "לחצי", "גע", "געי", "תוכל", "תוכלי",
  ].join("|") + ")(?=$|[^א-ת])",
);

/** Files whose Hebrew is dialogue toward a character, reviewed by hand (see header). */
const CHARACTER_DIALOGUE = new Set(["studioV2/games/adventures/forestStories.ts"]);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return name === "node_modules" ? [] : sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) && !/\.(test|spec)\.tsx?$/.test(name) ? [full] : [];
  });
}

/** Hebrew string literals of a source file, comments removed. */
function hebrewLiterals(src: string): string[] {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
  const out: string[] = [];
  for (const m of code.matchAll(/(['"`])((?:\\.|(?!\1)[^\\\n])*)\1/g)) if (/[א-ת]/.test(m[2])) out.push(m[2]);
  return out;
}

describe("kid mode Hebrew: gender-free toward the child (source scan)", () => {
  const root = __dirname;
  const files = sourceFiles(root);
  it("scans a real tree", () => {
    expect(files.length).toBeGreaterThan(50);
  });
  it("no Hebrew string literal in kid mode uses a singular 'you'", () => {
    const offenders: string[] = [];
    for (const file of files) {
      const rel = relative(root, file).split("\\").join("/");
      if (CHARACTER_DIALOGUE.has(rel)) continue;
      for (const line of hebrewLiterals(readFileSync(file, "utf8"))) if (GENDERED_YOU.test(line)) offenders.push(`${rel}: ${line}`);
    }
    expect(offenders).toEqual([]);
  });
  it("the guard itself catches the forms it was written for", () => {
    for (const bad of ["הפינה שלך", "דברים שיצרת", "וזה נשמר כאן בשבילך", "תורך. נוגעים", "כיף לראות אותך", "מצאת את הקצב!", "יוצרים מנגינה משלך."]) {
      expect(bad).toMatch(GENDERED_YOU);
    }
    for (const ok of ["הפינה שלי", "דברים שיצרנו", "התור שלנו!", "הבקבוק שעיצבתם", "דרך", "מלך", "הולך"]) expect(ok).not.toMatch(GENDERED_YOU);
  });
});

type Tree = { [k: string]: unknown };
function leaves(node: unknown, at = ""): [string, string][] {
  if (typeof node === "string") return [[at, node]];
  if (typeof node === "function") {
    const fn = node as (...a: string[]) => unknown;
    const out = fn("X", "Y", "Z");
    return typeof out === "string" ? [[at, out]] : [];
  }
  if (node && typeof node === "object") return Object.entries(node as Tree).flatMap(([k, v]) => leaves(v, at ? `${at}.${k}` : k));
  return [];
}

const MODULES = {
  studio: { en: studioCopy("en"), he: studioCopy("he") },
  studioHome: { en: studioHomeCopy("en"), he: studioHomeCopy("he") },
  quest: { en: studioQuestText.en, he: studioQuestText.he },
  questChoices: { en: questChoiceText.en, he: questChoiceText.he },
  collection: { en: studioCollectionText.en, he: studioCollectionText.he },
  game: { en: GAME_COPY.en, he: GAME_COPY.he },
  calmCorner: { en: CALM_CORNER_COPY.en, he: CALM_CORNER_COPY.he },
  adventure: { en: ADVENTURE_COPY.en, he: ADVENTURE_COPY.he },
  makerDesk: { en: MAKER_DESK_COPY.en, he: MAKER_DESK_COPY.he },
  mendBowl: { en: MEND_BOWL_COPY.en, he: MEND_BOWL_COPY.he },
  stitchGarden: { en: STITCH_GARDEN_COPY.en, he: STITCH_GARDEN_COPY.he },
  clayTheatre: { en: CLAY_THEATRE_COPY.en, he: CLAY_THEATRE_COPY.he },
};

describe("kid copy modules: Hebrew in step with English and gender-free toward the child", () => {
  for (const [name, { en, he }] of Object.entries(MODULES)) {
    it(`${name}: same keys in EN and HE, and no HE line genders the child`, () => {
      const enLeaves = leaves(en), heLeaves = leaves(he);
      expect(enLeaves.length).toBeGreaterThan(0);
      expect(heLeaves.map(([k]) => k).sort()).toEqual(enLeaves.map(([k]) => k).sort());
      for (const [key, line] of heLeaves) expect(line, `he ${name}.${key}`).not.toMatch(GENDERED_YOU);
    });
  }
  it("the lines that used to gender the child now say 'my' or 'we'", () => {
    expect(CALM_CORNER_COPY.he.room).toBe("הפינה שלי");
    expect(CALM_CORNER_COPY.he.fullToast).toBe("הפינה מלאה");
    expect(GAME_COPY.he.room).toBe("הפינה שלי");
    expect(studioCollectionText.he.empty).toBe("מקום לדברים שיצרנו ולסיפורים שקראנו.");
    expect(studioCollectionText.he.firstTitle).toBe("המזכרת הראשונה שלי מחכה.");
    expect(MAKER_DESK_COPY.he.rainbow).toBe("קשת, במיוחד בשבילכם.");
    expect(ADVENTURE_COPY.he.yourTurn).toBe("התור שלנו! נוגעים בכלי הצליל.");
  });
});
