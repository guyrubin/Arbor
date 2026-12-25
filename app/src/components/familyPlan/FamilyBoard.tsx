/**
 * V15 Lane B4 (VS-01/03, "Family coordination — Board"): `#/family-plan?view=board`.
 *
 * The family's dated commitments as a board, grouped by where each stands
 * (nobody yet · asked, waiting · someone has it · done) or by who has it (one
 * column per adult, then Nobody yet; `&by=person`). Each card is one stored
 * FamilyPlanDate — the same canonical row the inbox, Next two weeks and the
 * date sheet open — with its responsible adult, its state and its receipt.
 * A clash is shown only where the existing clash rule finds one.
 *
 * Selecting a card is an address (`&date=<id>`), never a write: Back returns to
 * the exact board. The selected-commitment inspector (desk rail; on the phone
 * the card expands into it with an up path) shows what it is, who, when, the
 * recorded path (added → asked → someone has it → done, "not recorded" where
 * the row holds nothing), the message line and its history, and only the
 * owner actions the plan already has (take, withdraw the ask, ask someone,
 * mark done; Undo is the plan's own receipt). It connects to approved Learn
 * reads and to Ask Arbor with the date prefilled (never sent).
 */
import React from "react";
import { ScheduleCheck } from "./ScheduleCheck";
import { DepartureCheck } from "./DepartureCheck";
import type { FamilyPlanApi } from "../../hooks/useFamilyPlan";
import { routeHash } from "../../lib/routes";
import { boardColumns, boardCounts, boardScope, boardSelection, commitmentSteps, BOARD_STATUSES, type BoardCard, type BoardColumn, type BoardGrouping, type BoardStatus } from "../../lib/familyPlan/board";
import { dayKey, stateOf, type FamilyPlanDate } from "../../lib/familyPlan/model";
import { clashes } from "../../lib/familyPlan/week";
import { learnCardById } from "../../learn/learnCards";
import { Icon } from "../ui/Icon";
import { AskLines, StateChip, historyLine } from "./DateSheet";
import { ThreadLine } from "./ReviewSheet";
import type { FamilyPlanCopy } from "./familyPlanCopy";
import type { FamilyStamps } from "./familyPlanPrimary";
import { boardCopy } from "./boardCopy";
import { adultLabel, dayNum, daysFrom, momentLabel, rangeLabel, weekdayShort, whenLabel, type Lang } from "./format";
import { StateMark, kindIcon, stateWord } from "./weekParts";
import { AdultAvatar, type AdultIdentity } from "./adultTone";
import { dateChildNames, type PlanKid } from "./dateChildren";
import { FamilyHead } from "./FamilyHead";
import "./familyBoard.css";

/** Approved Learn reads about sharing the family's logistics, opened only when live (learnCardById re-checks the release window). */
export const BOARD_LEARN_IDS = ["mental-load", "parents-disagree"] as const;

export interface FamilyBoardProps {
  plan: FamilyPlanApi;
  lang: Lang;
  c: FamilyPlanCopy;
  kids: readonly PlanKid[];
  identity: AdultIdentity;
  stamp: FamilyStamps;
  desk: boolean;
  by: BoardGrouping;
  /** `&date=` from the address: the selected commitment. */
  selectedId: string | null;
  onOpen: (id: string) => void;
  onAsk: (id: string) => void;
  onAddMessage: () => void;
  onAddDate: () => void;
  onAskArbor: (prompt: string) => void;
  onLearn: (cardId: string) => void;
  /** The view switch, placed in the head. */
  tabs?: React.ReactNode;
}

/** The board's own address: grouping and selection only (browsing changes the address, nothing else). */
export const boardHref = (by: BoardGrouping, date?: string | null) =>
  `#${routeHash("family-plan", { view: "board", by: by === "person" ? "person" : null, date: date ?? null })}`;

const stateOrder: Record<BoardStatus, "none" | "asked" | "covered" | "done"> = { none: "none", asked: "asked", has: "covered", done: "done" };

