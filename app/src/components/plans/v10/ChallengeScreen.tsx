import React, { useMemo, useRef, useState } from "react";
import { Icon } from "../../ui/Icon";
import { RouteHead, TokenLegend } from "../../../design/primitives";
import type { Composition } from "../../../design/useComposition";
import { planString } from "../../../lib/plans/planStrings";
import { fmtDayV10 } from "../../../lib/formatDate";
import { daysBetween, dayKey } from "../../../lib/programs/enrolment";
import { activePlans, nightRecorded, nightsCount, planReflectFrom, tonightStepForChild, tonightStepForParent, type ActivePlan, type NightSetOutcome } from "../../../lib/plans/planWeek";
import { planBookFromDoc } from "../../../lib/library/plans/planBookDoc";
import type { PatternDef } from "../../../lib/library/plans/patterns";
import type { HeGender, PatternId } from "../../../lib/library/types";
import { PlanCoach, type SaveCheckIn } from "./PlanCoach";
import { ChallengeBook } from "./ChallengeBook";
import { plansCopy } from "./plansCopy";
import { JourneyBar } from "./JourneyBar";
import PlaceScene from "../../scene/PlaceScene";
import "../../together/togetherStrip.css";
import { planName, stepName } from "../../../lib/plans/planNames";
import { ChallengeRunNow, trackNightWrite, type NightWrite, type NightWriteKind } from "./ChallengeRunNow";

/**
 * Challenge Plans, homed under Now › Plans (Guy, 16 Nov). One page per running
 * plan (N-Challenge): the stage (the book's typographic cover, its title, the
 * night count and the journey road: recognise → agree → preview → try →
 * reflect), "Today" (tonight's step as the parent does it beside the child's
 * own line from the book, and the night question), the plan on one page (the
 * three approved steps and the box, the nights a parent confirmed, the
 * sources), then every pattern this family may start.
 *
 * Restyle only (B-GA-37): pattern wording, steps and safety copy come from the
 * pattern registry unchanged. FIREWALL: counts of nights a parent confirmed;
 * a night with no answer is unknown (dashed), never a miss; the child never
 * sees this surface.
 */

export interface ChallengeScreenProps {
  lang: "en" | "he";
  composition: Composition;
  childName: string;
  gender: HeGender;
  planRows: readonly unknown[];
  /** Patterns this family may compose (server table), in authored order. */
  composable: PatternDef[];
  now: Date;
  /** The plan asked for (`?challenge=<id>`); null = the list (and the newest running plan). */
  focus: PatternId | null;
  onFocus: (pattern: PatternId) => void;
  onStart: (def: PatternDef) => void;
  onOpenBook: (plan: ActivePlan) => void;
  onHelp?: (id?: string) => void;
  onCheckIn?: SaveCheckIn;
  onChange: (plan: ActivePlan) => void;
  onPrint: (plan: ActivePlan) => void;
  onKeep: (plan: ActivePlan) => void;
  onClose: (plan: ActivePlan) => void;
  onNight: (plan: ActivePlan) => void;
  onUndoNight: (plan: ActivePlan) => void;
  onJournal: (plan: ActivePlan) => void;
  /** V15 CC-04: the same night write as onNight / onUndoNight, awaited, for the today-first block's receipt. Absent → that block is read-only. */
  writeNight?: (plan: ActivePlan, kind: NightWriteKind) => Promise<void | NightSetOutcome>;
}

const fmt = (lang: "en" | "he", d: Date, opts: Intl.DateTimeFormatOptions) => {
  try {
    return new Intl.DateTimeFormat(lang === "he" ? "he-IL" : "en-GB", opts).format(d);
  } catch {
    return d.toDateString();
  }
};
const dayDate = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12);
};

/** "Night 9 of 14" as a figure: the number big, the words around it (one template). */
function NightFig({ lang, night, total }: { lang: "en" | "he"; night: number; total: number }) {
  const [before, after = ""] = planString("card.night", lang, { n: "\u0000", total }).split("\u0000");
  return <p className="pb-night">{before.trim()} <b>{night}</b> {after.trim()}</p>;
}

