import React, { useMemo } from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { domainShortName, type DomainId } from "../../lib/domains/registry";
import { fmtDayV10, fmtTimeV10 } from "../../lib/formatDate";
import { isolate } from "../../lib/bidi";
import { SUB_AREA_NAME } from "../../content/areaContent";
import { Icon } from "../ui/Icon";
import { portraitRingsCopy } from "../companion/portrait/portraitRingsCopy";
import { recordHref, rememberReturnLeaf } from "../areas/AreaRecord";
import { recordsCopy, type RecordsCopy } from "./recordsCopy";
import { daysApart, returnParam, type RecState, type TimelineEntry } from "./recordsModel";
import { entryFacts, type EntryFacts } from "./recordFacts";
import { ObjectBar } from "./ObjectBar";
import { ReadList, useConnectedReads } from "./RecordReads";
import type { RecNav } from "./RecordsTimeline";
import "./records.css";

export interface CompareRow { key: string; label: string; cells: [string, string]; unknown: [boolean, boolean] }

/**
 * The comparison's rows, as recorded. Pure. "What came before" and "What
 * followed" are filled only from the record itself; "Interpretation" is never
 * filled. No row ranks, scores or links the two records.
 */
export function compareRows(pair: readonly [TimelineEntry, TimelineEntry], facts: readonly [EntryFacts, EntryFacts], ctx: {
  rc: RecordsCopy; lang: "en" | "he"; areaName: (d: DomainId) => string; subName: (id: string) => string;
}): CompareRow[] {
  const { rc, lang } = ctx;
  const c = rc.compare;
  const two = <T,>(f: (e: TimelineEntry, x: EntryFacts) => T): [T, T] => [f(pair[0], facts[0]), f(pair[1], facts[1])];
  const row = (key: string, label: string, vals: [string | null, string | null], fallback: string): CompareRow => ({
    key, label, cells: [vals[0] ?? fallback, vals[1] ?? fallback], unknown: [vals[0] === null, vals[1] === null],
  });
  return [
    row("when", c.when, two((e) => `${fmtDayV10(e.at, lang)} · ${fmtTimeV10(e.at, lang)}`), c.notRecorded),
    row("type", c.type, two((e) => rc.types[e.type]), c.notRecorded),
    row("area", c.area, two((e) => e.areas.length
      ? `${e.areas.map(ctx.areaName).join(" · ")}${e.leaf ? ` · ${e.subArea ? ctx.subName(e.subArea) : c.areaLevel}` : ""}`
      : null), c.noArea),
    row("words", c.words, two((e, f) => f.words ? `“${f.words}”` : e.loop ? c.stepWords(f.what) : null), c.noWords),
    row("known", c.known, two((_, f) => f.known), c.notRecorded),
    row("how", c.how, two((_, f) => f.how), c.notRecorded),
    row("before", c.before, two((_, f) => f.before ? c.yourWords(f.before) : null), c.notRecorded),
    row("after", c.after, two((_, f) => f.answer ? rc.timeline.stepAnswer(f.answer.label, f.answer.at ? fmtDayV10(f.answer.at, lang) : c.notRecorded) : f.after), c.notRecorded),
    { key: "interpretation", label: c.interpretation, cells: [c.notEstablished, c.notEstablished], unknown: [true, true] },
  ];
}

/**
 * Arbor 3.0 V15 · Lane B1 — COMPARISON: two selected records side by side as a
 * structured table of what each record holds, with its missing context said
 * as missing. Opens each record at its exact source; connected reads are
 * editorial navigation; Ask Arbor is prefilled, never sent. Read-only.
 */
