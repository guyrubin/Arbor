import React, { useMemo, useState } from "react";
import { Fig, MoreLink } from "../../design/primitives";
import type { FamilyPlanApi } from "../../hooks/useFamilyPlan";
import { fortnightState, type FortnightRow } from "../../lib/familyPlan/week";
import { parseDay, type FamilyPlanDate } from "../../lib/familyPlan/model";
import { Icon } from "../ui/Icon";
import { AskLines, StateChip } from "./DateSheet";
import { ThreadLine } from "./ReviewSheet";
import type { FamilyPlanCopy } from "./familyPlanCopy";
import { adultInitial, adultLabel, dayNum, dayShort, rangeLabel, weekdayShort, whenLabel, type Lang } from "./format";
import { StateMark, coveredLine, reasonLine, stateWord } from "./weekParts";
import { UsualWeek } from "./UsualWeek";

export interface WeekViewProps {
  plan: FamilyPlanApi;
  lang: Lang;
  c: FamilyPlanCopy;
  childName: string;
  /** Opens the full date sheet. */
  onOpen: (id: string) => void;
  /** Opens "Who takes this?". */
  onAsk: (id: string) => void;
  /** Opens "Add a school message" (the primary when nothing needs someone). */
  onAddMessage: () => void;
}

/** The fortnight's figures: counts with units, never a ratio, a ring or a bar. */
export function FortnightFigs({ plan, c, size }: { plan: FamilyPlanApi; c: FamilyPlanCopy; size: "sm" | "md" }) {
  const f = plan.fortnight;
  const covered = f.covered.filter((r) => r.state === "covered").length;
  const need = f.needs.length;
  const clash = f.needs.filter((r) => r.state === "clash").length;
  return (
    <div className="fw-figs" data-testid="family-week-figs">
      {covered > 0 && <Fig size={size} n={covered} unit={c.figCovered(covered)} />}
      {need > 0 && <Fig size={size} n={need} unit={c.figNeed(need)} />}
      {clash > 0 && <Fig size={size} n={clash} unit={c.figClash(clash)} />}
    </div>
  );
}

/**
 * H06 — Family week, desk (AB-Family-Week): the next fourteen days, a lane
 * per adult and a Nobody yet lane, each date drawn by its state (covered,
 * asked, nobody yet, clash) as a shape and a word. An asked date sits in the
 * asked adult's lane AND in Nobody yet: asked is not accepted. Beside the
 * grid, the selected date; below it, what needs someone (the one primary:
 * "Who takes this?"), get ready by day, and what Arbor caught this week.
 * D5 (Release 2): each adult's usual week, as a parent entered it, sits under
 * their count in "Who's carrying the fortnight"; never inferred, never a
 * calendar read, and Arbor does not pick a person from it.
 */
