/**
 * H24 (Arbor 2.0, KS-Studio §1–§4) — the Kids Studio session: who plays, what is
 * open and for how long, set by the parent on the Kids Studio sheet and carried
 * into Kid Mode.
 *
 *  - The plan: the worlds the parent opened today (a closed, age- and
 *    language-fitting list; never a microphone world, D7), the minutes (10, 15
 *    or 20) and when it began. The child sees only those worlds and a sun that
 *    shrinks instead of a countdown; when the sun sets Sprout says goodbye and
 *    only the grown-up gate remains.
 *  - Counts only: each finished sitting (lib/kidModeGate.noteKidActivity)
 *    counts once for the world in view. Nothing here is a score, a rating or a
 *    verdict, and nothing is written about the child: the exit recap names the
 *    counts and the parent decides whether to keep the line.
 *
 * Device-local UI state under `arbor.kidmode.studio` (registered in
 * lib/childDataSinks ACCOUNT_DEVICE_KEYS): world ids, minutes, times and the
 * counts of this session. It is removed when Kid Mode closes; the ended plan is
 * kept in memory for the exit recap only. No child id, name or content.
 */
import { offersForChild } from "./age/playGate";
import type { AgedChild } from "./age/forChild";
import { KID_WORLDS, type KidWorldUnit } from "../components/kidmode/kidWorlds";
import { studioActivityFits } from "../components/kidmode/studioV2/studioCatalog";

export const KIDS_STUDIO_KEY = "arbor.kidmode.studio";
export const KIDS_STUDIO_MINUTES = [10, 15, 20] as const;
export type KidsStudioMinutes = (typeof KIDS_STUDIO_MINUTES)[number];
export const KIDS_STUDIO_DEFAULT_MINUTES: KidsStudioMinutes = 15;

/**
 * The worlds a parent may open from the sheet, in the sheet's order (the board
 * lists Story Quest, Hero Pose, Beat Keeper first). Each is a KID_WORLDS world
 * that opens through the Studio catalogue. Sound Lab is absent on purpose: it is
 * the one world that asks for the microphone, and Kids Studio keeps it off (D7).
 */
export const KIDS_STUDIO_WORLD_ORDER = ["adventures", "pose", "beat", "memory", "feelings", "mimic", "pattern", "reading"] as const;
export type KidsStudioWorldId = (typeof KIDS_STUDIO_WORLD_ORDER)[number];
/** Worlds that would open the microphone: never offered (D7). Mimic Studio's
 *  mirror may ask for the camera (video only, never audio, on the device); the
 *  microphone stays unreachable in a session. */
export const KIDS_STUDIO_NO_MIC_EXCLUDED: readonly string[] = ["speech"];

export interface KidsStudioWorld {
  id: KidsStudioWorldId;
  unit: KidWorldUnit;
}

export function isKidsStudioWorld(id: string): id is KidsStudioWorldId {
  return (KIDS_STUDIO_WORLD_ORDER as readonly string[]).includes(id);
}

/** The worlds made for this child's age band and language, in the sheet's order. */
export function kidsStudioWorldsFor(child: AgedChild | null | undefined, lang: "en" | "he", now?: Date): KidsStudioWorld[] {
  const fitting = offersForChild(KID_WORLDS, child, now);
  return KIDS_STUDIO_WORLD_ORDER.flatMap((id) => {
    const world = fitting.find((w) => w.worldId === id);
    if (!world || KIDS_STUDIO_NO_MIC_EXCLUDED.includes(id)) return [];
    return studioActivityFits(id, child, lang, now) ? [{ id, unit: world.unit }] : [];
  });
}

/** The worlds ticked when the sheet opens: the first two that fit (polish 2 Dec,
 *  KS-Studio §1 draws Story Quest and Hero Pose on, Beat Keeper off). */
export function defaultOpenWorlds(worlds: readonly KidsStudioWorld[]): KidsStudioWorldId[] {
  return worlds.slice(0, 2).map((w) => w.id);
}

export interface KidsStudioPlan {
  worlds: KidsStudioWorldId[];
  minutes: KidsStudioMinutes;
}

export interface KidsStudioSession extends KidsStudioPlan {
  startedAt: number;
  /** The hand-over (Sprout's hello) has been seen this session. */
  greeted: boolean;
  /** Finished sittings per opened world (counts only). */
  played: Partial<Record<KidsStudioWorldId, number>>;
  /** The world in view, so a finished sitting counts for it. */
  current: KidsStudioWorldId | null;
}

interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
function store(): Store | null {
  try { return typeof window !== "undefined" && window.localStorage ? window.localStorage : null; } catch { return null; }
}

const isMinutes = (v: unknown): v is KidsStudioMinutes => (KIDS_STUDIO_MINUTES as readonly unknown[]).includes(v);

/** A plan is valid when it opens at least one known world for 10, 15 or 20 minutes. */
export function validPlan(plan: unknown): plan is KidsStudioPlan {
  if (!plan || typeof plan !== "object") return false;
  const p = plan as Record<string, unknown>;
  return Array.isArray(p.worlds) && p.worlds.length > 0 && p.worlds.every((w) => typeof w === "string" && isKidsStudioWorld(w)) && isMinutes(p.minutes);
}

