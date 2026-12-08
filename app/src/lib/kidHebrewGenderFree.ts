/** Kid Hebrew addresses the child gender-free: plural "we", plural imperatives and infinitives,
 *  "my" (שלי) for what the child owns; never a second-person singular form, which a parent
 *  reading aloud must gender.
 *
 *  ONE home for the pattern. The kid-mode guard (components/kidmode/kidHebrewGenderFree.guard.test.ts)
 *  scans every kid-mode source with it, and the mission editorial validator
 *  (studioV2/missions/editorial/missionPackValidator.ts) checks authored mission/book drafts with it,
 *  so a draft cannot pass review with a line the shipped guard would reject.
 *
 *  It lives in lib/ (not under kidmode/) on purpose: its own word list is Hebrew string literals,
 *  which the kid-mode source scan would otherwise read as kid copy. */

/** Second-person singular words (and their ש-/ו- prefixed forms) a read-aloud parent must gender. */
export const KID_HEBREW_GENDERED_YOU_WORDS: readonly string[] = [
  // your / for you / you (object) / with you / your turn / your own
  "שלך", "משלך", "בשבילך", "אותך", "לך", "ממך", "אליך", "עליך", "איתך", "לידך", "תורך", "אתה",
  // you-did past forms
  "עשית", "מצאת", "הכנת", "בחרת", "ניסית", "עפת", "השארת", "יצרת", "הצלחת", "קראת", "סיימת",
  "תיקנת", "רקמת", "עיצבת", "הקשבת", "נתת", "בנית", "ציירת", "שמעת", "גילית", "ראית",
  // singular imperatives / futures
  "סע", "סעי", "נסה", "נסי", "בחר", "בחרי", "לחץ", "לחצי", "גע", "געי", "תוכל", "תוכלי",
];

/** Matches a Hebrew line that genders the child (a whole word from the list, optionally ש-/ו- prefixed). */
export const KID_HEBREW_GENDERED_YOU = new RegExp(
  "(?:^|[^א-ת])[שו]?(?:" + KID_HEBREW_GENDERED_YOU_WORDS.join("|") + ")(?=$|[^א-ת])",
);

/** True when the line addresses the child in a gendered second-person singular form. */
export function kidHebrewGendersChild(line: string): boolean {
  return KID_HEBREW_GENDERED_YOU.test(line);
}
