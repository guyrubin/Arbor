/**
 * H25 (Arbor 2.0) — the parent's answer to Arbor's reading of a pattern
 * ("Sounds right" keeps it as a note; "Not quite" leaves it out), on this
 * device only. One key per child, `arbor.portrait.reading.<childId>`
 * (registered in lib/childDataSinks CHILD_DEVICE_KEY_PREFIXES, so the child's
 * erase sweeps it). It holds reading ids and the answer, never the words.
 */
export type ReadingAnswer = "right" | "not";

export const READING_KEY_PREFIX = "arbor.portrait.reading";
const keyOf = (childId: string) => `${READING_KEY_PREFIX}.${childId}`;

function readAll(childId: string): Record<string, ReadingAnswer> {
  try {
    const raw = localStorage.getItem(keyOf(childId));
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed as Record<string, ReadingAnswer> : {};
  } catch {
    return {};
  }
}

export function readReading(childId: string, readingId: string): ReadingAnswer | null {
  const v = readAll(childId)[readingId];
  return v === "right" || v === "not" ? v : null;
}

export function writeReading(childId: string, readingId: string, answer: ReadingAnswer | null): void {
  try {
    const all = readAll(childId);
    if (answer) all[readingId] = answer; else delete all[readingId];
    // Keep the newest few readings only: an answer is about one pattern at a time.
    const ids = Object.keys(all);
    for (const id of ids.slice(0, Math.max(0, ids.length - 12))) delete all[id];
    localStorage.setItem(keyOf(childId), JSON.stringify(all));
  } catch {
    /* storage unavailable: the answer lives for this visit only */
  }
}
