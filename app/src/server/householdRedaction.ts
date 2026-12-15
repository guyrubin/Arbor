/**
 * A2-13: every household child's name is hidden before a family-plan read
 * reaches the model, not only the selected child's.
 *
 * Contract (A2-13 design, 9 Dec 2026):
 *  - When no other child's name occurs in the parent's message lines, the
 *    request keeps the single-child template and directive. The selected name
 *    is masked after contact details and split tokens. The output classifier sees
 *    aliases even when a suffix directly touches a restored name.
 *  - Otherwise each name gets a lettered alias, `[Child A]` (the selected child,
 *    when there is one), `[Child B]`, …, applied to the message lines only (the
 *    prompt template is never rewritten). Every occurrence of every name is a
 *    candidate; overlapping candidates are resolved in one fixed order:
 *      1. a sibling's name that contains a selected-name match (Ana in Ana
 *         Maria, איה in מאיה and ומאיה): every character main hides stays hidden, and
 *         the sibling is not read as the selected child;
 *      2. the selected child, exactly where main would hide it;
 *      3. the remaining siblings, whole names before prefixed ones, longer first.
 *  - A sibling candidate is dropped (another name may still claim the span) when
 *    it is a date, number or time word (May, Jan, שני, שמונה) or one of a few
 *    function words and sign-offs (בן, לי, ברכה), when the prefix and the name
 *    spell such a word (ש+ישי = שישי, בש+ישי = בשישי, ש+מונה = שמונה), inside a holiday
 *    name (ל"ג בעומר), or, for a Latin name that is also an English word
 *    (Mark, Grace, Hope), where the message does not capitalise it. Dates are what this
 *    route reads; that residual exposure is what main has for every sibling.
 *    A sibling whose name is some other ordinary word (תום, עדי, שירה) has that
 *    word hidden and written back: the privacy-favoured choice.
 *  - Emails and phone numbers are replaced before names, so a name inside an
 *    address never splits it.
 *  - Restore is tolerant of spacing and case and writes back the spelling the
 *    message used on the item's own line. A bare `[Child]` means the selected
 *    child (as on main), or, with none selected, the one child the message
 *    names. An alias that cannot be restored drops that draft item: the worst
 *    case is a lost suggestion, never another child's name in a title.
 */
import { CHILD_ALIAS, createRedaction, REDACTION_DIRECTIVE } from "./redaction.js";
import { TITLE_MAX } from "./familyPlanExtract.js";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
/** Siblings the message names that get an alias (one letter is the selected child's). */
export const MAX_OTHER_CHILD_NAMES = LETTERS.length - 1;
/** At most this many distinct siblings are read (as many as can take a letter). */
const MAX_LISTED = 25;
/** Matches the longest name the UI accepts (maxLength 80 on the name fields). */
const MAX_NAME = 80;

/** Date and common words: a sibling with one of these names stays visible, and so does a prefixed name that spells one. */
const WORD_NAMES = new Set([
  // English months, weekdays and their abbreviations.
  "january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december",
  "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec",
  "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
  "mon", "tue", "tues", "wed", "thu", "thur", "thurs", "fri", "sat", "sun",
  // English seasons and day words.
  "summer", "autumn", "winter", "spring", "today", "tonight", "noon", "min", "mins", "hr", "hrs", "sec", "secs",
  // Hebrew Gregorian and Hebrew-calendar months, and weekdays (also with ב/ו/ה before them).
  "ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר",
  "תשרי", "חשון", "כסלו", "טבת", "שבט", "אדר", "ניסן", "אייר", "סיון", "סיוון", "תמוז", "אב", "אלול",
  "tishrei", "tishri", "cheshvan", "heshvan", "kislev", "tevet", "shevat", "shvat", "adar", "nisan", "nissan", "iyar", "iyyar", "sivan", "tamuz", "tammuz", "elul",
  "ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת", "אביב", "קיץ", "סתיו", "חורף",
  // Hebrew numbers and time words, which carry hours and days (בשמונה בערב, ב-שבע).
  "אחת", "שתיים", "שתים", "שלוש", "ארבע", "חמש", "שש", "שבע", "שמונה", "תשע", "עשר", "אחד", "שניים", "שלושה", "ארבעה", "חמישה", "שישה", "שבעה", "תשעה", "עשרה",
  "שעה", "בוקר", "צהריים", "ערב", "לילה", "חצי", "רבע",
  // Hebrew function words that are also names (son, daughter, me, mine).
  "בן", "בת", "לי", "שלי",
  // Hebrew greetings and sign-offs that are also names (בברכה, שלום הורים, בשמחה).
  "ברכה", "שלום", "שמחה", "טובה", "מזל", "יפה",
]);

