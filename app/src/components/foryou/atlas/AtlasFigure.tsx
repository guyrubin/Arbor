import React, { useId, useState } from "react";
import type { AtlasCopy } from "./atlasCopy";
import type { AtlasDomain } from "./atlasIndex";
import { FIGURE_LINKS, type FigureLinkId } from "./atlasTaxonomy";

/** The rings index the topics around a person. Only the ordered list is interactive. */
const POINTS: Record<FigureLinkId, [number, number]> = {
  state: [52, 126], emotion: [52, 58], cognition: [148, 58], identity: [148, 126], relation: [100, 180],
};

export function AtlasFigure({ domains, c, hrefOf, lang }: {
  domains: readonly AtlasDomain[];
  c: AtlasCopy;
  hrefOf: (domainId: string) => string;
  lang: "en" | "he";
}) {
  const gradient = useId();
  const [focus, setFocus] = useState<FigureLinkId | null>(null);
  const [hover, setHover] = useState<FigureLinkId | null>(null);
  const active = hover ?? focus;
  const byId = new Map(domains.map((d) => [d.id, d]));
  const links = FIGURE_LINKS.filter((id) => byId.has(id));
  return (
    <div className="atl-fig" data-testid="atlas-figure">
      <svg className="atl-fig-svg" viewBox="0 0 200 200" role="img" aria-label={c.person.figureLabel} focusable="false">
        <defs>
          <linearGradient id={gradient} x1="0" x2="1" y1="0" y2="0.8">
            <stop stopColor="var(--pencil)" />
            <stop offset="0.55" stopColor="var(--sapphire)" />
            <stop offset="1" stopColor="var(--sapphire-deep)" />
          </linearGradient>
        </defs>
        <circle className="ring-out" cx="100" cy="92" r="88" />
        <circle className="ring-in" cx="100" cy="92" r="59" />
        <ellipse className="ground" cx="100" cy="143" rx="38" ry="3" />
        <g fill={`url(#${gradient})`}>
          <circle cx="100" cy="65" r="16" />
          <path d="M67 136 C67 110 81 87 100 87 S133 110 133 136 Q133 142 122 142 H78 Q67 142 67 136Z" />
        </g>
        {links.map((id, i) => {
          const [x, y] = POINTS[id];
          return (
            <g key={id} transform={`translate(${lang === "he" ? 200 - x : x} ${y})`} className={`pt${id === active ? " hot" : ""}`}>
              <circle className="dot" r="14" />
              <text className="dot-n" y="5" textAnchor="middle">{i + 1}</text>
            </g>
          );
        })}
      </svg>
      <ol className="atl-fig-list" aria-label={c.person.listTitle}>
        {links.map((id, i) => (
          <li key={id}>
            <a href={hrefOf(id)} className="atl-fig-link" data-atlas-key={`d:${id}`} data-testid={`atlas-figure-link-${id}`}
              onMouseEnter={() => setHover(id)} onMouseLeave={() => setHover(null)}
              onFocus={() => setFocus(id)} onBlur={() => setFocus(null)}>
              <span className="atl-fig-n" aria-hidden="true">{i + 1}</span>
              <b>{byId.get(id)!.label[lang]}</b>
            </a>
          </li>
        ))}
      </ol>
    </div>
  );
}
