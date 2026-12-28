import React from "react";
import { DOMAIN_IDS, domainName, domainShortName, type DomainId } from "../../../lib/domains/registry";
import type { LeavesByDomain } from "./portraitRings";
import { fill, type PortraitRingsCopy } from "./portraitRingsCopy";

/**
 * Painted home (28 Dec 2026) — the Portrait's figure: eight flat blocks of
 * paint, one per area, in registry order. Every tile is the same size and as
 * strong as the next, whatever it holds: the paint names the AREA, never what
 * is in it. A tile carries its count of things kept, or "Nothing yet" in words,
 * and opens its area.
 *
 * The tiles keep the map's `dev-map-tile` / `data-tone` contract, so the
 * rendered sweep still checks that no tile's paint speaks about the child:
 * each must wear its own area's paint, empty or not.
 */
export interface AreaTilesProps {
  leaves: LeavesByDomain;
  open: DomainId;
  name: string;
  copy: PortraitRingsCopy;
  t: (key: string) => string;
  onArea: (domain: DomainId) => void;
  /** On a phone a tile opens a sheet, so no tile stays lit behind it. */
  compact?: boolean;
}

export default function AreaTiles({ leaves, open, name, copy, t, onArea, compact = false }: AreaTilesProps) {
  return (
    <div role="group" className="pr-tiles" data-testid="area-tiles" aria-label={fill(copy.ringsLabel, { name, area: domainName(open, t) })}>
      {DOMAIN_IDS.map((d) => {
        const n = leaves[d].length;
        const on = d === open;
        return (
          <button key={d} type="button" className={`pr-tile${on && !compact ? " on" : ""}`} data-testid="dev-map-tile" data-domain={d} data-tone={n ? "recorded" : "quiet"}
            aria-pressed={on} style={{ background: `var(--arbor-tile-${d})`, color: `var(--arbor-tile-${d}-on)` }} onClick={() => onArea(d)}>
            <span className="pr-tile-t">{domainShortName(d, t)}</span>
            {n ? <b className="pr-tile-n arbor-num">{n}</b> : <span className="pr-tile-none" data-testid="dev-map-none">{copy.nothingYet}</span>}
          </button>
        );
      })}
    </div>
  );
}