/** Latin names that are also everyday English words: matched only where the message capitalises them. */
/**
 * School-message words a Hebrew prefix plus a short sibling name can spell
 * (מב+חן, בו+טל, מבו+טל): the word stays visible, as a date word does.
 */
const PREFIXED_WORDS = new Set(["מבחן", "מבחנים", "בוטל", "בוטלה", "בוטלו", "מבוטל", "מבוטלת", "מבוטלים", "מבוטלות", "בטל", "לבטל", "בתום"]);
const CAPITAL_ONLY = new Set(["grace", "hope", "joy", "faith", "dawn", "eve", "rose", "sky", "art", "bat", "mark", "will", "bill", "max", "ray", "jack", "pat", "sue", "rob", "drew", "chase", "hunter", "page", "lily", "holly", "ivy", "iris", "jade", "ruby", "amber", "pearl", "dash", "skip", "sandy", "frank", "grant", "lane", "reed", "rich", "noel", "ash", "bud", "gene"]);

/**
 * Holiday names that contain a common given name (ל"ג בעומר, St. Patrick's Day,
 * Christmas Eve, Victoria Day): a sibling's name inside one stays visible,
 * since the holiday is the date.
 */
const B = "(?<![\\p{L}\\p{M}\\p{N}_])";
const E = "(?![\\p{L}\\p{M}\\p{N}_])";
/** Exact holiday phrases, word-bounded; English ones need the holiday's own capitals ("Victoria Day", not "Victoria's day trip"). */
const HOLIDAY_SPANS = [
  new RegExp(`${B}ל\\s*["״׳']?\\s*ג\\s+ב?עומר${E}`, "gu"),
  new RegExp(`${B}[Ll]ag\\s+[Bb]['’]?[ae]?['’-]?\\s*[Oo]mer${E}`, "gu"),
  new RegExp(`${B}(?:St\\.?|Saint)\\s+\\p{Lu}\\p{L}+(?:['’]s|['’])?\\s+Day${E}`, "gu"),
  // Bare "Patrick's Day" is the holiday; "David's Day Out" is not (the other saints need St.).
  new RegExp(`${B}Patrick['’]s\\s+Day${E}(?!\\s+\\p{Lu})`, "gu"),
  new RegExp(`${B}Martin\\s+Luther\\s+King(?:\\s+Jr\\.?)?(?:['’]s)?\\s+Day${E}`, "gu"),
  new RegExp(`${B}(?:Valentine['’]s|Columbus|Victoria|Presidents['’]?|President['’]s)\\s+Day${E}`, "gu"),
  new RegExp(`${B}Guy\\s+Fawkes\\s+Night${E}`, "gu"),
  new RegExp(`${B}(?:Ash\\s+Wednesday|Fast\\s+of\\s+Esther|Lincoln['’]s\\s+Birthday)${E}`, "gu"),
  new RegExp(`${B}ב?תענית\\s+אסתר${E}`, "gu"),
  new RegExp(`${B}(?:Christmas|New\\s+Year['’]?s|Halloween)\\s+Eve${E}`, "gu"),
];
const holidaySpans = (text: string): Array<[number, number]> =>
  HOLIDAY_SPANS.flatMap((re) => [...text.matchAll(re)].map((m) => [m.index ?? 0, (m.index ?? 0) + m[0].length] as [number, number]));

