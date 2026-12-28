import React from "react";
import Icon from "../ui/Icon";
import { MarkdownBlock } from "../ui/MarkdownBlock";
import { Sheet, useCompactSurface } from "../ui/Sheet";
import { Modal } from "../ui/Modal";
import { translate, type UiLang } from "../../lib/i18n";
import { type AnswerRole } from "./answerModel";
import "./coachReport.css";

/* H01 — the shared pieces of Arbor's answer: one section (a large plain header
   and its words; painted home, 28 Dec 2026, dropped the icon rail), the live scaffold that holds the
   streaming words before the answer settles, and the short-form dialog every
   answer button opens (a sheet on a phone, a centred dialog on a desk). */

/** One header family: a sentence-case header over its words. */
export function AnswerSectionFrame({ role, title, testId, id, quiet = false, children }: {
  role: AnswerRole;
  title: string;
  testId?: string;
  id?: string;
  /** A placeholder header while the answer is still arriving. */
  quiet?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <section
      className={`answer-sec answer-sec--${role}${quiet ? " is-quiet" : ""}`}
      data-answer-role={role}
      data-testid={testId}
      id={id}
    >
      <div className="answer-sec__body">
        <h3 className="answer-sec__hd">{title}</h3>
        {children}
      </div>
    </section>
  );
}

/**
 * H01 state "Arriving": while Arbor's words stream they grow under ONE header,
 * "What's going on". Only that header shows (critic r1): the settled answer's
 * later headers differ by kind (a Care answer has no "Say this"; Understand
 * has no "Try this"), so promising them early would make the layout jump when
 * it settles. Nothing sits below the stream to be pushed; no buttons until
 * the answer settles (they arrive last).
 */
export function AnswerLive({ text, lang }: { text: string; lang: UiLang }) {
  const t = (key: string) => translate(lang, key);
  return (
    <div className="answer answer--live" data-testid="answer-live" dir={lang === "he" ? "rtl" : "ltr"}>
      <AnswerSectionFrame role="explain" title={t("answer.h.explain")}>
        {text.trim()
          ? <MarkdownBlock text={text} className="answer-read" />
          : <p className="answer-soft">{t("answer.live.waiting")}</p>}
      </AnswerSectionFrame>
    </div>
  );
}

/** The short prefilled form behind every answer button. Nothing happens until
 *  the parent confirms; the form names where the result lands and that
 *  nothing is sent. */
export function AnswerForm({ open, title, lang, lands, confirmLabel, onConfirm, onClose, busy = false, error, testId, form, tone, children }: {
  open: boolean;
  title: string;
  lang: UiLang;
  /** The destination's name ("Together › Routines"). */
  lands: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  busy?: boolean;
  error?: string | null;
  testId: string;
  /** Polish 2 Dec (T-Answer-Phone): which short form, for its own layout. */
  form?: "save" | "routine" | "remind" | "visit" | "calendar";
  /** The header family the form continues (the routine is "Try this"'s violet). */
  tone?: AnswerRole;
  children: React.ReactNode;
}) {
  const compact = useCompactSurface();
  const t = (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars);
  const body = (
    <form
      className="answer-form"
      data-testid={testId}
      data-form={form}
      data-tone={tone}
      dir={lang === "he" ? "rtl" : "ltr"}
      onSubmit={(event) => { event.preventDefault(); if (!busy) onConfirm(); }}
    >
      <p className="answer-form__lands">
        <Icon name="arrow_forward" size={16} className="rtl:-scale-x-100" />
        <span>{t("answer.form.lands", { where: lands })}</span>
      </p>
      {children}
      <p className="answer-form__note">{t("answer.form.nothingSent")}</p>
      {error && <p role="alert" className="answer-form__error" data-testid={`${testId}-error`}>{error}</p>}
      {/* Polish 2 Dec (T-Answer-Phone): one full-width filled button closes the form;
          "Not now" is the quiet way out beneath it. */}
      <div className="answer-form__actions">
        <button type="submit" className="answer-btn is-primary answer-form__confirm" data-testid={`${testId}-confirm`} disabled={busy} aria-busy={busy || undefined}>
          {confirmLabel}
        </button>
        <button type="button" className="answer-form__cancel" onClick={onClose}>{t("answer.form.cancel")}</button>
      </div>
    </form>
  );
  return compact
    ? <Sheet open={open} onClose={onClose} title={title}>{body}</Sheet>
    : <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-xl">{body}</Modal>;
}
