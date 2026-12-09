/** The Lost Tune (Valley Missions, Sound Workshop; ROS proposal 2026-12-06 kids play depth §3
 *  "Sound Workshop composition/restore/perform one layered loop", §5 "compose, remix and perform").
 *  The valley band lost its tune: the child brings back four pieces of one short loop (beat, bass,
 *  melody, sparkles), each a big instrument tile on ONE shared beat clock, then plays the loop for
 *  the band in the Sound Workshop. A natural ending, then replay or remix; free exit at every stage.
 *
 *  Pure: no React, no clock, no storage, no sound. Nothing is scored: a layer is never right or
 *  wrong, and the tune is "back" once three pieces play together (any three).
 *  Data rule: no new persistence. A kept melody is read only through the existing confirmed
 *  creation read (studioCreations useConfirmedStudioCreations: owner + child scope, acknowledged
 *  rows only), so a pending or failed save is never offered as "my tune". */
import { knownAgeMonthsOf, type AgedChild } from "../../../../../lib/age/forChild";
import { studioActivityFits, type StudioLanguage } from "../../studioCatalog";
import type { SavedStudioCreation } from "../../studioCreations";
import { missionsFlagOn } from "../missionsFlag";

export const BAND_MISSION_ID = "valley-band";
/** The Sound Workshop's own composing activity (its age and language fit gate the mission). */
export const BAND_ACTIVITY = "rhythm-garden";
/** Ages 5–8 only (Guy, 7 Dec: stay away from 9–10). An unknown age is never guessed. */
export const BAND_FROM_MONTHS = 60;
export const BAND_UNTIL_MONTHS = 108;

export type BandLayer = "beat" | "bass" | "melody" | "sparkle";
/** The tiles' order (bottom of the music to the top). */
export const BAND_LAYERS: readonly BandLayer[] = ["beat", "bass", "melody", "sparkle"];
/** The tune is back together once this many pieces play at once (any of them). */
export const BAND_READY_LAYERS = 3;

export type BandStage = "invite" | "build" | "perform" | "finish" | "leave";
/** Where each stage may go. Every stage but `leave` can leave at once (free exit, never penalised). */
export const BAND_NEXT: Readonly<Record<BandStage, readonly BandStage[]>> = {
  invite: ["build", "leave"],
  build: ["perform", "leave"],
  perform: ["finish", "leave"],
  finish: ["perform", "build", "leave"],
  leave: [],
};
export function bandCanGo(from: BandStage, to: BandStage): boolean {
  return BAND_NEXT[from].includes(to);
}

/** The melody piece: the valley's own tune, a second authored one, or the child's kept melody. */
export type BandTune = "valley" | "hop" | "mine";

export interface BandState {
  stage: BandStage;
  /** The pieces playing, in BAND_LAYERS order. */
  on: readonly BandLayer[];
  tune: BandTune;
  /** After the first show the build is a remix (the tune can change). */
  remix: boolean;
  /** Each show is a fresh take (its clock starts at step 0). */
  take: number;
  /** The piece the child touched last (its line), or null. */
  last: { layer: BandLayer; on: boolean } | null;
  /** A mix brought back from earlier in this app session (bandResume) waits, silent, for the
   *  child's own tap: nothing auto-plays on opening. Any tap in the build clears it. */
  held?: boolean;
}

export type BandAction =
  | { type: "go" }                       // invite -> build
  | { type: "toggle"; layer: BandLayer } // build: a piece on or off
  | { type: "perform" }                  // build -> perform (tune ready), finish -> perform (again)
  | { type: "end" }                      // perform -> finish (the show's natural end)
  | { type: "remix" }                    // finish -> build
  | { type: "tune"; own: boolean }       // build (remix): the next tune; "mine" only with a kept melody
  | { type: "leave" };

export function bandStart(): BandState {
  return { stage: "invite", on: [], tune: "valley", remix: false, take: 0, last: null };
}

export function bandReady(on: readonly BandLayer[]): boolean {
  return on.length >= BAND_READY_LAYERS;
}

/** The tunes in their cycling order; "mine" only when a kept melody was read back. */
export function bandTunes(own: boolean): BandTune[] {
  return own ? ["valley", "hop", "mine"] : ["valley", "hop"];
}

