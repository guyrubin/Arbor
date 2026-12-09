/**
 * A2-13: every household child's name is hidden before a family-plan read
 * reaches the model, not only the selected child's.
 *
 * Contract (A2-13 design, 9 Dec 2026):
 *  - When no other child's name occurs in the parent's message lines, the
 *    request takes main's exact single-child path: the selected name, untouched,
 *    goes to `createRedaction` and REDACTION_DIRECTIVE is appended, so the prompt
 *    is byte-identical to before.
 *  - Otherwise each name gets a lettered alias, `[Child A]` (the selected child,
 *    when there is one), `[Child B]`, …, applied to the message lines only (the
 *    prompt template is never rewritten). Every name is tried whole, longest
 *    first, before any Hebrew prefix is considered, and a prefix is tried
 *    shortest first, so מאיה is never read as מ + איה and Eliana never as Eli.
 *  - A sibling's name that is also a date word (May, Jan, Sunday, שני, יוני…)
 *    or a common word is left visible: dates are what this route reads, and
 *    that residual exposure is what main already has for every sibling.
 *  - Restore is tolerant of spacing and case and writes back the spelling the
 *    message used. A bare `[Child]` means the selected child. An alias that
 *    cannot be restored drops that draft item: the worst case is a lost
 *    suggestion, never another child's name in a title.
 */
import { createRedaction, REDACTION_DIRECTIVE } from "./redaction.js";

/** Siblings beyond the selected child: at most this many names are considered. */
export const MAX_OTHER_CHILD_NAMES = 7;
/** Matches the longest name the UI accepts (maxLength 80 on the name fields). */
const MAX_NAME = 80;
const LETTERS = "ABCDEFGH";

/** Names that are also date words or common words; a sibling with one stays visible. */
const WORD_NAMES = new Set([
  // English months, weekdays and their abbreviations.
  "january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december",
  "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec",
  "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
  "mon", "tue", "tues", "wed", "thu", "thur", "thurs", "fri", "sat", "sun",
  // English common words that are also names.
  "summer", "autumn", "winter", "spring", "today", "will", "rose", "bat", "art", "sky", "joy", "hope", "grace", "faith", "dawn", "eve",
  // Hebrew Gregorian and Hebrew-calendar months, and weekdays.
  "ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר",
  "תשרי", "חשון", "כסלו", "טבת", "שבט", "אדר", "ניסן", "אייר", "סיון", "סיוון", "תמוז", "אב", "אלול",
  "ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת",
  // Hebrew common words that are also names.
  "אור", "שי", "חן", "טל", "רון", "גל", "דן", "עדי", "ים", "שקד", "הדר", "ליאור", "אביב", "שחר", "בר", "רז", "נוי", "אלה", "תום", "גיל", "עוז", "שיר", "פז", "צור",
]);

const WORD = "\\p{L}\\p{M}\\p{N}_";
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isHebrewName = (s: string) => /^[א-ת]/u.test(s);
const byLength = (a: string, b: string) => b.length - a.length;
const sameName = (a: string, b: string) => new RegExp(`^${escapeRegExp(a)}$`, "iu").test(b);

const cleanName = (raw: unknown): string | null => {
  if (typeof raw !== "string") return null;
  const n = raw.trim();
  return n.length >= 2 && n.length <= MAX_NAME ? n : null;
};

/**
 * One pass: a whole name with no prefix first (longest first), then a Hebrew
 * name after the shortest Hebrew prefix that works. Group 1 = name without
 * prefix; group 2 = prefix, group 3 = Hebrew name after it.
 */
const nameMatcher = (names: readonly string[]) => {
  const all = [...names].sort(byLength).map(escapeRegExp).join("|");
  const hebrew = names.filter(isHebrewName).sort(byLength).map(escapeRegExp).join("|");
  // Groups 2 and 3 always exist (an impossible branch when no name is Hebrew), so
  // the replace callback's arguments never shift onto the match offset.
  const prefixed = `|([ובכלמשה]{1,3}?)(${hebrew || "(?!)"})`;
  return new RegExp(`(?:(?<![${WORD}])|(?<=\\\\[nrt]))(?:(${all})${prefixed})(?![${WORD}])`, "giu");
};

export type FamilyPlanPrivacy = {
  /** The message lines as the model sees them (the same lines on the single-child path). */
  lines: string[];
  /** The full prompt as it goes to the model, directive included. */
  prompt: (built: string) => string;
  /** Restores names in the parsed reply; in the household path drops items it cannot restore. */
  restoreReply: <T>(reply: T) => T;
  /** True when more than one child's name is hidden in this request. */
  household: boolean;
};

