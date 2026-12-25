import React, { useState } from "react";

export function margin(values: string[]): number | null {
  if (values.length !== 4 || values.some(v => !/^\d{1,4}$/.test(v) || Number(v) > 1440)) return null;
  const [left, travel, buffer, finish] = values.map(Number);
  return left - travel - buffer - finish;
}

const en = {
  title: "Can we finish before leaving?", labels: ["Minutes until arrival deadline", "Travel", "Extra time", "Time to finish"],
  hint: "Use minutes. Enter 0 if none. Nothing is saved.", gap: "Minutes short", free: "Minutes to spare",
  exact: "It fits exactly, including the extra time.", protect: "Keep the creation safe instead", back: "Check the timing again",
  choice: "Ask which part must stay intact. Can it stay there safely, or can you move the base together?",
  ask: "Plan a way to protect it with Arbor", reset: "Reset",
  prompt: "We want to leave on time and keep unfinished work safe. Help us agree what to protect. Ask before assuming it can be moved or that anyone has agreed to help.",
};
const he = {
  title: "נספיק לסיים לפני שיוצאים?", labels: ["דקות עד שצריך להגיע", "זמן בדרך", "מרווח ביטחון", "זמן לסיום"],
  hint: "הזמן בדקות. אם אין צורך, מזינים 0. הנתונים לא נשמרים.", gap: "דקות חסרות", free: "דקות שיישארו",
  exact: "זה מתאים בדיוק, כולל מרווח הביטחון.", protect: "במקום לסיים, נשמור על היצירה", back: "נבדוק שוב את הזמנים",
  choice: "איזה חלק חשוב להשאיר שלם? אפשר להשאיר אותו כאן בבטחה או להזיז יחד את הבסיס?",
  ask: "נתכנן עם ארבור איך לשמור על היצירה", reset: "איפוס",
  prompt: "חשוב לנו לצאת בזמן ולשמור על יצירה שעוד לא הושלמה. נעזור זה לזה להחליט על מה לשמור. לפני שמציעים להזיז אותה או להיעזר במישהו, צריך לברר אם זה אפשרי ומוסכם.",
};

export function DepartureCheck({ lang, ask }: { lang: string; ask: (prompt: string) => void }) {
  const t = lang === "he" ? he : en;
  const [values, set] = useState(["", "", "", ""]);
  const [protect, choose] = useState(false);
  const spare = margin(values);
  return <details className="fb-sec" data-testid="departure-check">
    <summary style={{ cursor:"pointer", fontWeight:600 }}>{t.title}</summary>
    {protect ? <>
      <p role="status">{t.choice}</p>
      <button type="button" className="fb-ask" onClick={() => ask(t.prompt)}>{t.ask}</button>
      <button type="button" className="ds-link" onClick={() => choose(false)}>{t.back}</button>
    </> : <>
      <p className="small">{t.hint}</p>
      {t.labels.map((label, i) => <label key={i} style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:8, marginBlock:6 }}>
        {label}<input inputMode="numeric" maxLength={4} dir="ltr" style={{ width:72, minHeight:44, textAlign:"center", border:"1px solid currentColor", borderRadius:10 }}
          value={values[i]} onChange={e => set(values.map((v, j) => i === j ? e.target.value : v))}/>
      </label>)}
      <p role="status">{spare === null ? "" : spare === 0 ? t.exact : <>{spare < 0 ? t.gap : t.free} <bdi>{Math.abs(spare)}</bdi></>}</p>
      <button type="button" className="fb-ask" onClick={() => choose(true)}>{t.protect}</button>
      <button type="button" className="ds-link" onClick={() => set(["","","",""])}>{t.reset}</button>
    </>}
  </details>;
}