/** One step of the mission. An action the graph does not allow from here changes nothing. */
export function bandReduce(state: BandState, action: BandAction): BandState {
  const s = state.stage;
  switch (action.type) {
    case "leave": return bandCanGo(s, "leave") ? { ...state, stage: "leave" } : state;
    case "go": return s === "invite" ? { ...state, stage: "build" } : state;
    case "toggle": {
      if (s !== "build" || !BAND_LAYERS.includes(action.layer)) return state;
      const was = state.on.includes(action.layer);
      const on = BAND_LAYERS.filter((l) => (l === action.layer ? !was : state.on.includes(l)));
      return { ...state, on, last: { layer: action.layer, on: !was }, held: false };
    }
    case "perform":
      // The first time, the tune is back with three pieces; a remix may play any pieces at all.
      if (s === "build" && (bandReady(state.on) || (state.remix && state.on.length > 0))) return { ...state, stage: "perform", take: state.take + 1, last: null, held: false };
      if (s === "finish") return { ...state, stage: "perform", take: state.take + 1, last: null, held: false };
      return state;
    case "end": return s === "perform" ? { ...state, stage: "finish", remix: true } : state;
    case "remix": return s === "finish" ? { ...state, stage: "build", remix: true, last: null } : state;
    case "tune": {
      if (s !== "build" || !state.remix) return state;
      const tunes = bandTunes(action.own);
      const at = tunes.indexOf(state.tune);
      return { ...state, tune: tunes[(at + 1) % tunes.length], last: null, held: false };
    }
  }
}

/* ---------- the session mix (memory only) ---------- */

/** The child's last mix: the pieces playing, the tune, and whether the tune was already played
 *  for the band (then the build reopens as a remix). */
export interface BandMix { on: readonly BandLayer[]; tune: BandTune; remix: boolean }

/** In memory, for the rest of this app session only (this page; a reload forgets it). No storage,
 *  no record, no schema: coming back to the band in the same session finds the mix as it was left.
 *  Keyed by child, so another child never finds it. Nothing here is a saved creation. */
const mixes = new Map<string, BandMix>();

/** Remember the mix as it stands (called on every change while the band is open). A first build
 *  with nothing on is forgotten (the next visit starts at the invite). */
export function bandKeepMix(childId: string, state: Pick<BandState, "on" | "tune" | "remix">): void {
  if (!childId) return;
  const on = BAND_LAYERS.filter((l) => state.on.includes(l));
  if (!state.remix && on.length === 0) { mixes.delete(childId); return; }
  mixes.set(childId, { on, tune: bandTunes(true).includes(state.tune) ? state.tune : "valley", remix: !!state.remix });
}

/** This child's mix from earlier in this session, or null. */
export function bandMixFor(childId: string): BandMix | null {
  const mix = childId ? mixes.get(childId) : undefined;
  return mix ? { on: [...mix.on], tune: mix.tune, remix: mix.remix } : null;
}

/** Where the band opens: the invite, or (with a mix from earlier this session) straight back in
 *  the build with that mix, silent until the child taps (held). */
export function bandResume(mix: BandMix | null): BandState {
  if (!mix) return bandStart();
  return { stage: "build", on: BAND_LAYERS.filter((l) => mix.on.includes(l)), tune: mix.tune, remix: mix.remix, take: 0, last: null, held: true };
}

export function resetBandMixesForTests(): void { mixes.clear(); }

/** A kept melody that went away (another child, a refused read) leaves "my tune" for the valley's. */
export function bandTuneFor(tune: BandTune, own: boolean): BandTune {
  return tune === "mine" && !own ? "valley" : tune;
}

/** The Sound Workshop shows the music box only with the missions switch on, to a child the
 *  catalogue already offers the room's composing activity (age, language), aged 5–8 by a known
 *  age. No gate is widened; 9–10 and an unknown age are never offered. */
export function bandFits(child: AgedChild | null | undefined, lang: StudioLanguage, now?: Date): boolean {
  if (!missionsFlagOn() || !studioActivityFits(BAND_ACTIVITY, child, lang, now)) return false;
  const months = knownAgeMonthsOf(child, now);
  return typeof months === "number" && Number.isFinite(months) && months >= BAND_FROM_MONTHS && months < BAND_UNTIL_MONTHS;
}

/** A kept melody's notes (Sound Orbit: 0 star harp, 1 chimes, 2 drum; one note per step), from
 *  rows the confirmed read already scoped. A clean copy of at most eight notes, or null. */
export type BandNote = 0 | 1 | 2;
export function bandOwnMelody(confirmed: readonly SavedStudioCreation[]): BandNote[] | null {
  const row = confirmed.find((item) => item.creation?.kind === "melody");
  const melody = row?.creation;
  if (!melody || melody.kind !== "melody" || !Array.isArray(melody.notes) || melody.notes.length === 0 || melody.notes.length > 8) return null;
  if (!melody.notes.every((n) => n === 0 || n === 1 || n === 2)) return null;
  return melody.notes.map((n) => n as BandNote);
}

/** Where the music box stands in the Sound Workshop plate (% like a room zone: x centre, y foot,
 *  w and h; w is drawn by band.css): the small teal box on the right-hand shelf, clear of the chimes and the maracas. */
export const BAND_SPOT = { x: 76.2, y: 56.5, w: 6, h: 9 } as const;
