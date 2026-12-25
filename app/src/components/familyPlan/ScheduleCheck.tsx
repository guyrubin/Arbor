import React, { useState } from "react";
import type { FamilyPlanDate } from "../../lib/familyPlan/model";

function clock(value: string) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return NaN;
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
}

export function compareTimes(a: string, endA: string, b: string, endB: string, travel: string, rest: string) {
  const start = clock(a), finish = clock(endA), next = clock(b), until = clock(endB);
  if (![start, finish, next, until].every(Number.isFinite)) return { kind: "missing" } as const;
  if (start >= finish || next >= until || next < start) return { kind: "order" } as const;
  const overlap = Math.max(0, Math.min(finish, until) - next);
  if (![travel, rest].every(n => /^\d{1,4}$/.test(n) && Number(n) <= 1440)) {
    return { kind: "unknown", overlap } as const;
  }
  const earliest = finish + Number(travel) + Number(rest);
  return { kind: "known", overlap, margin: next - earliest, earliest, latestEnd: earliest + until - next } as const;
}

const en = {
  title: "Can one person do both?", other: "Compare with", end: "Ends at",
  intro: "Same day only. Check two commitments without changing the plan or asking anyone.",
  travel: "Travel (min)", rest: "Keep free (min)", hint: "Enter 0 for none. Leave unknown times blank.",
  missing: "Enter both end times.", order: "Each end must follow its start on the same day.",
  overlap: "Minutes overlapping", unknown: "Add travel and free time to check the gap.",
  short: "Minutes short", exact: "Exact fit with the time set aside.", spare: "Extra minutes",
  move: "If the second can move, try", late: "Moving the second would cross into tomorrow.",
  note: "Check availability and other plans before making a change.", reset: "Clear estimates",
};
const he: typeof en = {
  title: "אפשר להספיק את שניהם לבד?", other: "השוואה עם", end: "שעת סיום",
  intro: "בדיקה של שתי התחייבויות באותו יום בלבד. התוכנית לא משתנה ולא נשלחת בקשה.",
  travel: "נסיעה (דקות)", rest: "זמן פנוי לשמור (דקות)", hint: "אם אין צורך בזמן נוסף, כתבו 0. אם לא ידוע, השאירו ריק.",
  missing: "הזינו את שתי שעות הסיום.", order: "כל שעת סיום צריכה להיות אחרי שעת ההתחלה באותו יום.",
  overlap: "דקות חפיפה", unknown: "הוסיפו זמן נסיעה וזמן פנוי כדי לבדוק את המרווח.",
  short: "דקות חסרות", exact: "מתאים בדיוק, כולל הזמן ששמרתם.", spare: "דקות שנותרו",
  move: "אם אפשר להזיז את ההתחייבות השנייה, נסו", late: "הזזת ההתחייבות השנייה תגלוש למחר.",
  note: "לפני שינוי בדקו זמינות ותוכניות אחרות.", reset: "ניקוי ההערכות",
};
const display = (n: number) => [Math.floor(n / 60), n % 60].map(v => String(v).padStart(2, "0")).join(":");
const field: React.CSSProperties = { width: "100%", minWidth: 0, minHeight: 44, boxSizing: "border-box", borderRadius: 10, paddingInline: 8, border: "1px solid currentColor", background: "transparent", color: "inherit", fontSize: 16 };

export function ScheduleCheck({ item, dates, lang }: { item: FamilyPlanDate; dates: readonly FamilyPlanDate[]; lang: string }) {
  const [id, select] = useState("");
  const t = lang === "he" ? he : en;
  const others = dates.filter(d => d.id !== item.id && d.date === item.date && d.status === "open" && !d.pendingChange && d.time)
    .sort((a, b) => Math.abs(clock(a.time!) - clock(item.time!)) - Math.abs(clock(b.time!) - clock(item.time!)));
  if (!others.length || !item.time || item.pendingChange || item.status !== "open") return null;
  const other = others.find(d => d.id === id) ?? others[0];
  const pair = [item, other].sort((a, b) => clock(a.time!) - clock(b.time!));
  return <details className="fb-sec" data-testid="schedule-check">
    <summary style={{ cursor: "pointer", lineHeight: "44px" }}><strong>{t.title}</strong></summary>
    <p className="small">{t.intro}</p>
    {others.length > 1 && <label>{t.other}
      <select style={field} value={other.id} onChange={e => select(e.target.value)}>
        {others.map(d => <option key={d.id} value={d.id}>{d.time} · {d.title}</option>)}
      </select>
    </label>}
    <Estimates key={JSON.stringify(pair.map(d => [d.id, d.version, d.date, d.time]))} pair={pair} t={t} />
  </details>;
}

function Estimates({ pair, t }: { pair: FamilyPlanDate[]; t: typeof en }) {
  const [values, set] = useState(["", "", "", ""]);
  const result = compareTimes(pair[0].time!, values[0], pair[1].time!, values[1], values[2], values[3]);
  const input = (i: number) => <input style={field} dir="ltr" type={i < 2 ? "time" : "text"} inputMode={i < 2 ? undefined : "numeric"}
    maxLength={i < 2 ? undefined : 4} value={values[i]} onChange={e => set(values.map((v, j) => i === j ? e.target.value : v))} />;
  return <div className="fp-col" style={{ gap: 10, overflowWrap: "anywhere" }}>
    {pair.map((d, i) => <label key={d.id}><bdi>{d.time} · {d.title}</bdi> — {t.end}{input(i)}</label>)}
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 115px), 1fr))", gap: 8, alignItems: "end" }}>
      <label>{t.travel}{input(2)}</label><label>{t.rest}{input(3)}</label>
    </div>
    <span className="small">{t.hint}</span>
    <div role="status" aria-atomic="true">
      {result.kind === "missing" || result.kind === "order" ? t[result.kind] : <>
        {result.overlap > 0 && <div>{t.overlap} · <bdi>{result.overlap}</bdi></div>}
        {result.kind === "unknown" ? t.unknown : result.margin < 0 ? <>
          <strong>{t.short} · <bdi>{-result.margin}</bdi></strong>
          <div>{result.latestEnd >= 1440 ? t.late : <>{t.move} <bdi dir="ltr">{display(result.earliest)}–{display(result.latestEnd)}</bdi></>}</div>
        </> : result.margin === 0 ? t.exact : <>{t.spare} · <bdi>{result.margin}</bdi></>}
        <p className="small">{t.note}</p>
      </>}
    </div>
    <button type="button" className="btn ghost sm" onClick={() => set(["", "", "", ""])}>{t.reset}</button>
  </div>;
}