export function FamilyBoard(props: FamilyBoardProps) {
  const { plan, lang, c, desk, by, selectedId, stamp, onAddMessage, onAddDate, tabs } = props;
  const b = boardCopy[lang];
  const items = boardScope(plan.all, plan.window.days[0]);
  const columns = boardColumns(items, plan.roster.adults, by);
  const counts = boardCounts(items);
  const selected = boardSelection(items, selectedId);
  const cl = clashes(items);
  const needsSomeone = !!selected && selected.status === "open" && stateOf(selected) === "none";
  const last = items.length ? items[items.length - 1].date : plan.window.days[0];
  const range = rangeLabel(plan.window.days[0], last < plan.window.days[0] ? plan.window.days[0] : last, lang, c, true);
  // Phone: a card opens the inspector in place (compact → expanded), with the up path back to the board.
  const phoneInspect = !desk && !!selectedId && !!selected;
  const phoneRef = React.useRef<HTMLElement>(null);
  // Opening a card on the phone keeps the board's scroll position; bring the
  // inspector's top (the way back and the title) into view and move focus to it.
  React.useEffect(() => {
    const el = phoneRef.current;
    if (!phoneInspect || !el) return;
    el.scrollIntoView?.({ block: "start" });
    el.querySelector<HTMLElement>("#fb-sel-title")?.focus({ preventScroll: true });
  }, [phoneInspect, selectedId]);

  const header = (
    <FamilyHead kicker={b.crumb(range)} titleId="fb-title" title={<>{b.titleA} <i>{b.titleEm}</i></>} lead={desk ? b.lead : undefined} tabs={tabs}
      end={items.length > 0 ? (
        <button type="button" className={`btn ${needsSomeone ? "ghost" : "primary"} sm fb-add`} onClick={onAddMessage} {...(needsSomeone ? {} : stamp.primary("add"))}>
          <Icon name="description" size={16} />{c.addMessage}
        </button>
      ) : null} />
  );

  if (items.length === 0) {
    return (
      <section className="fb" {...stamp.module("family-board")} aria-labelledby="fb-title" data-testid="family-board" data-by={by}>
        {header}
        <div className="fb-empty" data-testid="family-board-empty">
          <div className="fb-empty-art" aria-hidden="true">{BOARD_STATUSES.map((s) => <span key={s} className={`fb-empty-col s-${s}`}><i /><i /></span>)}</div>
          <h2 className="h3">{b.emptyTitle}</h2>
          <p className="small">{b.emptyBody}</p>
          <div className="fp-actions">
            <button type="button" className="btn primary sm" onClick={onAddMessage} {...stamp.primary("add")}><Icon name="description" size={16} />{c.addMessage}</button>
            <button type="button" className="btn ghost sm" onClick={onAddDate}>{b.addByHand}</button>
          </div>
        </div>
      </section>
    );
  }

  if (phoneInspect) {
    return (
      <section ref={phoneRef} className="fb fb-phone-inspect" aria-labelledby="fb-sel-title" data-testid="family-board" data-by={by}>
        {tabs}
        <a className="fb-up" href={boardHref(by)} data-testid="family-board-up"><Icon name="arrow_back" size={18} className="rtl:-scale-x-100" />{b.backToBoard}</a>
        <div className="fb-panel" {...stamp.module("family-board-selected")}>
          <Inspector {...props} item={selected!} clashOf={cl} isPrimary={needsSomeone} />
        </div>
      </section>
    );
  }

  return (
    <div className="fb-wrap" data-testid="family-board" data-by={by}>
    {header}
    <div className="fb-page">
      <section className="fp-col fb-main" style={{ gap: 14 }} {...stamp.module("family-board")} aria-labelledby="fb-title">
        {!desk && <p className="small fb-lead">{b.lead}</p>}
        <div className="fb-tools">
          <div className="fp-views fb-group" role="group" aria-label={b.groupLabel} data-testid="family-board-group">
            {(["status", "person"] as const).map((g) => (
              <a key={g} href={boardHref(g, selectedId)} aria-current={by === g ? "true" : undefined} className={by === g ? "on" : undefined}>
                <Icon name={g === "status" ? "flag" : "group"} size={16} />{g === "status" ? b.byStatus : b.byPerson}
              </a>
            ))}
          </div>
          <Strip counts={counts} b={b} />
        </div>
        <div className={`fb-board ${by}`} style={{ ["--fb-cols" as string]: String(columns.length) }} role="list" aria-label={by === "status" ? b.byStatus : b.byPerson}>
          {columns.map((col) => <Column key={col.key} col={col} {...props} selected={selected} />)}
        </div>
        <p className="small fb-scope">{b.scopeNote}</p>
      </section>
      {desk && (
        <aside className="fb-rail" aria-labelledby="fb-sel-h" {...stamp.module("family-board-selected")}>
          <h2 className="fp-visually-hidden" id="fb-sel-h">{b.inspector}</h2>
          <div className="fb-panel" data-testid="family-board-selected" key={selected?.id ?? "none"}>
            {selected ? <Inspector {...props} item={selected} clashOf={cl} isPrimary={needsSomeone} /> : <p className="small">{b.noneSelected}</p>}
          </div>
        </aside>
      )}
    </div>
    </div>
  );
}

