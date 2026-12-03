/**
 * H35 (Arbor 2.0, AB-Care-D "Shared about Dylan", AB-Care-Phone "Previewed,
 * shown, sent") — ONE ledger of what left the parent's phone about a child,
 * and how.
 *
 * Every share says its kind:
 *   - previewed  the parent looked at it; nothing left (a STATE, never a row);
 *   - room       shown in the room on the parent's phone: temporary, closed
 *                on Close, lock or leaving the app; nothing sent or kept;
 *   - pdf        a PDF was made on the parent's phone; not sent by Arbor;
 *   - sent       sent once, from the parent's own share sheet (or copied):
 *                the copy is theirs and cannot be recalled;
 *   - access     ongoing access: a live share grant (server), with Stop —
 *                read from the grants at render, never stored here.
 *
 * The rows are METADATA ONLY (who it was for, what kind of document, how many
 * lines, when): the documents themselves are never stored, as before
 * (consult/exportHistory). Kept on this device under
 * `arbor.shareLedger.<childId>` (the child id is a dot segment, so the child's
 * erase sweeps it). consult/exportHistory.recordExport writes here too, so
 * every existing export — the visit summary, the teacher brief, the weekly
 * record — lands in the same ledger.
 */

export type LedgerKind = "shown" | "pdf" | "sent";
export type ShareState = "previewed" | LedgerKind;

export interface LedgerEntry {
  id: string;
  kind: LedgerKind;
  /** ISO start. */
  at: string;
  /** ISO end (shown in the room: when it closed). */
  endAt?: string;
  /** Who it was for: an appointment profession, a consult audience or a report slot. */
  who: string;
  /** What it was: "visit-screen", "summary", "brief", "record". */
  what: string;
  /** How many lines were switched on. */
  lines?: number;
  /** How it left: "share" (the phone's share sheet), "copy", "mail", "file". */
  how?: "share" | "copy" | "mail" | "file";
}

export const LEDGER_MAX = 60;
export const SHARE_LEDGER_EVENT = "arbor:share-ledger-changed";
const keyFor = (childId: string) => `arbor.shareLedger.${childId}`;
const KINDS: readonly LedgerKind[] = ["shown", "pdf", "sent"];
const HOWS = ["share", "copy", "mail", "file"] as const;

const store = (): Storage | null => {
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
};

const validIso = (v: unknown): v is string => typeof v === "string" && Number.isFinite(Date.parse(v));

export function parseLedger(raw: unknown): LedgerEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: LedgerEntry[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const e = r as Partial<LedgerEntry>;
    if (typeof e.id !== "string" || !KINDS.includes(e.kind as LedgerKind) || !validIso(e.at) || typeof e.who !== "string" || typeof e.what !== "string") continue;
    out.push({
      id: e.id, kind: e.kind as LedgerKind, at: e.at, who: e.who.slice(0, 40), what: e.what.slice(0, 40),
      ...(validIso(e.endAt) ? { endAt: e.endAt } : {}),
      ...(typeof e.lines === "number" && e.lines >= 0 ? { lines: Math.trunc(e.lines) } : {}),
      ...(HOWS.includes(e.how as (typeof HOWS)[number]) ? { how: e.how } : {}),
    });
  }
  return out.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, LEDGER_MAX);
}

export function listLedger(childId: string): LedgerEntry[] {
  const s = store();
  if (!s || !childId) return [];
  try { return parseLedger(JSON.parse(s.getItem(keyFor(childId)) ?? "[]")); } catch { return []; }
}

let seq = 0;
/** Add one row. Never throws: a share is never blocked on bookkeeping. Returns the row. */
export function appendLedger(childId: string, entry: Omit<LedgerEntry, "id"> & { id?: string }): LedgerEntry {
  const row: LedgerEntry = { ...entry, id: entry.id ?? `sl-${Date.now().toString(36)}-${(seq++).toString(36)}` };
  const s = store();
  if (!s || !childId) return row;
  try {
    const next = parseLedger([row, ...listLedger(childId).filter((e) => e.id !== row.id)]);
    s.setItem(keyFor(childId), JSON.stringify(next));
  } catch { return row; }
  try {
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(SHARE_LEDGER_EVENT, { detail: { childId } }));
  } catch { /* no listener is load-bearing */ }
  return row;
}

/** The state chip of a document after these rows (newest wins: sent > room > pdf by recency). */
export function shareStateOf(rows: readonly LedgerEntry[], who: string, what: string, sinceIso?: string | null): { state: ShareState; row: LedgerEntry | null } {
  const mine = rows.filter((r) => r.who === who && r.what === what && (!sinceIso || r.at >= sinceIso));
  const row = mine[0] ?? null;
  return { state: row ? row.kind : "previewed", row };
}
