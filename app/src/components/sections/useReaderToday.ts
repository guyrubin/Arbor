import { useEffect, useMemo, useState } from "react";
import type { LearnActionRequest } from "../../actionLoop/learnAction";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { goToRoute } from "../../hooks/useHashQuery";
import { learnCardById } from "../../learn/learnCards";
import { dayKey } from "../../practice/signals";
import { useNowClock } from "../companion/useNowClock";
import { handoffCopy } from "../foryou/atlas/atlasHandoffCopy";
import { learnSlot } from "../foryou/atlas/atlasHandoffModel";

type Attempt = {
  scope: { active: boolean; busy: boolean };
  request: LearnActionRequest;
  status: "saving" | "saved" | "failed" | "conflict";
};

/** Neither reader offers a side-by-side comparison. Only Atlas may replace a
 * step. Both buttons in a read share a single request, including on retry. */
export function useReaderToday(kind: "card" | "course", id: string, recommendation: string, onAttempt: () => void) {
  const { childProfile, activeFamilyTopic, actionLoop, actionLoopConfirmed, learnSlotReady, commitLearnAction } = useArbor();
  const { t, uiLang } = useLanguage();
  const copy = handoffCopy[uiLang];
  const now = useNowClock();
  const day = dayKey(now);
  const childId = childProfile.id;
  const cardId = kind === "course" ? "course." + id : id;
  const slot = learnSlot(actionLoop, actionLoopConfirmed && learnSlotReady?.(now) !== false, childId, now, cardId);
  const scope = useMemo(() => ({ active: true, busy: false }), [childId, activeFamilyTopic?.id, day, cardId]);
  useEffect(() => {
    scope.active = true;
    return () => { scope.active = false; };
  }, [scope]);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const current = attempt?.scope === scope ? attempt : null;
  const saving = current?.status === "saving";
  const added = !saving && (slot.kind === "added" || (slot.kind === "empty" && current?.status === "saved"));
  const conflict = !added && current?.status === "conflict";
  const view = slot.kind !== "empty" || added || conflict;
  const failed = !view && current?.status === "failed";

  // Once observed, the live row owns the receipt, so later edits and Undo win.
  useEffect(() => {
    if (!saving && current && (slot.kind === "added" || slot.kind === "compare")) setAttempt(null);
  }, [saving, current, slot.kind]);

  const onAddToday = async () => {
    if (!scope.active || scope.busy || saving) return;
    if (view || day !== dayKey(new Date()) || (kind === "card" && !learnCardById(id))) {
      goToRoute("overview");
      return;
    }
    const request = current?.request ?? {
      childId, cardId, day, recommendation: recommendation.trim(), expected: null, requestId: crypto.randomUUID(),
    };
    scope.busy = true;
    setAttempt({ scope, request, status: "saving" });
    try { onAttempt(); } catch { /* optional telemetry */ }
    const settle = (status: Attempt["status"]) => {
      if (scope.active && day === dayKey(new Date())) setAttempt({ scope, request, status });
    };
    try {
      settle(await commitLearnAction(request));
    } catch {
      settle("failed");
    } finally {
      scope.busy = false;
    }
  };

  return {
    onAddToday, saving, added, failed, view,
    icon: added ? "check_circle" : view ? "event_available" : "add_task",
    label: saving ? t("elev.learnCare.addToday.saving") : view ? copy.view : failed ? copy.retry : t("learn.addToday"),
    status: added ? t("learn.addedToday") : failed ? copy.failed : conflict ? copy.changed : "",
  };
}
