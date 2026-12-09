import React, { useState } from "react";
import type { AtlasCopy } from "./atlasCopy";
import type { AtlasDomain } from "./atlasIndex";
import { FIGURE_LINKS, type FigureLinkId } from "./atlasTaxonomy";

/**
 * Arbor 3.0 V15 Lane A — the person at the centre of the map (R1).
 *
 * A neutral, authored figure from simple shapes (a head and a shoulder line,
 * no face, no organs, no body localisation) inside two rings: the inner ring is
 * the person, the outer ring what surrounds them. Five numbered points sit on
 * the rings and open the five Human psychology domains. The points are an
 * index, not a body map: nothing is placed "in" the head or the chest.
 *
 * Accessibility: the drawing is one named image (role=img); the five links are a
 * real ordered list of anchors beside it, each named and numbered to match
 * the drawing, so keyboard, screen reader and touch use the same controls.
 */

type Side = "start" | "end" | "bottom";
const POINTS: Record<FigureLinkId, { n: number; x: number; y: number; side: Side; row: "top" | "low" }> = {
  // inner ring r=100 around (160,170); relation on the outer ring r=150.
  emotion: { n: 2, x: 78, y: 113, side: "start", row: "top" },
  cognition: { n: 3, x: 242, y: 113, side: "end", row: "top" },
  state: { n: 1, x: 78, y: 227, side: "start", row: "low" },
  identity: { n: 4, x: 242, y: 227, side: "end", row: "low" },
  relation: { n: 5, x: 160, y: 320, side: "bottom", row: "low" },
};

export function AtlasFigure({ domains, c, hrefOf, lang }: {
  domains: readonly AtlasDomain[];
  c: AtlasCopy;
  hrefOf: (domainId: string) => string;
  lang: "en" | "he";
}) {
  const [hot, setHot] = useState<FigureLinkId | null>(null);
  const byId = new Map(domains.map((d) => [d.id, d]));
  const links = FIGURE_LINKS.filter((id) => byId.has(id)).sort((a, b) => POINTS[a].n - POINTS[b].n);

  const chip = (id: FigureLinkId) => {
    const d = byId.get(id)!;
    const p = POINTS[id];
    return (
      <li key={id} className={`atl-fig-chip side-${p.side} row-${p.row}${hot === id ? " hot" : ""}`}>
        <a
          href={hrefOf(id)}
          className="atl-fig-link"
          data-atlas-key={`d:${id}`}
          data-testid={`atlas-figure-link-${id}`}
          onMouseEnter={() => setHot(id)} onMouseLeave={() => setHot(null)}
          onFocus={() => setHot(id)} onBlur={() => setHot(null)}
        >
          <span className="atl-fig-n" aria-hidden="true">{p.n}</span>
          <span className="atl-fig-txt">
            <b>{d.label[lang]}</b>
            <span>{c.person.links[id]}</span>
          </span>
          <span className="atl-fig-count">{c.person.reads(String(d.cardIds.length))}</span>
        </a>
        {p.side !== "bottom" && <span className="atl-fig-lead" aria-hidden="true" />}
      </li>
    );
  };

  return (
    <div className="atl-fig" data-testid="atlas-figure">
      <svg className="atl-fig-svg" viewBox="0 0 320 360" role="img" aria-label={c.person.figureLabel} focusable="false">
        <title>{c.person.figureLabel}</title>
        <circle className="ring-out" cx="160" cy="170" r="150" />
        <circle className="ring-in" cx="160" cy="170" r="100" />
        {/* the person: a head and a shoulder line, nothing more */}
        <ellipse className="ground" cx="160" cy="262" rx="62" ry="9" />
        <circle className="person" cx="160" cy="124" r="27" />
        <path className="person" d="M104 252 C104 196 130 166 160 166 C190 166 216 196 216 252 Z" />
        {links.map((id) => {
          const p = { ...POINTS[id], x: lang === "he" ? 320 - POINTS[id].x : POINTS[id].x };
          // RTL: the start column is on the right, so the drawing's points swap sides (text is never mirrored).
          const toStart = lang === "he" ? "H320" : "H0";
          const toEnd = lang === "he" ? "H0" : "H320";
          const lead = p.side === "start" ? `M${p.x} ${p.y} ${toStart}` : p.side === "end" ? `M${p.x} ${p.y} ${toEnd}` : `M${p.x} ${p.y} V360`;
          return (
            <g key={id} className={`pt${hot === id ? " hot" : ""}`} onMouseEnter={() => setHot(id)} onMouseLeave={() => setHot(null)}>
              <path className="lead" d={lead} />
              <a href={hrefOf(id)} tabIndex={-1} aria-hidden="true">
                <circle className="dot" cx={p.x} cy={p.y} r="15" />
                <text className="dot-n" x={p.x} y={p.y + 4.5} textAnchor="middle">{p.n}</text>
              </a>
            </g>
          );
        })}
      </svg>
      <ol className="atl-fig-list" aria-label={c.person.listTitle}>
        {links.map(chip)}
      </ol>
    </div>
  );
}