export function createFamilyPlanPrivacy(selectedRaw: unknown, othersRaw: unknown, lines: readonly string[]): FamilyPlanPrivacy {
  // Main's exact call: the raw selected name, never truncated.
  const single = createRedaction(typeof selectedRaw === "string" ? selectedRaw : undefined);
  const singlePath: FamilyPlanPrivacy = {
    lines: [...lines],
    prompt: (p) => single.redact(p) + REDACTION_DIRECTIVE,
    restoreReply: (r) => single.restoreDeep(r),
    household: false,
  };

  const selected = single.childName && single.childName.length >= 2 ? single.childName : null;
  const others: string[] = [];
  for (const raw of Array.isArray(othersRaw) ? othersRaw : []) {
    const n = cleanName(raw);
    if (!n || WORD_NAMES.has(n.toLocaleLowerCase())) continue;
    if ((selected && sameName(selected, n)) || others.some((o) => sameName(o, n))) continue;
    others.push(n);
    if (others.length >= MAX_OTHER_CHILD_NAMES) break;
  }
  if (!others.length || !nameMatcher(others).test(lines.join("\n"))) return singlePath;

  const names = selected ? [selected, ...others] : others;
  const spelling = new Map<number, string>(); // alias index → the spelling the message used first
  const matcher = nameMatcher(names);
  const aliasLine = (line: string) => line.replace(matcher, (_m, whole?: string, prefix?: string, hebrew?: string) => {
    const matched = whole ?? hebrew ?? "";
    const i = names.findIndex((n) => sameName(n, matched));
    // Unreachable (the matcher is built from `names`); a match never stays in clear.
    if (i < 0) return (prefix ?? "") + "[Child ?]";
    if (!spelling.has(i)) spelling.set(i, matched);
    return (prefix ?? "") + `[Child ${LETTERS[i]}]`;
  });
  const aliasedLines = lines.map(aliasLine);
  const contact = createRedaction(null);
  const aliases = names.map((_, i) => `[Child ${LETTERS[i]}]`);
  const directive = `\nPRIVACY: The children are referred to as ${aliases.join(", ")}. Use each token verbatim wherever that child's name belongs. Never invent a name, and never merge, rename or renumber the tokens.`;
  // The prompt is built from the aliased lines. As on main, the selected name is
  // also hidden anywhere else in the prompt; sibling names are matched in the
  // message lines only, so the template is never rewritten.
  const selectedRe = selected ? nameMatcher([selected]) : null;
  const prompt = (built: string) =>
    contact.redact(selectedRe ? built.replace(selectedRe, (_m, _w, prefix?: string) => (prefix ?? "") + "[Child A]") : built) + directive;

  const ALIAS = /\[\s*child\s*([a-z?])?\s*\]/gi;
  const nameFor = (letter?: string): string | null => {
    if (!letter) return selected ? spelling.get(0) ?? selected : null;
    const i = LETTERS.indexOf(letter.toUpperCase());
    return i >= 0 && i < names.length ? spelling.get(i) ?? names[i] : null;
  };
  const restoreValue = (value: unknown): { value: unknown; lost: boolean } => {
    if (typeof value === "string") {
      let lost = false;
      const out = value.replace(ALIAS, (m, letter?: string) => {
        const name = nameFor(letter);
        if (!name) { lost = true; return m; }
        return name;
      });
      return { value: out, lost };
    }
    if (Array.isArray(value)) {
      let lost = false;
      const out = value.map((v) => { const r = restoreValue(v); lost ||= r.lost; return r.value; });
      return { value: out, lost };
    }
    if (value && typeof value === "object") {
      let lost = false;
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) { const r = restoreValue(v); lost ||= r.lost; out[k] = r.value; }
      return { value: out, lost };
    }
    return { value, lost: false };
  };
  const restoreReply = <T,>(reply: T): T => {
    const items = (reply as unknown as { familyPlanItems?: unknown } | null)?.familyPlanItems;
    if (Array.isArray(items)) {
      const kept = items.map(restoreValue).filter((r) => !r.lost).map((r) => r.value);
      return { ...(reply as object), familyPlanItems: kept } as T;
    }
    return restoreValue(reply).value as T;
  };

  return { lines: aliasedLines, prompt, restoreReply, household: true };
}
