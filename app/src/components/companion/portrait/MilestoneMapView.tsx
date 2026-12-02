import React, { useMemo, useState } from "react";
import { useArbor } from "../../../context/ArborContext";
import { useLanguage } from "../../../context/LanguageContext";
import { goToRoute } from "../../../hooks/useHashQuery";
import { useNoticeActions } from "../../../hooks/useNoticeActions";
import { DOMAIN_IDS, domainName, domainShortName, type DomainId } from "../../../lib/domains/registry";
import { DOMAIN_ICONS } from "../../../lib/domains/icons";
import { fmtDayV10 as fmtDay } from "../../../lib/formatDate";
import { milestoneBandLabel, milestoneText } from "../../../lib/milestoneData";
import { milestoneAgeLine } from "../../../lib/milestoneAgeLine";
import type { ObserveStatus } from "../../../lib/milestones/observe";
import type { Milestone } from "../../../types";
import { Icon } from "../../ui/Icon";
import { Receipt, undoThen } from "../../ui/Receipt";
import { SegmentedAnswers } from "../../ui/SegmentedAnswers";
import { WorriedLine } from "./AreaPanel";
import { areaRows, type MapRow, type MilestoneMapModel } from "./milestoneMap";
import { FRAME, LEAF_PATH, RING, areaAngle, areaInk, areaWash, frameSpot, labelSpot, wedgePath, type LeavesByDomain } from "./portraitRings";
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
}

/**
 * H15 (Arbor 2.0) — the milestone map (B-Portrait-D, Milestones). Three age
 * rings over the same eight wedges as the portrait: the band before the
 * child's (for context), the child's band and the next, with a dashed TODAY
 * line. Each CDC 2022 row is a leaf: filled when seen, ringed when it is the
 * one to notice next, dashed when not noticed yet. The open area's rows are
 * numbered on the ring and the same numbers lead its rows beside the map.
 * No score, no totals; the "Worried?" line always goes to Care.
 */
