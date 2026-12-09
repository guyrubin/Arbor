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
 *    that residual exposure is what main already has for every sibling. A
 *    capitalised Latin name matches only where the message capitalises it
 *    ("Mark", not "please mark"); Hebrew function words that are names (בן, לי)
 *    stay visible, so לבן ("white") is never read as ל + בן. Emails and phone numbers are
 *    replaced before names, so a name inside an address never splits it.
 *  - Restore is tolerant of spacing and case and writes back the spelling the
 *    message used. A bare `[Child]` means the selected child (as on main), or,
 *    with none selected, the one child the message names. An alias that
 *    cannot be restored drops that draft item: the worst case is a lost
 *    suggestion, never another child's name in a title.
 */
import { createRedaction, REDACTION_DIRECTIVE } from "./redaction.js";
import { TITLE_MAX } from "./familyPlanExtract.js";

/** Siblings beyond the selected child: at most this many names are considered. */
export const MAX_OTHER_CHILD_NAMES = 7;
/** At most this many listed siblings are read at all (a bound on the request). */
const MAX_LISTED = 40;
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
  "אור", "שי", "חן", "טל", "רון", "גל", "דן", "עדי", "ים", "שקד", "הדר", "אביב", "שחר", "בר", "רז", "נוי", "אלה", "תום", "גיל", "עוז", "שיר", "פז", "צור",
  // Hebrew function words that are also names (son, daughter, me, mine).
  "בן", "בת", "לי", "שלי",
  // Hebrew greetings and sign-offs that are also names (בברכה, שלום הורים, בשמחה).
  "ברכה", "שלום", "שמחה", "טובה", "מזל", "יפה",
]);

/**
 * Holiday names that contain a common given name (ל"ג בעומר, Lag BaOmer): a
 * sibling's name inside one stays visible, since the holiday is the date.
 */
