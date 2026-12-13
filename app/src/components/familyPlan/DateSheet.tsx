import React, { useEffect, useState } from "react";
import { stateOf, type FamilyPlanDate, type FamilyPlanHistory } from "../../lib/familyPlan/model";
import type { FamilyPlanApi } from "../../hooks/useFamilyPlan";
import { Token } from "../../design/primitives";
import { Icon } from "../ui/Icon";
import { FpDialog } from "./FpDialog";
import { DateFields, ThreadLine } from "./ReviewSheet";
import type { FamilyPlanCopy } from "./familyPlanCopy";
import { adultInitial, adultLabel, dayNum, daysFrom, momentLabel, weekdayShort, whenLabel, type Lang } from "./format";
import { HeldChangeCard } from "./PlanChange";
import { dayKey } from "../../lib/familyPlan/model";
import VisitPlanSource from "../care/r2/VisitPlanSource";
import { fortnightState, type FortnightState } from "../../lib/familyPlan/week";

/** H06: the date's state as a chip: a shape, a word and (FAMILY-01) the state's colour. About the date and its adults, never the child. */
export function StateChip({ state, c }: { state: FortnightState; c: FamilyPlanCopy }) {
  const word = state === "covered" ? c.stateCovered : state === "asked" ? c.stateAskedShort : state === "clash" ? c.stateClash : state === "done" ? c.stateDoneShort : c.stateNone;
  return (
    <span className={`fp-state ${state}`} data-state={state}>
      <i aria-hidden="true" />{word.charAt(0).toLocaleUpperCase() + word.slice(1)}
    </span>
  );
}

/**
 * H06: the asked / declined / clash lines for one date. Asked is not
 * accepted: the line names who was asked and when, and the rule that it
 * still counts as open. A "not this one" names who said it and when.
 */
export function AskLines({ item, plan, lang, c }: { item: FamilyPlanDate; plan: FamilyPlanApi; lang: Lang; c: FamilyPlanCopy }) {
  const req = item.request;
  const clash = plan.clash?.get(item.id);
  const other = clash ? plan.all.find((d) => d.id === clash.otherId) : null;
  const clashWho = clash ? adultLabel(plan.roster.adults.find((a) => a.uid === clash.uid) ?? (item.holder?.uid === clash.uid ? item.holder : { uid: clash.uid, email: req?.toEmail ?? null }), plan.me.uid, c) : "";
  return (
    <>
      {other && <p className="small fp-clash" data-testid="family-plan-clash"><bdi>{c.clashWith(other.title, clashWho)}</bdi></p>}
      {item.status === "open" && req?.status === "asked" && (
        <div className="fp-col" style={{ gap: 4 }}>
          <b className="small" style={{ color: "var(--ink)" }}><bdi>{c.askedWaiting(adultLabel({ uid: req.toUid, email: req.toEmail }, plan.me.uid, c), momentLabel(req.askedAt, lang))}</bdi></b>
          <span className="small">{c.askedRule}</span>
        </div>
      )}
      {item.status === "open" && !item.holder && req?.status === "declined" && req.answeredAt && (
        <p className="small"><bdi>{c.declinedOpen(adultLabel({ uid: req.toUid, email: req.toEmail }, plan.me.uid, c), momentLabel(req.answeredAt, lang))}</bdi></p>
      )}
    </>
  );
}

