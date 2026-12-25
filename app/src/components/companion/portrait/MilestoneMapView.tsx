import React, { useMemo, useState } from "react";
import { useArbor } from "../../../context/ArborContext";
import { useLanguage } from "../../../context/LanguageContext";
import { goToRoute } from "../../../hooks/useHashQuery";
import { useNoticeActions } from "../../../hooks/useNoticeActions";
import { DOMAIN_IDS, domainName, domainShortName, type DomainId } from "../../../lib/domains/registry";
import { fmtDayV10 as fmtDay } from "../../../lib/formatDate";
import { milestoneBandLabel, milestoneText } from "../../../lib/milestoneData";
import { milestoneAgeLine } from "../../../lib/milestoneAgeLine";
import type { ObserveStatus } from "../../../lib/milestones/observe";
import type { Milestone } from "../../../types";
import { DOMAIN_ART } from "../../../lib/parentArt";
import { Icon } from "../../ui/Icon";
import { Receipt, undoThen } from "../../ui/Receipt";
import { SegmentedAnswers } from "../../ui/SegmentedAnswers";
import AreaHelp from "./AreaHelp";
import { WorriedLine } from "./AreaPanel";
import { areaRows, type MapBandKey, type MapRow, type MilestoneMapModel } from "./milestoneMap";
import { areaInk, areaWash, type LeavesByDomain } from "./portraitRings";
import { fill, type PortraitRingsCopy } from "./portraitRingsCopy";

export interface MilestoneMapViewProps {
  model: MilestoneMapModel;
  open: DomainId;
  /** The selected row's milestone id (?mi=), else the open area's first numbered row. */
  selected: string | null;
  name: string;
  ageWords: string;
  copy: PortraitRingsCopy;
  leaves: LeavesByDomain;
  onArea: (domain: DomainId) => void;
  onRow: (row: MapRow) => void;
  /** Phone: the panel sits under the map, so a pick scrolls to it. */
  compact?: boolean;
}

/**
 * H15 (Arbor 2.0) — the milestone map (B-Portrait-D, Milestones).
 * Polish 2 Dec: the board's map is a table, not separate wedges — one row per
 * area that has an age line, one column per age band: the band before the
 * child's (folded, for context), the child's band and the next, with the
 * today line dashed between them. Each CDC 2022 row is a light cell with a
 * mark: a check when seen (with its date), a plus on the one to notice next, an
 * empty ring when not noticed yet. A phone opens one area at a time. The picked row opens beside the table (what it looks like,
 * Seen it / Not yet / Not sure with Undo, help in the area, the source, and
 * the fixed "Worried?" line to Care). No score, no totals, no comparison.
 */
