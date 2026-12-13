import React, { useMemo, useState } from "react";
import type { FamilyStamps } from "./familyPlanPrimary";
import { Fig, MoreLink } from "../../design/primitives";
import type { FamilyPlanApi } from "../../hooks/useFamilyPlan";
import { askableAdults } from "../../lib/familyPlan/coParentView";
import { askReminderAt, fortnightState, reminderAt, suggestAdults, REMINDER_HOUR, type FortnightRow } from "../../lib/familyPlan/week";
import { parseDay, type FamilyPlanDate } from "../../lib/familyPlan/model";
import { Icon } from "../ui/Icon";
import { AskLines, StateChip } from "./DateSheet";
import { ThreadLine } from "./ReviewSheet";
import type { FamilyPlanCopy } from "./familyPlanCopy";
import { adultLabel, dayNum, dayShort, momentLabel, rangeLabel, weekdayLong, weekdayShort, whenLabel, type Lang } from "./format";
import { StateMark, coveredLine, kindIcon, laneLabel, nameOf, reasonLine, stateWord } from "./weekParts";
import { UsualWeek } from "./UsualWeek";
import { AdultAvatar, adultTone, type AdultIdentity } from "./adultTone";
import { dateChildNames, type PlanKid } from "./dateChildren";

export interface WeekViewProps {
  plan: FamilyPlanApi;
  lang: Lang;
  c: FamilyPlanCopy;
  /** The household's children: each date names its own (dateChildren), never the child in view. */
  kids: readonly PlanKid[];
  /** Opens the full date sheet. */
  onOpen: (id: string) => void;
  /** Opens "Who takes this?", with the adult Arbor suggested picked first (never sent until the parent sends). */
  onAsk: (id: string, prefer?: string) => void;
  /** Opens "Add a school message" (the primary when nothing needs someone). */
  onAddMessage: () => void;
  /** FAMILY-09: who each adult is (stable avatar tone, the reader's own initial). */
  identity: AdultIdentity;
  /** The leaf's surface-contract stamps (familyPlanPrimary.ts). */
  stamp: FamilyStamps;
}

/**
 * The fortnight's coverage, counted: covered (an adult has it, or it is done)
 * of all its dates, then the open dates by their own state — nobody yet, asked
 * (waiting for an answer), clash — so each chip matches its dates' colour.
 */
export function fortnightCover(plan: Pick<FamilyPlanApi, "fortnight">): { covered: number; total: number; none: number; asked: number; clash: number } {
  const f = plan.fortnight;
  const n = (st: string) => f.needs.filter((r) => r.state === st).length;
  return { covered: f.covered.length, total: f.covered.length + f.needs.length, none: n("none"), asked: n("asked"), clash: n("clash") };
}

const RING_R = 22;
const RING_C = 2 * Math.PI * RING_R;

/**
 * FAMILY-08 (AB-Family-Week, owner decision A2-04): the fortnight's coverage
 * card on the desk — a ring filled by the share of dates an adult has,
 * "N of M covered", and a chip per open state (nobody yet amber, asked blue
 * striped, clash orange-red), each with its state mark so colour is never the
 * only cue. It counts the family's logistics; nothing here is about the child.
 * The phone draws no card: its title is "N of M covered" (AB-FamilyWeek-Phone 1).
 */
export function FortnightFigs({ plan, c }: { plan: FamilyPlanApi; c: FamilyPlanCopy }) {
  const { covered, total, none, asked, clash } = fortnightCover(plan);
  const off = total > 0 ? RING_C * (1 - covered / total) : RING_C;
  return (
    <div className="fw-cover" data-testid="family-week-figs" data-covered={covered} data-total={total}>
      <svg className="fw-ring" width="54" height="54" viewBox="0 0 54 54" aria-hidden="true" data-testid="family-week-ring">
        <circle className="track" cx="27" cy="27" r={RING_R} fill="none" strokeWidth="7" />
        {covered > 0 && <circle className="fill" cx="27" cy="27" r={RING_R} fill="none" strokeWidth="7" strokeLinecap="round" strokeDasharray={RING_C.toFixed(1)} strokeDashoffset={off.toFixed(1)} transform="rotate(-90 27 27)" />}
      </svg>
      <span className="fw-cover-t">
        <b>{c.coverOf(covered, total)}</b>
        {none + asked + clash > 0 && (
          <span className="fw-cover-chips">
            {none > 0 && <span className="fw-stchip none" data-state="none"><StateMark state="none" />{none} {c.figNeed(none)}</span>}
            {asked > 0 && <span className="fw-stchip asked" data-state="asked"><StateMark state="asked" />{asked} {c.figAsked(asked)}</span>}
            {clash > 0 && <span className="fw-stchip clash" data-state="clash"><StateMark state="clash" />{clash} {c.figClash(clash)}</span>}
          </span>
        )}
      </span>
    </div>
  );
}

