import { translate } from "../../lib/i18n";
import { useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { fmtDay } from "../../lib/formatDate";
import type { BehaviorLog } from "../../types";

type Lang = "en" | "he";
const places = {
  Home: { en: "At home", he: "בבית" }, School: { en: "At school", he: "במסגרת החינוכית" },
  Transit: { en: "On the way", he: "בדרך" }, Public: { en: "Out and about", he: "מחוץ לבית" },
};

// Only a closed set of places can reach the initial draft. Dates stay in the picker.
export function comparisonOptions(logs: BehaviorLog[], lang: Lang) {
  return logs.flatMap(row => {
    if (!row.id || row.captureSource || row.shareGrantId || row.contentSource || !row.context ||
      !Object.prototype.hasOwnProperty.call(places, row.context) || !Number.isFinite(Date.parse(row.timestamp))) return [];
    return [{ key: JSON.stringify([row.id, row.timestamp, row.context]), date: fmtDay(row.timestamp, lang), place: places[row.context][lang] }];
  }).slice(0, 16);
}

export function compareQuestion(a: string, b: string, lang: Lang) {
  return lang === "he"
    ? `שני רגעים: ${a} וגם ${b}. שאלו אותי מה קרה בכל רגע, ואז עזרו לי לחשוב על פעם שבה זה היה אחרת. נתמקד בנסיבות בלי להסיק תכונות אופי.`
    : `Two moments: ${a} and ${b}. Ask me what happened each time, then help me find a time it went differently. Focus on the circumstances without assigning a trait.`;
}

export default function MomentCompare({ lang }: { lang: Lang }) {
  const { childProfile, behaviorLogs, logsLoaded, seedCoach, chatInput } = useArbor();
  const [selected, setSelected] = useState<string[]>([]);
  const he = lang === "he";
  if (!logsLoaded) return null;
  const options = comparisonOptions(behaviorLogs, lang);
  if (options.length < 2) return null;
  const pair = selected.map(key => options.find(o => o.key === key)).filter(o => !!o);
  const valid = pair.map(o => o.key);
  return <details dir={he ? "rtl" : "ltr"} data-moment-compare="" onToggle={e => { if (!e.currentTarget.open) setSelected([]); }}>
    <summary className="cursor-pointer py-3 font-semibold">{translate(lang, "familyPractice.MomentCompare.what-changed-between-two-moments")}</summary>
    <fieldset className="grid max-h-52 overflow-auto">
      <legend>{translate(lang, "familyPractice.MomentCompare.choose-two-moments-only-the")}</legend>
      {options.map(o => <label key={o.key} className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={valid.includes(o.key)} disabled={pair.length === 2 && !valid.includes(o.key)}
          onChange={e => setSelected(e.target.checked ? [...valid, o.key] : valid.filter(k => k !== o.key))} />
        {o.place} · {o.date}
      </label>)}
    </fieldset>
    {pair.length === 2 && <Draft key={JSON.stringify([childProfile.id, lang, valid])} lang={lang}
      initial={compareQuestion(pair[0].place, pair[1].place, lang)}
      occupied={!!chatInput?.trim()} onReview={prompt => seedCoach({ source: "moment-compare", prompt })} />}
  </details>;
}

function Draft({ initial, lang, occupied, onReview }: { initial: string; lang: Lang; occupied: boolean; onReview: (text: string) => void }) {
  const [text, setText] = useState(initial);
  const he = lang === "he";
  return <div className="grid gap-2 py-3">
    <textarea className="rounded-xl border p-3" rows={5} maxLength={700} aria-label={translate(lang, "familyPractice.MomentCompare.edit-question")}
      value={text} onChange={e => setText(e.target.value)} />
    {occupied && <p>{translate(lang, "familyPractice.MomentCompare.finish-the-open-conversation-draft")}</p>}
    <button type="button" className="ds-link min-h-11" disabled={occupied || !text.trim()}
      onClick={() => onReview(text.trim())}>{translate(lang, "familyPractice.MomentCompare.review-draft-in-chat")}</button>
  </div>;
}
