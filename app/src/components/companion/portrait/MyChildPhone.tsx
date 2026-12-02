import React, { useMemo, useState } from "react";
import { useArbor } from "../../../context/ArborContext";
import { useLanguage } from "../../../context/LanguageContext";
import { PRACTICES } from "../../../content/practices";
import { domainShortName, type DomainId } from "../../../lib/domains/registry";
import { fmtDayV10 as fmtDay, fmtDayMonth } from "../../../lib/formatDate";
import { practiceTryTitle } from "../../../lib/journal/shelfView";
import { milestoneText } from "../../../lib/milestoneData";
import { milestoneAgeLine } from "../../../lib/milestoneAgeLine";
import type { ObserveStatus } from "../../../lib/milestones/observe";
import { shelfOfMilestone } from "../../../lib/milestones/selectByShelf";
import type { NoticePick } from "../NoticeNext";
import { routeHash } from "../../../lib/routes";
import { Receipt, undoThen } from "../../ui/Receipt";
import { SegmentedAnswers } from "../../ui/SegmentedAnswers";
import { useNoticeActions } from "../../../hooks/useNoticeActions";
import { areaInk, placePattern, recordSummary, recordWeeks, type LeavesByDomain } from "./portraitRings";
import { fill, type PortraitRingsCopy } from "./portraitRingsCopy";
import { readReading, writeReading, type ReadingAnswer } from "./readingStore";

export interface MyChildPhoneProps {
  leaves: LeavesByDomain;
  picks: readonly NoticePick[];
  name: string;
  copy: PortraitRingsCopy;
  now: Date;
}

/**
 * H25 (Arbor 2.0) — My child on the phone (AB-MyChild-Phone): the record week
 * by week (counts of what was kept, newest week first; an empty week is a busy
 * week), a pattern (the parent's dated moments first, then Arbor's reading,
 * marked a guess, with another explanation; kept only if the parent says it
 * sounds right), and one next step that names its source.
 *
 * The reading is about WHERE things were noticed, from the place the parent
 * tagged on each moment; it never reads how the child is doing.
 */
