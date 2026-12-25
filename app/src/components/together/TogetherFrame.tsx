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
import { studioWorldsForChild } from "../practice/studioWorlds";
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
import { placeTonight, practiceDayKeys, routineMinutes, routineOwner, storyReadToday, TOGETHER_TAB_ROUTE, TOGETHER_TABS, tonightRoutines, weekStrip, type TogetherTab } from "./togetherFrameModel";
import { cardForms, TAB_FORM } from "./togetherArt";
import type { ParentArt } from "../../lib/parentArt";
import { domainInk, domainSoft } from "../../lib/domains/visuals";
import PlaceScene from "../scene/PlaceScene";
import "./togetherFrame.css";

/* ════════════════════════════════════════════════════════════════════════════
   H19 (Arbor 2.0, AB-Together-D), recomposed 25 Dec as an invitation — the
   Together frame, the whole of every Together page (Routines · Play · Stories
   · Programs).

   1. The place scene with the page's h1, and over its lower edge the LEAD
      card: one thing to do together now, with its picture and the page's one
      filled button. The tab's other cards sit beside it as picture tiles:
      each names its areas, counts what the family did and offers one action.
   2. Tonight: the evening's routines, the bedtime story and a program's step,
      in order, with one quiet button (the first thing not done yet).
   3. The rail (on the phone the first two fold into one line): the last seven days (dots only on days something happened, four
      totals, "nothing here measures …"), who runs what from the family
      assistant, and the Kids Studio hand-over (the second door to the sheet).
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
  /** The card's own Living Form; without it the frame draws the form of its first area. */
  form?: ParentArt;
  /** What the family did, in words with numerals ("Ticked on 5 days this week"). */
  count: string;
  /** Optional steps drawn as chips (ticked today or not). */
  steps?: { label: string; done: boolean }[];
  /** TOGETHER-04: the steps tick on the card (aria-pressed chips, a 5px bar, the step line).
   *  Without it the chips are read-only. `open` is the secondary way into the run sheet. */
  tick?: { onTick: (index: number) => void; line: string; bar: string; failed?: string | null; open?: { label: string; onClick: () => void } };
  /** Optional stepping stones: `at` of `total` (weeks, nights). */
  stones?: { total: number; at: number; label: string };
  action: { label: string; onClick: () => void; done?: boolean; testId?: string; disabled?: boolean; moveProps?: Record<string, string> };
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
  /** The rest of this tab on the page itself (Routines' catalog), between the cards and the doors to the other views. */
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
  type Item = { key: string; icon: string; title: string; sub: string; done: boolean; go: () => void; time: string | null; steps?: number; tone: string; minutes: number };
  const items: Item[] = [
    ...routines.map((r) => ({
      key: r.plan.id, icon: r.slot === "night" ? "bedtime" : "wb_sunny", title: r.title,
      sub: [r.time ?? (r.slot === "night" ? c.bedtime : c.evening), c.stepsLine(r.ticked, r.steps)].join(" · "),
      done: r.steps > 0 && r.ticked >= r.steps, go: () => board.open(r.plan.id), time: r.time, steps: r.steps, tone: "plan", minutes: routineMinutes(r.steps),
    })),
    { key: "story", icon: "auto_stories", title: c.storyItemFor(name), sub: lastStoryTitle(runs) ?? t("elev.stories.tonight.h1"), done: storyDone, go: () => setActiveTab("stories"), time: null, tone: "moment", minutes: 18 },
    ...(steady ? [{ key: "program", icon: "edit_note", title: c.programItem(steady.name), sub: steady.skill.split(":")[0], done: false, go: () => openProgram(setActiveTab), time: null, tone: "date", minutes: 15 }] : []),
  ];
  // TOGETHER-02: each item sits on the evening by its minutes; the hour ticks run under the track.
  const track = placeTonight(items.map((i) => ({ time: i.time, minutes: i.minutes })));
  const next = items.find((i) => !i.done) ?? null;
  const hasRoutine = routines.length > 0;
  const primary = !hasRoutine
    ? { label: c.chooseBedtime, sub: c.tonightEmptySub, go: () => { setActiveTab("practice"); window.setTimeout(() => { openCatalogOf("band-evening"); scrollToSection("band-evening"); }, 60); } }
    : next
      ? { label: next.key === "story" ? c.open(next.title) : c.start(next.title), sub: c.startSub(next.time, next.steps ?? 0, next.key !== "story" && next.key !== "program" ? ownerOf(next.title) : null) || next.sub, go: next.go }
      : { label: c.allDoneTonight, sub: c.allDoneTonightSub, go: () => setActiveTab("weekly") };

  const tonight = (
    <section className="tgf-tonight" aria-labelledby="tgf-tonight-h" data-testid="together-tonight">
      <div className="tgf-tonight-main">
        <div className="tgf-tonight-head">
          <span className="tgf-eyebrow">{c.tonight}</span>
          <h2 id="tgf-tonight-h" className="tgf-tonight-title">{items.length > 0 ? c.tonightInOrder(items.length) : c.tonightEmpty}</h2>
        </div>
        <ol className={phone ? "tgf-line" : "tgf-line tgf-track"} aria-label={c.tonightLabel}>
          {items.map((it, i) => (
            <li key={it.key} className={`tgf-seg ${it.tone}${it.done ? " done" : ""}`} data-tonight={it.key}
              style={phone ? undefined : { insetInlineStart: `calc(${track.segs[i].left}% + 3px)`, inlineSize: `calc(${track.segs[i].width}% - 6px)` }}>
              <span className="ic" aria-hidden="true"><Icon name={it.done ? "check" : it.icon} size={17} /></span>
              <span className="tx"><b dir="auto">{it.title}</b><span dir="auto">{it.sub}</span></span>
            </li>
          ))}
        </ol>
        {!phone && track.ticks.length > 0 && (
          <div className="tgf-axis" aria-hidden="true" data-testid="together-tonight-axis">
            {track.ticks.map((tk) => <span key={tk.label} className={tk.last ? "last" : undefined} style={{ insetInlineStart: `${tk.at}%` }}>{tk.label}</span>)}
          </div>
        )}
      </div>
      <button type="button" className="tgf-tonight-go" data-testid="together-tonight-go" onClick={primary.go}>
        <b>{primary.label}</b>
        <span>{primary.sub}</span>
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
  const cardsNode = (
    <div className="tgf-main">
      {cards.length === 0 ? (
        <p className="tgf-empty" data-testid="together-cards-empty">{c.emptyCards[tab]}</p>
      ) : (
        <ul className="tgf-cards" aria-label={c.cardsLabel(tabName)} data-testid="together-cards">
          {cards.map((card, i) => <CardView key={card.key} card={card} form={forms[i]} lead={i === 0} t={t} areas={c.areas} dir={dir} />)}
        </ul>
      )}
      {/* What this view is, on the phone (the desk reads it on the scene), then the one link to the rest of it. */}
      {(phone || more) && <p className="tgf-lede tgf-after" dir={dir}>{phone && ledeText}{more && <>{" "}<button type="button" className="tgf-more" data-testid={more.testId ?? "together-more"} aria-haspopup="dialog" onClick={more.onClick}>{more.label}<Icon name="chevron_right" size={15} className="rtl:-scale-x-100" /></button></>}</p>}
      {tonight}
      {/* TOGETHER-06/07: the banner's words are the interface's (dir from the UI language); its one button is filled violet. */}
      <div className="tgf-ai" data-testid="together-ai" data-lookback={lookBack ? lookBack.feel : undefined}>
        <span className="ic" aria-hidden="true"><Icon name="auto_awesome" size={18} /></span>
        <span className="tx" dir={dir}><b>{ai.t}</b> {ai.d}</span>
        <button type="button" className="tgf-ai-go" onClick={lookBack ? () => seedCoach?.({ prompt: ai.prompt, source: `together-${tab}` }) : aiAction ?? (() => seedCoach?.({ prompt: ai.prompt, source: `together-${tab}` }))}>{ai.b}</button>
      </div>
    </div>
  );

  // The three other views of the place, as pictures: the way on once this one is read.
  const ways = (
    <nav className="tgf-ways" aria-labelledby="tgf-ways-h" data-testid="together-ways">
      <h2 className="tgf-eyebrow" id="tgf-ways-h">{c.ways}</h2>
      <ul>
        {TOGETHER_TABS.filter((other) => other !== tab).map((other) => (
          <li key={other}>
            <button type="button" className="tgf-way" data-way={other} onClick={() => setActiveTab(TOGETHER_TAB_ROUTE[other])}>
              <span className="tgf-way-art" data-art aria-hidden="true"><img src={TAB_FORM[other].src} srcSet={TAB_FORM[other].srcSet} width={TAB_FORM[other].width} height={TAB_FORM[other].height} alt="" loading="lazy" decoding="async" /></span>
              <b>{{ routines: c.routinesT, play: c.playT, stories: c.storiesT, programs: c.programsT }[other]}</b>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );

  const weekAndWho = (
    <>
      <WeekPanel c={c} lang={lang} name={name} now={now} plans={actionPlans} runs={runs} playLogs={playLogs} programs={programs.map((m) => ({ key: m.programId, label: m.name, days: practiceDays }))} title={title} />
      <WhoPanel c={c} lang={lang} plan={planDates} family={family} onOpen={() => setActiveTab("family-plan")} />
    </>
  );
  const rail = (
    <div role="complementary" className="tgf-rail" aria-label={c.tabs}>
      {phone ? (
        <details className="tgf-fold" data-testid="together-fold">
          <summary><span><b>{c.week}</b><span>{c.who}</span></span><Icon name="expand_more" size={20} className="tgf-fold-chev" /></summary>
          {weekAndWho}
        </details>
      ) : weekAndWho}
      {phone ? (
        <details className="tgf-fold" data-testid="together-kids-fold">
          <summary><span><b>{c.kidsTitle(name)}</b><span>{c.kids}</span></span><Icon name="expand_more" size={20} className="tgf-fold-chev" /></summary>
          <KidsPanel c={c} lang={lang} name={name} />
        </details>
      ) : <KidsPanel c={c} lang={lang} name={name} />}
    </div>
  );

  return (
    <section className={`tgf${phone ? " m" : ""}`} data-module="together-tonight" data-testid="together-frame" data-tab={tab} dir={lang === "he" ? "rtl" : "ltr"}>
      <PlaceScene scene="together" lap className="tgf-scene">
        {/* The shell's header already names the day on desk; the phone header names the place, so the day shows here only. */}
        {phone && <span className="eyebrow" data-testid="together-day">{new Intl.DateTimeFormat(lang === "he" ? "he-IL" : "en-GB", { weekday: "long", day: "numeric", month: "long" }).format(now)}</span>}
        <h1 className="display-title">{c.dispLead} <i>{c.dispTail[tab]}</i></h1>
        {!phone && <p className="tgf-lede" dir={dir}>{ledeText}</p>}
      </PlaceScene>
      <div className="tgf-body">
        {cardsNode}
        {rail}
      </div>
      {children && <div className="tgf-more-of">{children}</div>}
      {ways}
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

export function CardView({ card, form, lead = false, t, areas, dir }: { card: TogetherCard; form?: ParentArt; lead?: boolean; t: (k: string) => string; areas: TogetherFrameCopy["areas"]; dir: "rtl" | "ltr" }) {
  const steps = card.steps ?? [];
  const ticked = steps.filter((s) => s.done).length;
  return (
    <li className={`tgf-card ${lead ? "is-lead" : "is-tile"}${card.tick ? " has-tick" : ""}${card.action.done ? " is-done" : ""}`} data-card={card.key}>
      {card.art
        ? <img src={card.art} alt="" className="tgf-card-art" loading="lazy" decoding="async" />
        : form && <span className="tgf-card-art is-form" data-art aria-hidden="true" style={{ background: domainSoft(card.areas[0] ?? "family") }}>
          <img src={form.src} srcSet={form.srcSet} width={form.width} height={form.height} alt="" loading={lead ? undefined : "lazy"} decoding="async" />
        </span>}
      <div className="tgf-card-body">
      <div className="tgf-card-top">
        {card.areas.map((a) => <span key={a} className="tgf-area" style={{ background: domainSoft(a), color: domainInk(a) }} title={domainName(a, t)}>{areas[a]}</span>)}
        <span className="tgf-meta">{card.meta}</span>
      </div>
      <h3 className="tgf-card-title" dir="auto">{card.title}</h3>
      {card.desc && <p className="tgf-card-desc" dir="auto">{card.desc}</p>}
      {steps.length > 0 && card.tick ? (
        <div className="tgf-run" data-testid="together-card-steps">
          <span className="tgf-bar" role="img" aria-label={card.tick.bar}><i style={{ inlineSize: `${steps.length ? Math.round((ticked / steps.length) * 100) : 0}%` }} /></span>
          <ol className="tgf-steps">
            {steps.map((s, i) => (
              <li key={i}>
                <button type="button" className={s.done ? "on" : undefined} aria-pressed={s.done} data-testid="together-card-step" onClick={() => card.tick!.onTick(i)}>
                  <b aria-hidden="true">{s.done ? "✓" : i + 1}</b><span dir="auto">{s.label}</span>
                </button>
              </li>
            ))}
          </ol>
          <span className="tgf-stepline" dir={dir}>
            {card.tick.line}
            {card.tick.open && <>{" · "}<button type="button" className="tgf-inline" aria-haspopup="dialog" onClick={card.tick.open.onClick}>{card.tick.open.label}</button></>}
          </span>
          {card.tick.failed && <span className="tgf-stepline" role="alert">{card.tick.failed}</span>}
        </div>
      ) : steps.length > 0 && (
        <ol className="tgf-steps">
          {steps.map((s, i) => (
            <li key={i} className={s.done ? "on" : undefined}><b aria-hidden="true">{s.done ? "✓" : i + 1}</b><span dir="auto">{s.label}</span></li>
          ))}
        </ol>
      )}
      {card.stones && (
        <span className="tgf-stones" role="img" aria-label={card.stones.label}>
          {Array.from({ length: card.stones.total }, (_, i) => <i key={i} className={i < card.stones!.at - 1 ? "d" : i === card.stones!.at - 1 ? "n" : undefined} />)}
        </span>
      )}
      <div className="tgf-card-foot">
        <span className="tgf-count" dir={dir}>{card.count}</span>
        <button type="button" className={card.action.done ? "tgf-act done" : "tgf-act"} data-testid={card.action.testId} {...card.action.moveProps} onClick={card.action.onClick} disabled={card.action.disabled}>
          {card.action.done && <Icon name="check" size={15} />}{card.action.label}
        </button>
      </div>
      </div>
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
      <div className="tgf-side-head">
        <h2 className="tgf-eyebrow" id="tgf-week-h">{c.week}</h2>
        <span className="tgf-small">{c.weekRange(dm.format(strip.days[0].date), dm.format(strip.days[6].date))}</span>
      </div>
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
      <dl className="tgf-totals">
        {(["routineSteps", "storiesRead", "gamesPlayed", "programDays"] as const).map((k) => (
          <div key={k}><dt>{c.totals[k]}</dt><dd>{totals[k]}</dd></div>
        ))}
      </dl>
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
      <h2 className="tgf-eyebrow" id="tgf-who-h">{c.who}</h2>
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
      <p className="tgf-small">{c.whoNote}</p>
      <button type="button" className="tgf-link" onClick={onOpen}>{c.whoOpen}<Icon name="chevron_right" size={16} className="rtl:-scale-x-100" /></button>
    </section>
  );
}

function KidsPanel({ c, lang, name }: { c: TogetherFrameCopy; lang: "en" | "he"; name: string }) {
  const { childProfile } = useArbor();
  const { t } = useLanguage();
  const { worlds } = studioWorldsForChild(lang, childProfile);
  const open = () => { trackKidsStudioOpen("together"); requestKidsStudio({ source: "together" }); };
  return (
    <section className="tgf-side tgf-kids" aria-labelledby="tgf-kids-h" data-testid="together-kids">
      <div className="tgf-side-head"><span className="tgf-eyebrow kids">{c.kids}</span><span className="tgf-small">{c.kidsAlso}</span></div>
      <h2 className="tgf-kids-title" id="tgf-kids-h">{c.kidsTitle(name)}</h2>
      {worlds.length > 0 && <div className="tgf-kids-chips">{worlds.slice(0, 3).map((w) => <span key={w.id}>{t(w.kidNameKey)}</span>)}</div>}
      <p>{c.kidsBody}</p>
      <button type="button" className="tgf-kids-go" data-testid="together-kids-start" aria-haspopup="dialog" onClick={open}>{c.kidsStart(lastKidsStudioMinutes())}</button>
      <span className="tgf-kids-note">{c.kidsNote}</span>
    </section>
  );
}
