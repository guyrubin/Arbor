import React from "react";
import { Receipt } from "../ui/Receipt";
import { useLanguage } from "../../context/LanguageContext";
import { fmtDayV10 } from "../../lib/formatDate";
import { resolveHebrewSlash } from "../../lib/hebrewSlashGender";
import { programById, programWeek } from "../../content/programs";
import { PRACTICES } from "../../content/practices";
import { practiceRenderable } from "../../content/pilotRenderable";
import { daysBetween, dayKey } from "../../lib/programs/enrolment";
import { programWeekDays } from "../../lib/programs/measures";
import type { ProgramPageModel } from "../../lib/programPage";

/* ════════════════════════════════════════════════════════════════════════════
   ProgramRunNow — Arbor 3.0 V15 lane E06: the routine run board's task-first
   pattern on the program page, for a RUNNING (active or paused) enrolment.

   Read-only. Everything it says comes from the enrolment as the B-PROG-01
   engine reads it: the week is `model.week` (programWeekAt — the calendar
   while active, frozen at `pausedAt` while paused), the day of the week is the
   local day key inside `programWeekDays(enrolment, week)`, and this week's
   practices are the program week's own practice ids. Never a static week.
   When the calendar has run past the last week the block says so (the engine
   clamps the week; the enrolment stays active until the family finishes it).

   Its one feedback line reports the page's EXISTING enrolment writes
   (pause · resume · finish through programs.upsert): "Saving…" while the
   write is on its way, the past-tense receipt only after it resolved, the
   failure line after a rejection. It adds no control and no write of its own.
   Counts only; no verdict, no bar, no colour.
   ════════════════════════════════════════════════════════════════════════════ */

export type EnrolmentWriteKind = "pause" | "resume" | "finish";

export interface EnrolmentWrite {
  id: number;
  kind: EnrolmentWriteKind;
  /** The week the write was made in (the receipt names it). */
  week: number;
  status: "pending" | "saved" | "failed";
}

/**
 * Run one existing enrolment write and report it: pending at once, saved only
 * after the write's promise resolved, failed after it rejected. A later write
 * supersedes an earlier one (its settle is ignored).
 */
export function trackEnrolmentWrite(
  id: number,
  kind: EnrolmentWriteKind,
  week: number,
  write: () => void | Promise<void>,
  set: (next: (prev: EnrolmentWrite | null) => EnrolmentWrite | null) => void,
): Promise<void> {
  set(() => ({ id, kind, week, status: "pending" }));
  const settle = (status: EnrolmentWrite["status"]) => set((prev) => (prev && prev.id === id ? { ...prev, status } : prev));
  return Promise.resolve()
    .then(write)
    .then(() => settle("saved"), () => settle("failed"));
}

/** The run block's facts, from the enrolment (exported for the proving tests). */
export function programRunFacts(model: ProgramPageModel, now: Date, lang: "en" | "he", gender?: string | null) {
  const program = programById(model.programId);
  const content = program ? programWeek(program, model.week) : undefined;
  const practices = (content?.practices ?? [])
    .map((id) => PRACTICES.find((p) => p.id === id))
    .filter((p): p is (typeof PRACTICES)[number] => !!p && practiceRenderable(p, now))
    .map((p) => ({ id: p.id, text: lang === "he" ? resolveHebrewSlash(p.do.he, gender ?? null) : p.do.en }));
  const range = programWeekDays(model.enrolment, model.week);
  const elapsed = daysBetween(range.from, dayKey(now));
  const allWeeksRun = model.status === "active" && model.week === model.weeks && elapsed >= 7;
  const day = Math.min(7, Math.max(1, elapsed + 1));
  const next = model.weekRows.find((w) => w.n === model.week + 1) ?? null;
  return { practices, day, allWeeksRun, next, pausedAt: model.status === "paused" ? model.enrolment.pausedAt ?? null : null };
}

export function EnrolmentWriteLine({ write, programName }: { write: EnrolmentWrite | null; programName: string }) {
  const { t } = useLanguage();
  if (!write) return null;
  if (write.status === "pending") {
    return <p data-testid="program-run-pending" role="status" className="t-sm" style={{ color: "var(--arbor-muted)" }}>{t("elev.program.run.pending")}</p>;
  }
  if (write.status === "failed") {
    return <p data-testid="program-run-failed" role="alert" className="t-sm" style={{ color: "var(--arbor-ink)" }}>{t("elev.program.run.failed")}</p>;
  }
  return (
    <Receipt testId="program-run-receipt" data={{ "data-write": write.kind }} size="sm">
      {t(`elev.program.run.saved.${write.kind}`, { n: write.week, program: programName })}
    </Receipt>
  );
}

export default function ProgramRunNow({ model, now, gender, write }: {
  model: ProgramPageModel;
  now: Date;
  gender?: string | null;
  write: EnrolmentWrite | null;
}) {
  const { t, uiLang } = useLanguage();
  const lang: "en" | "he" = uiLang === "he" ? "he" : "en";
  const facts = programRunFacts(model, now, lang, gender);
  const paused = model.status === "paused";
  const state = paused ? "paused" : facts.allWeeksRun ? "all-weeks-run" : "running";
  return (
    <div data-testid="program-run-current" data-state={state} data-week={model.week} className="flex min-w-0 flex-col gap-2 p-4" style={{
      background: "var(--arbor-paper-elevated)",
      border: "1px solid var(--arbor-rule)",
      borderRadius: "var(--r-lg)",
    }}>
      <p data-testid="program-run-current-date" className="t-sm font-bold" style={{ color: "var(--arbor-muted)" }}>
        {t("elev.program.run.today", { date: fmtDayV10(now, lang, now) })}
      </p>
      <p data-testid="program-run-current-week" className="t-base font-semibold" style={{ color: "var(--arbor-ink)" }}>
        {paused
          ? t("elev.program.run.weekPaused", { n: model.week, total: model.weeks, date: facts.pausedAt ? fmtDayV10(new Date(`${facts.pausedAt}T12:00:00`), lang, now) : "" })
          : t("elev.program.run.week", { n: model.week, total: model.weeks, d: facts.day })}
      </p>
      {facts.allWeeksRun && (
        <p data-testid="program-run-current-all-weeks" className="t-sm" style={{ color: "var(--arbor-ink-soft)" }}>
          {t("elev.program.run.allWeeks", { total: model.weeks })}
        </p>
      )}
      {facts.practices.length > 0 && (
        <div data-testid="program-run-current-practices" data-count={facts.practices.length}>
          <p className="t-sm font-bold" style={{ color: "var(--arbor-muted)" }}>{t("elev.program.run.practices", { n: facts.practices.length })}</p>
          <ul className="mt-1 flex flex-col gap-1">
            {facts.practices.map((p) => (
              <li key={p.id} data-practice-id={p.id} className="t-sm leading-snug" style={{ color: "var(--arbor-ink-soft)" }}><bdi dir="auto">{p.text}</bdi></li>
            ))}
          </ul>
        </div>
      )}
      <p data-testid="program-run-current-next" className="t-sm" style={{ color: "var(--arbor-muted)" }}>
        {facts.next ? <>{t("elev.program.run.next", { n: facts.next.n })}{" "}<bdi dir="auto">{facts.next.title}</bdi></> : t("elev.program.run.last")}
      </p>
      <EnrolmentWriteLine write={write} programName={model.name} />
    </div>
  );
}
