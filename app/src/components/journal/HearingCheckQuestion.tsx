import React, { useId, useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { intakeDay } from "../../consult/packet";
import { HEARING_CHECK_ANSWERS, hearingAnswerKey, hearingCheckOf, hearingCheckPatch, type HearingCheckAnswer } from "../../lib/hearingCheck";

/**
 * B-NEXT-01 — "When was hearing last checked?" on the Words shelf and beside
 * the speech therapist's packet (journal's professional view). One bounded
 * choice, kept on the child's profile with its day (lib/hearingCheck); once
 * answered it reads back as one dated line with "Change". "Not sure" adds the
 * one routing line (a nurse or the paediatrician can check). Parent register,
 * neutral ink, 44 px answers, no colour, no verdict. Mounted only while the
 * pilot flag is on (hearingQuestionOn) — the callers own that gate.
 * `bare` drops the card chrome so a host card can fold the question in (the
 * Words shelf holds it inside its one Notice card).
 */
export default function HearingCheckQuestion({ testId = "hearing-check", bare = false }: { testId?: string; bare?: boolean }) {
  const { childProfile, updateChild } = useArbor();
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const stored = hearingCheckOf(childProfile);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const id = useId();
  const answer = async (choice: HearingCheckAnswer) => {
    setSaving(true);
    setFailed(false);
    const ok = await updateChild(childProfile.id, hearingCheckPatch(choice));
    setSaving(false);
    if (ok) setEditing(false);
    else setFailed(true);
  };
  const asking = !stored || editing;
  return (
    <section data-testid={testId} aria-labelledby={`${id}-q`} className={bare ? "min-w-0" : "min-w-0 px-5 py-6 lg:px-9"} style={bare ? undefined : { background: "var(--arbor-paper-elevated)", borderRadius: "var(--r-xl)" }}>
      <h3 id={`${id}-q`} className="t-lg font-bold leading-snug" style={{ color: "var(--arbor-ink)", fontFamily: "var(--font-display)" }}>
        {t("elev.hearing.question")}
      </h3>
      {asking ? (
        <>
          <p className="mt-1.5 t-base leading-relaxed" style={{ color: "var(--arbor-ink-soft)" }}>{t("elev.hearing.why")}</p>
          <div role="group" aria-labelledby={`${id}-q`} data-testid={`${testId}-answers`} className="mt-3 flex flex-wrap gap-2">
            {HEARING_CHECK_ANSWERS.map((choice) => (
              <button key={choice} type="button" data-answer={choice} disabled={saving} aria-pressed={stored?.answer === choice}
                onClick={() => void answer(choice)}
                className="inline-flex min-h-[44px] items-center rounded-full px-[18px] py-2.5 t-base font-semibold transition active:scale-[0.98] disabled:opacity-60"
                style={stored?.answer === choice ? { color: "var(--arbor-paper-elevated)", background: "var(--arbor-ink)" } : { color: "var(--arbor-ink)", background: "var(--arbor-paper)" }}>
                {t(hearingAnswerKey(choice))}
              </button>
            ))}
          </div>
          {failed && <p role="alert" className="mt-2 t-base" style={{ color: "var(--arbor-ink)" }}>{t("elev.hearing.saveError")}</p>}
        </>
      ) : (
        <>
          <p role="status" data-testid={`${testId}-kept`} className="mt-1.5 t-base leading-relaxed" style={{ color: "var(--arbor-ink)" }}>
            {t("elev.hearing.kept", { date: intakeDay(stored.answeredAt, lang), answer: t(hearingAnswerKey(stored.answer)) })}
          </p>
          {stored.answer === "notSure" && <p data-testid={`${testId}-route`} className="mt-1 t-base leading-relaxed" style={{ color: "var(--arbor-ink-soft)" }}>{t("elev.hearing.notSure")}</p>}
          <button type="button" data-testid={`${testId}-change`} onClick={() => setEditing(true)} className="mt-1 inline-flex min-h-11 items-center t-base font-semibold" style={{ color: "var(--arbor-clay)" }}>
            {t("elev.hearing.change")}
          </button>
        </>
      )}
    </section>
  );
}
