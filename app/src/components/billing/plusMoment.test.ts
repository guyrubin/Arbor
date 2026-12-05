import { describe, expect, it } from "vitest";
import { en as plusEn, he as plusHe } from "../../lib/i18nElevation/plusMoment";
import { translate } from "../../lib/i18n";
import {
  PLUS_MOMENT_DAY,
  inQuietTrialDays,
  localDayKey,
  markDismissed,
  markShown,
  markUndone,
  plusMomentRecord,
  plusMomentVisible,
  readPlusMomentLedger,
  recentHardMoment,
  trialDay,
  writePlusMomentLedger,
  PLUS_MOMENT_KEY,
  type PlusMomentEntitlement,
  type PlusMomentInput,
} from "./plusMoment";
import { ROUTINE_PLAN_PREFIX, routineDayKey } from "../../lib/routineTemplates";
import type { ActionPlan } from "../../types";

/**
 * H12 — the Plus moment's view-model. Times sit at 12:00 UTC so the calendar
 * math reads the same in any zone from UTC-10 to UTC+10. Synthetic data only.
 */
const END = "2026-11-03T12:00:00.000Z";
const at = (iso: string) => Date.parse(iso);
const DAY11 = at("2026-10-30T12:00:00.000Z"); // four calendar days before the end
const trial = (over: Partial<PlusMomentEntitlement> = {}): PlusMomentEntitlement => ({ source: "trial", trialEndsAt: END, trialDays: 14, accessEnded: false, isAdmin: false, ...over });
const input = (over: Partial<PlusMomentInput> = {}): PlusMomentInput => ({ entitlement: trial(), now: DAY11, lead: "practice", ledger: null, recordRows: 2, lookBackKept: true, ...over });

describe("trialDay: sign-up is day 1, counted in local calendar days", () => {
  it("day 1 at sign-up, day 11 four days before the end, day 15 on the end day", () => {
    expect(trialDay(trial(), at("2026-10-20T12:00:00.000Z"))).toBe(1);
    expect(trialDay(trial(), DAY11)).toBe(PLUS_MOMENT_DAY);
    expect(trialDay(trial(), at("2026-11-03T12:00:00.000Z"))).toBe(15);
  });
  it("uses the server's trial length, falling back to 14", () => {
    expect(trialDay(trial({ trialDays: 30 }), DAY11)).toBe(27);
    expect(trialDay(trial({ trialDays: undefined }), DAY11)).toBe(11);
  });
  it("null without an end date", () => {
    expect(trialDay(trial({ trialEndsAt: null }), DAY11)).toBeNull();
  });
  it("crosses a DST change without skipping a day (Europe, 25 Oct 2026)", () => {
    // 24 → 26 Oct spans the clocks going back; days advance by exactly 2.
    expect(trialDay(trial(), at("2026-10-26T12:00:00.000Z"))! - trialDay(trial(), at("2026-10-24T12:00:00.000Z"))!).toBe(2);
  });
});

describe("plusMomentVisible: every hide rule is a named reason", () => {
  it("shows on day 11 of a running trial with a record", () => {
    expect(plusMomentVisible(input())).toEqual({ show: true, day: 11 });
  });
  it.each([
    ["kid_mode", { kidMode: true }],
    ["loading", { entitlementLoading: true }],
    ["unverified", { entitlement: trial({ source: "client_fallback" }) }],
    ["admin", { entitlement: trial({ isAdmin: true }) }],
    ["ended", { entitlement: trial({ accessEnded: true }) }],
    ["not_trial", { entitlement: trial({ source: "store" }) }],
    ["not_trial", { entitlement: trial({ source: "env" }) }],
    ["no_end_date", { entitlement: trial({ trialEndsAt: null }) }],
    ["too_early", { now: at("2026-10-29T12:00:00.000Z") }],
    ["hard_moment", { lead: "urgent" }],
    ["hard_moment", { recentHardMoment: true }],
    ["empty_record", { recordRows: 0 }],
    // JOURNEY-07: "One card on day 11, after the look-back": no kept look-back on this open, no card.
    ["no_look_back", { lookBackKept: false }],
    ["no_look_back", { lookBackKept: undefined }],
    ["dismissed", { ledger: { endsAt: END, shownDay: localDayKey(DAY11), dismissed: true } }],
    ["shown_before", { ledger: { endsAt: END, shownDay: localDayKey(at("2026-10-29T12:00:00.000Z")) } }],
  ] as const)("hidden: %s", (reason, over) => {
    expect(plusMomentVisible(input(over as Partial<PlusMomentInput>))).toEqual({ show: false, reason });
  });
  it("days 1–10 are quiet; day 11 and after are not", () => {
    for (let d = 1; d <= 10; d += 1) {
      const now = at("2026-10-20T12:00:00.000Z") + (d - 1) * 86_400_000;
      expect(inQuietTrialDays(trial(), now), `day ${d}`).toBe(true);
      expect(plusMomentVisible(input({ now })).show, `day ${d}`).toBe(false);
    }
    expect(inQuietTrialDays(trial(), DAY11)).toBe(false);
    expect(inQuietTrialDays(trial({ accessEnded: true }), DAY11)).toBe(false);
    expect(inQuietTrialDays(trial({ source: "store" }), DAY11)).toBe(false);
  });
});

