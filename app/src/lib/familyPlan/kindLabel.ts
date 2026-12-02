/**
 * H05 — the label a family-plan item wears on the screen: Date, Bring, Pay,
 * Form or the neutral Due. Display only: it is derived from what the row
 * already stores (its kind and the words of its title and source line) and is
 * never written back. The stored kind stays deadline | event | join and the
 * parent can still change it. Pay is a reminder only (Arbor never pays); a
 * deadline that is neither money nor a form reads "Due".
 */
import type { FamilyPlanKind } from "./model";

export type ItemKindLabel = "date" | "bring" | "pay" | "form" | "due";
export const ITEM_KIND_LABELS: readonly ItemKindLabel[] = ["date", "bring", "pay", "form", "due"];

/** A currency sign or name, in English or Hebrew (₪20, NIS, 20 ש"ח, שקלים). */
const MONEY = /[₪$€£]|\bNIS\b|ש["״׳']?ח|שקל/i;
/** A form to fill in or sign, in English or Hebrew (form, sign, טופס, חתימה, לחתום). */
const FORM = /\bforms?\b|\bsign(ed|ing)?\b|טופס|טפסים|חתימ|לחתום/i;

export interface KindLabelInput {
  kind: FamilyPlanKind | "note";
  title: string;
  sourceLine?: string;
  quote?: string;
}

export function itemKindLabel(item: KindLabelInput): ItemKindLabel {
  if (item.kind === "note") return "bring";
  if (item.kind === "event" || item.kind === "join") return "date";
  const words = [item.title, item.sourceLine ?? "", item.quote ?? ""].join(" ");
  if (MONEY.test(words)) return "pay";
  if (FORM.test(words)) return "form";
  return "due";
}
