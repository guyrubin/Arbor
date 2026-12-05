/**
 * Coming up's Family plan slot: the next dates in the family plan, each with
 * who has it ("nobody yet" when no adult has taken it; the tile is dashed), and
 * a tap that opens Now › Family plan. The dates come from the plan's own read
 * (`useFamilyPlanDates`, one cached child-collection listener shared with the
 * Family plan screen); Now lists at most NOW_FAMILY_PLAN_ROWS, the rest live on
 * the Family plan page. A family with no dates draws no line.
 */
import { useMemo } from "react";
import { useArbor } from "../../../context/ArborContext";
import { useAuth } from "../../../context/AuthContext";
import { useLanguage } from "../../../context/LanguageContext";
import { goToRoute } from "../../../hooks/useHashQuery";
import { useFamilyPlanDates } from "../../../hooks/useFamilyPlan";
import type { FamilyPlanDate } from "../../../lib/familyPlan/model";
import { adultLabel, dayNum, weekdayShort, type Lang } from "../../familyPlan/format";
import { familyPlanCopy } from "../../familyPlan/familyPlanCopy";
import { NOW_V10_COPY } from "./nowV10Copy";

export interface FamilyPlanDateLine {
  id: string;
  /** The date tile: short weekday and the day of the month. */
  weekday: string;
  day: number;
  /** Nobody has this date yet: the tile is dashed. */
  nobody: boolean;
  title: string;
  sub?: string;
  /** The date's own day (YYYY-MM-DD) and time (HH:MM): what makes it the same thing as a visit (B-DESIGN-09 R4). */
  date?: string;
  time?: string;
  /** Marked New since the parent last looked. */
  isNew?: boolean;
  /** NOW-07: the date's own title (no time) and who has it (an adult's label), for Before tomorrow's owned rows. */
  plainTitle?: string;
  who?: string | null;
  onOpen: () => void;
}

/** How many upcoming dates Coming up lists; the rest are on Family plan. */
export const NOW_FAMILY_PLAN_ROWS = 3;

/** The lines Now draws for the plan's dates: open dates from today on,
 *  soonest first, at most NOW_FAMILY_PLAN_ROWS. Pure, so it is tested alone. */
export function familyPlanLinesForNow(
  dates: readonly FamilyPlanDate[],
  today: string,
  lang: Lang,
  meUid: string,
  onOpen: () => void,
): FamilyPlanDateLine[] {
  const c = familyPlanCopy[lang];
  return dates
    .filter((d) => d.status === "open" && d.date >= today)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""))
    .slice(0, NOW_FAMILY_PLAN_ROWS)
    .map((d) => {
      const who = d.holder ? adultLabel(d.holder, meUid, c) : NOW_V10_COPY[lang].familyPlanNobody;
      return {
        id: d.id,
        date: d.date,
        ...(d.time ? { time: d.time } : {}),
        weekday: weekdayShort(d.date, lang),
        day: Number(dayNum(d.date)),
        nobody: !d.holder,
        // Board N-Now: the time rides the title ("Thursday's group visit, 10:00"); the sub says whose it is.
        title: d.time ? NOW_V10_COPY[lang].familyPlanAt(d.title, d.time) : d.title,
        sub: NOW_V10_COPY[lang].familyPlanWho(who),
        plainTitle: d.title,
        who: d.holder ? who : null,
        onOpen,
      };
    });
}

/**
 * B-DESIGN-09 R4 — one home per thing on Coming up. A family-plan date kept for the
 * very visit Now already draws (the visit row, the visit lead or Right now) is the
 * same appointment: the same local day and the same time (an untimed date that day,
 * a form to return, is another thing and stays).
 * The visit keeps its line (it carries Prepare); the twin date is not drawn again.
 * Lines are also unique by id. Pure.
 */
export function withoutVisitTwin(lines: readonly FamilyPlanDateLine[], visitWhenIso: string | null | undefined): FamilyPlanDateLine[] {
  const seen = new Set<string>();
  const unique = lines.filter((line) => (seen.has(line.id) ? false : (seen.add(line.id), true)));
  const at = visitWhenIso ? new Date(visitWhenIso) : null;
  if (!at || !Number.isFinite(at.getTime())) return unique;
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
  const time = `${pad(at.getHours())}:${pad(at.getMinutes())}`;
  return unique.filter((line) => !(line.date === day && line.time === time));
}

export function useFamilyPlanDatesForNow(): FamilyPlanDateLine[] {
  const { childProfile } = useArbor();
  const { user } = useAuth();
  const { uiLang } = useLanguage();
  const lang: Lang = uiLang === "he" ? "he" : "en";
  const plan = useFamilyPlanDates(childProfile.id);
  const meUid = user?.uid ?? "local-sandbox";
  return useMemo(
    () => familyPlanLinesForNow(plan.dates, plan.window.today, lang, meUid, () => goToRoute("family-plan")),
    [plan.dates, plan.window.today, lang, meUid],
  );
}
