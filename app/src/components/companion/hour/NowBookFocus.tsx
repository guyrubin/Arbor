import React from "react";
import Icon from "../../ui/Icon";
import { Receipt, undoThen } from "../../ui/Receipt";
import { planString } from "../../../lib/plans/planStrings";
import { nightRecorded, nightsCount, type ActivePlan } from "../../../lib/plans/planWeek";
import { isolate } from "../../../lib/bidi";
import type { NowHourCopy } from "./nowHourCopy";
import { eveningStrip, minutesUntil, stopAt, storyTime, type EveningStrip } from "./eveningStrip";

/**
 * NOW-02 / NOW-03 (board AB-Now-D evening, AB-Phone screen 1): tonight's book as
 * Now's focus card. The cover at the start, a timed kicker, the serif "Read “…”
 * together", one line of why, the evening as a strip (a track on desktop, time
 * chips on the phone), the plan's nights as dots, ONE filled "Open book" and one
 * outline "Read it on the phone", and the source thread ("your plan of 3 Nov").
 *
 * Whether tonight happened is asked on the plan's own page after reading (the
 * Challenge screen's night question); here a confirmed night shows only its
 * receipt and Undo. Counts and positions, never a verdict about the child.
 */
export interface NowBookFocusProps {
  plan: ActivePlan;
  lang: "en" | "he";
  childName: string;
  now: Date;
  desk: boolean;
  copy: NowHourCopy;
  /** The family's bedtime ("HH:MM", Settings), when set. */
  bedtimeFrom?: string | null;
  /** Tonight's started bedtime routine, when there is one. */
  routine?: { label: string; complete: boolean } | null;
  /** "your plan of 3 Nov". */
  source: string;
  titleId: string;
  primaryAttrs?: Record<string, string>;
  onOpen: () => void;
  onRead: () => void;
  onUndoNight: () => void | Promise<void>;
}

export function bookFocusStrip(p: Pick<NowBookFocusProps, "plan" | "now" | "bedtimeFrom" | "routine" | "copy" | "lang">): EveningStrip {
  return eveningStrip({
    now: p.now, bedtimeFrom: p.bedtimeFrom, planMinutes: p.plan.doc.minutes, routine: p.routine ?? null,
    story: { label: p.copy.story, done: nightRecorded(p.plan.doc, p.now) }, lightsOutLabel: p.copy.lightsOut,
  });
}

