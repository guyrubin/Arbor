import React, { useState } from "react";

export function margin(values: string[]): number | null {
  if (values.length !== 4 || values.some(v => !minutes(v))) return null;
  const [left, travel, buffer, finish] = values.map(Number);
  return left - travel - buffer - finish;
}

const en = {
  title: "Can we finish before leaving?", labels: ["Minutes until arrival deadline", "Travel", "Extra time", "Time to finish"],
  hint: "Use minutes. Enter 0 if none. Nothing is saved.", gap: "Minutes short", free: "Minutes to spare",
  exact: "It fits exactly, including the extra time.", protect: "Keep the creation safe instead", back: "Check the timing again",
  choice: "Ask which part must stay intact. Can it stay there safely, or can you move the base together?",
  ask: "Plan a way to protect it with Arbor", reset: "Reset",
  action: "Which option should we check?", options: ["Ask what needs to stay intact", "Leave it in place if safe", "Move together if safe and agreed", "Finish it before leaving"],
  duration: "Minutes to protect it", unknown: "Unknown", invalid: "Use whole minutes from 0 to 1440.",
  departure: "Leave within this many minutes to keep the extra time", late: "Minutes past the planned departure",
  selected: "For this option", check: "What happened? You can change either answer here.",
  left: "Did we leave on time?", safe: "Did the creation stay intact?", answers: ["No answer yet", "Yes", "No", "Unsure"],
  next: ["Ask what matters most before suggesting a step.", "Ask if the spot is safe and the creation can stay there.", "Check that moving it is safe and everyone involved agrees.", "Check whether finishing still fits."],
  prompt: "We want to leave on time and protect unfinished work. Estimates in minutes.",
  observed: "Start with both reported results. Keep what worked and change only what didn’t work. Do not infer a difficulty in the child. Consider this idea for next time.",
  coach: "Suggest one reversible step. If time is short, offer a smaller option. Do not assume agreement or assign anyone.",
  review: [
    "Next time, mark the stopping point earlier and keep the same way of protecting the work if it still fits.",
    "Keep the departure time. Before starting next time, find a safe place where the work can stay.",
    "Before starting next time, choose a safe spot and agree when to stop. Check the timing again.",
    "Ask which part helped before trying it again.",
  ],
  revise: "Changing the option or timing clears these answers.", draft: "Review the draft for Arbor",
};
const he = {
  title: "נספיק לסיים לפני שיוצאים?", labels: ["דקות עד שצריך להגיע", "זמן בדרך", "מרווח ביטחון", "זמן לסיום"],
  hint: "הזמן בדקות. אם אין צורך, מזינים 0. הנתונים לא נשמרים.", gap: "דקות חסרות", free: "דקות שיישארו",
  exact: "זה מתאים בדיוק, כולל מרווח הביטחון.", protect: "במקום לסיים, נשמור על היצירה", back: "נבדוק שוב את הזמנים",
  choice: "איזה חלק חשוב להשאיר שלם? אפשר להשאיר אותו כאן בבטחה או להזיז יחד את הבסיס?",
  ask: "נתכנן עם ארבור איך לשמור על היצירה", reset: "איפוס",
  action: "איזו אפשרות נבדוק?", options: ["נברר מה חשוב להשאיר שלם", "נשאיר במקום אם זה בטוח", "נעביר יחד אם בטוח ומוסכם", "נסיים לפני היציאה"],
  duration: "דקות לשמירה על היצירה", unknown: "לא ידוע", invalid: "יש להזין דקות שלמות בין 0 ל־1440.",
  departure: "כדי לשמור על מרווח הביטחון צריך לצאת בתוך מספר הדקות הבא", late: "דקות שעברו מאז שעת היציאה המתוכננת",
  selected: "באפשרות הזאת", check: "מה קרה בפועל? אפשר לתקן כל תשובה בנפרד.",
  left: "יצאנו בזמן?", safe: "היצירה נשארה שלמה?", answers: ["עוד אין תשובה", "כן", "לא", "לא בטוחים"],
  next: ["לפני שמציעים צעד, כדאי לשאול מה הכי חשוב לשמור.", "צריך לבדוק אם המקום בטוח ואם אפשר להשאיר שם את היצירה.", "צריך לברר אם בטוח להזיז את היצירה ואם כל המעורבים מסכימים.", "צריך לבדוק אם עדיין יש זמן לסיים."],
  prompt: "חשוב לנו לצאת בזמן ולשמור על יצירה שעוד לא הושלמה. הערכות הזמן בדקות.",
  observed: "נתחיל משתי התוצאות שדיווחנו עליהן. נשמור על מה שהצליח ונשנה רק את מה שלא עבד. אין להסיק מכך על קושי של הילד. נשקול את הרעיון הבא לפעם הבאה.",
  coach: "נרצה צעד אחד שאפשר לבטל. אם הזמן קצר, נרצה אפשרות קטנה יותר. אין להניח שיש הסכמה או להטיל אחריות על מישהו.",
  review: [
    "בפעם הבאה נקבע זמן עצירה מוקדם יותר ונשמור על היצירה באותה דרך אם זה עדיין מתאים.",
    "נשמור על שעת היציאה. לפני שמתחילים בפעם הבאה נמצא מקום בטוח שבו היצירה יכולה להישאר.",
    "בפעם הבאה נבחר מראש מקום בטוח ונסכים מתי לעצור. נבדוק שוב את הזמנים.",
    "נברר מה עזר לפני שננסה שוב.",
  ],
  revise: "שינוי האפשרות או הזמנים ימחק את התשובות האלה.", draft: "בדיקת הטיוטה לארבור",
};