/** The way so far: the shared bar, with the day of each stop on the desk. */
function Journey({ plan, lang, composition }: { plan: ActivePlan; lang: "en" | "he"; composition: Composition }) {
  const c = plansCopy(lang);
  const desk = composition === "desk";
  const subs = [
    fmtDayV10(plan.doc.createdAt || plan.doc.approvedAt, lang),
    c.threeSteps,
    c.approvedShort,
    c.tonightLower,
    c.from(fmtDayV10(planReflectFrom(plan.doc), lang)),
  ];
  return <JourneyBar current={plan.review ? 4 : 3} lang={lang} long={desk} subs={desk ? subs : undefined} />;
}

/** The nights since approval, as tokens: confirmed (solid), tonight (ringed), no answer (dashed). */
function NightsStrip({ plan, lang, now }: { plan: ActivePlan; lang: "en" | "he"; now: Date }) {
  const c = plansCopy(lang);
  const today = dayKey(now);
  const start = dayKey(new Date(plan.doc.approvedAt));
  const span = Math.min(14, Math.max(1, daysBetween(start, today) + 1));
  const nights = new Set(plan.doc.nights ?? []);
  const days = Array.from({ length: span }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (span - 1 - i), 12);
    return dayKey(d);
  });
  const label = days
    .map((k) => {
      const d = dayDate(k);
      const name = fmt(lang, d, { weekday: "short", day: "numeric" });
      return `${name} ${nights.has(k) ? planString("today.night.yes", lang) : k === today ? c.tonightMark : c.noAnswer}`;
    })
    .join(", ");
  return (
    <div className="cp-nights" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }} role="img" aria-label={c.nightsLabel(label)}>
      {days.map((k) => {
        const d = dayDate(k);
        const yes = nights.has(k);
        const isToday = k === today;
        return (
          <span key={k} className={isToday ? "t" : yes ? "y" : "u"}>
            {fmt(lang, d, { weekday: "short" })}
            <b>{d.getDate()}</b>
            <i className={`tok plan md${yes ? "" : isToday ? " here" : " none"}`} aria-hidden="true" />
          </span>
        );
      })}
    </div>
  );
}

