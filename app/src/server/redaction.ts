/**
 * CMP/SEC: PII redaction before model calls (WAF backlog P0).
 *
 * The child's name (and incidental contact PII typed by the parent) must never
 * leave the trust boundary toward the LLM. Every AI endpoint builds its prompt
 * normally, then passes it through `redact()` at the model-call seam; model
 * output is passed through `restore()` / `restoreDeep()` before it reaches the
 * client or any store, so the product still reads fully personalized.
 *
 * The model is told the hero is called [Child] and asked to use that token
 * verbatim — substitution back to the real name is exact and lossless.
 */

import { maskPhones } from "../lib/noteOcr/normalise.js";

export const CHILD_ALIAS = "[Child]";

/** Matches the alias case-insensitively and tolerant of model spacing drift. */
const ALIAS_RESTORE = /\[\s*child\s*\]/gi;

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// Conservative phone matcher: international/long digit runs with separators,
// 9+ digits total, so ages, durations, and counts are never touched.
const PHONE = /(?:\+?\d[\d\s().-]{7,}\d)/g;

/**
 * A date written with dots, slashes or hyphens (14.06, 14.06.2026, 14/6/26,
 * 14-06-2026, 2026-06-14). Main's PHONE run can swallow one with the hour
 * after it ("14.06.2026 10" of "14.06.2026 10:30").
 */
const DATE_TOKEN = /((?<!\d)(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}-\d{1,2}-\d{2,4}|\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?)(?!\d))/;

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const countDigits = (s: string) => (s.match(/\d/g) || []).length;

/** Main's phone masking: a 9+ digit run with separators becomes [phone]. */
const maskLongDigitRuns = (text: string) => text.replace(PHONE, (m) => (countDigits(m) >= 9 ? "[phone]" : m));

/**
 * A DATE_TOKEN match inside a PHONE run counts as a date only when it stands
 * apart (no digit and separator just before it, no separator and digit
 * just after it, so a slice of a
 * dotted phone such as 054.123.45.67 or 06.12.34.56.78 is never one) and has a
 * plausible day and month.
 */
const DATE_TOKEN_ALL = new RegExp(DATE_TOKEN.source, "g");
const plausibleDate = (token: string) => {
  const parts = token.split(/[./-]/).map(Number);
  if (/^\d{4}-/.test(token)) return parts[1] >= 1 && parts[1] <= 12 && parts[2] >= 1 && parts[2] <= 31;
  const [a, b] = parts;
  return a >= 1 && b >= 1 && a <= 31 && b <= 31 && (a <= 12 || b <= 12);
};
/**
 * An unspaced date range: "14.06-16.06.2026", "01.06.2026-05.06.2026",
 * "10-12.06.2026" (a day range in one month). Both ends must be plausible
 * dates (a bare day 1–31 on the left), and nothing dotted or hyphenated runs
 * on either side, so a dotted phone is never one.
 */
const DAY_MONTH = "\\d{1,2}[./]\\d{1,2}(?:[./]\\d{2,4})?";
const DATE_RANGE_ALL = new RegExp(`(?<![\\d./-])(${DAY_MONTH}|\\d{1,2})-(${DAY_MONTH})(?![\\d./-])`, "g");
const plausibleRange = (left: string, right: string) =>
  plausibleDate(right) && (/[./]/.test(left) ? plausibleDate(left) : Number(left) >= 1 && Number(left) <= 31);
