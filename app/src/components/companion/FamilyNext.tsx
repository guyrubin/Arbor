import React from "react";
import { useFamilyPlanDates } from "../../hooks/useFamilyPlan";
import { goToRoute } from "../../hooks/useHashQuery";
import Icon from "../ui/Icon";
import { nextDecision } from "../../lib/familyPlan/familyBrief";
import { clashes } from "../../lib/familyPlan/week";
import "./familyNext.css";

const words = {
  en: { label: "Family assistant", capture: "Turn a message into a plan", today: "Today", tomorrow: "Tomorrow",
    waiting: "Waiting for a reply", assign: "Who can take this?", prep: "Check what’s left to pack or do", clash: "Check a time conflict" },
  he: { label: "העוזר המשפחתי", capture: "להפוך הודעה לתוכנית", today: "היום", tomorrow: "מחר",
    waiting: "ממתינים לתשובה", assign: "מי יכול לקחת את זה?", prep: "מה נשאר להכין?", clash: "בדיקת חפיפה" },
};

export default function FamilyNext({ lang, childId, tomorrow }: { lang: "he" | "en"; childId: string; tomorrow: string }) {
  const plan = useFamilyPlanDates(childId);
  if (!plan.loaded) return null;
  const decision = nextDecision(plan.dates, plan.window.today, clashes(plan.dates));
  const c = words[lang];
  return <button className="family-next" type="button" data-testid="now-family-next"
    onClick={() => decision ? goToRoute("family-plan", { view: "board", date: decision.item.id }) : goToRoute("family-plan")}>
    <span className="family-next-icon"><Icon name={decision ? "calendar_month" : "inbox"} size={22} /></span>
    <span className="family-next-text">
      <span>{c.label}{decision && <> · {decision.item.date === tomorrow ? c.tomorrow : c.today}</>}</span>
      <strong>{decision ? <>{c[decision.action]} · <bdi>{decision.item.title}</bdi></> : c.capture}</strong>
    </span>
    <Icon name="arrow_forward" size={19} className="rtl:-scale-x-100" />
  </button>;
}
