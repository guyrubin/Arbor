/**
 * Hebrew grammatical gender of ארבור (Arbor) — one gender, masculine.
 *
 * answerViewCopy.ts fixes Arbor in the masculine ("ארבור הוא, ארבור משתמש").
 * Copy had drifted into both genders ("ארבור לא מציעה" next to "ארבור מציע"),
 * so a Hebrew parent met two Arbors on one screen. This guard scans every
 * shipped source file (copy tables, i18n dictionaries, server strings) for a
 * feminine form that follows ארבור as its subject, allowing the short adverbs
 * that sit between them ("ארבור עדיין לא יודעת").
 *
 * Phrases where ארבור is not the subject ("הקריאה של ארבור הונחה", "השמירה
 * לארבור כבויה") are untouched: the feminine there agrees with its own noun,
 * and the scan only reads the word right after ארבור (and its adverbs).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..");

/** Feminine forms that must not follow ארבור (each has a masculine twin in use). */
export const FEMININE_AFTER_ARBOR = [
  "זוכרת", "יודעת", "מציעה", "שומרת", "מדברת", "מקשיבה", "חושבת", "קוראת", "בוחרת",
  "נשענה", "רשמה", "שמעה", "הציעה", "הצליחה", "מתחילה", "נותנת", "מתעדת", "הכינה",
  "ממלאת", "מחברת", "אמרה", "שואלת", "מנסחת", "תומכת", "לומדת", "משלימה", "משתמשת",
  "כתבה", "שלחה", "בנויה", "מדרגת", "יכולה", "מבינה", "שולחת", "מאבחנת", "עוזרת",
  "תציע", "תדבר", "תשאל", "תציג", "תזכור", "תבנה", "תשמור", "תזכיר",
];

const ADVERBS = "(?:(?:לא|עוד|רק|גם|כבר|תמיד|אף|פעם|מעולם|עדיין|פשוט|באמת|כאן|עכשיו)\\s+)*";
const BAN = new RegExp(`ארבור\\s+${ADVERBS}(${FEMININE_AFTER_ARBOR.join("|")})(?![\\u05D0-\\u05EA])`, "g");

function sourceFiles(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) sourceFiles(full, acc);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name)) acc.push(full);
  }
  return acc;
}

describe("ארבור is masculine in every Hebrew string", () => {
  it("no feminine form follows ארבור as its subject in shipped source", () => {
    const files = sourceFiles(SRC);
    expect(files.length).toBeGreaterThan(200);
    const bad: string[] = [];
    for (const file of files) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, i) => {
        for (const m of line.matchAll(BAN)) bad.push(`${relative(SRC, file)}:${i + 1} «${m[0]}»`);
      });
    }
    expect(bad).toEqual([]);
  });

  it("the masculine statement this guard enforces is the one answerViewCopy.ts makes", () => {
    const copy = readFileSync(join(SRC, "components/coach/answerViewCopy.ts"), "utf8");
    expect(copy).toContain("Arbor in the");
    expect(copy).toContain("masculine (ארבור הוא, ארבור משתמש)");
  });

  it("NEGATIVE CONTROL: feminine forms trip the ban, masculine and non-subject phrases do not", () => {
    for (const s of ["ארבור לא מציעה תוכנית", "דברים שארבור זוכרת", "ארבור עדיין לא יודעת", "ארבור תציע בפעם הבאה", "על מה ארבור נשענה"]) {
      expect(s.match(BAN), s).not.toBeNull();
    }
    for (const s of ["ארבור לא מציע תוכנית", "דברים שארבור זוכר", "ארבור עדיין לא יודע", "ארבור יציע בפעם הבאה", "הקריאה של ארבור הונחה בצד", "ארבור מדבר איתכם"]) {
      expect(s.match(BAN), s).toBeNull();
    }
  });
});
