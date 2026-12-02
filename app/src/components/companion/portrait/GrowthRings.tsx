import React from "react";
import { DOMAIN_IDS, domainName, domainShortName, type DomainId } from "../../../lib/domains/registry";
import {
  FRAME, HEART_PATH, LEAF_PATH, RING, areaAngle, areaInk, ringPoint, areaWash, frameSpot, labelSpot, leafSlots, wedgePath,
  type LeavesByDomain, type PortraitLeaf,
} from "./portraitRings";
import { fill, type PortraitRingsCopy } from "./portraitRingsCopy";
import { fmtDayMonth } from "../../../lib/formatDate";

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
  lang?: "en" | "he";
}

export default function GrowthRings({ leaves, open, leafId, name, copy, t, onArea, onLeaf, compact = false, lang = "en" }: GrowthRingsProps) {
  const ids = new Set<string>();
  let areas = 0;
  for (const d of DOMAIN_IDS) { if (leaves[d].length) areas++; for (const l of leaves[d]) ids.add(l.id); }
  const things = ids.size;
  const centre = things === 0 ? copy.centreNone : fill(areas === 1 ? copy.centreOne : copy.centre, { n: things, k: areas });
  const label = fill(copy.ringsLabel, { name, area: domainName(open, t) });
  const drawn = DOMAIN_IDS.map((d) => ({ d, ...leafSlots(d, leaves[d]) }));
  // Polish 2 Dec (B-Portrait-D): the open wedge carries its dates along its
  // clockwise edge — the oldest leaf of each row, inside out — and "today" at the rim.
  const ticks = ((): { r: number; text: string; today?: boolean }[] => {
    const open_ = drawn.find((x) => x.d === open);
    if (!open_ || open_.drawn.length === 0) return [];
    const seen = new Map<number, string>();
    open_.drawn.forEach((leaf, k) => {
      const s = open_.slots[k];
      const r = Math.round(Math.hypot(s.x - RING.cx, s.y - RING.cy));
      if (!seen.has(r)) seen.set(r, leaf.at);
    });
    const rows = [...seen.entries()].sort((a, b) => a[0] - b[0]).map(([r, at]) => ({ r, text: fmtDayMonth(at, lang) as string }));
    return [...rows, { r: RING.outer + 12, text: copy.todayTick, today: true }];
  })();
  const tickDeg = areaAngle(open) + 24;

  return (
    <figure className={`pr-rings${compact ? " compact" : ""}`} data-testid="growth-rings" dir="ltr" aria-label={label} style={{ aspectRatio: `${FRAME.w} / ${FRAME.h}` }}>
      <svg viewBox={`${FRAME.x} ${FRAME.y} ${FRAME.w} ${FRAME.h}`} aria-hidden="true" focusable="false" className="pr-svg">
        <defs>
          <radialGradient id="pr-field" cx="50%" cy="50%" r="50%">
            <stop offset="35%" style={{ stopColor: "var(--arbor-paper-elevated)" }} />
            <stop offset="100%" style={{ stopColor: "var(--arbor-lav-soft)" }} />
          </radialGradient>
          <radialGradient id="pr-hub" cx="45%" cy="40%" r="60%">
            <stop offset="0%" style={{ stopColor: "var(--arbor-paper-elevated)" }} />
            <stop offset="100%" style={{ stopColor: "var(--arbor-clay-soft)" }} />
          </radialGradient>
        </defs>
        {/* B-Portrait-D: one field, the eight areas divided by quiet dashed spokes; only the open area is drawn. */}
        <circle cx={RING.cx} cy={RING.cy} r={RING.outer} fill="url(#pr-field)" stroke="var(--arbor-ink)" strokeWidth={2} />
        {DOMAIN_IDS.map((d) => {
          const [x0, y0] = ringPoint(RING.inner + 6, areaAngle(d) + 22.5);
          const [x1, y1] = ringPoint(RING.outer - 2, areaAngle(d) + 22.5);
          return <line key={`s:${d}`} x1={x0} y1={y0} x2={x1} y2={y1} stroke="var(--pr-wedge-ink)" strokeOpacity={0.55} strokeWidth={1.2} strokeDasharray="4 4" />;
        })}
        {DOMAIN_IDS.map((d) => (
          <path key={`w:${d}`} d={wedgePath(d)} data-wedge={d} fill={d === open ? areaWash(d) : "none"} stroke={d === open ? "var(--arbor-ink)" : "none"} strokeWidth={2} />
        ))}
        {DOMAIN_IDS.filter((d) => leaves[d].length === 0).map((d) => {
          const [x, y] = ringPoint((RING.inner + RING.outer) / 2 + 10, areaAngle(d));
          return <text key={`n:${d}`} x={x} y={y} textAnchor="middle" className="pr-wedge-none" data-testid="dev-map-none" direction={/[\u0590-\u05FF]/.test(copy.nothingYet) ? "rtl" : "ltr"}>{copy.nothingYet}</text>;
        })}
        {ticks.map((tk) => {
          const [x, y] = ringPoint(tk.r, tickDeg + (tk.today ? 2 : 0));
          return (
            <text key={`t:${tk.r}`} x={x} y={y + 4} className={`pr-tick${tk.today ? " today" : ""}`} data-testid="ring-date-tick"
              direction={lang === "he" ? "rtl" : "ltr"} textAnchor={(Math.cos((tickDeg * Math.PI) / 180) < -0.2) !== (lang === "he") ? "end" : "start"}>{tk.text}</text>
          );
        })}
        <circle cx={RING.cx} cy={RING.cy} r={RING.inner - 4} fill="var(--arbor-paper-elevated)" stroke="var(--pr-wedge-ink)" strokeOpacity={0.3} strokeWidth={1} />
        <circle cx={RING.cx} cy={RING.cy} r={RING.inner - 22} fill="url(#pr-hub)" />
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
      </svg>
      {(() => {
        const spot = frameSpot(RING.cx, RING.cy + RING.inner * 0.55);
        return <span className="pr-centre-pill" data-testid="rings-centre" style={{ left: `${spot.left}%`, top: `${spot.top}%` }}>{centre}</span>;
      })()}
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
            aria-label={quiet ? `${domainShortName(d, t)}, ${copy.nothingYet}` : undefined}
            style={{ left: `${spot.left}%`, top: `${spot.top}%`, ...(on ? { background: areaInk(d) } : quiet ? {} : { color: areaInk(d) }) }}
            onClick={() => onArea(d)}>
            <span className="pr-label-t">{quiet ? domainShortName(d, t) : fill(copy.labelCount, { area: domainShortName(d, t), n })}</span>
            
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
