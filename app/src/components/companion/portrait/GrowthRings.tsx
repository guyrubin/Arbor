import React from "react";
import { DOMAIN_IDS, domainName, domainShortName, type DomainId } from "../../../lib/domains/registry";
import {
  FRAME, HARD_MARK, HEART_PATH, LEAF_PATH, RING, areaAngle, areaHue, areaInk, ringPoint, areaWash, frameSpot, labelSpot, leafSlots, wedgePath,
  type LeavesByDomain, type PortraitLeaf,
} from "./portraitRings";
import { fill, type PortraitRingsCopy } from "./portraitRingsCopy";
import { fmtDayMonth } from "../../../lib/formatDate";

/**
 * H15 (Arbor 2.0) — the growth rings (B-Portrait-D). Eight wedges, the same
 * size and the same strength whatever they hold, clockwise from the top in both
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
  // 25 Dec: a date is written only where it stands clear of the next area's leaves, and a phone
  // writes none (the area's sheet lists every date): the rings stay legible in both languages.
  const tickDeg = areaAngle(open) + 25;
  const tickBefore = Math.cos((tickDeg * Math.PI) / 180) < -0.2;
  const ticks = ((): { r: number; text: string; today?: boolean }[] => {
    if (compact) return [];
    const open_ = drawn.find((x) => x.d === open);
    if (!open_ || open_.drawn.length === 0) return [];
    const seen = new Map<number, string>();
    open_.drawn.forEach((leaf, k) => {
      const s = open_.slots[k];
      const r = Math.round(Math.hypot(s.x - RING.cx, s.y - RING.cy));
      if (!seen.has(r)) seen.set(r, leaf.at);
    });
    const rows = [...seen.entries()].sort((a, b) => a[0] - b[0]).map(([r, at]) => ({ r, text: fmtDayMonth(at, lang) as string }));
    const others = drawn.filter((x) => x.d !== open).flatMap((x) => x.slots);
    const clear = rows.filter(({ r }) => { const [x, y] = ringPoint(r, tickDeg); return others.every((o) => Math.abs(o.x - (x + (tickBefore ? -30 : 30))) > 46 || Math.abs(o.y - y) > 22); });
    return [...clear, { r: RING.outer - 14, text: copy.todayTick, today: true }];
  })();
  const dir = lang === "he" ? "rtl" as const : "ltr" as const;
  const at = (spot: { left: number; top: number }): React.CSSProperties => ({ left: `${spot.left}%`, top: `${spot.top}%` });

  return (
    <figure className={`pr-rings${compact ? " compact" : ""}`} data-testid="growth-rings" dir="ltr" aria-label={label} style={{ aspectRatio: `${FRAME.w} / ${FRAME.h}` }}>
      <svg viewBox={`${FRAME.x} ${FRAME.y} ${FRAME.w} ${FRAME.h}`} aria-hidden="true" focusable="false" className="pr-svg">
        {/* 25 Dec: a white plate of eight petals. Every petal wears its area's own soft tint at one
            strength, whatever it holds (identity, never a measure); the open one is outlined. */}
        <circle cx={RING.cx} cy={RING.cy} r={RING.outer + 10} className="pr-plate" />
        {DOMAIN_IDS.map((d) => (
          <path key={`w:${d}`} d={wedgePath(d)} data-wedge={d} fill={areaWash(d)} stroke={d === open ? areaInk(d) : areaWash(d)} strokeWidth={d === open ? 3 : 6} strokeLinejoin="round" />
        ))}
        <circle cx={RING.cx} cy={RING.cy} r={RING.inner - 8} fill="var(--arbor-paper-elevated)" />
        {drawn.map(({ d, drawn: list, slots }) => list.map((leaf, k) => {
          const s = slots[k];
          const on = leaf.id === leafId;
          const hard = leaf.kind === "hard";
          return (
            <g key={`${d}:${leaf.id}`} transform={`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) rotate(${(hard ? 0 : s.rotate).toFixed(1)}) scale(${on ? 2 : compact ? 1.75 : 1.6})`} data-leaf={leaf.id} data-kind={leaf.kind}>
              <path d={hard ? HEART_PATH : LEAF_PATH} fill={hard ? HARD_MARK : areaHue(d)} stroke={on ? "var(--arbor-ink)" : "var(--arbor-paper-elevated)"} strokeWidth={on ? 2 : 1} />
              {!hard && <path d="M0,-8 L0,8" stroke="var(--arbor-paper-elevated)" strokeWidth={0.9} strokeLinecap="round" opacity={0.7} />}
            </g>
          );
        }))}
      </svg>
      {/* Words over the drawing are HTML, not SVG text: they keep their size when the rings shrink
          to a phone, and each carries the page's own reading direction inside the unmirrored figure. */}
      <span className="pr-centre-pill" data-testid="rings-centre" dir={dir} style={at(frameSpot(RING.cx, RING.cy))}>
        {centre.split(" · ").map((part, i) => <React.Fragment key={part}>{i > 0 && <span className="pr-centre-sep"> · </span>}<span>{part}</span></React.Fragment>)}
      </span>
      {DOMAIN_IDS.filter((d) => leaves[d].length === 0).map((d) => (
        <span key={`n:${d}`} className="pr-wedge-none" data-testid="dev-map-none" dir={dir} aria-hidden="true" style={at(frameSpot(...ringPoint((RING.inner + RING.outer) / 2, areaAngle(d))))}>{copy.nothingYet}</span>
      ))}
      {ticks.map((tk) => (
        <span key={`t:${tk.r}`} className={`pr-tick${tk.today ? " today" : ""}${tickBefore ? " before" : ""}`} data-testid="ring-date-tick" dir={dir} aria-hidden="true" style={at(frameSpot(...ringPoint(tk.r, tickDeg)))}>{tk.text}</span>
      ))}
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
        const spot = labelSpot(d, Math.abs(Math.sin((areaAngle(d) * Math.PI) / 180)) > 0.9 ? 312 : compact ? 298 : 304);
        return (
          <button key={`l:${d}`} type="button" className={`pr-label${on ? " on" : ""}${quiet ? " quiet" : ""}`}
            dir={dir} data-testid="dev-map-tile" data-domain={d} data-tone={quiet ? "quiet" : "recorded"} aria-pressed={on}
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
      <li><svg width="16" height="16" viewBox="-10 -9 20 18"><path d={HEART_PATH} fill={HARD_MARK} /></svg>{copy.legendHard}</li>
      <li><svg width="16" height="12" viewBox="0 0 16 12"><rect x="1" y="1" width="14" height="10" rx="3" fill="none" stroke="var(--arbor-muted)" strokeDasharray="3 2" /></svg>{copy.legendNone}</li>
    </ul>
  );
}
