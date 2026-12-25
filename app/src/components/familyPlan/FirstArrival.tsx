import React, { useId, useState } from "react";
import type { FamilyStamps } from "./familyPlanPrimary";
import type { FamilyPlanApi } from "../../hooks/useFamilyPlan";
import { askableAdults } from "../../lib/familyPlan/coParentView";
import { track } from "../../lib/analytics";
import { suggestAdults, type FortnightRow } from "../../lib/familyPlan/week";
import type { FamilyPlanCopy } from "./familyPlanCopy";
import { adultLabel, dayNum, weekdayShort, type Lang } from "./format";
import { EVENING_TIME_KEY, eveningTime } from "./FamilyInbox";
import { StateMark, coveredLine, reasonLine, stateWord } from "./weekParts";
import { AdultAvatar, type AdultIdentity } from "./adultTone";
import { dateChildNames, type PlanKid } from "./dateChildren";

/** JOURNEY-06: the briefing-time offer shows once; choosing or "Not now" retires it on this device. */
export const EVENING_OFFER_KEY = "arbor.familyPlan.eveningOfferDone";
const seen = () => { try { return window.localStorage.getItem(EVENING_OFFER_KEY) === "1"; } catch { return false; } };

/**
 * JOURNEY-06 (AB-Onboard-Family screen 4, "The first plan"): where the
 * family opening lands (`#/family-plan?view=weeks&arrival=family`). No hero,
 * no guide: the one date that needs someone with Ask / I'll take it right on
 * it (the ask is never sent until the parent sends it from the sheet), what
 * is coming up, a once-only offer of the evening line's time (it only sets a
 * time; nothing is sent), and a card that starts the child's portrait only
 * when the parent tells Arbor about the child.
 */
