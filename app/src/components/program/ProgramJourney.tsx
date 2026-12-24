import React from "react";
import { Icon } from "../ui/Icon";
import { useArbor } from "../../context/ArborContext";
import { useAskAbout } from "../coach/objects/askAbout";
import { fmtDayV10 } from "../../lib/formatDate";
import { goToRoute } from "../../hooks/useHashQuery";
import { resolveHebrewSlash } from "../../lib/hebrewSlashGender";
import { PROGRAM_DOSE, programById } from "../../content/programs";
import { practiceRenderable } from "../../content/pilotRenderable";
import { PRACTICES } from "../../content/practices";
import { learnCardById } from "../../learn/learnCards";
import type { LearnCard } from "../../learn/learnLibrary";
import { markReadEntry } from "../companion/routineWhy";
import { nothingRecorded, stagePracticeDays, type JourneyCount, type JourneyStage, type ProgramJourney } from "../../lib/programs/journey";
import type { JourneyCopy } from "./journeyCopy";
import "./programJourney.css";

/* ════════════════════════════════════════════════════════════════════════════
   V15 lane B3 — the program JOURNEY object (V13 "Program journey", panel 05).

   One object per program, on the program's own page: its weeks as a stage
   map (a week badge, the week's short title, the stage's state derived from
   the enrolment, and the practice days actually recorded in it), and the
   SELECTED STAGE inspector — what the week is about (authored content only),
   what was recorded in its seven days (the program's own counts; "nothing
   recorded" said plainly; nothing for a week not reached), and the next
   eligible action through the page's existing owner (the slot `action`).

   No svg, no bar, no percent, no colour verdict: geometry is drawn with
   boxes and rules in tokens. A week before this one is "past", never "done".
   ════════════════════════════════════════════════════════════════════════════ */

type Lang = "en" | "he";

const loc = (t: { en: string; he: string }, lang: Lang, gender?: string | null) => (lang === "he" ? resolveHebrewSlash(t.he, gender ?? null) : t.en);
const pad = (n: number) => String(n).padStart(2, "0");

/** The day key of a stage's first day as a Date (local noon, so no zone slips a day). */
const dayOf = (key: string) => new Date(`${key}T12:00:00`);

export function stageStateLabel(stage: Pick<JourneyStage, "state">, c: JourneyCopy): string {
  return c.state[stage.state];
}

/** A tile's quiet second line: what was recorded (practice days), or when it opens, or its state. */
function tileFoot(stage: JourneyStage, c: JourneyCopy, lang: Lang, now: Date): string {
  if (stage.recorded) {
    const days = stagePracticeDays(stage);
    if (days === null) return c.notLoaded;
    return days === 0 && nothingRecorded(stage) ? c.tileNothing : c.tileDays(days);
  }
  if (stage.state === "ahead" && stage.range) return c.opens(fmtDayV10(dayOf(stage.range.from), lang, now));
  if (stage.state === "preview" && stage.practiceIds.length) return c.practices(stage.practiceIds.length);
  return c.state[stage.state];
}

/** The map's key: the four states a stage can be in (a list, so the grid's meaning is also read as text). */
export function JourneyLegend({ journey, c }: { journey: Pick<ProgramJourney, "mode" | "status">; c: JourneyCopy }) {
  const keys = journey.mode === "preview" ? (["preview"] as const) : (["past", journey.status === "paused" ? "paused" : "current", "ahead"] as const);
  return (
    <ul className="pj-legend" data-testid="journey-legend">
      {keys.map((k) => <li key={k} className={`is-${k}`}><i aria-hidden="true" />{c.state[k]}</li>)}
    </ul>
  );
}

