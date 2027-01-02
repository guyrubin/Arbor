import React, { useMemo, useState } from "react";
import { AreaHeading } from "../../scene/AreaHeading";
import { DOMAIN_ART } from "../../../lib/parentArt";
import { useArbor } from "../../../context/ArborContext";
import { useLanguage } from "../../../context/LanguageContext";
import { goToRoute } from "../../../hooks/useHashQuery";
import { useNoticeActions } from "../../../hooks/useNoticeActions";
import { DOMAIN_IDS, domainName, domainShortName, type DomainId } from "../../../lib/domains/registry";
import { fmtDayV10 as fmtDay } from "../../../lib/formatDate";
import { milestoneBandLabel, milestoneText } from "../../../lib/milestoneData";
import type { ObserveStatus } from "../../../lib/milestones/observe";
import type { Milestone } from "../../../types";
import { Icon } from "../../ui/Icon";
import { Receipt, undoThen } from "../../ui/Receipt";
import { SegmentedAnswers } from "../../ui/SegmentedAnswers";
import AreaHelp from "./AreaHelp";
import { WorriedLine } from "./AreaPanel";
import { areaRows, type MapBandKey, type MapRow, type MilestoneMapModel } from "./milestoneMap";
import type { LeavesByDomain } from "./portraitRings";
import { fill, type PortraitRingsCopy } from "./portraitRingsCopy";

export interface MilestoneMapViewProps {
  model: MilestoneMapModel;
  open: DomainId;
  /** The selected row's milestone id (?mi=), else the open area's first numbered row. */
  selected: string | null;
  name: string;
  copy: PortraitRingsCopy;
  leaves: LeavesByDomain;
  onArea: (domain: DomainId) => void;
  onRow: (row: MapRow) => void;
  /** The 5-minute check, the page's one bright move; it closes the quiet column. */
  check?: React.ReactNode;
}

/**
 * Painted home (28 Dec 2026) — My child › Milestones: one area at a time. The
 * areas with an age line are a row of painted buttons; under them the open
 * area's CDC 2022 rows, big enough to read across a room, under the age they
 * belong to ("By 5 years"). A row opens in place: what it looks like, then Seen
 * it / Not yet / Not sure with Undo. The ages before are folded, for context.
 * Help in the area, the check and the fixed "Worried?" line to Care stand
 * beside it (under it on a phone). No score, no totals, no comparison. It
 * replaces the table of six areas by three ages (2 Dec).
 */