export function FamilyWeek({ plan, lang, c, childName, onOpen, onAsk, onAddMessage }: WeekViewProps) {
  const f = plan.fortnight;
  const rows = useMemo(() => [...f.needs, ...f.covered], [f]);
  const [picked, setPicked] = useState<string | null>(null);
  const selected = rows.find((r) => r.item.id === picked) ?? f.needs[0] ?? f.covered[0] ?? null;
  const range = rangeLabel(f.days[0], f.days[f.days.length - 1], lang, c, true);
  const weekStart = (day: string) => parseDay(day).getDay() === (lang === "he" ? 0 : 1);
  const first = f.needs.find((r) => r.state === "none" || r.state === "clash") ?? f.needs[0] ?? null;
  const caught = plan.caught;
  const undone = plan.prepDays.slice(0, 4).reduce((n, d) => n + d.lines.filter((l) => !l.prep.done).length, 0);

  const block = (item: FamilyPlanDate, row: FortnightRow | undefined, laneState?: "asked") => {
    const state = laneState ?? row?.state ?? fortnightState(item, plan.clash.get(item.id));
    return (
      <button key={item.id} type="button" className="fw-ev" aria-pressed={selected?.item.id === item.id} onClick={() => setPicked(item.id)}
        aria-label={c.tokenLabel(item.title, `${whenLabel(item, lang)}, ${stateWord(state, c)}`)} data-state={state}>
        <StateMark state={state} />
        <span dir="auto">{item.time ? `${item.time} ` : ""}{item.title}</span>
      </button>
    );
  };
  const rowOf = (id: string) => rows.find((r) => r.item.id === id);

  return (
    <div className="g12" style={{ rowGap: 20 }}>
      <section className="x12" data-module="family-week-lanes" aria-labelledby="fw-title">
        <div className="fp-col" style={{ gap: 6, marginBlockEnd: 14 }}>
          <span className="kicker">{c.weekKicker(range)}</span>
          <h1 className="hero" id="fw-title" style={{ fontSize: 36, lineHeight: 1.06 }}>{c.weekTitle}</h1>
          {rows.length > 0 && <FortnightFigs plan={plan} c={c} size="md" />}
        </div>
        {rows.length === 0 ? <p className="small">{c.fortnightEmpty}</p> : (
          <div className="g12" style={{ alignItems: "start" }}>
            <div className="x8 fp-col" style={{ gap: 10 }}>
              <div className="fw-grid" role="group" aria-label={c.weekTitle}>
                <div className="fw-h">{c.laneWho}</div>
                {f.days.map((d) => (
                  <div key={d} className={`fw-h${d === plan.window.today ? " today" : ""}${weekStart(d) && d !== f.days[0] ? " wk" : ""}`} aria-current={d === plan.window.today ? "date" : undefined}>
                    {weekdayShort(d, lang)}<b>{dayNum(d)}</b>
                  </div>
                ))}
                {plan.fortnightLanes.map((lane) => {
                  const nobody = lane.key === "nobody";
                  const name = nobody ? c.nobodyYet : adultLabel(lane.adult, plan.me.uid, c);
                  return (
                    <React.Fragment key={lane.key}>
                      <div className={`fw-who${nobody ? " nobody" : ""}`}>
                        {nobody ? <StateMark state="none" /> : <span className="av sm" aria-hidden="true">{adultInitial(name)}</span>}
                        <bdi>{name}</bdi>
                      </div>
                      {f.days.map((d) => (
                        <div key={d} className={`fw-cell${nobody ? " nobody" : ""}${d === plan.window.today ? " today" : ""}${weekStart(d) && d !== f.days[0] ? " wk" : ""}`}>
                          {lane.dates.filter((x) => x.item.date === d).map((x) => block(x.item, rowOf(x.item.id), !nobody && x.state === "asked" ? "asked" : undefined))}
                        </div>
                      ))}
                    </React.Fragment>
                  );
                })}
              </div>
              <div className="line" style={{ gap: 14, flexWrap: "wrap", alignItems: "center" }}>
                {(["covered", "none", "clash", "asked"] as const).map((s) => (
                  <span key={s} className="small line" style={{ gap: 6, alignItems: "center" }}><StateMark state={s} />{stateWord(s, c)}</span>
                ))}
              </div>
              <p className="small">{c.legendWeek}</p>
            </div>
            <aside className="x4 fw-panel" aria-labelledby="fw-sel-h" data-testid="family-week-selected">
              <h2 className="h3" id="fw-sel-h">{c.selectedTitle}</h2>
              {selected ? <Selected row={selected} plan={plan} lang={lang} c={c} childName={childName} onOpen={onOpen} onAsk={onAsk} /> : <p className="small">{c.selectedNone}</p>}
            </aside>
          </div>
        )}
      </section>

      <section className="x5 vt" data-module="family-week-queue" aria-labelledby="fw-q-h">
        <div className="vh">
          <h2 className="h3" id="fw-q-h">{c.queueTitle}</h2>
          {f.needs.length > 0 && <span className="small">{c.needsYou(f.needs.length)}</span>}
        </div>
        {f.needs.length === 0 ? (
          <>
            <p className="small">{rows.length ? c.queueEmpty : c.fortnightEmpty}</p>
            <button type="button" className="btn primary sm" style={{ minHeight: 44, alignSelf: "flex-start" }} onClick={onAddMessage} data-primary-move="family-plan-add-message">
              <Icon name="description" size={16} />{c.addMessage}
            </button>
          </>
        ) : (
          <>
            <ol className="fw-q">
              {f.needs.map((r) => (
                <li key={r.item.id} data-state={r.state}>
                  <StateMark state={r.state} />
                  <span className="t"><b dir="auto">{r.item.title}</b><span>{whenLabel(r.item, lang)} · <bdi>{reasonLine(r, plan, c)}</bdi></span></span>
                  <button type="button" className="fw-open" onClick={() => setPicked(r.item.id)} aria-label={`${c.openDate}: ${r.item.title}`}>{c.openDate}</button>
                </li>
              ))}
            </ol>
            {first && (
              <button type="button" className="btn primary sm" style={{ minHeight: 44, alignSelf: "flex-start" }} onClick={() => onAsk(first.item.id)} data-primary-move="family-plan-who-takes"
                aria-label={`${c.whoTakes} ${c.tokenLabel(first.item.title, whenLabel(first.item, lang))}`}>{c.whoTakes}</button>
            )}
          </>
        )}
      </section>

      <section className="x4 vt" data-module="family-week-ready" aria-labelledby="fw-r-h">
        <div className="vh">
          <h2 className="h3" id="fw-r-h">{c.getReady}</h2>
          {undone > 0 && <span className="small">{c.getReadyLeft(undone)}</span>}
        </div>
        {plan.prepDays.length === 0 ? <p className="small">{c.getReadyNone}</p> : (
          <div className="fw-ready">
            {plan.prepDays.slice(0, 4).map((d) => (
              <div key={d.day} className="fp-col" style={{ gap: 6 }}>
                <h3 className="h3" style={{ fontSize: 14 }}>{dayShort(d.day, lang)}</h3>
                {d.lines.map((l) => (
                  <label key={l.prep.id} className={l.prep.done ? "done" : undefined}>
                    <input type="checkbox" checked={l.prep.done} onChange={() => void plan.tickPrep(l.item.id, l.prep.id)} />
                    <span dir="auto">{l.prep.text}</span>
                    <small dir="auto">{l.item.title}</small>
                  </label>
                ))}
              </div>
            ))}
            <p className="small">{c.getReadyHint}</p>
          </div>
        )}
      </section>

      <section className="x3 vt" data-module="family-week-caught" aria-labelledby="fw-c-h">
        <div className="vh"><h2 className="h3" id="fw-c-h">{c.caughtTitle}</h2></div>
        {caught.datesKept + caught.timesChanged + caught.toBring === 0 ? <p className="small">{c.caughtNone}</p> : (
          <div className="fp-col" style={{ gap: 4 }}>
            {caught.datesKept > 0 && <Fig size="text" n={caught.datesKept} unit={c.caught.datesKept(caught.datesKept)} />}
            {caught.timesChanged > 0 && <Fig size="text" n={caught.timesChanged} unit={c.caught.timesChanged(caught.timesChanged)} />}
            {caught.toBring > 0 && <Fig size="text" n={caught.toBring} unit={c.caught.toBring(caught.toBring)} />}
          </div>
        )}
        <h3 className="h3" style={{ fontSize: 15, marginBlockStart: 8 }}>{c.carryTitle}</h3>
        <ul className="fp-col" style={{ gap: 4, margin: 0, padding: 0, listStyle: "none" }}>
          {plan.carry.map((a) => (
            <li key={a.adult.uid} className="fp-col" style={{ gap: 2 }}>
              <span className="line" style={{ gap: 8, alignItems: "center" }}>
                <span className="av sm" aria-hidden="true">{adultInitial(adultLabel(a.adult, plan.me.uid, c))}</span>
                <bdi className="small" style={{ fontWeight: 600, color: "var(--ink)" }}>{adultLabel(a.adult, plan.me.uid, c)}</bdi>
                <Fig size="text" n={a.dates} unit={c.figDates(a.dates)} />
              </span>
              <UsualWeek plan={plan} adult={a.adult} c={c} compact />
            </li>
          ))}
        </ul>
        <p className="small">{c.carryNote}</p>
        {Object.keys(plan.usual).length > 0 && <p className="small">{c.usualNote}</p>}
      </section>
    </div>
  );
}

