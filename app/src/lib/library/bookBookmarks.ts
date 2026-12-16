/** Private reading position only. A committed branch is needed to reopen the
 * authored path; taps, repair history and preferences are never recorded. */
import { COVER, END, initialBookFlow, readPath, type BookFlowState } from "./bookFlow";
import type { BookAssetsDoc } from "./bookAssetPaths";
import { decisionOf } from "./bookShape";
import type { AnyBook } from "./types";

export type BookProgressPosition = Pick<BookFlowState, "at" | "choiceId">;
export interface BookBookmark {
  id: string;
  v: 1;
  edition: string;
  pageId: string;
  branchId: string | null;
}

const stable = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(",")}}`;
  return JSON.stringify(value) ?? "null";
};

/** Bound to this authored book and its saved asset edition, never the current
 * profile avatar. Existing historical books are neither changed nor rebuilt. */
export function bookEdition(book: AnyBook, assets: BookAssetsDoc): string {
  const source = stable([book, assets]);
  let a = 2166136261, b = 5381;
  for (let i = 0; i < source.length; i++) {
    a = Math.imul(a ^ source.charCodeAt(i), 16777619);
    b = Math.imul(b, 33) ^ source.charCodeAt(i);
  }
  return `v1-${(a >>> 0).toString(16)}-${(b >>> 0).toString(16)}`;
}

export function resumeBook(book: AnyBook, edition: string, value: unknown): BookFlowState {
  const cover = initialBookFlow();
  if (!value || typeof value !== "object") return cover;
  const row = value as Partial<BookBookmark>;
  // The original Festival and the voiced version have identical page IDs
  // and motifs. Carry only that specific transition, then validate the path.
  const priorFestival = book.id === "festival-of-many-flowers" &&
    row.edition === "v1-d79fa00a-564b02e2" && edition === "v1-6b739876-3fc7c98";
  if (row.v !== 1 || row.id !== book.id || (row.edition !== edition && !priorFestival) || typeof row.pageId !== "string") return cover;
  const branch = row.branchId;
  const decision = decisionOf(book);
  // a plan book has no branch: a saved one is a stale or foreign row
  if (branch !== null && (typeof branch !== "string" || !decision || !decision.choices.some(c => c.id === branch))) return cover;
  const path = readPath(book, branch);
  // END needs a committed branch on a canonical book; a plan book's path is always committed
  if (row.pageId === END ? (decision ? branch === null : false) || !path.length : row.pageId !== COVER && !path.some(p => p.id === row.pageId)) return cover;
  // Repairs must be played again, never inferred from a saved assessment.
  return { ...cover, at: row.pageId, choiceId: branch, selected: decision && row.pageId === decision.pageId ? branch : null };
}

export function bookmarkFor(book: AnyBook, edition: string, position: BookProgressPosition): BookBookmark {
  const row: BookBookmark = { id: book.id, v: 1, edition, pageId: position.at, branchId: position.choiceId };
  const valid = resumeBook(book, edition, row);
  return { ...row, pageId: valid.at, branchId: valid.choiceId };
}