/** The four counts as one proportional bar (purposeful geometry) with the same numbers in words beside it. */
function Strip({ counts, b }: { counts: Record<BoardStatus, number>; b: (typeof boardCopy)["en"] }) {
  const total = BOARD_STATUSES.reduce((n, s) => n + counts[s], 0) || 1;
  return (
    <div className="fb-strip" data-testid="family-board-strip">
      <div className="fb-bar" role="img" aria-label={`${b.stripLabel}: ${b.stripLine(counts.none, counts.asked, counts.has, counts.done)}`}>
        {BOARD_STATUSES.filter((s) => counts[s] > 0).map((s) => <span key={s} className={`s-${s}`} style={{ flexGrow: counts[s], flexBasis: `${(counts[s] / total) * 100}%` }} />)}
      </div>
      <ul className="fb-strip-n" aria-hidden="true">
        {BOARD_STATUSES.map((s) => (
          <li key={s}><StateMark state={stateOrder[s]} /><b>{counts[s]}</b>{b.col[s]}</li>
        ))}
      </ul>
    </div>
  );
}

function Column({ col, plan, lang, c, by, identity, selected, kids }: FamilyBoardProps & { col: BoardColumn; selected: FamilyPlanDate | null }) {
  const b = boardCopy[lang];
  const title = col.kind === "status" ? b.col[col.status!] : col.kind === "nobody" ? b.nobodyCol : adultLabel(col.adult, plan.me.uid, c);
  const hint = col.kind === "status" ? b.colHint[col.status!] : col.kind === "nobody" ? b.nobodyHint : b.adultHint(col.cards.length);
  const empty = col.kind === "status" ? b.colEmpty[col.status!] : col.kind === "nobody" ? b.colEmpty.nobody : b.colEmpty.adult;
  const mark = col.kind === "status" ? stateOrder[col.status!] : col.kind === "nobody" ? "none" : null;
  return (
    <section className={`fb-col k-${col.kind}${col.status ? ` s-${col.status}` : ""}`} role="listitem" aria-labelledby={`fb-col-${col.key}`} data-col={col.key}>
      <header className="fb-col-h">
        {mark ? <StateMark state={mark} /> : <AdultAvatar adult={col.adult!} id={identity} c={c} size="xs" />}
        <span className="fb-col-t">
          <b id={`fb-col-${col.key}`}><bdi>{title}</bdi></b>
          <small>{hint}</small>
        </span>
        <span className="fb-col-n" aria-label={b.datesN(col.cards.length)}>{col.cards.length}</span>
      </header>
      {col.cards.length === 0 ? <p className="fb-col-empty">{empty}</p> : (
        <ol className="fb-cards">
          {col.cards.map((card) => <li key={`${col.key}-${card.item.id}`}><Card card={card} plan={plan} lang={lang} c={c} by={by} kids={kids} identity={identity} on={selected?.id === card.item.id} showWho={col.kind === "status"} /></li>)}
        </ol>
      )}
    </section>
  );
}

/** Whose the card is (the holder, else the adult asked), for the card's footer. */
const responsible = (item: FamilyPlanDate) => item.holder ?? (item.request?.status === "asked" ? { uid: item.request.toUid, email: item.request.toEmail ?? null } : null);

