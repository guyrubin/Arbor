/**
 * V15 Lane B4 — the Family coordination board, derived from the stored plan dates.
 *
 * Pure and read-only: the board groups the same canonical FamilyPlanDate rows
 * the inbox, the fortnight and the date sheet read, by where each one stands
 * (nobody yet · asked, waiting · someone has it · done) or by who it is with
 * (one column per adult, then Nobody yet — the existing `lanes()` rule, so an
 * asked date sits in the asked adult's column AND in Nobody yet: asked is not
 * accepted). Clashes are the existing `clashes()` rule (two timed dates of one
 * adult within an hour). Nothing here writes, invents a date or judges the
 * child; a step the row never recorded comes back as `null` (not recorded).
 */
import { bySoonest, stateOf, type FamilyPlanAdult, type FamilyPlanDate } from "./model";
import { clashes, fortnightState, lanes, type FortnightState, type PlanClash } from "./week";

export type BoardGrouping = "status" | "person";
export const boardGroupingOf = (q: URLSearchParams): BoardGrouping => (q.get("by") === "person" ? "person" : "status");

/** The four status columns, in reading order (RTL mirrors them by layout, not by data). */
export type BoardStatus = "none" | "asked" | "has" | "done";
export const BOARD_STATUSES: readonly BoardStatus[] = ["none", "asked", "has", "done"];

export interface BoardCard {
  item: FamilyPlanDate;
  /** The date's own state, drawn by shape, word and colour (the fortnight's rule; clash outranks covered). */
  state: FortnightState;
  /** The other date this one clashes with, when the existing clash rule finds one. */
  clash?: PlanClash;
  /** In a person column: this adult was asked and has not answered (the date is not theirs yet). */
  askedHere?: boolean;
}

export interface BoardColumn {
  /** A status, an adult's uid, or "nobody". */
  key: string;
  kind: "status" | "adult" | "nobody";
  status?: BoardStatus;
  adult?: FamilyPlanAdult | null;
  cards: BoardCard[];
}

/**
 * What the board shows: every date that is not cancelled, from `fromDay` on
 * (the plan window's first ribbon day, so this week's done dates stay), soonest first.
 * Later dates are kept — a board is not limited to the fortnight.
 */
export function boardScope(all: readonly FamilyPlanDate[], fromDay: string): FamilyPlanDate[] {
  return all.filter((d) => d.status !== "cancelled" && d.date >= fromDay).sort(bySoonest);
}

/** Which status column a date belongs to: done, someone has it, asked (no answer), or nobody yet. */
export function boardStatusOf(item: FamilyPlanDate): BoardStatus {
  if (item.status === "done") return "done";
  const s = stateOf(item);
  return s === "has" ? "has" : s === "asked" ? "asked" : "none";
}

const cardOf = (item: FamilyPlanDate, cl: Map<string, PlanClash>, askedHere = false): BoardCard => {
  const clash = cl.get(item.id);
  return { item, state: fortnightState(item, clash), ...(clash ? { clash } : {}), ...(askedHere ? { askedHere } : {}) };
};

/** Four columns: nobody yet · asked, waiting · someone has it · done. Each date appears exactly once. */
export function boardByStatus(items: readonly FamilyPlanDate[]): BoardColumn[] {
  const sorted = [...items].sort(bySoonest);
  const cl = clashes(sorted);
  return BOARD_STATUSES.map((status) => ({
    key: status, kind: "status" as const, status,
    cards: sorted.filter((d) => boardStatusOf(d) === status).map((d) => cardOf(d, cl)),
  }));
}

/**
 * One column per adult in the family (the reader first as the roster has it),
 * then Nobody yet. The existing lanes() rule: a date an adult has (or did) is in
 * their column; an asked date is in the asked adult's column, marked asked, AND
 * in Nobody yet.
 */
