import React, { useEffect, useMemo, useRef, useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { DOMAIN_IDS, domainName, domainShortName, type DomainId } from "../../lib/domains/registry";
import { fmtDayV10, fmtMonthYear, fmtTimeV10 } from "../../lib/formatDate";
import { SUB_AREA_NAME } from "../../content/areaContent";
import { Icon } from "../ui/Icon";
import { portraitRingsCopy } from "../companion/portrait/portraitRingsCopy";
import { clearReturnLeaf, peekReturnLeaf, recordHref, rememberReturnLeaf } from "../areas/AreaRecord";
import { recordsCopy, RECORD_TYPES, type RecordType } from "./recordsCopy";
import { filterEntries, monthKey, returnParam, timelineEntries, togglePick, type RecState, type TimelineEntry } from "./recordsModel";
import { entryFacts } from "./recordFacts";
import { ObjectBar } from "./ObjectBar";
import "./records.css";

/** Entries shown before "Show all" (newest first). */
export const TIMELINE_PREVIEW = 10;

export type RecNav = (patch: Partial<RecState>, opts?: { replace?: boolean }) => void;

/**
 * Arbor 3.0 V15 · Lane B1 — TIMELINE: "What happened, over time?" The child's
 * records by date across types (moment, word, seen it, hard moment, step tried,
 * plan), filtered by area and type, each opening its exact source (a kept
 * record's LeafSource; a step's own ledger row in its details), and up to two
 * selected for the comparison. Read-only; filters and picks live in the address.
 * A plan is labelled a plan; no pattern, trend or cause is drawn.
 */
export default function RecordsTimeline({ domain, state, nav, entries, areaName }: {
  domain: DomainId;
  state: RecState;
  nav: RecNav;
  entries: readonly TimelineEntry[];
  areaName: string;
}) {
  const { childProfile, milestones, behaviorLogs, actionLoop } = useArbor();
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const rc = recordsCopy(lang);
  const c = rc.timeline;
  const prc = portraitRingsCopy(uiLang);
  const gender = childProfile.gender ?? null;
  const shown = useMemo(() => filterEntries(entries, state.ta, state.tt), [entries, state.ta, state.tt]);
  const byId = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const picks = state.picks.filter((id) => byId.has(id));
  const [all, setAll] = useState(false);
  const [details, setDetails] = useState<string | null>(state.open);
  useEffect(() => { setDetails(state.open); }, [state.open]);
  const facts = (e: TimelineEntry) => entryFacts(e, { prc, rc, t, milestones, logs: behaviorLogs ?? [], gender, loops: actionLoop ?? [] });

  // Counts per filter value (counts of records, never a measure).
  const areaCounts = useMemo(() => Object.fromEntries(DOMAIN_IDS.map((d) => [d, filterEntries(entries, d, state.tt).length])), [entries, state.tt]);
  const typeCounts = useMemo(() => Object.fromEntries(RECORD_TYPES.map((k) => [k, filterEntries(entries, state.ta, k).length])), [entries, state.ta]);

  // Back from a record lands on that entry again (the area record's one-shot marker).
  const linkRefs = useRef(new Map<string, HTMLElement>());
  useEffect(() => {
    const id = peekReturnLeaf(childProfile.id);
    if (!id || entries.length === 0) return;
    if (!byId.has(id)) {
      const stale = setTimeout(() => { if (peekReturnLeaf(childProfile.id) === id) clearReturnLeaf(childProfile.id); }, 4000);
      return () => clearTimeout(stale);
    }
    // A returning entry past the preview opens the full list first.
    if (!filterEntries(entries, state.ta, state.tt).slice(0, TIMELINE_PREVIEW).some((e) => e.id === id)) setAll(true);
    setFocusId(id);
    // Per child, once the record is there.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [childProfile.id, entries.length]);
  const [focusId, setFocusId] = useState<string | null>(null);
  useEffect(() => {
    if (!focusId) return;
    const el = linkRefs.current.get(focusId);
    if (!el) return;
    el.focus();
    el.scrollIntoView?.({ block: "center" });
    clearReturnLeaf(childProfile.id);
    setFocusId(null);
  }, [focusId, all, childProfile.id]);

  const ret = returnParam(domain, { ...state, mode: "timeline", open: null });
  const pick = (id: string) => nav({ picks: togglePick(picks, id) }, { replace: true });
  const subName = (id: string) => SUB_AREA_NAME[id]?.[lang] ?? id;
  const areaLine = (e: TimelineEntry) => e.areas.length
    ? e.areas.map((d) => domainName(d, t)).join(" · ") + (e.leaf ? ` · ${e.subArea ? subName(e.subArea) : c.areaLevel}` : "")
    : c.noArea;

  let lastMonth = "";
  return (
    <section className="rc-object" aria-labelledby="rc-tl-h" data-testid="records-timeline" data-object="timeline">
      <ObjectBar back={c.back(domainShortName(domain, t))} onBack={() => nav({ mode: null, picks: [], open: null })} mode={c.kicker} icon="timeline" close={c.close} onClose={() => nav({ mode: null, picks: [], open: null })} />
      <div className="rc-object-body">
        <div className="rc-lead">
          <p className="rc-crumb">{areaName}<span aria-hidden="true"> / </span><strong>{c.kicker}</strong></p>
          <h2 id="rc-tl-h" className="rc-title">{c.title}</h2>
          <p className="rc-sub">{c.lead}</p>
        </div>

        <div className="rc-filters" role="group" aria-label={`${c.areaFilter} · ${c.typeFilter}`}>
          <label className="rc-field">
            <span>{c.areaFilter}</span>
            <select value={state.ta} onChange={(e) => nav({ ta: e.target.value as RecState["ta"], open: null }, { replace: true })} data-testid="timeline-area">
              <option value="all">{`${c.allAreas} (${filterEntries(entries, "all", state.tt).length})`}</option>
              {DOMAIN_IDS.map((d) => <option key={d} value={d}>{`${domainName(d, t)} (${areaCounts[d]})`}</option>)}
            </select>
          </label>
          <label className="rc-field">
            <span>{c.typeFilter}</span>
            <select value={state.tt} onChange={(e) => nav({ tt: e.target.value as RecState["tt"], open: null }, { replace: true })} data-testid="timeline-type">
              <option value="all">{`${c.allTypes} (${filterEntries(entries, state.ta, "all").length})`}</option>
              {RECORD_TYPES.map((k) => <option key={k} value={k}>{`${rc.typePlural[k]} (${typeCounts[k]})`}</option>)}
            </select>
          </label>
        </div>

        <div className="rc-tl-grid">
          <div className="rc-tl-main">
            <div className="rc-tl-meta">
              <h3 className="rc-h3">{c.listLabel}</h3>
              <p className="rc-count" data-testid="timeline-count" aria-live="polite">{shown.length === 1 ? c.countOne : c.count(String(shown.length))}</p>
            </div>
            <Legend rc={rc} />
            {entries.length === 0 ? (
              <p className="rc-empty" data-testid="timeline-empty">{c.empty}</p>
            ) : shown.length === 0 ? (
              <p className="rc-empty" role="status" data-testid="timeline-empty-filtered">{c.emptyFiltered}</p>
            ) : (
              <ol className="rc-tl" aria-label={c.listLabel} data-testid="timeline-list">
                {(all ? shown : shown.slice(0, TIMELINE_PREVIEW)).map((e) => {
                  const f = facts(e);
                  const m = monthKey(e.at);
                  const month = m !== lastMonth ? (lastMonth = m, fmtMonthYear(e.at, lang)) : null;
                  const on = picks.includes(e.id);
                  const full = !on && picks.length >= 2;
                  const open = details === e.id;
                  const day = fmtDayV10(e.at, lang);
                  return (
                    <React.Fragment key={e.id}>
                      {month && <li className="rc-tl-month" aria-hidden="true"><span>{month}</span></li>}
                      <li className={`rc-tl-item${on ? " is-picked" : ""}${open ? " is-open" : ""}`} data-type={e.type} data-entry={e.id} data-testid="timeline-entry">
                        <div className="rc-tl-when">
                          <time dateTime={e.at} className="rc-tl-day">{day}</time>
                          <span className="rc-tl-time">{fmtTimeV10(e.at, lang)}</span>
                        </div>
                        <span className="rc-tl-rail" aria-hidden="true"><i /></span>
                        <div className="rc-tl-card">
                          <p className="rc-type"><span className="rc-type-name">{rc.types[e.type]}</span>{e.type === "plan" && <span className="rc-type-note">{c.planNote}</span>}</p>
                          <p className={`rc-tl-what${f.words && e.type !== "seen" ? " quoted" : ""}`} dir="auto">{f.what}</p>
                          <p className="rc-tl-how">{f.how}<span aria-hidden="true"> · </span>{areaLine(e)}</p>
                          <div className="rc-tl-actions">
                            {e.leaf ? (
                              <a className="rc-act" href={recordHref(e.leaf, ret)} ref={(el) => { if (el) linkRefs.current.set(e.id, el); else linkRefs.current.delete(e.id); }}
                                aria-label={c.openRecordAria(`${day} · ${f.what}`)} onClick={() => rememberReturnLeaf(childProfile.id, e.id)} data-testid="timeline-open">
                                {c.openRecord}
                              </a>
                            ) : null}
                            <button type="button" className="rc-act" aria-expanded={open} onClick={() => setDetails(open ? null : e.id)} data-testid="timeline-details"
                              ref={(el) => { if (el && !e.leaf) linkRefs.current.set(e.id, el); }}>
                              {open ? c.hideDetails : c.details}<Icon name={open ? "expand_less" : "expand_more"} size={16} aria-hidden />
                            </button>
                            <button type="button" className={`rc-act rc-pick${on ? " on" : ""}`} aria-pressed={on} disabled={full} title={full ? c.full : undefined}
                              aria-label={c.selectAria(`${day} · ${f.what}`)} onClick={() => pick(e.id)} data-testid="timeline-pick">
                              <Icon name={on ? "check_circle" : "radio_button_unchecked"} size={16} aria-hidden />{on ? c.selected : c.select}
                            </button>
                          </div>
                          <div className="rc-tl-more" hidden={!open} data-testid="timeline-more">
                            <dl className="rc-facts rc-facts-row">
                              <div><dt>{rc.compare.known}</dt><dd>{f.known}</dd></div>
                              <div><dt>{rc.compare.how}</dt><dd>{f.how}</dd></div>
                              {e.loop && <div><dt>{c.where}</dt><dd>{c.kept} · {c.acceptedOn(fmtDayV10(e.at, lang))}</dd></div>}
                              {e.loop && <div><dt>{rc.compare.after}</dt><dd>{f.answer ? c.stepAnswer(f.answer.label, f.answer.at ? fmtDayV10(f.answer.at, lang) : rc.compare.notRecorded) : e.type === "plan" ? c.planStatus : c.stepNoAnswer}</dd></div>}
                              <div><dt>{rc.compare.interpretation}</dt><dd>{rc.compare.notEstablished}</dd></div>
                            </dl>
                          </div>
                        </div>
                      </li>
                    </React.Fragment>
                  );
                })}
              </ol>
            )}
            {shown.length > TIMELINE_PREVIEW && (
              <button type="button" className="rc-link" aria-expanded={all} onClick={() => setAll((v) => !v)} data-testid="timeline-more-btn">
                {all ? c.showFewer : c.showAll(String(shown.length))}<Icon name={all ? "expand_less" : "expand_more"} size={18} aria-hidden />
              </button>
            )}
          </div>
          <CompareTray picks={picks.map((id) => byId.get(id)!).filter(Boolean)} facts={facts} lang={lang}
            onRemove={(id) => nav({ picks: picks.filter((p) => p !== id) }, { replace: true })}
            onClear={() => nav({ picks: [] }, { replace: true })}
            onCompare={() => nav({ mode: "compare", open: null })} />
        </div>
        <p className="rc-foot">{c.noInference}</p>
      </div>
    </section>
  );
}

/** The type key: a coloured mark and a word for each type (colour is never the only cue). */
function Legend({ rc }: { rc: ReturnType<typeof recordsCopy> }) {
  return (
    <ul className="rc-legend" role="list" aria-label={rc.timeline.typeFilter}>
      {RECORD_TYPES.map((k: RecordType) => <li key={k} data-type={k}><i aria-hidden="true" />{rc.types[k]}</li>)}
    </ul>
  );
}

function CompareTray({ picks, facts, lang, onRemove, onClear, onCompare }: {
  picks: TimelineEntry[];
  facts: (e: TimelineEntry) => { what: string };
  lang: "en" | "he";
  onRemove: (id: string) => void;
  onClear: () => void;
  onCompare: () => void;
}) {
  const rc = recordsCopy(lang);
  const c = rc.timeline;
  const hint = picks.length === 0 ? c.trayNone : picks.length === 1 ? c.trayOne : null;
  return (
    <aside className={`rc-tray${picks.length ? " has" : ""}`} aria-labelledby="rc-tray-h" data-testid="compare-tray" data-picks={picks.length}>
      <h3 id="rc-tray-h" className="rc-eyebrow"><Icon name="compare" size={16} aria-hidden />{c.trayTitle}</h3>
      <ol className="rc-slots" role="list">
        {[0, 1].map((i) => {
          const e = picks[i];
          return (
            <li key={i} className={`rc-slot${e ? " filled" : ""}`} data-type={e?.type}>
              <span className="rc-slot-n" aria-hidden="true">{i + 1}</span>
              {e ? (
                <>
                  <span className="rc-slot-b">
                    <span className="rc-slot-t">{rc.types[e.type]} · {fmtDayV10(e.at, lang)}</span>
                    <span className="rc-slot-w" dir="auto">{facts(e).what}</span>
                  </span>
                  <button type="button" className="rc-icon-btn" aria-label={c.remove(facts(e).what)} onClick={() => onRemove(e.id)}><Icon name="close" size={18} aria-hidden /></button>
                </>
              ) : <span className="rc-slot-empty">{rc.compare.record(String(i + 1))}</span>}
            </li>
          );
        })}
      </ol>
      {hint && <p className="rc-muted" aria-live="polite">{hint}</p>}
      <div className="rc-tray-actions">
        <button type="button" className="rc-btn primary" disabled={picks.length < 2} onClick={onCompare} data-testid="tray-compare">
          <Icon name="compare" size={18} aria-hidden />{c.compare}
        </button>
        {picks.length > 0 && <button type="button" className="rc-link" onClick={onClear} data-testid="tray-clear">{c.clearPicks}</button>}
      </div>
    </aside>
  );
}
