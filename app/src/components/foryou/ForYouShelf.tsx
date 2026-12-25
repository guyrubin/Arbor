import React, { useMemo } from "react";
import { domainSoft } from "../../lib/domains/visuals";
import { DOMAIN_ART } from "../../lib/parentArt";
import { liveLearnCards } from "../../learn/learnCards";
import { MoreLink } from "../../design/primitives";
import { TOGETHER_FRAME_COPY } from "../together/togetherFrameCopy";
import { AreaForm } from "./AreaForm";
import { ATLAS_COPY } from "./atlas/atlasCopy";
import { buildAtlasIndex } from "./atlas/atlasIndex";
import { atlasHref } from "./atlas/atlasRoute";
import type { ForYouWeekCopy } from "./forYouWeekCopy";

/**
 * For you › This week: the shelf under the lead piece. The eight areas, each by its own
 * picture, opening that area in the Atlas (addresses the Atlas already has). Only areas that
 * hold an eligible read are shown; the count is reads on the shelf, never about the child.
 */
export function ForYouShelf({ c, lang, desk }: { c: ForYouWeekCopy; lang: "en" | "he"; desk: boolean }) {
  const areas = useMemo(
    () => buildAtlasIndex(liveLearnCards()).layers.find((l) => l.id === "child")?.domains.filter((d) => d.available && d.area) ?? [],
    [],
  );
  if (areas.length === 0) return null;
  return (
    <section className="fyw-shelf" aria-labelledby="fyw-shelf-t" data-testid="foryou-shelf">
      <div className="fyw-shelf-head">
        <h2 className="fyw-title" id="fyw-shelf-t">{c.shelfTitle}</h2>
        <MoreLink href={atlasHref({})}>{c.shelfOpen}</MoreLink>
      </div>
      <ul className="fyw-shelf-row">
        {areas.map((d) => (
          <li key={d.id}>
            <a className="fyw-tile" href={atlasHref({ lens: "child", d: d.id })} data-testid={`foryou-shelf-${d.id}`} style={{ "--fyw-ground": domainSoft(d.area!) } as React.CSSProperties}>
              <span className="fyw-tile-art"><AreaForm art={DOMAIN_ART[d.area!]} width={desk ? 108 : 104} ratio={0.78} zoom={1} /></span>
              <b>{TOGETHER_FRAME_COPY[lang].areas[d.area!]}</b>
              <span className="fyw-small">{ATLAS_COPY[lang].overview.reads(String(d.cardIds.length))}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

