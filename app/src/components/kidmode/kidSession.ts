/**
 * KS-Studio §1–4 (H24): the Kids Studio SITTING — who plays, which places are open, for how long,
 * and what the parent gets back.
 *
 * The parent's sheet (KidsStudioSheet) PLANS a sitting: the child, the minutes (10 / 15 / 20,
 * default 15) and the open places. The overlay BEGINS it on the real closed→open transition
 * (a door that did not pass through the sheet begins an open-ended sitting: no clock, every
 * place its age allows). While it runs, the overlay's clock counts ACTIVE time only (a hidden
 * page pauses it) and notes each place the child opens. The exit recap ENDS it and reads back
 * minutes and places for the parent's hand-back card.
 *
 * Device-local UI state only, like the Kid Mode gate (arbor.kidmode.active): no child-data
 * write, no network. It holds a child id, a duration, place ids and two timestamps; never a
 * score, a result, a correctness figure or anything the child said or made.
 */
import { ageMonthsFromProfile, type ChildAgeProfile } from "../../lib/childAge";
import { STUDIO3_ROOM_ORDER, studio3RoomHasOffer } from "./studioV2/studio3/studio3Rooms";
import { sneakFreezeFlagOn } from "./kidWorlds";
import type { Studio3RoomId } from "../../lib/studio3Art";
import { KIDS_STUDIO_MINUTES_KEY, rememberKidsStudioMinutes } from "../../lib/kidsStudioMinutes";

export const KID_SESSION_MINUTES = [10, 15, 20] as const;
export type KidSessionMinutes = (typeof KID_SESSION_MINUTES)[number];
export const KID_SESSION_DEFAULT_MINUTES: KidSessionMinutes = 15;

/** KS-01 / KS-12 "Age 3–5": three places (Toybox, Story, Cozy); the others are hidden, not locked. */
export const YOUNG_ROOMS: readonly Studio3RoomId[] = ["toybox", "story", "cozy"];

/** Ages 3–5 (under six years). Unknown age keeps every place (never guessed young). */
export function isYoungBand(child: ChildAgeProfile | null | undefined): boolean {
  const months = child ? ageMonthsFromProfile(child) : null;
  return typeof months === "number" && months < 72;
}

/** The places this child's age opens, in the valley's order. */
export function roomsForAge(child: ChildAgeProfile | null | undefined): Studio3RoomId[] {
  return isYoungBand(child) ? STUDIO3_ROOM_ORDER.filter((r) => YOUNG_ROOMS.includes(r)) : [...STUDIO3_ROOM_ORDER];
}

/** P0 age eligibility (6 Dec 2026): the age's places, less any place that offers this child nothing
 *  to open (no activity the catalogue offers, no garage door, no bookshelf). Such a place is hidden,
 *  never shown empty or locked; it only narrows roomsForAge (never widens it). Toybox (Chaos Garage)
 *  and Story Stage (the bookshelf) always have something, so the result is never empty. Every room
 *  activity is offered in both languages; `lang` is passed so the real catalogue gate decides. */
export function roomsForChild(child: ChildAgeProfile | null | undefined, lang: "en" | "he" = "en", now?: Date): Studio3RoomId[] {
  const options = { sneakEnabled: sneakFreezeFlagOn() };
  return roomsForAge(child).filter((room) => studio3RoomHasOffer(room, child, lang, options, now));
}

/** The places open in this sitting: the child's places, narrowed to the parent's choice (never widened). */
export function openRooms(child: ChildAgeProfile | null | undefined, chosen: readonly Studio3RoomId[] | null | undefined, lang: "en" | "he" = "en", now?: Date): Studio3RoomId[] {
  const byAge = roomsForChild(child, lang, now);
  if (!chosen) return byAge;
  // An old selection can become ineligible. Leave the independent bookshelf available
  // until the adult chooses again, instead of silently enabling unrelated rooms.
  return byAge.filter((r) => chosen.includes(r));
}

export interface KidSessionPlan {
  childId: string;
  minutes: KidSessionMinutes;
  rooms: Studio3RoomId[];
}

export interface KidSession {
  childId: string;
  /** null = an open-ended sitting (a door that did not pass through the sheet). */
  minutes: KidSessionMinutes | null;
  /** null = every place the age opens. */
  rooms: Studio3RoomId[] | null;
  /** The one-time hand-over (Hello, from Sprout) still to show. */
  handover: boolean;
  startedAt: number;
  /** Active time banked before `runningSince`. */
  elapsedMs: number;
  /** When the clock last resumed; null while paused (page hidden). */
  runningSince: number | null;
  /** Distinct places the child opened (room / game / book keys, never results). */
  places: string[];
}

const KEY = "arbor.kidmode.session";
let planned: KidSessionPlan | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

function store(): Storage | null {
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
}

const isRoom = (r: unknown): r is Studio3RoomId => typeof r === "string" && (STUDIO3_ROOM_ORDER as readonly string[]).includes(r);