export default function MyChildPhone({ leaves, picks, name, copy, now }: MyChildPhoneProps) {
  const { childProfile, behaviorLogs, milestones, restoreMilestone } = useArbor();
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const gender = childProfile.gender ?? null;
  const notices = useNoticeActions();
  const weeks = useMemo(() => recordWeeks(leaves, now, 6), [leaves, now]);
  const summary = useMemo(() => recordSummary(leaves), [leaves]);
  const pattern = useMemo(() => placePattern(leaves, behaviorLogs ?? [], now), [leaves, behaviorLogs, now]);
  const [reading, setReading] = useState<ReadingAnswer | null>(() => (pattern ? readReading(childProfile.id, pattern.id) : null));
  const [readingFresh, setReadingFresh] = useState(false);
  const answerReading = (a: ReadingAnswer | null) => {
    if (!pattern) return;
    writeReading(childProfile.id, pattern.id, a);
    setReading(a);
    setReadingFresh(a !== null);
  };

  // One next step: the pick in the pattern's area, else Arbor's first pick.
  const pick = (pattern ? picks.find((p) => p.domain === pattern.domain) : undefined) ?? picks[0];
  const pickLive = pick ? milestones.find((m) => m.id === pick.milestone.id) ?? pick.milestone : null;
  const shelf = pickLive ? shelfOfMilestone(pickLive) : null;
  const practice = pickLive ? PRACTICES.find((p) => p.milestoneId === pickLive.id) ?? (shelf ? PRACTICES.find((p) => p.shelf === shelf) : undefined) : undefined;
  const [stepReceipt, setStepReceipt] = useState<{ status: ObserveStatus; before: typeof pickLive } | null>(null);
  const [pending, setPending] = useState(false);
  const answerStep = (status: ObserveStatus) => {
    if (!pickLive || pending) return;
    const before = structuredClone(pickLive);
    setPending(true);
    notices.forMilestone(before).onAnswer(status).then(() => { setPending(false); setStepReceipt({ status, before }); }, () => setPending(false));
  };
  const area = (d: DomainId) => domainShortName(d, t);
  const firstName = name;

  return (
    <div className="pr-phone" data-module="child-portrait-phone" data-testid="mychild-phone">
      <section className="pr-card" data-testid="phone-weeks" aria-labelledby="pr-weeks-title">
        <h2 className="pr-card-t" id="pr-weeks-title">{fill(copy.weeksTitle, { name: firstName })}</h2>
        {summary.first && <p className="pr-card-s">{fill(copy.weeksSub, { n: summary.things, date: fmtDayMonth(summary.first, lang), k: summary.areas })}</p>}
        <ol className="pr-weeks">
          {weeks.map((w) => (
            <li key={w.start} className="pr-week" data-testid="phone-week" data-count={w.leaves.length}>
              <span className="pr-week-d">{fmtDayMonth(`${w.start}T12:00:00`, lang)}</span>
              <span className="pr-week-dots" aria-hidden="true">
                {w.leaves.slice(0, 12).map((l) => <i key={l.id} style={{ background: l.kind === "hard" ? "var(--arbor-pink-ink)" : areaInk(l.domain) }} />)}
              </span>
              <span className="pr-week-n">{w.leaves.length ? <b className="arbor-num">{w.leaves.length}</b> : <em>{copy.weekNone}</em>}</span>
            </li>
          ))}
        </ol>
        <p className="pr-foot">{fill(copy.weeksFoot, { name: firstName }, gender)}</p>
      </section>

      <section className="pr-card" data-testid="phone-pattern" aria-labelledby="pr-pattern-title">
        {pattern ? (
          <>
            <h2 className="pr-card-t" id="pr-pattern-title">{fill(copy.patternTitle, { area: area(pattern.domain) })}</h2>
            <h3 className="pr-sub">{fill(copy.patternRecorded, { n: pattern.moments.length })}</h3>
            <ul className="pr-recorded" data-testid="pattern-recorded">
              {pattern.moments.map(({ leaf, log }) => (
                <li key={leaf.id}>
                  <span className="pr-item-s">{fmtDay(leaf.at, lang)} · {copy.places[pattern.place]}</span>
                  <span className="pr-item-t" dir="auto">{t("elev.loop.ms.quoted", { text: log.trigger?.trim() || log.notes?.trim() || copy.kindMoment })}</span>
                </li>
              ))}
            </ul>
            <div className="pr-reading" data-testid="pattern-reading">
              <p className="pr-reading-k">{copy.patternReading}</p>
              <p className="pr-reading-t">{fill(copy.patternGuess[pattern.place], { name: firstName }, gender)}</p>
              <p className="pr-reading-a">{copy.patternAlso}</p>
              {reading ? (
                <Receipt testId="pattern-receipt" tone="soft" announce={readingFresh} undo={{ label: copy.undo, onUndo: undoThen(() => writeReading(childProfile.id, pattern.id, null), () => answerReading(null)) }}>
                  {reading === "right" ? fill(copy.keptReading, { area: area(pattern.domain) }) : copy.droppedReading}
                </Receipt>
              ) : (
                <div className="pr-reading-btns">
                  <button type="button" className="pr-pill" data-testid="pattern-right" onClick={() => answerReading("right")}>{copy.soundsRight}</button>
                  <button type="button" className="pr-pill" data-testid="pattern-not" onClick={() => answerReading("not")}>{copy.notQuite}</button>
                </div>
              )}
            </div>
            <p className="pr-foot">{fill(copy.patternFoot, { name: firstName }, gender)}</p>
          </>
        ) : (
          <>
            <h2 className="pr-card-t" id="pr-pattern-title">{copy.patternReading}</h2>
            <p className="pr-foot" data-testid="pattern-none">{copy.patternNone}</p>
          </>
        )}
      </section>

      {pickLive && pick && (
        <section className="pr-card" data-testid="phone-next" aria-labelledby="pr-next-title">
          <h2 className="pr-card-t" id="pr-next-title">{copy.nextTitle}</h2>
          <p className="pr-card-s">{fill(copy.nextFrom, { name: firstName })}</p>
          {practice && (
            <div className="pr-try">
              <p className="pr-reading-k">{copy.tryThis} · {fill(copy.minutes, { n: practice.minutes })}</p>
              <p className="pr-try-t" dir="auto">{practiceTryTitle(practice, lang, firstName, gender)}</p>
            </div>
          )}
          <p className="pr-why">{fill(copy.nextWhy, {
            area: area(pick.domain), words: milestoneText(pickLive, "title", t, { gender }),
            source: ["CDC 2022", milestoneAgeLine(pickLive, t)].filter(Boolean).join(" · "),
          })}</p>
          <a className="pr-link" href={`#${routeHash("practice")}`} data-testid="next-routine">{copy.makeRoutine}</a>
          <h3 className="pr-sub">{copy.afterTry}</h3>
          {stepReceipt ? (
            <Receipt testId="next-receipt" tone="soft" undo={{ label: copy.undo, onUndo: undoThen(() => stepReceipt.before && restoreMilestone(stepReceipt.before), () => setStepReceipt(null)) }}>
              {stepReceipt.status === "yes" ? copy.seenLine : stepReceipt.status === "not_yet" ? copy.notYetLine : copy.notSureLine}
            </Receipt>
          ) : (
            <SegmentedAnswers ariaLabel={milestoneText(pickLive, "title", t, { gender })} selected={null} disabled={pending} onAnswer={answerStep} />
          )}
          <p className="pr-foot">{fill(copy.nextFoot, { words: milestoneText(pickLive, "title", t, { gender }) })}</p>
        </section>
      )}
    </div>
  );
}
