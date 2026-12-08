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

export const CHILD_ALIAS = "[Child]";

/** Matches the alias case-insensitively and tolerant of model spacing drift. */
const ALIAS_RESTORE = /\[\s*child\s*\]/gi;

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// Conservative phone matcher: international/long digit runs with separators,
// 9+ digits total, so ages, durations, and counts are never touched.
const PHONE = /(?:\+?\d[\d\s().-]{7,}\d)/g;

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const countDigits = (s: string) => (s.match(/\d/g) || []).length;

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

export const createRedaction = (childName?: string | null): RedactionContext => {
  const name = (childName || "").trim();
  // Single-character "names" would shred ordinary words; skip them.
  // JavaScript's \\b is ASCII-oriented and never bounds a Hebrew name.
  // Keep Unicode letters/marks/numbers inside words. Hebrew prepositions and
  // conjunctions attach to names (למאיה, ולמאיה, ושלמאיה); preserve the prefix
  // outside the alias so restoring the response also preserves the grammar.
  const prefix = /^[\u05d0-\u05ea]/u.test(name) ? "([ובכלמשה]{0,3})" : "()";
  const nameRe = name.length >= 2
    ? new RegExp(`(?:(?<![\\p{L}\\p{M}\\p{N}_])|(?<=\\\\[nrt]))${prefix}${escapeRegExp(name)}(?![\\p{L}\\p{M}\\p{N}_])`, "giu")
    : null;

  const redact = (text: string) => {
    if (!text) return text;
    let out = text;
    if (nameRe) out = out.replace(nameRe, (_match, attachedPrefix: string) => attachedPrefix + CHILD_ALIAS);
    out = out.replace(EMAIL, "[email]");
    out = out.replace(PHONE, (m) => (countDigits(m) >= 9 ? "[phone]" : m));
    return out;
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

/** A name pattern with the same word bounds and Hebrew prefixes as createRedaction. */
const namePattern = (name: string) => {
  const prefix = /^[\u05d0-\u05ea]/u.test(name) ? "([ובכלמשה]{0,3})" : "()";
  return new RegExp(`(?:(?<![\\p{L}\\p{M}\\p{N}_])|(?<=\\\\[nrt]))${prefix}${escapeRegExp(name)}(?![\\p{L}\\p{M}\\p{N}_])`, "giu");
};

/** One household child: its stored name and, for a Hebrew-named child, the English spelling the parent typed (B-KID-168). */
export type HouseholdChildName = string | { name?: string | null; nameLatin?: string | null } | null | undefined;

/** Surname and other single-word forms shorter than this are not redacted on their own (they would shred ordinary words). */
const MIN_SOLO_FORM = 2;

const tidy = (raw: string | null | undefined) => (raw || "").trim().replace(/\s+/g, " ");

/**
 * The forms a note may use for one stored name: the whole name, its first
 * word, every run of two or more adjacent words ("Maya Rose", "Rose Example")
 * and first + last ("Maya Example" for "Maya Rose Example").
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
 * stores first names only). All forms are applied longest-first. Restoring
 * gives the named child the name the client sent, each other child its first
 * name and each [Family] its surname. Forms shorter than two characters are
 * skipped, as in createRedaction. Pure.
 */
export const createHouseholdRedaction = (
  childName: string | null | undefined,
  householdNames: readonly HouseholdChildName[] = [],
  familyNames: readonly (string | null | undefined)[] = [],
): RedactionContext => {
  type Child = { forms: string[]; keys: Set<string>; restoreAs: string };
  const children: Child[] = [];
  const surnames: string[] = [];
  const addSurname = (raw: string | null | undefined) => {
    const s = surnameOf(raw);
    if (s && !surnames.some((x) => x.toLocaleLowerCase() === s.toLocaleLowerCase())) surnames.push(s);
  };
  const entries: { names: string[] }[] = [childName, ...householdNames].map((entry) => {
    const names = typeof entry === "string" ? [tidy(entry)] : entry ? [tidy(entry.name), tidy(entry.nameLatin)] : [];
    return { names: names.filter((n) => n.length >= MIN_SOLO_FORM) };
  });
  for (const { names } of entries) {
    if (!names.length) continue;
    for (const n of names) addSurname(n);
    const forms = [...new Set(names.flatMap(childForms))];
    const keys = forms.map((f) => f.toLocaleLowerCase());
    // The same child under another form (the client sent "Maya", the household
    // lists "Maya Example"; or the client sent "Noa" for the stored "נועה").
    const same = children.find((c) => keys.some((k) => c.keys.has(k)));
    if (same) {
      for (const f of forms) if (!same.keys.has(f.toLocaleLowerCase())) { same.forms.push(f); same.keys.add(f.toLocaleLowerCase()); }
      continue;
    }
    children.push({ forms, keys: new Set(keys), restoreAs: children.length === 0 ? names[0] : names[0].split(" ")[0] });
  }
  for (const n of familyNames) addSurname(n);
  // A child's own name form wins over a surname with the same spelling.
  const familyForms = surnames.filter((s) => !children.some((c) => c.keys.has(s.toLocaleLowerCase())));
  const named = children[0]?.restoreAs ?? null;
  const base = createRedaction(named);
  const contactOnly = createRedaction(null);
  if (children.length === 0 && familyForms.length === 0) return base;
  const familyAlias = (i: number) => (i === 0 ? "[Family]" : `[Family ${i + 1}]`);
  const patterns = [
    ...children.flatMap((c, i) => c.forms.map((form) => ({ form, alias: i === 0 ? CHILD_ALIAS : `[Child ${i + 1}]` }))),
    ...familyForms.map((form, i) => ({ form, alias: familyAlias(i) })),
  ]
    .map((p) => ({ ...p, re: namePattern(p.form) }))
    // Longest first, so "Maya Example" goes whole before "Maya" or "Example" can split it.
    .sort((a, b) => b.form.length - a.form.length);
  const backs = [
    ...children.slice(1).map((c, i) => ({ name: c.restoreAs, re: new RegExp(`\\[\\s*child\\s*${i + 2}\\s*\\]`, "gi") })),
    ...familyForms.map((name, i) => ({ name, re: new RegExp(i === 0 ? "\\[\\s*family\\s*\\]" : `\\[\\s*family\\s*${i + 1}\\s*\\]`, "gi") })),
  ];
  const redact = (text: string) => {
    if (!text) return text;
    let out = text;
    for (const p of patterns) out = out.replace(p.re, (_m, attached: string) => attached + p.alias);
    return contactOnly.redact(out);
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
