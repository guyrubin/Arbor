import React, { useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { isObservationAction, type ActionOutcome } from "../../actionLoop/model";
import SkillPractice from "./SkillPractice";
import PracticeStory from "../stories/PracticeStory";
import PracticeGame from "./PracticeGame";
import SpeechPractice from "./SpeechPractice";
import CarePreview from "./CarePreview";
import MomentCompare from "./MomentCompare";

type Lang = "en" | "he";
const decisions = {
  helped: ["Try the same approach again", "לנסות שוב את מה שעזר"],
  somewhat: ["Which part should we keep?", "איזה חלק כדאי לשמור?"],
  did_not_help: ["Try a different approach", "לנסות דרך אחרת"],
  not_attempted: ["Leave it for later", "להשאיר לפעם אחרת"],
  not_today: ["What happened last time?", "מה קרה בפעם הקודמת?"],
} satisfies Record<ActionOutcome, string[]>;

export default function FamilyPractice({ lang }: { lang: Lang }) {
  const { actionLoop, actionLoopConfirmed, seedCoach } = useArbor();
  const [later, setLater] = useState("");
  const he = lang === "he";
  const last = actionLoopConfirmed && actionLoop.find(row =>
    row.status === "completed" && row.outcome && !isObservationAction(row) &&
    ["today-guidance", "coach", "plan", "digest", "learn-read"].includes(row.source));
  const outcome = last && last.outcome;
  return <div className="grid gap-2 py-3 text-start" dir={he ? "rtl" : "ltr"}>
    {last && outcome && later !== last.id && <div className="rounded-2xl p-4" style={{background:"var(--arbor-green-soft)"}}>
      <p className="small">{he ? "מהצעד האחרון שסימנתם" : "From your last rated step"}</p>
      <p dir="auto" className="my-2">{last.recommendation}</p>
      <button type="button" className="min-h-11 ds-link" onClick={() => {
        if (outcome === "not_attempted") { setLater(last.id); return; }
        const instruction = outcome === "did_not_help"
          ? (he ? "ניסינו וזה לא עזר. אפשר דרך אחרת לאותה מטרה?" : "We tried this and it didn’t help. Suggest a different method for the same goal.")
          : outcome === "somewhat"
          ? (he ? "זה עזר חלקית. קודם שאלו אותי מה עזר." : "This partly helped. Ask me which part helped before adapting it.")
          : outcome === "helped"
          ? (he ? "זה עזר. איך נחזור על זה היום?" : "This helped. How can we repeat it today?")
          : (he ? "בואו נברר קודם אם הספקנו לנסות." : "First ask whether we got a chance to try this.");
        seedCoach({ source:"family-practice", prompt: instruction + "\n" + last.recommendation });
      }}>{decisions[outcome][he ? 1 : 0]}</button>
    </div>}
    <SkillPractice lang={lang} />
    <div className="divide-y divide-current/10">
      <MomentCompare lang={lang} />
      <PracticeStory />
      <PracticeGame lang={lang} />
      <SpeechPractice lang={lang} />
      <CarePreview lang={lang} />
    </div>
  </div>;
}
