import React from "react";

/**
 * Persistent identity header for the active child — the one element every
 * "My Child" surface shares so the parent always knows WHO they are looking
 * at without re-establishing it on every tab. (Brief acceptance criterion #4.)
 *
 * CLINICAL FIREWALL (non-negotiable): this header carries parent-observed
 * *presence* facts only — who the child is, plus whatever recency / evidence
 * detail the caller threads into `identity`. It MUST NEVER carry a risk level,
 * score, verdict, percentile, norm-cutoff, condition label, or any diagnostic
 * implication. Those do not exist on a child at the header level. Callers pass
 * already-localized nodes so the component stays i18n- and register-agnostic.
 */
export type ChildContextHeaderProps = {
  /** Localized identity line (e.g. "Caring for Maya · age 4 · focus: sleep"). */
  identity: React.ReactNode;
  /** H07: the place's name, between the chip and the actions (never a count or a verdict). */
  place?: React.ReactNode;
  /** Inline-end actions (Safety, Kids Studio). */
  actions?: React.ReactNode;
  className?: string;
};

export default function ChildContextHeader({
  identity,
  place,
  actions,
  className = "",
}: ChildContextHeaderProps) {
  return (
    /* IA-03 / MOB-26: ONE row at every width. This header used to stack
       (flex-col below sm), so at 390 the identity line and the accessory row
       were two boxes — 72 px of a 260 px chrome stack above the hub's own h1,
       on top of a separate 34 px brand row. Collapsing it to a single 44 px
       row (the accessory buttons' own height, so the row costs nothing extra)
       is most of the way to the ≤ 200 px budget, and it is what lets the
       brand mark fold in here instead of owning a row of its own.
       v3 F-SHELL-3 (IA-03): the row is the phone header now, a fixed band
       above the scrollport instead of the first thing inside it. It pads
       itself as <main> padded it (the same inline gutters) and clears the
       status bar when the page runs edge to edge. No rule under it (the
       v3 header sits on the page's own ground) and no glass: the band never
       overlaps content. */
    <header
      data-chrome="strip"
      className={`flex flex-row items-center justify-between gap-2 min-w-0 flex-none px-4 sm:px-5 md:px-6 pb-2 ${className}`.trim()}
      style={{ paddingBlockStart: "max(8px, env(safe-area-inset-top, 0px))" }}
    >
      <div className="flex flex-1 items-center gap-2 min-w-0">{identity}{place && <span className="flex-1 min-w-0 text-end">{place}</span>}</div>
      {actions && <div className="flex-shrink-0 flex items-center justify-end">{actions}</div>}
    </header>
  );
}
