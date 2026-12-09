/**
 * A2-13: every household child's name is hidden before a family-plan read
 * reaches the model, not only the selected child's.
 *
 * Contract (design: ROS PAI/projects/arbor/reviews/2026-12-09-a2-13-household-name-redaction.md):
 *  - When no other child's name occurs in the text, the request takes main's
 *    exact single-child path: `createRedaction(selected)` and REDACTION_DIRECTIVE,
 *    so the prompt is byte-identical to before.
 *  - Otherwise each name gets a lettered alias, `[Child A]` (the selected child,
 *    when there is one), `[Child B]`, …, replaced in ONE pass, longest name first,
 *    so a name inside another (Eli / Eliana) is never split.
 *  - A sibling's name that is also an ordinary date word (May, June, Sunday…) or a
 *    common Hebrew word is left as it is: dates are what this route reads, and the
 *    residual exposure is what main already has for every sibling.
 *  - Restore is tolerant of spacing and case. A bare `[Child]` means the selected
 *    child. An alias that cannot be restored (unknown letter, or a bare `[Child]`
 *    with no selected child) drops that draft item, so the worst case is a lost
 *    suggestion, never another child's name in a title.
 */
import { createRedaction, REDACTION_DIRECTIVE } from "./redaction.js";

/** Siblings beyond the selected child: at most this many names are considered. */
export const MAX_OTHER_CHILD_NAMES = 7;
const LETTERS = "ABCDEFGH";

/** Names that are also date words or common words; a sibling with one stays visible. */
const WORD_NAMES = new Set([
  "january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december",
  "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
  "summer", "autumn", "winter", "spring", "today", "will", "rose", "bat", "art", "sky", "joy", "hope", "grace", "faith", "dawn", "eve",
  "אור", "שי", "חן", "טל", "רון", "גל", "דן", "עדי", "ים", "שקד", "הדר", "ליאור", "אביב", "שחר", "בר", "רז", "נוי", "אלה",
]);

const LETTER_OR_DIGIT = "\\p{L}\\p{M}\\p{N}_";
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const cleanName = (raw: unknown): string | null => {
  if (typeof raw !== "string") return null;
  const n = raw.trim().slice(0, 40);
  return n.length >= 2 ? n : null;
};

export type FamilyPlanPrivacy = {
  /** The prompt as it goes to the model, directive included. */
  prompt: (text: string) => string;
  /** Restores names in the parsed reply; in the multi-name path drops items it cannot restore. */
  restoreReply: <T>(reply: T) => T;
  /** True when more than one child's name is hidden in this request. */
  household: boolean;
};

const nameMatcher = (names: readonly string[]) => {
  const ordered = [...names].sort((a, b) => b.length - a.length);
  const body = ordered.map(escapeRegExp).join("|");
  // Same boundary rule as createRedaction; Hebrew prefixes stay outside the alias.
  return new RegExp(`(?:(?<![${LETTER_OR_DIGIT}])|(?<=\\\\[nrt]))([ובכלמשה]{0,3})(${body})(?![${LETTER_OR_DIGIT}])`, "giu");
};

export function createFamilyPlanPrivacy(selectedRaw: unknown, othersRaw: unknown, text: string): FamilyPlanPrivacy {
  const selected = cleanName(selectedRaw);
  const single = createRedaction(selected ?? undefined);
  const singlePath: FamilyPlanPrivacy = {
    prompt: (p) => single.redact(p) + REDACTION_DIRECTIVE,
    restoreReply: (r) => single.restoreDeep(r),
    household: false,
  };

  const seen = new Set<string>(selected ? [selected.toLocaleLowerCase()] : []);
  const others: string[] = [];
  for (const raw of Array.isArray(othersRaw) ? othersRaw : []) {
    const n = cleanName(raw);
    if (!n) continue;
    const key = n.toLocaleLowerCase();
    if (seen.has(key) || WORD_NAMES.has(key)) continue;
    seen.add(key);
    others.push(n);
    if (others.length >= MAX_OTHER_CHILD_NAMES) break;
  }
  if (!others.length || !nameMatcher(others).test(text)) return singlePath;

  const names = selected ? [selected, ...others] : others;
  const aliasOf = new Map<string, string>();
  const nameOf = new Map<string, string>();
  names.forEach((n, i) => {
    const alias = `[Child ${LETTERS[i]}]`;
    aliasOf.set(n.toLocaleLowerCase(), alias);
    nameOf.set(LETTERS[i], n);
  });
  const matcher = nameMatcher(names);
  const contact = createRedaction(null);

  const redact = (p: string) => contact.redact(p.replace(matcher, (_m, prefix: string, name: string) => prefix + (aliasOf.get(name.toLocaleLowerCase()) ?? _m)));
  const aliases = names.map((_, i) => `[Child ${LETTERS[i]}]`);
  const directive = `\nPRIVACY: The children are referred to as ${aliases.join(", ")}. Use each token verbatim wherever that child's name belongs. Never invent a name, and never merge, rename or renumber the tokens.`;

  const ALIAS = /\[\s*child\s*([a-z])?\s*\]/gi;
  const restoreText = (s: string): { text: string; lost: boolean } => {
    let lost = false;
    const out = s.replace(ALIAS, (m, letter?: string) => {
      const name = letter ? nameOf.get(letter.toUpperCase()) : selected;
      if (!name) { lost = true; return m; }
      return name;
    });
    return { text: out, lost };
  };
  const restoreDeep = (value: unknown): { value: unknown; lost: boolean } => {
    if (typeof value === "string") { const r = restoreText(value); return { value: r.text, lost: r.lost }; }
    if (Array.isArray(value)) {
      let lost = false;
      const out = value.map((v) => { const r = restoreDeep(v); lost ||= r.lost; return r.value; });
      return { value: out, lost };
    }
    if (value && typeof value === "object") {
      let lost = false;
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) { const r = restoreDeep(v); lost ||= r.lost; out[k] = r.value; }
      return { value: out, lost };
    }
    return { value, lost: false };
  };
  const restoreReply = <T,>(reply: T): T => {
    if (reply && typeof reply === "object" && Array.isArray((reply as unknown as { familyPlanItems?: unknown }).familyPlanItems)) {
      const items = (reply as unknown as { familyPlanItems: unknown[] }).familyPlanItems
        .map((item) => restoreDeep(item))
        .filter((r) => !r.lost)
        .map((r) => r.value);
      return { ...(reply as object), familyPlanItems: items } as T;
    }
    return restoreDeep(reply).value as T;
  };

  return { prompt: (p) => redact(p) + directive, restoreReply, household: true };
}