/** A time written H.MM (hour 0–23, minute 00–59) standing apart, as a photographed chat stamp reads ("12.03.2026 18.43"). */
const DOTTED_TIME_ALL = /(?<![\d./-])(?:[01]?\d|2[0-3])\.[0-5]\d(?![\d./-])/g;
const maskRunKeepingDates = (run: string, offset = 0, source = "") => {
  const mainRule = countDigits(run) >= 9 ? "[phone]" : run;
  let dates = 0;
  const withoutRanges = run.replace(DATE_RANGE_ALL, (m, left: string, right: string) => {
    if (!plausibleRange(left, right)) return m;
    dates += 2;
    return " ".repeat(m.length);
  });
  let rest = "";
  let last = 0;
  for (const m of withoutRanges.matchAll(DATE_TOKEN_ALL)) {
    const start = m.index ?? 0;
    const end = start + m[0].length;
    if (/\d[./-]$/.test(withoutRanges.slice(0, start)) || /^[./-]\d/.test(withoutRanges.slice(end)) || !plausibleDate(m[0])) continue;
    rest += withoutRanges.slice(last, start) + " ";
    last = end;
    dates += 1;
  }
  if (!dates) return mainRule;
  rest += withoutRanges.slice(last);
  // A time beside a date is part of it: a dotted H.MM ("12.03.2026 18.43"),
  // and the minutes of an H:MM the run starts in ("30 15.06.2026 11" of
  // "10:30 15.06.2026 11:30": PHONE never spans a colon).
  rest = rest.replace(DOTTED_TIME_ALL, " ");
  if (/\d:$/.test(source.slice(Math.max(0, offset - 3), offset))) rest = rest.replace(/^([0-5]\d)(?!\d)/, "  ");
  // What is left beside the dates may only be an hour or two ("14.06.2026 10"
  // of "14.06.2026 10:30"); anything more is main's rule on the whole run.
  const groups: string[] = rest.match(/\d+/g) ?? [];
  if (groups.some((g) => g.length > 2) || countDigits(rest) > 2 * dates) return mainRule;
  return run;
};

/**
 * H05: the family-plan extract's contact masking. A phone-shaped run (from a
 * 0 or +, maskPhones in lib/noteOcr/normalise) is masked first; then main's
 * rule masks every other 9+ digit run, except a run that is only dates and
 * their hours (maskRunKeepingDates), so "14.06.2026 10:30" or
 * "2026-06-14 08:30" reach the model as dates, while a dotted phone
 * ("06.12.34.56.78") or a phone beside a date is masked as main masks it.
 */
const maskContactsKeepingDates = (text: string) =>
  maskPhones(text.replace(EMAIL, "[email]"), "[phone]").replace(PHONE, maskRunKeepingDates);

export type RedactionContext = {
  /** Scrub PII from text that is about to be sent to a model. */
  redact: (text: string) => string;
  /** Put the child's real name back into model output text. */
  restore: (text: string) => string;
  /** Recursively restore every string field of a parsed model response. */
  restoreDeep: <T>(value: T) => T;
  /** Incremental restorer for token streams (handles aliases split across chunks). */
  createStreamRestorer: () => { push: (chunk: string) => string; flush: () => string };
  childName: string | null;
};

/** The child-name regex createRedaction uses (null for a name under two characters). */
const childNameRegExp = (name: string) => {
  // Single-character "names" would shred ordinary words; skip them.
  // JavaScript's \\b is ASCII-oriented and never bounds a Hebrew name.
  // Keep Unicode letters/marks/numbers inside words. Hebrew prepositions and
  // conjunctions attach to names (למאיה, ולמאיה, ושלמאיה); preserve the prefix
  // outside the alias so restoring the response also preserves the grammar.
  const prefix = /^[\u05d0-\u05ea]/u.test(name) ? "([ובכלמשה]{0,3})" : "()";
  return name.length >= 2
    ? new RegExp(`(?:(?<![\\p{L}\\p{M}\\p{N}_])|(?<=\\\\[nrt]))${prefix}${escapeRegExp(name)}(?![\\p{L}\\p{M}\\p{N}_])`, "giu")
    : null;
};

/**
 * Only the named child's literal name becomes [Child], exactly as
 * createRedaction does, with no contact masking. The family-plan extract
 * applies it to its whole prompt (Arbor's own instructions included, as main
 * did), after the household redaction has run on the message lines only.
 */
export const redactChildNameOnly = (text: string, childName?: string | null) => {
  const nameRe = childNameRegExp((childName || "").trim());
  return text && nameRe ? text.replace(nameRe, (_match, attachedPrefix: string) => attachedPrefix + CHILD_ALIAS) : text;
};

