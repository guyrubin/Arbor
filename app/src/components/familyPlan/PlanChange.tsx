import React from "react";
import { PencilChip } from "../../design/primitives";
import { Icon } from "../ui/Icon";
import type { FamilyPlanDate } from "../../lib/familyPlan/model";
import type { FamilyPlanApi } from "../../hooks/useFamilyPlan";
import type { FamilyPlanCopy } from "./familyPlanCopy";
import { adultLabel, clockLabel, whenLabel, type Lang } from "./format";

/** The first open date carrying a change held from a newer message, if any. */
export const heldChangeOf = (plan: FamilyPlanApi): FamilyPlanDate | null =>
  plan.dates.find((d) => d.status === "open" && d.pendingChange) ?? null;

/** Who a change asks again: the adult who has it, else the adult with an open request (never the reader). */
export function reaskedAdult(item: FamilyPlanDate, meUid: string) {
  if (item.holder && item.holder.uid !== meUid) return item.holder;
  if (item.request?.status === "asked") return { uid: item.request.toUid, email: item.request.toEmail };
  return null;
}

/**
 * "One change to review" (N-Plan-M §2 / N-Plan-D What changed): a newer
 * version of the message moved a date. Old time struck through, the new one
 * large, the line it came from; nothing moves until the parent applies it.
 */
export function HeldChangeCard({ item, plan, lang, c, onAsk, desk = false, nested = false }: { item: FamilyPlanDate; plan: FamilyPlanApi; lang: Lang; c: FamilyPlanCopy; onAsk: (id: string) => void; desk?: boolean; nested?: boolean }) {
  const p = item.pendingChange!;
  const sameDay = p.date === item.date;
  const moved = !sameDay || (p.time ?? "") !== (item.time ?? "");
  const who = reaskedAdult(item, plan.me.uid);
  const whoName = who ? adultLabel(who, plan.me.uid, c) : "";
  const reask = who ? c.notePrefill(p.title ?? item.title, whenLabel({ date: p.date, time: p.time }, lang)) : "";
  return (
    <div className={`draft fp-held${nested ? " nested" : ""}`} data-testid="family-plan-held-change">
      {/* Nested under the inbox's "Version N" card, the version is already named: the chip keeps only the time. */}
      <div className="fp-held-a">
      <PencilChip>{desk ? c.changeDraftOne : nested ? c.changeDraftAt(clockLabel(p.receivedAt, lang)) : c.changeDraftFrom((item.version ?? 1) + 1, clockLabel(p.receivedAt, lang))}</PencilChip>
      {moved && <span className="nx-chg" aria-label={`${whenLabel(item, lang)} → ${whenLabel({ date: p.date, time: p.time }, lang)}`}>
        <s>{sameDay && item.time ? item.time : whenLabel(item, lang)}</s>
        <Icon name="arrow_forward" size={22} className="rtl:-scale-x-100" />
        <b>{sameDay && p.time ? p.time : whenLabel({ date: p.date, time: p.time }, lang)}</b>
      </span>}
      <b dir="auto" style={{ fontSize: "var(--fs-sm)", fontWeight: 600 }}>{p.title ?? item.title}, {whenLabel({ date: p.date, time: moved ? undefined : p.time }, lang)}</b>
      </div>
      <div className="fp-held-b">
      {(p.title || item.sourceLine) && <div className="fp-col">
        <b className="small">{c.reviewSaved}</b>
        {p.title && <span dir="auto">{item.title}</span>}
        {item.sourceLine && <q dir="auto" className="ds-said">{item.sourceLine}</q>}
      </div>}
      {p.sourceLine && <div className="fp-col">
        <b className="small">{c.reviewIncoming}</b>
        <q dir="auto" className="ds-said">{p.sourceLine}</q>
      </div>}
      </div>
      <span className="small" style={{ color: "var(--ink-soft)" }}>{c.changeStill(whenLabel(item, lang))} {who ? c.reviewIfApply(whoName) : c.reviewIfApplyNobody}</span>
      {plan.error && <p role="alert" className="fp-err">{c.saveError}</p>}
      <div className="fp-actions">
        <button type="button" className="btn primary sm grow" disabled={plan.busy} onClick={() => void plan.applyHeld(item.id, reask)}>{who ? c.reviewApplyAskAgain : c.reviewApply}</button>
        <button type="button" className="btn ghost sm" style={{ background: "var(--card)" }} disabled={plan.busy} onClick={async () => { if (await plan.applyHeld(item.id, "")) onAsk(item.id); }}>{c.askSomeoneElse}</button>
        <button type="button" className="btn ghost sm" style={{ background: "var(--card)" }} disabled={plan.busy} onClick={() => void plan.keepBoth(item.id)}>{c.reviewKeepBoth}</button>
      </div>
    </div>
  );
}
