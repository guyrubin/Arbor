import { translate } from "../../lib/i18n";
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
      <p className="small">{translate(lang, "familyPractice.FamilyPractice.from-your-last-rated-step")}</p>
      <p dir="auto" className="my-2">{last.recommendation}</p>
      <button type="button" className="min-h-11 ds-link" onClick={() => {
        if (outcome === "not_attempted") { setLater(last.id); return; }
        const instruction = outcome === "did_not_help"
          ? (translate(lang, "familyPractice.FamilyPractice.we-tried-this-and-it"))
          : outcome === "somewhat"
          ? (translate(lang, "familyPractice.FamilyPractice.this-partly-helped-ask-me"))
          : outcome === "helped"
          ? (translate(lang, "familyPractice.FamilyPractice.this-helped-how-can-we"))
          : (translate(lang, "familyPractice.FamilyPractice.first-ask-whether-we-got"));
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
