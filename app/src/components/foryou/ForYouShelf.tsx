import React, { useMemo } from "react";
import { DOMAIN_ART } from "../../lib/parentArt";
import { liveLearnCards } from "../../learn/learnCards";
import { MoreLink } from "../../design/primitives";
import { TOGETHER_FRAME_COPY } from "../together/togetherFrameCopy";
import { CoverArt } from "./CoverArt";
import { ATLAS_COPY } from "./atlas/atlasCopy";
import { buildAtlasIndex } from "./atlas/atlasIndex";
import { atlasHref } from "./atlas/atlasRoute";
import type { ForYouWeekCopy } from "./forYouWeekCopy";

/**
 * For you › This week: the shelf under the lead piece. The eight areas, each by its own
 * picture, opening that area in the Atlas (addresses the Atlas already has). Only areas that
 * hold an eligible read are shown; the count is reads on the shelf, never about the child.
 */
export function ForYouShelf({ c, lang }: { c: ForYouWeekCopy; lang: "en" | "he" }) {
  const areas = useMemo(
    () => buildAtlasIndex(liveLearnCards()).layers.find((l) => l.id === "child")?.domains.filter((d) => d.available && d.area) ?? [],
    [],
  );
  if (areas.length === 0) return null;
  return (
    <section className="fyw-shelf" aria-labelledby="fyw-shelf-t" data-testid="foryou-shelf">
      <div className="fyw-shelf-head">
        <h2 className="fyw-hd" id="fyw-shelf-t">{c.shelfTitle}</h2>
        <MoreLink href={atlasHref({})}>{c.shelfOpen}</MoreLink>
      </div>
      <ul className="fyw-shelf-row">
        {areas.map((d) => (
          <li key={d.id}>
            <a className="fyw-tile" href={atlasHref({ lens: "child", d: d.id })} data-testid={`foryou-shelf-${d.id}`} style={{ "--tile": `var(--arbor-tile-${d.area})`, "--tile-on": `var(--arbor-tile-${d.area}-on)` } as React.CSSProperties}>
              <CoverArt art={DOMAIN_ART[d.area!]} />
              <span className="fyw-col">
                <b>{TOGETHER_FRAME_COPY[lang].areas[d.area!]}</b>
                <span className="n">{ATLAS_COPY[lang].overview.reads(String(d.cardIds.length))}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

