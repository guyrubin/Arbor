import { useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { useAuth } from "../../context/AuthContext";
import type { BehaviorLog } from "../../types";
import { fmtDayLong } from "../../lib/formatDate";
import { findTeacherBlockedTerm, findHandoffFinding } from "../../lib/clinicalScan";

type Lang = "en" | "he";
type Audience = "home" | "visit";

// A preview never copies the log object. Editing or removing a note invalidates its selection.
export function careChoices(logs: readonly BehaviorLog[], uid?: string) {
  return logs.flatMap(row => {
    if (row.contentSource || row.captureSource || row.shareGrantId || (row.authorUid && row.authorUid !== uid)) return [];
    const text = typeof row.notes === "string" ? row.notes.trim() : "";
    if (!text || !Number.isFinite(Date.parse(row.timestamp)) || findTeacherBlockedTerm(text) || findHandoffFinding(text)) return [];
    return [{ key: JSON.stringify([row.id, row.timestamp, text]), at: row.timestamp, text }];
  }).slice(0, 8);
}

export function careDraft(rows: ReturnType<typeof careChoices>, selected: readonly string[], audience: Audience, lang: Lang) {
  const he = lang === "he";
  const picked = rows.filter(row => selected.includes(row.key));
  if (!picked.length) return [];
  if (audience === "home") return [
    he ? "הרגעים האלה משכו את תשומת ליבי." : "These moments caught my attention.",
    ...picked.map(row => row.text),
    he ? "מה ראית כשזה קרה? מה כדאי לנסות יחד?" : "What did you notice? What could we try together?",
  ];
  return [
    he ? "תצפיות מהיומן המשפחתי" : "Observations from our family journal",
    ...picked.slice().reverse().map(row => fmtDayLong(row.at, lang) + " — " + row.text),
    he ? "למה כדאי לשים לב עד הפגישה הבאה?" : "What should we look for before our next visit?",
  ];
}

export default function CarePreview({ lang }: { lang: Lang }) {
  const { childProfile, behaviorLogs, logsConfirmed } = useArbor();
  const { user, loading, firebaseEnabled } = useAuth();
  if (!logsConfirmed || !childProfile?.id || (firebaseEnabled && (loading || !user))) return null;
  const rows = careChoices(behaviorLogs, user?.uid);
  if (!rows.length) return null;
  return <Picker key={JSON.stringify([user?.uid, childProfile.id, lang])} rows={rows} lang={lang} />;
}

function Picker({ rows, lang }: { rows: ReturnType<typeof careChoices>; lang: Lang }) {
  const he = lang === "he";
  const [selected, setSelected] = useState<string[]>([]);
  const [audience, setAudience] = useState<Audience>("home");
  const draft = careDraft(rows, selected, audience, lang);
  return <details dir={he ? "rtl" : "ltr"} data-care-preview="" onToggle={e => {
    if (!e.currentTarget.open) setSelected([]);
  }}>
    <summary className="cursor-pointer py-3 font-semibold">{he ? "להתכונן לשיחה" : "Prepare for a conversation"}</summary>
    <p className="small">{he ? "בחרו רגעים מהיומן לתצוגה מקדימה בלבד. שום דבר לא נשלח." : "Choose journal moments for a private preview. Nothing is sent."}</p>
    <div className="flex flex-wrap gap-2 py-2">
      {(["home", "visit"] as const).map(a => <button key={a} type="button" className="min-h-11 rounded-full border px-4 aria-pressed:bg-emerald-100"
        aria-pressed={a === audience} onClick={() => setAudience(a)}>
        {a === "home" ? (he ? "בין ההורים" : "With a co-parent") : (he ? "בפגישה מקצועית" : "At a professional visit")}
      </button>)}
    </div>
    {rows.map(row => <label key={row.key} className="flex min-h-11 cursor-pointer items-center gap-2 py-1">
      <input type="checkbox" checked={selected.includes(row.key)}
        onChange={e => setSelected(e.target.checked ? [...selected, row.key] : selected.filter(k => k !== row.key))} />
      <span dir="auto" className="min-w-0 break-words">{fmtDayLong(row.at, lang)} · {row.text}</span>
    </label>)}
    {draft.length > 0 && <div className="space-y-2 rounded-xl border p-3" aria-live="polite">
      {draft.map((line, i) => <p key={i} dir="auto" className="break-words">{line}</p>)}
      <button type="button" className="ds-link min-h-11" onClick={() => setSelected([])}>{he ? "ניקוי הבחירה" : "Clear selection"}</button>
    </div>}
  </details>;
}
