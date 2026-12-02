import React, { useEffect, useRef } from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { useHashQuery } from "../../hooks/useHashQuery";
import { ReceiptNoteLine, undoThen, useReceiptNote } from "../ui/Receipt";
import Icon from "../ui/Icon";
import type { InsightRecord } from "../../types";

/* ════════════════════════════════════════════════════════════════════════════
   H02 — For you › Your playbook: the answers a parent saved from Arbor
   ("Save" under Arbor's answer, components/coach/AnswerActions). Arbor's own
   words, kept for the parent, newest first; each row is the parent's title
   for it (their own question, editable when saved) and the lines they chose.

   Not a child record and not a verdict: nothing here is counted, scored or
   read into a prompt (the server reads only kept-insight rows). Remove is one
   tap with Undo (B-STATUS-01); "Ask about this" opens the conversation with
   the title prefilled — the parent sends, nothing is sent for them.
   Address: #/masterclasses?view=playbook brings this block into view.
   ════════════════════════════════════════════════════════════════════════════ */

const FIELD_KEY: Record<string, string> = {
  todayPlan: "answer.h.try",
  parentScript: "coach.cards.sayThis",
  observe: "answer.h.notice",
};

export default function YourPlaybook() {
  const arbor = useArbor();
  const savedAnswers: InsightRecord[] = arbor.savedAnswers ?? [];
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const receipt = useReceiptNote();
  const root = useRef<HTMLElement | null>(null);
  const view = useHashQuery().get("view");
  useEffect(() => {
    if (view !== "playbook" || !root.current || typeof root.current.scrollIntoView !== "function") return;
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    root.current.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  }, [view]);

  const remove = (row: InsightRecord) => {
    const write = Promise.resolve(arbor.unsaveAnswer?.(row.id));
    void write.then(() => receipt.show({
      text: t("answer.playbook.removed"),
      undo: { label: t("coach.tryIt.undo"), onUndo: undoThen(() => arbor.restoreSavedAnswer?.(row), receipt.clear) },
    }), () => undefined);
  };

  return (
    <section ref={root} id="fy-playbook" className="fy-playbook" data-testid="your-playbook" aria-labelledby="fy-playbook-title" dir={lang === "he" ? "rtl" : "ltr"}>
      <div className="rhead">
        <h2 className="h3" id="fy-playbook-title">{t("answer.playbook.title")}</h2>
        {savedAnswers.length > 0 && <span className="small">{t("answer.playbook.sub")}</span>}
      </div>
      <ReceiptNoteLine note={receipt.note} testId="playbook-receipt" size="sm" />
      {savedAnswers.length === 0 ? (
        <p className="fy-playbook__empty" data-testid="your-playbook-empty">{t("answer.playbook.empty")}</p>
      ) : (
        <ul className="fy-playbook__list">
          {savedAnswers.map((row) => (
            <li key={row.id} className="fy-playbook__item" data-testid="playbook-item">
              <h3 className="fy-playbook__title" dir="auto">{row.title}</h3>
              <ul className="fy-playbook__lines">
                {(row.lines ?? []).map((line, i) => (
                  <li key={i}>
                    <span className="fy-playbook__field">{t(FIELD_KEY[line.field] ?? "answer.h.try")}</span>
                    <span dir="auto">{line.text}</span>
                  </li>
                ))}
              </ul>
              <div className="fy-playbook__actions">
                <button type="button" className="fy-playbook__btn" data-testid="playbook-ask"
                  onClick={() => arbor.seedCoach?.({ prompt: row.title ?? "", source: "playbook" })}>
                  <Icon name="forum" size={16} />{t("answer.playbook.ask")}
                </button>
                <button type="button" className="fy-playbook__btn" data-testid="playbook-remove" onClick={() => remove(row)}>
                  <Icon name="delete" size={16} />{t("answer.playbook.remove")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
