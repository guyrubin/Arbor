import React from "react";
import { Icon } from "../../ui/Icon";
import { Receipt } from "../../ui/Receipt";
import { fmtDayV10 } from "../../../lib/formatDate";
import { planString } from "../../../lib/plans/planStrings";
import { stepName } from "../../../lib/plans/planNames";
import { dayKey, nightRecorded, nightsCount, tonightStepForParent, type ActivePlan, type NightSetOutcome } from "../../../lib/plans/planWeek";
import { plansCopy } from "./plansCopy";

/**
 * Arbor 3.0 V15 CC-04 — the running Challenge plan's "today first" block, the
 * task-first adapter proven on the routine run board and the program run block.
 * Today's date, tonight's night and step, then what is next, all read from the
 * plan's own row (approvedAt, durationDays, nights). Its one control is the
 * screen's EXISTING night write (recordNight / unrecordNight through the
 * `books` upsert): "Saving…" at once, the receipt only after the write
 * resolved, a failure line when it did not. With no write given the block is
 * read-only. No new data, lifecycle or permission. FIREWALL: counts of nights
 * a parent confirmed; never a verdict.
 */

export type NightWriteKind = "record" | "undo";
export interface NightWrite {
  id: number;
  planId: string;
  day: string;
  kind: NightWriteKind;
  status: "pending" | "saved" | "failed";
  /** V15 CC-03: the night was already in that state (another caregiver or tab): same receipt, nothing written, no Undo. */
  noop?: boolean;
}

/** The write's lifecycle, like trackEnrolmentWrite: pending at once, saved only after resolve, failed on reject. */
export function trackNightWrite(
  seed: Omit<NightWrite, "status">,
  write: () => void | Promise<void | NightSetOutcome>,
  set: (next: (prev: NightWrite | null) => NightWrite | null) => void,
): Promise<void> {
  set(() => ({ ...seed, status: "pending" }));
  const settle = (status: NightWrite["status"], noop = false) => set((prev) => (prev && prev.id === seed.id ? { ...prev, status, ...(noop ? { noop } : {}) } : prev));
  return Promise.resolve()
    .then(write)
    .then((outcome) => settle("saved", outcome === "noop"), () => settle("failed"));
}

const DAY_MS = 86_400_000;

/** The block's facts, from the plan's row (exported for the proving tests). */
export function challengeRunFacts(plan: ActivePlan, now: Date, lang: "en" | "he") {
  const total = plan.doc.durationDays;
  const night = Math.min(plan.day, total);
  const today = dayKey(now);
  const last = night >= total;
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12);
  const reflectFrom = new Date(new Date(plan.doc.approvedAt).getTime() + total * DAY_MS);
  return {
    today,
    night,
    total,
    stepName: stepName(plan.def.id, plan.doc.stepMenuIds?.[0], lang),
    stepText: tonightStepForParent(plan.doc, lang),
    time: planString(`time.${plan.doc.time}` as Parameters<typeof planString>[0], lang),
    next: last ? ({ kind: "reflect", date: fmtDayV10(reflectFrom, lang, now) } as const) : ({ kind: "night", n: night + 1, date: fmtDayV10(tomorrow, lang, now) } as const),
    recorded: nightRecorded(plan.doc, now),
    count: nightsCount(plan.doc),
  };
}

export function NightWriteLine({ write, count, lang }: { write: NightWrite | null; count: number; lang: "en" | "he" }) {
  const c = plansCopy(lang).run;
  if (!write) return null;
  if (write.status === "pending") return <p data-testid="challenge-run-pending" role="status" className="small">{c.pending}</p>;
  if (write.status === "failed") return <p data-testid="challenge-run-failed" role="alert" className="small" style={{ color: "var(--ink)" }}>{c.failed}</p>;
  return (
    <Receipt testId="challenge-run-receipt" data={{ "data-write": write.kind }} size="sm">
      {write.kind === "record" ? c.savedRecord(count) : c.savedUndo}
    </Receipt>
  );
}

export function ChallengeRunNow({ plan, now, lang, write, onRecord, onUndo }: {
  plan: ActivePlan;
  now: Date;
  lang: "en" | "he";
  /** The last night write from this block (null: none yet). */
  write: NightWrite | null;
  /** The screen's existing night write; absent → the block is read-only. */
  onRecord?: () => void;
  onUndo?: () => void;
}) {
  const c = plansCopy(lang).run;
  const f = challengeRunFacts(plan, now, lang);
  const mine = write && write.planId === plan.doc.id && write.day === f.today ? write : null;
  const pending = mine?.status === "pending";
  // Undo reverses only this block's own count, while today is still counted.
  // V15 CC-03: a record that was a no-op (today already counted by another
  // caregiver or tab) is not this block's count, so it offers no Undo.
  const undoable = !!onUndo && mine?.kind === "record" && mine.status === "saved" && !mine.noop && f.recorded;
  const btn: React.CSSProperties = { minHeight: "var(--touch-min)" };
  return (
    <section
      data-testid="challenge-run-current"
      data-night={f.night}
      data-day={f.today}
      aria-label={c.label}
      className="vt stack ds-col"
      style={{ padding: 16, borderRadius: 18, gap: 8 }}
    >
      <p data-testid="challenge-run-current-day" className="small" style={{ fontWeight: 600 }}>{c.today(fmtDayV10(now, lang, now))}</p>
      <p data-testid="challenge-run-current-night" style={{ fontSize: 15, fontWeight: 600, color: "var(--ink)" }}>{c.night(f.night, f.total)} · {f.time}</p>
      {f.stepText && (
        <div className="stack ds-col" style={{ gap: 2 }}>
          <small className="small">{c.stepNow}{f.stepName ? <> · <bdi dir="auto">{f.stepName}</bdi></> : null}</small>
          <p data-testid="challenge-run-current-text" dir="auto" style={{ fontSize: 16, fontWeight: 600, color: "var(--ink)" }}>{f.stepText}</p>
        </div>
      )}
      <p data-testid="challenge-run-current-next" className="small">{f.next.kind === "night" ? c.next(f.next.n, f.next.date) : c.nextReflect(f.next.date)}</p>
      {onRecord && !f.recorded && (
        <button type="button" data-testid="challenge-run-current-done" className="btn primary block" style={btn} onClick={onRecord} disabled={pending}>
          <Icon name="check" size={18} />
          {planString("today.night.yes", lang)}
        </button>
      )}
      {f.recorded && !(mine && mine.kind === "record" && mine.status === "saved") && (
        <p data-testid="challenge-run-counted" className="small">{c.counted(f.count)}</p>
      )}
      <NightWriteLine write={mine} count={f.count} lang={lang} />
      {undoable && (
        <button type="button" data-testid="challenge-run-undo" className="btn text sm" style={btn} onClick={onUndo}>
          <Icon name="undo" size={16} />
          {c.undo}
        </button>
      )}
    </section>
  );
}