export function validSession(v: unknown): v is KidSession {
  if (!v || typeof v !== "object") return false;
  const s = v as KidSession;
  return typeof s.childId === "string" && !!s.childId
    && (s.minutes === null || (KID_SESSION_MINUTES as readonly number[]).includes(s.minutes as number))
    && (s.rooms === null || (Array.isArray(s.rooms) && s.rooms.every(isRoom)))
    && typeof s.handover === "boolean" && Number.isFinite(s.startedAt) && Number.isFinite(s.elapsedMs) && s.elapsedMs >= 0
    && (s.runningSince === null || Number.isFinite(s.runningSince))
    && Array.isArray(s.places) && s.places.every((p) => typeof p === "string");
}

export function readKidSession(): KidSession | null {
  try {
    const raw = store()?.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return validSession(parsed) ? parsed : null;
  } catch { return null; }
}

function write(session: KidSession | null): void {
  try {
    const s = store();
    if (session) s?.setItem(KEY, JSON.stringify(session));
    else s?.removeItem(KEY);
  } catch { /* storage unavailable: the sitting runs from memory for this page */ }
  memory = session;
  emit();
}
let memory: KidSession | null = null;

/** The sheet's choice, consumed by the next real open for the same child. */
export function planKidSession(plan: KidSessionPlan): void {
  rememberKidsStudioMinutes(plan.minutes);
  planned = { childId: plan.childId, minutes: plan.minutes, rooms: plan.rooms.filter(isRoom) };
}
export function plannedKidSession(): KidSessionPlan | null { return planned; }

/** A real closed→open transition. A plan for this child gives a timed sitting with its
 *  hand-over; anything else an open-ended one. A reload keeps the sitting already running. */
export function beginKidSession(childId: string, now = Date.now()): KidSession {
  const plan = planned && planned.childId === childId ? planned : null;
  planned = null;
  const session: KidSession = {
    childId,
    minutes: plan?.minutes ?? null,
    rooms: plan?.rooms.length ? plan.rooms : null,
    handover: !!plan,
    startedAt: now,
    elapsedMs: 0,
    // A timed sitting's clock starts at "Let's go!", after the hand-over.
    runningSince: plan ? null : now,
    places: [],
  };
  write(session);
  return session;
}

export function currentKidSession(): KidSession | null {
  return memory ?? readKidSession();
}

function update(fn: (s: KidSession) => KidSession): void {
  const s = currentKidSession();
  if (s) write(fn(s));
}

export function finishHandover(now = Date.now()): void { update((s) => ({ ...s, handover: false, runningSince: s.runningSince ?? now })); }

export function noteKidPlace(place: string): void {
  if (!place || place === "home") return;
  update((s) => (s.places.includes(place) ? s : { ...s, places: [...s.places, place] }));
}

/** Active milliseconds so far (paused time excluded). */
export function activeMs(s: KidSession, now = Date.now()): number {
  return s.elapsedMs + (s.runningSince === null ? 0 : Math.max(0, now - s.runningSince));
}

export function pauseKidClock(now = Date.now()): void {
  update((s) => (s.runningSince === null ? s : { ...s, elapsedMs: activeMs(s, now), runningSince: null }));
}
export function resumeKidClock(now = Date.now()): void {
  update((s) => (s.runningSince !== null || s.handover ? s : { ...s, runningSince: now }));
}

/** Fraction of the sitting left (1 → 0), or null for an open-ended sitting. */
export function timeLeft(s: KidSession, now = Date.now()): number | null {
  if (!s.minutes) return null;
  return Math.max(0, Math.min(1, 1 - activeMs(s, now) / (s.minutes * 60_000)));
}

/** The sun's size, stepped. Reduced motion takes quarters; otherwise twelfths. Never a digit. */
export function sunStep(left: number, reduced: boolean): number {
  const steps = reduced ? 4 : 12;
  return Math.ceil(Math.max(0, Math.min(1, left)) * steps) / steps;
}

/** The sun's spoken size, in words (aria): about all / two thirds / half / one third / a little. */
export type SunWords = "all" | "twoThirds" | "half" | "oneThird" | "little";
export function sunWords(left: number): SunWords {
  if (left > 0.84) return "all";
  if (left > 0.58) return "twoThirds";
  if (left > 0.42) return "half";
  if (left > 0.17) return "oneThird";
  return "little";
}

/** What the parent's hand-back card counts. Counts only: no score, no result. */
export interface KidSessionSummary { childId: string; minutes: number; places: number; startedAt: number; /** A timed sitting from the sheet. */ timed: boolean }

/** The exit: read the sitting back and clear it. Minutes are active minutes, at least one. */
export function endKidSession(now = Date.now()): KidSessionSummary | null {
  const s = currentKidSession();
  write(null);
  if (!s) return null;
  // A timed sitting counts no more than its plan: the goodbye waiting for a grown-up is not play.
  const played = s.minutes === null ? activeMs(s, now) : Math.min(activeMs(s, now), s.minutes * 60_000);
  return { childId: s.childId, minutes: Math.max(1, Math.round(played / 60_000)), places: s.places.length, startedAt: s.startedAt, timed: s.minutes !== null };
}

export function subscribeKidSession(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Test seam: forget memory and the pending plan. */
export function resetKidSessionForTest(): void { planned = null; memory = null; try { store()?.removeItem(KEY); store()?.removeItem(KIDS_STUDIO_MINUTES_KEY); } catch { /* ignore */ } }
