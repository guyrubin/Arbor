/**
 * H18 (Arbor 2.0, CAP-Speech "What the therapist changed") — the therapist's
 * words, said by the parent after the visit, update the daily cards as a
 * before and after.
 *
 * Deterministic and transparent (no model): the parent's sentence is split
 * into changes; a change that says to stop something retires the card it
 * names (matched by shared words), any other change becomes a new card in the
 * parent's words, and every card not named stays. The parent sees the diff
 * (− retired, kept in history · + added · = unchanged) and keeps it or not;
 * nothing changes until they keep it, and Undo after.
 *
 * PURE; care.test.ts.
 */

export type DiffSign = "-" | "+" | "=";
export interface DiffRow { sign: DiffSign; text: string; /** The card it is about (retired or unchanged). */ id?: string }

const STOP = /^(drop|stop|no more|skip|leave out|don'?t do|quit|retire|להפסיק|תפסיקו|הפסיקו|בלי|לוותר על|לא עוד|להוריד)(?=\s|$)\s*/i;
const START = /^(start|add|begin|try|now|also|then|and|להתחיל|התחילו|להוסיף|הוסיפו|לנסות|נסו|עכשיו|גם)(?=\s|$)\s*/i;
const STOPWORDS = new Set(["the", "a", "an", "and", "of", "at", "to", "in", "on", "with", "for", "game", "it", "his", "her", "their", "את", "של", "עם", "ב", "ה", "ו", "על", "משחק"]);

const words = (s: string): Set<string> =>
  new Set(s.toLowerCase().replace(/[“”"'‘’.,!?;:()\-–—]/g, " ").split(/\s+/).map((w) => w.replace(/^[והבלמש](?=\S{3,})/, "")).filter((w) => w.length > 1 && !STOPWORDS.has(w)));

export function overlap(a: string, b: string): number {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / Math.min(A.size, B.size);
}

/** The changes in what the parent said: one per sentence or clause. */
export function changesIn(said: string): string[] {
  return said
    .split(/\r?\n|[.;!?](?:\s+|$)/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter((s) => s.length > 2)
    .slice(0, 8);
}

const tidy = (s: string) => {
  const t = s.replace(START, "").trim();
  return (t.charAt(0).toLocaleUpperCase() + t.slice(1)).slice(0, 200);
};

export function cardDiff(cards: ReadonlyArray<{ id: string; text: string }>, said: string): { rows: DiffRow[]; next: string[]; retired: string[] } {
  const retired = new Set<string>();
  const added: string[] = [];
  for (const change of changesIn(said)) {
    if (STOP.test(change)) {
      const target = change.replace(STOP, "");
      let best: { id: string; score: number } | null = null;
      for (const c of cards) {
        if (retired.has(c.id)) continue;
        const score = overlap(target, c.text);
        if (score > (best?.score ?? 0)) best = { id: c.id, score };
      }
      if (best && best.score >= 0.34) retired.add(best.id);
      continue;
    }
    // A change that only repeats a card keeps it.
    if (cards.some((c) => overlap(change, c.text) >= 0.75)) continue;
    const text = tidy(change);
    if (text && !added.some((a) => a.toLowerCase() === text.toLowerCase())) added.push(text);
  }
  const rows: DiffRow[] = [
    ...cards.filter((c) => retired.has(c.id)).map((c) => ({ sign: "-" as const, text: c.text, id: c.id })),
    ...added.map((t) => ({ sign: "+" as const, text: t })),
    ...cards.filter((c) => !retired.has(c.id)).map((c) => ({ sign: "=" as const, text: c.text, id: c.id })),
  ];
  // New cards lead: the therapist's newest asks come first on the daily cards.
  const next = [...added, ...cards.filter((c) => !retired.has(c.id)).map((c) => c.text)];
  return { rows, next, retired: [...retired] };
}

/** True when what the parent said changes nothing. */
export const diffIsEmpty = (rows: readonly DiffRow[]) => rows.every((r) => r.sign === "=");
