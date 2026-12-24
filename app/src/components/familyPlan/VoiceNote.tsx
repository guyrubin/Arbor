import React, { useEffect, useId, useRef, useState } from "react";
import { startDictation, type DictationPhase } from "../../lib/speech";
import { translate } from "../../lib/i18n";
import { RecordingLine } from "../ui/RecordingIndicator";
import { Icon } from "../ui/Icon";
import type { Lang } from "./format";

export const voiceCopy = {
  en: {
    intro: "Use your own voice in a quiet place. Say one date, for example “Class trip on Friday at nine.”",
    privacy: "This device turns speech into text. Arbor gets no audio. Check the words before sending them to Arbor’s AI to find dates.",
    start: "Start listening", stop: "Stop", cancel: "Discard", dismiss: "Back to typing",
    starting: "Waiting for the microphone…", recording: "Listening in English · up to 30 seconds", finishing: "Finishing…",
    unavailable: "On-device English dictation isn’t available here. Type or paste your message instead.",
    denied: "Microphone access is off. You can type or paste the message.",
    empty: "No words came through. Try again or type your message.",
    review: "Check names, dates and times. Remove private details before you send the text. Each date you keep includes its source line in the family plan.",
    long: "Use up to 4,000 characters in 60 lines or fewer, with at most 400 characters per line.",
    choose: "Choose what to keep. A co-parent with access to all children can also see the source line you keep with each date.",
    edit: "Edit voice note", editText: "Edit message", email: "Paste an email", emailText: "Email text to review",
    scope: "Arbor needs to verify the family plan before finding dates. Check your connection or add a date by hand.",
  },
  he: {
    intro: "דברו בקולכם במקום שקט. אמרו מועד אחד, למשל ״טיול כיתתי ביום שישי בתשע בבוקר״.",
    privacy: "המכשיר הזה ממיר דיבור לטקסט. ארבור לא מקבל הקלטה. בדקו את המילים לפני שליחתן לבינה המלאכותית של ארבור למציאת תאריכים.",
    start: "התחלת האזנה", stop: "עצירה", cancel: "מחיקה", dismiss: "חזרה להקלדה",
    starting: "ממתינים למיקרופון…", recording: "מקשיבים בעברית · עד 30 שניות", finishing: "מסיימים…",
    unavailable: "הכתבה בעברית במכשיר הזה אינה זמינה. אפשר להקליד או להדביק את ההודעה.",
    denied: "אין גישה למיקרופון. אפשר להקליד או להדביק את ההודעה.",
    empty: "לא נקלטו מילים. אפשר לנסות שוב או להקליד את ההודעה.",
    review: "בדקו שמות, תאריכים ושעות. מחקו פרטים אישיים לפני השליחה. כל תאריך שתשמרו יופיע בתוכנית המשפחתית עם שורת המקור שלו.",
    long: "אפשר להזין עד 4,000 תווים ב־60 שורות לכל היותר, ועד 400 תווים בשורה.",
    choose: "בחרו מה לשמור. הורה נוסף עם גישה לכל הילדים יוכל לראות גם את שורת המקור שנשמרת עם כל תאריך.",
    edit: "עריכת ההודעה הקולית", editText: "עריכת ההודעה", email: "הדבקת מייל", emailText: "תוכן המייל לבדיקה",
    scope: "נדרש אימות התוכנית המשפחתית לפני מציאת תאריכים. בדקו את החיבור או הוסיפו תאריך ידנית.",
  },
};

/** H05. A single, parent-initiated turn. Even a final transcript stays here until
 * recognition finishes. Discard, background and unmount cannot publish late words. */
export function VoiceNote({ lang, current, onText, onCancel }: {
  lang: Lang; current: () => boolean; onText: (words: string) => void; onCancel: () => void;
}) {
  const c = voiceCopy[lang];
  const id = useId();
  const [phase, setPhase] = useState<DictationPhase | null>(null);
  const [caption, setCaption] = useState("");
  const [problem, setProblem] = useState("");
  const session = useRef<AbortController | null>(null);
  const stop = useRef<() => void>(() => {});
  const cancel = () => {
    session.current?.abort();
    onCancel();
  };
  useEffect(() => {
    const hide = () => { if (document.hidden) cancel(); };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", cancel);
    return () => {
      session.current?.abort();
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", cancel);
    };
  }, []);

  const start = () => {
    if (session.current || !current() || document.hidden) return;
    const controller = new AbortController();
    session.current = controller;
    setProblem("");
    let words = "", failure = "";
    const timer = setTimeout(() => stop.current(), 30_000);
    controller.signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
    stop.current = startDictation({
      onPhase: setPhase,
      onInterim: setCaption,
      onResult: (value) => { words = value.trim(); },
      onError: (reason) => { failure = reason; },
      onEnd: () => {
        clearTimeout(timer);
        session.current = null;
        setPhase(null);
        setCaption("");
        if (!current() || document.hidden) { onCancel(); return; }
        if (!failure && words) { onText(words); return; }
        setProblem(failure === "not-allowed" ? c.denied
          : !failure || failure === "no-speech" ? c.empty : c.unavailable);
      },
    }, lang === "he" ? "he-IL" : "en-US", {
      localOnly: true, continuous: true, maxEmptyRestarts: 0, signal: controller.signal,
    });
  };

  return (
    <div className="fp-col fp-voice" data-testid="family-voice">
      <p id={id} className="small">{c.privacy}</p>
      <p role="status" className="line" style={{ gap: 8 }}>
        <Icon name="mic" size={20} />{phase ? c[phase] : c.intro}
      </p>
      {phase === "recording" && <RecordingLine label={translate(lang, "elev.rec.on")} />}
      {caption && <p dir="auto" aria-live="polite">{caption}</p>}
      {problem && <p className="fp-err" role="alert">{problem}</p>}
      <div className="fp-actions">
        <button type="button" className="btn primary" autoFocus aria-describedby={id} disabled={phase === "finishing"}
          onClick={() => phase ? stop.current() : start()}>{phase ? c.stop : c.start}</button>
        <button type="button" className="btn ghost" onClick={cancel}>{phase ? c.cancel : c.dismiss}</button>
      </div>
    </div>
  );
}
