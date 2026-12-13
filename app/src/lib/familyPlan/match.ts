/**
 * Household-local notice matching. Only a duplicate is skipped on save.
 * "change" always means a suggestion for the adult to review, including when
 * the location or instructions changed without a change of time.
 */
import type { FamilyPlanDate } from "./model";

export type MatchResult =
  | { kind: "new" }
  | { kind: "duplicate"; existing: FamilyPlanDate }
  | { kind: "change"; existing: FamilyPlanDate; reason?: "source" | "time" | "ambiguous"; candidates?: FamilyPlanDate[] };

type Draft = {
  title: string;
  date: string;
  time?: string;
  kind?: string;
  sourceLine?: string;
  childIds?: readonly string[];
};

// A, 1, א׳ and ה׳ can identify distinct classes. Keep even single-character
// tokens. Ignore only common connectors, never the source text itself.
const STOP = new Set(["the", "to", "of", "for", "and", "in", "on", "at", "by", "with", "של", "את", "עם", "על", "אל"]);
const wordsOf = (title: string) =>
  (title.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).filter((w) => !STOP.has(w));

export function nameWords(title: string): Set<string> {
  return new Set(wordsOf(title));
}

function overlap(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let common = 0;
  for (const w of a) if (b.has(w)) common += 1;
  return common / (a.size + b.size - common);
}

export const nameOverlap = (a: string, b: string): number => overlap(nameWords(a), nameWords(b));

// Similarity can suggest review, never suppress an item.
export const SAME_THING = 0.5;
const rescheduled = /\b(?:moved|rescheduled|postponed|instead|changed|brought forward)\b|נדח[הות]|הוקד[מם]|הועבר|במקום|שינוי|עודכ[נן]/iu;
const normalizeLine = (line?: string) => (line ?? "").normalize("NFC").trim().replace(/\s+/gu, " ");

// A few common activity families support review of a paraphrase when the
// time moves on the same day. These words are never used as identity keys.
const pickup = /\b(?:pickup|pick[- ]up|dismissal)\b|איסוף|שחרור/iu;
const atGate = (title: string) => pickup.test(title) && /\b(?:gate|entrance|exit)\b|שער|כניסה|יציאה/iu.test(title);
const ACTIVITIES = [
  /\b(?:practice|training)\b|אימון|תרגול/iu,
  /\b(?:visit|trip|outing)\b|ביקור|סיור|טיול/iu,
  pickup,
];
const anotherWeek = (a: string, b: string) =>
  Math.abs(Date.parse(a) - Date.parse(b)) >= 7 * 86400000;

// Sorting a title with several identifiers could swap their meanings
// (e.g. "Class A at gate B" vs "Class B at gate A"). Ask instead.
function titleKey(tokens: string[]): string {
  const labels = tokens.filter((word) => word.length === 1 || /\p{N}/u.test(word));
  return (labels.length > 1 ? tokens : [...tokens].sort()).join(" ");
}

function sameChildren(a: readonly string[] = [], b: readonly string[] = []): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

type Candidate = {
  item: FamilyPlanDate;
  reason: "source" | "time" | "ambiguous";
  rank: number;
};

export function matchDraft(draft: Draft, existing: readonly FamilyPlanDate[]): MatchResult {
  const tokens = wordsOf(draft.title);
  if (!tokens.length) return { kind: "new" };
  const key = titleKey(tokens);
  const words = new Set(tokens);
  const source = normalizeLine(draft.sourceLine);
  const moved = rescheduled.test(source) || rescheduled.test(draft.title);
  const options: Candidate[] = [];

  for (const item of existing) {
    if (item.status === "cancelled" || (draft.kind && item.kind !== draft.kind)) continue;
    if (!sameChildren(draft.childIds, item.childIds)) continue;
    const sameDay = draft.date === item.date;
    const sameWhen = sameDay && (draft.time ?? "") === (item.time ?? "");
    const sameTitle = key === titleKey(wordsOf(item.title));
    const sameSource = source === normalizeLine(item.sourceLine);

    // Check ALL dates before proposing a move. An older occurrence can be
    // listed first, even when the exact copy is already on the plan.
    if (sameWhen && sameTitle && sameSource) return { kind: "duplicate", existing: item };
    if (item.status === "done") continue;
    if (anotherWeek(draft.date, item.date) && !moved) continue;

    if (sameTitle) {
      options.push({ item, reason: sameWhen ? "source" : "time", rank: sameWhen ? 3 : 2 });
      continue;
    }

    // Different titles at the same time (forms, fees, grades, teams) can
    // both be real tasks. Consider rewordings only as a review suggestion.
    const prior = nameWords(item.title);
    const score = overlap(words, prior);
    const qualifier = score >= SAME_THING && ([...words].every((w) => prior.has(w)) || [...prior].every((w) => words.has(w)));
    const timeShift = sameDay && !!item.time && !!draft.time && item.time !== draft.time;
    const related = timeShift && ACTIVITIES.some((r) => r.test(item.title) && r.test(draft.title));
    const gateChange = sameWhen && atGate(item.title) && atGate(draft.title);
    if (gateChange || qualifier || related || (moved && score >= SAME_THING)) {
      options.push({ item, reason: "ambiguous", rank: 1 });
    }
  }

  if (!options.length) return { kind: "new" };
  // Present equally plausible alternatives in a stable order for review.
  options.sort((a, b) => b.rank - a.rank || a.item.id.localeCompare(b.item.id));
  const first = options[0];
  const candidates = options.filter((o) => o.rank === first.rank).map((o) => o.item);
  return candidates.length > 1
    ? { kind: "change", existing: first.item, reason: "ambiguous", candidates }
    : { kind: "change", existing: first.item, reason: first.reason };
}
