import React, { useEffect } from "react";
import { useLanguage } from "../../context/LanguageContext";
import { cachedEntitlement } from "../../hooks/useEntitlement";
import { ROUTINE_PLAN_PREFIX } from "../../lib/routineTemplates";
import { isoDateOf } from "../../lib/childAge";
import type { ActionPlan } from "../../types";
import type { EntitlementInfo } from "../../lib/api";
import { FIRST_WEEK_COPY } from "./firstWeekCopy";

/** H11 (Arbor 2.0): the routine the first run kept, when one was started the
 *  same local day sign-up ended (`plan-routine-<id>-<ms>`). Its title only. */
export function firstEveningKept(plans: readonly Pick<ActionPlan, "id" | "title">[], completedAt: string | null | undefined): string | null {
  if (!completedAt) return null;
  const done = new Date(completedAt);
  if (Number.isNaN(done.getTime())) return null;
  const day = isoDateOf(done);
  const plan = plans.find(p => {
    if (!p.id.startsWith(ROUTINE_PLAN_PREFIX)) return false;
    const ms = Number(p.id.slice(p.id.lastIndexOf("-") + 1));
    return Number.isFinite(ms) && ms > 0 && isoDateOf(new Date(ms)) === day;
  });
  return plan?.title.trim() || null;
}

/** H11: "Fourteen days of everything, no card" only while the account's own
 *  trial is running (read from the session's cached entitlement; never a fetch). */
export function firstEveningTrial(e: Pick<EntitlementInfo, "source" | "accessEnded"> | null): boolean {
  return !!e && e.source === "trial" && !e.accessEnded;
}

/** JOURNEY-04: the kept routine itself (its title and steps), same rule as firstEveningKept. */
export function firstEveningRoutine(plans: readonly (Pick<ActionPlan, "id" | "title"> & Partial<Pick<ActionPlan, "phases">>)[], completedAt: string | null | undefined): { title: string; steps: string[] } | null {
  const title = firstEveningKept(plans, completedAt);
  if (!title) return null;
  const plan = plans.find(p => p.title.trim() === title && p.id.startsWith(ROUTINE_PLAN_PREFIX));
  const steps = (plan?.phases ?? []).flatMap(ph => (ph.steps ?? []).map(st => st.text)).filter(Boolean);
  return { title, steps };
}

/** H11 + JOURNEY-04 (AB-Onboard step 4, AB-FirstWeek Day 1): the close on Now the
 *  evening sign-up ends, as Now's lead. The "Your first evening" eyebrow and the
 *  serif headline ("Two minutes in. That's a good start."), the routine kept as a
 *  violet card with its steps, the three things to notice in a dashed pencil card,
 *  the trial line only while the trial runs, and a dashed "Next time" card that
 *  points to the routine card here on Now (never the lock screen: it is off, D2).
 *  Nothing here can be tapped and nothing counts the child. */
export function NowFirstEvening({ name, plans, completedAt, now, onShown, end = true }: {
  name: string; plans: readonly (Pick<ActionPlan, "id" | "title"> & Partial<Pick<ActionPlan, "phases">>)[]; completedAt: string | null | undefined; now: Date;
  /** Marks the moment seen once it has actually been drawn (it is sticky until then). */
  onShown?: () => void;
  /** Draw its own "That's everything for tonight." (off when the hour list closes the page). */
  end?: boolean;
}) {
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const c = FIRST_WEEK_COPY[lang];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { onShown?.(); }, []);
  const kept = firstEveningRoutine(plans, completedAt);
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const when = new Intl.DateTimeFormat(uiLang === "he" ? "he" : "en", { weekday: "long" }).format(tomorrow);
  return <section className="now-first-evening" aria-labelledby="now-first-evening-title" data-testid="now-first-evening">
    <p className="nfe-eyebrow">{c.eyebrow}</p>
    <h2 id="now-first-evening-title" className="nfe-title" dir="auto">{t("elev.lifecycle.day.title")}</h2>
    {kept && <div className="nfe-kept" data-line="kept">
      <p className="nfe-kicker">{c.keptEyebrow}</p>
      <p className="nfe-kept-title" dir="auto">{kept.title}</p>
      <p className="nfe-kept-meta" dir="auto">{kept.steps.length > 0 ? `${c.keptSteps(kept.steps.length)}, ${c.keptFrom}` : c.keptFrom}</p>
      {kept.steps.length > 0 && <ol className="nfe-steps">{kept.steps.slice(0, 6).map((step, i) => <li key={i} dir="auto"><b>{i + 1}</b>{step}</li>)}</ol>}
      <span className="sr-only">{t("elev.lifecycle.day.kept", { item: kept.title })}</span>
    </div>}
    <div className="nfe-pencil" data-line="notice">
      <p className="nfe-kicker">{c.noticeEyebrow}</p>
      <p dir="auto">{t("elev.lifecycle.day.notice", { name })}</p>
    </div>
    {firstEveningTrial(cachedEntitlement()) && <p className="nfe-trial" data-line="trial">{t("elev.lifecycle.day.trial")}</p>}
    <div className="nfe-next" data-line="next">
      <p className="nfe-kicker">{c.nextEyebrow(when)}</p>
      <p dir="auto">{kept ? c.nextRoutine(kept.title) : c.nextPlain(name)}</p>
      <span className="sr-only">{t("elev.lifecycle.day.next", { when })}</span>
    </div>
    {end && <p className="nfe-end" data-line="end">{t("elev.lifecycle.day.end")}</p>}
  </section>;
}