export default function MilestoneMapView({ model, open, selected, name, ageWords, copy, leaves, onArea, onRow, compact = false }: MilestoneMapViewProps) {
  const { childProfile, milestones, restoreMilestone } = useArbor();
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const gender = childProfile.gender ?? null;
  const notices = useNoticeActions();
  const rows = useMemo(() => areaRows(model, open), [model, open]);
  const current = rows.find((r) => r.milestone.id === selected) ?? rows.find((r) => r.n === 1) ?? rows[0] ?? null;
  const [receipt, setReceipt] = useState<{ id: string; status: ObserveStatus; before: Milestone } | null>(null);
  const [pending, setPending] = useState(false);
  const [ctxOpen, setCtxOpen] = useState(false);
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
  /** The short line under a cell: the seen date, or "Next to notice"; nothing for an open row. */
  const cellSub = (r: MapRow) => {
    if (r.state === "seen") { const at = seenAt(r); return at ? fmtDay(at, lang) : null; }
    return r.state === "next" ? copy.stateNext : null;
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
  const pick = (r: MapRow) => {
    onRow(r);
    if (compact) { try { document.getElementById("pr-map-panel")?.scrollIntoView({ block: "start" }); } catch { /* SSR */ } }
  };

  const areas = DOMAIN_IDS.filter((d) => !model.noAgeLine.includes(d));
  const hasContext = !!band("context");
  const hasNext = !!band("next");
  const title = (m: Milestone) => milestoneText(m, "title", t, { gender });

  const cell = (r: MapRow) => {
    const on = current?.milestone.id === r.milestone.id;
    const sub = cellSub(r);
    const ink = areaInk(r.domain);
    const style: React.CSSProperties = r.state === "next" ? { background: areaWash(r.domain) } : {};
    return (
      <button key={r.milestone.id} type="button" className={`pr-cell ${r.state}${on ? " on" : ""}`} style={style}
        data-testid="map-row" data-n={r.domain === open && r.n !== null ? r.n : undefined} data-state={r.state} data-band={r.band} aria-pressed={on}
        aria-label={`${domainShortName(r.domain, t)}: ${title(r.milestone)}, ${stateLine(r)}`} onClick={() => pick(r)}>
        {/* The mark says what the row holds in shape, not in a colour: a check once seen, a plus to add it, an empty ring. */}
        <span className={`pr-mark ${r.state}`} aria-hidden="true" style={{ color: ink }}>{r.state !== "open" && <Icon name={r.state === "seen" ? "check" : "add"} size={16} />}</span>
        <span className="pr-cell-b">
          <span className="pr-cell-t" dir="auto">{title(r.milestone)}</span>
          {sub && <span className="pr-cell-s" style={r.state === "next" ? { color: ink } : undefined}>{sub}</span>}
        </span>
      </button>
    );
  };

  const head = (
    <div className="pr-tr pr-thead" role="row">
      <span className="pr-th pr-th-area" role="columnheader">{copy.colArea}</span>
      {hasContext && <span className="pr-th" role="columnheader" data-band="context"><b>{fill(copy.colContext, { age: bandAge("context") })}</b><span>{copy.colContextSub}</span></span>}
      <span className="pr-th" role="columnheader" data-band="now"><b>{fill(copy.colNow, { age: bandAge("now") })}</b><span>{fill(copy.colNowSub, { name })}</span></span>
      {hasNext && (
        <span className="pr-th pr-next-col" role="columnheader" data-band="next">
          <span className="pr-th-row"><b>{fill(copy.colNext, { age: bandAge("next") })}</b><span className="pr-today-chip" data-testid="map-today">{fill(copy.todayChip, { age: ageWords })}</span></span>
          <span>{copy.colNextSub}</span>
        </span>
      )}
    </div>
  );

  return (
    <div className="pr-map-grid">
      <div className="pr-map-col">
        <div className={`pr-table${hasContext ? "" : " no-ctx"}${hasNext ? "" : " no-next"}`} role="table" data-testid="milestone-map" aria-label={label}>
          {head}
          {areas.map((d) => {
            const list = model.rows.filter((r) => r.domain === d);
            const ctx = list.filter((r) => r.band === "context");
            const now = list.filter((r) => r.band === "now");
            const next = list.filter((r) => r.band === "next");
            const on = d === open;
            // On a phone one area is open at a time; the others stay one tap away, each with what to notice next.
            const nextUp = compact && !on ? list.find((r) => r.state === "next") ?? null : null;
            const folded = compact && !on;
            return (
              <div key={d} className={`pr-tr${on ? " on" : ""}${folded ? " folded" : ""}`} role="row" data-domain={d}>
                <span className="pr-td pr-td-area" role="rowheader">
                  <button type="button" className="pr-area-btn" data-testid="map-area" data-domain={d} aria-pressed={on} aria-expanded={compact ? on : undefined} style={{ color: areaInk(d) }} onClick={() => onArea(d)}>
                    <img className="pr-area-art" src={DOMAIN_ART[d].src} srcSet={DOMAIN_ART[d].srcSet} width={DOMAIN_ART[d].width} height={DOMAIN_ART[d].height} alt="" loading="lazy" decoding="async" />
                    <span className="pr-area-b">
                      <span>{domainShortName(d, t)}</span>
                      {nextUp && <span className="pr-area-next" dir="auto">{copy.stateNext}: {title(nextUp.milestone)}</span>}
                    </span>
                    {folded && <Icon name="expand_more" size={20} className="pr-area-chev" />}
                  </button>
                </span>
                {!folded && hasContext && (
                  <span className="pr-td pr-td-ctx" role="cell" data-band="context">
                    <span className="pr-band-k">{fill(copy.colContext, { age: bandAge("context") })}</span>
                    {ctx.length === 0 ? <span className="pr-empty">{fill(copy.nothingListed, { age: bandAge("context") })}</span>
                      : ctxOpen ? (
                        <>
                          {ctx.map((r) => <span key={r.milestone.id} className={`pr-cell ctx${r.state === "seen" ? " seen-ctx" : ""}`} dir="auto">{title(r.milestone)}{r.state === "seen" ? ` · ${copy.mapKeySeen}` : ""}</span>)}
                          <button type="button" className="pr-ctx-btn" onClick={() => setCtxOpen(false)}>{copy.ctxHide}</button>
                        </>
                      ) : <button type="button" className="pr-ctx-btn" data-testid="map-context" aria-expanded={false} onClick={() => setCtxOpen(true)}>{fill(copy.ctxEarlier, { n: ctx.length })}</button>}
                  </span>
                )}
                {!folded && <span className="pr-td" role="cell" data-band="now">
                  <span className="pr-band-k">{fill(copy.colNow, { age: bandAge("now") })}</span>
                  {now.map(cell)}
                  {now.length === 0 && <span className="pr-empty">{fill(copy.nothingListed, { age: bandAge("now") })}</span>}
                </span>}
                {!folded && hasNext && (
                  <span className="pr-td pr-next-col" role="cell" data-band="next">
                    <span className="pr-band-k">{fill(copy.colNext, { age: bandAge("next") })}</span>
                    {next.map(cell)}
                    {next.length === 0 && <span className="pr-empty">{fill(copy.nothingListed, { age: bandAge("next") })}</span>}
                  </span>
                )}
              </div>
            );
          })}
          {model.noAgeLine.includes("body") && model.noAgeLine.includes("family") && <p className="pr-table-foot" data-testid="map-no-age-line">{copy.noAgeLine}</p>}
        </div>
        <div className="pr-map-key" aria-hidden="true">
          <span><i className="pr-mark seen"><Icon name="check" size={14} /></i>{copy.mapKeySeen}</span>
          <span><i className="pr-mark next"><Icon name="add" size={14} /></i>{copy.mapKeyNext}</span>
          <span><i className="pr-mark open" />{copy.mapKeyOpen}</span>
          <span><i className="k ctx" />{copy.mapKeyCtx}</span>
          <span className="pr-map-src">{copy.mapSource}</span>
        </div>
      </div>
      <section className="pr-panel pr-map-panel" id="pr-map-panel" data-testid="map-rows" data-domain={open} aria-labelledby="ms-area-title">
        {current ? (
          <div className="pr-detail" data-testid="map-detail" data-milestone={current.milestone.id}>
            <p className="pr-detail-state">
              <span className="pr-chip" style={{ background: areaInk(current.domain) }}>{domainShortName(current.domain, t)}</span>
              <span className="pr-detail-band">{fill(copy.bandCdc, { band: current.band === "now" ? fill(copy.colNow, { age: bandAge("now") }) : fill(current.band === "next" ? copy.colNext : copy.colContext, { age: bandAge(current.band) }) })}</span>
              <span className="pr-detail-st" style={{ color: areaInk(current.domain) }}>{stateLine(current)}</span>
            </p>
            <h2 className="pr-leaf-title pr-map-title" id="ms-area-title" dir="auto">{title(current.milestone)}</h2>
            {current.state === "seen" ? (() => {
              const leaf = seenLeaf(current);
              return (
                <>
                  {leaf?.words && <div className="pr-quote-box"><p className="pr-who">{copy.inYourWords}</p><blockquote className="pr-quote" dir="auto">{t("elev.loop.ms.quoted", { text: leaf.words })}</blockquote></div>}
                  {leaf && <button type="button" className="pr-act" data-testid="map-open-portrait" onClick={() => goToRoute("development", { area: current.domain, leaf: leaf.id })}>{copy.openInPortrait}</button>}
                </>
              );
            })() : (
              <div className="pr-look-box">
                <h3 className="pr-eyebrow">{copy.whatItLooksLike}</h3>
                <p className="pr-look" dir="auto">{milestoneText(current.milestone, "looks", t, { gender })}</p>
              </div>
            )}
            {receipt?.id === current.milestone.id ? (
              <Receipt testId="map-receipt" tone="soft" undo={{ label: copy.undo, testId: "map-undo", onUndo: undoThen(() => restoreMilestone(receipt.before), () => setReceipt(null)) }}>
                {receipt.status === "yes" ? copy.seenLine : receipt.status === "not_yet" ? copy.notYetLine : copy.notSureLine}
              </Receipt>
            ) : current.state !== "seen" && (
              <SegmentedAnswers className="pr-answers" ariaLabel={title(current.milestone)} selected={current.answer ?? null} disabled={pending}
                attrs={{ "data-testid-row": current.milestone.id }} onAnswer={(status) => answer(current, status)} />
            )}
          </div>
        ) : (
          <h2 className="pr-area-title" id="ms-area-title">{domainName(open, t)}</h2>
        )}
        <AreaHelp domain={open} copy={copy} />
        {current && <p className="pr-src">{[milestoneAgeLine(current.milestone, t), copy.guideNever].filter(Boolean).join(" · ")}</p>}
        <WorriedLine name={name} copy={copy} gender={gender} />
      </section>
    </div>
  );
}