export default function RecordsCompare({ domain, state, nav, entries, name }: {
  domain: DomainId;
  state: RecState;
  nav: RecNav;
  entries: readonly TimelineEntry[];
  name: string;
}) {
  const { childProfile, milestones, behaviorLogs, actionLoop, seedCoach } = useArbor();
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const rc = recordsCopy(lang);
  const c = rc.compare;
  const prc = portraitRingsCopy(uiLang);
  const gender = childProfile.gender ?? null;
  const byId = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const pair = state.picks.map((id) => byId.get(id)).filter((e): e is TimelineEntry => !!e);
  const subName = (id: string) => SUB_AREA_NAME[id]?.[lang] ?? id;
  const reads = useConnectedReads(pair.map((e) => e.subArea), [...new Set(pair.flatMap((e) => e.areas))], 4);
  const back = () => nav({ mode: "timeline" });
  const close = () => nav({ mode: null, picks: [], open: null });

  if (pair.length < 2) {
    return (
      <section className="rc-object" aria-labelledby="rc-cmp-h" data-testid="records-compare" data-object="comparison">
        <ObjectBar back={c.back} onBack={back} mode={c.kicker} icon="compare" close={c.close} onClose={close} />
        <div className="rc-object-body">
          <h2 id="rc-cmp-h" className="rc-title">{c.title}</h2>
          <p className="rc-empty" data-testid="compare-need-two">{c.needTwo}</p>
          <button type="button" className="rc-btn primary" onClick={back}>{c.pickMore}</button>
        </div>
      </section>
    );
  }

  const two = [pair[0], pair[1]] as const;
  const facts = [0, 1].map((i) => entryFacts(two[i], { prc, rc, t, milestones, logs: behaviorLogs ?? [], gender, loops: actionLoop ?? [] })) as unknown as readonly [EntryFacts, EntryFacts];
  const rows = compareRows(two, facts, { rc, lang, areaName: (d) => domainShortName(d, t), subName });
  const apart = daysApart(two[0].at, two[1].at);
  const ret = returnParam(domain, { ...state, mode: "compare", open: null });
  const quote = (e: TimelineEntry, f: EntryFacts) => `${fmtDayV10(e.at, lang).replace(/[⁨⁩]/g, "")} (${rc.types[e.type]}) "${f.what}"`;
  const ask = () => seedCoach?.({ prompt: c.askDraft(isolate(name, lang), quote(two[0], facts[0]), quote(two[1], facts[1])), source: "records-compare" });

  return (
    <section className="rc-object" aria-labelledby="rc-cmp-h" data-testid="records-compare" data-object="comparison">
      <ObjectBar back={c.back} onBack={back} mode={c.kicker} icon="compare" close={c.close} onClose={close} />
      <div className="rc-object-body">
        <div className="rc-lead">
          <p className="rc-crumb">{rc.timeline.kicker}<span aria-hidden="true"> / </span><strong>{c.kicker}</strong></p>
          <h2 id="rc-cmp-h" className="rc-title">{c.title}</h2>
          <p className="rc-sub">{c.lead}</p>
          <p className="rc-chip" data-testid="compare-apart">{apart === 0 ? c.sameDay : apart === 1 ? c.apartOne : c.apart(String(apart))}</p>
        </div>

        <div className="rc-table-wrap">
          <table className="rc-table" data-testid="compare-table">
            <caption className="rc-sr">{c.tableLabel}</caption>
            <thead>
              <tr>
                <th scope="col" className="rc-th-label">{c.rowLabel}</th>
                {two.map((e, i) => (
                  <th scope="col" key={e.id} data-type={e.type}>
                    <span className="rc-th-n">{c.record(String(i + 1))}</span>
                    <span className="rc-th-d">{fmtDayV10(e.at, lang)} · {fmtTimeV10(e.at, lang)}</span>
                    <span className="rc-th-t"><i aria-hidden="true" />{rc.types[e.type]}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} data-row={r.key}>
                  <th scope="row">{r.label}</th>
                  {r.cells.map((cell, i) => <td key={i} className={r.unknown[i] ? "rc-unknown" : undefined} dir="auto">{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rc-cmp-actions">
          {two.map((e, i) => e.leaf ? (
            <a key={e.id} className="rc-btn" href={recordHref(e.leaf, ret)} onClick={() => rememberReturnLeaf(childProfile.id, e.id)} data-testid={`compare-open-${i + 1}`}>
              {c.open(String(i + 1))}<Icon name="chevron_right" size={18} aria-hidden className="rtl:-scale-x-100" />
            </a>
          ) : (
            <button key={e.id} type="button" className="rc-btn" onClick={() => nav({ mode: "timeline", open: e.id })} data-testid={`compare-open-${i + 1}`}>
              {c.open(String(i + 1))}<Icon name="chevron_right" size={18} aria-hidden className="rtl:-scale-x-100" />
            </button>
          ))}
          <button type="button" className="rc-btn rc-btn-ask" onClick={ask} data-testid="compare-ask">
            <Icon name="chat_bubble" size={18} aria-hidden />{c.ask}
          </button>
        </div>

        <div className="rc-cmp-reads">
          <p className="rc-reads-h">{c.connected}<span className="rc-reads-tag">{c.editorial}</span></p>
          {reads && reads.sub.length + reads.area.length === 0 && <p className="rc-muted">{c.noReads}</p>}
          {reads && <ReadList cards={[...reads.sub, ...reads.area]} lang={lang} testId="compare-reads" source="records-compare" />}
        </div>
        <p className="rc-foot" data-testid="compare-foot">{c.foot}</p>
      </div>
    </section>
  );
}
