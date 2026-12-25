import type { CoachResponse } from "./coach.js";

/** Only a direct correction from this turn can retire a strategy. Do not
 * classify a child or consult another thread. Never filter safety guidance. */
export function parentCorrection(message: string, language: unknown) {
  const time = /\b(?:not (?:a |an |the |about )?(?:time|timing) (?:problem|issue)|not about (?:the )?timing|no (?:more )?(?:countdowns?|timers?))\b|(?:זו לא בעיית זמן|הבעיה אינה הזמן|בלי טיימר|לא עניין של זמן)/iu.test(message);
  const settled = /\b(?:goodbyes?|separation|saying goodbye) (?:(?:is|are) (?:actually )?(?:easy|fine)|(?:is not|isn['’]t|are not|aren['’]t) the (?:problem|issue))\b|הפרידה (?:דווקא )?(?:קלה|בסדר|לא הבעיה)/iu.test(message);
  const he = language === "he";
  const active = time || settled;
  const rejects = (text: string) => active && (
    (time && /\b(?:countdowns?|timers?|minute warnings?)\b|טיימר|ספירה לאחור/iu.test(text)) ||
    (settled && /\b(?:goodbye ritual|separation anxiety|farewell ritual)\b|טקס פרידה|חרדת פרידה/iu.test(text)) ||
    /\[(?:sister|brother|sibling|child|name|child['’]s name|אחות|אח|שם הילד)\]|\b(?:completely safe|guaranteed to|nothing will happen|will never be damaged)\b|בטוח לחלוטין|שום דבר לא יקרה/iu.test(text) ||
    (!/working memory|זיכרון עבודה|זכרון עבודה/iu.test(message) && /working memory|זיכרון עבודה|זכרון עבודה/iu.test(text)) ||
    (!/\b(?:anxiety|anxious)\b|חרד[הת]/iu.test(message) && /\b(?:anxiety|anxious)\b|חרד[הת]/iu.test(text))
  );
  const question = he ? "מה חשוב לך שנשמור עליו, ומה אפשר לשנות?" : "What matters most to keep, and what can we change?";
  const action = he ? "בקשו להראות מה חשוב כרגע ובחרו יחד צעד קטן שאפשר לנסות." : "Ask them to show you what matters right now. Choose one small step together.";

  // A screened answer may include both a useful action and an unsupported
  // explanation. Keep the action. Never rewrite a clinical or escalation field.
  function review(answer: CoachResponse) {
    if (!active) return false;
    let changed = false;
    const keep = (text: string) => {
      if (!rejects(text)) return true;
      changed = true;
      return false;
    };
    if (answer.text && rejects(answer.text)) {
      answer.text = answer.text.split(/(?<=[.!?])\s+|\n+/u).filter(keep).join(" ").trim() || undefined;
    }
    answer.nonDiagnosticHypotheses = answer.nonDiagnosticHypotheses.filter(h => keep(h.label + " " + h.rationale));
    answer.observe = answer.observe.filter(keep);
    if (answer.followUps) answer.followUps = answer.followUps.filter(keep);
    if (!keep(answer.parentScript)) answer.parentScript = question;
    // Keep indexes stable because approved memory provenance names plan steps.
    answer.todayPlan = answer.todayPlan.map((step, index) => {
      if (keep(step)) return step;
      answer.todayPlanProvenance = answer.todayPlanProvenance?.filter(p => p.step !== index);
      return action;
    });
    answer.memoryProposals = answer.memoryProposals.filter(p => keep(p.fact));
    for (const role of ["teacher","professional"] as const) {
      if (!keep(answer.handoffNotes[role])) answer.handoffNotes[role] = "";
    }
    return changed;
  }
  return { active, rejects, review };
}