export function JourneyStages({ journey, selected, onSelect, c, lang, now, label, compact = false, testId = "program-week-row" }: {
  journey: ProgramJourney;
  selected: number | null;
  onSelect: (n: number) => void;
  c: JourneyCopy;
  lang: Lang;
  now: Date;
  label: string;
  compact?: boolean;
  testId?: string;
}) {
  const cols = journey.weeks <= 6 ? 3 : 4;
  return (
    <ol className={`pj-stages pj-c${cols}${compact ? " pj-compact" : ""}`} aria-label={label} data-testid="program-journey-stages" style={{ ["--pj-n" as string]: journey.weeks } as React.CSSProperties}>
      {journey.stages.map((s) => {
        const isSel = selected === s.n;
        const foot = tileFoot(s, c, lang, now);
        return (
          <li key={s.n} className={`pj-li is-${s.state}`}>
            <button
              type="button"
              data-testid={testId}
              data-week={s.n}
              data-state={s.state}
              aria-pressed={isSel}
              aria-current={s.state === "current" || s.state === "paused" ? "step" : undefined}
              aria-label={`${c.tileAria(s.n, s.title, c.state[s.state])}. ${foot}`}
              className={`pj-tile is-${s.state}${isSel ? " is-sel" : ""}`}
              onClick={() => onSelect(s.n)}
            >
              <span className="pj-badge" aria-hidden="true">
                {s.state === "paused" ? <Icon name="pause" size={16} aria-hidden /> : pad(s.n)}
              </span>
              <span className="pj-wk" aria-hidden="true">{c.weekShort(s.n)}</span>
              {!compact && <span className="pj-title" aria-hidden="true"><bdi dir="auto">{s.title}</bdi></span>}
              {!compact && (
                <span className="pj-foot" aria-hidden="true">
                  {(s.state === "current" || s.state === "paused") && <b className="pj-now">{c.state[s.state]}</b>}
                  <span>{foot}</span>
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function countLabel(programId: string, cnt: JourneyCount, lang: Lang, gender?: string | null): { label: string; unit: string } {
  const program = programById(programId);
  if (cnt.id === "dose") {
    const d = PROGRAM_DOSE[programId as keyof typeof PROGRAM_DOSE];
    return d ? { label: loc(d.label, lang, gender), unit: loc(d.unit, lang, gender) } : { label: "", unit: "" };
  }
  const m = cnt.id === "parent" ? program?.measures.parentProxy : program?.measures.childProxy;
  return m ? { label: loc(m.label, lang, gender), unit: loc(m.unit, lang, gender) } : { label: "", unit: "" };
}

/** The inspector's "What was recorded" block (exported for the proving tests). */
export function StageRecord({ journey, stage, c, lang, now, gender, baselines, children }: {
  journey: ProgramJourney;
  stage: JourneyStage;
  c: JourneyCopy;
  lang: Lang;
  now: Date;
  gender?: string | null;
  /** The family's OWN first-week counts (the program page's model), shown beside a later week's counts. */
  baselines?: Partial<Record<JourneyCount["id"], number | null>>;
  /** This week's counts as the program page already renders them (beside the first week): replaces the body. */
  children?: React.ReactNode;
}) {
  let body: React.ReactNode;
  if (children) body = children;
  else if (journey.mode === "preview") body = <p className="pj-quiet" data-testid="journey-record-preview">{c.previewRecorded}</p>;
  else if (stage.state === "ahead") body = <p className="pj-quiet" data-testid="journey-record-ahead">{journey.status === "paused" ? c.notReachedPaused : c.notReached}</p>;
  else if (!stage.recorded) body = <p className="pj-quiet">{c.notLoaded}</p>;
  else if (nothingRecorded(stage)) body = <p className="pj-quiet" data-testid="journey-record-nothing">{c.nothingRecorded}</p>;
  else {
    body = (
      <dl className="pj-counts" data-testid="journey-record-counts">
        {stage.recorded.map((cnt) => {
          const { label, unit } = countLabel(journey.programId, cnt, lang, gender);
          const first = stage.n > 1 ? baselines?.[cnt.id] ?? null : null;
          return (
            <div key={cnt.id} className="pj-count" data-count={cnt.id}>
              <dt>{label}{first !== null && <span className="pj-first" data-testid="journey-record-first">{c.firstWeek(first)}</span>}</dt>
              <dd>{cnt.value === null ? <span className="pj-quiet">{c.notLoaded}</span> : <><bdi className="pj-num">{cnt.value}</bdi> <span className="pj-unit">{unit}</span></>}</dd>
            </div>
          );
        })}
      </dl>
    );
  }
  return (
    <div className="pj-block" data-testid="journey-record">
      <div className="pj-block-head">
        <h3 className="pj-h3">{c.recorded}</h3>
        {stage.range && stage.state !== "ahead" && (
          <span className="pj-range">{c.recordedIn(fmtDayV10(dayOf(stage.range.from), lang, now), fmtDayV10(dayOf(stage.range.to), lang, now))}</span>
        )}
      </div>
      {body}
    </div>
  );
}

/** The inspector's "What this week is about" block: authored content only. */
export function StageAbout({ stage, c, lang, gender, listPractices = true }: { stage: JourneyStage; c: JourneyCopy; lang: Lang; gender?: string | null; listPractices?: boolean }) {
  const practices = stage.practiceIds
    .map((id) => PRACTICES.find((p) => p.id === id))
    .filter((p): p is (typeof PRACTICES)[number] => !!p && practiceRenderable(p));
  const shown = practices.slice(0, 3);
  return (
    <div className="pj-block" data-testid="journey-about">
      <div className="pj-block-head">
        <h3 className="pj-h3">{c.about}</h3>
        {practices.length > 0 && <span className="pj-range">{c.practices(practices.length)}</span>}
      </div>
      {listPractices && shown.length > 0 && (
        <ul className="pj-practices">
          {shown.map((p) => <li key={p.id} data-practice-id={p.id}><bdi dir="auto">{loc(p.do, lang, gender)}</bdi></li>)}
        </ul>
      )}
      {stage.coachLine && (
        <figure className="pj-line">
          <figcaption>{c.aLine}</figcaption>
          <blockquote dir="auto">“{stage.coachLine}”</blockquote>
        </figure>
      )}
    </div>
  );
}

/** The eligible Learn reads of a program (each week's lesson, gated by learnCardById), the selected week's first. */
export function journeyReads(journey: Pick<ProgramJourney, "stages">, selected: number, now: Date): { n: number; card: LearnCard }[] {
  const out: { n: number; card: LearnCard }[] = [];
  const order = [...journey.stages].sort((a, b) => (a.n === selected ? -1 : b.n === selected ? 1 : a.n - b.n));
  for (const s of order) {
    if (!s.lesson) continue;
    const card = learnCardById(s.lesson, now);
    if (card && !out.some((x) => x.card.id === card.id)) out.push({ n: s.n, card });
  }
  return out;
}

/** Connected knowledge · reflection and continuity · Ask Arbor (prefilled, never sent). */
export function JourneyAround({ journey, programName, selected, c, lang, now, part = "all" }: {
  journey: ProgramJourney;
  programName: string;
  selected: number;
  c: JourneyCopy;
  lang: Lang;
  now: Date;
  /** "knowledge" beside the stage map; "continuity" in the page's lower module; "all" together. */
  part?: "all" | "knowledge" | "continuity";
}) {
  // The page renders outside a provider in its own tests (and on the server): the doors then do nothing.
  let arbor: ReturnType<typeof useArbor> | null = null;
  try { arbor = useArbor(); } catch { arbor = null; }
  const requestLearnRead = arbor?.requestLearnRead;
  // Same provider rule for the shared context-in helper (it reads Arbor + Language).
  let askAbout: ReturnType<typeof useAskAbout> | null = null;
  try { askAbout = useAskAbout(); } catch { askAbout = null; }
  const reads = journeyReads(journey, selected, now).slice(0, 3);
  const stage = journey.stages.find((s) => s.n === selected) ?? journey.stages[0];
  const openRead = (card: LearnCard) => {
    requestLearnRead?.({ cardId: card.id, source: "program-journey" });
    markReadEntry(card.id);
  };
  const continuity = [
    { key: "playbook", icon: "menu_book", ...c.playbook, go: () => goToRoute("masterclasses", { view: "playbook" }) },
    journey.programId === "steady-nights"
      ? { key: "routine", icon: "bedtime", ...c.routine, go: () => goToRoute("practice", { routine: "bedtime" }) }
      : { key: "stories", icon: "auto_stories", ...c.stories, go: () => goToRoute("stories") },
  ];
  return (
    <div className={`pj-around${part === "knowledge" ? " pj-know" : ""}`} data-testid={part === "knowledge" ? "journey-knowledge" : "journey-around"}>
      {part !== "continuity" && <section className="pj-panel" aria-labelledby="pj-know-h">
        <div className="pj-block-head">
          <h3 id="pj-know-h" className="pj-h3">{c.knowledge}</h3>
          <span className="pj-range">{c.knowledgeNote}</span>
        </div>
        {reads.length === 0 ? <p className="pj-quiet">{c.knowledgeNone}</p> : (
          <ul className="pj-links">
            {reads.map(({ n, card }) => (
              <li key={card.id}>
                <a href="#/learn" className="pj-link" data-testid="journey-read" data-card={card.id} onClick={(e) => { e.preventDefault(); openRead(card); }}>
                  <span className="pj-link-ic" aria-hidden="true"><Icon name="menu_book" size={18} aria-hidden /></span>
                  <span className="pj-link-t">
                    <b dir="auto">{loc(card.title, lang)}</b>
                    <small>{n === selected ? c.thisWeekRead : c.weekRead(n)} · {c.minutes(card.minutes)}</small>
                  </span>
                  <Icon name="chevron_right" size={18} aria-hidden className="pj-chev rtl:-scale-x-100" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>}
      {part !== "knowledge" && <section className="pj-panel" aria-labelledby="pj-cont-h">
        <h3 id="pj-cont-h" className="pj-h3">{c.continuity}</h3>
        <ul className="pj-links">
          {continuity.map((x) => (
            <li key={x.key}>
              <button type="button" className="pj-link" data-testid={`journey-${x.key}`} onClick={x.go}>
                <span className="pj-link-ic" aria-hidden="true"><Icon name={x.icon} size={18} aria-hidden /></span>
                <span className="pj-link-t"><b>{x.title}</b><small>{x.sub}</small></span>
                <Icon name="chevron_right" size={18} aria-hidden className="pj-chev rtl:-scale-x-100" />
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              className="pj-link"
              data-testid="journey-ask"
              onClick={() => askAbout?.({ kind: "program", id: journey.programId, week: stage.n }, c.askDraft(stage.title), "program-journey")}
            >
              <span className="pj-link-ic" aria-hidden="true"><Icon name="auto_awesome" size={18} aria-hidden /></span>
              <span className="pj-link-t"><b>{c.ask}</b><small dir="auto">{c.weekShort(stage.n)} · {stage.title}</small></span>
              <Icon name="chevron_right" size={18} aria-hidden className="pj-chev rtl:-scale-x-100" />
            </button>
          </li>
        </ul>
      </section>}
    </div>
  );
}
