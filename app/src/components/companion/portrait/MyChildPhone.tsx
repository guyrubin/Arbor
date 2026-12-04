import React, { useMemo, useState } from "react";
import { useArbor } from "../../../context/ArborContext";
import { useLanguage } from "../../../context/LanguageContext";
import { PRACTICES } from "../../../content/practices";
import { DOMAIN_IDS, domainShortName, type DomainId } from "../../../lib/domains/registry";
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
import { HARD_MARK, areaHue, placePattern, recordSummary, recordWeeks, type LeavesByDomain } from "./portraitRings";
import { fill, type PortraitRingsCopy } from "./portraitRingsCopy";
import { readReading, writeReading, type ReadingAnswer } from "./readingStore";
import { resolveHebrewSlash } from "../../../lib/hebrewSlashGender";
import { defaultIcsEgressDeps, saveIcsFile } from "../../../lib/careTrack";
import { clockOfMinutes, nextReminderAt, reminderToIcs } from "../../coach/answerModel";
import { journalCopy } from "../../moments/journalCopy";

export interface MyChildPhoneProps {
  leaves: LeavesByDomain;
  picks: readonly NoticePick[];
  name: string;
  copy: PortraitRingsCopy;
  now: Date;
  /**
   * AB-MyChild-Phone: three separate phone screens, one at a time — the record
   * week by week (My child › Moments on a phone), a pattern, and one next step
   * (#/development?screen=pattern|next). Each carries its own eyebrow.
   */
  screen: MyChildPhoneScreen;
  /** Moments stamps its own modules: inside it, the week card is part of the toolbar module. */
  stampModule?: boolean;
  /** S5C1-05: the record's one start date (Moments' and Portrait's eyebrows); the leaves' first date when absent. */
  since?: string | null;
}