export default function MilestoneMapView({ model, open, selected, name, copy, leaves, onArea, onRow, check }: MilestoneMapViewProps) {
  const { childProfile, milestones, restoreMilestone } = useArbor();
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const gender = childProfile.gender ?? null;
  const notices = useNoticeActions();
  const rows = useMemo(() => areaRows(model, open), [model, open]);
  const current = rows.find((r) => r.milestone.id === selected) ?? rows.find((r) => r.n === 1) ?? rows[0] ?? null;
  const [receipt, setReceipt] = useState<{ id: string; status: ObserveStatus; before: Milestone } | null>(null);
  const [pending, setPending] = useState(false);
  const label = fill(copy.mapLabel, { name, area: domainName(open, t) });
  const band = (key: MapBandKey) => model.bands.find((b) => b.key === key) ?? null;
  const bandAge = (key: MapBandKey) => { const b = band(key); return b ? milestoneBandLabel(b.months, t) : ""; };
  const live = (m: Milestone) => milestones.find((x) => x.id === m.id) ?? m;
  const seenAt = (r: MapRow) => { const m = live(r.milestone); return m.observedAt ?? m.observationUpdatedAt ?? null; };
  const stateLine = (r: MapRow) => {
    if (r.state === "seen") { const at = seenAt(r); return at ? fill(copy.stateSeen, { date: fmtDay(at, lang) }) : copy.mapKeySeen; }
    if (r.answer === "not_yet") return copy.stateNotYet;
    if (r.answer === "not_sure") return copy.stateNotSure;
    return r.state === "next" ? copy.stateNext : copy.stateOpen;
  };
  const answer = (row: MapRow, status: ObserveStatus) => {
    if (pending) return;
    const before = structuredClone(live(row.milestone));
    setPending(true);
    notices.forMilestone(before).onAnswer(status).then(
      () => { setPending(false); setReceipt({ id: row.milestone.id, status, before }); },
      () => setPending(false),
    );
  };
  const seenLeaf = (r: MapRow) => leaves[r.domain].find((l) => l.milestoneId === r.milestone.id) ?? null;

  const areas = DOMAIN_IDS.filter((d) => !model.noAgeLine.includes(d));
  const title = (m: Milestone) => milestoneText(m, "title", t, { gender });
  const group = (key: MapBandKey) => rows.filter((r) => r.band === key);
  const context = model.rows.filter((r) => r.domain === open && r.band === "context");

  /** The open row: what it looks like or the kept words, then the answers or the receipt. */
  const detail = (r: MapRow) => {
    const leaf = r.state === "seen" ? seenLeaf(r) : null;
    return (
      <div className="pr-ms-open" id={`pr-ms-${r.milestone.id}`} data-testid="map-detail" data-milestone={r.milestone.id}>
        {r.state === "seen" ? (
          <>
            {leaf?.words && <blockquote className="pr-quote" dir="auto">{t("elev.loop.ms.quoted", { text: leaf.words })}</blockquote>}
            {leaf && <button type="button" className="pr-link" data-testid="map-open-portrait" onClick={() => goToRoute("development", { area: r.domain, leaf: leaf.id })}>{copy.openInPortrait}</button>}
          </>
        ) : <p className="pr-look-text" dir="auto">{milestoneText(r.milestone, "looks", t, { gender })}</p>}
        {receipt?.id === r.milestone.id ? (
          <Receipt testId="map-receipt" tone="soft" undo={{ label: copy.undo, testId: "map-undo", onUndo: undoThen(() => restoreMilestone(receipt.before), () => setReceipt(null)) }}>
            {receipt.status === "yes" ? copy.seenLine : receipt.status === "not_yet" ? copy.notYetLine : copy.notSureLine}
          </Receipt>
        ) : r.state !== "seen" && (
          <SegmentedAnswers className="pr-answers" ariaLabel={title(r.milestone)} selected={r.answer ?? null} disabled={pending}
            attrs={{ "data-testid-row": r.milestone.id }} onAnswer={(status) => answer(r, status)} />
        )}
      </div>
    );
  };

  const row = (r: MapRow) => {
    const on = current?.milestone.id === r.milestone.id;
    return (
      <li key={r.milestone.id} className={`pr-ms${on ? " on" : ""}`}>
        <button type="button" className="pr-ms-row" data-testid="map-row" data-n={r.n !== null ? r.n : undefined} data-state={r.state} data-band={r.band}
          aria-expanded={on} aria-controls={on ? `pr-ms-${r.milestone.id}` : undefined} onClick={() => onRow(r)}>
          {/* The mark says what the row holds in shape, never in a colour: a check once seen, an empty ring before. */}
          <span className={`pr-mark ${r.state}`} aria-hidden="true">{r.state === "seen" && <Icon name="check" size={18} />}</span>
          <span className="pr-ms-b">
            <span className="pr-ms-t" dir="auto">{title(r.milestone)}</span>
            {r.state !== "open" || r.answer ? <span className="pr-ms-s">{stateLine(r)}</span> : null}
          </span>
        </button>
        {on && detail(r)}
      </li>
    );
  };

  const now = group("now");
  const next = group("next");
  return (
    <div className="pr-map" data-testid="milestone-map" role="group" aria-label={label}>
      <div className="pr-map-areas" role="group" aria-label={copy.colArea}>
        {areas.map((d) => {
          const on = d === open;
          return (
            <button key={d} type="button" className={`pr-map-area${on ? " on" : ""}`} data-testid="map-area" data-domain={d} aria-pressed={on}
              style={on ? { background: `var(--arbor-tile-${d})`, color: `var(--arbor-tile-${d}-on)` } : undefined} onClick={() => onArea(d)}>{domainShortName(d, t)}</button>
          );
        })}
      </div>
      <div className="pr-map-grid">
        <section className="pr-map-list" id="pr-map-panel" data-testid="map-rows" data-domain={open} aria-labelledby="ms-area-title">
          <h2 className="pr-area-title" id="ms-area-title"><AreaHeading art={DOMAIN_ART[open]}>{domainName(open, t)}</AreaHeading></h2>
          {model.noAgeLine.includes(open) && <p className="pr-look-text" data-testid="map-no-age-line">{copy.noAgeLine}</p>}
          {!model.noAgeLine.includes(open) && (
            <section className="pr-ms-band" data-band="now">
              <h3 className="pr-ms-age">{fill(copy.colNow, { age: bandAge("now") })} <span data-testid="map-today">{fill(copy.colNowSub, { name })}</span></h3>
              {now.length > 0 ? <ul className="pr-ms-list">{now.map(row)}</ul> : <p className="pr-empty">{fill(copy.nothingListed, { age: bandAge("now") })}</p>}
            </section>
          )}
          {next.length > 0 && (
            <section className="pr-ms-band" data-band="next">
              <h3 className="pr-ms-age">{fill(copy.colNext, { age: bandAge("next") })} <span>{copy.colNextSub}</span></h3>
              <ul className="pr-ms-list">{next.map(row)}</ul>
            </section>
          )}
          {context.length > 0 && (
            <details className="pr-ms-before" data-testid="map-context" data-band="context">
              <summary>{fill(copy.colContext, { age: bandAge("context") })} <span>{copy.colContextSub}</span><Icon name="expand_more" size={22} /></summary>
              <ul>
                {context.map((r) => <li key={r.milestone.id} dir="auto">{title(r.milestone)}{r.state === "seen" ? ` · ${copy.mapKeySeen}` : ""}</li>)}
              </ul>
            </details>
          )}
        </section>
        <aside className="pr-side" aria-label={fill(copy.helpIn, { area: domainShortName(open, t) })}>
          <div className="pr-panel">
            <AreaHelp domain={open} copy={copy} />
            <WorriedLine name={name} copy={copy} gender={gender} />
          </div>
          {check && <div className="pr-check">{check}</div>}
        </aside>
      </div>
      <p className="pr-src">{copy.mapSource}. {model.noAgeLine.includes("body") && model.noAgeLine.includes("family") && !model.noAgeLine.includes(open) ? copy.noAgeLine : ""}</p>
    </div>
  );
}
