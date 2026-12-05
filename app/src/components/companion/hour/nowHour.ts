/**
 * H04 — Now by the hour (Arbor 2.0, board AB-Now-D). Pure: no I/O, no model.
 *
 * Now draws ONE Focus card and at most TWO items, then ends the list
 * ("That’s everything for tonight."). Which object leads changes with the
 * hour: morning (leaving the house), day (a quiet minute to notice), evening
 * (bedtime leads) and Sunday from 16:00 (the look-back). The safety
 * precedence of selectNowLead (lib/today/dayCard) stands above every hour:
 * the urgent help lines, a Tonight door the parent opened, a step the parent
 * chose, a record answer in flight. Nothing here invents a time, a person or
 * a pattern; an object is offered only when the family's own record has it.
 */
import { dayPart } from "../rightNowModel";

export type NowHour = "morning" | "day" | "evening" | "sunday";

/** The look-back weekday (0 = Sunday), for both locales (the boards draw Sunday in both). */
export const LOOK_BACK_WEEKDAY = 0;
/** The look-back leads from this hour on its day. */
export const LOOK_BACK_FROM_HOUR = 16;

/**
 * Which hour it is. The look-back hour ("sunday") is returned only when the
 * look-back can be drawn (`lookBack`: Phase B, built in Release 2 — the week
 * has something in it, SundayLookBack); otherwise Sunday from 16:00 is an
 * ordinary day or evening, so the screen never promises a look-back it
 * cannot show and bedtime keeps its Focus (critic r1, H04).
 */
export function nowHour(now: Date, opts: { lookBack?: boolean; lookBackDay?: number } = {}): NowHour {
  const h = now.getHours();
  if (opts.lookBack && now.getDay() === (opts.lookBackDay ?? LOOK_BACK_WEEKDAY) && h >= LOOK_BACK_FROM_HOUR) return "sunday";
  const part = dayPart(h);
  return part === "morning" ? "morning" : part === "midday" || part === "afternoon" ? "day" : "evening";
}

export type HourFocus =
  | "urgent" | "step" | "record" | "tonight"
  | "routine" | "visit" | "planNight" | "lookBack"
  | "notice" | "practice" | "program" | "recommendation";

export type HourItem =
  /** The started routine of this part of the day, when something else holds the Focus (a glance; its board is the routine's home). */
  | "routine"
  | "sayAtDoor" | "familyDate" | "visit" | "keepMoment" | "worthKnowing" | "program"
  | "tonightAsk" | "beforeTomorrow" | "nextNotice"
  /** NOW-04: the weekday one-tap for Sunday's look-back (Easier / Same / Harder). */
  | "lookBackAsk"
  /** B-TODAY-27, HELD until the keep/defer review: reserved, never offered. */
  | "schoolStart";

/** What may lead, in order, once the safety precedence has passed. */
export const HOUR_FOCUS_ORDER: Readonly<Record<NowHour, readonly HourFocus[]>> = {
  morning: ["routine", "visit", "practice", "notice", "program", "recommendation"],
  // A started routine of this part of the day (nap at midday; after-school, meal and tidy in the
  // afternoon; bedtime in the evening) keeps its place on Now, as Right now's routine line did.
  day: ["notice", "practice", "routine", "visit", "record", "program", "recommendation"],
  evening: ["planNight", "routine", "tonight", "record", "visit", "practice", "recommendation"],
  sunday: ["lookBack", "visit", "tonight", "record", "recommendation"],
};

/** What may follow the focus, in order. (The hard-moment door is the launcher's, on every screen; Now has none of its own.) */
export const HOUR_ITEM_ORDER: Readonly<Record<NowHour, readonly HourItem[]>> = {
  // A started routine of this part of the day is never lost from Now (Right now's routine line, folded in):
  // it leads at its hour, or is the first item when the hour's own object leads (the board's "Wind down" strip).
  morning: ["routine", "sayAtDoor", "familyDate", "visit"],
  day: ["routine", "keepMoment", "worthKnowing", "program"],
  // AB-Now-D evening: Arbor asks (the week, one tap) and Before tomorrow; tonight's notice questions follow when there is room.
  evening: ["routine", "lookBackAsk", "beforeTomorrow", "tonightAsk"],
  sunday: ["visit", "nextNotice"],
};

export const MAX_HOUR_ITEMS = 2;

export type HourAvailable = Partial<Record<HourFocus | HourItem, boolean>>;

export interface HourSafety {
  urgent: boolean;
  chosen: boolean;
  chosenPending: boolean;
  recordPending: boolean;
  manualTonight: boolean;
}

/** An item that is the same object as the focus is never drawn twice (one home per thing). */
const SAME_OBJECT: Partial<Record<HourItem, readonly HourFocus[]>> = {
  routine: ["routine"],
  visit: ["visit"],
  tonightAsk: ["tonight", "planNight"],
  program: ["program"],
  // The practice's say line is the practice's own face when it leads.
  sayAtDoor: ["practice"],
  nextNotice: ["notice"],
  lookBackAsk: ["lookBack"],
};

export function hourFocus(hour: NowHour, available: HourAvailable, safety: HourSafety): HourFocus {
  if (safety.urgent) return "urgent";
  if (safety.manualTonight && !safety.chosenPending && !safety.recordPending) return "tonight";
  if (safety.chosen) return "step";
  if (safety.recordPending && available.record) return "record";
  return HOUR_FOCUS_ORDER[hour].find((kind) => kind === "recommendation" || available[kind]) ?? "recommendation";
}

/** The items that follow a focus: in the hour's order, available, never the focus's own object, at most two. */
export function hourItems(hour: NowHour, focus: HourFocus, available: HourAvailable): HourItem[] {
  // B-TODAY-38: the help lines stand alone.
  if (focus === "urgent") return [];
  return HOUR_ITEM_ORDER[hour]
    .filter((kind) => kind !== "schoolStart" && !!available[kind] && !(SAME_OBJECT[kind] ?? []).includes(focus))
    .slice(0, MAX_HOUR_ITEMS);
}

export function selectHourList(input: { hour: NowHour; available: HourAvailable; safety: HourSafety }): { focus: HourFocus; items: HourItem[] } {
  const focus = hourFocus(input.hour, input.available, input.safety);
  return { focus, items: hourItems(input.hour, focus, input.available) };
}
