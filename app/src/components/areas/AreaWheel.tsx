import React from "react";
import { DOMAIN_IDS, domainName, domainShortName, type DomainId } from "../../lib/domains/registry";
import { DOMAIN_ICONS } from "../../lib/domains/icons";
import { DOMAIN_TINT } from "../../lib/domains/visuals";
import { Icon } from "../ui/Icon";

/** One leaf per kept entry in a wedge, up to this many (the same cap as the area list's leaves). */
export const WHEEL_LEAVES = 6;

const SIZE = 236;
const C = SIZE / 2;
const R = 92; // the wheel
const HUB = 30; // the centre disc
const NODE_R = R + 6; // icon nodes sit on the rim

const polar = (r: number, deg: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return { x: C + r * Math.cos(a), y: C + r * Math.sin(a) };
};

/** Leaf positions inside a wedge: two staggered columns from the hub outwards. */
export function wedgeLeafSpots(n: number, mid: number): { x: number; y: number; rot: number }[] {
  const out: { x: number; y: number; rot: number }[] = [];
  for (let i = 0; i < Math.min(n, WHEEL_LEAVES); i += 1) {
    const ring = Math.floor(i / 2);
    const side = i % 2 === 0 ? -1 : 1;
    const r = HUB + 16 + ring * 15;
    const p = polar(r, mid + side * (n === 1 ? 0 : 7 - ring));
    out.push({ ...p, rot: mid });
  }
  return out;
}

/**
 * ANSWER-12 (CAP-Areas desk) — the compact wheel above the area list: the
 * eight areas as wedges in registry order, a small icon node on the rim of
 * each, one leaf per kept entry (capped), the open area's wedge lit and its
 * count in the centre pill. It draws the SAME counts as the list beneath it
 * and the Portrait's rings (S5C2-01: `keptByArea` of the Portrait's leaves),
 * so no page tells a parent two numbers for one area.
 * Counts only: no ranking, no fill level, no colour that reads good or bad.
 * The nodes mirror the list's buttons for the pointer; the list stays the one
 * keyboard and screen-reader control (the wheel is hidden from both).
 */
export default function AreaWheel({ counts, open, name, nothingYet, onArea, t }: {
  counts: Record<DomainId, number>;
  open: DomainId;
  name: string;
  nothingYet: string;
  onArea: (d: DomainId) => void;
  t: (key: string) => string;
}) {
  const step = 360 / DOMAIN_IDS.length;
  const openN = counts[open] ?? 0;
  return (
    <div className="ar-wheel-in" aria-hidden="true" data-testid="area-wheel-drawing">
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} focusable="false">
        <circle cx={C} cy={C} r={R} className="ar-wheel-rim" />
        {DOMAIN_IDS.map((d, i) => {
          const a0 = i * step - step / 2;
          const a1 = a0 + step;
          const p0 = polar(R, a0);
          const p1 = polar(R, a1);
          const isOpen = d === open;
          return (
            <g key={d} data-tint={DOMAIN_TINT[d]} data-wedge={d} data-count={counts[d] ?? 0} data-open={isOpen || undefined} onClick={() => onArea(d)}>
              <path d={`M${C} ${C} L${p0.x} ${p0.y} A${R} ${R} 0 0 1 ${p1.x} ${p1.y} Z`} className={`ar-wedge${isOpen ? " open" : ""}`} />
              {wedgeLeafSpots(counts[d] ?? 0, i * step).map((s, k) => (
                <path key={k} className="ar-wheel-leaf" transform={`translate(${s.x} ${s.y}) rotate(${s.rot})`} d="M0 -6 C4 -3 4 3 0 6 C-4 3 -4 -3 0 -6Z" />
              ))}
            </g>
          );
        })}
        <circle cx={C} cy={C} r={HUB} className="ar-wheel-hub" />
      </svg>
      {DOMAIN_IDS.map((d, i) => {
        const p = polar(NODE_R, i * step);
        return (
          <button key={d} type="button" tabIndex={-1} className="ar-wheel-node" data-tint={DOMAIN_TINT[d]} data-open={d === open || undefined}
            style={{ left: p.x, top: p.y }} onClick={() => onArea(d)} title={domainName(d, t)} aria-label={domainName(d, t)} data-testid={`area-wheel-node-${d}`}>
            <Icon name={DOMAIN_ICONS[d]} size={14} />
          </button>
        );
      })}
      <div className="ar-wheel-centre">
        <span className="ar-wheel-name">{name}</span>
        <span className="ar-wheel-pill" data-tint={DOMAIN_TINT[open]} data-testid="area-wheel-pill">
          {openN > 0 ? <>{domainShortName(open, t)}·<span className="arbor-num">{openN}</span></> : <>{domainShortName(open, t)} · {nothingYet}</>}
        </span>
      </div>
    </div>
  );
}