export function boardByPerson(items: readonly FamilyPlanDate[], adults: readonly FamilyPlanAdult[]): BoardColumn[] {
  const cl = clashes(items);
  return lanes(items, adults).map((lane) => ({
    key: lane.key,
    kind: lane.key === "nobody" ? "nobody" as const : "adult" as const,
    adult: lane.adult,
    cards: lane.dates.map((d) => cardOf(d.item, cl, lane.key !== "nobody" && d.state === "asked")),
  }));
}

export function boardColumns(items: readonly FamilyPlanDate[], adults: readonly FamilyPlanAdult[], by: BoardGrouping): BoardColumn[] {
  return by === "person" ? boardByPerson(items, adults) : boardByStatus(items);
}

/** Counts per status, for the strip above the board (counts of dates, never a verdict). */
export function boardCounts(items: readonly FamilyPlanDate[]): Record<BoardStatus, number> {
  const out: Record<BoardStatus, number> = { none: 0, asked: 0, has: 0, done: 0 };
  for (const d of items) out[boardStatusOf(d)] += 1;
  return out;
}

/** The date the inspector opens: the one asked for by id (when it is on the board), else the first that needs someone, else the first. */
export function boardSelection(items: readonly FamilyPlanDate[], id: string | null): FamilyPlanDate | null {
  if (id) {
    const hit = items.find((d) => d.id === id);
    if (hit) return hit;
  }
  return items.find((d) => boardStatusOf(d) === "none") ?? items.find((d) => boardStatusOf(d) === "asked") ?? items[0] ?? null;
}

/* ── the recorded path of one commitment ─────────────────────────────────── */

export type CommitmentStepKey = "added" | "asked" | "accepted" | "done";

export interface CommitmentStep {
  key: CommitmentStepKey;
  /** When the row recorded it (ISO), or null when it is not recorded. */
  at: string | null;
  /** The adult the step names (uid): who added, who was asked, who has it, who marked it done. */
  who: string | null;
  /** accepted: "took" = an adult took it themselves; "yes" = said yes to an ask. */
  how?: "took" | "yes";
  /** asked: the answer the asked adult gave, when there is one. */
  answer?: "accepted" | "declined" | "closed" | null;
}

const lastOf = (item: FamilyPlanDate, kinds: readonly string[]) => [...item.history].reverse().find((h) => kinds.includes(h.kind)) ?? null;

/**
 * Added → asked → accepted → done, each read only from what the row holds:
 * its history lines, the request and doneAt. A step the row never recorded is
 * `at: null` — the screen says "not recorded", it never fills one in.
 * "accepted" is only shown as reached when an adult currently has the date
 * (stateOf "has") or it is done; a yes for an older version is not cover.
 */
export function commitmentSteps(item: FamilyPlanDate): CommitmentStep[] {
  const added = lastOf(item, ["added"]);
  const askedLine = lastOf(item, ["asked"]);
  const req = item.request ?? null;
  const has = stateOf(item) === "has" || item.status === "done";
  const acceptLine = has ? lastOf(item, ["accepted", "took"]) : null;
  const doneLine = item.status === "done" ? lastOf(item, ["done"]) : null;
  return [
    { key: "added", at: added?.at || item.createdAt || null, who: added?.by || item.createdBy || null },
    {
      key: "asked",
      at: req?.askedAt ?? askedLine?.at ?? null,
      who: req?.toUid ?? askedLine?.who ?? null,
      answer: req ? (req.status === "asked" ? null : req.status) : null,
    },
    {
      key: "accepted",
      at: has ? (acceptLine?.at ?? (req?.status === "accepted" ? req.answeredAt ?? null : null)) : null,
      who: has ? (item.holder?.uid ?? acceptLine?.by ?? null) : null,
      ...(has && acceptLine ? { how: acceptLine.kind === "took" ? "took" as const : "yes" as const } : {}),
    },
    { key: "done", at: item.status === "done" ? (item.doneAt ?? doneLine?.at ?? null) : null, who: doneLine?.by ?? null },
  ];
}
