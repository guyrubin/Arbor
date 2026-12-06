/**
 * Arbor 3.0 V15 UX-03 — date-correct records and day keys.
 *
 * Day keys are LOCAL calendar days. A day that crosses a DST change (23 or 25
 * hours long) is still one day: the routine day, the program week and the
 * Challenge night never jump or repeat at the Israel (late March / late
 * October), EU or US transitions. A record's day may be corrected to any past
 * day back to the birth date; a future day is refused.
 *
 * Node re-reads `process.env.TZ` on every date operation (the pattern of
 * components/kidmode/dayKey.tz.test.ts); each zone is asserted first so a
 * runtime that ignores the variable fails loudly instead of passing vacuously.
 * Synthetic data only.
 */
import { afterAll, describe, expect, it } from "vitest";
import { isDayKey, moveRecordToDay, recordDayBounds, recordDayOf, validateRecordDay } from "./recordDate";
import { dayKey, daysBetween, enrolInProgram, programWeekAt, type ProgramEnrolment } from "./programs/enrolment";
import { programWeekDays } from "./programs/measures";
import { programById } from "../content/programs";
import { activePlans, planReflectFrom } from "./plans/planWeek";
import type { PlanBookDoc } from "./library/plans/planBookDoc";
import { routineDayKey, routineDaysComplete, toggleRoutineStep } from "./routineTemplates";
import type { ActionPlan } from "../types";
import { challengeRunFacts } from "../components/plans/v10/ChallengeRunNow";
import { recordsFor } from "../components/areas/AreaRecord";
import type { PortraitLeaf } from "../components/companion/portrait/portraitRings";
import type { Observation } from "./observations";
import { validateKeepsake } from "./firstsKeepsake";

const ORIGINAL_TZ = process.env.TZ;
afterAll(() => { process.env.TZ = ORIGINAL_TZ; });
const withTZ = <T>(tz: string, fn: () => T): T => {
  const prev = process.env.TZ;
  process.env.TZ = tz;
  try { return fn(); } finally { process.env.TZ = prev; }
};

/** The zones and the 2026 transition days (local) each one crosses. */
const ZONES: { tz: string; probe: [string, number]; transitions: [number, number, number][] }[] = [
  // Israel: spring forward Fri 27 Mar, fall back Sun 25 Oct 2026.
  { tz: "Asia/Jerusalem", probe: ["2026-07-01T12:00:00Z", -180], transitions: [[2026, 3, 27], [2026, 10, 25]] },
  // EU: Sun 29 Mar, Sun 25 Oct 2026.
  { tz: "Europe/Amsterdam", probe: ["2026-07-01T12:00:00Z", -120], transitions: [[2026, 3, 29], [2026, 10, 25]] },
  // US: Sun 8 Mar, Sun 1 Nov 2026.
  { tz: "America/New_York", probe: ["2026-07-01T12:00:00Z", 240], transitions: [[2026, 3, 8], [2026, 11, 1]] },
];

/** Late-evening, just-after-midnight and noon clocks: the hours a 24 h step misfiles. */
const HOURS: [number, number][] = [[0, 30], [12, 0], [23, 30]];

const enrol = (programId: string, now: Date): ProgramEnrolment => {
  const r = enrolInProgram([], programId, now);
  if ("reason" in r) throw new Error(r.reason);
  return r.enrolment;
};

const planDoc = (approvedAt: string, durationDays = 21): PlanBookDoc => ({
  id: "plan-poo-sit.c1", bookId: "plan-poo-sit.c1", kind: "plan", pattern: "plan-poo-sit", lang: "en",
  stepMenuIds: ["sit-after-meal", "the-box", "just-try"], minutes: 5, time: "evening", boxItemIds: ["book"], durationDays,
  approvedAt, approvedBy: "p", createdAt: "t", updatedAt: "t", status: "active",
});

