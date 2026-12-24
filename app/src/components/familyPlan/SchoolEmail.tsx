import React, { useId, useState } from "react";
import { schoolEmailBody } from "../../lib/familyPlan/schoolEmail";
import type { Lang } from "./format";

const copy = {
  en: {
    label: "Paste a school email",
    hint: "Paste one message. This device removes common address headers and quoted replies. Check what remains before sending anything to Arbor.",
    preview: "Review text", cancel: "Discard", empty: "No message text found. Paste just the part with the school dates.",
  },
  he: {
    label: "הדבקת מייל מבית הספר",
    hint: "הדביקו הודעה אחת. המכשיר יסיר שדות כתובת נפוצים ותשובות מצוטטות. בדקו מה נשאר לפני שליחה לארבור.",
    preview: "בדיקת הטקסט", cancel: "מחיקה", empty: "לא נמצא תוכן בהודעה. הדביקו רק את החלק עם התאריכים.",
  },
};

/** The raw paste lives only in this step. Even a cleaned body needs a second tap. */
export function SchoolEmail({ lang, onText, onCancel }: {
  lang: Lang; onText: (body: string) => void; onCancel: () => void;
}) {
  const c = copy[lang];
  const id = useId();
  const [raw, setRaw] = useState("");
  const body = schoolEmailBody(raw);
  return (
    <div className="fp-col" data-testid="family-email">
      <label className="fp-field">
        {c.label}
        <textarea autoFocus dir="auto" rows={6} value={raw} autoComplete="off" spellCheck={false}
          aria-describedby={id} onChange={event => setRaw(event.target.value)} />
      </label>
      <p id={id} className="small">{c.hint}</p>
      {raw.trim() && !body && <p className="fp-err" role="status">{c.empty}</p>}
      <div className="fp-actions">
        <button type="button" className="btn primary" disabled={!body} onClick={() => onText(body)}>{c.preview}</button>
        <button type="button" className="btn ghost" onClick={onCancel}>{c.cancel}</button>
      </div>
    </div>
  );
}
