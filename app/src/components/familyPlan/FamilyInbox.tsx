import React, { useMemo, useState } from "react";
import type { Composition } from "../../design/useComposition";
import type { FamilyPlanApi } from "../../hooks/useFamilyPlan";
import { track } from "../../lib/analytics";
import { itemKindLabel } from "../../lib/familyPlan/kindLabel";
import { addDays, dayKey, isSharedMessageId, type FamilyPlanDate } from "../../lib/familyPlan/model";
import { REMINDER_HOUR, fortnightState } from "../../lib/familyPlan/week";
import { Icon } from "../ui/Icon";
import { ThreadLine } from "./ReviewSheet";
import type { FamilyPlanCopy } from "./familyPlanCopy";
import { momentLabel, whenLabel, type Lang } from "./format";
import { messageGroups, type MessageGroup } from "./PlanSections";
import { StateMark, coveredLine, reasonLine, stateWord } from "./weekParts";

/** The one device key the weekly time-saved tap keeps: the week id it was asked in (no names, no text). */
export const TIME_SAVED_WEEK_KEY = "arbor.familyPlan.timeSavedAskedWeek";
export type TimeSavedBucket = "0" | "15" | "30" | "60";
const BUCKETS: readonly TimeSavedBucket[] = ["0", "15", "30", "60"];

/** The week id the time-saved tap belongs to: that week's Monday (YYYY-MM-DD). */
export function weekId(now: Date): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return dayKey(d);
}

