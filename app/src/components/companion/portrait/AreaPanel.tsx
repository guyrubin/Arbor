import { AreaHeading } from "../../scene/AreaHeading";
import { DOMAIN_ART } from "../../../lib/parentArt";
import React from "react";
import { useArbor } from "../../../context/ArborContext";
import { useLanguage } from "../../../context/LanguageContext";
import { domainName, domainShortName, type DomainId } from "../../../lib/domains/registry";
import { fmtDayV10 as fmtDay } from "../../../lib/formatDate";
import { routeHash } from "../../../lib/routes";
import { leafStory } from "./LeafSource";
import type { PortraitLeaf } from "./portraitRings";
import AreaHelp from "./AreaHelp";
import { fill, type PortraitRingsCopy } from "./portraitRingsCopy";

/** The fixed "Worried?" line: always the same words, always to Care (H15). */
export function WorriedLine({ name, copy, gender }: { name: string; copy: PortraitRingsCopy; gender?: string | null }) {
  return (
    <div role="note" className="pr-worried" data-testid="portrait-worried" aria-label={fill(copy.worriedTitle, { name }, gender)}>
      <p className="pr-worried-t">{fill(copy.worriedTitle, { name }, gender)}</p>
      <p className="pr-worried-b">{copy.worriedBody}</p>
      <a className="pr-link" href={`#${routeHash("consult")}`} data-testid="portrait-worried-care">{copy.openCare}</a>
    </div>
  );
}

export interface AreaPanelProps {
  domain: DomainId;
  leaves: readonly PortraitLeaf[];
  name: string;
  copy: PortraitRingsCopy;
  onLeaf: (leaf: PortraitLeaf) => void;
  onExplore: () => void;
  /** Arbor's next-to-notice pick in this area, when there is one. */
  suggest?: React.ReactNode;
}

/** The rows under the newest thing before "See all" takes over (Moments holds every one). */
const ROWS = 5;

/**
 * Painted home (28 Dec 2026) — the open area as one calm panel: its name, the
 * newest thing kept there in the family's own words, set large with its date,
 * then the rest as plain dated rows, newest first as in Moments. Each opens its
 * source. "Nothing recorded here yet" is said plainly (with Arbor's one next to
 * notice); help in the area and the fixed "Worried?" line to Care follow.
 */
export default function AreaPanel({ domain, leaves, name, copy, onLeaf, onExplore, suggest }: AreaPanelProps) {
  const { childProfile, milestones, behaviorLogs } = useArbor();
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const gender = childProfile.gender ?? null;
  const n = leaves.length;
  const short = domainShortName(domain, t);
  const row = (leaf: PortraitLeaf, lead: boolean) => {
    const story = leafStory(leaf, { copy, t, milestones, logs: behaviorLogs ?? [], gender });
    const hard = leaf.kind === "hard";
    // The family's words are quoted; a catalogue row's title never is.
    const said = story.words && leaf.kind !== "seen" ? t("elev.loop.ms.quoted", { text: story.words }) : story.title;
    return (
      <li key={leaf.id}>
        <button type="button" className={`pr-item${lead ? " lead" : ""}`} data-testid="area-item" data-leaf={leaf.id} onClick={() => onLeaf(leaf)}>
          <span className="pr-item-t" dir="auto">{said}</span>
          <span className="pr-item-s">
            <time dateTime={leaf.at}>{fmtDay(leaf.at, lang)}</time>
            <span>{hard ? copy.hardMoment : story.how}</span>
          </span>
        </button>
      </li>
    );
  };
  const newestFirst = [...leaves].reverse();
  const shown = newestFirst.slice(0, 1 + ROWS);
  return (
    <div className="pr-panel" data-area={domain}>
    <section className="pr-area" data-testid="ms-open-area" data-domain={domain} aria-labelledby="ms-area-title">
      <div className="pr-area-top">
        <h2 className="pr-area-title" id="ms-area-title"><AreaHeading art={DOMAIN_ART[domain]}>{domainName(domain, t)}</AreaHeading></h2>
        {n > 0 && <a className="pr-link" href={`#${routeHash("timeline", { view: "areas", area: domain })}`} data-testid="area-every-item">{n > shown.length ? fill(copy.seeAll, { n }) : copy.everyItem}</a>}
      </div>
      {n > 0 ? (
        <ol className="pr-items" data-testid="area-items" aria-label={copy.everyItem}>{shown.map((leaf, i) => row(leaf, i === 0))}</ol>
      ) : (
        <>
          <div className="pr-none" data-testid="area-none">
            <p className="pr-none-t">{copy.noneTitle}</p>
            <p className="pr-none-b">{fill(copy.noneBody, { name }, gender)}</p>
          </div>
          {suggest && <div className="pr-suggest">{suggest}</div>}
        </>
      )}
    </section>
    {/* Outside the area's own section: the help rows carry minutes and program weeks, never a count of the child's record. */}
    <AreaHelp domain={domain} copy={copy} />
    <button type="button" className="pr-link" data-testid="area-explore" onClick={onExplore}>{fill(copy.askAbout, { area: short })}</button>
    <WorriedLine name={name} copy={copy} gender={gender} />
    </div>
  );
}