export function FirstArrival({ plan, lang, c, childName, kids, onOpen, onAsk, onAddMessage, onPortrait, identity, stamp, tabs }: {
  /** The view switch, placed above the first plan. */
  tabs?: React.ReactNode;
  plan: FamilyPlanApi; lang: Lang; c: FamilyPlanCopy; childName: string; identity: AdultIdentity;
  /** The household's children: each date names its own (dateChildren), never the child in view. */
  kids?: readonly PlanKid[];
  onOpen: (id: string) => void; onAsk: (id: string, prefer?: string) => void; onAddMessage: () => void; onPortrait: () => void; stamp: FamilyStamps;
}) {
  const id = useId();
  const f = plan.fortnight;
  const need = f.needs.find((r) => r.state === "none" || r.state === "clash") ?? f.needs[0] ?? null;
  const askable = need ? askableAdults(need.item, plan.roster) : plan.roster.adults;
  const others = askable.filter((a) => a.uid !== plan.me.uid && a.role !== "carer");
  const sugg = need ? suggestAdults(need.item, askable, plan.usual, plan.all, plan.me.uid)[0]?.adult ?? others[0] ?? null : null;
  const canAsk = !!need && need.item.status === "open" && (!need.item.holder || need.state === "clash") && need.item.request?.status !== "asked";
  const [offer, setOffer] = useState<"ask" | "pick" | "done" | null>(() => (seen() ? null : "ask"));
  const [time, setTime] = useState(eveningTime());
  const close = (chosen: string | null) => {
    try {
      window.localStorage.setItem(EVENING_OFFER_KEY, "1");
      if (chosen) window.localStorage.setItem(EVENING_TIME_KEY, chosen);
    } catch { /* private mode */ }
    track("family_plan_evening_time", { chosen: !!chosen });
    setOffer(chosen ? "done" : null);
  };
  const household = kids?.length ? kids : [{ id: "", name: childName }];
  const forWho = (r: FortnightRow) => { const n = dateChildNames(r.item, household, lang); return n ? `${n} · ` : ""; };
  const row = (r: FortnightRow) => (
    <li key={r.item.id}>
      <button type="button" className="fw-row" onClick={() => onOpen(r.item.id)} data-state={r.state} data-testid="family-week-row">
        <span className="d">{weekdayShort(r.item.date, lang)}<br /><b style={{ fontSize: "var(--fs-body)", color: "var(--ink)" }}>{dayNum(r.item.date)}</b></span>
        <span className="t">
          <b dir="auto">{r.item.time ? `${r.item.title}, ${r.item.time}` : r.item.title}</b>
          <bdi>{forWho(r)}{r.state === "covered" || r.state === "done" ? coveredLine(r.item, plan, c) : reasonLine(r, plan, c)}</bdi>
        </span>
        <span className="s">{r.item.holder ? <AdultAvatar adult={r.item.holder} id={identity} c={c} size="xs" /> : <StateMark state={r.state} />}{stateWord(r.state, c)}</span>
      </button>
    </li>
  );
  const coming = f.covered.slice(0, 3);
  return (
    <div className="fp-col fa-first" style={{ gap: 14 }} data-testid="family-first-arrival">
      {tabs}
      <section className="fp-col" style={{ gap: 10 }} {...stamp.module("family-week-list-head")} aria-labelledby="fa-title">
        <span className="kicker">{c.famCrumb(c.views.weeks)}</span>
        <h1 className="hero" id="fa-title" style={{ fontSize: "var(--fs-h2)", lineHeight: 1.1 }}>{c.openNextTwoWeeks}</h1>
      </section>
      <section className="fp-col" style={{ gap: 10 }} {...stamp.module("family-week-list")} aria-labelledby={need ? "fa-needs" : undefined}>
        {need ? (
          <>
            <h2 className="fw-hd fa-needs" id="fa-needs">{c.needsYou(1)}</h2>
            <ol className="fw-list">{row(need)}</ol>
            {canAsk ? (
              <div className="fa-pair">
                <button type="button" className="btn primary" onClick={() => onAsk(need.item.id, sugg?.uid)} {...stamp.primary("who")}>
                  {sugg ? c.askWho(adultLabel(sugg, plan.me.uid, c)) : c.whoTakes}
                </button>
                <button type="button" className="btn ghost" disabled={plan.busy} onClick={() => void plan.take(need.item.id)}>{c.takeButton}</button>
              </div>
            ) : null}
          </>
        ) : <p className="small">{c.queueEmpty}</p>}
        {(!need || !canAsk) && <button type="button" className="btn primary block" style={{ minHeight: 48 }} onClick={onAddMessage} {...stamp.primary("add")}>{c.addMessage}</button>}
        {coming.length > 0 && (
          <>
            <h2 className="fw-hd" style={{ color: "var(--ink-soft)" }}>{c.comingUp}</h2>
            <ol className="fw-list">{coming.map(row)}</ol>
          </>
        )}
      </section>
      <section className="fp-col" style={{ gap: 10 }} {...stamp.module("family-first-next")} aria-label={c.briefingTimeLabel}>
        {offer === "ask" && (
          <div className="fa-offer" data-testid="family-evening-offer">
            <span>{c.briefingOffer(eveningTime())}</span>
            <button type="button" onClick={() => setOffer("pick")}>{c.briefingChoose}</button>
          </div>
        )}
        {offer === "pick" && (
          <form className="fa-offer" onSubmit={(e) => { e.preventDefault(); close(time); }}>
            <label htmlFor={`${id}-t`}>{c.briefingTimeLabel}</label>
            <input id={`${id}-t`} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            <button type="submit">{c.usualSave}</button>
            <button type="button" onClick={() => close(null)}>{c.reviewNotNow}</button>
          </form>
        )}
        {offer === "done" && <p className="small" role="status">{c.briefingSet(time)}</p>}
        <div className="fa-portrait" data-testid="family-portrait-card">
          <b>{c.portraitTitle(childName)}</b>
          <span className="small">{c.portraitSub}</span>
          <button type="button" className="fa-cta" onClick={onPortrait}>{c.portraitCta(childName)}</button>
        </div>
      </section>
    </div>
  );
}