/** Asked → Accepted → Done for one date (the adult's actions, never the child). */
export function YesSteps({ item, c, lang, meUid }: { item: FamilyPlanDate; c: FamilyPlanCopy; lang: Lang; meUid: string }) {
  const s = stateOf(item);
  const asked = !!item.request || s === "has";
  const accepted = s === "has";
  const done = item.status === "done";
  const holder = item.holder ? adultLabel(item.holder, meUid, c) : "";
  return (
    <div className={`nx-yes ${done ? "s2" : accepted ? "" : "s0"}`} role="list" aria-label={`${c.asked}, ${c.accepted}, ${c.done}`}>
      <div className="stp" role="listitem">
        <span className={`nd ${asked ? "on" : "off"}`} aria-hidden="true"><Icon name="upload" size={22} /></span>
        <b>{c.asked}</b>
        <span>{item.request ? momentLabel(item.request.askedAt, lang) : asked ? "" : c.askedNone}</span>
      </div>
      <div className="stp" role="listitem">
        <span className={`nd ${accepted ? "on" : "off"}`} aria-hidden="true"><Icon name="check" size={22} /></span>
        <b>{c.accepted}</b>
        <span dir="auto">{accepted ? `${holder} · ${c.versionLabel(item.version)}` : c.noAnswer}</span>
      </div>
      <div className="stp" role="listitem">
        <span className={`nd ${done ? "on" : "off"}`} aria-hidden="true"><Icon name="flag" size={22} /></span>
        <b>{c.done}</b>
        <span>{done && item.doneAt ? momentLabel(item.doneAt, lang) : c.doneNone}</span>
      </div>
    </div>
  );
}

/** A history line starts with its actor; the line itself starts with a capital (EN "You asked Yoav"). */
export function historyLine(h: FamilyPlanHistory, item: FamilyPlanDate, c: FamilyPlanCopy, lang: Lang, meUid: string, plan: FamilyPlanApi): string {
  const line = historyText(h, item, c, lang, meUid, plan);
  return line.charAt(0).toUpperCase() + line.slice(1);
}

function historyText(h: FamilyPlanHistory, item: FamilyPlanDate, c: FamilyPlanCopy, lang: Lang, meUid: string, plan: FamilyPlanApi): string {
  const who = (uid?: string, role?: FamilyPlanHistory["byRole"]) => {
    // H05 S3: an adult who left keeps only the role on the line ("a co-parent took it").
    if (!uid) return role === "carer" ? c.formerCarer : role === "co_parent" ? c.formerCoParent : "";
    const adult = plan.roster.adults.find((a) => a.uid === uid) ?? (item.holder?.uid === uid ? item.holder : null) ?? (item.request?.toUid === uid ? { uid, email: item.request.toEmail } : null);
    return adult ? adultLabel(adult, meUid, c, true) : c.coParent;
  };
  const old = h.date ? whenLabel({ date: h.date, time: h.time }, lang) : "";
  switch (h.kind) {
    case "added": return c.history.added(who(h.by, h.byRole));
    case "asked": return c.history.asked(who(h.by, h.byRole), who(h.who, h.whoRole));
    case "took": return c.history.took(who(h.by, h.byRole));
    case "accepted": return c.history.accepted(who(h.by, h.byRole), c.versionLabel(h.version ?? item.version));
    case "declined": return c.history.declined(who(h.by, h.byRole));
    case "changed": return c.history.changed(old);
    case "reminder_stopped": return c.history.reminder_stopped(old);
    // H06: a withdrawn ask names who withdrew it and from whom; a closed-by-change line has no actor.
    case "request_closed": return (h.by || h.byRole) && (h.who || h.whoRole) ? c.historyWithdrawn(who(h.by, h.byRole), who(h.who, h.whoRole)) : c.history.request_closed;
    case "prep_added": return c.history.prep_added(who(h.by, h.byRole));
    case "done": return c.history.done(who(h.by, h.byRole));
    case "cancelled": return c.history.cancelled(who(h.by, h.byRole));
    case "edited": return c.history.edited(who(h.by, h.byRole));
    case "left": return c.history.left;
    // A kind a newer server writes that this build does not know: no line, never a crash.
    default: return "";
  }
}

