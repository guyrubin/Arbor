import React, { useMemo, useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { useChildCollection } from "../../hooks/useChildCollection";
import { useFamilyAdults, useFamilyPlanDates } from "../../hooks/useFamilyPlan";
import { useComposition } from "../../design/useComposition";
import { domainName, type DomainId } from "../../lib/domains/registry";
import { lanes } from "../../lib/familyPlan/week";
import { familyPlanCopy } from "../familyPlan/familyPlanCopy";
import { adultInitial, adultLabel } from "../familyPlan/format";
import { localized } from "../../lib/routines";
import { routineIdOfPlan, routineTemplatesForAge } from "../../lib/routineTemplates";
import { ageMonthsFromProfile } from "../../lib/childAge";
import { routeHash } from "../../lib/routes";
import { ROUTINES } from "../../lib/routines";
import { programPageModel } from "../../lib/programPage";
import { validEnrolments, type ProgramEnrolment } from "../../lib/programs/enrolment";
import { requestKidsStudio } from "../../lib/kidsStudioBus";
import { lastKidsStudioMinutes } from "../../lib/kidsStudioMinutes";
import { trackKidsStudioOpen } from "../../lib/kpiEvents";
import { scrollToSection } from "../../design/primitives";
import RoutineRunBoard from "../plans/RoutineRunBoard";
import { Modal } from "../ui/Modal";
import { Sheet, useCompactSurface } from "../ui/Sheet";
import Icon from "../ui/Icon";
import type { ActionPlan, HeroJourneyRun } from "../../types";
import { routineDayKey } from "../../lib/routineTemplates";
import { useObservations } from "../../hooks/useObservations";
import { KID_ORIGINS } from "../../lib/weekGlance";
import type { LookBackRow } from "../companion/hour/lookBackModel";
import { TOGETHER_FRAME_COPY, type TogetherFrameCopy } from "./togetherFrameCopy";
import { isolate } from "../../lib/i18n";
import { practiceDayKeys, routineOwner, storyReadToday, tonightRoutines, weekStrip, type TogetherTab } from "./togetherFrameModel";
import { cardForms } from "./togetherArt";
import type { ParentArt } from "../../lib/parentArt";
import PlaceScene from "../scene/PlaceScene";
import "./togetherFrame.css";

/* ════════════════════════════════════════════════════════════════════════════
   The Together frame, the whole of every Together page (Routines · Play ·
   Stories · Programs). Painted home, 28 Dec 2026.

   1. The place scene with the page's h1 on the open wall.
   2. On the sheet the LEAD: one thing to do together now, its title large, one
      sentence, and the page's one filled button (Play's is the round tomato
      play button). The desk gives its painting half the card, edge to edge.
   3. The others as divided rows with a painted thumbnail (Stories: a shelf of
      covers), then the way into the rest of the tab.
   4. Tonight, on navy: the evening in order and one quiet way in.
   5. One quiet column (folded on the phone): the last seven days, who runs
      what, and the Kids Studio hand-over (the second door to the sheet).
   Nothing here is a verdict about the child: every number is an adult's tap.
   ════════════════════════════════════════════════════════════════════════════ */

export interface TogetherCard {
  key: string;
  areas: readonly DomainId[];
  meta: string;
  title: string;
  desc?: string;
  /** A real cover (a story's own picture); it wins over the form. */
  art?: string;
  /** Story-specific crop and paper cut-out for a child-free landscape. */
  storyScene?: { position: string; prop: React.ReactNode };
  /** The card's own Living Form; without it the frame draws the form of its first area. */
  form?: ParentArt;
  /** What the family did, in words with numerals ("Ticked on 5 days this week"). */
  count: string;
  /** False when `count` only says that nothing happened yet: Play and Stories leave that line out. */
  counted?: boolean;
  /** A row's own short second line ("Not started"); without it a row says its count, else its areas. */
  note?: string;
  /** Optional steps drawn as chips (ticked today or not). */
  steps?: { label: string; done: boolean }[];
  /** TOGETHER-04: the steps tick on the card (aria-pressed chips, a 5px bar, the step line).
   *  Without it the chips are read-only. `open` is the secondary way into the run sheet. */
  tick?: { onTick: (index: number) => void; line: string; bar: string; failed?: string | null; open?: { label: string; onClick: () => void } };
  /** Optional stepping stones: `at` of `total` (weeks, nights). */
  stones?: { total: number; at: number; label: string };
  /** `icon`: on the lead the action is the round tomato button with this icon; `label` stays its name. */
  action: { label: string; icon?: string; onClick: () => void; done?: boolean; testId?: string; disabled?: boolean; moveProps?: Record<string, string> };
}

const ROUTINE_BY_ID = new Map(ROUTINES.map((r) => [r.id, r]));

export function routinePlanTitle(plan: ActionPlan, lang: "en" | "he"): string {
  const id = routineIdOfPlan(plan);
  const routine = id ? ROUTINE_BY_ID.get(id) : undefined;
  return routine ? localized(routine.title, lang) : plan.title;
}

/** Opens a routine plan's run board (the one place its steps tick) over the page. */
export function useRoutineBoard(lang: "en" | "he") {
  const [planId, setPlanId] = useState<string | null>(null);
  const { actionPlans = [], childProfile } = useArbor();
  const plan = actionPlans.find((p) => p.id === planId) ?? null;
  const compact = useCompactSurface();
  const Surface = compact ? Sheet : Modal;
  const node = plan ? (
    <Surface open onClose={() => setPlanId(null)} title={routinePlanTitle(plan, lang)}>
      <div className="companion-preview together-routine-sheet" data-testid="together-frame-routine-sheet" dir={lang === "he" ? "rtl" : "ltr"}>
        <RoutineRunBoard plan={plan} />
      </div>
    </Surface>
  ) : null;
  // V15 lane B2: a ready-made routine has ONE object, its sheet at #/practice?routine=<id>
  // (the catalog opens it from the address, same id, selection and return). Only a
  // routine with no template (made from an answer, or not offered at this age) runs here.
  const open = (id: string) => {
    const target = actionPlans.find((p) => p.id === id);
    const rid = target ? routineIdOfPlan(target) : null;
    const offered = rid !== null && routineTemplatesForAge(ageMonthsFromProfile(childProfile)).some((r) => r.id === rid);
    if (offered) {
      try { window.location.replace(`#${routeHash("practice", { routine: rid })}`); return; } catch { /* no address: the sheet below */ }
    }
    setPlanId(id);
  };
  return { open, node };
}

export default function TogetherFrame({ tab, cards, aiAction, lede, more, children }: {
  tab: TogetherTab; cards: TogetherCard[]; aiAction?: () => void;
  /** Overrides the tab's lede (Routines before any routine is started: the cards are ready-made). */
  lede?: string;
  /** TOGETHER-01: the one link after the lede into the tab's sheet (the rest of the tab lives there). */
  more?: { label: string; onClick: () => void; testId?: string };
  /** The rest of this tab on the page itself (Routines' catalog), right under the cards. */
  children?: React.ReactNode;
}) {
  const { childProfile, actionPlans = [], playLogs = [], actionLoop, setActiveTab, seedCoach } = useArbor();
  const { t, uiLang } = useLanguage();
  const lang: "en" | "he" = uiLang === "he" ? "he" : "en";
  const c = TOGETHER_FRAME_COPY[lang];
  const composition = useComposition();
  const phone = composition === "phone";
  const name = (childProfile.name || "").split(" ")[0];
  const [now] = useState(() => new Date());
  const board = useRoutineBoard(lang);

  const runs = useChildCollection<HeroJourneyRun>(childProfile.id, "heroRuns").items;
  const programRows = useChildCollection<ProgramEnrolment>(childProfile.id, "programs").items;
  const programs = useMemo(() => {
    const ids = [...new Set(validEnrolments(programRows).filter((e) => e.status === "active").map((e) => e.programId))];
    return ids
      .map((id) => programPageModel(programRows.filter((r) => (r as Partial<ProgramEnrolment>)?.programId === id), { childId: childProfile.id, actionLoops: actionLoop }, now, lang, childProfile.gender ?? null))
      .filter((m): m is NonNullable<typeof m> => !!m);
  }, [programRows, childProfile.id, actionLoop, now, lang, childProfile.gender]);

  const practiceDays = useMemo(() => practiceDayKeys(actionLoop ?? [], childProfile.id), [actionLoop, childProfile.id]);
  const title = (plan: ActionPlan) => routinePlanTitle(plan, lang);
  const routines = tonightRoutines(actionPlans, now, title);
  const storyDone = storyReadToday(runs, now);
  const steady = programs.find((m) => m.programId === "steady-nights");
  // TOGETHER-11: who runs a routine tonight, from the family assistant's dates (no one set: not said).
  const planDates = useFamilyPlanDates(childProfile.id);
  const family = useFamilyAdults(childProfile.id);
  const ownerOf = (routineTitle: string): string | null => {
    const holder = routineOwner(routineTitle, planDates.dates, routineDayKey(now));
    return holder ? adultLabel(holder, family.me.uid, familyPlanCopy[lang]) : null;
  };

  // Tonight, in order: the evening routines, the story at bedtime, then a program's evening step.
  type Item = { key: string; icon: string; title: string; sub: string; done: boolean; go: () => void; time: string | null; steps?: number; };
  const items: Item[] = [
    ...routines.map((r) => ({
      key: r.plan.id, icon: r.slot === "night" ? "bedtime" : "wb_sunny", title: r.title,
      sub: [r.time ?? (r.slot === "night" ? c.bedtime : c.evening), c.stepsLine(r.ticked, r.steps)].join(" · "),
      done: r.steps > 0 && r.ticked >= r.steps, go: () => board.open(r.plan.id), time: r.time, steps: r.steps,
    })),
    { key: "story", icon: "auto_stories", title: c.storyItemFor(name), sub: lastStoryTitle(runs) ?? t("elev.stories.tonight.h1"), done: storyDone, go: () => setActiveTab("stories"), time: null },
    ...(steady ? [{ key: "program", icon: "edit_note", title: c.programItem(steady.name), sub: steady.skill.split(":")[0], done: false, go: () => openProgram(setActiveTab), time: null }] : []),
  ];
  const next = items.find((i) => !i.done) ?? null;
  const hasRoutine = routines.length > 0;
  const primary = !hasRoutine
    ? { label: c.chooseBedtime, sub: c.tonightEmptySub, go: () => { setActiveTab("practice"); window.setTimeout(() => { openCatalogOf("band-evening"); scrollToSection("band-evening"); }, 60); } }
    : next
      ? { label: next.key === "story" ? c.open(next.title) : c.start(next.title), sub: c.startSub(next.time, next.steps ?? 0, next.key !== "story" && next.key !== "program" ? ownerOf(next.title) : null) || next.sub, go: next.go }
      : { label: c.allDoneTonight, sub: c.allDoneTonightSub, go: () => setActiveTab("weekly") };

  const tonight = (
    <section className="tgf-tonight on-night" aria-labelledby="tgf-tonight-h" data-testid="together-tonight">
      <h2 id="tgf-tonight-h" className="tgf-h">{c.tonight}</h2>
      <ol className="tgf-line" aria-label={c.tonightLabel}>
        {items.map((it) => (
          <li key={it.key} className={`tgf-seg${it.done ? " done" : ""}`} data-tonight={it.key}>
            <span className="ic" aria-hidden="true"><Icon name={it.done ? "check" : it.icon} size={22} /></span>
            <span className="tx"><b dir="auto">{it.title}</b><span dir="auto">{it.sub}</span></span>
          </li>
        ))}
      </ol>
      <button type="button" className="tgf-tonight-go" data-testid="together-tonight-go" onClick={primary.go}>
        <span className="tx"><b>{primary.label}</b><span>{primary.sub}</span></span>
        <Icon name="chevron_right" size={22} className="rtl:-scale-x-100" />
      </button>
    </section>
  );

  const tabName = { routines: c.routinesT, play: c.playT, stories: c.storiesT, programs: c.programsT }[tab];
  const ledeText = lede ?? (tab === "routines" ? c.lede.routines : c.lede[tab](name));
  // TOGETHER-06: on Routines the banner reports the last Sunday look-back (in the last eight days) when there is one.
  // The literal name keeps the CHILD_SUBCOLLECTIONS sink scan exact (LOOK_BACK_COLLECTION).
  const lookBacks = useChildCollection<LookBackRow>(childProfile.id, "lookBacks").items;
  const lookBack = tab === "routines" ? recentLookBack(lookBacks, now) : null;
  const ai = lookBack
    ? { t: c.aiLookBack.t, d: c.aiLookBack.d(lookBack.subject, lookBack.feel), b: c.aiLookBack.b, prompt: c.aiLookBack.prompt(lookBack.subject, lookBack.feel) }
    : withName(c.ai[tab], name || (lang === "he" ? "הילד" : "your child"));
  const dir = lang === "he" ? "rtl" : "ltr";
  const forms = cardForms(cards);
  const [lead, ...rest] = cards;
  const view = (card: TogetherCard, i: number) => <CardView key={card.key} card={card} form={phone && tab === "play" && i === 0 ? undefined : forms[i]} lead={i === 0} cover={tab === "stories"} t={t} areas={c.areas} dir={dir} />;
  const cardsNode = (
    <div className="tgf-main">
      {!lead ? (
        <p className="tgf-empty" data-testid="together-cards-empty">{c.emptyCards[tab]}</p>
      ) : (
        <ul className="tgf-cards" aria-label={c.cardsLabel(tabName)} data-testid="together-cards" data-shelf={tab === "stories" ? "covers" : "rows"}>
          {view(lead, 0)}
          {rest.map((card, i) => view(card, i + 1))}
        </ul>
      )}
      {more && <button type="button" className="tgf-more" data-testid={more.testId ?? "together-more"} aria-haspopup="dialog" onClick={more.onClick}><span>{more.label}</span><Icon name="chevron_right" size={22} className="rtl:-scale-x-100" /></button>}
      {/* What this view is, on the phone (the desk reads it on the scene); Routines' own line points at the catalog below it. */}
      {phone && <p className="tgf-lede" dir={dir}>{ledeText}</p>}
      {children && <div className="tgf-more-of">{children}</div>}
      {tonight}
      {/* TOGETHER-06/07: the words are the interface's (dir from the UI language); one quiet way in, no box. */}
      <div className="tgf-ai" data-testid="together-ai" data-lookback={lookBack ? lookBack.feel : undefined}>
        <span className="tx" dir={dir}><b>{ai.t}</b> {ai.d}</span>
        <button type="button" className="tgf-ai-go" onClick={lookBack ? () => seedCoach?.({ prompt: ai.prompt, source: `together-${tab}` }) : aiAction ?? (() => seedCoach?.({ prompt: ai.prompt, source: `together-${tab}` }))}>{ai.b}</button>
      </div>
    </div>
  );

  const weekAndWho = (
    <>
      <WeekPanel c={c} lang={lang} name={name} now={now} plans={actionPlans} runs={runs} playLogs={playLogs} programs={programs.map((m) => ({ key: m.programId, label: m.name, days: practiceDays }))} title={title} />
      <WhoPanel c={c} lang={lang} plan={planDates} family={family} onOpen={() => setActiveTab("family-plan")} />
    </>
  );
  const fold = (testId: string, label: string, body: React.ReactNode) => (
    <details className="tgf-fold" data-testid={testId}>
      <summary><b>{label}</b><Icon name="expand_more" size={22} className="tgf-fold-chev" /></summary>
      {body}
    </details>
  );
  const rail = (
    <div role="complementary" className="tgf-rail" aria-label={c.tabs}>
      {phone ? fold("together-fold", c.week, weekAndWho) : weekAndWho}
      {fold("together-kids-fold", c.kidsTitle(name), <KidsPanel c={c} />)}
    </div>
  );

  return (
    <section className={`tgf${phone ? " m" : ""}`} data-module="together-tonight" data-testid="together-frame" data-tab={tab} dir={lang === "he" ? "rtl" : "ltr"}>
      <PlaceScene scene="together" className="tgf-scene">
        <h1 className="display-title">{c.dispLead} <i>{c.dispTail[tab]}</i></h1>
        {!phone && <p className="tgf-lede" dir={dir}>{ledeText}</p>}
      </PlaceScene>
      <div className="tgf-body">
        {cardsNode}
        {rail}
      </div>
      {board.node}
    </section>
  );
}

/** DS-Words: the child by name, never "your child" (the banner's {name} slot). */
function withName<T extends { t: string; d: string }>(ai: T, name: string): T {
  return { ...ai, t: ai.t.split("{name}").join(isolate(name)), d: ai.d.split("{name}").join(isolate(name)) };
}

/** The ready-made catalog sits behind a disclosure on Routines; open it before scrolling into it. */
function openCatalogOf(sectionId: string) {
  const details = document.getElementById(sectionId)?.closest("details");
  if (details && !details.open) details.open = true;
}

function openProgram(setActiveTab: (tab: never) => void) {
  setActiveTab("development" as never);
  window.location.hash = "#/development?view=program";
}

/** The latest look-back answer kept in the last eight days (the Sunday just gone), or null. */
export function recentLookBack(rows: readonly LookBackRow[], now: Date): LookBackRow | null {
  const since = now.getTime() - 8 * 86_400_000;
  let best: LookBackRow | null = null;
  for (const r of rows) {
    const at = Date.parse(r?.at ?? "");
    if (!Number.isFinite(at) || at < since || at > now.getTime() + 60_000) continue;
    if (r.feel !== "easier" && r.feel !== "same" && r.feel !== "harder") continue;
    if (typeof r.subject !== "string" || !r.subject.trim()) continue;
    if (!best || r.at > best.at) best = r;
  }
  return best;
}

function lastStoryTitle(runs: readonly HeroJourneyRun[]): string | null {
  let best: HeroJourneyRun | null = null;
  for (const r of runs) if (!best || (r.startedAt ?? "") > (best.startedAt ?? "")) best = r;
  return best?.title || null;
}

/** A picture that fills its frame at any size: both files by width, so a large frame takes the large one. */
function Art({ form, sizes, lazy }: { form: ParentArt; sizes: string; lazy: boolean }) {
  const [small, large] = form.srcSet.split(",").map((part) => part.trim().split(" ")[0]);
  return <img src={form.src} srcSet={`${small} 480w, ${large} 960w`} sizes={sizes} width={form.width} height={form.height} alt="" loading={lazy ? "lazy" : undefined} decoding="async" />;
}

/** One card: the lead (one thing now), a divided row, or on Stories a cover on the shelf. */
export function CardView({ card, form, lead = false, cover = false, t, areas, dir }: { card: TogetherCard; form?: ParentArt; lead?: boolean; cover?: boolean; t: (k: string) => string; areas: TogetherFrameCopy["areas"]; dir: "rtl" | "ltr" }) {
  const steps = card.steps ?? [];
  const { action, tick } = card;
  const areaWords = card.areas.map((a) => <span key={a} title={domainName(a, t)}>{areas[a]}</span>);
  const counted = card.counted !== false;
  const art = card.art
    ? <span className="tgf-card-art"><img src={card.art} alt="" loading={lead ? "eager" : "lazy"} decoding="async" style={card.storyScene ? { objectPosition: card.storyScene.position } : undefined} />{card.storyScene?.prop}</span>
    : form && <span className={cover ? "tgf-card-art is-form is-cover" : "tgf-card-art is-form"} data-art aria-hidden="true">
      <Art form={form} sizes={lead ? "(min-width: 768px) 560px, 50vw" : cover ? "240px" : "96px"} lazy={!lead} />
      {cover && <b dir="auto">{card.title}</b>}
    </span>;
  const stepList = steps.length > 0 && (tick ? (
    <div className="tgf-run" data-testid="together-card-steps">
      <ol className="tgf-steps">
        {steps.map((s, i) => (
          <li key={i}>
            <button type="button" className={s.done ? "on" : undefined} aria-pressed={s.done} data-testid="together-card-step" onClick={() => tick.onTick(i)}>
              <b aria-hidden="true">{s.done ? "✓" : i + 1}</b><span dir="auto">{s.label}</span>
            </button>
          </li>
        ))}
      </ol>
      <span className="tgf-stepline" dir={dir}>
        {tick.line}
        {tick.open && <>{" · "}<button type="button" className="tgf-inline" aria-haspopup="dialog" onClick={tick.open.onClick}>{tick.open.label}</button></>}
      </span>
      {tick.failed && <span className="tgf-stepline" role="alert">{tick.failed}</span>}
    </div>
  ) : lead && (
    <ol className="tgf-steps">
      {steps.map((s, i) => (
        <li key={i} className={s.done ? "on" : undefined}><b aria-hidden="true">{s.done ? "✓" : i + 1}</b><span dir="auto">{s.label}</span></li>
      ))}
    </ol>
  ));
  const stones = card.stones && (
    <span className="tgf-stones" role="img" aria-label={card.stones.label}>
      {Array.from({ length: card.stones.total }, (_, i) => <i key={i} className={i < card.stones!.at - 1 ? "d" : i === card.stones!.at - 1 ? "n" : undefined} />)}
    </span>
  );
  const round = lead && !!action.icon;
  const button = (
    <button type="button" className={`tgf-act${round ? " is-round" : ""}${action.done ? " done" : ""}`} data-testid={action.testId} {...action.moveProps} onClick={action.onClick} disabled={action.disabled}
      aria-label={lead ? (round ? action.label : undefined) : `${action.label}: ${card.title}`} title={round ? action.label : undefined}>
      {round ? <Icon name={action.done ? "check" : action.icon!} size={34} fill={1} /> : action.done && <Icon name="check" size={18} />}
      {!round && (lead || tick) ? action.label : null}
    </button>
  );
  const heading = <h2 className="tgf-card-title" dir="auto">{card.title}</h2>;

  if (lead) return (
    <li className={`tgf-card is-lead${round ? " has-round" : ""}${action.done ? " is-done" : ""}`} data-card={card.key}>
      {art}
      <div className="tgf-card-body">
        <div className="tgf-card-words">
          {heading}
          {card.desc && <p className="tgf-card-desc" dir="auto">{card.desc}</p>}
          <p className="tgf-meta" dir={dir}><b>{card.meta}</b>{areaWords}</p>
        </div>
        {round && button}
        {stepList}
        {stones}
        {counted && <span className="tgf-count" dir={dir}>{card.count}</span>}
        {!round && button}
      </div>
    </li>
  );

  const second = <span className="tgf-count" dir={dir}>{card.note ?? (counted ? card.count : card.areas.map((a) => areas[a]).join(" · "))}</span>;
  // A routine under way opens in place: its steps tick inside the row.
  if (tick) return (
    <li className={`tgf-card is-row has-tick${action.done ? " is-done" : ""}`} data-card={card.key}>
      <details>
        <summary>{art}<span className="tgf-card-words">{heading}{second}</span><span className="tgf-meta">{action.done && <Icon name="check" size={18} />}{card.meta}</span><Icon name="expand_more" size={22} className="tgf-fold-chev" /></summary>
        <div className="tgf-card-body">{stepList}{button}</div>
      </details>
    </li>
  );
  return (
    <li className={`tgf-card ${cover ? "is-book" : "is-row"}${action.done ? " is-done" : ""}`} data-card={card.key}>
      {art}
      <span className="tgf-card-words">{heading}{stones}{second}</span>
      {!cover && <span className="tgf-meta">{action.done && <Icon name="check" size={18} />}{card.meta}</span>}
      {button}
    </li>
  );
}

function WeekPanel({ c, lang, name, now, plans, runs, playLogs, programs, title }: {
  c: TogetherFrameCopy; lang: "en" | "he"; name: string; now: Date; plans: readonly ActionPlan[]; runs: readonly HeroJourneyRun[];
  playLogs: readonly { timestamp: string }[]; programs: { key: string; label: string; days: string[] }[]; title: (p: ActionPlan) => string;
}) {
  // TOGETHER-08: Kids Studio play counts as games played (the same observations Weekly counts as Kids Studio).
  const observations = useObservations();
  const kidPlays = useMemo(() => observations.filter((o) => KID_ORIGINS.has(o.origin)).map((o) => ({ at: o.at })), [observations]);
  const strip = weekStrip({ now, plans, routineTitle: title, runs, playLogs, kidPlays, programs, labels: { stories: c.storiesRow, play: c.playRow } });
  // Hebrew's short day is two words ("יום א׳") and breaks unevenly in a narrow column; its letter alone reads as the day.
  const wd = new Intl.DateTimeFormat(lang === "he" ? "he-IL" : "en-GB", { weekday: lang === "he" ? "narrow" : "short" });
  const dm = new Intl.DateTimeFormat(lang === "he" ? "he-IL" : "en-GB", { weekday: "short", day: "numeric" });
  const totals = strip.totals;
  return (
    <section className="tgf-side" aria-labelledby="tgf-week-h" data-testid="together-week">
      <h2 className="tgf-h" id="tgf-week-h">{c.week}</h2>
      {strip.rows.length === 0 ? (
        <p className="tgf-small">{c.weekEmpty}</p>
      ) : (
        <table className="tgf-grid">
          <thead>
            <tr><th scope="col"><span className="sr-only">{c.week}</span></th>{strip.days.map((d, i) => <th key={d.key} scope="col" className={i === 6 ? "today" : undefined}>{wd.format(d.date)}</th>)}</tr>
          </thead>
          <tbody>
            {strip.rows.slice(0, 6).map((r) => (
              <tr key={r.key} data-row={r.kind}>
                <th scope="row" dir="auto">{r.label}</th>
                {r.days.map((on, i) => (
                  <td key={i}>{on ? <i className={`dot ${r.kind}`} role="img" aria-label={c.dayDone(dm.format(strip.days[i].date), r.label)} /> : <i className={i === 6 ? "open" : "none"} aria-hidden="true" />}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {Object.values(totals).some((n) => n > 0) && (
        <dl className="tgf-totals">
          {(["routineSteps", "storiesRead", "gamesPlayed", "programDays"] as const).map((k) => (
            <div key={k}><dt>{c.totals[k]}</dt><dd>{totals[k]}</dd></div>
          ))}
        </dl>
      )}
      <p className="tgf-small">{c.weekNote(name)}</p>
    </section>
  );
}

function WhoPanel({ c, lang, plan, family, onOpen }: {
  c: TogetherFrameCopy; lang: "en" | "he"; plan: ReturnType<typeof useFamilyPlanDates>; family: ReturnType<typeof useFamilyAdults>; onOpen: () => void;
}) {
  const fc = familyPlanCopy[lang];
  const rows = lanes(plan.dates, family.adults).filter((l) => l.dates.length > 0);
  return (
    <section className="tgf-side" aria-labelledby="tgf-who-h" data-testid="together-who">
      <h2 className="tgf-h" id="tgf-who-h">{c.who}</h2>
      {rows.length === 0 ? (
        <p className="tgf-small">{c.whoEmpty}</p>
      ) : (
        <ul className="tgf-who">
          {rows.map((lane) => {
            const label = lane.adult ? adultLabel(lane.adult, family.me.uid, fc) : c.whoNobody;
            const titles = lane.dates.map((d) => d.item.title);
            return (
              <li key={lane.key} className={lane.adult ? undefined : "nobody"}>
                <span className="av" aria-hidden="true">{lane.adult ? adultInitial(label) : "?"}</span>
                <span className="tx" dir="auto"><b>{label}</b> · {titles.slice(0, 2).join(", ")}{titles.length > 2 ? ` ${c.whoMore(titles.length - 2)}` : ""}</span>
              </li>
            );
          })}
        </ul>
      )}
      {rows.length > 0 && <p className="tgf-small">{c.whoNote}</p>}
      <button type="button" className="tgf-link" onClick={onOpen}>{c.whoOpen}<Icon name="chevron_right" size={16} className="rtl:-scale-x-100" /></button>
    </section>
  );
}

/** The hand-over, under its own summary line ("Hand over to Dylan"). */
function KidsPanel({ c }: { c: TogetherFrameCopy }) {
  const open = () => { trackKidsStudioOpen("together"); requestKidsStudio({ source: "together" }); };
  return (
    <section className="tgf-side tgf-kids" aria-label={c.kids} data-testid="together-kids">
      <p className="tgf-small">{c.kidsBody}</p>
      <button type="button" className="tgf-kids-go" data-testid="together-kids-start" aria-haspopup="dialog" onClick={open}>{c.kidsStart(lastKidsStudioMinutes())}</button>
      <p className="tgf-small">{c.kidsNote}</p>
    </section>
  );
}
