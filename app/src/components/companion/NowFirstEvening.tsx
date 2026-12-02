import React, { useEffect } from "react";
import { useLanguage } from "../../context/LanguageContext";
import { cachedEntitlement } from "../../hooks/useEntitlement";
import { ROUTINE_PLAN_PREFIX } from "../../lib/routineTemplates";
import { isoDateOf } from "../../lib/childAge";
import type { ActionPlan } from "../../types";
import type { EntitlementInfo } from "../../lib/api";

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

/** H11: the close on Now the evening sign-up ends (AB-Onboard step 4) —
 *  under the lifecycle note ("Two minutes in. That's a good start."). Plain
 *  lines and no counts of the child; nothing here can be tapped, so the
 *  plan card above keeps the one filled button. */
export function NowFirstEvening({ name, plans, completedAt, now, onShown }: {
  name: string; plans: readonly Pick<ActionPlan, "id" | "title">[]; completedAt: string | null | undefined; now: Date;
  /** Marks the moment seen once it has actually been drawn (it is sticky until then). */
  onShown?: () => void;
}) {
  const { t, uiLang } = useLanguage();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { onShown?.(); }, []);
  const kept = firstEveningKept(plans, completedAt);
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const when = new Intl.DateTimeFormat(uiLang === "he" ? "he" : "en", { weekday: "long" }).format(tomorrow);
  return <ul className="now-first-evening" aria-label={t("elev.lifecycle.day.aria")} data-testid="now-first-evening">
    {kept && <li data-line="kept" dir="auto">{t("elev.lifecycle.day.kept", { item: kept })}</li>}
    <li data-line="notice">{t("elev.lifecycle.day.notice", { name })}</li>
    {firstEveningTrial(cachedEntitlement()) && <li data-line="trial">{t("elev.lifecycle.day.trial")}</li>}
    <li data-line="next">{t("elev.lifecycle.day.next", { when })}</li>
    <li data-line="end">{t("elev.lifecycle.day.end")}</li>
  </ul>;
}