export type MyChildPhoneScreen = "week" | "pattern" | "next";
/** `?screen=` → a phone screen of My child, or null (the portrait itself). */
export function parsePhoneScreen(raw: string | null | undefined): MyChildPhoneScreen | null {
  return raw === "week" || raw === "pattern" || raw === "next" ? raw : null;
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
export default function MyChildPhone({ leaves, picks, name, copy, now, screen, stampModule = true, since }: MyChildPhoneProps) {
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
  const weekAreas = DOMAIN_IDS.filter((d) => weeks.some((w) => w.leaves.some((l) => l.domain === d && l.kind !== "hard")));
  // Remind me: a calendar file on the device, like the answer's Remind me (the parent's calendar does the reminding).
  const remindAt = useMemo(() => nextReminderAt(now.getTime()), [now]);
  const remindTime = clockOfMinutes(remindAt.getHours() * 60 + remindAt.getMinutes());
  const [remind, setRemind] = useState<{ busy?: boolean; ok?: boolean; failed?: boolean } | null>(null);
  const remindMe = async () => {
    if (!pickLive || remind?.busy) return;
    setRemind({ busy: true });
    const what = practice ? practiceTryTitle(practice, lang, name, gender) : milestoneText(pickLive, "title", t, { gender });
    try {
      const channel = await saveIcsFile(reminderToIcs({ what, atMs: remindAt.getTime(), nowMs: Date.now(), id: `mychild-${pickLive.id}-${Date.now()}` }), defaultIcsEgressDeps());
      setRemind(channel === "unavailable" ? { failed: true } : { ok: true });
    } catch { setRemind({ failed: true }); }
  };
  const firstName = name;
  const j = journalCopy(uiLang);
  const eyebrow = screen === "week" ? j.phone.time : screen === "pattern" ? j.phone.pattern : j.phone.next;

  return (
    <div className="pr-phone" {...(stampModule ? { "data-module": "child-portrait-phone" } : {})} data-testid="mychild-phone" data-screen={screen}>
      <p className="pr-eyebrow pr-screen-k" data-testid="phone-screen-eyebrow">{eyebrow}</p>
      {screen === "week" && <section className="pr-card" data-testid="phone-weeks" aria-labelledby="pr-weeks-title">
        <h2 className="pr-card-t" id="pr-weeks-title">{fill(copy.weeksTitle, { name: firstName })}</h2>
        {summary.first && <p className="pr-card-s">{fill(copy.weeksSub, { n: summary.things, date: fmtDayMonth(since ?? summary.first, lang), k: summary.areas })}</p>}
        {/* Polish 2 Dec (AB-MyChild-Phone): one bordered list, a rule between weeks; the count at the end, 0 for a quiet week. */}
        <ol className="pr-weeks">
          {weeks.map((w) => (
            <li key={w.start} className="pr-week" data-testid="phone-week" data-count={w.leaves.length}>
              <span className="pr-week-d">{fmtDayMonth(`${w.start}T12:00:00`, lang)}</span>
              {w.leaves.length ? (
                <span className="pr-week-dots" aria-hidden="true">
                  {w.leaves.slice(0, 12).map((l) => <i key={l.id} style={{ background: l.kind === "hard" ? HARD_MARK : areaHue(l.domain) }} />)}
                </span>
              ) : <em className="pr-week-none">{copy.weekNone}</em>}
              <b className="pr-week-n arbor-num">{w.leaves.length}</b>
            </li>
          ))}
        </ol>
        {weekAreas.length > 0 && (
          <ul className="pr-week-key" aria-hidden="true">
            {weekAreas.map((d) => <li key={d}><i style={{ background: areaHue(d) }} />{area(d)}</li>)}
          </ul>
        )}
        <p className="pr-foot">{fill(copy.weeksFoot, { name: firstName }, gender)}</p>
        {pickLive && pick && (
          <a className="pr-notice-next" data-testid="phone-next-notice" href={`#${routeHash("milestones", { area: pick.domain, mi: pickLive.id })}`}>
            <span className="pr-eyebrow">{fill(copy.nextNoticeK, { area: area(pick.domain) })}</span>
            <b dir="auto">{milestoneText(pickLive, "title", t, { gender })}</b>
            <span className="pr-notice-src">{["CDC 2022", milestoneAgeLine(pickLive, t)].filter(Boolean).join(" · ")}</span>
          </a>
        )}
      </section>}

      {screen === "pattern" && <section className="pr-card" data-testid="phone-pattern" aria-labelledby="pr-pattern-title">
        {pattern ? (
          <>
            <h2 className="pr-card-t" id="pr-pattern-title">{fill(copy.patternTitle, { area: area(pattern.domain) })}</h2>
            <h3 className="pr-eyebrow">{fill(copy.patternRecorded, { n: pattern.moments.length })}</h3>
            <ul className="pr-recorded" data-testid="pattern-recorded">
              {pattern.moments.map(({ leaf, log }) => (
                <li key={leaf.id}>
                  <b className="pr-rec-d">{fmtDay(leaf.at, lang)} · {copy.places[pattern.place]}</b>
                  <span className="pr-rec-q" dir="auto">{t("elev.loop.ms.quoted", { text: log.trigger?.trim() || log.notes?.trim() || copy.kindMoment })}</span>
                </li>
              ))}
            </ul>
            <div className="pr-reading-wrap" data-testid="pattern-reading">
            <h3 className="pr-eyebrow pr-eyebrow-lav">{copy.patternReading}</h3>
            <div className="pr-reading">
              <p className="pr-reading-t">{fill(copy.patternGuess[pattern.place], { name: firstName }, gender)}</p>
              <p className="pr-reading-a">{copy.patternAlso}</p>
            </div>
            {reading ? (
                <Receipt testId="pattern-receipt" tone="soft" announce={readingFresh} undo={{ label: copy.undo, onUndo: undoThen(() => writeReading(childProfile.id, pattern.id, null), () => answerReading(null)) }}>
                  {reading === "right" ? fill(copy.keptReading, { area: area(pattern.domain) }) : copy.droppedReading}
                </Receipt>
              ) : (
                <div className="pr-reading-btns">
                  <button type="button" className="pr-btn filled lav" data-testid="pattern-right" onClick={() => answerReading("right")}>{copy.soundsRight}</button>
                  <button type="button" className="pr-btn" data-testid="pattern-not" onClick={() => answerReading("not")}>{copy.notQuite}</button>
                </div>
              )}
            </div>
            <p className="pr-foot pr-foot-c">{fill(copy.patternFoot, { name: firstName }, gender)}</p>
          </>
        ) : (
          <>
            <h2 className="pr-card-t" id="pr-pattern-title">{copy.patternReading}</h2>
            <p className="pr-foot" data-testid="pattern-none">{copy.patternNone}</p>
          </>
        )}
      </section>}

      {screen === "next" && !(pickLive && pick) && (
        <section className="pr-card" data-testid="phone-next-none" aria-labelledby="pr-next-title">
          <h2 className="pr-card-t" id="pr-next-title">{copy.nextTitle}</h2>
          <p className="pr-foot">{j.phone.nextNone}</p>
        </section>
      )}
      {screen === "next" && pickLive && pick && (
        <section className="pr-card" data-testid="phone-next" aria-labelledby="pr-next-title">
          <h2 className="pr-card-t" id="pr-next-title">{copy.nextTitle}</h2>
          <p className="pr-card-s">{fill(copy.nextFrom, { name: firstName })}</p>
          <div className="pr-try">
            <p className="pr-eyebrow pr-eyebrow-lav">{practice ? `${copy.tryThis} · ${fill(copy.minutes, { n: practice.minutes })}` : fill(copy.nextNoticeK, { area: area(pick.domain) })}</p>
            <p className="pr-try-t" dir="auto">{practice ? practiceTryTitle(practice, lang, firstName, gender) : milestoneText(pickLive, "title", t, { gender })}</p>
            {practice?.say?.[lang] && <p className="pr-try-say" dir="auto">{t("elev.loop.ms.quoted", { text: resolveHebrewSlash(practice.say[lang], gender).replace(/\{name\}/g, firstName) })}</p>}
            <p className="pr-why">{fill(copy.nextWhy, {
              area: area(pick.domain), words: milestoneText(pickLive, "title", t, { gender }),
              source: ["CDC 2022", milestoneAgeLine(pickLive, t)].filter(Boolean).join(" · "),
            })}</p>
          </div>
          <a className="pr-btn filled block" href={`#${routeHash("practice")}`} data-testid="next-routine">{copy.makeRoutine}</a>
          {remind?.ok ? (
            <Receipt testId="next-reminded" tone="soft">{fill(copy.reminded, { time: remindTime })}</Receipt>
          ) : (
            <button type="button" className="pr-btn block" data-testid="next-remind" disabled={remind?.busy} onClick={() => void remindMe()}>{fill(copy.remindAt, { time: remindTime })}</button>
          )}
          {remind?.failed && <p className="pr-failed" role="alert">{copy.remindFailed}</p>}
          <h3 className="pr-eyebrow">{copy.afterTry}</h3>
          {stepReceipt ? (
            <Receipt testId="next-receipt" tone="soft" undo={{ label: copy.undo, onUndo: undoThen(() => stepReceipt.before && restoreMilestone(stepReceipt.before), () => setStepReceipt(null)) }}>
              {stepReceipt.status === "yes" ? copy.seenLine : stepReceipt.status === "not_yet" ? copy.notYetLine : copy.notSureLine}
            </Receipt>
          ) : (
            <SegmentedAnswers className="pr-answers pills" ariaLabel={milestoneText(pickLive, "title", t, { gender })} selected={null} disabled={pending} onAnswer={answerStep} />
          )}
          <p className="pr-foot">{fill(copy.nextFoot, { words: milestoneText(pickLive, "title", t, { gender }) })}</p>
        </section>
      )}
    </div>
  );
}