const WORD = "\\p{L}\\p{M}\\p{N}_";
const PREFIX = "[ובכלמשה]";
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** One spelling as a pattern: any apostrophe or geresh for either, any gershayim or double quote for either. */
const DASH = "[-\\u2010-\\u2015\\u05BE]";
/** Between a name's parts: a space, or a hyphen, maqaf or dash (Anne-Marie, Anne Marie, בת־אל). */
const JOIN = `(?:\\s|${DASH})+`;
const spellingPattern = (name: string) => name.split(new RegExp(`\\s*${DASH}\\s*|\\s+`, "u")).filter(Boolean).map((w) => escapeRegExp(w).replace(/['’׳`]/gu, "['’׳`]").replace(/["״]/gu, '["״]')).join(JOIN);
/** A name as a pattern: any run of whitespace (NBSP included) between its words, composed or decomposed. */
const namePattern = (name: string) => {
  // The spelling as given too: main matches those exact code points (marks in any order).
  const forms = [...new Set([name, name.normalize("NFC"), name.normalize("NFD")])].map(spellingPattern);
  // Main's exact pattern is always one of them, so nothing main hides is missed.
  const all = [...new Set([...forms, escapeRegExp(name)])];
  return all.length === 1 ? all[0] : `(?:${all.join("|")})`;
};
const sameName = (a: string, b: string) => new RegExp(`^${namePattern(a)}$`, "iu").test(b);
const startsUpper = (s: string) => s.charAt(0) !== s.charAt(0).toLocaleLowerCase();

/**
 * For a cheap presence test before any name pattern runs: no marks, one case,
 * one apostrophe, one quote, and a single space for any dash or whitespace.
 * Looser than the matcher, never stricter, so it only skips text a name cannot match.
 */
export const fold = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").replace(/ẞ/gu, "ß").toUpperCase().toLowerCase().replace(/ς/gu, "σ")
  .replace(/['’׳`]/gu, "'").replace(/["״]/gu, '"').replace(new RegExp(`${DASH}|\\s+`, "gu"), " ").replace(/ {2,}/g, " ");
const cleanName = (raw: unknown): string | null => {
  if (typeof raw !== "string") return null;
  const n = raw.replace(/\s+/g, " ").trim();
  // A name has a letter or digit (MAX_NAME bounds its pattern).
  if (!/[\p{L}\p{N}]/u.test(n)) return null;
  return n.length >= 2 && n.length <= MAX_NAME ? n : null;
};

const clipTitle = (title: string) => {
  const cut = title.slice(0, TITLE_MAX);
  const space = cut.lastIndexOf(" ");
  return (space > TITLE_MAX / 2 ? cut.slice(0, space) : cut).trimEnd();
};

/** One name's occurrences: `prefix` is the Hebrew prefix outside the alias ("" for none). */
type Candidate = { start: number; end: number; index: number; prefix: string; spelling: string };

/**
 * Every occurrence of one name in `text`, whole first; with Hebrew prefixes
 * (one to three letters) as separate candidates. Same word boundary as
 * createRedaction (a letter, mark, digit or `_` never touches the match).
 */
type PatternCache = Map<string, { whole: RegExp; prefixed: RegExp[] }>;
/** A name's patterns, built once (the cache is bounded: names are capped and short). */
const patternsFor = (name: string, patternCache: PatternCache) => {
  let p = patternCache.get(name);
  if (!p) {
    const body = namePattern(name);
    // No lookarounds here: a Unicode-class lookaround costs about a millisecond to compile,
    // so the word boundary is checked by `bounded` with one shared character test.
    p = {
      whole: new RegExp(`(${body})`, "giu"),
      // Any name, Hebrew or not, can follow a Hebrew prefix (לNoa).
      prefixed: [1, 2, 3].map((n) => new RegExp(`(${PREFIX}{${n}})(${body})`, "giu")),
    };
    patternCache.set(name, p);
  }
  return p;
};
const WORD_CHAR = new RegExp(`^[${WORD}]$`, "u");
const ESCAPE_BEFORE = /\\[nrt]$/;
/** The same boundary createRedaction uses: no letter, mark, digit or `_` touches the match (a JSON escape such as \n may precede it). */
const boundedAt = (text: string, start: number, end: number) => {
  const before = start === 0 ? "" : String.fromCodePoint(text.codePointAt(start - 1 - (start > 1 && /[\uDC00-\uDFFF]/.test(text[start - 1]) ? 1 : 0)) ?? 0);
  const after = end >= text.length ? "" : String.fromCodePoint(text.codePointAt(end) ?? 0);
  return (!before || !WORD_CHAR.test(before) || ESCAPE_BEFORE.test(text.slice(Math.max(0, start - 2), start))) && (!after || !WORD_CHAR.test(after));
};
/** Every match of `re` that sits on a word boundary, left to right, never overlapping (matchAll's order). */
function* bounded(re: RegExp, text: string): Generator<RegExpExecArray> {
  re.lastIndex = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const end = m.index + m[0].length;
    if (m[0].length && boundedAt(text, m.index, end)) { yield m; re.lastIndex = end; } else re.lastIndex = m.index + ((text.codePointAt(m.index) ?? 0) > 0xffff ? 2 : 1);
  }
}
const occurrences = (text: string, folded: string, name: string, index: number, cache: PatternCache): Candidate[] => {
  if (name.length < 2) return [];
  if (!folded.includes(fold(name).trim())) return [];
  const out: Candidate[] = [];
  const { whole, prefixed } = patternsFor(name, cache);
  for (const m of bounded(whole, text)) out.push({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length, index, prefix: "", spelling: m[1] });
  for (const re of prefixed) for (const m of bounded(re, text)) if (m[2]) out.push({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length, index, prefix: m[1], spelling: m[2] });
  return out;
};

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

/**
 * `uncut` is the same lines before the LINE_MAX cut (uncutMessageLines). A name
 * the cut splits ("Tom Alexand|ra") is then hidden whole: the line the model sees
 * runs to the end of that name, aliased, and nothing further.
 */
export function createFamilyPlanPrivacy(selectedRaw: unknown, othersRaw: unknown, lines: readonly string[], uncut?: readonly string[]): FamilyPlanPrivacy {
  // Main's exact call: the raw selected name, never truncated.
  const single = createRedaction(typeof selectedRaw === "string" ? selectedRaw : undefined);
  const contact = createRedaction(null);
  const norm = (t: string) => t.replace(/\s+/g, " ").trim();
  /** Restored text → the model's own text for it (aliases intact), per request only. */
  const modelText = new Map<string, string>();
  const singlePath: FamilyPlanPrivacy = {
    lines: [...lines],
    prompt: (p) => single.redact(contact.redact(p)) + REDACTION_DIRECTIVE,
    restoreReply: (reply) => {
      // Re-matching a name after restoration misses aliases next to digits or
      // an underscore. Keep the original title for the second provider call.
      const raw = reply as { familyPlanItems?: unknown; items?: unknown } | null;
      const items = raw?.familyPlanItems ?? raw?.items;
      if (Array.isArray(items)) {
        for (const item of items) {
          if (typeof item?.title === "string") modelText.set(norm(single.restore(item.title)), item.title);
        }
      }
      return single.restoreDeep(reply);
    },
    hide: (t) => single.redact(contact.redact(modelText.get(norm(t)) ?? t)),
    household: false,
  };

  // Main hides names of two characters or more; a longer one than the UI allows is left to main's path.
  if (single.childName && single.childName.length > MAX_NAME) return singlePath;
  // A selected name with no letter or digit (a stray "--") is left to main's path.
  if (single.childName && !/[\p{L}\p{N}]/u.test(single.childName)) return singlePath;
  // The selected child keeps letter A even when too short to match (an initial), so a bare [Child] still means them.
  const selected = single.childName || null;
  const listed: string[] = [];
  const haystack = fold((uncut ?? lines).join("\n"));
  for (const raw of Array.isArray(othersRaw) ? othersRaw.slice(0, MAX_LISTED * 4) : []) {
    if (listed.length >= MAX_LISTED) break;
    const n = cleanName(raw);
    if (!n || WORD_NAMES.has(n.toLocaleLowerCase())) continue;
    if ((selected && sameName(selected, n)) || listed.some((o) => sameName(o, n))) continue;
    // A sibling the message never spells builds no patterns.
    if (!haystack.includes(fold(n).trim())) continue;
    listed.push(n);
  }

  // A name is sensitive even in a compiled pattern. Keep patterns with this
  // request and never cache a message line or its folded form across requests.
  const patterns: PatternCache = new Map();
  // Emails and phone numbers first, so a name inside an address never splits it.
  const cutLines = lines.map((l) => contact.redact(l));
  const all = selected ? [selected, ...listed] : listed;
  const isSelected = (i: number) => selected !== null && i === 0;

  /** A sibling candidate that must stay visible (see the contract above). `restored` text keeps the profile spelling hidden. */
  const rejected = (c: Candidate, text: string, spans: Array<[number, number]>, names: readonly string[], restored = false) => {
    if (isSelected(c.index)) return false;
    const name = names[c.index];
    // Text restore wrote back (bound for the output screen): the profile spelling is always hidden,
    // whatever case or holiday shape the model's title gave it.
    if (restored && c.spelling === name) return false;
    if (spans.some(([a, b]) => c.start < b && c.end > a)) return true;
    const token = text.slice(c.start, c.end).toLocaleLowerCase();
    for (let k = 0; k <= c.prefix.length; k++) if (WORD_NAMES.has(token.slice(k)) || (k < c.prefix.length && PREFIXED_WORDS.has(token.slice(k)))) return true;
    return CAPITAL_ONLY.has(name.toLocaleLowerCase()) && !startsUpper(c.spelling);
  };

  /** The candidates `text` keeps, in the contract's order, never overlapping. */
  const nameStart = (c: Candidate) => c.start + c.prefix.length;
  /** `widened` collects the children whose name widened a kept span (they are named there too). */
  const resolve = (text: string, names: readonly string[], restored = false, context = text, widened?: Set<number>): Candidate[] => {
    // A cut line's holidays are read from the words after the cut too ("Victoria D|ay").
    const spans = holidaySpans(context.startsWith(text) ? context : text);
    const folded = fold(text);
    const found = names.flatMap((n, i) => occurrences(text, folded, n, i, patterns)).filter((c) => !rejected(c, text, spans, names, restored));
    const mine = found.filter((c) => isSelected(c.index));
    // Longest name first (a prefixed "ל+נועה אור" over a whole "אור" inside it), then whole before prefixed.
    const theirs = found.filter((c) => !isSelected(c.index)).sort((a, b) => (b.end - nameStart(b)) - (a.end - nameStart(a)) || (a.prefix ? 1 : 0) - (b.prefix ? 1 : 0) || a.prefix.length - b.prefix.length || a.start - b.start);
    const kept: Candidate[] = [];
    const free = (c: Candidate) => kept.every((k) => c.end <= k.start || c.start >= k.end);
    // 1. A sibling's name that contains a selected-name match (compared without their prefixes).
    // Only when it cuts into no other selected match, so every character main hides stays hidden.
    const inside = (s: Candidate, c: Candidate) => nameStart(s) >= nameStart(c) && s.end <= c.end;
    for (const c of theirs) {
      const touching = mine.filter((s) => s.start < c.end && s.end > c.start);
      if (touching.length && touching.every((s) => inside(s, c)) && free(c)) kept.push(c);
    }
    // 2. The selected child, whole before prefixed, longest first (main's matches).
    for (const c of [...mine].sort((a, b) => (a.prefix ? 1 : 0) - (b.prefix ? 1 : 0) || (b.end - b.start) - (a.end - a.start) || a.prefix.length - b.prefix.length || a.start - b.start)) if (free(c)) kept.push(c);
    // 3. The remaining siblings.
    for (const c of theirs) if (free(c)) kept.push(c);
    // A name that only partly overlaps a kept one ("נועה אור|יוסף") widens it, so no word of either stays out.
    kept.sort((a, b) => a.start - b.start);
    for (const c of found) {
      const hit = kept.find((k) => c.start < k.end && c.end > k.start);
      if (!hit || (c.start >= hit.start && c.end <= hit.end)) continue;
      widened?.add(c.index);
      if (c.start < hit.start) { hit.start = c.start; hit.prefix = ""; }
      hit.end = Math.max(hit.end, c.end);
    }
    const merged: Candidate[] = [];
    for (const k of kept) {
      const last = merged[merged.length - 1];
      if (last && k.start < last.end) last.end = Math.max(last.end, k.end);
      else merged.push(k);
    }
    return merged;
  };

  // A line the cut split inside a name runs on to that name's end (whole, so it is
  // hidden whole). The extension is read from the uncut line with the same rules.
  // How far past the cut a name can run: its longest matched form (NFC or NFD) plus a three-letter prefix.
  const reach = Math.max(...all.map((n) => Math.max(n.length, n.normalize("NFC").length, n.normalize("NFD").length))) + 3;
  const commonPrefix = (a: string, b: string) => { let k = 0; while (k < a.length && k < b.length && a[k] === b[k]) k++; return k; };
  /** Per line: the contact-redacted uncut window past the cut (the line itself when it was not cut). */
  const contexts = cutLines.map((cut, n) => {
    const full = uncut?.[n];
    if (typeof full !== "string" || full.length <= lines[n].length || !full.startsWith(lines[n])) return cut;
    // The end of a valid address can be further away than the name window.
    // Mask within the bounded original message before limiting the context.
    return contact.redact(full).slice(0, lines[n].length + Math.max(reach, 40));
  });
  const cleanLines = cutLines.map((cut, n) => {
    const wide = contexts[n];
    if (wide === cut) return cut;
    const at = commonPrefix(cut, wide);
    // An address or number the cut splits ("…Alexa|ndra@…") goes as its whole [email]/[phone] token.
    const token = at < cut.length ? /^\[(?:email|phone)\]/.exec(wide.slice(at)) : null;
    const base = token ? wide.slice(0, at + token[0].length) : cut;
    const ends = resolve(wide, all).filter((c) => c.start < at && c.end > at).map((c) => c.end);
    return ends.length ? wide.slice(0, Math.max(at + (token?.[0].length ?? 0), ...ends)) : base;
  });
  /** Lines whose positions match the parent's own line (no contact redaction): quotes map back exactly. */
  const exact = cleanLines.map((l, n) => cutLines[n] === lines[n] && l.startsWith(lines[n]));

  // Which siblings the message names; only they take a letter (the cap counts them).
  const named = new Set<number>();
  cleanLines.forEach((l, n) => {
    const widened = new Set<number>();
    for (const c of resolve(l, all, false, contexts[n], widened)) if (!isSelected(c.index)) named.add(c.index);
    for (const i of widened) if (!isSelected(i)) named.add(i);
  });
  if (!named.size) {
    // A single child still needs split-token protection and the same spelling
    // rules as siblings, including a Hebrew prefix on a Latin name. Keep the
    // original single-child directive, alias and restoration path.
    const maskSelected = (text: string) => {
      if (!selected) return text;
      const matches = resolve(text, [selected]);
      for (const m of matches.reverse()) {
        text = text.slice(0, m.start) + m.prefix + CHILD_ALIAS + text.slice(m.end);
      }
      return text;
    };
    return {
      ...singlePath,
      lines: cleanLines,
      prompt: (p) => maskSelected(contact.redact(p)) + REDACTION_DIRECTIVE,
      hide: (t) => maskSelected(contact.redact(modelText.get(norm(t)) ?? t)),
    };
  }
  const others = listed.filter((_, k) => named.has(selected ? k + 1 : k)).slice(0, MAX_OTHER_CHILD_NAMES);
  const names = selected ? [selected, ...others] : others;

  type Seen = { line: number; index: number; spelling: string };
  /** Per line: each replaced span, as [aliased start, aliased end, original start, original end]. */
  const segments = new Map<number, Array<[number, number, number, number]>>();
  const alias = (text: string, line: number, seen: Seen[] | null, restored = false): string => {
    let out = "";
    let at = 0;
    const spans: Array<[number, number, number, number]> = [];
    for (const c of resolve(text, names, restored, line > 0 ? contexts[line - 1] : text)) {
      out += text.slice(at, c.start);
      const a0 = out.length;
      out += c.prefix + `[Child ${LETTERS[c.index]}]`;
      spans.push([a0, out.length, c.start, c.end]);
      at = c.end;
      seen?.push({ line, index: c.index, spelling: c.spelling });
    }
    if (seen) segments.set(line, spans);
    return out + text.slice(at);
  };
  /** An offset in a line's aliased text, as an offset in its original text (a replaced span maps to its edge). */
  const toOriginal = (line: number, offset: number, edge: "start" | "end") => {
    let delta = 0;
    for (const [a0, a1, o0, o1] of segments.get(line) ?? []) {
      if (offset <= a0) break;
      if (offset < a1) return edge === "start" ? o0 : o1;
      delta = o1 - a1;
    }
    return offset + delta;
  };
  const seen: Seen[] = [];
  const aliasedLines = cleanLines.map((l, n) => alias(l, n + 1, seen));

  const aliases = names.map((_, i) => `[Child ${LETTERS[i]}]`);
  const directive = `\nPRIVACY: The children are referred to as ${aliases.join(", ")}. Use each token verbatim wherever that child's name belongs. Never invent a name, and never merge, rename or renumber the tokens.`;
  // The prompt is built from the aliased lines. As on main, the selected name is
  // also hidden anywhere else in the prompt; siblings are matched in the lines only.
  const selectedRe = selected && selected.length >= 2 ? new RegExp(`(?:(?<![${WORD}])|(?<=\\\\[nrt]))(${PREFIX}{0,3}?)(${namePattern(selected)})(?![${WORD}])`, "giu") : null;
  const prompt = (built: string) => contact.redact(selectedRe ? built.replace(selectedRe, (_m, prefix: string) => `${prefix}[Child A]`) : built) + directive;

  // For a quote: every spelling the message used for a name on its line, first use first, then the profile name.
  const spellingsFor = (index: number, line: number | null) => {
    const onLine = line !== null ? seen.filter((s) => s.line === line && s.index === index).map((s) => s.spelling) : [];
    return [...new Set([...onLine, names[index]])];
  };
  const seenIndexes = [...new Set(seen.map((s) => s.index))];
  // A bare [Child] is the selected child (the template's own meaning, as on main);
  // with none selected, the one child the message names; otherwise it is lost.
  const bareIndex = selected !== null ? 0 : seenIndexes.length === 1 ? seenIndexes[0] : -1;

  const ALIAS = /\[\s*child\s*([a-z?])?\s*\]/gi;
  /** Restores one string with the k-th spelling of every alias; `lost` when an alias has no child. */
  const restoreWith = (text: string, line: number | null, pick: (options: string[], index: number) => string) => {
    let lost = false;
    const out = text.replace(ALIAS, (m, letter?: string) => {
      const i = letter ? LETTERS.indexOf(letter.toUpperCase()) : bareIndex;
      if (i < 0 || i >= names.length) { lost = true; return m; }
      return pick(spellingsFor(i, line), i);
    });
    return { text: out, lost };
  };
  const restoreValue = (value: unknown, line: number | null, key?: string): { value: unknown; lost: boolean } => {
    if (typeof value === "string") {
      // Every field but a quote gets the profile name back, as on main.
      const first = restoreWith(value, line, (o, i) => (key === "quote" ? o[0] : names[i]));
      // A quote must be found in its source line. First the exact span: the quote as
      // the model copied it from the aliased line, mapped back to the parent's words.
      if (key === "quote" && line !== null && !first.lost) {
        const source = lines[line - 1] ?? "";
        const aliased = aliasedLines[line - 1] ?? "";
        const at = value ? aliased.indexOf(value) : -1;
        if (at >= 0 && exact[line - 1]) {
          // A name the cut split is clipped back to the parent's line.
          const span = source.slice(toOriginal(line, at, "start"), Math.min(source.length, toOriginal(line, at + value.length, "end")));
          if (span) return { value: span, lost: false };
        }
        if (!source.includes(first.text)) {
          for (let k = 1; k < 4; k++) {
            const alt = restoreWith(value, line, (o) => o[Math.min(k, o.length - 1)]);
            if (source.includes(alt.text)) return { value: alt.text, lost: false };
          }
        }
      }
      return { value: first.text, lost: first.lost };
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
        const r = restoreValue(v, line, k);
        lost ||= r.lost;
        // A title that fit with the alias may outgrow the limit once a long name is back: clip it at a word.
        out[k] = k === "title" && typeof v === "string" && v.length <= TITLE_MAX && typeof r.value === "string" && r.value.length > TITLE_MAX ? clipTitle(r.value) : r.value;
        // What the model wrote, aliases intact: the output screen reads this, not a re-match of the names.
        if (k !== "quote" && typeof v === "string" && typeof out[k] === "string" && !r.lost) modelText.set(norm(out[k] as string), v);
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
  let trailingRes: Array<{ i: number; re: RegExp }> | null = null;
  const trailing = () => (trailingRes ??= names.flatMap((n, i) => {
    const words = n.split(/\s+/u);
    return words.slice(1).map((_, k) => ({ i, re: new RegExp(`(?<![${WORD}])(${PREFIX}{0,3}?)${namePattern(words.slice(0, words.length - 1 - k).join(" "))}\\s*$`, "iu") }));
  }));
  // Text restore wrote is screened as the model wrote it; any other text is re-matched.
  const hide = (text: string) => contact.redact(modelText.get(norm(text)) ?? trailing().reduce((t, { i, re }) => t.replace(re, (_m, prefix: string) => `${prefix}[Child ${LETTERS[i]}]`), alias(text, 0, null, true)));

  return { lines: aliasedLines, prompt, restoreReply, hide, household: true };
}
