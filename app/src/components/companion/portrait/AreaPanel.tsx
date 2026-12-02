import React from "react";
import { useArbor } from "../../../context/ArborContext";
import { useLanguage } from "../../../context/LanguageContext";
import { domainName, domainShortName, type DomainId } from "../../../lib/domains/registry";
import { fmtDayMonth, fmtDayV10 as fmtDay } from "../../../lib/formatDate";
import { routeHash } from "../../../lib/routes";
import { Icon } from "../../ui/Icon";
import { leafStory } from "./LeafSource";
import { HARD_MARK, areaAngle, areaHue, areaInk, areaWash, type PortraitLeaf } from "./portraitRings";
import AreaHelp from "./AreaHelp";
import { fill, type PortraitRingsCopy } from "./portraitRingsCopy";

/** The fixed "Worried?" line: always the same words, always to Care (H15). */
export function WorriedLine({ name, copy, gender }: { name: string; copy: PortraitRingsCopy; gender?: string | null }) {
  return (
    <div role="note" className="pr-worried" data-testid="portrait-worried" aria-label={fill(copy.worriedTitle, { name }, gender)}>
      <Icon name="health_and_safety" size={20} />
      <div>
        <p className="pr-worried-t">{fill(copy.worriedTitle, { name }, gender)}</p>
        <p className="pr-worried-b">{copy.worriedBody}</p>
        <a className="pr-link" href={`#${routeHash("consult")}`} data-testid="portrait-worried-care">{copy.openCare}</a>
      </div>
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
  /** Where the record starts (the first thing kept in any area): the timeline's left end. */
  since?: string | null;
  now?: Date;
}

/** The area's small ring glyph by the crumb (B-Portrait-D): its wedge lit. */
export function MiniWedge({ domain }: { domain: DomainId }) {
  const c = areaAngle(domain);
  const pt = (r: number, deg: number) => [18 + r * Math.cos((deg * Math.PI) / 180), 18 + r * Math.sin((deg * Math.PI) / 180)].map((n) => n.toFixed(2));
  const [a, b, cc, dd] = [pt(15, c - 21), pt(15, c + 21), pt(6, c + 21), pt(6, c - 21)];
  const d = `M${a[0]},${a[1]} A15,15 0 0 1 ${b[0]},${b[1]} L${cc[0]},${cc[1]} A6,6 0 0 0 ${dd[0]},${dd[1]} Z`;
  return (
    <svg className="pr-mini" width="36" height="36" viewBox="0 0 36 36" aria-hidden="true" focusable="false" data-testid="area-mini-wedge">
      <circle cx="18" cy="18" r="16" fill="none" stroke="var(--arbor-ink)" strokeWidth="1.5" />
      <circle cx="18" cy="18" r="6" fill={areaWash(domain)} />
      <path d={d} fill={areaInk(domain)} opacity={0.85} />
    </svg>
  );
}

/** First kept → today, one dot per thing (B-Portrait-D). Dates only, never a trend. */
function AreaTimeline({ leaves, domain, since, now, copy, area, lang }: { leaves: readonly PortraitLeaf[]; domain: DomainId; since: string; now: Date; copy: PortraitRingsCopy; area: string; lang: "en" | "he" }) {
  const t0 = new Date(since).getTime();
  const t1 = now.getTime();
  const span = Math.max(1, t1 - t0);
  const x = (at: string) => 8 + Math.min(1, Math.max(0, (new Date(at).getTime() - t0) / span)) * 424;
  const startLabel = fmtDayMonth(since, lang);
  return (
    <figure className="pr-timeline" data-testid="area-timeline" aria-label={fill(copy.overTime, { area, date: startLabel })}>
      <svg width="100%" height="34" viewBox="0 0 440 34" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <line x1="8" y1="17" x2="432" y2="17" stroke="var(--arbor-rule-strong)" strokeWidth="3" strokeLinecap="round" />
        {leaves.map((l) => (
          <circle key={l.id} cx={x(l.at).toFixed(1)} cy="17" r="7" data-testid="area-timeline-dot"
            fill={l.kind === "hard" ? "var(--arbor-pink-ink)" : areaInk(domain)} stroke="var(--arbor-paper-elevated)" strokeWidth="2.5" />
        ))}
      </svg>
      <figcaption className="pr-timeline-ends"><span>{startLabel}</span><b>{copy.todayTick}</b></figcaption>
    </figure>
  );
}

/**
 * H15 (Arbor 2.0) — the open area beside the rings (B-Portrait-D): its ring
 * glyph and crumb, how many things are recorded (a count, never a measure),
 * first and latest, a dated line of dots from the record's start to today,
 * every item with its date and how it got here (each opens its leaf),
 * "Nothing recorded here yet" said plainly (with Arbor's one next-to-notice),
 * help in the area (its page, six ways), and the fixed "Worried?" line to Care.
 */
export default function AreaPanel({ domain, leaves, name, copy, onLeaf, onExplore, suggest, since, now }: AreaPanelProps) {
  const { childProfile, milestones, behaviorLogs } = useArbor();
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const gender = childProfile.gender ?? null;
  const n = leaves.length;
  const first = leaves[0];
  const latest = leaves[n - 1];
  const short = domainShortName(domain, t);
  return (
    <div className="pr-panel">
    <section className="pr-area" data-testid="ms-open-area" data-domain={domain} aria-labelledby="ms-area-title">
      <div className="pr-area-top">
        <MiniWedge domain={domain} />
        <p className="pr-crumb">{fill(copy.areaCrumb, { name, area: short })}</p>
        {n > 0 && <a className="pr-link pr-every" href={`#${routeHash("timeline", { view: "areas", area: domain })}`} data-testid="area-every-item">{copy.everyItem}</a>}
      </div>
      <h2 className="pr-area-title" id="ms-area-title">{domainName(domain, t)}</h2>
      {n > 0 ? (
        <>
          <div className="pr-stats">
            <p className="pr-count" data-testid="area-count"><b className="arbor-num pr-big">{n}</b> <span>{n === 1 ? copy.thingsSeenOne : copy.thingsSeenMany}</span></p>
            <dl className="pr-span">
            <div><dt>{copy.first}</dt><dd><time dateTime={first.at}>{fmtDay(first.at, lang)}</time></dd></div>
            <div><dt>{copy.latest}</dt><dd><time dateTime={latest.at}>{fmtDay(latest.at, lang)}</time></dd></div>
            </dl>
          </div>
          <AreaTimeline leaves={leaves} domain={domain} since={since && since < first.at ? since : first.at} now={now ?? new Date()} copy={copy} area={short} lang={lang} />
          <ol className="pr-items" data-testid="area-items" aria-label={copy.everyItem}>
            {leaves.map((leaf) => {
              const story = leafStory(leaf, { copy, t, milestones, logs: behaviorLogs ?? [], gender });
              const hard = leaf.kind === "hard";
              return (
                <li key={leaf.id}>
                  <button type="button" className={`pr-item${hard ? " hard" : ""}`} data-testid="area-item" data-leaf={leaf.id} onClick={() => onLeaf(leaf)}>
                    <span className="pr-dot" aria-hidden="true" style={{ background: hard ? HARD_MARK : areaHue(domain) }} />
                    <time className="pr-item-d" dateTime={leaf.at}>{fmtDay(leaf.at, lang)}</time>
                    <span className="pr-item-main">
                      <span className="pr-item-t" dir="auto">{story.words && leaf.kind !== "seen" ? story.words : story.title}</span>
                      <span className="pr-item-s">{hard ? copy.hardMoment : story.how}</span>
                    </span>
                    <Icon name="chevron_right" size={18} className="rtl:-scale-x-100" />
                  </button>
                </li>
              );
            })}
          </ol>
        </>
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
    {/* Outside the area's own section: the help tiles carry minutes and program weeks, never a count of the child's record. */}
    <AreaHelp domain={domain} copy={copy} />
    <div className="pr-doors">
      <button type="button" className="pr-link" data-testid="area-explore" onClick={onExplore}>{fill(copy.askAbout, { area: short })}</button>
    </div>
    <WorriedLine name={name} copy={copy} gender={gender} />
    </div>
  );
}
