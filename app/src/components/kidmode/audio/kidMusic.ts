/**
 * kidMusic — B-KID-180: the music bus of the kid register. One looping room
 * track at a time, under everything else.
 *
 * Plays a pre-rendered loop (public/audio/kid/studio3-music, Higgsfield
 * sonilo_music, loudness-normalised with a crossfaded wrap) through ONE
 * <audio> element routed into kidAudio's shared AudioContext by a
 * MediaElementSource and a GainNode. The gain node, not element.volume, does
 * the fading: iOS ignores element.volume.
 *
 * Same gates as every kid sound (kidAudio): only while Kid Mode has an active
 * child whose Sound is on, never in a hidden tab, never before a user gesture
 * (a blocked start retries on the next pointerdown). The bus listens to
 * kidAudio's lifecycle (onKidAudioBus): Sound off stops it, Sound on resumes
 * the wanted track, a hidden tab pauses it, Kid Mode closing releases it
 * before the context closes.
 *
 * Levels: the loops sit at about -20 LUFS; the bus plays them at MUSIC_GAIN
 * and ducks to DUCKED_GAIN while the narrator speaks (lib/voice), so a line
 * is never sung over. Tracks change with a crossfade. Rooms play music;
 * games keep their own sound (a room unmounting stops its track).
 *
 * Fail-quiet: no Audio, no AudioContext or a refused play() is silence.
 */
import { subscribeVoice } from "../../../lib/voice";
import { kidAudioAllowed, kidAudioContext, onKidAudioBus, pageHasUserGesture } from "./kidAudio";

export type KidMusicTrack = "workshop" | "story" | "sound" | "trail" | "cozy";

const BASE = "/audio/kid/studio3-music";
export const KID_MUSIC_SRC: Readonly<Record<KidMusicTrack, string>> = {
  workshop: `${BASE}/workshop.m4a`,
  story: `${BASE}/story.m4a`,
  sound: `${BASE}/sound.m4a`,
  trail: `${BASE}/trail.m4a`,
  cozy: `${BASE}/cozy.m4a`,
};

/** Linear gain of the bus: quiet background, and lower while a line is spoken. */
export const MUSIC_GAIN = 0.45;
export const DUCKED_GAIN = 0.15;
export const MUSIC_FADE_S = 0.8;
export const DUCK_FADE_S = 0.25;

interface Live { track: KidMusicTrack; el: HTMLAudioElement; node: AudioNode; gain: GainNode }

let live: Live | null = null;
let wanted: KidMusicTrack | null = null;
let ducked = false;
let unsubscribeVoice: (() => void) | null = null;
let waitingForGesture = false;

const target = () => (ducked ? DUCKED_GAIN : MUSIC_GAIN);

function ramp(gain: GainNode, to: number, seconds: number): void {
  try {
    const t = gain.context.currentTime;
    gain.gain.cancelScheduledValues?.(t);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), t);
    gain.gain.linearRampToValueAtTime(to, t + seconds);
  } catch { /* fail quiet */ }
}

function release(l: Live, seconds: number): void {
  const end = () => {
    try { l.el.pause(); } catch { /* ignore */ }
    try { l.node.disconnect(); l.gain.disconnect(); } catch { /* ignore */ }
    try { l.el.removeAttribute("src"); l.el.load(); } catch { /* ignore */ }
  };
  if (seconds <= 0) { end(); return; }
  ramp(l.gain, 0.0001, seconds);
  setTimeout(end, seconds * 1000 + 50);
}

function listenToVoice(): void {
  if (unsubscribeVoice) return;
  try {
    unsubscribeVoice = subscribeVoice((s) => {
      if (ducked === s.speaking) return;
      ducked = s.speaking;
      if (live) ramp(live.gain, target(), DUCK_FADE_S);
    });
  } catch { unsubscribeVoice = null; }
}

function retryOnGesture(): void {
  if (waitingForGesture) return;
  const doc = globalThis.document as Document | undefined;
  if (!doc?.addEventListener) return;
  waitingForGesture = true;
  const once = () => { waitingForGesture = false; doc.removeEventListener("pointerdown", once, true); start(); };
  doc.addEventListener("pointerdown", once, true);
}

function start(): void {
  if (!wanted || !kidAudioAllowed()) return;
  if (!pageHasUserGesture()) { retryOnGesture(); return; }
  if (live?.track === wanted) {
    if (live.el.paused) { void live.el.play()?.catch?.(() => undefined); ramp(live.gain, target(), MUSIC_FADE_S); }
    return;
  }
  const ac = kidAudioContext();
  const AudioEl = (globalThis as unknown as { Audio?: new () => HTMLAudioElement }).Audio;
  if (!ac || !AudioEl || typeof ac.createMediaElementSource !== "function") return;
  try {
    const el = new AudioEl();
    el.loop = true;
    el.preload = "auto";
    el.setAttribute?.("playsinline", "");
    el.src = KID_MUSIC_SRC[wanted];
    const node = ac.createMediaElementSource(el);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.0001, ac.currentTime);
    node.connect(gain);
    gain.connect(ac.destination);
    const previous = live;
    live = { track: wanted, el, node, gain };
    listenToVoice();
    void ac.resume?.();
    void el.play()?.catch?.(() => undefined);
    ramp(gain, target(), MUSIC_FADE_S);
    if (previous) release(previous, MUSIC_FADE_S);
  } catch { /* fail quiet */ }
}

/** Play a room's loop (crossfading from the current one). Silent until Kid
 *  Mode, Sound and a gesture allow it; then it starts by itself. */
export function kidMusicPlay(track: KidMusicTrack): void {
  wanted = track;
  start();
}

/** Fade the music out (a room unmounting, a game opening). Deferred by a
 *  microtask: a view that unmounts while the next mounts in the same commit
 *  (room -> garage, both "workshop") keeps the loop running unbroken. */
export function kidMusicStop(): void {
  wanted = null;
  const later = typeof queueMicrotask === "function" ? queueMicrotask : (fn: () => void) => { void Promise.resolve().then(fn); };
  later(() => {
    if (wanted) return; // a new view asked for music in the same commit
    const l = live;
    live = null;
    if (l) release(l, MUSIC_FADE_S);
  });
}

/** The track playing now (null when silent). */
export function kidMusicNow(): KidMusicTrack | null {
  return live && !live.el.paused ? live.track : null;
}

onKidAudioBus({
  setting() {
    if (kidAudioAllowed()) { start(); return; }
    const l = live;
    live = null;
    if (l) release(l, MUSIC_FADE_S); // keep `wanted`: Sound back on resumes it
  },
  visibility(hidden) {
    if (!live) return;
    if (hidden) { try { live.el.pause(); } catch { /* ignore */ } }
    else start();
  },
  close() {
    wanted = null;
    const l = live;
    live = null;
    if (l) release(l, 0); // before the shared context closes
    unsubscribeVoice?.();
    unsubscribeVoice = null;
    ducked = false;
  },
});

/** Test seam. */
export function resetKidMusicForTests(): void {
  if (live) release(live, 0);
  live = null;
  wanted = null;
  ducked = false;
  unsubscribeVoice?.();
  unsubscribeVoice = null;
  waitingForGesture = false;
}
