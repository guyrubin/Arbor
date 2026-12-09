import React from "react";
import { useLanguage } from "../../context/LanguageContext";
import { useFamilyAdults, useFamilyPlanDates } from "../../hooks/useFamilyPlan";
import { routineDayKey } from "../../lib/routineTemplates";
import { familyPlanCopy } from "../familyPlan/familyPlanCopy";
import { adultLabel } from "../familyPlan/format";
import { routineOwner } from "../together/togetherFrameModel";

/* V15 lane B2 — who runs this routine today, ONLY from the family assistant's
   dates (TOGETHER-11's routineOwner: a date today with the routine's title and
   a holder). No such date: the fallback ("Not assigned"). Never a guess. */
export function RoutineOwner({ childId, title, fallback }: { childId: string; title: string; fallback: string }) {
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const planDates = useFamilyPlanDates(childId);
  const family = useFamilyAdults(childId);
  const holder = routineOwner(title, planDates.dates, routineDayKey(Date.now()));
  return <span data-testid="routine-seq-owner" data-assigned={holder ? "true" : "false"}>{holder ? adultLabel(holder, family.me.uid, familyPlanCopy[lang]) : fallback}</span>;
}
