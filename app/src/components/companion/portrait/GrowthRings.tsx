import React from "react";
import { DOMAIN_IDS, domainName, domainShortName, type DomainId } from "../../../lib/domains/registry";
import {
  FRAME, HEART_PATH, LEAF_PATH, RING, areaInk, areaWash, frameSpot, labelSpot, leafSlots, wedgePath,
  type LeavesByDomain, type PortraitLeaf,
} from "./portraitRings";
import { fill, type PortraitRingsCopy } from "./portraitRingsCopy";

/**
 * H15 (Arbor 2.0) — the growth rings (B-Portrait-D). Eight wedges, the same
 * size and the same ink whatever they hold, clockwise from the top in both
 * languages (the rings never mirror). Each leaf is one thing recorded, placed
 * inside out by date; a hard moment is a rose heart. An area with nothing in
 * it says so in words on its label. The labels on the ring are the way in:
 * each is a button that opens its area. A leaf is a button too (its words).
 *
 * The labels keep the map's `dev-map-tile` / `data-tone` contract so the
 * rendered sweep's verdict measure still compares the quiet areas' paint
 * (they must share one neutral paint: never a state colour).
 */
export interface GrowthRingsProps {
  leaves: LeavesByDomain;
  open: DomainId;
  leafId?: string | null;
  name: string;
  copy: PortraitRingsCopy;
  t: (key: string) => string;
  onArea: (domain: DomainId) => void;
  onLeaf: (leaf: PortraitLeaf) => void;
  compact?: boolean;
}

export default function GrowthRings({ leaves, open, leafId, name, copy, t, onArea, onLeaf, compact = false }: GrowthRingsProps) {
  const ids = new Set<string>();
  let areas = 0;
  for (const d of DOMAIN_IDS) { if (leaves[d].length) areas++; for (const l of leaves[d]) ids.add(l.id); }
  const things = ids.size;
  const centre = things === 0 ? copy.centreNone : fill(areas === 1 ? copy.centreOne : copy.centre, { n: things, k: areas });
  const label = fill(copy.ringsLabel, { name, area: domainName(open, t) });
  const drawn = DOMAIN_IDS.map((d) => ({ d, ...leafSlots(d, leaves[d]) }));

  return (
    <figure className={`pr-rings${compact ? " compact" : ""}`} data-testid="growth-rings" dir="ltr" aria-label={label} style={{ aspectRatio: `${FRAME.w} / ${FRAME.h}` }}>
      <svg viewBox={`${FRAME.x} ${FRAME.y} ${FRAME.w} ${FRAME.h}`} aria-hidden="true" focusable="false" className="pr-svg">
        {DOMAIN_IDS.map((d) => {
          const on = d === open;
          const quiet = leaves[d].length === 0;
          return (
            <path key={d} d={wedgePath(d)} data-wedge={d}
              fill={on ? areaWash(d) : quiet ? "var(--arbor-paper)" : "var(--arbor-paper-elevated)"}
              stroke={on ? areaInk(d) : "var(--pr-wedge-ink)"} strokeOpacity={on ? 1 : 0.4}
              strokeWidth={on ? 2.5 : 1.5}
              strokeDasharray={quiet && !on ? "5 5" : undefined} />
          );
        })}
        <circle cx={RING.cx} cy={RING.cy} r={RING.inner - 8} fill="var(--arbor-paper-elevated)" stroke="var(--pr-wedge-ink)" strokeOpacity={0.4} strokeWidth={1} />
        {drawn.map(({ d, drawn: list, slots }) => list.map((leaf, k) => {
          const s = slots[k];
          const on = leaf.id === leafId;
          const hard = leaf.kind === "hard";
          return (
            <g key={`${d}:${leaf.id}`} transform={`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) rotate(${(hard ? 0 : s.rotate).toFixed(1)}) scale(${on ? 1.75 : 1.4})`} data-leaf={leaf.id} data-kind={leaf.kind}>
              <path d={hard ? HEART_PATH : LEAF_PATH} fill={hard ? "var(--arbor-pink-ink)" : areaInk(d)} stroke={on ? "var(--arbor-ink)" : "var(--arbor-paper-elevated)"} strokeWidth={on ? 2 : 1} />
              {!hard && <path d="M0,-8 L0,8" stroke="var(--arbor-paper-elevated)" strokeWidth={0.9} strokeLinecap="round" opacity={0.7} />}
            </g>
          );
        }))}
        <text x={RING.cx} y={RING.cy + 6} textAnchor="middle" className="pr-centre" direction={/[\u0590-\u05FF]/.test(centre) ? "rtl" : "ltr"}>{centre}</text>
      </svg>
      {drawn.map(({ d, drawn: list, slots }) => list.map((leaf, k) => {
        const spot = frameSpot(slots[k].x, slots[k].y);
        return (
          <button key={`b:${d}:${leaf.id}`} type="button" className="pr-leaf-hit" data-testid="ring-leaf" data-domain={d}
            aria-pressed={leaf.id === leafId} aria-label={`${domainShortName(d, t)}: ${leaf.at.slice(0, 10)}`}
            style={{ left: `${spot.left}%`, top: `${spot.top}%` }} onClick={() => onLeaf(leaf)} />
        );
      }))}
      {DOMAIN_IDS.map((d) => {
        const n = leaves[d].length;
        const quiet = n === 0;
        const on = d === open;
        const spot = labelSpot(d, compact ? 292 : 298);
        return (
          <button key={`l:${d}`} type="button" className={`pr-label${on ? " on" : ""}${quiet ? " quiet" : ""}`}
            data-testid="dev-map-tile" data-domain={d} data-tone={quiet ? "quiet" : "recorded"} aria-pressed={on}
            style={{ left: `${spot.left}%`, top: `${spot.top}%`, ...(on ? { background: areaInk(d) } : quiet ? {} : { color: areaInk(d) }) }}
            onClick={() => onArea(d)}>
            <span className="pr-label-t">{quiet ? domainShortName(d, t) : fill(copy.labelCount, { area: domainShortName(d, t), n })}</span>
            {quiet && <span className="pr-label-none" data-testid="dev-map-none">{copy.nothingYet}</span>}
          </button>
        );
      })}
    </figure>
  );
}

/** The rings' key: a leaf, a hard moment's rose heart, an area with nothing yet. */
export function RingsLegend({ copy }: { copy: PortraitRingsCopy }) {
  return (
    <ul className="pr-legend" aria-hidden="true">
      <li><svg width="14" height="18" viewBox="-8 -12 16 24"><path d={LEAF_PATH} fill="var(--arbor-clay)" /></svg>{copy.legendLeaf}</li>
      <li><svg width="16" height="16" viewBox="-10 -9 20 18"><path d={HEART_PATH} fill="var(--arbor-pink-ink)" /></svg>{copy.legendHard}</li>
      <li><svg width="16" height="12" viewBox="0 0 16 12"><rect x="1" y="1" width="14" height="10" rx="3" fill="none" stroke="var(--arbor-muted)" strokeDasharray="3 2" /></svg>{copy.legendNone}</li>
    </ul>
  );
}
