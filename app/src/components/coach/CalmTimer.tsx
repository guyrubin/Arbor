import React, { useEffect, useRef, useState } from "react";
import { translate, type UiLang } from "../../lib/i18n";

/* H01 — "Calm timer · 1 min" under a Right-now answer. In the app only (the
   lock-screen timer is gated: H28, G-PRIV); client-only, no write, nothing
   stored. A slow breathing ring paces the minute; under reduced motion the
   ring stays still and the countdown alone shows the time (coachReport.css
   gates the animation behind prefers-reduced-motion: no-preference). The
   minute ends quietly: no score, no streak, no praise of the child. */

export const CALM_SECONDS = 60;

/** "0:42" from whole seconds. */
export function calmClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function CalmTimer({ lang, onDone, seconds = CALM_SECONDS }: { lang: UiLang; onDone: () => void; seconds?: number }) {
  const t = (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars);
  const [left, setLeft] = useState(seconds);
  const startedAt = useRef<number | null>(null);
  useEffect(() => {
    startedAt.current = Date.now();
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - (startedAt.current ?? Date.now())) / 1000);
      const next = Math.max(0, seconds - elapsed);
      setLeft(next);
      if (next === 0) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  }, [seconds]);
  const done = left === 0;
  return (
    <section className="answer-calm" data-testid="answer-calm" data-done={done ? "true" : "false"} aria-label={t("answer.calm.title")} dir={lang === "he" ? "rtl" : "ltr"}>
      <span className="answer-calm__ring" aria-hidden="true" data-art="" />
      <div className="answer-calm__body">
        <p className="answer-calm__clock arbor-num" role="timer" aria-live="off" aria-label={t("answer.calm.left", { time: calmClock(left) })}>{calmClock(left)}</p>
        <p className="answer-calm__line" role={done ? "status" : undefined}>{done ? t("answer.calm.done") : t("answer.calm.breathe")}</p>
      </div>
      {done && (
        <button type="button" className="answer-btn" onClick={onDone}>{t("answer.calm.close")}</button>
      )}
    </section>
  );
}

export default CalmTimer;