for (const { tz, probe, transitions } of ZONES) {
  describe(`UX-03 day math in ${tz}`, () => {
    it("runs under the named zone (guard against a vacuous pass)", () => {
      withTZ(tz, () => expect(new Date(probe[0]).getTimezoneOffset()).toBe(probe[1]));
    });

    for (const [y, m, d] of transitions) {
      const label = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

      it(`across ${label}: one key per calendar day, program week and Challenge night continuous`, () => withTZ(tz, () => {
        const TT = programById("talk-together")!;
        for (const [h, min] of HOURS) {
          // Start 10 days before the change, at the same clock, and walk 21 local days.
          const start = new Date(y, m - 1, d - 10, h, min);
          const enrolment = enrol("talk-together", start);
          const plan = planDoc(start.toISOString(), 30);
          const keys: string[] = [];
          for (let i = 0; i < 21; i++) {
            const now = new Date(y, m - 1, d - 10 + i, h, min);
            const key = dayKey(now);
            keys.push(key);
            expect(routineDayKey(now)).toBe(key);
            expect(daysBetween(enrolment.startedAt, key)).toBe(i);
            // Week N: 1 for days 0–6, 2 for 7–13, 3 for 14–20 — never skipped or repeated.
            expect(programWeekAt(enrolment, TT, now)).toBe(Math.floor(i / 7) + 1);
            const [p] = activePlans([plan], now);
            expect(p.day).toBe(i + 1);
            expect(challengeRunFacts(p, now, "en").night).toBe(i + 1);
          }
          expect(new Set(keys).size).toBe(21);
          // The program's week ranges tile the calendar with no gap or overlap.
          expect(programWeekDays(enrolment, 2)).toEqual({ from: keys[7], to: keys[13] });
          expect(programWeekDays(enrolment, 3).from).toBe(keys[14]);
        }
      }));

      it(`across ${label}: a routine run each day is 14 days in the 14-day window`, () => withTZ(tz, () => {
        let plan = { id: "plan-routine-bedtime-1774000000000", phases: [{ steps: [{ text: "Bath" }] }] } as unknown as ActionPlan;
        let last = "";
        for (let i = 0; i < 14; i++) {
          last = routineDayKey(new Date(y, m - 1, d - 7 + i, 23, 30));
          plan = toggleRoutineStep(plan, last, 0);
        }
        expect(Object.keys(plan.routineRuns ?? {})).toHaveLength(14);
        expect(routineDaysComplete(plan, last)).toBe(14);
      }));

      it(`across ${label}: the reflect day is the approval day + duration by calendar`, () => withTZ(tz, () => {
        for (const [h, min] of HOURS) {
          const approved = new Date(y, m - 1, d - 3, h, min);
          const reflect = planReflectFrom({ approvedAt: approved.toISOString(), durationDays: 7 });
          expect(dayKey(reflect)).toBe(dayKey(new Date(y, m - 1, d + 4, 12)));
        }
      }));
    }

    it("negative control: approvedAt + n × 24 h misfiles the day at a DST change; the calendar helper does not", () => withTZ(tz, () => {
      const [y, m, d] = transitions[0]; // spring forward: a 23-hour day
      const approved = new Date(y, m - 1, d - 3, 23, 30);
      const naive = new Date(approved.getTime() + 7 * 86_400_000);
      const expected = dayKey(new Date(y, m - 1, d + 4, 12));
      expect(dayKey(naive)).not.toBe(expected);
      expect(dayKey(planReflectFrom({ approvedAt: approved.toISOString(), durationDays: 7 }))).toBe(expected);
    }));

    it("a record moved across a DST change keeps its local clock and lands on the chosen day", () => withTZ(tz, () => {
      const [y, m, d] = transitions[0];
      const kept = new Date(y, m - 1, d + 1, 9, 15).toISOString();
      const target = dayKey(new Date(y, m - 1, d - 2, 12));
      const now = new Date(y, m - 1, d + 2, 10, 0);
      const moved = new Date(moveRecordToDay(kept, target, now));
      expect(dayKey(moved)).toBe(target);
      expect([moved.getHours(), moved.getMinutes()]).toEqual([9, 15]);
      // The spring-forward day itself: a skipped wall time still lands on that day.
      const onChange = dayKey(new Date(y, m - 1, d, 12));
      expect(recordDayOf(moveRecordToDay(new Date(y, m - 1, d + 1, 2, 30).toISOString(), onChange, now))).toBe(onChange);
    }));
  });
}