/** The receipt a card carries: the moment its state was recorded. */
function receiptLine(item: FamilyPlanDate, lang: Lang, b: (typeof boardCopy)["en"]): string {
  const steps = commitmentSteps(item);
  const s = Object.fromEntries(steps.map((x) => [x.key, x]));
  if (item.status === "done") return s.done.at ? b.doneOn(momentLabel(s.done.at, lang)) : b.doneNoTime;
  if (s.accepted.at) return s.accepted.how === "took" ? b.tookOn(momentLabel(s.accepted.at, lang)) : b.yesOn(momentLabel(s.accepted.at, lang));
  if (item.request?.status === "asked" && s.asked.at) return b.askedOn(momentLabel(s.asked.at, lang));
  return "";
}

function Card({ card, plan, lang, c, by, kids, identity, on, showWho }: { card: BoardCard; plan: FamilyPlanApi; lang: Lang; c: FamilyPlanCopy; by: BoardGrouping; kids: readonly PlanKid[]; identity: AdultIdentity; on: boolean; showWho: boolean }) {
  const b = boardCopy[lang];
  const { item } = card;
  const state = card.askedHere ? "asked" : card.state;
  const who = responsible(item);
  const forWho = dateChildNames(item, kids, lang);
  const receipt = card.askedHere ? b.askedHere : receiptLine(item, lang, b);
  const prepLeft = (item.prep ?? []).filter((p) => !p.done).length;
  const today = dayKey(plan.now);
  return (
    <a className="fb-card" href={boardHref(by, item.id)} aria-current={on ? "true" : undefined} data-state={state} data-testid="family-board-card" data-date={item.id}
      aria-label={c.tokenLabel(item.title, `${whenLabel(item, lang)}, ${stateWord(state, c)}`)}>
      <span className={`fb-day${item.date === today ? " today" : ""}`} aria-hidden="true">
        <small>{weekdayShort(item.date, lang)}</small><b>{dayNum(item.date)}</b>
      </span>
      <span className="fb-card-b">
        <span className="fb-card-k" aria-hidden="true"><Icon name={kindIcon(item)} size={14} />{b.kindShort[item.kind]}{item.time ? <b>{item.time}</b> : null}</span>
        <b className="fb-card-t" dir="auto">{item.title}</b>
        {forWho && <span className="fb-card-for"><bdi>{c.forChild(forWho)}</bdi></span>}
        <span className="fb-card-f">
          {showWho && (who ? <span className="fb-who"><AdultAvatar adult={who} id={identity} c={c} size="xs" /><bdi>{adultLabel(who, plan.me.uid, c)}</bdi></span> : <span className="fb-who none"><span className="fw-q-av" aria-hidden="true">?</span>{c.nobodyYet}</span>)}
          {(!showWho || state === "clash") && <span className="fb-st"><StateMark state={state} />{stateWord(state, c)}</span>}
        </span>
        {(receipt || card.clash || item.pendingChange || prepLeft > 0) && (
          <span className="fb-card-x">
            {receipt && <span className="fb-rc"><Icon name={item.status === "done" ? "flag" : state === "asked" ? "upload" : "check"} size={12} />{receipt}</span>}
            {card.clash && <span className="fb-flag clash"><Icon name="warning" size={12} />{b.clashChip}</span>}
            {item.pendingChange && <span className="fb-flag change"><Icon name="sync_problem" size={12} />{b.changeWaiting}</span>}
            {prepLeft > 0 && <span className="fb-flag prep">{b.prepLeft(prepLeft)}</span>}
          </span>
        )}
      </span>
    </a>
  );
}

