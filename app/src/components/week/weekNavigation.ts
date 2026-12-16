import { goToRoute } from "../../hooks/useHashQuery";
import type { WeekRange } from "../../lib/week/weekAtGlance";

/** Store only the time range on the origin entry. Never put a child's name,
 * memory text, or the queue's content-derived keys in history. */
export function openWeekDecision(range: WeekRange, date?: string) {
  if (typeof window !== "undefined") {
    window.history.replaceState({ ...window.history.state, weekReturn: range }, "");
  }
  if (date) goToRoute("family-plan", { view: "weeks", date, from: "week" });
  else goToRoute("profile", { section: "pending" });
  if (typeof window !== "undefined") {
    window.history.replaceState({ ...window.history.state, fromWeek: true }, "");
  }
}

export function backToWeek() {
  if (typeof window !== "undefined" && window.history.state?.fromWeek) window.history.back();
  else goToRoute("weekly");
}

export function weekReturnRange(): WeekRange | undefined {
  const range = typeof window !== "undefined" && window.history?.state?.weekReturn;
  return range === "week" || range === "month" ? range : undefined;
}