describe("UX-03 record day policy", () => {
  const now = new Date(2026, 11, 6, 10, 0); // local 6 Dec 2026, 10:00
  const BIRTH = "2023-08-01";

  it("allows any past day back to the birth date; refuses a future day and a day before birth", () => {
    expect(validateRecordDay("2026-12-06", { birthDate: BIRTH, now })).toBeNull();
    expect(validateRecordDay("2026-12-05", { birthDate: BIRTH, now })).toBeNull();
    expect(validateRecordDay(BIRTH, { birthDate: BIRTH, now })).toBeNull();
    expect(validateRecordDay("2026-12-07", { birthDate: BIRTH, now })).toBe("future");
    expect(validateRecordDay("2023-07-31", { birthDate: BIRTH, now })).toBe("beforeBirth");
    expect(validateRecordDay("", { birthDate: BIRTH, now })).toBe("date");
    expect(validateRecordDay("2026-02-30", { birthDate: BIRTH, now })).toBe("date");
    // No real birth date on the profile (an age-only child): only the future bound applies.
    expect(validateRecordDay("2001-01-01", { now })).toBeNull();
    expect(validateRecordDay("2001-01-01", { birthDate: "2023-08", now })).toBeNull();
  });

  it("the native control's bounds are birth date → today", () => {
    expect(recordDayBounds(BIRTH, now)).toEqual({ min: BIRTH, max: "2026-12-06" });
    expect(recordDayBounds(undefined, now)).toEqual({ max: "2026-12-06" });
    expect(isDayKey("2026-12-06")).toBe(true);
  });

  it("a record moved to today never carries a time after now", () => {
    const evening = new Date(2026, 11, 4, 21, 0).toISOString();
    expect(Date.parse(moveRecordToDay(evening, "2026-12-06", now))).toBe(now.getTime());
    expect(moveRecordToDay(evening, "2026-12-04", now)).toBe(evening);
  });

  it("the milestone keepsake editor refuses a future day and a day before birth", () => {
    const draft = (noticedOn: string) => ({ milestoneId: "ms-1", note: "First wave.", noticedOn });
    expect(validateKeepsake(draft("2026-12-01"), "2026-12-06", BIRTH)).toBeNull();
    expect(validateKeepsake(draft("2026-12-07"), "2026-12-06", BIRTH)).toBe("future");
    expect(validateKeepsake(draft("2023-07-01"), "2026-12-06", BIRTH)).toBe("beforeBirth");
    expect(validateKeepsake(draft("2023-07-01"), "2026-12-06")).toBeNull();
  });
});

describe("UX-03 an edited record moves to yesterday's place in AreaRecord", () => {
  const leaf = (id: string, at: string): PortraitLeaf => {
    const observation = {
      id, childId: "child-a", at, domains: ["talking"], kind: "parent_reflection",
      value: { type: "word", phrase: id }, source: "parent_typed", origin: "words",
      ageAtObservationMonths: 30, pretermCorrected: false,
    } as unknown as Observation;
    return { id, domain: "talking", at, kind: "word", observation };
  };

  for (const tz of ["Asia/Jerusalem", "Europe/Amsterdam"]) {
    it(`in ${tz}, across the October change`, () => withTZ(tz, () => {
      const now = new Date(2026, 9, 26, 20, 0); // the day after the fall-back
      const today = leaf("today", new Date(2026, 9, 26, 8, 0).toISOString());
      const twoAgo = leaf("two-ago", new Date(2026, 9, 24, 19, 0).toISOString());
      const edited = leaf("edited", new Date(2026, 9, 26, 18, 0).toISOString());
      const before = recordsFor([today, twoAgo, edited], null).map((l) => l.id);
      expect(before).toEqual(["edited", "today", "two-ago"]);

      const yesterday = dayKey(new Date(2026, 9, 25, 12));
      const moved = { ...edited, at: moveRecordToDay(edited.at, yesterday, now) };
      expect(recordDayOf(moved.at)).toBe(yesterday);
      expect(recordsFor([today, twoAgo, moved], null).map((l) => l.id)).toEqual(["today", "edited", "two-ago"]);
    }));
  }

  it("orders by instant, not by string, when stored times carry offsets", () => {
    const a = leaf("a", "2026-10-25T23:30:00+03:00"); // 20:30 Z
    const b = leaf("b", "2026-10-25T21:00:00Z");
    expect(recordsFor([a, b], null).map((l) => l.id)).toEqual(["b", "a"]);
  });
});