export const createRedaction = (childName?: string | null): RedactionContext => {
  const name = (childName || "").trim();
  const nameRe = childNameRegExp(name);

  const redact = (text: string) => {
    if (!text) return text;
    let out = text;
    if (nameRe) out = out.replace(nameRe, (_match, attachedPrefix: string) => attachedPrefix + CHILD_ALIAS);
    out = out.replace(EMAIL, "[email]");
    return maskLongDigitRuns(out);
  };

  const restore = (text: string) => {
    if (!text || !name) return text;
    return text.replace(ALIAS_RESTORE, name);
  };

  const restoreDeep = <T,>(value: T): T => {
    if (typeof value === "string") return restore(value) as unknown as T;
    if (Array.isArray(value)) return value.map((v) => restoreDeep(v)) as unknown as T;
    if (value && typeof value === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = restoreDeep(v);
      return out as unknown as T;
    }
    return value;
  };

  // For SSE token streams: hold back a tail as long as the alias so a token like
  // "[Chi" + "ld]" split across chunks is still restored before it is emitted.
  const createStreamRestorer = () => {
    let carry = "";
    const HOLD = CHILD_ALIAS.length;
    return {
      push(chunk: string) {
        const text = carry + (chunk || "");
        const restored = restore(text);
        // Only hold back if the tail could be the start of an alias.
        const tail = restored.slice(-HOLD);
        const openBracket = tail.lastIndexOf("[");
        if (openBracket !== -1 && !tail.slice(openBracket).includes("]")) {
          carry = restored.slice(restored.length - (HOLD - openBracket));
          return restored.slice(0, restored.length - (HOLD - openBracket));
        }
        carry = "";
        return restored;
      },
      flush() {
        const rest = restore(carry);
        carry = "";
        return rest;
      },
    };
  };

  return { redact, restore, restoreDeep, createStreamRestorer, childName: name || null };
};

/**
 * Directive appended to redacted prompts so the model keeps the alias verbatim
 * (it is restored server-side after generation).
 */
export const REDACTION_DIRECTIVE =
  `\nPRIVACY: The child is referred to as ${CHILD_ALIAS}. Use the token ${CHILD_ALIAS} verbatim wherever the child's name belongs — never invent a name.`;

/** The word bounds and Hebrew prefixes createRedaction uses, around an alternation of names. */
const BEFORE_NAME = "(?:(?<![\\p{L}\\p{M}\\p{N}_])|(?<=\\\\[nrt]))";
const AFTER_NAME = "(?![\\p{L}\\p{M}\\p{N}_])";
const HEBREW_START = /^[א-ת]/u;

/** One household child: its stored name and, for a Hebrew-named child, the English spelling the parent typed (B-KID-168). */
export type HouseholdChildName = string | { name?: string | null; nameLatin?: string | null } | null | undefined;

/** Surname and other single-word forms shorter than this are not redacted on their own (they would shred ordinary words). */
const MIN_SOLO_FORM = 2;
/**
 * Bounds on what one request can make the redaction do: a name is at most
 * this many characters and words (the forms derived from the client's
 * childName, which is also kept whole as one literal form, and every stored
 * name, Latin spelling and parent name, which come from client-written
 * documents), and at most this many household entries are read.
 */
export const REDACTION_NAME_MAX_CHARS = 60;
export const REDACTION_NAME_MAX_WORDS = 4;
const MAX_HOUSEHOLD_ENTRIES = 16;
const MAX_FAMILY_NAMES = 4;

const tidy = (raw: string | null | undefined) => {
  const words = (typeof raw === "string" ? raw : "").trim().split(/\s+/).filter(Boolean).slice(0, REDACTION_NAME_MAX_WORDS);
  return words.join(" ").slice(0, REDACTION_NAME_MAX_CHARS).trim();
};

/**
 * Single words that are also dates. A note must keep them as dates ("14 June",
 * "ביום שני", "במאי"), so a sibling called June or שני is redacted only
 * where the word clearly names a person (calendarIsPerson); the named child always is.
 * Lower case; Hebrew without niqqud.
 */
const CALENDAR_WORDS = new Set([
  "january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december",
  "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec",
  "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
  "mon", "tue", "tues", "wed", "thu", "thur", "thurs", "fri", "sat", "sun",
  "ינואר", "פברואר", "מרץ", "מרס", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר",
  "תשרי", "חשוון", "חשון", "מרחשוון", "כסלו", "כסליו", "טבת", "שבט", "אדר", "ניסן", "אייר", "איר", "סיוון", "סיון", "תמוז", "אב", "אלול",
  "ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת", "יום",
]);
const HEBREW_WEEKDAYS = new Set(["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת", "יום"]);
/**
 * Names (or surnames) that are also everyday words. A child's name is always
 * redacted, Hebrew ones included (יעל, רון, אור are among the commonest Israeli
 * names; "פנס אור" becomes "פנס [Child 2]" and is restored in the draft); a
 * sibling's English one only when written with a capital ("Rose", not "rose").
 * A surname alone follows the same capital rule in English and is kept in
 * Hebrew ("שלום", "טוב" would shred the note).
 */