export function ChallengeScreen(p: ChallengeScreenProps) {
  const { lang, composition, childName } = p;
  const c = plansCopy(lang);
  const s = (key: Parameters<typeof planString>[0], vars?: Record<string, string | number>) => planString(key, lang, vars);
  const desk = composition === "desk";
  const running = useMemo(() => activePlans(p.planRows, p.now), [p.planRows, p.now]);
  const plan = (p.focus ? running.find((r) => r.def.id === p.focus) : running[0]) ?? null;
  const runningIds = new Set(running.map((r) => r.def.id));
  // N-Challenge-D: the running plan keeps its place in the list (marked "Running · open it above").
  const listed = [...p.composable, ...running.map((r) => r.def).filter((d) => !p.composable.some((x) => x.id === d.id))];
  const [notTonight, setNotTonight] = useState(false);
  const [journaled, setJournaled] = useState(false);
  const [nightWrite, setNightWrite] = useState<NightWrite | null>(null);
  const nightSeq = useRef(0);

  const book = plan ? planBookFromDoc(plan.doc) : null;
  const title = plan ? plan.def.title[lang] : "";
  const recorded = plan ? nightRecorded(plan.doc, p.now) : false;
  const parentStep = plan ? tonightStepForParent(plan.doc, lang) : null;
  const childRaw = plan ? tonightStepForChild(plan.doc, lang, p.gender) : null;
  // The book's sentence opens the box, so it starts with a capital (the board's "Every morning, …").
  const childLine = childRaw ? childRaw.charAt(0).toLocaleUpperCase(lang) + childRaw.slice(1) : null;
  const total = plan?.doc.durationDays ?? 0;
  const night = plan ? Math.min(plan.day, total) : 0;

  const openBook = plan && (
    <button type="button" className={plan.review || p.writeNight ? "btn ghost" : "btn primary"} data-plan-open="" onClick={() => p.onOpenBook(plan)}>
      <Icon name="menu_book" size={20} />
      {s("card.open")}
    </button>
  );
  const actions = plan && (
    <div className="cp-act">
      {plan.review && <button type="button" className="btn primary" data-plan-keep="" onClick={() => p.onKeep(plan)}>{s("review.keep")}</button>}
      {openBook}
      <span className="cp-more">
        <button type="button" className="btn text sm" data-plan-print="" onClick={() => p.onPrint(plan)}>{s("section.print")}</button>
        <button type="button" className="btn text sm" data-plan-change="" onClick={() => p.onChange(plan)}>{s("review.change")}</button>
        <button type="button" className="btn text sm" data-plan-close="" onClick={() => p.onClose(plan)}>{s("review.close")}</button>
      </span>
    </div>
  );

  const nightQuestion = plan && (
    <div className="stack ds-col" style={{ gap: 10 }} data-plan-night="">
      {/* The navy block above already asks it when the night can be written there. */}
      {!recorded && !notTonight && !(p.writeNight && !plan.review) && (
        <>
          <b>{s("today.night.q")}</b>
          <div className="cp-yn" role="group" aria-label={s("today.night.q")}>
            <button type="button" data-plan-night-yes="" onClick={() => p.onNight(plan)}>{s("today.night.yes")}</button>
            <button type="button" data-plan-night-no="" onClick={() => setNotTonight(true)}>{s("today.night.no")}</button>
          </div>
          <span className="small">{c.oneTap}</span>
        </>
      )}
      {recorded && (
        <div className="line" style={{ gap: 8, flexWrap: "wrap" }} data-plan-night-done="">
          <p role="status" style={{ fontSize: "var(--fs-sm)", color: "var(--ink)" }}>{s("today.night.done")}</p>
          <button type="button" className="btn text sm" data-plan-night-undo="" onClick={() => p.onUndoNight(plan)}>{s("today.night.undo")}</button>
          {journaled ? (
            <p role="status" className="small">{s("today.night.journaled")}</p>
          ) : (
            <button type="button" className="btn ghost sm" style={{ background: "var(--card)" }} data-plan-night-journal="" onClick={() => { setJournaled(true); p.onJournal(plan); }}>
              <Icon name="edit_note" size={15} />
              {s("today.night.journal")}
            </button>
          )}
        </div>
      )}
      {!recorded && notTonight && <p role="status" className="small">{s("today.night.no")}</p>}
    </div>
  );

  const stage = plan && (
    <section className={`pb is-challenge${desk ? "" : " m"}`} data-plan-running={plan.def.id}>
      <ChallengeBook pattern={plan.def.id} title={title} nameLine={plan.def.coverNameLine[lang].replace("{name}", childName)} size="lg" label={c.book(title)} />
      <div className="pb-page">
        <div className="pb-words">
          {/* CP-5: at Reflect the line names the day the nights ended and the plan. */}
          <p className="pb-at">{plan.review ? `${fmtDayV10(planReflectFrom(plan.doc), lang, p.now)} · ${title}` : c.challengePlan}</p>
          <h1 className="hero" dir="auto">{plan.review ? s("review.title") : title}</h1>
          {plan.review
            ? <p data-plan-review="" className="pl-lede">{s("review.body", { count: nightsCount(plan.doc) })}</p>
            : <NightFig lang={lang} night={night} total={total} />}
          {!plan.review && desk && <p className="pl-lede" dir="auto">{c.stageLede(childName, plan.doc.durationDays)}</p>}
        </div>
        {actions}
      </div>
      <Journey plan={plan} lang={lang} composition={composition} />
    </section>
  );

  /* The quiet column: what the child hears tonight, and tonight's bookkeeping. */
  const todayCards = plan && (
    <>
      <p className="small">{s(`time.${plan.doc.time}` as Parameters<typeof planString>[0])} · {c.approvedByYou}</p>
      {parentStep && <b className="cp-sh" data-plan-today-step="">{stepName(plan.def.id, plan.doc.stepMenuIds?.[0], lang) ?? c.youDo}</b>}
      {childLine && <div className="cp-kid" dir="auto"><small>{c.inTheBook(childName)}</small>{childLine}</div>}
      <p className="small" dir="auto"><b>{c.tonightAt}</b> {c.tonightRead(childName)}</p>
      {nightQuestion}
    </>
  );

  /* "Step 1 · Every morning": the step and its time of day (the boards' step names are not in the data). */
  const stepTime = (i: number) => {
    const t = book?.steps[i]?.time;
    return t ? s(`time.${t}` as Parameters<typeof planString>[0]) : "";
  };
  /* "Step 1 · Our goodbye · Every morning": the step, its name and its time of day. */
  const stepLabel = (i: number) => (plan ? stepName(plan.def.id, book?.steps[i]?.menuId, lang) : null);
  const stepHead = (i: number) => [c.stepN(i + 1), stepLabel(i), stepTime(i)].filter(Boolean).join(" · ");
  const kidText = (i: number) => {
    const line = book?.steps[i]?.text;
    if (!line) return "";
    const t = lang === "he" ? line.he[p.gender] : line.en;
    return t.charAt(0).toLocaleUpperCase(lang) + t.slice(1);
  };
  /* One row per step: the step, what you do, what {name} hears. */
  const steps = plan && book && (
    <div className="pl-card">
      <ol className="cp-steps" data-plan-steps="">
        {book.parent.planSteps.map((line, i) => (
          <li key={i} className="cp-st" data-plan-step-card={i + 1}>
            <span className="cp-n" aria-hidden="true">{i + 1}</span>
            <div className="cp-pl" dir="auto">
              <b className="cp-sh">{stepHead(i)}</b>
              <p>{line[lang]}</p>
              {kidText(i) && <div className="cp-kid" dir="auto"><small>{c.inTheBook(childName)}</small>{kidText(i)}</div>}
            </div>
          </li>
        ))}
      </ol>
      {book.box && book.box.length > 0 && (
        <p className="cp-box" dir="auto"><b>{c.theBox}</b> {c.boxLede(childName)} {book.box.map((b, i) => (i > 0 && lang === "en" ? b.label[lang].charAt(0).toLowerCase() + b.label[lang].slice(1) : b.label[lang])).join(", ")}.</p>
      )}
    </div>
  );

  /* V15 CC-04: today first, above the plan's full page (steps, nights, the list). */
  const runWrite = (kind: NightWriteKind) => {
    if (!plan || !p.writeNight) return;
    const target = plan;
    void trackNightWrite({ id: ++nightSeq.current, planId: target.doc.id, day: dayKey(p.now), kind }, () => p.writeNight!(target, kind), setNightWrite);
  };
  const runNow = plan && !plan.review && (
    <ChallengeRunNow plan={plan} now={p.now} lang={lang} write={nightWrite}
      onRecord={p.writeNight ? () => runWrite("record") : undefined}
      onUndo={p.writeNight ? () => runWrite("undo") : undefined} />
  );

  const nightsBody = plan && (
    <>
      <p className="pb-count"><b>{nightsCount(plan.doc)}</b> <span>{c.nightsUnit}</span></p>
      <NightsStrip plan={plan} lang={lang} now={p.now} />
      <TokenLegend
        items={[
          { token: <i className="tok plan sm" aria-hidden="true" />, label: s("today.night.yes") },
          { token: <i className="tok plan none sm" aria-hidden="true" />, label: c.noAnswerLegend },
        ]}
      />
    </>
  );
  const sources = plan && (
    <details className="pl-fold" data-plan-from="">
      <summary><span id="cp-sources">{c.whereFrom}</span><Icon name="expand_more" size={24} className="pl-chev" /></summary>
      <ul className="cp-src" aria-label={c.sourcesLabel} data-plan-sources="">
        {plan.def.sources.map((src) => (
          <li key={src.id} dir="auto">
            {src.url ? <a href={src.url} target="_blank" rel="noopener noreferrer">{src.label[lang]}</a> : src.label[lang]}
          </li>
        ))}
      </ul>
    </details>
  );

  const card = (d: PatternDef) => {
    const r = running.find((x) => x.def.id === d.id);
    const bookTitle = d.title[lang];
    // N-Challenge-D/M: the card is titled with the plan's parent-facing name; the book keeps its title.
    const name = planName(d.id, lang) ?? bookTitle;
    const onClick = () => (r ? p.onFocus(d.id) : p.onStart(d));
    const here = !!r && plan?.def.id === d.id;
    return (
      <li key={d.id}>
        <button type="button" className={`cp-cat${r ? " run" : ""}`} onClick={onClick} data-plan-door={d.id} aria-current={here ? "true" : undefined}>
          <ChallengeBook pattern={d.id} title={bookTitle} label={c.book(bookTitle)} />
          <span className="cp-catw">
            <b className="ds-plans-cat" dir="auto" data-plan-door-title="">{name}</b>
            {desk && <span dir="auto">{d.parentWords[lang]}</span>}
            {/* The cover carries the book's title as a picture; here it is in words. */}
            <span dir="auto" data-plan-door-book="" className="sr-only">{c.theBook(bookTitle)}</span>
            {r ? <span className="run">{here ? c.runningAbove : c.runningNight(Math.min(r.day, r.doc.durationDays), r.doc.durationDays)}</span>
              : <span data-plan-door-age="">{s("chooser.age", { age: d.ageText })}</span>}
          </span>
        </button>
      </li>
    );
  };

  const all = listed.length > 0 && (
    <section className="pl-sec" id="cp-all" data-module="plans-challenge-all">
      {/* With no plan running there is no stage: the wall's title is the screen's one h1. */}
      {plan && <RouteHead title={s("section.hard")} />}
      <p className="pl-lede">{!plan && <>{c.noRunning} </>}{c.allSub(listed.length, childName)}</p>
      <ul className="cp-shelf" data-plans-chooser="">{listed.map(card)}</ul>
    </section>
  );

  return (
    <>
      <PlaceScene scene="together" size="strip" className="tg-strip">
        {plan ? <div className="display-title">{c.childPlan(childName)}</div> : <h1 className="display-title">{s("section.hard")}</h1>}
      </PlaceScene>
      <div className="pl">
        {plan && (
          <div className="pl-cols">
            <div className="pl-main">
              <section className="pl-sec" id="cp-stage" data-module="plans-challenge">
                {runNow}
                {stage}
              </section>
              {book && p.onCheckIn && (
                <PlanCoach key={JSON.stringify([plan.doc.id, plan.doc.approvedAt, lang, dayKey(p.now)])}
                  plan={plan} day={dayKey(p.now)} lang={lang} panel={book.parent} save={p.onCheckIn} gender={p.gender} help={p.onHelp}
                  edit={() => p.onChange(plan)} preview={() => p.onPrint(plan)} />
              )}
              {!desk && <section className="pl-sec pl-side" data-plan-today="">{todayCards}</section>}
              <section className="pl-sec" id="cp-steps" data-module="plans-challenge-page">
                <RouteHead title={c.theSteps} />
                {steps}
              </section>
              <section className="pl-sec" id="cp-nights">
                <RouteHead title={c.tried} />
                {nightsBody}
              </section>
              {sources}
            </div>
            {desk && (
              <aside className="pl-side" id="cp-today" aria-labelledby="cp-today-title" data-plan-today="">
                <RouteHead id="cp-today-title" title={c.today} />
                {todayCards}
              </aside>
            )}
          </div>
        )}
        {all}
      </div>
    </>
  );
}
