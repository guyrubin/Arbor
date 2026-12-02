import React from "react";
import { useArbor } from "../../../context/ArborContext";
import { useLanguage } from "../../../context/LanguageContext";
import { domainName, domainShortName, type DomainId } from "../../../lib/domains/registry";
import { DOMAIN_ICONS } from "../../../lib/domains/icons";
import { fmtDayV10 as fmtDay } from "../../../lib/formatDate";
import { routeHash } from "../../../lib/routes";
import { Icon } from "../../ui/Icon";
import { leafStory } from "./LeafSource";
import { HARD_MARK, areaHue, areaInk, areaWash, type PortraitLeaf } from "./portraitRings";
import { fill, type PortraitRingsCopy } from "./portraitRingsCopy";

/** The fixed "Worried?" line: always the same words, always to Care (H15). */
export function WorriedLine({ name, copy, gender }: { name: string; copy: PortraitRingsCopy; gender?: string | null }) {
  return (
    <aside className="pr-worried" data-testid="portrait-worried" aria-label={fill(copy.worriedTitle, { name }, gender)}>
      <Icon name="health_and_safety" size={20} />
      <div>
        <p className="pr-worried-t">{fill(copy.worriedTitle, { name }, gender)}</p>
        <p className="pr-worried-b">{copy.worriedBody}</p>
        <a className="pr-link" href={`#${routeHash("consult")}`} data-testid="portrait-worried-care">{copy.openCare}</a>
      </div>
    </aside>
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

/**
 * H15 (Arbor 2.0) — the open area beside the rings (B-Portrait-D): how many
 * things are recorded (a count, never a measure), first and latest, every
 * item with its date and how it got here (each opens its leaf), "Nothing
 * recorded here yet" said plainly, Arbor's one next-to-notice, and the fixed
 * "Worried?" line to Care.
 */
export default function AreaPanel({ domain, leaves, name, copy, onLeaf, onExplore, suggest }: AreaPanelProps) {
  const { childProfile, milestones, behaviorLogs } = useArbor();
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const gender = childProfile.gender ?? null;
  const n = leaves.length;
  const first = leaves[0];
  const latest = leaves[n - 1];
  const short = domainShortName(domain, t);
  return (
    <section className="pr-area" data-testid="ms-open-area" data-domain={domain} aria-labelledby="ms-area-title">
      <p className="pr-crumb">{fill(copy.areaCrumb, { name, area: short })}</p>
      <div className="pr-area-head">
        <span className="pr-area-glyph" aria-hidden="true" style={{ background: areaWash(domain), color: areaInk(domain) }}><Icon name={DOMAIN_ICONS[domain]} size={22} /></span>
        <h2 className="pr-area-title" id="ms-area-title">{domainName(domain, t)}</h2>
      </div>
      {n > 0 ? (
        <>
          <div className="pr-stats">
            <p className="pr-count" data-testid="area-count"><b className="arbor-num pr-big">{n}</b> <span>{n === 1 ? copy.thingsSeenOne : copy.thingsSeenMany}</span></p>
            <dl className="pr-span">
            <div><dt>{copy.first}</dt><dd><time dateTime={first.at}>{fmtDay(first.at, lang)}</time></dd></div>
            <div><dt>{copy.latest}</dt><dd><time dateTime={latest.at}>{fmtDay(latest.at, lang)}</time></dd></div>
            </dl>
          </div>
          <h3 className="pr-sub">{copy.everyItem}</h3>
          <ol className="pr-items" data-testid="area-items">
            {leaves.map((leaf) => {
              const story = leafStory(leaf, { copy, t, milestones, logs: behaviorLogs ?? [], gender });
              const hard = leaf.kind === "hard";
              return (
                <li key={leaf.id}>
                  <button type="button" className={`pr-item${hard ? " hard" : ""}`} data-testid="area-item" data-leaf={leaf.id} onClick={() => onLeaf(leaf)}>
                    <span className="pr-dot" aria-hidden="true" style={{ background: hard ? HARD_MARK : areaHue(domain) }} />
                    <span className="pr-item-main">
                      <span className="pr-item-t" dir="auto">{story.words && leaf.kind !== "seen" ? story.words : story.title}</span>
                      <span className="pr-item-s"><time dateTime={leaf.at}>{fmtDay(leaf.at, lang)}</time> · {hard ? copy.hardMoment : story.how}</span>
                    </span>
                    <Icon name="chevron_right" size={18} className="rtl:-scale-x-100" />
                  </button>
                </li>
              );
            })}
          </ol>
        </>
      ) : (
        <div className="pr-none" data-testid="area-none">
          <p className="pr-none-t">{copy.noneTitle}</p>
          <p className="pr-none-b">{fill(copy.noneBody, { name }, gender)}</p>
        </div>
      )}
      {suggest && <div className="pr-suggest">{suggest}</div>}
      <div className="pr-doors">
        <a className="pr-link" href={`#${routeHash("milestones", { area: domain })}`} data-testid="area-milestones">{copy.allMilestones}</a>
        <a className="pr-link" href={`#${routeHash("timeline", { view: "areas", area: domain })}`}>{fill(copy.openMoments, { area: short })}</a>
        <button type="button" className="pr-link" data-testid="area-explore" onClick={onExplore}>{fill(copy.askAbout, { area: short })}</button>
      </div>
      <WorriedLine name={name} copy={copy} gender={gender} />
    </section>
  );
}
