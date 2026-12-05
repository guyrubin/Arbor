/**
 * H07 (Arbor 2.0, DS-Scope §4) — every adult screen carries ONE scope marker: the
 * family, the child in view, or the parent ("You"). The scope chip above the title
 * reads it, and the Arbor Line's Knows chip starts from it (H03).
 *
 * The rules this module holds:
 *  1. each screen carries one marker (scopeShownFor);
 *  2. switching the child changes the child-scoped places and nothing else — so a
 *     place may only SAY "Family" or "You" once its data stops following the child;
 *  3. with one child there is no "Family ·" prefix: exactly today's app (the child);
 *  4. family markers name the children by name (Intl.ListFormat), never "both"/"all";
 *  6. children are never compared: a marker carries names and an age, never a count
 *     or a verdict (the clinical firewall).
 *
 * HONESTY GATE (Gated in the H07 spec): a place may SAY "Family" or "You" only once
 * its data stops following the child (rule 2). A2-03 (5 Dec, Guy: build it now) moved
 * the family plan's dates to the household (users/{uid}/householdPlanDates) with the
 * co-parent's grant admitting them to it, and the parent's saved reads and read marks
 * to the parent (users/{uid}/parentSavedLearn, parentLearnReads), with a lazy
 * copy-forward from the old per-child rows (lib/scopeMigration.ts). So both markers
 * are live: Family reads "Family · Dylan and Leni", For you "You · Maya". Now and
 * coach/Ask keep the child: their requests carry one child (PLACE_SCOPE, F).
 */
import type { HomeId } from "./navigation";
import type { ActiveTab } from "./routes";

export type Scope = "family" | "child" | "you";

/**
 * The scope each place is ABOUT (the design). Talk is a panel over Now.
 *
 * A2-03 review (F, the H03 / G-EVAL honesty gate, lib/lineScope.ts): every /chat request
 * carries exactly ONE child, so a place whose Arbor Line asks about one child names that
 * child, never the family: Now and coach/Ask keep the dark child chip (which child is in
 * view). Family is shown only where the data is truly the household's: the Family place
 * (the family plan). For you's data is the parent's own ("You"). Safety is designed for the
 * household (ROUTE_SCOPE) but its contacts and review mark still live per child, so it keeps
 * the child marker (ROUTE_DATA_FOLLOWS_CHILD) until they move.
 */
export const PLACE_SCOPE: Readonly<Record<HomeId, Scope>> = Object.freeze({
  now: "child",
  family: "family",
  child: "child",
  together: "child",
  learn: "you",
  care: "child",
  talk: "child",
});

/** Route overrides of the place's scope: Safety is for the whole household. */
export const ROUTE_SCOPE: Readonly<Partial<Record<ActiveTab, Scope>>> = Object.freeze({ safety: "family" });

/**
 * The honesty gate per route: a route designed for a wider scope whose data still follows the
 * child. Safety's emergency contacts are children/{id}/contacts and its review mark is keyed by
 * the child (components/tabs/SafetyTab.tsx), so switching the child changes what it shows: its
 * marker names the child in view until that data moves to the household.
 */
export const ROUTE_DATA_FOLLOWS_CHILD: ReadonlySet<ActiveTab> = new Set<ActiveTab>(["safety"]);

/** The honesty gate: a non-child scope is shown only once its data no longer follows the child. */
export const LIVE_SCOPE: Readonly<Record<Exclude<Scope, "child">, boolean>> = Object.freeze({ family: true, you: true });

/** The scope a place is designed for (before the honesty gate). */
export function scopeFor(home: HomeId, tab?: ActiveTab): Scope {
  return (tab && ROUTE_SCOPE[tab]) || PLACE_SCOPE[home];
}

/**
 * The scope the chip may honestly SHOW: the designed scope when it is live, else the
 * child (whose switch the chip carries). `live` is injectable so the gate is testable.
 */
export function scopeShownFor(home: HomeId, tab?: ActiveTab, live: Readonly<Record<Exclude<Scope, "child">, boolean>> = LIVE_SCOPE): Scope {
  const scope = scopeFor(home, tab);
  if (tab && ROUTE_DATA_FOLLOWS_CHILD.has(tab)) return "child";
  return scope === "child" || live[scope] ? scope : "child";
}

export type ScopeChild = { id: string; name?: string };
type Translate = (key: string, vars?: Record<string, string | number>) => string;

const firstName = (name: string | undefined): string => (name ?? "").trim().split(/\s+/)[0] ?? "";

/** "Dylan and Leni" / "דילן ולני": the children by first name, in the reader's language. */
export function familyNames(profiles: readonly ScopeChild[], lang: "en" | "he"): string {
  const names = profiles.map((p) => firstName(p.name)).filter(Boolean);
  try {
    return new Intl.ListFormat(lang, { style: "long", type: "conjunction" }).format(names);
  } catch {
    return names.join(lang === "he" ? ", " : ", ");
  }
}

/**
 * The marker's words. `child` is the caller's own child line (name and age, the
 * ChildIdentity), so the chip and the switcher never format an age twice.
 *  - child: the child line;
 *  - family: the child line with one child (rule 3), else "Family · {names}" (rule 4);
 *  - you: "You · {name}", or "You" without a display name.
 */
export function scopeLabel(
  scope: Scope,
  opts: { profiles: readonly ScopeChild[]; childLine: string; parentName?: string | null; lang: "en" | "he"; t: Translate },
): string {
  if (scope === "child") return opts.childLine;
  if (scope === "family") {
    if (opts.profiles.length < 2) return opts.childLine;
    return opts.t("scope.family", { names: familyNames(opts.profiles, opts.lang) });
  }
  const name = firstName(opts.parentName ?? "");
  return name ? opts.t("scope.you", { name }) : opts.t("scope.you.bare");
}
