import React, { useMemo, useRef, useState } from "react";
import { useArbor } from "../../../../context/ArborContext";
import { useLanguage } from "../../../../context/LanguageContext";
import { dayKey } from "../../../../practice/signals";
import { sameLocalHistoryRows } from "../../../../lib/historyWindow";
import { useNowClock } from "../../../companion/useNowClock";
import { handoffCopy } from "../../../foryou/atlas/atlasHandoffCopy";
import { useObservations } from "../../../../hooks/useObservations";
import { programPageModel } from "../../../../lib/programPage";
import { programById, programWeek } from "../../../../content/programs";
import { PRACTICES, type Practice } from "../../../../content/practices";
import { practiceRenderable } from "../../../../content/pilotRenderable";
import { practiceDoseEntry, todayDose } from "../../../../lib/practice/choosePractice";
import { resolveHebrewSlash } from "../../../../lib/hebrewSlashGender";
import { openProgramPage } from "../../../foryou/ForYouPrograms";
import { careR2Copy } from "../careR2Copy";
import { programJourney } from "../../../../lib/programs/journey";
import { JourneyStages } from "../../../program/ProgramJourney";
import { journeyCopy } from "../../../program/journeyCopy";

/* H18 — the Talk Together week path (CAP-Speech "For you · Talk Together"):
   the weeks as a path (done, this week, next), today's five minutes with its
   "say this" line, "We tried it" (the program's dose row — the same one Now
   writes, so a day counts once), and the program's own three counts. Counts
   only: no week is passed or failed. Shown only while Talk Together runs. */

export default function TalkTogetherPath({ programs }: { programs: readonly unknown[] }) {
  const { childProfile, actionLoop, setActiveTab } = useArbor();
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const c = careR2Copy(uiLang).talk;
  const observations = useObservations();
  const now = useNowClock();
  const model = useMemo(
    () => programPageModel(programs, { childId: childProfile.id, actionLoops: actionLoop, observations }, now, lang, childProfile.gender ?? null),
    [programs, childProfile.id, childProfile.gender, actionLoop, observations, now, lang],
  );
  if (!model || model.programId !== "talk-together" || model.status !== "active") return null;
  const program = programById(model.programId);
  const week = program ? programWeek(program, model.week) : undefined;
  const found = week ? PRACTICES.find((p) => p.id === week.practices[(now.getDate() - 1) % Math.max(1, week.practices.length)]) : undefined;
  const practice = found && practiceRenderable(found, now) ? found : undefined;
  const say = practice ? (lang === "he" ? resolveHebrewSlash(practice.say.he, childProfile.gender ?? null) : practice.say.en) : "";
  const todo = practice ? (lang === "he" ? resolveHebrewSlash(practice.do.he, childProfile.gender ?? null) : practice.do.en) : "";
  // V15 B3: the same journey object as the program page (one stage grammar, the
  // enrolment's own states); a stage opens that week on the program's journey.
  const journey = program ? programJourney(program, model.enrolment, { childId: childProfile.id, actionLoops: actionLoop, observations }, now, lang, childProfile.gender ?? null) : null;
  const jc = journeyCopy(lang);
  const openWeek = (n: number) => openProgramPage(setActiveTab as never, { program: model.programId, week: n, from: "care" });
  return (
    <section className="c2-card" aria-labelledby="c2-tt-t" data-testid="care-talk-together">
      <span className="c2-small">{c.kicker(model.weeks)}</span>
      <h3 id="c2-tt-t" className="c2-t">{c.week(model.week, model.weekRows.find((w) => w.n === model.week)?.title ?? model.skill)}</h3>
      {journey && (
        <div data-testid="care-talk-journey">
          <JourneyStages journey={journey} selected={model.week} onSelect={openWeek} c={jc} lang={lang} now={now} label={jc.careRail(model.name)} compact testId="care-talk-stage" />
          <p className="c2-small" style={{ marginTop: 6 }}>
            {(() => { const next = model.weekRows.find((w) => w.n === model.week + 1); return next ? <bdi dir="auto">{`${next.title} · ${c.nextWeek}`}</bdi> : null; })()}
          </p>
        </div>
      )}
      {practice && (
        <div className="c2-from">
          <span className="c2-small"><b>{c.today(practice.minutes)}</b></span>
          <p dir="auto">{todo}</p>
          <span className="c2-small">{c.sayThis}</span>
          <p className="c2-say" dir="auto">“{say}”</p>
        </div>
      )}
      {practice && <TalkPracticeAction key={JSON.stringify([childProfile.id, dayKey(now), practice.id])} practice={practice} say={say} now={now} />}
      <ul className="c2-counts">
        {model.counts.filter((x) => x.value != null).map((x) => <li key={x.id}>{x.value} · {x.label}</li>)}
      </ul>
      <button type="button" className="c2-link" onClick={() => openProgramPage(setActiveTab as never, { program: model.programId, from: "care" })}>{c.open}</button>
    </section>
  );
}

/** Only a plain, matching Talk Together answer can be undone here. Preserve
 * another practice, a skip, an adaptation and anything added in Tonight. */
export function TalkPracticeAction({ practice, say, now }: { practice: Practice; say: string; now: Date }) {
  const { childProfile, actionLoop, actionLoopConfirmed, recordPracticeDose, undoPracticeDose, setActiveTab } = useArbor();
  const { uiLang, t } = useLanguage();
  const c = careR2Copy(uiLang).talk;
  const copy = handoffCopy[uiLang];
  const dose = todayDose(actionLoop, childProfile.id, now);
  const tried = !!dose && dose.source === "practice" && dose.status === "completed" &&
    dose.practiceId === practice.id && dose.programId === "talk-together" && !dose.outcome &&
    dose.selfCount == null && !dose.whatHappened && !dose.practiceAdaptation && !dose.sharedWithCoParent;
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<{ row: ReturnType<typeof practiceDoseEntry>; undo: boolean } | null>(null);
  const changed = failure && !sameLocalHistoryRows([dose], JSON.stringify([failure.undo ? failure.row : null]));
  const view = !actionLoopConfirmed || (!!dose && !tried) || !!changed;

  const toggle = async () => {
    if (busy.current) return;
    if (view || dayKey(now) !== dayKey(new Date()) || !practiceRenderable(practice)) {
      setActiveTab("overview");
      return;
    }
    const row = failure?.row ?? dose ?? practiceDoseEntry(
      { practice, milestone: null, shelf: practice.shelf, programId: "talk-together" }, "did", childProfile.id, say,
    );
    busy.current = true;
    setSaving(true);
    setFailure(null);
    try {
      if (dose) await undoPracticeDose(row);
      else await recordPracticeDose(row);
    } catch {
      setFailure({ row, undo: !!dose });
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  return <>
    <button type="button" aria-pressed={view || saving ? undefined : tried} aria-busy={saving} disabled={saving}
      className={`c2-btn ${tried && !view && !saving ? "ok" : "fill"}`} style={{ alignSelf: "flex-start" }}
      onClick={toggle} data-testid="care-talk-tried">
      {saving ? t("coach.doc.saving") : view ? copy.view : tried ? c.triedUndo : c.tried}
    </button>
    {failure && <p className="c2-small" role="status">{changed ? copy.changed : copy.failed}</p>}
  </>;
}