const readWeek = (): string | null => {
  try { return typeof window === "undefined" ? null : window.localStorage.getItem(TIME_SAVED_WEEK_KEY); } catch { return null; }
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
 * H05 — the family inbox (AB-Family-D / AB-Family-Phone), on the existing
 * Family plan v1 data: what came in (each pasted message, newest first, and
 * the dates added by hand), what Arbor read from the selected one (each item
 * with its kind label, its line, who has it and its state; a thing to bring
 * rides its date), the evening line, and what Arbor never does with the
 * weekly time-saved tap. Paste and H26's share to Arbor are the ways in
 * (photos and forwarding follow, D4); kind labels are
 * derived on the device (lib/familyPlan/kindLabel), never by a new prompt.
 */
export function FamilyInbox({ plan, lang, c, composition, onOpen, onAddMessage }: {
  plan: FamilyPlanApi; lang: Lang; c: FamilyPlanCopy; composition: Composition;
  onOpen: (id: string) => void; onAddMessage: () => void;
}) {
  const desk = composition === "desk";
  const groups = useMemo(() => messageGroups(plan.all), [plan.all]);
  const [picked, setPicked] = useState<string | null>(null);
  const selected = groups.find((g) => g.id === picked) ?? groups[0] ?? null;
  const [saved, setSaved] = useState<TimeSavedBucket | null>(null);
  const thisWeek = weekId(plan.now);
  const askedThisWeek = saved !== null || readWeek() === thisWeek;
  const tap = (bucket: TimeSavedBucket) => {
    setSaved(bucket);
    try { window.localStorage.setItem(TIME_SAVED_WEEK_KEY, thisWeek); } catch { /* private mode */ }
    track("family_plan_time_saved", { bucket });
  };
  const status = (g: MessageGroup) => {
    const open = g.dates.filter((d) => d.status === "open");
    const need = open.filter((d) => fortnightState(d, plan.clash.get(d.id)) !== "covered").length;
    return c.inboxStatus(g.dates.length, need);
  };
  const evening = eveningLine(plan, c);

  return (
    <div className={desk ? "g12" : "fp-col"} style={{ rowGap: 20, gap: desk ? undefined : 16 }}>
      <section className={desk ? "x4 fp-col" : "fp-col"} style={{ gap: 12 }} data-module="family-inbox-list" aria-labelledby="fi-title">
        <span className="kicker">{c.crumb(c.views.inbox)}</span>
        <h1 className="hero" id="fi-title" style={desk ? { fontSize: 36, lineHeight: 1.06 } : { fontSize: 26, lineHeight: 1.1 }}>{c.inboxTitle}</h1>
        <p className="small" style={{ maxWidth: 460 }}>{c.inboxLead}</p>
        <button type="button" className={desk ? "btn primary sm" : "btn primary block"} style={{ minHeight: 48, alignSelf: desk ? "flex-start" : undefined }} onClick={onAddMessage} data-primary-move="family-plan-add-message">
          <Icon name="description" size={16} />{c.addMessage}
        </button>
        <h2 className="h3" style={{ fontSize: 17, marginBlockStart: 6 }}>{c.inboxListTitle}</h2>
        {groups.length === 0 ? <p className="small">{c.inboxEmpty}</p> : (
          <ul className="fi-list">
            {groups.map((g) => (
              <li key={g.id}>
                <button type="button" className="fi-src" aria-pressed={selected?.id === g.id} onClick={() => setPicked(g.id)} data-testid="family-inbox-source">
                  <span className="ic" aria-hidden="true"><Icon name={g.byHand ? "edit" : isSharedMessageId(g.id) ? "share" : "description"} size={18} /></span>
                  <span>
                    {/* H26: a message shared from a chat app says so. */}
                    <b>{g.byHand ? c.inboxByHand : isSharedMessageId(g.id) ? c.inboxShared(momentLabel(g.createdAt, lang)) : c.inboxPasted(momentLabel(g.createdAt, lang))}</b>
                    <span className="s">{status(g)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="small">{c.inboxFoot}</p>
      </section>

      <section className={desk ? "x8 vt" : "vt"} data-module="family-inbox-items" aria-labelledby="fi-items-h">
        <div className="vh">
          <h2 className="h3" id="fi-items-h">{c.itemsTitle}</h2>
          <span className="small">{c.itemsSub}</span>
        </div>
        {!selected ? <p className="small">{c.itemsEmpty}</p> : (
          <ol className="fp-lines" aria-label={c.itemsTitle}>
            {selected.dates.flatMap((d, i) => [
              <Item key={d.id} n={i + 1} item={d} plan={plan} lang={lang} c={c} onOpen={onOpen} />,
              ...(d.prep ?? []).map((p) => (
                <li key={`${d.id}:${p.id}`} className="fi-item prep">
                  <span className="nx-n" aria-hidden="true" style={{ background: "var(--ink-soft)" }}>·</span>
                  <span className="k">{c.kindLabel.bring}</span>
                  <span className="w"><b dir="auto">{p.text}</b><span>{c.bringNote} · <bdi>{d.title}</bdi></span></span>
                  <span className="st" />
                </li>
              )),
            ])}
          </ol>
        )}
      </section>

      <section className={desk ? "x6 vt" : "vt"} data-module="family-inbox-briefing" aria-labelledby="fi-brief-h">
        <div className="vh">
          <h2 className="h3" id="fi-brief-h">{c.briefingTitle}</h2>
          <span className="small">{c.briefingLabel} · {String(REMINDER_HOUR).padStart(2, "0")}:00</span>
        </div>
        <div className="fi-brief" data-testid="family-inbox-evening">
          {evening.map((l, i) => <p key={i} dir="auto" style={{ margin: 0 }}>{l}</p>)}
        </div>
        <p className="small">{c.briefingRule}</p>
      </section>

      <section className={desk ? "x6 vt" : "vt"} data-module="family-inbox-promises" aria-labelledby="fi-never-h">
        <div className="vh"><h2 className="h3" id="fi-never-h">{c.neverTitle}</h2></div>
        <ul className="fi-never">
          {c.never.map((n) => <li key={n}><Icon name="block" size={18} /><span>{n}</span></li>)}
        </ul>
        <p className="small">{c.everyTick}</p>
        <h3 className="h3" id="fi-saved-h" style={{ fontSize: 15, marginBlockStart: 8 }}>{c.timeSavedTitle}</h3>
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
      </section>
    </div>
  );
}

/** One item Arbor read: its number, kind label, title and when, its line, who has it and its state. */
function Item({ n, item, plan, lang, c, onOpen }: { n: number; item: FamilyPlanDate; plan: FamilyPlanApi; lang: Lang; c: FamilyPlanCopy; onOpen: (id: string) => void }) {
  const kind = itemKindLabel(item);
  const state = fortnightState(item, plan.clash.get(item.id));
  const row = { item, state, ...(plan.clash.get(item.id) ? { clash: plan.clash.get(item.id)! } : {}) };
  const who = state === "covered" || state === "done" ? coveredLine(item, plan, c) : reasonLine(row, plan, c);
  return (
    <li className="fi-item" data-kind={kind}>
      <span className="nx-n" aria-hidden="true">{n}</span>
      <span className="k">{c.kindLabel[kind]}</span>
      <span className="w">
        <b dir="auto">{item.title}</b>
        <span>{item.kind === "deadline" ? c.dueOn(whenLabel(item, lang)) : whenLabel(item, lang)}{kind === "pay" ? ` · ${c.payNote}` : ""}</span>
        {item.sourceLine && <ThreadLine n={item.sourceLineNo} line={item.sourceLine} quote={item.sourceLine} />}
      </span>
      <span className="st">
        <span className="small line" style={{ gap: 6, alignItems: "center", fontWeight: 600, color: "var(--ink)" }}><StateMark state={state} />{stateWord(state, c)}</span>
        <bdi className="small">{who}</bdi>
        <button type="button" className="fw-open" onClick={() => onOpen(item.id)} aria-label={`${c.openDate}: ${item.title}`}>{c.openDate}</button>
      </span>
    </li>
  );
}

