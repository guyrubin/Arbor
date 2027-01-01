import React, { useMemo, useState } from "react";
import type { FamilyStamps } from "./familyPlanPrimary";
import type { Composition } from "../../design/useComposition";
import type { FamilyPlanApi } from "../../hooks/useFamilyPlan";
import { track } from "../../lib/analytics";
import { itemKindLabel } from "../../lib/familyPlan/kindLabel";
import { addDays, dayKey, isSharedMessageId, parseDay, type FamilyPlanDate } from "../../lib/familyPlan/model";
import { REMINDER_HOUR, fortnightState } from "../../lib/familyPlan/week";
import { Icon } from "../ui/Icon";
import type { FamilyPlanCopy } from "./familyPlanCopy";
import { adultLabel, dayMonth, momentLabel, weekdayShort, whenLabel, type Lang } from "./format";
import { messageGroups, type MessageGroup } from "./PlanSections";
import { HeldChangeCard, heldChangeOf } from "./PlanChange";
import { StateMark, coveredLine, reasonLine, shortLabel, stateWord } from "./weekParts";
import { AdultAvatar, type AdultIdentity } from "./adultTone";
import { UsualWeek } from "./UsualWeek";
import { RequestsCard } from "./Requests";
import { CalendarCheck, FamilyDecision } from "./FamilyBrief";
import { FamilyHead, FoldCard } from "./FamilyHead";

/** The one device key the weekly time-saved tap keeps: the week id it was asked in (no names, no text). */
export const TIME_SAVED_WEEK_KEY = "arbor.familyPlan.timeSavedAskedWeek";
/** JOURNEY-06: the evening-line time a parent chose on their first arrival (device only; it only sets a time). */
export const EVENING_TIME_KEY = "arbor.familyPlan.eveningTime";
export type TimeSavedBucket = "0" | "15" | "30" | "60";
const BUCKETS: readonly TimeSavedBucket[] = ["0", "15", "30", "60"];

/** The week id the time-saved tap belongs to: that week's Monday (YYYY-MM-DD). */
export function weekId(now: Date): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return dayKey(d);
}

const readKey = (key: string): string | null => {
  try { return typeof window === "undefined" ? null : window.localStorage.getItem(key); } catch { return null; }
};
/** The evening line's time: the one the parent chose, else the reminder hour. */
export const eveningTime = (): string => {
  const v = readKey(EVENING_TIME_KEY);
  return v && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : `${String(REMINDER_HOUR).padStart(2, "0")}:00`;
};

/**
 * The evening line, built from the plan by template (no model call): what is
 * on tomorrow and who has each, how many dates still need someone, and any
 * Pay item not yet marked done. Shown in the app only, at the evening
 * reminder hour.
 */
export function eveningLine(plan: Pick<FamilyPlanApi, "all" | "window" | "fortnight" | "me" | "roster">, c: FamilyPlanCopy): string[] {
  const tomorrow = addDays(plan.window.today, 1);
  const on = plan.all.filter((d) => d.status === "open" && d.date === tomorrow).sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
  const lines: string[] = [];
  lines.push(on.length
    ? c.briefingTomorrow(on.map((d) => `${d.time ? `${d.time} ` : ""}${d.title} (${d.holder ? coveredLine(d, plan as FamilyPlanApi, c) : c.stateNone})`).join(", "))
    : c.briefingTomorrowNone);
  if (plan.fortnight.needs.length) lines.push(c.briefingNeeds(plan.fortnight.needs.length));
  for (const d of plan.all.filter((x) => x.status === "open" && x.date <= tomorrow && x.date >= plan.window.today && itemKindLabel(x) === "pay")) lines.push(c.briefingNotDone(d.title));
  return lines;
}

/**
 * The first day of "Where it lands": the Monday of the week the items land in;
 * when they cross a Sunday (a form on Sunday, a visit on Monday), the strip
 * starts on the first item's day so all of them that fit in seven days show.
 */