describe("once per trial", () => {
  it("once stamped, the card stays for the rest of that day even off the look-back's Focus", () => {
    const ledger = markShown(null, END, DAY11);
    expect(plusMomentVisible(input({ ledger, lookBackKept: false })).show).toBe(true);
    expect(plusMomentVisible(input({ ledger, lookBackKept: false, now: DAY11 + 86_400_000 }))).toEqual({ show: false, reason: "shown_before" });
  });
  it("first render stores the day; the card stays that day, never the next", () => {
    const ledger = markShown(null, END, DAY11);
    expect(ledger).toEqual({ endsAt: END, shownDay: localDayKey(DAY11) });
    expect(plusMomentVisible(input({ ledger })).show).toBe(true);
    expect(plusMomentVisible(input({ ledger, now: DAY11 + 86_400_000 }))).toEqual({ show: false, reason: "shown_before" });
    // A second render the same day keeps the first stamp.
    expect(markShown(ledger, END, DAY11 + 3_600_000)).toBe(ledger);
  });
  it("dismissed is for good; Undo brings it back that day", () => {
    const dismissed = markDismissed(null, END, DAY11);
    expect(plusMomentVisible(input({ ledger: dismissed }))).toEqual({ show: false, reason: "dismissed" });
    const undone = markUndone(dismissed, END, DAY11);
    expect(undone.dismissed).toBeUndefined();
    expect(plusMomentVisible(input({ ledger: undone })).show).toBe(true);
  });
  it("a ledger for another trial end is ignored", () => {
    expect(plusMomentVisible(input({ ledger: { endsAt: "2025-01-01T00:00:00.000Z", shownDay: "2025-1-1", dismissed: true } })).show).toBe(true);
  });
  it("round-trips through storage under an arbor-prefixed, account-level literal key", () => {
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
    expect(PLUS_MOMENT_KEY).toBe("arbor.plusMoment");
    writePlusMomentLedger(markDismissed(null, END, DAY11), store);
    expect(readPlusMomentLedger(store)).toEqual({ endsAt: END, shownDay: localDayKey(DAY11), dismissed: true });
    mem.set(PLUS_MOMENT_KEY, "{not json");
    expect(readPlusMomentLedger(store)).toBeNull();
  });
});