/** Parses the stored session; any other shape is no session. */
export function parseStudioSession(raw: string | null): KidsStudioSession | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    if (!validPlan(v) || typeof v.startedAt !== "number" || !Number.isFinite(v.startedAt)) return null;
    const played: KidsStudioSession["played"] = {};
    if (v.played && typeof v.played === "object") {
      for (const [k, n] of Object.entries(v.played as Record<string, unknown>)) {
        if (isKidsStudioWorld(k) && typeof n === "number" && Number.isFinite(n) && n > 0) played[k] = Math.trunc(n);
      }
    }
    const worlds = [...new Set(v.worlds as KidsStudioWorldId[])];
    const current = typeof v.current === "string" && isKidsStudioWorld(v.current) && worlds.includes(v.current) ? v.current : null;
    return { worlds, minutes: v.minutes as KidsStudioMinutes, startedAt: v.startedAt, greeted: v.greeted === true, played, current };
  } catch {
    return null;
  }
}

/* ── the store (one module-level session, subscribable) ─────────────────────── */

let memory: KidsStudioSession | null = parseStudioSession(store()?.getItem(KIDS_STUDIO_KEY) ?? null);
let ended: KidsStudioSession | null = null;
const listeners = new Set<() => void>();
const emit = () => { for (const l of [...listeners]) { try { l(); } catch { /* keep going */ } } };
function persist(next: KidsStudioSession | null): void {
  memory = next;
  const s = store();
  try {
    if (s) { if (next) s.setItem(KIDS_STUDIO_KEY, JSON.stringify(next)); else s.removeItem(KIDS_STUDIO_KEY); }
  } catch { /* in memory only */ }
  emit();
}

export function readStudioSession(): KidsStudioSession | null {
  return memory;
}
export function subscribeStudioSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Kid Mode opened from the sheet: a fresh session (any older one is gone). */
export function startStudioSession(plan: KidsStudioPlan, now: number = Date.now()): void {
  if (!validPlan(plan)) { persist(null); return; }
  ended = null;
  persist({ worlds: [...new Set(plan.worlds)], minutes: plan.minutes, startedAt: now, greeted: false, played: {}, current: null });
}

/** Kid Mode opened by any other door: no session, the Studio as before. */
export function clearStudioSession(): void {
  if (memory) persist(null);
}

/** Kid Mode closed: the session ends; its snapshot waits for the exit recap. */
export function endStudioSession(): void {
  if (!memory) return;
  ended = memory;
  persist(null);
}

/** The exit recap's one read of the ended session (then it is forgotten). */
export function takeEndedStudioSession(): KidsStudioSession | null {
  const out = ended;
  ended = null;
  return out;
}

export function markStudioGreeted(): void {
  if (memory && !memory.greeted) persist({ ...memory, greeted: true });
}

/** Where the world in view is hosted: the Studio game card counts its own
 *  finish (its result screen); an arcade world counts its finished sitting. */
let currentHost: "studio" | "arcade" | null = null;

/** The world in view (null on the map, a book or a closed world). */
export function setStudioCurrent(world: string | null, host: "studio" | "arcade" | null = null): void {
  if (!memory) return;
  const next = world && isKidsStudioWorld(world) && memory.worlds.includes(world) ? world : null;
  currentHost = next ? host : null;
  if (memory.current !== next) persist({ ...memory, current: next });
}

function count(w: KidsStudioWorldId): void {
  if (!memory) return;
  persist({ ...memory, played: { ...memory.played, [w]: (memory.played[w] ?? 0) + 1 } });
}

/** One finished sitting (lib/kidModeGate.noteKidActivity) for an arcade world in view. */
export function noteStudioSitting(): void {
  if (!memory?.current || currentHost === "studio") return;
  count(memory.current);
}

/** A Studio game reached its result: one sitting for that world (whatever game it hosts). */
export function noteStudioFinish(activityId: string): void {
  if (!memory?.current || memory.current !== activityId) return;
  count(memory.current);
}

/** May this activity open in this session? (Only the worlds the parent opened.) */
export function studioSessionAllows(session: KidsStudioSession | null, activityId: string): boolean {
  return !session || (isKidsStudioWorld(activityId) && session.worlds.includes(activityId));
}

/* ── time: a sun, never a countdown ─────────────────────────────────────────── */

export function sessionEndsAt(session: Pick<KidsStudioSession, "startedAt" | "minutes">): number {
  return session.startedAt + session.minutes * 60_000;
}

/** How much sun is left, 1 → 0. The child never sees a number. */
export function sunFraction(session: Pick<KidsStudioSession, "startedAt" | "minutes">, now: number): number {
  const total = session.minutes * 60_000;
  const left = sessionEndsAt(session) - now;
  return Math.max(0, Math.min(1, left / total));
}

export function sessionOver(session: Pick<KidsStudioSession, "startedAt" | "minutes">, now: number): boolean {
  return now >= sessionEndsAt(session);
}

/* ── the recap (parent register, counts only) ───────────────────────────────── */

/** Per opened world with a count, in the parent's order. */
export function playedWorlds(session: Pick<KidsStudioSession, "worlds" | "played">): { id: KidsStudioWorldId; n: number }[] {
  return session.worlds.flatMap((id) => (session.played[id] ? [{ id, n: session.played[id]! }] : []));
}

/** Tomorrow's item: an opened world not reached today, else the one played least. */
export function tomorrowWorld(session: Pick<KidsStudioSession, "worlds" | "played">): KidsStudioWorldId | null {
  if (!session.worlds.length) return null;
  const unplayed = session.worlds.find((id) => !session.played[id]);
  if (unplayed) return unplayed;
  return [...session.worlds].sort((a, b) => (session.played[a] ?? 0) - (session.played[b] ?? 0))[0] ?? null;
}

/** Tests only. */
export function resetStudioSessionForTests(): void {
  memory = null;
  currentHost = null;
  ended = null;
  listeners.clear();
}
