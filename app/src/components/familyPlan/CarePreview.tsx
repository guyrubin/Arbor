import { translate } from "../../lib/i18n";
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
    translate(lang, "familyPractice.CarePreview.these-moments-caught-my-attention"),
    ...picked.map(row => row.text),
    translate(lang, "familyPractice.CarePreview.what-did-you-notice-what"),
  ];
  return [
    translate(lang, "familyPractice.CarePreview.observations-from-our-family-journal"),
    ...picked.slice().reverse().map(row => fmtDayLong(row.at, lang) + " — " + row.text),
    translate(lang, "familyPractice.CarePreview.what-should-we-look-for"),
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
    <summary className="cursor-pointer py-3 font-semibold">{translate(lang, "familyPractice.CarePreview.prepare-for-a-conversation")}</summary>
    <p className="small">{translate(lang, "familyPractice.CarePreview.choose-journal-moments-for-a")}</p>
    <div className="flex flex-wrap gap-2 py-2">
      {(["home", "visit"] as const).map(a => <button key={a} type="button" className="min-h-11 rounded-full border px-4 aria-pressed:bg-emerald-100"
        aria-pressed={a === audience} onClick={() => setAudience(a)}>
        {a === "home" ? (translate(lang, "familyPractice.CarePreview.with-a-co-parent")) : (translate(lang, "familyPractice.CarePreview.at-a-professional-visit"))}
      </button>)}
    </div>
    {rows.map(row => <label key={row.key} className="flex min-h-11 cursor-pointer items-center gap-2 py-1">
      <input type="checkbox" checked={selected.includes(row.key)}
        onChange={e => setSelected(e.target.checked ? [...selected, row.key] : selected.filter(k => k !== row.key))} />
      <span dir="auto" className="min-w-0 break-words">{fmtDayLong(row.at, lang)} · {row.text}</span>
    </label>)}
    {draft.length > 0 && <div className="space-y-2 rounded-xl border p-3" aria-live="polite">
      {draft.map((line, i) => <p key={i} dir="auto" className="break-words">{line}</p>)}
      <button type="button" className="ds-link min-h-11" onClick={() => setSelected([])}>{translate(lang, "familyPractice.CarePreview.clear-selection")}</button>
    </div>}
  </details>;
}