const COMMON_WORDS = new Set([
  "hope", "joy", "grace", "faith", "will", "bill", "mark", "pat", "art", "rose", "lily", "ivy", "summer", "autumn", "winter", "dawn",
  "sky", "river", "honey", "max", "page", "rich", "frank", "earnest", "chase", "hunter", "brown", "white", "black", "green",
  "young", "king", "hill", "wood", "bell", "price", "rice", "long", "little", "short",
  "אור", "טל", "גל", "חן", "שי", "ים", "דור", "עדן", "שקד", "אביב", "שחר", "נוי", "הדר", "שירה", "גיל", "רז", "אגם", "לב", "רון",
  "ברק", "אלון", "פרי", "שמש", "דגן", "זהב", "שלום", "טוב", "גבע", "הר", "כרמל", "ענבר", "נגה", "יעל", "צור", "אילן",
  "לי", "אלה",
]);
/**
 * How a form is redacted: always (the named child's, and multi-word); only when written with a capital
 * (an English everyday word); only where it clearly names a person (calendarIsPerson: a
 * month or weekday); or not on its own (a Hebrew everyday-word surname).
 */
type SoloRule = "always" | "capital" | "calendar" | "never";
/**
 * Short English function words a sibling's or surname's Latin form can share
 * ("Or" for אור, "Do", "Day", "An"): redacted only with a capital, like an
 * everyday word, so "Monday or Tuesday" and "sports day" keep their meaning.
 * am/pm are times and never redacted as a sibling or surname. The named child
 * is always redacted (soloRule).
 */
const FUNCTION_WORDS = new Set([
  "or", "and", "do", "an", "a", "to", "on", "by", "in", "of", "at", "as", "is", "it", "be", "if", "no", "so", "up", "us", "we",
  "me", "my", "he", "go", "day", "days", "date", "the", "for", "not", "all", "but", "can", "may", "bar", "per", "via", "hi", "ok",
]);
const TIME_WORDS = new Set(["am", "pm", "noon"]);
type FormKind = "named" | "sibling" | "surname";
const soloRule = (form: string, kind: FormKind): SoloRule => {
  // The named child is redacted in every case and spelling, as createRedaction does.
  if (kind === "named" || form.includes(" ")) return "always";
  const key = form.toLocaleLowerCase();
  const hebrew = HEBREW_START.test(form);
  if (!hebrew && TIME_WORDS.has(key)) return "never";
  if (CALENDAR_WORDS.has(key)) return "calendar";
  if (!hebrew && FUNCTION_WORDS.has(key)) return "capital";
  if (COMMON_WORDS.has(key)) {
    if (hebrew) return kind === "surname" ? "never" : "always";
    return "capital";
  }
  return "always";
};

