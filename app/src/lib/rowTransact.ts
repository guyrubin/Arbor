/**
 * Arbor 3.0 V15 CC-03 — one read-modify-write of a stored row.
 *
 * `fn` sees the row as stored NOW (inside a Firestore transaction, or the
 * sandbox's fresh read of localStorage, where a second tab writes too) and
 * returns the whole next row to write, or no write, plus a result for the
 * caller. It must be pure: a transaction may run it more than once.
 */
export type TransactStep<T, R> = { write?: T; result: R };
export type TransactFn<T, R> = (current: T | undefined) => TransactStep<T, R>;

/** The sandbox half: apply `fn` to `rows` (the store as just read). `rows` is null when nothing is written. */
export function transactRows<T extends { id: string }, R>(rows: readonly T[], id: string, fn: TransactFn<T, R>): { rows: T[] | null; result: R } {
  const { write, result } = fn(rows.find((r) => r.id === id));
  if (!write) return { rows: null, result };
  const row = { ...write, id } as T;
  const next = rows.some((r) => r.id === id) ? rows.map((r) => (r.id === id ? row : r)) : [row, ...rows];
  return { rows: next, result };
}