const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;

/**
 * H06 — Family › Next two weeks, desk (AB-Family-Week). The main column is
 * the fortnight: a lane per adult and a Nobody yet lane across fourteen days,
 * each block a kind icon, a short label and its time on its own line, its
 * state a colour with a shape and a word (FAMILY-01). An asked
 * date sits in the asked adult's lane AND in Nobody yet: asked is not
 * accepted. Below: get ready by day, and what Arbor caught with who's carrying
 * (a bar per adult in their colour, with its count: FAMILY-08, not a score) and each adult's usual week as a parent entered it.
 * The page rail is the selected date: its line, Arbor suggests (from the usual
 * weeks a parent entered, never a calendar; the parent sends the ask), what
 * to get ready, its reminders, and the evening line card.
 */
export function FamilyWeek({ plan, lang, c, kids, onOpen, onAsk, onAddMessage, identity, stamp }: WeekViewProps) {
  const f = plan.fortnight;
  const rows = useMemo(() => [...f.needs, ...f.covered], [f]);
  const [picked, setPicked] = useState<string | null>(null);
  const first = f.needs.find((r) => r.state === "none" || r.state === "clash") ?? f.needs[0] ?? null;
  const selected = rows.find((r) => r.item.id === picked) ?? first ?? f.covered[0] ?? null;
  const range = rangeLabel(f.days[0], f.days[f.days.length - 1], lang, c, true);
  const weekStart = (day: string) => parseDay(day).getDay() === (lang === "he" ? 0 : 1);
  const caught = plan.caught;
  const carryMax = Math.max(1, ...plan.carry.map((a) => a.dates));
  const undone = plan.prepDays.reduce((n, d) => n + d.lines.filter((l) => !l.prep.done).length, 0);
  const selItem = selected?.item ?? null;
  const railPrimary = !!selItem && selItem.status === "open" && (!selItem.holder || selected?.state === "clash") && selItem.request?.status !== "asked";

  const block = (item: FamilyPlanDate, row: FortnightRow | undefined, laneState?: "asked") => {
    const state = laneState ?? row?.state ?? fortnightState(item, plan.clash.get(item.id));
    return (
      <button key={item.id} type="button" className="fw-ev" aria-pressed={selected?.item.id === item.id} onClick={() => setPicked(item.id)}
        aria-label={c.tokenLabel(item.title, `${whenLabel(item, lang)}, ${stateWord(state, c)}`)} data-state={state}>
        <span className="fw-ev-h" aria-hidden="true"><Icon name={kindIcon(item)} size={14} /><StateMark state={state} /></span>
        <span className="fw-ev-l" dir="auto">{laneLabel(item, c)}</span>
        {item.time && <span className="fw-ev-t">{item.time}</span>}
      </button>
    );
  };
  const rowOf = (id: string) => rows.find((r) => r.item.id === id);

  return (
    <div className="fw-page">
      <div className="fp-col fw-main" style={{ gap: 20 }}>
        <section {...stamp.module("family-week-lanes")} aria-labelledby="fw-title" className="fp-col" style={{ gap: 12 }}>
          <div className="fw-head">
            <div className="fp-col" style={{ gap: 6, minWidth: 0 }}>
              <span className="kicker">{c.famCrumb(c.views.weeks, range)}</span>
              <h1 className="hero fw-h1" id="fw-title">{c.weekTitleA} <em>{c.weekTitleEm}</em></h1>
            </div>
            {rows.length > 0 && <div className="fw-figcard"><FortnightFigs plan={plan} c={c} /></div>}
          </div>
          {rows.length === 0 ? <p className="small">{c.fortnightEmpty}</p> : (
            <div className="fw-card">
              <div className="fw-grid" role="group" aria-label={`${c.weekTitleA} ${c.weekTitleEm}`}>
                <div className="fw-h who">{c.laneWho}</div>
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
                        {nobody ? <span className="fw-q-av" aria-hidden="true">?</span> : <AdultAvatar adult={lane.adult!} id={identity} c={c} />}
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
              <div className="fw-legend">
                {(["covered", "none", "clash", "asked"] as const).map((s) => (
                  <span key={s} className="line" style={{ gap: 6, alignItems: "center" }}><StateMark state={s} />{stateWord(s, c)}</span>
                ))}
                <span className="fw-legend-note">{c.legendWeek}</span>
              </div>
            </div>
          )}
        </section>

        <div className="fw-below">
          <section className="vt" {...stamp.module("family-week-ready")} aria-labelledby="fw-r-h">
            <div className="vh">
              <h2 className="fw-hd" id="fw-r-h">{c.getReady}</h2>
              {undone > 0 && <span className="small">{c.getReadyLeft(undone)}</span>}
            </div>
            {plan.prepDays.length === 0 ? <p className="small">{c.getReadyNone}</p> : (
              <div className="fw-ready">
                <p className="small">{c.getReadyHint}</p>
                {plan.prepDays.slice(0, 4).map((d) => (
                  <div key={d.day} className="fw-ready-day">
                    <h3 className="h3">{dayShort(d.day, lang)}</h3>
                    <div className="fp-col" style={{ gap: 6 }}>
                      {d.lines.map((l) => (
                        <label key={l.prep.id} className={l.prep.done ? "done" : undefined}>
                          <input type="checkbox" checked={l.prep.done} onChange={() => void plan.tickPrep(l.item.id, l.prep.id)} />
                          <span dir="auto">{l.prep.text}</span>
                          <small dir="auto">{l.item.title}</small>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {f.needs.length > 0 && first && (
              <button type="button" className="fw-decide" onClick={() => setPicked(first.item.id)} data-testid="family-week-decide">
                <span className="n" aria-hidden="true">{f.needs.length}</span><span>{c.needDecision(f.needs.length)}</span><Icon name="chevron_right" size={18} className="rtl:-scale-x-100" />
              </button>
            )}
            {!railPrimary && (
              <button type="button" className="btn primary sm" style={{ minHeight: 44, alignSelf: "flex-start" }} onClick={onAddMessage} {...stamp.primary("add")}>
                <Icon name="description" size={16} />{c.addMessage}
              </button>
            )}
          </section>

          <section className="fp-col" style={{ gap: 20 }} {...stamp.module("family-week-caught")} aria-labelledby="fw-c-h">
            <div className="vt fw-caught">
              <div className="vh"><h2 className="fw-hd" id="fw-c-h">{c.caughtTitle}</h2></div>
              {caught.datesKept + caught.timesChanged + caught.toBring === 0 ? <p className="small">{c.caughtNone}</p> : (
                <div className="fw-caught-figs">
                  {caught.datesKept > 0 && <Fig size="md" n={caught.datesKept} unit={c.caught.datesKept(caught.datesKept)} />}
                  {caught.timesChanged > 0 && <Fig size="md" n={caught.timesChanged} unit={c.caught.timesChanged(caught.timesChanged)} />}
                  {caught.toBring > 0 && <Fig size="md" n={caught.toBring} unit={c.caught.toBring(caught.toBring)} />}
                </div>
              )}
            </div>
            <div className="vt">
              <div className="vh"><h2 className="fw-hd">{c.carryTitle}</h2></div>
              <ul className="fw-carry">
                {plan.carry.map((a) => (
                  <li key={a.adult.uid} data-testid="family-week-carry">
                    <span className="fw-bar-row">
                      <AdultAvatar adult={a.adult} id={identity} c={c} />
                      <bdi className="small" style={{ fontWeight: 600, color: "var(--ink)" }}>{adultLabel(a.adult, plan.me.uid, c)}</bdi>
                      <span className="fw-bar" aria-hidden="true"><i style={{ width: `${(a.dates / carryMax) * 100}%`, background: adultTone(a.adult.uid, identity.roster).bar }} /></span>
                      <span className="fw-bar-n">{a.dates}<small>{c.figDates(a.dates)}</small></span>
                    </span>
                    <UsualWeek plan={plan} adult={a.adult} c={c} compact />
                  </li>
                ))}
              </ul>
              <p className="small">{c.carryNote}</p>
              {Object.keys(plan.usual).length > 0 && <p className="small">{c.usualNote}</p>}
            </div>
          </section>
        </div>
      </div>

      <aside className="fp-col fw-rail" style={{ gap: 16 }} aria-labelledby="fw-sel-h" {...stamp.module("family-week-selected")}>
        <div className="fw-panel" data-testid="family-week-selected">
          <h2 className="fp-visually-hidden" id="fw-sel-h">{c.selectedTitle}</h2>
          {selected ? <Selected row={selected} plan={plan} lang={lang} c={c} kids={kids} onOpen={onOpen} onAsk={onAsk} identity={identity} stamp={stamp} isPrimary={railPrimary} /> : <p className="small">{c.selectedNone}</p>}
        </div>
        <div className="fw-panel fw-evening" data-testid="family-week-evening">
          <span className="fw-hd">{c.eveningCard(hh(REMINDER_HOUR))}</span>
          <p className="small" style={{ color: "var(--ink)", fontSize: "var(--fs-sm)" }}>{c.eveningCardBody}</p>
        </div>
      </aside>
    </div>
  );
}

/**
 * The selected date, in the page rail (AB-Family-Week): its state and when,
 * the line it came from, who has it, Arbor suggests, to get ready, reminders.
 */
function Selected({ row, plan, lang, c, kids, onOpen, onAsk, identity, stamp, isPrimary }: { row: FortnightRow; isPrimary: boolean } & Omit<WeekViewProps, "onAddMessage">) {
  const { item } = row;
  const open = item.status === "open";
  const asked = item.request?.status === "asked";
  const sugg = isPrimary ? suggestAdults(item, askableAdults(item, plan.roster), plan.usual, plan.all, plan.me.uid) : [];
  const top = sugg[0] ?? null;
  const topName = top ? adultLabel(top.adult, plan.me.uid, c) : "";
  const now = plan.now;
  const evening = open && item.date >= plan.window.today ? reminderAt(item, now) : null;
  const askAt = asked ? askReminderAt(item) : null;
  const forWho = dateChildNames(item, kids, lang);
  const holderName = item.holder ? (item.holder.uid === plan.me.uid ? c.youMid : nameOf(item.holder.uid, item, plan, c)) : c.remindFamily;
  return (
    <div className="fp-col" style={{ gap: 12 }}>
      <div className="line between" style={{ alignItems: "center", gap: 8 }}>
        <StateChip state={row.state} c={c} />
        <span className="small">{whenLabel(item, lang)}</span>
      </div>
      <b dir="auto" className="fw-sel-t">{item.title}</b>
      {forWho && <span className="fw-for"><bdi>{c.forChild(forWho)}</bdi></span>}
      {item.sourceLine && <ThreadLine line={item.sourceLine} quote={item.sourceLine} />}
      {!asked && <span className="small" style={{ fontWeight: 600, color: "var(--ink)" }}><bdi>{row.state === "covered" || row.state === "done" || item.holder ? coveredLine(item, plan, c) : reasonLine(row, plan, c)}</bdi></span>}
      <AskLines item={item} plan={plan} lang={lang} c={c} />
      {isPrimary && (
        <div className="fw-suggest" data-testid="family-week-suggests">
          <span className="fw-hd">{c.suggestsTitle}</span>
          <p dir="auto">{top ? c.suggestsFrom(topName, top.line, weekdayLong(item.date, lang)) : c.suggestsNone}</p>
          {sugg[1] && <p className="small">{c.suggestsTwo(topName, adultLabel(sugg[1].adult, plan.me.uid, c))}</p>}
          <div className="fp-actions">
            <button type="button" className="btn primary sm" onClick={() => onAsk(item.id, top?.adult.uid)} {...stamp.primary("who")}
              aria-label={`${top ? c.askWho(topName) : c.whoTakes} ${c.tokenLabel(item.title, whenLabel(item, lang))}`}>{top ? c.askWho(topName) : c.whoTakes}</button>
            <button type="button" className="btn ghost sm" disabled={plan.busy} onClick={() => void plan.take(item.id)}>{c.takeButton}</button>
          </div>
        </div>
      )}
      {open && !isPrimary && (
        <div className="fp-actions">
          {item.holder?.uid !== plan.me.uid && <button type="button" className="btn ghost sm" disabled={plan.busy} onClick={() => void plan.take(item.id)}>{c.takeButton}</button>}
          {asked && <button type="button" className="btn ghost sm" disabled={plan.busy} onClick={() => void plan.withdraw(item.id)} data-testid="family-plan-withdraw">{c.withdrawAsk}</button>}
        </div>
      )}
      <div className="fp-col" style={{ gap: 6 }}>
        <span className="fw-hd">{c.railReady}</span>
        {(item.prep ?? []).length === 0 ? <span className="small">{c.railReadyNone}</span> : (
          <div className="fw-ready">
            {(item.prep ?? []).map((p) => (
              <label key={p.id} className={p.done ? "done" : undefined}>
                <input type="checkbox" checked={p.done} disabled={!open} onChange={() => void plan.tickPrep(item.id, p.id)} />
                <span dir="auto">{p.text}</span>
              </label>
            ))}
          </div>
        )}
      </div>
      {(evening || askAt) && (
        <div className="fp-col fw-rem" style={{ gap: 4 }}>
          <span className="fw-hd" style={{ color: "var(--ink-soft)" }}>{c.railReminders}</span>
          {evening && <span className="small"><bdi>{c.remindEvening(momentLabel(evening, lang), holderName)}</bdi></span>}
          {askAt && <span className="small">{c.remindAsk(momentLabel(askAt, lang))}</span>}
        </div>
      )}
      <MoreLink onClick={() => onOpen(item.id)}>{c.openDate}</MoreLink>
    </div>
  );
}