export function landsStart(landing: readonly string[], now: Date): string {
  if (!landing.length) return weekId(now);
  const first = landing[0];
  const monday = weekId(parseDay(first));
  const last = landing.filter((d) => d <= addDays(first, 6)).pop() ?? first;
  return last <= addDays(monday, 6) ? monday : first;
}

/** A draft item still in pencil (the pending read), for the "Where it lands" strip. */
export interface DraftDay { id: string; title: string; date: string; time?: string }

const viaOf = (g: MessageGroup): "pasted" | "shared" | "hand" => (g.byHand ? "hand" : isSharedMessageId(g.id) ? "shared" : "pasted");

/** The lines a kept message's items came from, numbered as Arbor read them (the full message is never stored). */
function keptLines(g: MessageGroup): { n: number; line: string; items: number[] }[] {
  const by = new Map<number, { line: string; items: number[] }>();
  g.dates.forEach((d, i) => {
    if (!d.sourceLine || d.sourceLineNo == null) return;
    const e = by.get(d.sourceLineNo) ?? { line: d.sourceLine, items: [] };
    e.items.push(i + 1);
    by.set(d.sourceLineNo, e);
  });
  return [...by.entries()].sort(([a], [b]) => a - b).map(([n, e]) => ({ n, ...e }));
}

/** The message pane: each line Arbor read, marked, with the numbers of the items it gave. */
export function MessagePane({ title, lines }: { title: string; lines: { line: string; items: number[] }[] }) {
  return (
    <div className="fi-msg" data-testid="family-inbox-message">
      <span className="fi-msg-h"><Icon name="chat" size={16} />{title}</span>
      <p className="fi-msg-t" dir="auto">
        {lines.map((l, i) => (
          <React.Fragment key={i}>
            {l.items.length ? <mark>{l.line}</mark> : l.line}
            {l.items.length > 0 && <sup>{l.items.join(",")}</sup>}{" "}
          </React.Fragment>
        ))}
      </p>
    </div>
  );
}

/**
 * H05 — Family › Inbox (AB-Family-D / AB-Family-Phone). The main column is
 * "A message, read for you": the selected message (or a pending read, inline,
 * in pencil until kept) with the lines Arbor read beside the items they gave,
 * each with its kind, who has it and its state; a change held from a newer
 * version shows here first. Below, where the week's items land. The rail:
 * what came in (each source with its medium and outcome), each adult's usual
 * week as a parent entered it, the evening line as a dark preview, and what
 * Arbor never does, with the weekly time-saved tap. Paste and H26's share are
 * the ways in; kind labels are derived on the device, never by a new prompt.
 */
