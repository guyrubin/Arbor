/**
 * NOW-02/NOW-03 (board AB-Now-D evening, AB-Phone screen 1) — the evening as a
 * strip, and the book focus card's timing. Pure: no I/O, no model.
 *
 * Every stop comes from the family's own record and nothing is invented:
 *  - the started bedtime routine (one stop; done once every step is ticked),
 *  - tonight's book of the running plan (done once tonight is confirmed),
 *  - lights out, only when the family set a bedtime (Settings › bedtime).
 * A time is shown only when the family's bedtime gives it: lights out IS the
 * bedtime, and the story starts the plan's own minutes before it. With no
 * bedtime set the stops carry no clock and the kicker says "tonight".
 * The strip is a position along the evening ("Now" sits before the current
 * stop), never a measure of how the evening went.
 */

export type EveningStopState = "done" | "current" | "later";
export type EveningStopKind = "routine" | "story" | "lightsOut";

export interface EveningStop {
  kind: EveningStopKind;
  /** "HH:MM", or null when the family's record gives no time. */
  time: string | null;
  label: string;
  state: EveningStopState;
}

export interface EveningStrip {
  stops: EveningStop[];
  /** "HH:MM" lights out, or null. */
  lightsOut: string | null;
  /** Where the Now marker sits along the track, 0–1 (logical start to end). */
  nowAt: number;
}

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function minutesOf(hhmm: string | null | undefined): number | null {
  const m = typeof hhmm === "string" ? HHMM.exec(hhmm.trim()) : null;
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export const clockOfMinutes = (mins: number): string => {
  const m = ((Math.round(mins) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/** The story's start: the plan's own minutes before the family's bedtime, or null without a bedtime. */
export function storyTime(bedtimeFrom: string | null | undefined, planMinutes: number | null | undefined): string | null {
  const bed = minutesOf(bedtimeFrom);
  if (bed === null) return null;
  const read = Number.isFinite(planMinutes) && (planMinutes as number) > 0 ? Math.min(60, Math.round(planMinutes as number)) : 10;
  return clockOfMinutes(bed - read);
}

/** Minutes from `now` until "HH:MM" today; null when unknown or already past. */
export function minutesUntil(now: Date, hhmm: string | null): number | null {
  const at = minutesOf(hhmm);
  if (at === null) return null;
  const diff = at - (now.getHours() * 60 + now.getMinutes());
  return diff > 0 ? diff : null;
}

export function eveningStrip(input: {
  now: Date;
  bedtimeFrom?: string | null;
  planMinutes?: number | null;
  /** The started bedtime routine of tonight, when there is one. */
  routine?: { label: string; complete: boolean } | null;
  story: { label: string; done: boolean };
  lightsOutLabel: string;
}): EveningStrip {
  const lightsOut = minutesOf(input.bedtimeFrom) === null ? null : clockOfMinutes(minutesOf(input.bedtimeFrom)!);
  const story = storyTime(input.bedtimeFrom, input.planMinutes);
  const raw: Omit<EveningStop, "state">[] = [];
  const done: boolean[] = [];
  if (input.routine) { raw.push({ kind: "routine", time: null, label: input.routine.label }); done.push(input.routine.complete); }
  raw.push({ kind: "story", time: story, label: input.story.label }); done.push(input.story.done);
  if (lightsOut) {
    raw.push({ kind: "lightsOut", time: lightsOut, label: input.lightsOutLabel });
    const nowMin = input.now.getHours() * 60 + input.now.getMinutes();
    done.push(nowMin >= minutesOf(lightsOut)!);
  }
  const current = done.findIndex((d) => !d);
  const stops: EveningStop[] = raw.map((s, i) => ({ ...s, state: done[i] ? "done" : i === current ? "current" : "later" }));
  // Stops sit evenly along the track (start and end inset); "Now" sits just before the current stop.
  const pos = (i: number) => stopAt(i, stops.length);
  const nowAt = current < 0 ? 1 : current === 0 ? Math.max(0.02, pos(0) - 0.06) : pos(current) - (pos(current) - pos(current - 1)) * 0.35;
  return { stops, lightsOut, nowAt };
}

/** Position of stop i along the track (0–1), shared by the renderer. */
export const stopAt = (i: number, n: number): number => (n === 1 ? 0.5 : 0.1 + (0.8 * i) / (n - 1));