const CALENDAR_ALT = [...CALENDAR_WORDS].sort((x, y) => y.length - x.length).join("|");
/** A word before an English month or weekday that makes it a date ("on Friday", "in June", "through August", "the 14th of June"). */
const EN_DATE_BEFORE = /(?:\p{N}(?:st|nd|rd|th)?|(?<![\p{L}\p{M}\p{N}_])(?:on|by|in|of|until|till|through|thru|to|from|before|after|between|since|during|next|last|this|every|mid|early|late))[\s,.\-–/]*$/iu;
/** "יום שני", "ביום שני", "בימים שני", "סוף יוני", "ראש חודש סיון", "14 במאי": a day, month or number word before a Hebrew calendar word. */
const HE_DATE_BEFORE = /(?:\p{N}|(?<![\p{L}\p{M}\p{N}_])[ובלמה]{0,2}(?:יום|ימי|ימים|סוף|תחילת|אמצע|חודש|עד))[\s,.\-–/]*$/u;
/** Another month or weekday just before ("Mondays and Wednesdays, April", "ראשון ושני"). */
const CALENDAR_BEFORE = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}_])[ובלמה]{0,2}(${CALENDAR_ALT})s?[\\s,]*(?:(?:and|or|&|to|through|-|–)[\\s,]*)?$`, "iu");
/** Another month or weekday, or a range word, just after ("April to June", "שני ורביעי", "שני הבא", "August holidays"). */
const CALENDAR_AFTER = new RegExp(`^[\\s,]*(?:(?:(?:and|or|&|to|through|until|till|-|–)[\\s]*|ו)?(${CALENDAR_ALT})s?(?![\\p{L}\\p{M}])|(?:הבא|הבאה|הקרוב|הקרובה|שעבר|האחרון|holidays?|break|vacation|term|half-term|camp)(?![\\p{L}\\p{M}]))`, "iu");
/** A number right after ("June 14", "May 2026", "מאי 2026"). */
const DATE_AFTER = /^[\s,.\-–/]*\p{N}/u;
/**
 * True when a calendar word that is also a household name stands as a date,
 * so it is kept: next to a number, after on/by/in/of/through/to (and the
 * like) in English; after יום/ימים/ימי/סוף/תחילת/חודש/עד, with ב attached
 * ("בשבת", "במאי"), a month with ל or מ attached ("ליוני", "ממאי"), or with ה
 * attached ("השני", an ordinal) in Hebrew; in a list or range of months or
 * weekdays ("Mondays and Wednesdays, April to June", "ראשון ושני", "שני
 * ורביעי"); before "הבא"/"holidays" (and the like). An English one in lower
 * case ("may", "march") is a word, not a name. Anything else is the child
 * ("June's hat", "June will bring", "MAY", "לשני"). The named child is always
 * redacted (soloRule), so this only ever keeps a sibling's or surname's word.
 */
const calendarIsDate = (source: string, start: number, end: number, word: string, attached: string) => {
  const before = source.slice(Math.max(0, start - 24), start);
  const after = source.slice(end, end + 24);
  // A neighbouring month or weekday counts only when it is another word ("MAY and May" is the name twice).
  const other = (m: RegExpMatchArray | null) => !!m && (!m[1] || m[1].toLocaleLowerCase() !== word.toLocaleLowerCase());
  if (DATE_AFTER.test(after) || other(after.match(CALENDAR_AFTER)) || other(before.match(CALENDAR_BEFORE))) return true;
  if (!HEBREW_START.test(word)) {
    if (word[0] === word[0].toLocaleLowerCase()) return true;
    return EN_DATE_BEFORE.test(before);
  }
  if (/[בה]/u.test(attached)) return true;
  if (/[למ]$/u.test(attached) && !HEBREW_WEEKDAYS.has(word)) return true;
  return HE_DATE_BEFORE.test(before);
};

/** "June's", "June will", "June can": an English person cue after the word ("is", "has" are left out: "June is a busy month"). */
const EN_PERSON_AFTER = /^(?:['’]s(?![\p{L}\p{M}\p{N}_])|\s+(?:will|won't|can|can't|cannot|could|would|should|must|wants|needs|brings|bring|took|takes|said|says|likes|loves|family)(?![\p{L}\p{M}\p{N}_]))/iu;
/** "Thanks to June", "parents of"… are too close to dates; only "the … family" and "Mrs/Mr/Ms" precede a person. */
const EN_PERSON_BEFORE = /(?<![\p{L}\p{M}\p{N}_])(?:mrs|mr|ms|miss)\.?\s+$/iu;
/** "שני תביא", "של שני", "משפחת אדר": a Hebrew person cue (a following verb, or של / משפחת just before). */
const HE_PERSON_AFTER = /^\s+(?:תביא|יביא|תבוא|יבוא|תגיע|יגיע|צריכה|צריך|רוצה|הביאה|הביא|אמרה|אמר|חולה)(?![\p{L}\p{M}\p{N}_])/u;
const HE_PERSON_BEFORE = /(?<![\p{L}\p{M}\p{N}_])(?:של|משפחת)\s+$/u;
/**
 * True only when a sibling's or surname's word that is also a month or
 * weekday clearly names a person, so it is redacted: a possessive or a
 * following verb ("June's hat", "June will bring", "שני תביא"), "Mrs"
 * before it or "family" after it ("the March family", "משפחת אדר", "של
 * שני"), and never where it stands as a date (calendarIsDate). Everything
 * else keeps the word, as main did (it redacted the named child only), so a
 * date the parent needs is never lost ("אסיפה: שני בשעה 18:00", "בט״ו
 * אדר", "Sports day — June.", "March trip forms", "Swimming May/June").
 * A Hebrew word counts only bare or with ו attached ("ולשני" stays).
 */
const calendarIsPerson = (source: string, start: number, end: number, word: string, attached: string) => {
  const before = source.slice(Math.max(0, start - 24), start);
  const after = source.slice(end, end + 24);
  if (HEBREW_START.test(word)) {
    if (!/^ו?$/u.test(attached)) return false;
    if (!HE_PERSON_AFTER.test(after) && !HE_PERSON_BEFORE.test(before)) return false;
  } else {
    if (word[0] === word[0].toLocaleLowerCase()) return false;
    if (!EN_PERSON_AFTER.test(after) && !EN_PERSON_BEFORE.test(before)) return false;
  }
  return !calendarIsDate(source, start, end, word, attached);
};

/**
 * A prefix letter attached to a sibling's or surname's Hebrew form: any
 * (up to three) for a name of three or more letters that is not an
 * everyday word; only ו ("and") for a short or everyday-word name, so
 * "מבחן", "בטל", "בלי", "שלי", "מים", "כדור", "שרון" are never read as
 * a prefix plus חן, טל, לי, ים, דור, רון. The named child keeps every
 * prefix, as createRedaction does.
 */
const siblingPrefixOk = (form: string, attached: string) =>
  !attached || attached === "ו" || ([...form].length >= 3 && !COMMON_WORDS.has(form));

/**
 * The forms a note may use for one stored name: the whole name, its first
 * word, every run of two or more adjacent words ("Maya Rose", "Rose Example")
 * and first + last ("Maya Example" for "Maya Rose Example"). The name is at
 * most REDACTION_NAME_MAX_WORDS words, so this is at most a handful of forms.
 */
const childForms = (full: string): string[] => {
  const words = full.split(" ");
  const forms = [full, words[0]];
  for (let i = 0; i < words.length; i++) for (let j = i + 2; j <= words.length; j++) forms.push(words.slice(i, j).join(" "));
  if (words.length > 2) forms.push(`${words[0]} ${words[words.length - 1]}`);
  return [...new Set(forms)].filter((f) => f.length >= MIN_SOLO_FORM);
};

/** The last word of a multi-word name, as a family surname (none for a one-word name). */
const surnameOf = (raw: string | null | undefined) => {
  const words = tidy(raw).split(" ");
  const last = words.length > 1 ? words[words.length - 1] : "";
  return last.length >= MIN_SOLO_FORM ? last : "";
};

/**
 * H05 S7: the family-plan extract reads a whole household's message (a photo
 * of a school note names siblings too), so every household child is redacted,
 * not only the one the client named. Each CHILD gets one alias covering every
 * form of its stored name and of its Latin spelling (childForms: the whole
 * name, its first word, adjacent-word runs and first + last), so "Maya Example",
 * "Maya Rose", "Maya" and "Noa" for "נועה" all become that child's alias. The
 * named child (or, with none, the first listed) is [Child]; each other child is
 * [Child 2], [Child 3]… A surname standing alone ("the Example family",
 * "משפחת כהן") becomes [Family] ([Family 2]… for a second surname): the last
 * word of each multi-word child name, plus `familyNames` (the signed-in
 * parent's own name, whose last word is the family surname when the household
 * stores first names only). Every form goes into ONE regular expression,
 * longest first, so "Maya Example" goes whole before "Maya" or "Example" can
 * split it. The named child is redacted in every case and spelling, as
 * createRedaction does, its whole client name included (never capped). A
 * sibling's or surname's one-word form that is also a month or weekday is
 * redacted only where it clearly names a person (calendarIsPerson: "June's
 * hat", "June will bring", "שני תביא") and kept everywhere else, as main
 * kept it, so a date is never lost. A sibling's name that is also an
 * everyday word is redacted (a Hebrew one always, bare or after ו only;
 * siblingPrefixOk; an English one with a capital: "Rose", not "rose"); soloRule.
 * Household entries are merged only into the client's child (an exact name or
 * Latin spelling, or the one entry that has the client's name as a form),
 * never with each other; a form two children share becomes a neutral [Name]
 * restored as written. Derived forms are capped (REDACTION_NAME_MAX_CHARS /
 * _WORDS) and so are the entries. Restoring gives the named child the name the
 * client sent, each other child its first name (its stored name when that
 * first name is shared) and each [Family] its surname. Contacts are masked
 * keeping dates (maskContactsKeepingDates). Forms shorter than two characters
 * are skipped, as in createRedaction. Pure.
 */
export const createHouseholdRedaction = (
  childName: string | null | undefined,
  householdNames: readonly HouseholdChildName[] = [],
  familyNames: readonly (string | null | undefined)[] = [],
): RedactionContext => {
  type Child = { forms: string[]; keys: Set<string>; restoreAs: string; fullName: string };
  const children: Child[] = [];
  const surnames: string[] = [];
  const addSurname = (raw: string | null | undefined) => {
    const s = surnameOf(raw);
    if (s && !surnames.some((x) => x.toLocaleLowerCase() === s.toLocaleLowerCase())) surnames.push(s);
  };
  const lower = (s: string) => s.toLocaleLowerCase();
  const householdEntries = householdNames.slice(0, MAX_HOUSEHOLD_ENTRIES).map((entry) => {
    const names = typeof entry === "string" ? [tidy(entry)] : entry && typeof entry === "object" ? [tidy(entry.name), tidy(entry.nameLatin)] : [];
    const kept = names.filter((n) => n.length >= MIN_SOLO_FORM);
    return { names: kept, forms: [...new Set(kept.flatMap(childForms))] };
  }).filter((e) => e.names.length);
  // The client's whole name, whitespace-normalised and uncapped (createRedaction
  // redacts all of it), is one form; the capped name gives the sub-forms.
  const client = (typeof childName === "string" ? childName : "").trim().split(/\s+/).filter(Boolean).join(" ");
  const addChild = (names: string[], forms: string[], restoreAs: string) => {
    for (const n of names) addSurname(n);
    children.push({ forms, keys: new Set(forms.map(lower)), restoreAs, fullName: names[0] });
  };
  let siblings = householdEntries;
  if (client.length >= MIN_SOLO_FORM) {
    const clientForms = [...new Set([client, ...childForms(tidy(client))])];
    // The client's child is the household entry whose name or Latin spelling
    // IS the client's name ("Noa" for נועה / Noa), else the one entry that has
    // it as a form ("Maya" for "Maya Example"). Two entries that both have it
    // ("Mary" for "Mary Ann" and "Mary Kate") are left apart. Household
    // entries are never merged with each other.
    // (Stored names are capped, so the capped client name is compared too.)
    const clientKeys = new Set([lower(client), lower(tidy(client))]);
    const exact = householdEntries.filter((e) => e.names.some((n) => clientKeys.has(lower(n))));
    const partial = householdEntries.filter((e) => !exact.includes(e) && e.forms.some((f) => clientKeys.has(lower(f))));
    const merged = exact.length ? exact.concat(partial.length === 1 ? partial : []) : partial.length === 1 ? partial : [];
    siblings = householdEntries.filter((e) => !merged.includes(e));
    addChild([client, ...merged.flatMap((e) => e.names)], [...new Set([...clientForms, ...merged.flatMap((e) => e.forms)])], client);
  }
  for (const e of siblings) addChild(e.names, e.forms, children.length === 0 ? e.names[0] : e.names[0].split(" ")[0]);
  // A form two children share ("Rose Example" for Maya Rose Example and Lily
  // Rose Example, "Mary" for Mary Ann and Mary Kate) is redacted to a neutral
  // [Name] alias that restores to the form itself, never to one child's name.
  const owners = new Map<string, number>();
  for (const c of children) for (const k of c.keys) owners.set(k, (owners.get(k) ?? 0) + 1);
  // A sibling is restored as its first name unless another child shares it
  // ("Mary" for Mary Kate beside Mary Ann): then as its stored name.
  children.forEach((c, i) => {
    if (i > 0 && (owners.get(lower(c.restoreAs)) ?? 0) > 1) c.restoreAs = c.fullName;
  });
  const shared: { form: string; namedOwns: boolean }[] = [];
  children.forEach((c, i) => {
    c.forms = c.forms.filter((f) => {
      if ((owners.get(lower(f)) ?? 0) < 2) return true;
      const s = shared.find((x) => lower(x.form) === lower(f));
      if (s) s.namedOwns ||= i === 0 && client.length >= MIN_SOLO_FORM;
      else shared.push({ form: f, namedOwns: i === 0 && client.length >= MIN_SOLO_FORM });
      return false;
    });
  });
  for (const n of familyNames.slice(0, MAX_FAMILY_NAMES)) addSurname(n);
  // A child's own name form wins over a surname with the same spelling.
  const familyForms = surnames.filter((s) => !owners.has(lower(s)));
  const named = children[0]?.restoreAs ?? null;
  const base = createRedaction(named);
  if (children.length === 0 && familyForms.length === 0) return base;
  const nameAlias = (i: number) => (i === 0 ? "[Name]" : `[Name ${i + 1}]`);
  const familyAlias = (i: number) => (i === 0 ? "[Family]" : `[Family ${i + 1}]`);
  type Form = { form: string; alias: string; rule: SoloRule; kind: FormKind };
  const byKey = new Map<string, Form>();
  for (const f of [
    ...children.flatMap((c, i) => c.forms.map((form) => ({ form, alias: i === 0 ? CHILD_ALIAS : `[Child ${i + 1}]`, kind: (i === 0 ? "named" : "sibling") as FormKind }))),
    ...shared.map((s, i) => ({ form: s.form, alias: nameAlias(i), kind: (s.namedOwns ? "named" : "sibling") as FormKind })),
    ...familyForms.map((form, i) => ({ form, alias: familyAlias(i), kind: "surname" as FormKind })),
  ]) {
    const key = f.form.toLocaleLowerCase();
    const rule = soloRule(f.form, f.kind);
    // The first alias to claim a spelling keeps it (children before surnames).
    if (rule !== "never" && !byKey.has(key)) byKey.set(key, { form: f.form, alias: f.alias, rule, kind: f.kind });
  }
  const forms = [...byKey.values()].sort((a, b) => b.form.length - a.form.length);
  const alt = (list: Form[]) => list.map((f) => escapeRegExp(f.form)).join("|");
  const hebrew = forms.filter((f) => HEBREW_START.test(f.form));
  const other = forms.filter((f) => !HEBREW_START.test(f.form));
  const branches = [
    ...(hebrew.length ? [`(?<prefix>[ובכלמשה]{0,3})(?<hebrew>${alt(hebrew)})`] : []),
    ...(other.length ? [`(?<other>${alt(other)})`] : []),
  ];
  const re = branches.length ? new RegExp(`${BEFORE_NAME}(?:${branches.join("|")})${AFTER_NAME}`, "giu") : null;
  const lookup = (m: string) => byKey.get(m.toLocaleLowerCase()) ?? forms.find((f) => f.form.localeCompare(m, undefined, { sensitivity: "accent" }) === 0);
  const backs = [
    ...children.slice(1).map((c, i) => ({ name: c.restoreAs, re: new RegExp(`\\[\\s*child\\s*${i + 2}\\s*\\]`, "gi") })),
    ...shared.map((s, i) => ({ name: s.form, re: new RegExp(i === 0 ? "\\[\\s*name\\s*\\]" : `\\[\\s*name\\s*${i + 1}\\s*\\]`, "gi") })),
    ...familyForms.map((name, i) => ({ name, re: new RegExp(i === 0 ? "\\[\\s*family\\s*\\]" : `\\[\\s*family\\s*${i + 1}\\s*\\]`, "gi") })),
  ];
  const redact = (text: string) => {
    if (!text) return text;
    // Emails go first: a name swapped inside an address ("dana.[Family]@…")
    // would no longer look like one and the rest of it would reach the model.
    const unmailed = text.replace(EMAIL, "[email]");
    const out = re
      ? unmailed.replace(re, (match: string, ...args: unknown[]) => {
        const g = args[args.length - 1] as { prefix?: string; hebrew?: string; other?: string };
        const offset = args[args.length - 3] as number;
        const source = args[args.length - 2] as string;
        const attached = g.prefix ?? "";
        const word = g.hebrew ?? g.other ?? "";
        const f = lookup(word);
        if (!f) return match;
        if (f.rule === "capital" && word[0] === word[0].toLocaleLowerCase()) return match;
        if (f.kind !== "named" && g.hebrew && !siblingPrefixOk(f.form, attached)) return match;
        if (f.rule === "calendar" && !calendarIsPerson(source, offset, offset + match.length, word, attached)) return match;
        return attached + f.alias;
      })
      : unmailed;
    return maskContactsKeepingDates(out);
  };
  const restore = (text: string) => {
    if (!text) return text;
    let out = text;
    for (const b of backs) out = out.replace(b.re, b.name);
    return base.restore(out);
  };
  const restoreDeep = <T,>(value: T): T => {
    if (typeof value === "string") return restore(value) as unknown as T;
    if (Array.isArray(value)) return value.map((v) => restoreDeep(v)) as unknown as T;
    if (value && typeof value === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = restoreDeep(v);
      return out as unknown as T;
    }
    return value;
  };
  return {
    redact,
    restore,
    restoreDeep,
    // Not used by the extract route (JSON, not a stream); the named child only.
    createStreamRestorer: base.createStreamRestorer,
    childName: named,
  };
};