const HOLIDAY_SPANS = [/ל\s*["״׳']?\s*ג\s+ב?עומר/gu, /lag\s+b['’]?a['’]?\s*omer/giu];
const holidaySpans = (text: string): Array<[number, number]> =>
  HOLIDAY_SPANS.flatMap((re) => [...text.matchAll(re)].map((m) => [m.index ?? 0, (m.index ?? 0) + m[0].length] as [number, number]));

const WORD = "\\p{L}\\p{M}\\p{N}_";
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isHebrewName = (s: string) => /^[א-ת]/u.test(s);
const byLength = (a: string, b: string) => b.length - a.length;
/** A name as a pattern: any run of whitespace (NBSP included) between its words. */
const namePattern = (name: string) => name.split(/\s+/u).map(escapeRegExp).join("\\s+");
const sameName = (a: string, b: string) => new RegExp(`^${namePattern(a)}$`, "iu").test(b);

const cleanName = (raw: unknown): string | null => {
  if (typeof raw !== "string") return null;
  const n = raw.replace(/\s+/g, " ").trim();
  return n.length >= 2 && n.length <= MAX_NAME ? n : null;
};

/**
 * One pass: a whole name with no prefix first (longest first), then a Hebrew
 * name after the shortest Hebrew prefix that works. Group 1 = name without
 * prefix; group 2 = prefix, group 3 = Hebrew name after it.
 */
const nameMatcher = (names: readonly string[], takesPrefix: (name: string) => boolean) => {
  const all = [...names].sort(byLength).map(namePattern).join("|");
  const hebrew = names.filter((n) => isHebrewName(n) && takesPrefix(n)).sort(byLength).map(namePattern).join("|");
  // Groups 2 and 3 always exist (an impossible branch when no name takes a
  // prefix), so the replace callback's arguments never shift onto the offset.
  const prefixed = `|([ובכלמשה]{1,3}?)(${hebrew || "(?!)"})`;
  return new RegExp(`(?:(?<![${WORD}])|(?<=\\\\[nrt]))(?:(${all})${prefixed})(?![${WORD}])`, "giu");
};

const clipTitle = (title: string) => {
  const cut = title.slice(0, TITLE_MAX);
  const space = cut.lastIndexOf(" ");
  return (space > TITLE_MAX / 2 ? cut.slice(0, space) : cut).trimEnd();
};

const startsUpper = (s: string) => s.charAt(0) !== s.charAt(0).toLocaleLowerCase();

export type FamilyPlanPrivacy = {
  /** The message lines as the model sees them (the same lines on the single-child path). */
  lines: string[];
  /** The full prompt as it goes to the model, directive included. */
  prompt: (built: string) => string;
  /** Restores names in the parsed reply; in the household path drops items with an alias it cannot restore. */
  restoreReply: <T>(reply: T) => T;
  /** Hides the household's names again in restored text bound for another model (the output screen). */
  hide: (text: string) => string;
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
    hide: (t) => t,
    household: false,
  };

  const selected = single.childName && single.childName.length >= 2 ? single.childName : null;
  const contact = createRedaction(null);
  const cleanLines = lines.map((l) => contact.redact(l));
  const joined = cleanLines.join("\n");
  // Every distinct sibling the request lists (bounded), then only those the
  // message names, then the cap: a large household's eighth child is still hidden.
  const listed: string[] = [];
  for (const raw of Array.isArray(othersRaw) ? othersRaw.slice(0, MAX_LISTED) : []) {
    const n = cleanName(raw);
    if (!n || WORD_NAMES.has(n.toLocaleLowerCase())) continue;
    if ((selected && sameName(selected, n)) || listed.some((o) => sameName(o, n))) continue;
    listed.push(n);
  }
  const others = listed.filter((n) => nameMatcher([n], () => true).test(joined)).slice(0, MAX_OTHER_CHILD_NAMES);
  if (!others.length) return singlePath;

  const names = selected ? [selected, ...others] : others;
  const isSelected = (i: number) => selected !== null && i === 0;
  type Seen = { line: number; index: number; spelling: string };
  const matchers = new Map<string, RegExp>();
  const matcherWithout = (excluded: readonly number[]) => {
    const key = excluded.join(",");
    if (!matchers.has(key)) matchers.set(key, nameMatcher(names.filter((_, i) => !excluded.includes(i)), () => true));
    return matchers.get(key)!;
  };
  /**
   * Siblings: a capitalised name needs the message's capital; a name inside a
   * holiday name, or one that with its prefix spells a date or common word
   * (ש+ישי = שישי), stays visible. A rejected span is searched again without
   * that name, so a shorter sibling inside it still hides.
   */
  const aliasSiblings = (text: string, line: number, seen: Seen[] | null, excluded: readonly number[], spans: Array<[number, number]>, base: number): string => {
    if (excluded.length >= names.length) return text;
    return text.replace(matcherWithout(excluded), (m: string, whole: string | undefined, prefix: string | undefined, hebrew: string | undefined, offset: number) => {
      const matched = whole ?? hebrew ?? "";
      const i = names.findIndex((n) => sameName(n, matched));
      // Unreachable (the matcher is built from `names`); a match never stays in clear.
      if (i < 0) return (prefix ?? "") + "[Child ?]";
      const start = base + offset;
      const inHoliday = spans.some(([a, b]) => start < b && start + m.length > a);
      const spellsWord = prefix ? WORD_NAMES.has(m.toLocaleLowerCase()) : false;
      if (inHoliday || spellsWord || (startsUpper(names[i]) && !startsUpper(matched))) return aliasSiblings(m, line, seen, [...excluded, i], spans, start);
      seen?.push({ line, index: i, spelling: matched });
      return (prefix ?? "") + `[Child ${LETTERS[i]}]`;
    });
  };
  // The selected child first, with main's matching (any case, any prefix), so a
  // sibling's alias can never take part of the selected name; then the siblings.
  const selectedRe = selected ? nameMatcher([selected], () => true) : null;
  const alias = (text: string, line: number, seen: Seen[] | null): string => {
    const afterSelected = selectedRe
      ? text.replace(selectedRe, (_m: string, whole: string | undefined, prefix: string | undefined, hebrew: string | undefined) => {
        seen?.push({ line, index: 0, spelling: whole ?? hebrew ?? "" });
        return (prefix ?? "") + "[Child A]";
      })
      : text;
    return aliasSiblings(afterSelected, line, seen, selected ? [0] : [], holidaySpans(afterSelected), 0);
  };
  // Emails and phone numbers first, so a name inside an address never splits it.
  const seen: Seen[] = [];
  const aliasedLines = cleanLines.map((l, n) => alias(l, n + 1, seen));
  if (!seen.some((s) => !isSelected(s.index))) return singlePath;

  const aliases = names.map((_, i) => `[Child ${LETTERS[i]}]`);
  const directive = `\nPRIVACY: The children are referred to as ${aliases.join(", ")}. Use each token verbatim wherever that child's name belongs. Never invent a name, and never merge, rename or renumber the tokens.`;
  // The prompt is built from the aliased lines. As on main, the selected name is
  // also hidden anywhere else in the prompt; sibling names are matched in the
  // message lines only, so the template is never rewritten.
  const prompt = (built: string) =>
    contact.redact(selectedRe ? built.replace(selectedRe, (_m, _w, prefix?: string) => (prefix ?? "") + "[Child A]") : built) + directive;

  // The spelling to write back: the item's own line first, then the message's first use, then the profile.
  const spellingFor = (index: number, line: number | null) =>
    (line !== null ? seen.find((s) => s.line === line && s.index === index)?.spelling : undefined)
    ?? seen.find((s) => s.index === index)?.spelling
    ?? names[index];
  const seenIndexes = [...new Set(seen.map((s) => s.index))];
  // A bare [Child] is the selected child (the template's own meaning, as on main);
  // with none selected, the one child the message names; otherwise it is lost.
  const bareIndex = selected !== null ? 0 : seenIndexes.length === 1 ? seenIndexes[0] : -1;

  const ALIAS = /\[\s*child\s*([a-z?])?\s*\]/gi;
  const restoreValue = (value: unknown, line: number | null): { value: unknown; lost: boolean } => {
    if (typeof value === "string") {
      let lost = false;
      const out = value.replace(ALIAS, (m, letter?: string) => {
        if (!letter) {
          if (bareIndex >= 0) return spellingFor(bareIndex, line);
          lost = true;
          return m;
        }
        const i = LETTERS.indexOf(letter.toUpperCase());
        if (i < 0 || i >= names.length) { lost = true; return m; }
        return spellingFor(i, line);
      });
      return { value: out, lost };
    }
    if (Array.isArray(value)) {
      let lost = false;
      const out = value.map((v) => { const r = restoreValue(v, line); lost ||= r.lost; return r.value; });
      return { value: out, lost };
    }
    if (value && typeof value === "object") {
      let lost = false;
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        const r = restoreValue(v, line);
        lost ||= r.lost;
        // A title that fit with the alias may outgrow the limit once a long name is back: clip it at a word.
        out[k] = k === "title" && typeof v === "string" && v.length <= TITLE_MAX && typeof r.value === "string" && r.value.length > TITLE_MAX ? clipTitle(r.value) : r.value;
      }
      return { value: out, lost };
    }
    return { value, lost: false };
  };
  const lineOf = (item: unknown) => {
    const n = (item as { line?: unknown } | null)?.line;
    return typeof n === "number" && Number.isInteger(n) ? n : null;
  };
  const restoreReply = <T,>(reply: T): T => {
    const items = (reply as unknown as { familyPlanItems?: unknown } | null)?.familyPlanItems;
    if (Array.isArray(items)) {
      const kept = items.map((item) => restoreValue(item, lineOf(item))).filter((r) => !r.lost).map((r) => r.value);
      return { ...(reply as object), familyPlanItems: kept } as T;
    }
    return restoreValue(reply, null).value as T;
  };

  // For the output screen: the full names, then any leading words of a
  // multi-word name left at the end of a title that was clipped mid-name.
  const trailing = names.flatMap((n, i) => {
    const words = n.split(/\s+/u);
    return words.slice(1).map((_, k) => ({ i, re: new RegExp(`(?<![${WORD}])${namePattern(words.slice(0, words.length - 1 - k).join(" "))}\\s*$`, "iu") }));
  });
  const hide = (text: string) => trailing.reduce((t, { i, re }) => t.replace(re, `[Child ${LETTERS[i]}]`), alias(text, 0, null));

  return { lines: aliasedLines, prompt, restoreReply, hide, household: true };
}