/** The selected commitment: what, who, when, its recorded path, the line it came from, connections and the existing owner actions. */
function Inspector({ item, plan, lang, c, kids, identity, stamp, isPrimary, clashOf, onOpen, onAsk, onAskArbor, onLearn }: FamilyBoardProps & { item: FamilyPlanDate; isPrimary: boolean; clashOf: ReturnType<typeof clashes> }) {
  const b = boardCopy[lang];
  const state = item.status === "done" ? "done" : clashOf.get(item.id) ? "clash" : stateOf(item) === "has" ? "covered" : stateOf(item) === "asked" ? "asked" : "none";
  const open = item.status === "open";
  const s = stateOf(item);
  const steps = commitmentSteps(item);
  const forWho = dateChildNames(item, kids, lang);
  const who = responsible(item);
  const name = (uid: string | null) => (uid ? adultLabel(plan.roster.adults.find((a) => a.uid === uid) ?? (item.holder?.uid === uid ? item.holder : item.request?.toUid === uid ? { uid, email: item.request.toEmail ?? null } : { uid, email: null }), plan.me.uid, c) : "");
  const rel = open ? daysFrom(dayKey(plan.now), item.date) : null;
  const learn = BOARD_LEARN_IDS.map((id) => learnCardById(id, plan.now)).filter((x): x is NonNullable<typeof x> => !!x);
  const stand = stateWord(state, c).toLocaleLowerCase(lang === "he" ? "he" : "en");
  const standLine = who ? `${stand} (${adultLabel(who, plan.me.uid, c, true)})` : stand;
  const stepWhen = (at: string | null, fallback: string) => (at ? momentLabel(at, lang) : fallback);
  const stepSub = (k: (typeof steps)[number]) => {
    if (!k.who) return "";
    const mine = k.who === plan.me.uid;
    if (k.key === "asked") { const w = mine ? b.youWereAsked : b.askedWho(name(k.who)); return k.answer ? `${w} · ${b.answered[k.answer]}` : w; }
    if (k.key === "accepted") return k.how === "took" ? (mine ? b.youTook : b.tookIt(name(k.who))) : (mine ? b.youSaidYes : b.saidYes(name(k.who)));
    return mine ? b.byYou : b.byWho(name(k.who));
  };
  const reached = (k: (typeof steps)[number]) => !!k.at || (k.key === "accepted" && (s === "has" || item.status === "done")) || (k.key === "done" && item.status === "done");
  return (
    <div className="fp-col fb-insp" style={{ gap: 14 }} data-testid="family-board-inspector" data-date={item.id}>
      <div className="line between" style={{ alignItems: "center", gap: 8 }}>
        <StateChip state={state} c={c} />
        {rel !== null && Math.abs(rel) <= 7 && <span className="kicker" style={{ margin: 0 }}>{c.relDay(rel)}</span>}
      </div>
      <div className="line" style={{ gap: 14, alignItems: "center" }}>
        <div className={`fp-big ${s === "has" ? "has" : s === "none" ? "none" : ""}`} aria-hidden="true">
          <small>{weekdayShort(item.date, lang)}</small><b>{dayNum(item.date)}</b>{item.time && <span>{item.time}</span>}
        </div>
        <div className="fp-col" style={{ gap: 4, minWidth: 0 }}>
          <h2 className="fb-sel-t" id="fb-sel-title" tabIndex={-1} dir="auto">{item.title}</h2>
          <span className="small">{c.kinds[item.kind]} · {whenLabel(item, lang)}</span>
          {forWho && <span className="fw-for"><bdi>{c.forChild(forWho)}</bdi></span>}
        </div>
      </div>

      <section className="fb-sec" aria-labelledby="fb-who-h">
        <h3 className="fw-hd" id="fb-who-h">{b.whoTitle}</h3>
        <div className="fb-who-row">
          {item.holder ? <AdultAvatar adult={item.holder} id={identity} c={c} /> : <span className="fw-q-av" aria-hidden="true">?</span>}
          <b><bdi>{item.holder ? (item.holder.uid === plan.me.uid ? c.stateHasYou : c.hasIt(adultLabel(item.holder, plan.me.uid, c))) : c.nobodyYet}</bdi></b>
        </div>
        <AskLines item={item} plan={plan} lang={lang} c={c} />
      </section>

      {open && (
        <div className="fp-actions fb-acts" data-testid="family-board-actions">
          {s === "none" && <button type="button" className="btn primary sm grow" onClick={() => onAsk(item.id)} {...(isPrimary ? stamp.primary("who") : {})}>{c.whoTakes}</button>}
          {s === "none" && <button type="button" className="btn ghost sm" disabled={plan.busy} onClick={() => void plan.take(item.id)}>{c.takeButton}</button>}
          {s === "asked" && <button type="button" className="btn ghost sm" disabled={plan.busy} onClick={() => void plan.take(item.id)}>{c.takeButton}</button>}
          {s === "asked" && <button type="button" className="btn ghost sm" disabled={plan.busy} onClick={() => void plan.withdraw(item.id)} data-testid="family-plan-withdraw">{c.withdrawAsk}</button>}
          {s === "has" && <button type="button" className="btn ghost sm" disabled={plan.busy} onClick={() => void plan.done(item.id)}>{c.markDone}</button>}
          {s === "has" && <button type="button" className="btn ghost sm" onClick={() => onAsk(item.id)}>{c.askSomeone}</button>}
        </div>
      )}

      <section className="fb-sec" aria-labelledby="fb-path-h">
        <h3 className="fw-hd" id="fb-path-h">{b.pathTitle}</h3>
        <ol className="fb-path" data-testid="family-board-path">
          {steps.map((k) => {
            const isReached = reached(k);
            const fallback = k.key === "asked" && !item.request && isReached === false && (s === "has" || item.status === "done") ? b.noAsk : isReached ? b.notRecorded : b.notYet;
            return (
              <li key={k.key} className={isReached ? "on" : "off"} data-step={k.key} data-recorded={k.at ? "yes" : "no"}>
                <span className="fb-node" aria-hidden="true"><Icon name={k.key === "added" ? "description" : k.key === "asked" ? "upload" : k.key === "accepted" ? "check" : "flag"} size={14} /></span>
                <span className="fb-step"><b>{b.step[k.key]}</b><span>{stepWhen(k.at, fallback)}</span>{stepSub(k) && <small><bdi>{stepSub(k)}</bdi></small>}</span>
              </li>
            );
          })}
        </ol>
        {item.history.length > 0 && (
          <details className="fb-hist">
            <summary>{b.fullHistory(item.history.length)}</summary>
            <ol className="fp-hist">
              {item.history.map((h, i) => (
                <li key={`${h.at}-${i}`}><span><b dir="auto">{historyLine(h, item, c, lang, plan.me.uid, plan)}</b>{momentLabel(h.at, lang)}{h.version ? ` · ${c.versionLabel(h.version)}` : ""}</span></li>
              ))}
            </ol>
          </details>
        )}
      </section>

      {open && item.pendingChange && (
        <p className="small fb-change" data-testid="family-board-change"><Icon name="sync_problem" size={16} /><span><bdi>{b.changeLine(whenLabel({ date: item.pendingChange.date, time: item.pendingChange.time }, lang))}</bdi> <button type="button" className="ds-link" onClick={() => onOpen(item.id)}>{b.changeOpen}</button></span></p>
      )}

      {item.sourceLine && (
        <section className="fb-sec" aria-labelledby="fb-src-h">
          <h3 className="fw-hd" id="fb-src-h">{b.sourceTitle}</h3>
          <ThreadLine line={item.sourceLine} quote={item.sourceLine} />
        </section>
      )}


      {open && !item.pendingChange && item.time && <ScheduleCheck key={JSON.stringify([plan.me.uid, item.id, item.version, lang])} item={item} dates={plan.all} lang={lang} />}
      {open && !item.pendingChange && <DepartureCheck key={JSON.stringify([plan.me.uid, item.id, item.version, lang])} lang={lang} ask={onAskArbor} />}
      <section className="fb-sec fb-conn" aria-labelledby="fb-conn-h">
        <h3 className="fw-hd" id="fb-conn-h">{b.connectedTitle}</h3>
        <button type="button" className="fb-ask" onClick={() => onAskArbor(item.pendingChange ? (lang === "he" ? "יש שינוי שעדיין לא אושר. מה צריך לברר לפני שמחליטים על שעה ומי אחראי?" : "A change is awaiting review. What should we check before confirming the time and who is responsible?") : b.askPrompt(item.title, whenLabel(item, lang), standLine))} data-testid="family-board-ask">
          <Icon name="auto_awesome" size={18} />
          <span><b>{b.askArbor}</b><small>{b.askArborHint}</small></span>
        </button>
        {learn.map((card) => (
          <button key={card.id} type="button" className="fb-read" onClick={() => onLearn(card.id)} data-testid="family-board-learn" data-card={card.id}>
            <Icon name="menu_book" size={18} />
            <span><b dir="auto">{card.title[lang]}</b><small>{b.readMin(card.minutes)}</small></span>
            <Icon name="chevron_right" size={16} className="rtl:-scale-x-100" />
          </button>
        ))}
      </section>

      <button type="button" className="fb-open" onClick={() => onOpen(item.id)} data-testid="family-board-open">{b.openFull}<Icon name="chevron_right" size={16} className="rtl:-scale-x-100" /></button>
    </div>
  );
}