const minutes = (s: string) => /^\d{1,4}$/.test(s) && Number(s) <= 1440;

export function departurePlan(lang: string, values: string[], option: number, duration: string, results: number[]) {
  const t = lang === "he" ? he : en;
  const timing = values.slice(0, 3);
  const available = margin([...timing, "0"]);
  const cost = option === 3 ? values[3] : option === 0 ? "" : duration;
  const remaining = margin([...timing, cost]);
  const show = (v: string) => minutes(v) ? Number(v) : t.unknown;
  const leave = available === null ? "" : (available < 0 ? t.late : t.departure) + " · " + Math.abs(available);
  const fit = remaining === null ? t.unknown : remaining === 0 ? t.exact :
    (remaining < 0 ? t.gap : t.free) + " · " + Math.abs(remaining);
  // Only reason from two explicit answers. No result is inferred from the estimates.
  const [left, intact] = results;
  const review = left === 2 && intact === 1 ? t.review[0] : left === 1 && intact === 2 ? t.review[1]
    : left === 2 && intact === 2 ? t.review[2] : left === 1 && intact === 1 ? t.review[3] : "";
  const draft = [
    t.prompt, ...t.labels.map((label, i) => label + " " + show(values[i]) + "."),
    leave && leave + ".", t.options[option] + ".",
    (option === 1 || option === 2) && t.duration + " " + show(duration) + ".",
    option !== 0 && t.selected + " · " + fit + ".",
    ...[t.left, t.safe].map((q, i) => results[i] ? q + " " + t.answers[results[i]] + "." : ""),
    review && t.observed, review, t.next[option], t.coach,
  ].filter(Boolean).join(" ");
  return { leave, fit, draft, review };
}

export function DepartureCheck({ lang, ask }: { lang: string; ask: (prompt: string) => void }) {
  const t = lang === "he" ? he : en;
  const [values, set] = useState(["", "", "", ""]);
  const [protect, choose] = useState(false);
  const [option, setOption] = useState(0);
  const [duration, setDuration] = useState("");
  const [results, setResults] = useState([0, 0]);
  const reset = () => {
    set(["", "", "", ""]);
    setOption(0);
    setDuration("");
    setResults([0, 0]);
    choose(false);
  };
  const spare = margin(values);
  const plan = departurePlan(lang, values, option, duration, results);
  const selectStyle = { display: "block", width: "100%", minHeight: 44, marginBlock: 6, color: "inherit", background: "var(--arbor-paper-elevated)" };
  return <details className="fb-sec" data-testid="departure-check">
    <summary style={{ paddingBlock:11, cursor:"pointer", fontWeight:600 }}>{t.title}</summary>
    {protect ? <>
      <p>{t.choice}</p>
      <label>{t.action}
        <select style={selectStyle} value={option} onChange={e => {
          setOption(Number(e.target.value));
          setDuration("");
          setResults([0, 0]);
        }}>{t.options.map((label, i) => <option key={i} value={i}>{label}</option>)}</select>
      </label>
      {(option === 1 || option === 2) && <label>{t.duration}
        <input style={selectStyle} inputMode="numeric" dir="ltr" maxLength={4} value={duration}
          aria-invalid={!!duration && !minutes(duration)}
          onChange={e => { setDuration(e.target.value); setResults([0, 0]); }}/>
      </label>}
      <div role="status">
        {plan.leave && <p>{plan.leave}</p>}
        {option !== 0 && <p>{t.selected} · {duration && !minutes(duration) ? t.invalid : plan.fit}</p>}
      </div>
      <details data-testid="departure-results">
        <summary style={{ paddingBlock:11, cursor:"pointer" }}>{t.check}</summary>
        {[t.left, t.safe].map((q, i) => <label key={i}>{q}
          <select style={selectStyle} value={results[i]} onChange={e => setResults(results.map((v, j) => i === j ? Number(e.target.value) : v))}>
            {t.answers.map((label, j) => <option key={j} value={j}>{label}</option>)}
          </select>
        </label>)}
        <p aria-live="polite" data-testid="departure-review">{plan.review}</p>
      </details>
      <p className="small">{t.revise}</p>
      <details><summary style={{ paddingBlock:11, cursor:"pointer" }}>{t.draft}</summary><p data-testid="departure-draft">{plan.draft}</p></details>
      <button type="button" className="fb-ask" onClick={() => ask(plan.draft)}>{t.ask}</button>
      <button type="button" className="ds-link" onClick={() => choose(false)}>{t.back}</button>
      <button type="button" className="ds-link" onClick={reset}>{t.reset}</button>
    </> : <>
      <p className="small">{t.hint}</p>
      {t.labels.map((label, i) => <label key={i} style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:8, marginBlock:6 }}>
        {label}<input inputMode="numeric" maxLength={4} dir="ltr" style={{ width:72, minHeight:44, textAlign:"center", border:"1px solid currentColor", borderRadius:10 }}
          value={values[i]} aria-invalid={!!values[i] && !minutes(values[i])}
          onChange={e => { set(values.map((v, j) => i === j ? e.target.value : v)); setResults([0, 0]); }}/>
      </label>)}
      <p role="status">{spare === null ? (values.some(v => v && !minutes(v)) ? t.invalid : "") : spare === 0 ? t.exact : <>{spare < 0 ? t.gap : t.free} <bdi>{Math.abs(spare)}</bdi></>}</p>
      <button type="button" className="fb-ask" onClick={() => choose(true)}>{t.protect}</button>
      <button type="button" className="ds-link" onClick={reset}>{t.reset}</button>
    </>}
  </details>;
}