/** The selected date, in the lanes module's side column: its state, its line, who has it, the ask, and the moves. */
function Selected({ row, plan, lang, c, childName, onOpen, onAsk }: { row: FortnightRow } & Omit<WeekViewProps, "onAddMessage">) {
  const { item } = row;
  const open = item.status === "open";
  const asked = item.request?.status === "asked";
  return (
    <div className="fp-col" style={{ gap: 10 }}>
      <StateChip state={row.state} c={c} />
      <span className="small">{whenLabel(item, lang)}</span>
      <b dir="auto" style={{ fontFamily: "var(--font-display)", fontWeight: 500, fontSize: 22, lineHeight: 1.2 }}>{item.title}</b>
      <span className="small"><bdi>{c.forChild(childName)}</bdi></span>
      {item.sourceLine && <ThreadLine line={item.sourceLine} quote={item.sourceLine} />}
      <span className="small" style={{ fontWeight: 600, color: "var(--ink)" }}><bdi>{row.state === "covered" || row.state === "done" || item.holder ? coveredLine(item, plan, c) : reasonLine(row, plan, c)}</bdi></span>
      <AskLines item={item} plan={plan} lang={lang} c={c} />
      {open && (
        <div className="fp-actions">
          {!item.holder && !asked && <button type="button" className="btn ghost sm" onClick={() => onAsk(item.id)}>{c.whoTakes}</button>}
          {item.holder?.uid !== plan.me.uid && <button type="button" className="btn ghost sm" disabled={plan.busy} onClick={() => void plan.take(item.id)}>{c.takeButton}</button>}
          {asked && <button type="button" className="btn ghost sm" disabled={plan.busy} onClick={() => void plan.withdraw(item.id)} data-testid="family-plan-withdraw">{c.withdrawAsk}</button>}
        </div>
      )}
      <MoreLink onClick={() => onOpen(item.id)}>{c.openDate}</MoreLink>
    </div>
  );
}
