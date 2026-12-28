import React, { useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { Icon } from "../ui/Icon";
import type { AreaActivity } from "../../lib/areas/activity";
import { changeOrder, lastTried, triedItEntry, triedToday, TRIED_IT, type TriedIt } from "../../lib/areas/triedIt";
import type { AreaCopy } from "./areaCopy";

/**
 * H37 (Arbor 2.0, board CAP-Areas "Do today, in full") — one activity with
 * every field it carries: steps and the say line, then Purpose · Age · Time
 * and things | Change it · Notice · Source (polish 2 Dec: the board's three columns), then "How did it go?" (Did it · Easier · Same ·
 * Harder: one tap on its own actionLoops row, Undo after) and Next. A field
 * the content lacks says so in one line instead of disappearing. The previous
 * tap orders the variations (after "Harder" the easier version leads).
 */
export default function ActivityFull({ activity, copy, id, compact = false }: { activity: AreaActivity; copy: AreaCopy; id?: string; compact?: boolean }) {
  /** The activity's own lower age bound (months) — never the child's age (GP-01). */
  const fromMonths = activity.ageMonths;
  const { childProfile, actionLoop, recordPracticeDose, removeTodayAction } = useArbor();
  const { t } = useLanguage();
  const [now] = useState(() => new Date());
  const saved = triedToday(actionLoop, childProfile.id, activity.id, now);
  const [local, setLocal] = useState<TriedIt | null | undefined>(undefined);
  const answer: TriedIt | null = local !== undefined ? local : saved?.triedIt ?? null;
  const last = lastTried(actionLoop, childProfile.id, activity.id, now);
  const order = changeOrder(last);
  const variations = [
    activity.easier ? { k: "easier", text: copy.full.easier(activity.easier) } : null,
    activity.harder ? { k: "harder", text: copy.full.harder(activity.harder) } : null,
  ].filter((x): x is { k: string; text: string } => !!x);
  if (order === "harder-first") variations.reverse();

  const tap = (a: TriedIt) => {
    if (answer === a) {
      setLocal(null);
      void removeTodayAction(activity.id && saved?.id ? saved.id : triedItEntry(activity, a, childProfile.id, now).id);
      return;
    }
    setLocal(a);
    recordPracticeDose(triedItEntry(activity, a, childProfile.id, now));
  };
  const undo = () => {
    setLocal(null);
    void removeTodayAction(triedItEntry(activity, "did", childProfile.id, now).id);
  };
  const note = answer === "harder" ? copy.tried.noteHarder : answer === "easier" ? copy.tried.noteEasier : answer ? copy.tried.noteKept : copy.tried.idle;
  const need = copy.full.needLine(copy.doToday.minutes(String(activity.minutes)), activity.things ?? copy.full.needNothing);
  const H = compact ? "h4" : "h3";
  const Title = compact ? "h3" : "h2";

  return (
    <section className={`ar-full${compact ? " compact" : ""}`} id={id} aria-labelledby={`${id ?? activity.id}-h`} data-activity={activity.id} data-kind={activity.kind}>
      {!compact && (
        <div className="ar-full-head">
          <Title id={`${id ?? activity.id}-h`} className="ar-item-title" dir="auto">{activity.title}</Title>
          <p className="ar-lane-h">{copy.full.title.replace(/^\d · /, "")}</p>
          {activity.source && <p className="ar-meta" dir="auto">{activity.source.label}</p>}
        </div>
      )}
      {compact && <Title id={`${id ?? activity.id}-h`} className="ar-sr">{activity.title}</Title>}
      <div className="ar-full-grid">
        <div className="ar-full-main">
          <H className="ar-field-k">{copy.full.steps}</H>
          <ol className="ar-steps">
            {activity.steps.map((s, i) => <li key={i}><span className="n" aria-hidden="true">{i + 1}</span><span dir="auto">{s}</span></li>)}
          </ol>
          {activity.say && (
            <div className="ar-say">
              <H className="ar-field-k">{copy.full.say}</H>
              <p dir="auto">{t("elev.loop.ms.quoted", { text: activity.say })}</p>
            </div>
          )}
        </div>
        <dl className="ar-fields">
          <div className="ar-field"><dt>{copy.full.why}</dt><dd className={activity.why ? undefined : "gap"} dir="auto">{activity.why ?? copy.full.noWhy}</dd></div>
          {fromMonths !== null && <div className="ar-field"><dt>{copy.full.ageLine}</dt><dd dir="auto">{copy.full.ageFrom(String(fromMonths))}</dd></div>}
          <div className="ar-field"><dt>{copy.full.need}</dt><dd dir="auto">{need}</dd></div>
        </dl>
        <dl className="ar-fields">
          <div className="ar-field">
            <dt>{copy.full.change}</dt>
            {variations.length ? (
              <dd>
                {last === "harder" && <span className="ar-field-note">{copy.full.lastHarder}</span>}
                {last === "easier" && <span className="ar-field-note">{copy.full.lastEasier}</span>}
                {variations.map((v) => <span key={v.k} className="ar-var" dir="auto">{v.text}</span>)}
              </dd>
            ) : <dd className="gap">{copy.full.noChange}</dd>}
          </div>
          {activity.notice && <div className="ar-field"><dt>{copy.full.notice}</dt><dd dir="auto">{activity.notice}</dd></div>}
          <div className="ar-field">
            <dt>{copy.full.source}</dt>
            {activity.source ? (
              <dd>{activity.source.url
                ? <a href={activity.source.url} target="_blank" rel="noopener noreferrer" className="ar-src" aria-label={copy.full.openSource(activity.source.label)} dir="auto">{activity.source.label}<Icon name="open_in_new" size={14} aria-hidden /></a>
                : <span dir="auto">{activity.source.label}</span>}</dd>
            ) : <dd className="gap">{copy.full.noSource}</dd>}
          </div>
        </dl>
      </div>
      <div className="ar-tried" role="group" aria-label={copy.tried.question}>
        <div className="ar-tried-row">
          <p className="ar-tried-q">{copy.tried.question}</p>
          {TRIED_IT.map((a) => (
            <button key={a} type="button" className="ar-pill" aria-pressed={answer === a} onClick={() => tap(a)} data-tried={a}>{copy.tried[a]}</button>
          ))}
          <p className="ar-note" role="status">{note}{answer && <> <button type="button" className="ar-undo inline" onClick={undo}>{copy.tried.undo}</button></>}</p>
          <p className="ar-next"><b>{copy.full.next}</b> <span dir="auto">{activity.next ?? copy.full.noNext}</span></p>
        </div>
      </div>
    </section>
  );
}
