/** Family plan review. Matching and all child identity comparisons stay inside this household. */
import { createDate, isDay, isTime, type FamilyPlanDate, type FamilyPlanKind, type NewDateInput } from "./model";
import { matchDraft, type MatchResult } from "./match";

export type DraftKind = FamilyPlanKind | "note";

/** One item as the extract route returns it (mirror of server FamilyPlanDraftItem). */
export interface FamilyPlanExtractItem {
  id: string;
  line: number;
  sourceLine: string;
  quote: string;
  kind: DraftKind;
  title: string;
  date: string;
  time: string;
}

export interface FamilyPlanExtractResult {
  items: FamilyPlanExtractItem[];
  lineCount: number;
  today: string;
}

/** A decision is valid for one comparison. Neither field is written to the plan. */
type Reviewed = Pick<FamilyPlanDate, "id" | "version">;
export const reviewed = ({ id, version }: FamilyPlanDate): Reviewed => ({ id, version });

export interface ReviewKeep extends Omit<NewDateInput, "id" | "origin" | "childIds" | "apptId" | "messageId"> {
  draftId?: string;
  keepBoth?: Reviewed;
}

export interface ReviewChoice extends FamilyPlanExtractItem {
  keep: boolean;
  keepBoth?: Reviewed;
  outcome?: "applied" | "held";
}

export interface ReviewRow extends ReviewChoice {
  match: MatchResult;
  fromBatch: boolean;
  include: boolean;
}

export const keepable = (r: FamilyPlanExtractItem): r is FamilyPlanExtractItem & { kind: FamilyPlanKind } =>
  r.kind !== "note" && isDay(r.date) && (!r.time || isTime(r.time)) && r.title.trim().length > 0;

export function toKeep(r: ReviewChoice): ReviewKeep {
  if (!keepable(r)) throw new Error("invalid_date");
  return {
    draftId: r.id, kind: r.kind, title: r.title, date: r.date, time: r.time || undefined,
    sourceLine: r.sourceLine, sourceLineNo: r.line, keepBoth: r.keepBoth,
  };
}

type ChildrenForTitle = (title: string) => string[];

/** Use exactly the same normalization, child scope and duplicate check for review and save.
 * The temporary rows let a second suggestion refer to the first before either is stored. */
function reviewBatch(saved: readonly FamilyPlanDate[], childrenForTitle: ChildrenForTitle) {
  const staged: FamilyPlanDate[] = [];
  return (row: ReviewKeep, keep: boolean) => {
    const { draftId, keepBoth, ...fields } = row;
    const input = { ...fields, childIds: childrenForTitle(row.title) };
    const earlier = matchDraft(input, staged);
    const stored = matchDraft(input, saved);
    const fromBatch = earlier.kind === "duplicate" || (stored.kind === "new" && earlier.kind === "change");
    const match = fromBatch ? earlier : stored;
    // A repeat elsewhere (including in this same message) always wins over a prior choice.
    const include = keep && (match.kind === "new" || (match.kind === "change" &&
      keepBoth?.id === match.existing.id && keepBoth.version === match.existing.version));
    if (include) staged.push(createDate({ ...input, id: `draft-${draftId ?? staged.length}`, origin: "message" }, "", ""));
    return { match, fromBatch, include, input };
  };
}

export function reviewMessage(items: ReviewChoice[], saved: readonly FamilyPlanDate[], childrenForTitle: ChildrenForTitle): ReviewRow[] {
  const check = reviewBatch(saved, childrenForTitle);
  return items.map((item) => {
    if (item.outcome || !keepable(item)) return { ...item, match: { kind: "new" }, include: false, fromBatch: false };
    const { match, fromBatch, include } = check(toKeep(item), item.keep);
    return { ...item, match, fromBatch, include };
  });
}

/** Recheck the latest household before committing. A stale decision must return to review. */
export function prepareDates(rows: ReviewKeep[], saved: readonly FamilyPlanDate[], childrenForTitle: ChildrenForTitle) {
  const check = reviewBatch(saved, childrenForTitle);
  const checks = rows.map((r) => check(r, true));
  return {
    inputs: checks.filter((c) => c.include).map((c) => c.input),
    duplicates: checks.filter((c) => c.match.kind === "duplicate").length,
    needsReview: checks.some((c) => !c.include),
  };
}
