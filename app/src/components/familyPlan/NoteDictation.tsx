import React, { useEffect, useId, useRef, useState } from "react";
import { speechSupported, startDictation, type DictationPhase } from "../../lib/speech";
import { RecordingLine } from "../ui/RecordingIndicator";
import { Icon } from "../ui/Icon";

const copy = {
  en: {
    start: "Dictate a note", stop: "Stop", finishing: "Finishing…",
    hint: "Your browser may process audio online. Check the text before asking Arbor to find dates.",
    starting: "Waiting for the microphone…", recording: "Listening…",
    done: "Text added. Check the dates and names above.",
    cut: "The note reached 4,000 characters. The last words may be missing.",
    error: "Dictation stopped. Check the text above or type the rest.",
    denied: "Microphone access is off. Type the note or allow access in browser settings.",
  },
  he: {
    start: "הכתבת הודעה", stop: "עצירה", finishing: "מסיים…",
    hint: "הדפדפן עשוי לעבד את הקול באינטרנט. בדקו את הטקסט לפני שתבקשו מארבור למצוא תאריכים.",
    starting: "ממתין למיקרופון…", recording: "מקשיב…",
    done: "הטקסט נוסף. בדקו את התאריכים והשמות למעלה.",
    cut: "ההודעה הגיעה ל־4,000 תווים. ייתכן שחסרות המילים האחרונות.",
    error: "ההכתבה נעצרה. בדקו את הטקסט למעלה או הקלידו את ההמשך.",
    denied: "אין גישה למיקרופון. הקלידו את ההודעה או אפשרו גישה בהגדרות הדפדפן.",
  },
};

/** Only append text to the editable draft. Extraction remains a separate parent action. */
export function NoteDictation({ lang, disabled, onBusy, onText }: {
  lang: "en" | "he"; disabled: boolean; onBusy: (busy: boolean) => void; onText: (words: string) => boolean;
}) {
  const c = copy[lang];
  const id = useId();
  const session = useRef<{ stop?: () => void } | null>(null);
  const [phase, setPhase] = useState<DictationPhase | null>(null);
  const [caption, setCaption] = useState("");
  const [notice, setNotice] = useState<"done" | "cut" | "error" | "denied" | null>(null);
  useEffect(() => {
    const hide = () => { if (document.hidden) session.current?.stop?.(); };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      const last = session.current;
      session.current = null;
      last?.stop?.();
      if (last) onBusy(false);
    };
  }, [onBusy]);

  if (!speechSupported()) return null;
  const toggle = () => {
    if (session.current) { session.current.stop?.(); return; }
    const current: { stop?: () => void } = {};
    session.current = current;
    const active = () => session.current === current;
    let result: "done" | "cut" | "error" | "denied" = "error";
    let failed = false;
    onBusy(true);
    setNotice(null);
    current.stop = startDictation({
      onPhase: (next) => { if (active()) setPhase(next); },
      onInterim: (words) => { if (active()) setCaption(words); },
      onError: (error) => {
        failed = true;
        if (error === "not-allowed" || error === "service-not-allowed") result = "denied";
      },
      onResult: (words) => {
        if (!active()) return;
        if (onText(words)) result = "cut";
        else if (!failed) result = "done";
      },
      onEnd: () => {
        if (!active()) return;
        session.current = null;
        setPhase(null);
        setCaption("");
        setNotice(result);
        onBusy(false);
      },
    }, lang === "he" ? "he-IL" : "en-US", { continuous: true, maxEmptyRestarts: 0 });
  };
  return (
    <div className="fp-col" style={{ gap: 6 }} data-testid="note-dictation">
      {phase === "recording" && <RecordingLine label={lang === "he" ? "מקליט" : "Recording"} testId="note-recording" />}
      <button type="button" className="btn ghost" style={{ alignSelf: "flex-start", minHeight: 44 }}
        aria-describedby={id} disabled={phase ? phase === "finishing" : disabled} onClick={toggle}>
        <Icon name="mic" size={18} /> {phase === "finishing" ? c.finishing : phase ? c.stop : c.start}
      </button>
      <span className="small" id={id}>{c.hint}</span>
      <span className="small" role="status" style={{ overflowWrap: "anywhere" }}>
        {phase ? c[phase] : notice ? c[notice] : null}
      </span>
      {caption && <p className="small" dir="auto" style={{ overflowWrap: "anywhere" }}>{caption}</p>}
    </div>
  );
}