export function FamilyInbox({ plan, lang, c, composition, onOpen, onAsk, onAddMessage, onAddDate, onCalendar, identity, stamp, pending = null, draft = [], tabs }: {
  /** The view switch, placed in the head. */
  tabs?: React.ReactNode;
  plan: FamilyPlanApi; lang: Lang; c: FamilyPlanCopy; composition: Composition;
  onOpen: (id: string) => void; onAsk: (id: string, prefer?: string) => void; onAddMessage: () => void; onAddDate: () => void;
  /** Every open date to the parent's own calendar (an .ics file; nothing is sent). */
  onCalendar: () => void; identity: AdultIdentity; stamp: FamilyStamps;
  /** FAMILY-04: a pending read reviewed inline (desk), in pencil until kept. */
  pending?: React.ReactNode;
  /** The pending read's dated items, drawn dashed in "Where it lands". */
  draft?: DraftDay[];
}) {
  const desk = composition === "desk";
  const groups = useMemo(() => messageGroups(plan.all), [plan.all]);
  const [picked, setPicked] = useState<string | null>(null);
  const selected = groups.find((g) => g.id === picked) ?? groups[0] ?? null;
  const held = heldChangeOf(plan);
  const [saved, setSaved] = useState<TimeSavedBucket | null>(null);
  const thisWeek = weekId(plan.now);
  const askedThisWeek = saved !== null || readKey(TIME_SAVED_WEEK_KEY) === thisWeek;
  const tap = (bucket: TimeSavedBucket) => {
    setSaved(bucket);
    try { window.localStorage.setItem(TIME_SAVED_WEEK_KEY, thisWeek); } catch { /* private mode */ }
    track("family_plan_time_saved", { bucket });
  };
  const needOf = (g: MessageGroup) => g.dates.filter((d) => d.status === "open" && fortnightState(d, plan.clash.get(d.id)) !== "covered").length;
  const outcome = (g: MessageGroup) => {
    if (g.byHand) {
      const next = g.dates.find((d) => d.status === "open" && d.date >= plan.window.today) ?? g.dates[0];
      return c.outcomePlanned(`${shortLabel(next.title, 22)} ${weekdayShort(next.date, lang)} ${parseDay(next.date).getDate()}`);
    }
    return c.outcomeRead(g.dates.length, needOf(g));
  };
  const evening = eveningLine(plan, c);

  const readCard = selected && (
    <div className="fi-read" data-testid="family-inbox-read">
      <h2 className="fi-head" id="fi-items-h">{c.readHero}</h2>
      <p className="fi-sub">{c.readHead(selected.dates.length, needOf(selected))}</p>
      <div className="fi-split">
        {desk && keptLines(selected).length > 0 && (
          <>
            <MessagePane title={c.readLinesTitle} lines={keptLines(selected)} />
            <span className="fi-arrow" aria-hidden="true"><Icon name="arrow_forward" size={16} />{c.arborReadIt}</span>
          </>
        )}
        <ol className="fi-items" aria-label={c.itemsTitle}>
          {selected.dates.flatMap((d, i) => [
            <Item key={d.id} n={i + 1} item={d} plan={plan} lang={lang} c={c} onOpen={onOpen} onAsk={onAsk} identity={identity} quote={!desk} />,
            ...(d.prep ?? []).map((p) => (
              <li key={`${d.id}:${p.id}`} className="fi-item prep" data-state={p.done ? "done" : fortnightState(d, plan.clash.get(d.id))}>
                <span className="nx-n" aria-hidden="true">·</span>
                <span className="w"><b dir="auto">{p.text}</b><span className="m"><span className="k">{c.kindLabel.bring}</span><span>{c.bringNote} · <bdi>{d.title}</bdi></span></span></span>
              </li>
            )),
          ])}
        </ol>
      </div>
      <p className="small">{c.readBodyKept}</p>
    </div>
  );

  // Where it lands: Monday to Sunday of this week (the board's 7-day strip), kept dates solid, a pending read's dashed.
  // The week the selected message (or the pending read) lands in: its first date from today on, else this week.
  const landing = (draft.length ? draft.map((x) => x.date) : (selected?.dates ?? []).filter((d) => d.status !== "cancelled").map((d) => d.date)).filter((d) => d >= plan.window.today).sort();
  const monday = landsStart(landing, plan.now);
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const fromSel = new Set(selected?.dates.map((d) => d.id) ?? []);
  const lands = desk && (
    <section className="fi-lands" {...stamp.module("family-inbox-lands")} aria-labelledby="fi-lands-h">
      <div className="line" style={{ gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <h2 className="fw-hd" id="fi-lands-h">{c.landsTitle(dayMonth(monday, lang))}</h2>
        {draft.length > 0 && <span className="small"><b style={{ color: "var(--ink)" }}>{c.landsSuggested}</b> {c.landsSuggestedN(draft.length)}</span>}
      </div>
      <div className="fi-week">
        {week.map((d) => {
          const kept = plan.all.filter((x) => x.status !== "cancelled" && x.date === d);
          const sug = draft.filter((x) => x.date === d);
          return (
            <div key={d} className={`fi-day${d === plan.window.today ? " today" : ""}`}>
              <span className="fi-day-h">{weekdayShort(d, lang)} {parseDay(d).getDate()}{d === plan.window.today ? ` · ${c.landsToday}` : ""}</span>
              {sug.map((x) => (
                <span key={x.id} className="fi-chip new" data-state="suggested"><b dir="auto">{shortLabel(x.title, 18)}</b><small>{x.time ? `${x.time} · ` : ""}{c.landsSuggested}</small></span>
              ))}
              {kept.map((x) => {
                const st = fortnightState(x, plan.clash.get(x.id));
                return (
                  <button key={x.id} type="button" className={`fi-chip${!pending && fromSel.has(x.id) ? " sel" : ""}`} data-state={st} onClick={() => onOpen(x.id)} aria-label={c.tokenLabel(x.title, `${whenLabel(x, lang)}, ${stateWord(st, c)}`)}>
                    <span className="line" style={{ gap: 6, alignItems: "center" }}>{x.holder ? <AdultAvatar adult={x.holder} id={identity} c={c} size="xs" /> : <StateMark state={st} />}{x.time && <small>{x.time}</small>}</span>
                    <b dir="auto">{shortLabel(x.title, 22)}</b>
                    <small>{stateWord(st, c)}</small>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
      <span className="fi-legend"><span><i className="d" />{c.landsNew}</span><span><i />{c.landsPlanned}</span></span>
    </section>
  );

  /** The page's one add action. DS-Words "the first button is the only filled one": beside a held change's Apply, Add steps back to outline. */
  const add = (
    <div className="fi-add">
      <button type="button" className={pending || held ? "btn ghost" : "btn primary"} onClick={onAddMessage} {...(pending ? {} : stamp.primary("add"))}>{c.addMessage}</button>
      <button type="button" className="ds-link" onClick={onAddDate}>{c.addDate}</button>
    </div>
  );
  // Who does what: today's dates, then the next ones, three in all, each with the adult who has it.
  const open = plan.all.filter((d) => d.status === "open" && d.date >= plan.window.today).sort((a, b) => `${a.date} ${a.time ?? ""}`.localeCompare(`${b.date} ${b.time ?? ""}`));
  const todays = open.filter((d) => d.date === plan.window.today);
  const next = [...todays, ...open.filter((d) => d.date !== plan.window.today).slice(0, Math.max(0, 3 - todays.length))];
  const morning = plan.now.getHours() < 12;
  const tonight = plan.now.getHours() * 60 + plan.now.getMinutes() >= eveningTime().split(":").reduce((h, m) => h * 60 + Number(m), 0);
  const briefing = tonight ? (lang === "he" ? "לקראת מחר" : "Ready for tomorrow")
    : morning ? (lang === "he" ? "הבוקר במשפחה" : "Your morning brief") : c.relDay(0);
  const today = (
    <div className="fi-today on-night" data-testid="family-inbox-today">
      <h2 className="fi-today-h">{groups.length === 0 ? c.inboxEmpty : todays.length > 0 || tonight ? briefing : c.todayNone}</h2>
      {!pending && !held && <FamilyDecision plan={plan} c={c} lang={lang} onOpen={onOpen} onAsk={onAsk} />}
      {!pending && add}
      {next.length > 0 && (
        <ol className="fi-who-rows">
          {next.map((d) => {
            const st = fortnightState(d, plan.clash.get(d.id));
            return (
              <li key={d.id}>
                <button type="button" onClick={() => onOpen(d.id)} aria-label={c.tokenLabel(d.title, `${whenLabel(d, lang)}, ${stateWord(st, c)}`)}>
                  <span className="d"><small>{d.date === plan.window.today ? c.relDay(0) : weekdayShort(d.date, lang)}</small><b>{parseDay(d.date).getDate()}</b></span>
                  <span className="t"><b dir="auto">{d.title}</b>{d.time && <span>{d.time}</span>}</span>
                  <span className="w">{d.holder ? <AdultAvatar adult={d.holder} id={identity} c={c} size="sm" /> : <StateMark state={st} />}<bdi>{d.holder ? coveredLine(d, plan, c) : stateWord(st, c)}</bdi></span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );

  const main = (
    <section className="fp-col fi-main" {...stamp.module("family-inbox-items")} aria-labelledby="fi-title">
      {pending}
      {today}
      {!pending && <CalendarCheck key={plan.me.uid} plan={plan} lang={lang} onOpen={onOpen} />}
      {/* The one decision waiting (a newer message moved a date) leads; what was read follows. */}
      {!pending && held && (
        <div className="fi-read held">
          <h2 className="fi-head">{c.heldKicker((held.version ?? 1) + 1)}</h2>
          <HeldChangeCard item={held} plan={plan} lang={lang} c={c} onAsk={onAsk} desk={desk} nested />
        </div>
      )}
      {!pending && readCard}
      {lands}
    </section>
  );

  const sources = (
    <div className="fi-rail-card">
      <h2 className="fw-hd" id="fi-list-h">{c.railInbox}</h2>
      {groups.length > 0 && (
        <ul className="fi-list">
          {groups.map((g) => {
            const via = viaOf(g);
            return (
              <li key={g.id}>
                <button type="button" className="fi-src" aria-pressed={!pending && selected?.id === g.id} onClick={() => setPicked(g.id)} data-testid="family-inbox-source">
                  <span className="ic" aria-hidden="true"><Icon name={via === "hand" ? "edit" : via === "shared" ? "share" : "description"} size={18} /></span>
                  <span style={{ minWidth: 0 }}>
                    <b>{via === "hand" ? c.inboxByHand : via === "shared" ? c.mediumShared : c.mediumPasted}</b>
                    {via !== "hand" && <span className="s">{momentLabel(g.createdAt, lang)}</span>}
                    <span className="o">{outcome(g)}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {!desk && groups.length === 0 && <p className="fi-sub">{c.readLead}</p>}
      <p className="fi-sub">{c.railFoot}</p>
    </div>
  );

  const requests = <RequestsCard plan={plan} lang={lang} c={c} onOpen={onOpen} onCalendar={onCalendar} fold={!desk} />;

  const adults = plan.roster.adults.filter((a) => a.role !== "carer");
  const eveningCard = (
    <div className="fi-brief" data-testid="family-inbox-evening" aria-labelledby="fi-brief-h">
      <h2 className="fw-hd" id="fi-brief-h">{c.briefingPreview(eveningTime())}</h2>
      {pending
        ? <p className="fi-brief-t">{c.briefingPending}</p>
        : evening.map((l, i) => <p key={i} className="fi-brief-t" dir="auto">{l}</p>)}
      <p className="fi-brief-r">{c.briefingRule}</p>
    </div>
  );
  const usualList = (
    <>
      <ul className="fi-usual">
        {adults.map((a) => (
          <li key={a.uid}>
            <span className="line" style={{ gap: 8, alignItems: "center" }}><AdultAvatar adult={a} id={identity} c={c} size="xs" /><b><bdi>{adultLabel(a, plan.me.uid, c)}</bdi></b></span>
            <UsualWeek plan={plan} adult={a} c={c} compact />
          </li>
        ))}
      </ul>
      <p className="small">{c.usualRail}</p>
    </>
  );
  /** The way in, what is on its way and tonight's line: the rail on the desk, below the read on the phone. */
  const way = (
    <section className="fp-col fi-way" {...stamp.module("family-inbox-list")} aria-labelledby="fi-list-h">
      {sources}
      {desk ? <>{requests}{eveningCard}</> : <>{eveningCard}{requests}</>}
    </section>
  );
  /** The quiet foot: the usual weeks a parent entered, and what Arbor never does. */
  const foot = (
    <section className="fi-foot" {...stamp.module("family-inbox-rail")} aria-labelledby="fi-usual-h">
      <div className="fi-rail-card">
        <FoldCard fold={!desk} title={c.usualTitle} titleId="fi-usual-h" sub={c.usualSub}>{usualList}</FoldCard>
      </div>
      <div className="fi-rail-card" aria-labelledby="fi-never-h">
        <FoldCard fold={!desk} title={c.neverTitle} titleId="fi-never-h">
        <ul className="fi-never">
          {c.never.map((n) => <li key={n}>{n}</li>)}
        </ul>
        <p className="small">{c.everyTick}</p>
        <h3 className="h3" id="fi-saved-h">{c.timeSavedTitle}</h3>
        {askedThisWeek && saved === null ? <p className="small" role="status">{c.timeSavedThanks}</p> : (
          <>
            <div className="fi-saved" role="group" aria-labelledby="fi-saved-h">
              {BUCKETS.map((b) => (
                <button key={b} type="button" aria-pressed={saved === b} disabled={saved !== null} onClick={() => tap(b)}>{c.timeSavedBuckets[b]}</button>
              ))}
            </div>
            <p className="small" role={saved ? "status" : undefined}>{saved ? c.timeSavedThanks : c.timeSavedNote}</p>
          </>
        )}
        </FoldCard>
      </div>
    </section>
  );

  const header = <FamilyHead title={c.homeTitle} titleId="fi-title" lead={desk ? c.readLead : undefined} tabs={tabs} />;

  if (!desk) {
    return (
      <div className="fp-col fam-page">
        {header}
        {main}
        {way}
        {foot}
      </div>
    );
  }
  return (
    <>
      {header}
      <div className="fw-page">
        <div className="fp-col fw-main">
          {main}
          {foot}
        </div>
        <aside className="fw-rail">{way}</aside>
      </div>
    </>
  );
}

/** One item Arbor read: its number, kind label, title and when, who has it and its state (the line, on the phone). */
function Item({ n, item, plan, lang, c, onOpen, onAsk, identity, quote }: { n: number; item: FamilyPlanDate; plan: FamilyPlanApi; lang: Lang; c: FamilyPlanCopy; onOpen: (id: string) => void; onAsk: (id: string) => void; identity: AdultIdentity; quote: boolean }) {
  const kind = itemKindLabel(item);
  const state = fortnightState(item, plan.clash.get(item.id));
  const row = { item, state, ...(plan.clash.get(item.id) ? { clash: plan.clash.get(item.id)! } : {}) };
  const who = state === "covered" || state === "done" ? coveredLine(item, plan, c) : reasonLine(row, plan, c);
  const askable = item.status === "open" && (state === "none" || state === "clash");
  return (
    <li className="fi-item" data-kind={kind} data-state={state}>
      <span className="nx-n" aria-hidden="true">{n}</span>
      <span className="w">
        {/* The title's target covers the row; a date nobody has yet carries its one action on top. */}
        <button type="button" className="fi-title" onClick={() => onOpen(item.id)} aria-label={`${c.openDate}: ${item.title}`}><b dir="auto">{item.title}</b></button>
        <span className="m"><span className="k">{c.kindLabel[kind]}</span><span>{item.kind === "deadline" ? c.dueOn(whenLabel(item, lang)) : whenLabel(item, lang)}{kind === "pay" ? ` · ${c.payNote}` : ""}</span></span>
        {(quote || !item.sourceLineNo) && item.sourceLine && <q dir="auto" className="fi-q">{item.sourceLine}</q>}
        {!quote && item.sourceLineNo && item.sourceLine && <span className="fp-visually-hidden">{item.sourceLine}</span>}
      </span>
      <span className="st">
        <span className="line" style={{ gap: 6, alignItems: "center" }}>
          {item.holder ? <AdultAvatar adult={item.holder} id={identity} c={c} size="xs" /> : <StateMark state={state} />}
          <span className="small fi-st" data-state={state} style={{ fontWeight: 600 }}>{stateWord(state, c)}</span>
        </span>
        <bdi className="small fi-who">{who}</bdi>
      </span>
      {askable
        ? <button type="button" className="btn ghost sm fi-act" onClick={() => onAsk(item.id)} aria-label={`${c.whoTakes} ${c.tokenLabel(item.title, whenLabel(item, lang))}`}>{c.whoTakes}</button>
        : <Icon name="chevron_right" size={20} className="fi-go rtl:-scale-x-100" />}
    </li>
  );
}
