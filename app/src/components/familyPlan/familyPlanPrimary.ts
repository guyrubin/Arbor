/**
 * The surface contract (lib/surfaceContract.ts) stamps #/family-plan's modules and ONE primary move
 * per rendered view. The leaf (FamilyPlanView) mints the stamps and owns their literals, so
 * framework-check reads them there; each view places them: a module by its id, the primary as
 * "who" (ask who takes a date) or "add" (add a school message).
 */
export type FamilyPrimaryMove = "who" | "add";
export interface FamilyStamps {
  module: (id: string) => Record<string, string>;
  primary: (move: FamilyPrimaryMove) => Record<string, string>;
}
