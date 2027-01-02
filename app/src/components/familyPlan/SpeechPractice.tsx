import { useState } from "react";
import { EXPRESS_PROMPTS, type ExpressPrompt } from "../../practice/playContent";

type Lang = "en" | "he";
type Choice = "more" | "switch";
const modes: ExpressPrompt["kind"][] = ["question", "scene", "story-starter"];

// Only use the parent's choice to navigate the existing Express bank.
// No recording, attempt history, inference about the child or network call.
export function nextConversation(current: ExpressPrompt, choice: Choice) {
  const kind = choice === "more" ? current.kind : modes[(modes.indexOf(current.kind) + 1) % modes.length];
  const pool = EXPRESS_PROMPTS.filter(p => p.kind === kind);
  return pool[(pool.findIndex(p => p.id === current.id) + 1) % pool.length] ?? current;
}

export default function SpeechPractice({ lang }: { lang: Lang }) {
  const he = lang === "he";
  const [card, setCard] = useState<ExpressPrompt | null>(EXPRESS_PROMPTS[0]);
  const button = "min-h-11 rounded-full border px-4 text-sm font-semibold";
  return <details dir={he ? "rtl" : "ltr"} data-speech-practice="">
    <summary className="cursor-pointer py-3 font-semibold">{he ? "לפתוח בשיחה קצרה" : "Start a short conversation"}</summary>
    <div className="grid gap-3 pb-3">
      <div aria-live="polite" aria-atomic="true">
        {card ? <>
          <p className="font-semibold">{he ? card.promptHe : card.prompt}</p>
          <p className="mt-2 text-sm">{he ? card.parentTipHe : card.parentTip}</p>
        </> : <p>{he ? "נעצור כאן. אפשר לחזור כשיתאים לכם." : "Pause here. Come back when it suits you."}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {card ? <>
          <button type="button" className={button} onClick={() => setCard(nextConversation(card, "more"))}>{he ? "זה התאים לנו, עוד אחד" : "That worked, one more"}</button>
          <button type="button" className={button} onClick={() => setCard(nextConversation(card, "switch"))}>{he ? "ננסה דרך אחרת" : "Try a different approach"}</button>
          <button type="button" className={button} onClick={() => setCard(null)}>{he ? "לא עכשיו" : "Not now"}</button>
        </> : <button type="button" className={button} onClick={() => setCard(EXPRESS_PROMPTS[0])}>{he ? "להתחיל מחדש" : "Start again"}</button>}
      </div>
    </div>
  </details>;
}