/** One date, prepared and closed: who has it, what to prepare, the message line, the history. */
export function DateSheet({ item, onClose, plan, lang, c, onAsk, onCalendar, onBoard, boardLabel }: { item: FamilyPlanDate | null; onClose: () => void; plan: FamilyPlanApi; lang: Lang; c: FamilyPlanCopy; onAsk: (id: string) => void; onCalendar: (items: FamilyPlanDate[]) => void; /** V15 B4: the same date on the coordination board (absent when the sheet opened from the board). */ onBoard?: (id: string) => void; boardLabel?: string }) {
  const [prepText, setPrepText] = useState("");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ title: "", kind: "event", date: "", time: "" });
  useEffect(() => {
    setPrepText("");
    setEditing(false);
    if (item) setDraft({ title: item.title, kind: item.kind, date: item.date, time: item.time ?? "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);
  if (!item) return <FpDialog open={false} onClose={onClose} title="">{null}</FpDialog>;
  const s = stateOf(item);
  const holder = item.holder ? adultLabel(item.holder, plan.me.uid, c) : "";
  const open = item.status === "open";
  return (
    <FpDialog open={!!item} onClose={onClose} title={item.title}>
      {open && Math.abs(daysFrom(dayKey(plan.now), item.date)) <= 7 && <span className="kicker">{c.relDay(daysFrom(dayKey(plan.now), item.date))}</span>}
      <div className="line" style={{ gap: 14, alignItems: "center" }}>
        <div className={`fp-big ${s === "has" ? "has" : s === "none" ? "none" : ""}`} aria-hidden="true">
          <small>{weekdayShort(item.date, lang)}</small>
          <b>{dayNum(item.date)}</b>
          {item.time && <span>{item.time}</span>}
        </div>
        <div className="fp-col" style={{ gap: 6, minWidth: 0 }}>
          <span className="small">{c.kinds[item.kind]} · {whenLabel(item, lang)}</span>
          {s === "has" ? (
            <span className="fp-chip"><span className="av sm" aria-hidden="true">{adultInitial(holder)}</span><bdi>{item.holder?.uid === plan.me.uid ? c.stateHasYou : c.hasIt(holder)}</bdi></span>
          ) : s === "asked" ? null : (
            <span className="small" style={{ color: "var(--k-hard)", fontWeight: 600 }}>{c.stateNone}</span>
          )}
          {s === "has" && <span className="small">{c.confirmedFor(whenLabel(item, lang))}</span>}
          <StateChip state={fortnightState(item, plan.clash?.get(item.id))} c={c} />
        </div>
      </div>
      {/* polish 2 Dec: a Care visit says where it came from and opens Care. */}
      {item.origin === "visit" && <VisitPlanSource title={item.title} />}
      <AskLines item={item} plan={plan} lang={lang} c={c} />
      <YesSteps item={item} c={c} lang={lang} meUid={plan.me.uid} />
      {open && item.pendingChange && <ChangeConsequences item={item} plan={plan} lang={lang} c={c} onAsk={onAsk} />}

      {editing ? (
        <div className="fp-col" style={{ gap: 10 }}>
          <DateFields row={draft} c={c} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} />
          {((item.holder && item.holder.uid !== plan.me.uid) || item.request?.status === "asked") &&
            (draft.title.trim() !== item.title || draft.kind !== item.kind || draft.date !== item.date || draft.time !== (item.time ?? "")) &&
            <p className="small" role="status">{c.reviewAskAgain}</p>}
          <div className="fp-actions">
            <button type="button" className="btn primary sm" disabled={plan.busy} onClick={async () => {
              const ok = await plan.edit(item.id, { title: draft.title, kind: draft.kind as FamilyPlanDate["kind"], date: draft.date, time: draft.time }, c.notePrefill(draft.title, whenLabel({ date: draft.date, time: draft.time || undefined }, lang)));
              if (ok) setEditing(false);
            }}>{c.save}</button>
            <button type="button" className="btn ghost sm" onClick={() => setEditing(false)}>{c.cancel}</button>
          </div>
        </div>
      ) : null}

      <section className="fp-col" style={{ gap: 8 }} aria-labelledby="fp-prep-h">
        <h3 className="h3" id="fp-prep-h">{c.prepTitle}</h3>
        {(item.prep ?? []).length ? (
          <div className="fp-prep">
            {(item.prep ?? []).map((p) => (
              <label key={p.id}>
                <span dir="auto">{p.text}</span>
                <input type="checkbox" checked={p.done} onChange={() => void plan.tickPrep(item.id, p.id)} />
              </label>
            ))}
          </div>
        ) : <p className="small">{c.prepNone}</p>}
        {open && (
          <form className="line" style={{ gap: 8 }} onSubmit={async (e) => { e.preventDefault(); if (prepText.trim() && await plan.prep(item.id, prepText)) setPrepText(""); }}>
            <label className="fp-field grow" htmlFor="fp-prep-new">
              <span className="fp-visually-hidden">{c.prepTitle}</span>
              <input id="fp-prep-new" dir="auto" value={prepText} maxLength={120} placeholder={c.prepPlaceholder} onChange={(e) => setPrepText(e.target.value)} />
            </label>
            <button type="submit" className="btn ghost sm" style={{ alignSelf: "flex-end", minHeight: 48 }} disabled={!prepText.trim() || plan.busy}>{c.prepAdd}</button>
          </form>
        )}
      </section>

      {item.sourceLine && (
        <section className="fp-col" style={{ gap: 8 }} aria-labelledby="fp-src-h">
          <h3 className="h3" id="fp-src-h">{c.fromTheMessage}</h3>
          <ThreadLine line={item.sourceLine} quote={item.sourceLine} />
        </section>
      )}

      <section className="fp-col" style={{ gap: 8 }} aria-labelledby="fp-hist-h">
        <h3 className="h3" id="fp-hist-h">{c.historyTitle}</h3>
        <ol className="fp-hist">
          {item.history.map((h, i) => (
            <li key={`${h.at}-${i}`}>
              <Token kind="date" state={h.kind === "accepted" || h.kind === "took" || h.kind === "done" ? "solid" : h.kind === "changed" ? "ai" : "open"} size="sm" label="">{dayNum(h.date ?? item.date)}</Token>
              <span><b dir="auto">{historyLine(h, item, c, lang, plan.me.uid, plan)}</b>{momentLabel(h.at, lang)}{h.version ? ` · ${c.versionLabel(h.version)}` : ""}</span>
            </li>
          ))}
        </ol>
        <span className="small">{c.historyKeeps}</span>
        {onBoard && boardLabel && <button type="button" className="ds-link" style={{ minHeight: 44, alignSelf: "flex-start" }} onClick={() => onBoard(item.id)} data-testid="family-plan-see-board">{boardLabel}</button>}
      </section>

      {plan.error && <p role="alert" className="fp-err">{c.saveError}</p>}
      <div className="fp-actions">
        {open && s === "none" && <button type="button" className="btn primary sm grow" onClick={() => onAsk(item.id)}>{c.whoTakes}</button>}
        {/* H06 (AB-FamilyWeek-Phone): an asked date offers "I'll take it", then "Withdraw the ask". */}
        {open && s === "asked" && <button type="button" className="btn primary sm grow" disabled={plan.busy} onClick={() => void plan.take(item.id)}>{c.takeButton}</button>}
        {open && s === "asked" && <button type="button" className="btn ghost sm" disabled={plan.busy} onClick={() => void plan.withdraw(item.id)} data-testid="family-plan-withdraw">{c.withdrawAsk}</button>}
        {open && s === "has" && <button type="button" className="btn primary sm grow" disabled={plan.busy} onClick={() => void plan.done(item.id)}>{c.markDone}</button>}
        {open && s === "has" && <button type="button" className="btn ghost sm" onClick={() => onAsk(item.id)}>{c.askSomeone}</button>}
        {open && !editing && <button type="button" className="btn ghost sm" onClick={() => setEditing(true)}>{c.editDate}</button>}
        <button type="button" className="btn ghost sm" onClick={() => onCalendar([item])}><Icon name="download" size={16} />{c.addToCalendar}</button>
        {open && <button type="button" className="btn ghost sm" disabled={plan.busy} onClick={async () => { if (await plan.cancel(item.id)) onClose(); }}>{c.cancelDate}</button>}
      </div>
    </FpDialog>
  );
}

/**
 * FA-Change, inside the date: the held change, what applying it does (the
 * open request, the reminder, the message's other dates), and both versions.
 * Built only from the date and the plan; nothing moves until the parent applies it.
 */
function ChangeConsequences({ item, plan, lang, c, onAsk }: { item: FamilyPlanDate; plan: FamilyPlanApi; lang: Lang; c: FamilyPlanCopy; onAsk: (id: string) => void }) {
  const p = item.pendingChange!;
  const nw = whenLabel({ date: p.date, time: p.time }, lang);
  const old = whenLabel(item, lang);
  const asked = item.request?.status === "asked" ? adultLabel({ uid: item.request.toUid, email: item.request.toEmail }, plan.me.uid, c) : null;
  const holder = item.holder && item.holder.uid !== plan.me.uid ? adultLabel(item.holder, plan.me.uid, c) : null;
  const who = holder ?? asked;
  const reminder = plan.reminders.find((r) => r.dateId === item.id && r.kind === "evening");
  const siblings = item.messageId ? plan.all.filter((d) => d.id !== item.id && d.messageId === item.messageId && d.status === "open") : [];
  const added = item.history.find((h) => h.kind === "added");
  return (
    <>
      <HeldChangeCard item={item} plan={plan} lang={lang} c={c} onAsk={onAsk} />
      <section className="fp-col" style={{ gap: 8 }} aria-labelledby="fp-does-h">
        <h3 className="h3" id="fp-does-h">{c.whatThisDoes} <span className="small" style={{ fontWeight: 400 }}>{c.ifYouApplyIt}</span></h3>
        <ol className="fp-hist">
          {who && (
            <li>
              <Token kind="date" state="open" size="sm" label="">{dayNum(item.date)}</Token>
              <span><b dir="auto">{c.doesRequest(who, old)}</b>{c.doesRequestSub(old, nw)} {c.doesReask(who, nw)}.</span>
            </li>
          )}
          {reminder && (
            <li>
              <span className="gi" aria-hidden="true"><Icon name="notifications" size={18} /></span>
              <span><b dir="auto">{c.doesReminder(momentLabel(reminder.atMs, lang))}</b>{c.doesReminderSub}</span>
            </li>
          )}
          {siblings.map((d) => (
            <li key={d.id}>
              <Token kind="date" state={stateOf(d) === "has" ? "solid" : "none"} size="sm" label="">{dayNum(d.date)}</Token>
              <span><b dir="auto">{c.notAffected(d.title)}</b>{c.stillWhen(whenLabel(d, lang))}</span>
            </li>
          ))}
        </ol>
      </section>
      <section className="fp-col" style={{ gap: 8 }} aria-labelledby="fp-ver-h">
        <h3 className="h3" id="fp-ver-h">{c.versionsTitle}</h3>
        <ol className="fp-hist">
          <li>
            <Token kind="date" state="open" size="sm" label="">{dayNum(item.date)}</Token>
            <span><b dir="auto">{c.versionLine(item.version, old)}</b>{added ? momentLabel(added.at, lang) : ""}</span>
          </li>
          <li>
            <Token kind="date" state="ai" size="sm" label="">{dayNum(p.date)}</Token>
            <span><b dir="auto">{c.versionLine(item.version + 1, nw)}</b>{momentLabel(p.receivedAt, lang)} · {c.versionWaiting}</span>
          </li>
        </ol>
        <span className="small">{c.versionsKeep}</span>
      </section>
    </>
  );
}