describe("plusMomentRecord: the family's own record, counts only", () => {
  const routine = (id: string, title: string, days: number): ActionPlan => {
    const runs: Record<string, number[]> = {};
    for (let i = 0; i < days; i += 1) runs[routineDayKey(DAY11 - i * 86_400_000)] = [0, 1];
    return { id: `${ROUTINE_PLAN_PREFIX}${id}-1761000000000`, title, issue: "", phases: [{ name: "p", description: "", steps: [{ text: "a", completed: false }, { text: "b", completed: false }] }], scripts: [], successIndicators: [], routineRuns: runs } as unknown as ActionPlan;
  };
  const lookBack = { subject: "Out the door", word: "easier", first: true };
  it("rows in the board's order (routine, portrait, adult, look-back), each hidden when empty", () => {
    const rows = plusMomentRecord({ actionPlans: [routine("a", "Out the door", 6), routine("b", "Bedtime", 2)], behaviorLogs: [{}, {}], playLogs: [{}], checkedMilestones: 4, adultJoinedOn: "12 Oct", lookBack, name: "Dylan", now: DAY11 });
    expect(rows.map((r) => r.id)).toEqual(["routines", "portrait", "adult", "lookBack"]);
    expect(rows[0].line).toEqual({ key: "elev.plusMoment.row.routines", vars: { n: 2 } });
    expect(rows[0].detail).toEqual({ key: "elev.plusMoment.row.routines.detail", vars: { routine: "Out the door", days: 6 } });
    expect(rows[1]).toMatchObject({ line: { key: "elev.plusMoment.row.portrait", vars: { name: "Dylan" } }, detail: { key: "elev.plusMoment.row.portrait.detail", vars: { n: 4 } } });
    expect(rows[2].detail).toEqual({ key: "elev.plusMoment.row.adult.detail", vars: { date: "12 Oct" } });
    expect(rows[3]).toMatchObject({ line: { key: "elev.plusMoment.row.lookBack.first" }, detail: { vars: { subject: "Out the door", word: "easier" } } });
    expect(plusMomentRecord({ name: "Dylan", now: DAY11 })).toEqual([]);
    expect(plusMomentRecord({ actionPlans: [routine("a", "Out the door", 0)], checkedMilestones: 0, name: "Dylan", now: DAY11 })).toEqual([]);
  });
  it("moments kept fills a missing kind, never a fifth row", () => {
    expect(plusMomentRecord({ behaviorLogs: [{}, {}], playLogs: [{}], lookBack, name: "D", now: DAY11 }).map((r) => [r.id, r.line.vars.n])).toEqual([["lookBack", undefined], ["moments", 3]]);
    const full = plusMomentRecord({ actionPlans: [routine("a", "x", 2)], behaviorLogs: [{}], checkedMilestones: 2, adultJoinedOn: "1 Oct", lookBack: { ...lookBack, first: false }, name: "D", now: DAY11 });
    expect(full.map((r) => r.id)).toEqual(["routines", "portrait", "adult", "lookBack"]);
    expect(full[3].line.key).toBe("elev.plusMoment.row.lookBack");
  });
  it("singular keys at 1", () => {
    const rows = plusMomentRecord({ actionPlans: [routine("a", "Out the door", 1)], behaviorLogs: [{}], checkedMilestones: 1, name: "D", now: DAY11 });
    expect(rows.map((r) => r.line.key)).toEqual(["elev.plusMoment.row.routines.one", "elev.plusMoment.row.portrait", "elev.plusMoment.row.moments.one"]);
    expect(rows[0].detail.key).toBe("elev.plusMoment.row.routines.detail.one");
    expect(rows[1].detail.key).toBe("elev.plusMoment.row.portrait.detail.one");
  });
  it("a non-routine plan never counts as a routine", () => {
    const plan = { ...routine("a", "x", 3), id: "plan-other" };
    expect(plusMomentRecord({ actionPlans: [plan], name: "D", now: DAY11 })).toEqual([]);
  });
});

describe("recentHardMoment", () => {
  it("an incident in the last three hours is a hard moment; a plain moment or an old one is not", () => {
    expect(recentHardMoment([{ behaviorType: "Sleep Meltdown", timestamp: new Date(DAY11 - 3_600_000).toISOString() }], DAY11)).toBe(true);
    expect(recentHardMoment([{ behaviorType: "Sleep Meltdown", timestamp: new Date(DAY11 - 4 * 3_600_000).toISOString() }], DAY11)).toBe(false);
    expect(recentHardMoment([{ behaviorType: "Moment", timestamp: new Date(DAY11).toISOString() }], DAY11)).toBe(false);
  });
});

describe("the copy firewall (EN and HE)", () => {
  it("both locales carry the same keys, all registered in i18n", () => {
    expect(Object.keys(plusHe).sort()).toEqual(Object.keys(plusEn).sort());
    for (const key of Object.keys(plusEn)) {
      expect(translate("en", key), key).toBe(plusEn[key]);
      expect(translate("he", key), key).toBe(plusHe[key]);
    }
  });
  it("no denominators, streaks, urgency or price literals", () => {
    const banned = [/%/, /\d\s*of\s*\d/i, /\}\s*of\s*\{/i, /in a row/i, /streak/i, /last chance/i, /hurry/i, /only \d/i, /[€₪$]\s?\d/, /\d\s?[€₪]/, /מתוך/, /ברצף/, /הזדמנות אחרונה/, /מהרו/];
    for (const [locale, dict] of [["en", plusEn], ["he", plusHe]] as const) {
      for (const [key, value] of Object.entries(dict)) {
        for (const re of banned) expect(re.test(value), `${locale} ${key}: ${re}`).toBe(false);
      }
    }
  });
});