export function NowBookFocus(p: NowBookFocusProps) {
  const { plan, lang, copy, now, desk } = p;
  const name = isolate(p.childName, lang);
  const title = plan.def.title[lang];
  const total = plan.doc.durationDays;
  const night = Math.min(plan.day, total);
  const kept = nightsCount(plan.doc);
  const recorded = nightRecorded(plan.doc, now);
  const at = storyTime(p.bedtimeFrom, plan.doc.minutes);
  const inMin = minutesUntil(now, at);
  const strip = bookFocusStrip(p);
  const why = [plan.def.coverLine[lang], plan.def.parent.together[lang]].filter(Boolean).join(" ");
  const read = copy.bookRead(kept);
  const cover = <span className="nh-book-cover" role="img" aria-label={title} data-testid="now-book-cover">
    <i className="nh-book-spine" aria-hidden="true" />
    <b dir="auto">{title}</b>
    <small dir="auto">{plan.def.coverNameLine[lang].replace("{name}", p.childName)}</small>
  </span>;
  const showStrip = strip.stops.length > 1;
  return <section className="nh-book" data-module="now-plan-night" data-testid="now-book-focus" aria-labelledby={p.titleId}>
    {cover}
    <div className="nh-book-words">
      <p className="nh-book-kicker" data-testid="now-book-kicker">{desk ? copy.bookEyebrow(name, at, inMin) : copy.bookEyebrowShort(inMin)}</p>
      <h2 id={p.titleId} className="nh-book-title" dir="auto">{copy.bookTitle(title)}</h2>
      {desk && why && <p className="nh-book-why" dir="auto">{why}</p>}
      {/* The phone draws the strip as time chips under the greeting (NowView), not inside the card. */}
      {desk && showStrip && <EveningTrack strip={strip} copy={copy} name={name} />}
      <p className="nh-book-nights" data-plan-trail="">
        {desk && <span className="nh-book-dots" role="img" aria-label={copy.nightOf(night, total)}>
          {Array.from({ length: total }, (_, i) => <i key={i} className={i + 1 < night ? "past" : i + 1 === night ? "here" : undefined} />)}
        </span>}
        <span><b>{copy.bookNights(night, total, name)}</b>{read && <> · {read}</>}</span>
      </p>
      {recorded && <Receipt testId="now-book-night-kept" undo={{ label: copy.undo, onUndo: undoThen(() => p.onUndoNight(), () => undefined) }}>
        <span data-plan-night-done="">{copy.nightKept}</span>
      </Receipt>}
      <div className="nh-book-actions">
        <button type="button" className="nh-btn pri" data-plan-open="" {...p.primaryAttrs} onClick={p.onOpen}>{planString("card.open", lang)}</button>
        {desk && <button type="button" className="nh-btn sec" data-testid="now-book-read" onClick={p.onRead}>{copy.readOnPhone}</button>}
        <span className="nh-thread" data-testid="now-book-source"><b aria-hidden="true">1</b><span dir="auto">{p.source}</span></span>
      </div>
    </div>
  </section>;
}

function EveningTrack({ strip, copy, name }: { strip: EveningStrip; copy: NowHourCopy; name: string }) {
  const n = strip.stops.length;
  const doneUntil = strip.stops.reduce((last, s, i) => (s.state === "done" ? i : last), -1);
  const fill = doneUntil < 0 ? strip.nowAt : Math.max(strip.nowAt, stopAt(doneUntil, n));
  return <div className="nh-evening" data-testid="now-evening-strip" role="group" aria-label={copy.stripAria(name)}>
    <div className="nh-evening-head">
      <span className="nh-evening-title">{copy.eveningOf(name)}</span>
      {strip.lightsOut && <span className="nh-evening-out">{copy.lightsOutAt(strip.lightsOut)}</span>}
    </div>
    <div className="nh-track" aria-hidden="true">
      <i className="nh-track-line" />
      <i className="nh-track-fill" style={{ inlineSize: `${fill * 100}%` }} />
      {strip.nowAt < 1 && <span className="nh-track-now" style={{ insetInlineStart: `${strip.nowAt * 100}%` }}><b>{copy.nowMark}</b><i /></span>}
      {strip.stops.map((s, i) => <span key={s.kind} className={`nh-stop ${s.state}`} style={{ insetInlineStart: `${stopAt(i, n) * 100}%` }}>
        <i className="dot" />{s.time ? <b className="t">{s.time}</b> : <b className="t empty" />}<span className="s" dir="auto">{s.label}</span>
      </span>)}
    </div>
    <ol className="sr-only">{strip.stops.map((s) => <li key={s.kind}>{[s.time, s.label, s.state === "done" ? copy.stopDone : s.state === "current" ? copy.stopCurrent : null].filter(Boolean).join(" · ")}</li>)}</ol>
  </div>;
}

export function EveningChips({ strip, copy, name }: { strip: EveningStrip; copy: NowHourCopy; name: string }) {
  return <ol className="nh-chips" data-testid="now-evening-strip" aria-label={copy.stripAria(name)}>
    {strip.stops.map((s) => <li key={s.kind} className={`nh-chip ${s.state}`} aria-current={s.state === "current" ? "step" : undefined}>
      {s.state === "done" && <Icon name="check" size={14} />}
      {s.time && <b>{s.time}</b>}<span dir="auto">{s.label}</span>
    </li>)}
  </ol>;
}