export default function MilestoneMapView({ model, open, selected, name, ageWords, copy, leaves, onArea, onRow }: MilestoneMapViewProps) {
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
  const bandAge = (months: number) => milestoneBandLabel(months, t);
  const bandTitle = (key: MapRow["band"]) => {
    const b = model.bands.find((x) => x.key === key);
    if (!b) return "";
    const age = bandAge(b.months);
    return key === "context" ? fill(copy.bandContext, { age }) : key === "now" ? fill(copy.bandNow, { age, name }) : fill(copy.bandNext, { age });
  };
  const live = (m: Milestone) => milestones.find((x) => x.id === m.id) ?? m;
  const stateLine = (r: MapRow) => {
    if (r.state === "seen") {
      const m = live(r.milestone);
      const at = m.observedAt ?? m.observationUpdatedAt;
      return at ? fill(copy.stateSeen, { date: fmtDay(at, lang) }) : copy.mapKeySeen;
    }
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

  const numbered = rows.filter((r) => r.n !== null);
  const context = rows.filter((r) => r.band === "context");
  const noLine = model.noAgeLine.includes(open);

  return (
    <div className="pr-map-grid">
      <div className="pr-map-col">
      <figure className="pr-rings pr-map" data-testid="milestone-map" dir="ltr" aria-label={label} style={{ aspectRatio: `${FRAME.w} / ${FRAME.h}` }}>
        <svg viewBox={`${FRAME.x} ${FRAME.y} ${FRAME.w} ${FRAME.h}`} aria-hidden="true" focusable="false" className="pr-svg">
          {DOMAIN_IDS.map((d) => {
            const has = !model.noAgeLine.includes(d);
            const on = d === open;
            return <path key={d} d={wedgePath(d)} fill={on ? areaWash(d) : has ? "var(--arbor-paper-elevated)" : "var(--arbor-paper)"}
              stroke={on ? areaInk(d) : "var(--pr-wedge-ink)"} strokeOpacity={on ? 1 : 0.4} strokeWidth={on ? 2.5 : 1.5} strokeDasharray={has || on ? undefined : "5 5"} />;
          })}
          {model.bands.map((b) => (
            <circle key={b.key} cx={RING.cx} cy={RING.cy} r={b.radius} fill="none" stroke="var(--pr-wedge-ink)" strokeOpacity={0.4} strokeWidth={1} strokeDasharray="2 4" data-band={b.key} />
          ))}
          <circle cx={RING.cx} cy={RING.cy} r={model.todayRadius} fill="none" stroke="var(--arbor-ink)" strokeWidth={1.5} strokeDasharray="7 5" data-testid="map-today" />
          <circle cx={RING.cx} cy={RING.cy} r={RING.inner - 8} fill="var(--arbor-paper-elevated)" stroke="var(--pr-wedge-ink)" strokeOpacity={0.4} strokeWidth={1} />
          {model.rows.map((r) => {
            const ink = areaInk(r.domain);
            const on = current?.milestone.id === r.milestone.id;
            const fillC = r.state === "seen" ? ink : "var(--arbor-paper-elevated)";
            const stroke = r.state === "seen" ? "var(--arbor-paper-elevated)" : r.state === "next" || r.domain === open ? ink : "var(--arbor-muted)";
            // The picked area's numbers sit on their own leaves (no badges crowding the rim or the today line).
            const numbered = r.domain === open && r.n !== null;
            const k = numbered ? (on ? 2.25 : 2.05) : r.state === "next" ? 1.6 : 1.35;
            return (
              <g key={r.milestone.id} data-row={r.milestone.id} data-state={r.state}>
                <g transform={`translate(${r.x.toFixed(1)} ${r.y.toFixed(1)}) rotate(${r.rotate.toFixed(1)}) scale(${k})`}>
                  {r.state === "next" && <circle r={13} fill={areaWash(r.domain)} />}
                  <path d={LEAF_PATH} fill={fillC} stroke={on ? "var(--arbor-ink)" : stroke} strokeWidth={r.state === "next" || on ? 2.2 : 1.6} strokeDasharray={r.state === "open" && !on ? "3 2" : undefined} />
                </g>
                {numbered && <text x={r.x} y={r.y + 5.5} textAnchor="middle" className="pr-num-svg" fill={r.state === "seen" ? "var(--arbor-paper-elevated)" : "var(--arbor-ink)"}>{r.n}</text>}
              </g>
            );
          })}
          <text x={RING.cx} y={RING.cy - 4} textAnchor="middle" className="pr-centre" direction={/[\u0590-\u05FF]/.test(ageWords) ? "rtl" : "ltr"}>{ageWords}</text>
          <text x={RING.cx} y={RING.cy + 16} textAnchor="middle" className="pr-centre-sub">CDC 2022</text>
        </svg>
        {model.rows.map((r) => {
          const s = frameSpot(r.x, r.y);
          return <button key={`h:${r.milestone.id}`} type="button" className="pr-leaf-hit" data-testid="map-leaf" data-state={r.state}
            aria-label={`${domainShortName(r.domain, t)}: ${milestoneText(r.milestone, "title", t, { gender })}, ${stateLine(r)}`}
            aria-pressed={current?.milestone.id === r.milestone.id}
            style={{ left: `${s.left}%`, top: `${s.top}%` }} onClick={() => onRow(r)} />;
        })}
        {(() => {
          // Opposite the open area, so it never sits on the numbered leaves.
          const ta = ((areaAngle(open) + 180) * Math.PI) / 180;
          const s = frameSpot(RING.cx + model.todayRadius * Math.cos(ta), RING.cy + model.todayRadius * Math.sin(ta));
          return <span className="pr-today" style={{ left: `${s.left}%`, top: `${s.top}%` }}>{fill(copy.today, { age: ageWords })}</span>;
        })()}
        {DOMAIN_IDS.map((d) => {
          const spot = labelSpot(d, 298);
          const has = !model.noAgeLine.includes(d);
          const on = d === open;
          return (
            <button key={`l:${d}`} type="button" className={`pr-label${on ? " on" : ""}${has ? "" : " quiet"}`} data-testid="map-area" data-domain={d} aria-pressed={on}
              style={{ left: `${spot.left}%`, top: `${spot.top}%`, ...(on ? { background: areaInk(d) } : has ? { color: areaInk(d) } : {}) }} onClick={() => onArea(d)}>
              <span className="pr-label-t">{domainShortName(d, t)}</span>
            </button>
          );
        })}
      </figure>
      <div className="pr-map-key" aria-hidden="true">
        <span><svg width="14" height="18" viewBox="-8 -12 16 24"><path d={LEAF_PATH} fill="var(--arbor-clay)" /></svg>{copy.mapKeySeen}</span>
        <span><svg width="14" height="18" viewBox="-8 -12 16 24"><path d={LEAF_PATH} fill="var(--arbor-paper-elevated)" stroke="var(--arbor-clay)" strokeWidth={2.2} /></svg>{copy.mapKeyNext}</span>
        <span><svg width="14" height="18" viewBox="-8 -12 16 24"><path d={LEAF_PATH} fill="var(--arbor-paper-elevated)" stroke="var(--arbor-muted)" strokeWidth={1.6} strokeDasharray="3 2" /></svg>{copy.mapKeyOpen}</span>
        <span className="pr-map-src">{copy.mapSource}</span>
      </div>
      </div>
      <section className="pr-area pr-map-rows" data-testid="map-rows" data-domain={open} aria-labelledby="ms-area-title">
        <div className="pr-area-head">
          <span className="pr-area-glyph" aria-hidden="true" style={{ background: areaWash(open), color: areaInk(open) }}><Icon name={DOMAIN_ICONS[open]} size={22} /></span>
          <h2 className="pr-area-title" id="ms-area-title">{fill(copy.rowsTitle, { area: domainShortName(open, t) })}</h2>
        </div>
        {noLine && rows.length === 0 && <p className="pr-none-b" data-testid="map-no-age-line">{copy.noAgeLine}</p>}
        {current && current.n !== null && (
          <div className="pr-detail" data-testid="map-detail" data-milestone={current.milestone.id}>
            <p className="pr-detail-state"><span className="pr-chip" style={{ background: areaInk(current.domain) }}>{domainShortName(current.domain, t)}</span> {stateLine(current)}</p>
            <h3 className="pr-leaf-title" dir="auto">{milestoneText(current.milestone, "title", t, { gender })}</h3>
            {current.state === "seen" ? (() => {
              const leaf = seenLeaf(current);
              return (
                <>
                  {leaf?.words && <blockquote className="pr-quote arbor-accent-rule" dir="auto">{t("elev.loop.ms.quoted", { text: leaf.words })}</blockquote>}
                  {leaf && <button type="button" className="pr-link" data-testid="map-open-portrait" onClick={() => goToRoute("development", { area: current.domain, leaf: leaf.id })}>{copy.openInPortrait}</button>}
                </>
              );
            })() : (
              <>
                <h4 className="pr-sub">{copy.whatItLooksLike}</h4>
                <p className="pr-look" dir="auto">{milestoneText(current.milestone, "looks", t, { gender })}</p>
              </>
            )}
            {receipt?.id === current.milestone.id ? (
              <Receipt testId="map-receipt" tone="soft" undo={{ label: copy.undo, testId: "map-undo", onUndo: undoThen(() => restoreMilestone(receipt.before), () => setReceipt(null)) }}>
                {receipt.status === "yes" ? copy.seenLine : receipt.status === "not_yet" ? copy.notYetLine : copy.notSureLine}
              </Receipt>
            ) : current.state !== "seen" && (
              <SegmentedAnswers ariaLabel={milestoneText(current.milestone, "title", t, { gender })} selected={current.answer ?? null} disabled={pending}
                attrs={{ "data-testid-row": current.milestone.id }} onAnswer={(status) => answer(current, status)} />
            )}
            <p className="pr-src">{[milestoneAgeLine(current.milestone, t), copy.guideNever].filter(Boolean).join(" · ")}</p>
          </div>
        )}
        {numbered.length > 0 && <p className="pr-note">{copy.numbersNote}</p>}
        {(["now", "next"] as const).map((band) => {
          const list = numbered.filter((r) => r.band === band);
          if (!list.length) return null;
          return (
            <div key={band} className="pr-band" data-band={band}>
              <h3 className="pr-sub">{bandTitle(band)}</h3>
              <ol className="pr-items">
                {list.map((r) => (
                  <li key={r.milestone.id}>
                    <button type="button" className={`pr-item pr-row ${r.state}${current?.milestone.id === r.milestone.id ? " on" : ""}`} data-testid="map-row" data-n={r.n} data-state={r.state}
                      aria-pressed={current?.milestone.id === r.milestone.id} onClick={() => onRow(r)}>
                      <span className="pr-num-in" aria-hidden="true" style={{ background: areaInk(r.domain) }}>{r.n}</span>
                      <span className="pr-item-main">
                        <span className="pr-item-t" dir="auto">{milestoneText(r.milestone, "title", t, { gender })}</span>
                        <span className="pr-item-s">{stateLine(r)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          );
        })}
        {context.length > 0 && (
          <details className="pr-band pr-context" data-band="context">
            <summary className="pr-sub">{bandTitle("context")}</summary>
            <p className="pr-note">{copy.contextNote}</p>
            <ul className="pr-ctx">
              {context.map((r) => <li key={r.milestone.id} dir="auto">{milestoneText(r.milestone, "title", t, { gender })}{r.state === "seen" ? ` · ${copy.mapKeySeen}` : ""}</li>)}
            </ul>
          </details>
        )}
        {noLine && rows.length > 0 && <p className="pr-note">{copy.noAgeLine}</p>}
        <WorriedLine name={name} copy={copy} gender={gender} />
      </section>
    </div>
  );
}
